import 'dart:async';
import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../../../data/repositories/library_repository.dart';
import '../../../data/services/session_store.dart';
import '../../../data/services/tmdb_service.dart';
import '../../../domain/format.dart';
import '../../../domain/models.dart';
import '../party/party_controller.dart';
import 'sources.dart';

const _saveEvery = 15.0; // seconds of playback between saves
const _finishedShare = 0.95; // share of the runtime that counts as watched
const _inSync = 2.5; // seconds off that still count as together
const _maxCorrections = 2; // reloads per sync to fix a late or early start
const _correctWithin = Duration(seconds: 45);
const _startHintAfter = Duration(seconds: 12);

// What the player page shows and does (the website's pages/Watch.jsx): which
// episode, where it opens, saving your spot, marking episodes watched. With a
// party, the party decides the episode and server.
class WatchController extends ChangeNotifier {
  WatchController({
    required this.type,
    required this.tmdbId,
    required LibraryRepository library,
    required TmdbService tmdb,
    required SessionStore session,
    Ep? initial,
    this.party,
  })  : _library = library,
        _tmdb = tmdb,
        _session = session,
        _pinned = initial {
    _sourceId = session.read('watch.source') ?? sources.first.id;
    _loadLead = (double.tryParse(session.read('watch.loadLead') ?? '') ?? 3).clamp(0.5, 15);
    party?.addListener(_onParty);
    _init();
  }

  final String type;
  final int tmdbId;
  final PartyController? party;
  final LibraryRepository _library;
  final TmdbService _tmdb;
  final SessionStore _session;

  Map<String, dynamic>? details;
  TitleDoc? doc;
  bool docLoaded = false;
  String? error;
  Ep? _pinned;
  late String _sourceId;
  double? start; // seconds the player opens at; null until decided
  double? liveTime, liveDuration;
  bool finished = false;
  int reloadKey = 0; // bumps to reload the player at `start`
  final names = <String, String>{};
  final _loadedSeasons = <int>{};
  String? notice; // one-off toast text for the screen
  double _lastSaved = 0;
  String? _lastCue;
  String _partyEp = '';
  bool _disposed = false;

  // Automatic sync (players that start by themselves).
  bool play = false; // the next load starts playing by itself
  bool needsPress = false; // auto-start didn't happen: ask for a press
  double _loadLead = 3; // seconds a player takes to load, learnt per phone
  Timer? _cueTimer, _hintTimer;
  Cue? _syncing; // the cue being applied and corrected
  int _corrections = 0;
  int _steady = 0; // consecutive reports of the time moving normally
  double? _prevTime;
  DateTime _advancedAt = DateTime.fromMillisecondsSinceEpoch(0);
  DateTime _reportedAt = DateTime.fromMillisecondsSinceEpoch(0);

  bool get isSeries => type == 'TV_SERIE';
  bool get ready => details != null && docLoaded && start != null;
  List get seasonsRaw => details?['seasons'] as List? ?? [];
  List<Map<String, dynamic>> get seasons => regularSeasons(seasonsRaw);
  String get title => '${details?['title'] ?? details?['name'] ?? ''}';

  Ep? get current {
    if (!isSeries) return null;
    final p = party?.state;
    if (p != null) return Ep(p.season > 0 ? p.season : 1, p.episode > 0 ? p.episode : 1);
    return _pinned;
  }

  String get at => current == null ? '' : formatEpisode(current!);
  Ep? get previous => current == null ? null : previousEpisode(current!, seasonsRaw);
  Ep? get next => current == null ? null : nextEpisode(at, seasonsRaw);
  String? nameOf(Ep? e) => e == null ? null : names['${e.season}:${e.episode}'];

  Source get source {
    final shared = party?.state?.source ?? '';
    return sourceById(shared.isNotEmpty ? shared : _sourceId);
  }

  String? get url => !ready || (isSeries && current == null)
      ? null
      : source.url(type, tmdbId, season: current?.season ?? 1, episode: current?.episode ?? 1, start: (start ?? 0).floor(), play: play);

  bool get playing => DateTime.now().difference(_advancedAt) < const Duration(milliseconds: 2500);

  // Whether this server starts by itself on this phone. A player that ignored
  // its autoplay parameter here is handled like a manual one for a few days
  // (reload during the countdown, press play at zero), instead of reloading
  // it again and again.
  bool get autoStartsHere {
    if (!source.autoStarts) return false;
    final failed = DateTime.tryParse(_session.read('watch.noAutoplay.${source.id}') ?? '');
    return failed == null || DateTime.now().difference(failed) > const Duration(days: 3);
  }
  // Where the player is now, between its reports.
  double get estimatedTime => (liveTime ?? 0) + (playing ? DateTime.now().difference(_reportedAt).inMilliseconds / 1000 : 0);

  // "Sync everyone to me": while playing, where you'll be when the countdown
  // ends (the server gives 6 s), so your own player doesn't need to jump.
  double? get syncSpot => (liveTime ?? 0) <= 0 ? null : (playing ? estimatedTime + 6 : liveTime);

  Playback? get savedHere => resumePoint(doc, at);

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  Future<void> _init() async {
    try {
      final results = await Future.wait([
        _tmdb.details(tmdbId, type),
        _library.owned(tmdbId, type).catchError((_) => null),
      ]);
      details = results[0] as Map<String, dynamic>;
      doc = results[1] as TitleDoc?;
      docLoaded = true;
    } catch (e) {
      error = '$e';
      _notify();
      return;
    }
    if (isSeries && party == null && _pinned == null) {
      // A spot partway through an episode, else the one after the last
      // watched, else the first.
      final partway = doc?.playback != null && resumePoint(doc, doc!.playback!.at) != null ? parseEpisode(doc!.playback!.at) : null;
      final watched = parseEpisode(doc?.pauseAt);
      _pinned = partway ?? (watched != null ? (nextEpisode(doc!.pauseAt, seasonsRaw) ?? watched) : Ep(seasons.firstOrNull?['season_number'] ?? 1, 1));
    }
    _partyEp = at;
    _openEpisode();
  }

  // A new episode (or the first load): open at the saved spot, if any.
  void _openEpisode() {
    play = false;
    start = resumePoint(doc, at)?.position ?? 0;
    liveTime = liveDuration = null;
    finished = false;
    _lastSaved = 0;
    reloadKey++;
    party?.report(at: at, time: 0, duration: 0);
    _loadNames();
    _notify();
  }

  void _loadNames() {
    if (!isSeries || current == null) return;
    for (final s in {current!.season, previous?.season, next?.season}.whereType<int>()) {
      if (_loadedSeasons.contains(s)) continue;
      _loadedSeasons.add(s);
      _tmdb.season(tmdbId, s).then((d) {
        for (final e in d['episodes'] as List? ?? []) {
          names['$s:${e['episode_number']}'] = '${e['name']}';
        }
        _notify();
      }).catchError((_) {});
    }
  }

  void _onParty() {
    final p = party?.state;
    if (p == null || !ready) return;
    // The party moved to another episode.
    if (isSeries && at != _partyEp) {
      _partyEp = at;
      _openEpisode();
    }
    // Someone synced the party. A countdown that ended a while ago (already
    // over when you joined) is ignored.
    final cue = party!.cue;
    if (cue != null && cue.id != _lastCue) {
      _lastCue = cue.id;
      if (cue.deadline.difference(DateTime.now()) > const Duration(seconds: -3)) _applyCue(cue);
    }
    _notify();
  }

  void _reload(double at, {required bool autoplay}) {
    start = at < 0 ? 0 : at;
    play = autoplay;
    liveTime = liveDuration = null;
    _prevTime = null;
    _steady = 0;
    _lastSaved = 0;
    reloadKey++;
    _notify();
  }

  double _sharedSpot(Cue cue) => cue.position + max(0, DateTime.now().difference(cue.deadline).inMilliseconds) / 1000;

  void _applyCue(Cue cue) {
    _cueTimer?.cancel();
    _hintTimer?.cancel();
    needsPress = false;
    if (!autoStartsHere) {
      // Manual: reload at the spot now; everyone presses play at zero.
      _syncing = null;
      _reload(cue.position, autoplay: false);
      return;
    }
    _syncing = cue;
    _corrections = 0;
    final wait = cue.deadline.difference(DateTime.now());
    _cueTimer = Timer(wait.isNegative ? Duration.zero : wait, () => _autoStart(cue));
  }

  // At the deadline: start (or keep) this player at the shared spot.
  void _autoStart(Cue cue) {
    if (_disposed || _syncing?.id != cue.id) return;
    final spot = _sharedSpot(cue);
    if (playing && (estimatedTime - spot).abs() <= _inSync) {
      _syncing = null; // already there: whoever synced keeps playing
      return;
    }
    _reload(spot + (cue.position == 0 ? 0 : _loadLead), autoplay: true);
    _hintTimer = Timer(_startHintAfter, () {
      if (!_disposed && _syncing?.id == cue.id && !playing) {
        needsPress = true;
        _session.write('watch.noAutoplay.${source.id}', DateTime.now().toIso8601String());
        _syncing = null; // no correction reloads: they would stop it again
        _notify();
      }
    });
  }

  // Once the player is really moving, see how far off it landed and fix it.
  void _checkSync(double time) {
    final cue = _syncing;
    if (cue == null) return;
    final prev = _prevTime;
    _prevTime = time;
    final step = prev == null ? 0 : time - prev;
    _steady = step > 0.1 && step < 3 ? _steady + 1 : 0;
    if (_steady < 2) return;
    needsPress = false;
    _hintTimer?.cancel();
    final spot = _sharedSpot(cue);
    final off = spot - time; // positive: behind
    if (cue.position > 0) {
      _loadLead = (_loadLead + off).clamp(0.5, 15);
      _session.write('watch.loadLead', _loadLead.toStringAsFixed(2));
    }
    final late = DateTime.now().difference(cue.deadline) > _correctWithin;
    if (off.abs() > _inSync && _corrections < _maxCorrections && !late) {
      _corrections++;
      _reload(spot + _loadLead, autoplay: true);
    } else {
      _syncing = null;
    }
    _notify();
  }

  void onPlayerMessage(PlayerMessage m) {
    final time = (m.time != null && m.time!.isFinite && m.time! >= 0) ? m.time : liveTime;
    final duration = (m.duration != null && m.duration!.isFinite && m.duration! > 0) ? m.duration : liveDuration;
    if (time != null && liveTime != null && (time - liveTime!).abs() > 0.2 && (duration ?? 0) > 0 && time > 0) _advancedAt = DateTime.now();
    if (time != null) _reportedAt = DateTime.now();
    if (needsPress && playing) needsPress = false; // they pressed play
    liveTime = time;
    liveDuration = duration;
    party?.report(time: time, duration: duration, at: at);
    if (time != null && (duration ?? 0) > 0) _checkSync(time);
    _notify();
    if (duration == null || duration <= 0 || time == null) return;
    if (m.ended || (duration > 300 && time / duration >= _finishedShare)) {
      if (!finished) _finish();
      return;
    }
    if ((time - _lastSaved).abs() >= _saveEvery) _save(time, duration);
  }

  Future<void> _save(double time, double duration) async {
    final d = doc;
    if (d == null || duration <= 0 || time < 5) return;
    _lastSaved = time;
    final changes = <String, dynamic>{
      'playback': {'at': at, 'position': time, 'duration': duration},
      if (!isSeries) 'pauseAt': clock(time),
      if (d.status != TitleStatus.watching && d.status != TitleStatus.completed && time >= 60) 'status': TitleStatus.watching.key,
    };
    try {
      doc = await _library.update(d, changes, quiet: true);
      _notify();
    } catch (_) {/* try again on the next save */}
  }

  // Reaching the credits: an episode counts as watched; a movie asks.
  Future<void> _finish() async {
    finished = true;
    _notify();
    final d = doc;
    if (d == null || !isSeries) return;
    final watched = parseEpisode(d.pauseAt);
    final changes = <String, dynamic>{
      'playback': null,
      if (watched == null || current!.isAfter(watched)) 'pauseAt': at,
      if (d.status != TitleStatus.watching) 'status': TitleStatus.watching.key,
    };
    try {
      doc = await _library.update(d, changes, quiet: true);
      if (changes.containsKey('pauseAt')) notice = '${displayEpisode(at)} marked as watched';
      _notify();
    } catch (_) {}
  }

  // Save now (leaving the page, app going to the background).
  void flush() {
    final t = liveTime, d = liveDuration;
    if (t != null && d != null && d > 0 && !finished && (t - _lastSaved).abs() >= 3) _save(t, d);
  }

  void goTo(Ep ep) {
    flush();
    if (party != null) {
      party!.setEpisode(ep.season, ep.episode);
      // The party listener opens it once the state reflects the change.
      _onParty();
    } else {
      _pinned = ep;
      _openEpisode();
    }
  }

  void pickSource(String id) {
    play = false;
    if ((liveTime ?? 0) > 30) start = liveTime;
    _sourceId = id;
    _session.write('watch.source', id);
    if (party != null) party!.setSource(id, sourceById(id).label);
    liveTime = liveDuration = null;
    reloadKey++;
    _notify();
  }

  void startOver() {
    play = false;
    start = 0;
    reloadKey++;
    _notify();
  }

  // Jump this player to a friend's spot (joining a party mid-way).
  void catchUp(double friendTime) => _reload(friendTime + (autoStartsHere ? _loadLead : 4), autoplay: autoStartsHere);

  Future<void> addToLibrary() async {
    try {
      doc = await _library.add(toLibraryPayload(details!, type), TitleStatus.watching);
      notice = 'Added $title. Your spot will be saved';
    } catch (e) {
      notice = '$e';
    }
    _notify();
  }

  Future<void> markMovieWatched() async {
    try {
      doc = await _library.update(doc!, {'status': TitleStatus.completed.key, 'playback': null, 'pauseAt': ''});
      notice = '$title marked as watched';
    } catch (e) {
      notice = '$e';
    }
    _notify();
  }

  @override
  void dispose() {
    flush();
    _disposed = true;
    party?.removeListener(_onParty);
    _cueTimer?.cancel();
    _hintTimer?.cancel();
    // Leaving refreshes Home and the library with the saved spot (after the
    // screen is gone, not while it's being torn down).
    Future.microtask(_library.changed);
    super.dispose();
  }
}
