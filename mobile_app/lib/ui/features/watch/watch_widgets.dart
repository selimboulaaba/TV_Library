import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/services/tmdb_service.dart';
import '../../../domain/format.dart';
import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import 'player_view.dart';
import 'sources.dart';
import 'watch_controller.dart';

// The player, sized 16:9 under the header, or the whole screen when the
// phone is sideways. Its position in the tree never changes between the two,
// so rotating doesn't reload the video.
class PlayerFrame extends StatelessWidget {
  const PlayerFrame({super.key, required this.controller, required this.landscape, this.overlay, this.width, this.exitButton = true});
  final WatchController controller;
  final bool landscape;
  final Widget? overlay;
  final double? width; // landscape: room left beside a side panel
  final bool exitButton;

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final url = controller.url;
    return SizedBox(
      width: landscape ? (width ?? size.width) : size.width,
      height: landscape ? size.height : size.width * 9 / 16,
      child: ColoredBox(
        color: Colors.black,
        child: Stack(fit: StackFit.expand, children: [
          if (url != null)
            PlayerView(
              key: ValueKey('$url|${controller.reloadKey}'),
              url: url,
              onMessage: controller.onPlayerMessage,
              remote: controller.remote,
            )
          else
            Center(child: controller.error != null
                ? Padding(padding: const EdgeInsets.all(16), child: Text(controller.error!, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white70)))
                : const CircularProgressIndicator()),
          ?overlay,
          if (landscape && exitButton)
            Positioned(
              right: 8, top: 8,
              child: SafeArea(
                child: IconButton.filledTonal(
                  onPressed: exitFullscreen,
                  icon: const Icon(Icons.fullscreen_exit_rounded),
                  tooltip: 'Exit fullscreen',
                  style: IconButton.styleFrom(backgroundColor: Colors.black54, foregroundColor: Colors.white),
                ),
              ),
            ),
        ]),
      ),
    );
  }
}

void enterFullscreen() {
  SystemChrome.setPreferredOrientations([DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight]);
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
}

void exitFullscreen() {
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  // Hand rotation back to the phone once it's upright again.
  Future.delayed(const Duration(seconds: 2), () => SystemChrome.setPreferredOrientations([]));
}

// Under the player: what's happening with your spot.
class SpotLine extends StatelessWidget {
  const SpotLine({super.key, required this.controller});
  final WatchController controller;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final w = controller;
    final style = TextStyle(fontSize: 13, color: c.boneMuted, fontFeatures: tnum);
    final resumed = (w.start ?? 0) > 0 && w.source.resumes ? w.start! : 0.0;
    final rows = <Widget>[
      if (w.docLoaded && w.doc == null && w.details != null)
        Row(children: [
          Expanded(child: Text("Not in your library, so your spot isn't saved.", style: style)),
          TextButton.icon(onPressed: w.addToLibrary, icon: const Icon(Icons.add_rounded, size: 18), label: const Text('Add and track')),
        ]),
      if (w.doc != null && resumed > 0)
        Row(children: [
          Text('Resumed at ${clock(resumed)}', style: style),
          const SizedBox(width: 4),
          TextButton.icon(
            style: TextButton.styleFrom(foregroundColor: c.accent),
            onPressed: w.startOver, icon: const Icon(Icons.replay_rounded, size: 17), label: const Text('Start over'),
          ),
        ]),
      if (w.doc != null && resumed == 0 && w.savedHere != null && !w.source.resumes)
        Text("You stopped at ${clock(w.savedHere!.position)}. This server can't jump there, so skip ahead in the player.", style: style),
      if (w.doc != null && w.source.tracks && (w.liveDuration ?? 0) > 0 && !w.finished)
        Row(children: [
          Icon(Icons.monitor_heart_outlined, size: 15, color: c.watching),
          const SizedBox(width: 6),
          Text('Saving your spot · ${clock(w.liveTime ?? 0)} / ${clock(w.liveDuration!)}', style: style),
        ]),
      if (w.doc != null && !w.source.tracks)
        Text("This server doesn't report progress. Servers with the pulse icon save your spot by themselves.", style: style),
    ];
    if (rows.isEmpty) return const SizedBox(height: 4);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [for (final r in rows) Padding(padding: const EdgeInsets.only(bottom: 4), child: r)]),
    );
  }
}

class FinishedMoviePrompt extends StatelessWidget {
  const FinishedMoviePrompt({super.key, required this.controller});
  final WatchController controller;
  @override
  Widget build(BuildContext context) {
    final w = controller;
    if (!w.finished || w.isSeries || w.doc == null || w.doc!.status == TitleStatus.completed) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 8, 16, 0),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: context.colors.ink800, borderRadius: BorderRadius.circular(16)),
      child: Row(children: [
        Expanded(child: Text('Finished ${w.title}?', style: const TextStyle(fontSize: 15))),
        FilledButton.icon(onPressed: w.markMovieWatched, icon: const Icon(Icons.check_rounded), label: const Text('Mark watched')),
      ]),
    );
  }
}

// Previous / next with the episode's name.
class EpisodeSteps extends StatelessWidget {
  const EpisodeSteps({super.key, required this.controller});
  final WatchController controller;

  Widget _step(BuildContext context, bool forward, Ep? target) {
    final c = context.colors;
    final w = controller;
    final name = w.nameOf(target);
    return Expanded(
      child: Material(
        color: c.veil.withValues(alpha: 0.06),
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          borderRadius: BorderRadius.circular(14),
          onTap: target == null || !w.canControl ? null : () => w.goTo(target),
          child: Opacity(
            opacity: target == null ? 0.4 : 1,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
              child: Row(children: [
                if (!forward) Icon(Icons.chevron_left_rounded, color: c.boneMuted),
                Expanded(child: Column(crossAxisAlignment: forward ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
                  Text('${forward ? 'Next' : 'Previous'}${target != null ? ' · ${formatEpisode(target)}' : ''}', style: TextStyle(fontSize: 12, color: c.boneDim, fontFeatures: tnum)),
                  Text(target == null ? (forward ? 'Last episode' : 'Start of the series') : (name ?? 'Episode ${target.episode}'),
                      maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                ])),
                if (forward) Icon(Icons.chevron_right_rounded, color: c.boneMuted),
              ]),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!controller.isSeries || controller.current == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
      child: Row(children: [_step(context, false, controller.previous), const SizedBox(width: 8), _step(context, true, controller.next)]),
    );
  }
}

// Servers and the pop-up shield.
class ServerPanel extends StatelessWidget {
  const ServerPanel({super.key, required this.controller, this.inParty = false});
  final WatchController controller;
  final bool inParty;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final w = controller;
    final locked = !w.canControl;
    return ListView(padding: const EdgeInsets.fromLTRB(16, 14, 16, 24), children: [
      if (locked) ...[
        Text('Only the host or an admin can change the server.', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: c.accent)),
        const SizedBox(height: 8),
      ],
      Text(
        inParty
            ? "If one doesn't play, try the next. The pulse icon saves your spot; the bolt syncs automatically."
            : "If one doesn't play, try the next. Servers with the pulse icon save your spot.",
        style: TextStyle(fontSize: 13, color: c.boneDim),
      ),
      const SizedBox(height: 12),
      Wrap(spacing: 8, runSpacing: 8, children: [
        for (final s in sources)
          ChoiceChip(
            selected: s.id == w.source.id,
            onSelected: locked ? null : (_) => w.pickSource(s.id),
            label: Row(mainAxisSize: MainAxisSize.min, children: [
              Text(s.label, style: TextStyle(color: s.id == w.source.id ? c.ink : c.boneMuted)),
              if (s.tracks) ...[const SizedBox(width: 6), Icon(Icons.monitor_heart_outlined, size: 15, color: s.id == w.source.id ? c.ink : c.watching, semanticLabel: 'saves your spot')],
              if (inParty && s.autoStarts) ...[const SizedBox(width: 2), Icon(Icons.bolt_rounded, size: 16, color: s.id == w.source.id ? c.ink : c.completed, semanticLabel: 'syncs automatically')],
            ]),
          ),
      ]),
      if (inParty) ...[
        const SizedBox(height: 14),
        Text(
          w.source.control
              ? "In a party, ${w.source.label} is played, paused and moved by the app itself, so everyone stays on the host's second without reloading."
              : w.source.autoStarts
              ? "In a party, ${w.source.label} syncs automatically: when someone syncs, everyone's player jumps to the same spot and starts by itself."
              : "${w.source.label} has to be synced by hand: after a sync, everyone presses play when the countdown ends${w.source.resumes ? '' : " (it can't jump, so skip to the time shown)"}. Only $autoSyncList sync automatically.",
          style: TextStyle(fontSize: 13, color: w.source.autoStarts ? c.completed : c.accent, height: 1.4),
        ),
      ],
      const SizedBox(height: 18),
      const Divider(),
      const SizedBox(height: 12),
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(Icons.shield_outlined, size: 20, color: c.completed),
        const SizedBox(width: 10),
        Expanded(child: Text("Pop-up ads and redirects are blocked: the player can't open new pages or leave the app.", style: TextStyle(color: c.boneDim, fontSize: 13, height: 1.4))),
      ]),
    ]);
  }
}

// One season's episodes: stills, watched marks, where you stopped, what hasn't aired.
class EpisodeList extends StatefulWidget {
  const EpisodeList({super.key, required this.controller});
  final WatchController controller;
  @override
  State<EpisodeList> createState() => _EpisodeListState();
}

class _EpisodeListState extends State<EpisodeList> {
  int? _season;
  Map<String, dynamic>? _data;
  int? _loadedFor;
  final _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _load(int season) {
    if (_loadedFor == season) return;
    _loadedFor = season;
    _data = null;
    context.read<TmdbService>().season(widget.controller.tmdbId, season).then((d) {
      if (mounted && _loadedFor == season) setState(() => _data = d);
    }).catchError((_) {
      if (mounted) setState(() => _data = {'episodes': []});
    });
  }

  @override
  Widget build(BuildContext context) {
    final w = widget.controller;
    final c = context.colors;
    final current = w.current;
    if (current == null || w.seasons.isEmpty) return const Center(child: CircularProgressIndicator());
    final season = _season ?? current.season;
    _load(season);
    final watched = parseEpisode(w.doc?.pauseAt);
    final saved = parseEpisode(w.doc?.playback?.at);
    final today = DateTime.now().toIso8601String().substring(0, 10);
    final episodes = (_data?['episodes'] as List?) ?? [];

    return Column(children: [
      if (!w.canControl)
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
          child: Text('Only the host or an admin can change the episode.', style: TextStyle(fontSize: 13, color: c.accent)),
        ),
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
        child: Row(children: [
          Expanded(
            child: DropdownButtonFormField<int>(
              initialValue: season,
              isExpanded: true,
              decoration: const InputDecoration(contentPadding: EdgeInsets.symmetric(horizontal: 14, vertical: 10)),
              items: [for (final s in w.seasons) DropdownMenuItem(value: s['season_number'] as int, child: Text('${s['name']} · ${s['episode_count']} ep', overflow: TextOverflow.ellipsis))],
              onChanged: (v) => setState(() => _season = v),
            ),
          ),
        ]),
      ),
      Expanded(
        child: _data == null
            ? const Center(child: CircularProgressIndicator())
            : episodes.isEmpty
                ? Center(child: Text('No episode list for this season.', style: TextStyle(color: c.boneDim)))
                : ListView.builder(
                    controller: _scroll,
                    padding: const EdgeInsets.fromLTRB(8, 4, 8, 24),
                    itemCount: episodes.length,
                    itemBuilder: (context, i) {
                      final e = episodes[i];
                      final ep = Ep(season, e['episode_number'] as int);
                      final isCurrent = ep == current;
                      final isWatched = watched != null && !ep.isAfter(watched);
                      final air = '${e['air_date'] ?? ''}';
                      final unaired = air.isEmpty || air.compareTo(today) > 0;
                      final p = w.doc?.playback;
                      final partial = saved == ep && p != null && p.duration > 0 ? p.position / p.duration : 0.0;
                      final sub = unaired
                          ? (air.isNotEmpty ? 'Airs ${shortDate(air)}' : 'Date TBA')
                          : [
                              if ((e['runtime'] ?? 0) > 0) runtime(e['runtime']),
                              isWatched ? 'Watched' : partial > 0 ? timeLeft(p!.position, p.duration) : shortDate(air),
                            ].where((s) => s.isNotEmpty).join(' · ');
                      return Opacity(
                        opacity: unaired && !isCurrent ? 0.45 : 1,
                        child: Material(
                          color: isCurrent ? c.veil.withValues(alpha: 0.09) : Colors.transparent,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(14),
                            side: isCurrent ? BorderSide(color: c.marquee.withValues(alpha: 0.6)) : BorderSide.none,
                          ),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(14),
                            onTap: (unaired && !isCurrent) || !w.canControl ? null : () => w.goTo(ep),
                            child: Padding(
                              padding: const EdgeInsets.all(8),
                              child: Row(children: [
                                SizedBox(
                                  width: 112,
                                  child: Stack(children: [
                                    Artwork(path: e['still_path'], title: '', backdrop: true, size: 'w300', radius: 9),
                                    if (isWatched && !isCurrent)
                                      Positioned.fill(child: Container(
                                        decoration: BoxDecoration(color: c.scrim.withValues(alpha: 0.55), borderRadius: BorderRadius.circular(9)),
                                        child: Icon(Icons.check_rounded, color: c.onScrim),
                                      )),
                                    if (isCurrent) Positioned(left: 6, top: 6, child: Pill(color: c.marquee, textColor: c.marqueeInk, child: const Text('Playing'))),
                                    if (partial > 0) Positioned(left: 6, right: 6, bottom: 6, child: WatchProgress(partial)),
                                  ]),
                                ),
                                const SizedBox(width: 12),
                                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                  Text.rich(TextSpan(children: [
                                    TextSpan(text: '${e['episode_number']}. ', style: TextStyle(color: c.boneDim)),
                                    TextSpan(text: '${e['name']}'),
                                  ]), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 14.5, fontFeatures: tnum)),
                                  const SizedBox(height: 3),
                                  Text(sub, style: TextStyle(fontSize: 12.5, color: c.boneDim, fontFeatures: tnum)),
                                ])),
                              ]),
                            ),
                          ),
                        ),
                      );
                    },
                  ),
      ),
    ]);
  }
}
