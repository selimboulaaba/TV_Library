import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../../../data/repositories/social_repository.dart';
import '../../../data/services/api_client.dart';
import '../../../data/services/session_store.dart';
import '../../../domain/models.dart';
import 'party_call.dart';

enum PartyStatus { loading, live, gone, forbidden, error }

// Everything a party screen needs, kept current by a heartbeat about once a
// second (same protocol as the website's lib/party.js): shared state, who's
// here and where their player is, the chat, the countdown and the call.
class PartyController extends ChangeNotifier with WidgetsBindingObserver {
  PartyController({required this.partyId, required SocialRepository social, required this.session}) : _social = social, myId = social.me {
    call = PartyCall(
      myId: myId,
      send: (signal) => _social.signal(partyId, signal).catchError((_) {}),
      onChange: _notify,
    )
      ..micId = session.read('call.mic') ?? ''
      ..camId = session.read('call.cam') ?? '';
    WidgetsBinding.instance.addObserver(this);
    _beat();
  }

  final String partyId;
  final String myId;
  final SessionStore session;
  final SocialRepository _social;
  late final PartyCall call;

  PartyStatus status = PartyStatus.loading;
  String message = '';
  PartyState? state;
  List<PartyMember> members = [];
  final List<PartyMessage> messages = [];
  Cue? cue;
  String? notice; // a one-off message for the screen to show (errors)

  // Where this phone's player is.
  double _time = 0, _duration = 0, _lastTime = -1;
  String _at = '';
  DateTime _advancedAt = DateTime.fromMillisecondsSinceEpoch(0);

  int _after = 0;
  int _likesAfter = 0;
  final _myLikes = <int, ({bool like, DateTime at})>{}; // likes sent from here, until the server has them
  bool _join = true;
  bool _alive = true;
  bool _foreground = true;
  int _failures = 0;
  int _goneAnswers = 0;
  Timer? _timer;
  final _seenCues = <String, DateTime>{};
  Map<String, dynamic>? _pending; // optimistic changes until the server agrees

  bool get playing => DateTime.now().difference(_advancedAt) < const Duration(milliseconds: 2500);
  double get myTime => _time + (playing ? DateTime.now().difference(_advancedAt).inMilliseconds / 1000 : 0);
  double get myDuration => _duration;
  String get myAt => _at;

  void _notify() {
    if (_alive) notifyListeners();
  }

  void _schedule([Duration? after]) {
    if (!_alive) return;
    _timer?.cancel();
    final quiet = !_foreground && !call.active;
    var wait = after ?? Duration(milliseconds: quiet ? 4000 : 1000);
    if (_failures > 2) wait *= 3;
    _timer = Timer(wait, _beat);
  }

  bool _inFlight = false;

  // One heartbeat at a time; a beat already running schedules the next one.
  Future<void> _beat() async {
    if (!_alive || _inFlight) return;
    _inFlight = true;
    try {
      await _beatOnce();
    } finally {
      _inFlight = false;
    }
  }

  Future<void> _beatOnce() async {
    try {
      final res = await _social.syncParty(partyId, {
        'join': _join,
        'after': _after,
        'likesAfter': _likesAfter,
        'state': {'time': _time, 'duration': _duration, 'at': _at, 'playing': playing, 'callId': call.callId, 'mic': call.mic, 'cam': call.cam},
      });
      if (!_alive) return;
      _failures = 0;
      if (res['gone'] != true) _goneAnswers = 0;
      if (res['rejoin'] == true) {
        _join = true;
        return _schedule(const Duration(milliseconds: 50));
      }
      // "Gone" ends the party for good, so make sure: ask once more first
      // (a server restarting or a wrong address can answer this once).
      if (res['gone'] == true && ++_goneAnswers < 2) return _schedule(const Duration(seconds: 3));
      if (res['gone'] == true) {
        status = PartyStatus.gone;
        await call.stop();
        return _notify();
      }
      if (res['forbidden'] == true) {
        status = PartyStatus.forbidden;
        message = '${res['message'] ?? ''}';
        await call.stop();
        return _notify();
      }
      if (res['success'] != true) return _schedule();
      _join = false;

      final raw = Map<String, dynamic>.from(res['party']);
      final pending = _pending;
      if (pending != null && pending.entries.every((e) => raw[e.key] == e.value)) _pending = null;
      state = PartyState({...raw, ...?_pending});

      // A countdown is timed from when this phone first hears of it, using the
      // database's own count of what's left.
      final cueRaw = state!.cueRaw;
      if (cueRaw != null && state!.cueIn != null) {
        final id = '${cueRaw['id']}';
        _seenCues.putIfAbsent(id, () => DateTime.now().add(Duration(milliseconds: state!.cueIn!.round())));
        if (cue?.id != id) {
          cue = Cue(id: id, position: (cueRaw['position'] as num?)?.toDouble() ?? 0, by: '${cueRaw['by'] ?? ''}', deadline: _seenCues[id]!, kind: '${cueRaw['kind'] ?? 'sync'}');
        }
      } else {
        cue = null;
      }

      members = [for (final m in res['members'] as List) PartyMember(Map<String, dynamic>.from(m))];
      final fresh = [for (final m in res['messages'] as List) PartyMessage(Map<String, dynamic>.from(m))];
      if (fresh.isNotEmpty) {
        _after = fresh.last.seq;
        final known = {for (final m in messages) m.seq};
        messages.addAll(fresh.where((m) => !known.contains(m.seq)));
        if (messages.length > 200) messages.removeRange(0, messages.length - 200);
      }
      // Likes that changed since last time. A like just sent from here stays
      // as it was left for a few seconds, until the server has it.
      _myLikes.removeWhere((_, v) => DateTime.now().difference(v.at) > const Duration(seconds: 5));
      for (final raw in (res['likes'] as List? ?? [])) {
        final l = Map<String, dynamic>.from(raw);
        final seq = (l['seq'] as num?)?.toInt() ?? -1;
        final rev = (l['rev'] as num?)?.toInt() ?? 0;
        if (rev > _likesAfter) _likesAfter = rev;
        final msg = messages.where((m) => m.seq == seq).firstOrNull;
        if (msg == null) continue;
        final mine = _myLikes[seq];
        final likes = [for (final u in (l['likes'] as List? ?? [])) '$u'].where((u) => mine == null || u != myId).toList();
        msg.likes = [...likes, if (mine?.like == true) myId];
      }
      call.update(members);
      for (final s in res['signals'] as List) {
        await call.signal(Map<String, dynamic>.from(s)).catchError((_) {});
      }
      status = PartyStatus.live;
      _notify();
    } catch (e) {
      if (!_alive) return;
      _failures++;
      if (_failures >= 5 && status == PartyStatus.loading) {
        status = PartyStatus.error;
        message = e is ApiException ? e.message : '$e';
        _notify();
      }
    }
    _schedule();
  }

  // The player reported its time (or the episode changed). `paused`: it said
  // it paused, so it stops counting as playing right away.
  void report({double? time, double? duration, String? at, bool paused = false}) {
    if (paused) _advancedAt = DateTime.fromMillisecondsSinceEpoch(0);
    if (time != null && time.isFinite) {
      if (!paused && (duration ?? _duration) > 0 && time > 0 && (time - _lastTime).abs() > 0.2) _advancedAt = DateTime.now();
      _lastTime = time;
      _time = time;
    }
    if (duration != null && duration > 0) _duration = duration;
    if (at != null && at != _at) {
      _at = at;
      _advancedAt = DateTime.fromMillisecondsSinceEpoch(0);
    }
  }

  Future<void> _change(Map<String, dynamic> shared, String label, [String? sourceLabel]) async {
    _pending = {...?_pending, ...shared};
    if (state != null) state = PartyState({..._stateJson(state!), ...shared});
    _notify();
    bool ok;
    try {
      ok = await _social.controlParty(partyId, {...shared, 'sourceLabel': ?sourceLabel});
    } catch (_) {
      ok = false;
    }
    if (!ok) {
      _pending = null;
      notice = "Couldn't $label. Try again.";
      _notify();
    }
  }

  Map<String, dynamic> _stateJson(PartyState s) => {
        '_id': s.id, 'hostId': s.hostId, 'tmdbId': s.tmdbId, 'type': s.type, 'title': s.title, 'poster': s.poster,
        'backdrop': s.backdrop, 'season': s.season, 'episode': s.episode, 'source': s.source, 'cue': s.cueRaw, 'cueIn': s.cueIn,
        'admins': s.admins,
      };

  // Only the host and the admins they picked run the party: sync, pause,
  // the server and the episode. Everyone else follows the leader.
  bool get isHost => state != null && state!.hostId == myId;
  bool get canControl => state != null && (state!.hostId == myId || state!.admins.contains(myId));
  bool isAdmin(String userId) => state?.admins.contains(userId) ?? false;

  // Whose player everyone follows: the host while here, else the first admin.
  PartyMember? get leader {
    final s = state;
    if (s == null) return null;
    return members.where((m) => m.userId == s.hostId).firstOrNull ?? members.where((m) => s.admins.contains(m.userId)).firstOrNull;
  }

  Future<void> setAdmin(String memberId, bool admin) async {
    String? failure;
    try {
      failure = await _social.setPartyAdmin(partyId, memberId, admin);
    } catch (_) {
      failure = '';
    }
    if (failure != null) {
      notice = failure.isNotEmpty ? failure : "Couldn't change that. Try again.";
      _notify();
    } else {
      _schedule(const Duration(milliseconds: 50));
    }
  }

  Future<void> setEpisode(int season, int episode) => _change({'season': season, 'episode': episode}, 'change the episode');
  Future<void> setSource(String id, String label) => _change({'source': id}, 'change the server', label);

  Future<void> syncTo(double position) => _sendCue(position, 'sync', "Couldn't sync everyone. Try again.");
  Future<void> pauseAll(double position) => _sendCue(position, 'pause', "Couldn't pause for everyone.");
  Future<void> resumeAll(double position) => _sendCue(position, 'resume', "Couldn't resume for everyone.");

  ({String kind, DateTime at})? _sentPlay; // a pause or resume sent from here, until the server has it

  // Whether the party is paused: the last cue was a pause. A pause or resume
  // just sent from here counts before the server's answer comes back.
  bool get isPaused {
    final mine = _sentPlay;
    if (mine != null && DateTime.now().difference(mine.at) < const Duration(seconds: 5)) return mine.kind == 'pause';
    return state?.cueRaw?['kind'] == 'pause';
  }

  Future<void> _sendCue(double position, String kind, String failure) async {
    if (kind != 'sync') _sentPlay = (kind: kind, at: DateTime.now());
    bool ok;
    try {
      ok = await _social.controlParty(partyId, {'cue': {'position': position < 0 ? 0 : position, 'kind': kind}});
    } catch (_) {
      ok = false;
    }
    if (!ok) {
      _sentPlay = null;
      notice = failure;
      _notify();
    }
  }

  // Send a message, a photo ({data, w, h}) or both. Null when it worked,
  // else what to tell the user.
  Future<String?> say(String text, {Map<String, dynamic>? image}) async {
    try {
      final failure = await _social.sayInParty(partyId, text, image: image);
      if (failure == null) _schedule(const Duration(milliseconds: 50));
      return failure == null ? null : (failure.isNotEmpty ? failure : "Your message didn't send.");
    } catch (_) {
      return "Your message didn't send.";
    }
  }

  // Like a message (double tap), or take the like back. Shows at once.
  Future<void> like(int seq, bool on) async {
    final msg = messages.where((m) => m.seq == seq).firstOrNull;
    if (msg == null) return;
    void apply(bool yes) {
      msg.likes = [...msg.likes.where((u) => u != myId), if (yes) myId];
      _notify();
    }
    _myLikes[seq] = (like: on, at: DateTime.now());
    apply(on);
    bool ok;
    try {
      ok = await _social.likeMessage(partyId, seq, on);
    } catch (_) {
      ok = false;
    }
    if (!ok) {
      _myLikes.remove(seq);
      apply(!on);
    }
  }

  String imageUrl(String imageId) => _social.imageUrl(imageId);

  // Pick a microphone or camera (empty: system default) and remember it.
  Future<void> chooseDevice(String kind, String id) async {
    await session.write(kind == 'audio' ? 'call.mic' : 'call.cam', id);
    await call.switchDevice(kind, id);
  }

  Future<bool> invite(List<String> ids) async {
    try {
      return await _social.invite(partyId, ids);
    } catch (_) {
      return false;
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    if (_foreground) {
      _timer?.cancel();
      _beat();
    }
  }

  @override
  void dispose() {
    _alive = false;
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    call.dispose();
    _social.leaveParty(partyId).catchError((_) {});
    super.dispose();
  }
}
