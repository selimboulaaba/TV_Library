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
          cue = Cue(id: id, position: (cueRaw['position'] as num?)?.toDouble() ?? 0, by: '${cueRaw['by'] ?? ''}', deadline: _seenCues[id]!);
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

  // The player reported its time (or the episode changed).
  void report({double? time, double? duration, String? at}) {
    if (time != null && time.isFinite) {
      if ((duration ?? _duration) > 0 && time > 0 && (time - _lastTime).abs() > 0.2) _advancedAt = DateTime.now();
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
      };

  Future<void> setEpisode(int season, int episode) => _change({'season': season, 'episode': episode}, 'change the episode');
  Future<void> setSource(String id, String label) => _change({'source': id}, 'change the server', label);

  Future<void> syncTo(double position) async {
    bool ok;
    try {
      ok = await _social.controlParty(partyId, {'cue': {'position': position}});
    } catch (_) {
      ok = false;
    }
    if (!ok) {
      notice = "Couldn't sync everyone. Try again.";
      _notify();
    }
  }

  Future<bool> say(String text) async {
    try {
      final ok = await _social.sayInParty(partyId, text);
      if (ok) _schedule(const Duration(milliseconds: 50));
      return ok;
    } catch (_) {
      return false;
    }
  }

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
