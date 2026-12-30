import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/library_repository.dart';
import '../../../data/repositories/social_repository.dart';
import '../../../data/services/session_store.dart';
import '../../../data/services/tmdb_service.dart';
import '../../../domain/format.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'watch_controller.dart';
import 'watch_widgets.dart';

// Watching alone. "Watch together" turns it into a party at the same spot.
class WatchScreen extends StatefulWidget {
  const WatchScreen({super.key, required this.type, required this.tmdbId, this.season, this.episode, this.together = false});
  final String type;
  final int tmdbId;
  final int? season;
  final int? episode;
  final bool together;

  @override
  State<WatchScreen> createState() => _WatchScreenState();
}

class _WatchScreenState extends State<WatchScreen> with WidgetsBindingObserver {
  late final WatchController _w = WatchController(
    type: widget.type,
    tmdbId: widget.tmdbId,
    library: context.read<LibraryRepository>(),
    tmdb: context.read<TmdbService>(),
    session: context.read<SessionStore>(),
    initial: widget.season != null && widget.episode != null ? Ep(widget.season!, widget.episode!) : null,
  );
  bool _starting = false;
  bool _autoStarted = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _w.addListener(_onChange);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _w.removeListener(_onChange);
    _w.dispose();
    SystemChrome.setPreferredOrientations([]);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) _w.flush();
  }

  void _onChange() {
    final n = _w.notice;
    if (n != null) {
      _w.notice = null;
      toast(context, n);
    }
    // "Watch together" from a title page: start the party once we know the episode.
    if (widget.together && !_autoStarted && _w.ready) {
      _autoStarted = true;
      _startParty();
    }
  }

  Future<void> _startParty() async {
    if (_w.details == null || _starting) return;
    setState(() => _starting = true);
    try {
      final d = _w.details!;
      final id = await context.read<SocialRepository>().createParty({
        'tmdbId': widget.tmdbId, 'type': widget.type, 'title': _w.title,
        'poster': d['poster_path'] ?? '', 'backdrop': d['backdrop_path'] ?? '',
        'season': _w.current?.season, 'episode': _w.current?.episode, 'source': 'bingeapi', // best for parties: the page keeps everyone on the same second
      });
      if (mounted) context.pushReplacement('/party/$id?invite=1');
    } catch (e) {
      if (mounted) {
        setState(() => _starting = false);
        toast(context, "Couldn't start a watch party. $e", error: true);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final landscape = MediaQuery.orientationOf(context) == Orientation.landscape;
    return ListenableBuilder(
      listenable: _w,
      builder: (context, _) {
        final c = context.colors;
        final cur = _w.current;
        final subtitle = _w.isSeries && cur != null
            ? '${formatEpisode(cur)}${_w.nameOf(cur) != null ? ' · ${_w.nameOf(cur)}' : ''}'
            : [releaseDate(_w.details?['release_date']), runtime(_w.details?['runtime'] ?? 0)].where((s) => s.isNotEmpty).join(' · ');
        return PopScope(
          // Sideways, Back leaves fullscreen first.
          canPop: !landscape,
          onPopInvokedWithResult: (didPop, _) { if (!didPop) exitFullscreen(); },
          child: DefaultTabController(
            length: _w.isSeries ? 2 : 1,
            child: Scaffold(
              backgroundColor: landscape ? Colors.black : null,
              appBar: landscape
                  ? null
                  : AppBar(
                      titleSpacing: 0,
                      title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(_w.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: display(context, 24)),
                        Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13, color: c.boneMuted, fontFeatures: tnum)),
                      ]),
                      actions: [
                        IconButton(onPressed: enterFullscreen, icon: const Icon(Icons.fullscreen_rounded), tooltip: 'Fullscreen'),
                        Padding(
                          padding: const EdgeInsets.only(right: 8),
                          child: OutlinedButton.icon(
                            style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 12)),
                            onPressed: _w.details == null || _starting ? null : _startParty,
                            icon: _starting ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.groups_rounded, size: 18),
                            label: const Text('Together'),
                          ),
                        ),
                      ],
                    ),
              body: Column(children: [
                PlayerFrame(controller: _w, landscape: landscape),
                if (!landscape) ...[
                  SpotLine(controller: _w),
                  FinishedMoviePrompt(controller: _w),
                  EpisodeSteps(controller: _w),
                  const SizedBox(height: 6),
                  TabBar(isScrollable: true, tabAlignment: TabAlignment.start, tabs: [if (_w.isSeries) const Tab(text: 'Episodes'), const Tab(text: 'Server')]),
                  Expanded(
                    child: TabBarView(children: [
                      if (_w.isSeries) EpisodeList(controller: _w),
                      ServerPanel(controller: _w),
                    ]),
                  ),
                ],
              ]),
            ),
          ),
        );
      },
    );
  }
}
