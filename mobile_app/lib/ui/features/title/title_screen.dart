import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../../../config.dart';
import '../../../data/repositories/library_repository.dart';
import '../../../data/repositories/social_repository.dart';
import '../../../data/services/tmdb_service.dart';
import '../../../domain/format.dart';
import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/tiles.dart';
import '../../core/widgets.dart';

class TitleScreen extends StatefulWidget {
  const TitleScreen({super.key, required this.type, required this.tmdbId});
  final String type;
  final int tmdbId;
  @override
  State<TitleScreen> createState() => _TitleScreenState();
}

class _TitleScreenState extends State<TitleScreen> {
  late final LibraryRepository _library = context.read<LibraryRepository>();
  Map<String, dynamic>? _details;
  TitleDoc? _doc;
  bool _docLoaded = false;
  String? _error;
  bool _busy = false;
  bool _expanded = false;
  Map<String, TitleStatus> _recsOwned = {};
  bool _refreshed = false;

  bool get _isSeries => widget.type == 'TV_SERIE';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final details = await context.read<TmdbService>().details(widget.tmdbId, widget.type);
      if (!mounted) return;
      setState(() => _details = details);
      final recs = _recs;
      if (recs.isNotEmpty) {
        _library.ownedMap([for (final r in recs) (tmdbId: r['id'] as int, type: libraryType(r['media_type'] ?? (_isSeries ? 'tv' : 'movie')))]).then((o) {
          if (mounted) setState(() => _recsOwned = o);
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
    await _loadDoc();
  }

  Future<void> _loadDoc() async {
    try {
      final doc = await _library.owned(widget.tmdbId, widget.type);
      if (!mounted) return;
      setState(() { _doc = doc; _docLoaded = true; });
      // Fill artwork and facts missing on older saves, once per visit.
      final d = _details;
      if (doc != null && d != null && !_refreshed && (doc.backdrop.isEmpty || doc.rating == 0 || (_isSeries && doc.seasons == 0))) {
        _refreshed = true;
        _library.refreshMeta(doc, toLibraryPayload(d, widget.type));
      }
    } catch (_) {
      if (mounted) setState(() => _docLoaded = true);
    }
  }

  List<Map<String, dynamic>> get _recs => [
        for (final r in (_details?['recommendations']?['results'] as List? ?? []))
          if (r['poster_path'] != null) Map<String, dynamic>.from(r),
      ].take(18).toList();

  Future<void> _run(Future<void> Function() fn) async {
    setState(() => _busy = true);
    try {
      await fn();
    } catch (e) {
      if (mounted) toast(context, '$e', error: true);
    }
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _add(TitleStatus status) => _run(() async {
        final show = await _library.add(toLibraryPayload(_details!, widget.type), status);
        setState(() => _doc = show);
        if (mounted) toast(context, 'Added ${show.title} to ${status.label}', undo: () async { await _library.remove(show); if (mounted) setState(() => _doc = null); });
      });

  Future<void> _setStatus(TitleStatus status) => _run(() async {
        final previous = _doc!;
        if (previous.status == status) return;
        final show = await _library.update(previous, {'status': status.key});
        setState(() => _doc = show);
        if (mounted) {
          toast(context, '${show.title} moved to ${status.label}', undo: () async {
            final back = await _library.update(show, {'status': previous.status.key});
            if (mounted) setState(() => _doc = back);
          });
        }
      });

  Future<void> _saveProgress(String value) => _run(() async {
        final show = await _library.update(_doc!, {'pauseAt': value});
        setState(() => _doc = show);
        if (mounted) toast(context, 'Progress saved: ${displayEpisode(value)}');
      });

  Future<void> _next() => _run(() async {
        final (show, text) = await _library.bumpEpisode(_doc!, _details?['seasons']);
        setState(() => _doc = show);
        if (mounted) toast(context, text);
      });

  Future<void> _remove() => _run(() async {
        final doc = _doc!;
        await _library.remove(doc);
        setState(() => _doc = null);
        if (mounted) toast(context, 'Removed ${doc.title}', undo: () async { await _library.restore(doc); await _loadDoc(); });
      });

  @override
  Widget build(BuildContext context) {
    final d = _details;
    if (_error != null && d == null) {
      return Scaffold(appBar: AppBar(), body: ErrorRetry(message: _error!, onRetry: _load));
    }
    if (d == null) {
      return Scaffold(
        appBar: AppBar(),
        body: ListView(padding: pagePad, children: const [Skeleton(aspectRatio: 16 / 9), SizedBox(height: 20), Skeleton(height: 44, width: 240), SizedBox(height: 14), Skeleton(height: 120)]),
      );
    }

    final c = context.colors;
    final title = '${d['title'] ?? d['name'] ?? ''}';
    final date = '${(_isSeries ? d['first_air_date'] : d['release_date']) ?? ''}';
    final cert = certification(d, widget.type);
    final trailer = pickTrailer(d['videos']?['results'] as List? ?? []);
    final doc = _doc;
    final progress = playbackInfo(doc);
    final watch = watchPath(widget.type, widget.tmdbId);
    final top = MediaQuery.paddingOf(context).top;

    return Scaffold(
      body: CustomScrollView(slivers: [
        SliverAppBar(
          pinned: true,
          expandedHeight: 250,
          backgroundColor: c.ink,
          leading: Padding(
            padding: const EdgeInsets.all(6),
            child: IconButton.filledTonal(onPressed: () => context.pop(), icon: const Icon(Icons.arrow_back_rounded), tooltip: 'Back',
                style: IconButton.styleFrom(backgroundColor: c.scrim.withValues(alpha: 0.55), foregroundColor: c.onScrim)),
          ),
          flexibleSpace: FlexibleSpaceBar(
            background: Stack(fit: StackFit.expand, children: [
              if (d['backdrop_path'] != null)
                CachedNetworkImage(imageUrl: tmdbImage(d['backdrop_path'], 'w1280')!, fit: BoxFit.cover, alignment: const Alignment(0, -0.3)),
              DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(
                begin: Alignment.bottomCenter, end: Alignment.topCenter,
                colors: [c.ink, c.ink.withValues(alpha: 0.35), c.ink.withValues(alpha: 0.15)],
              ))),
              SizedBox(height: top),
            ]),
          ),
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 0),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                SizedBox(width: 92, child: Artwork(path: d['poster_path'], title: title, size: 'w185')),
                const SizedBox(width: 14),
                Expanded(child: Text(title, style: display(context, 42))),
              ]),
              const SizedBox(height: 12),
              Wrap(spacing: 10, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                if (releaseDate(date).isNotEmpty) Text(releaseDate(date), style: TextStyle(color: c.boneMuted, fontFeatures: tnum)),
                Text(_isSeries ? 'Series' : 'Movie', style: TextStyle(color: c.boneMuted)),
                if (cert.isNotEmpty)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                    decoration: BoxDecoration(border: Border.all(color: c.veil.withValues(alpha: 0.25)), borderRadius: BorderRadius.circular(4)),
                    child: Text(cert, style: TextStyle(fontSize: 12.5, color: c.boneMuted)),
                  ),
                if (!_isSeries && (d['runtime'] ?? 0) > 0) Text(runtime(d['runtime']), style: TextStyle(color: c.boneMuted, fontFeatures: tnum)),
                if (_isSeries && (d['number_of_seasons'] ?? 0) > 0)
                  Text('${d['number_of_seasons']} season${d['number_of_seasons'] > 1 ? 's' : ''} · ${d['number_of_episodes']} episodes', style: TextStyle(color: c.boneMuted, fontFeatures: tnum)),
                if ((d['vote_average'] ?? 0) > 0) Rating((d['vote_average'] as num).toDouble(), color: c.boneMuted),
              ]),
              if ((d['genres'] as List? ?? []).isNotEmpty) ...[
                const SizedBox(height: 12),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  for (final g in d['genres'] as List)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(color: c.veil.withValues(alpha: 0.07), borderRadius: BorderRadius.circular(99)),
                      child: Text('${g['name']}', style: const TextStyle(fontSize: 13.5)),
                    ),
                ]),
              ],
              if (_isSeries) _AiringInfo(details: d),
              const SizedBox(height: 18),
              FilledButton.icon(
                style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
                onPressed: () => context.push(watch),
                icon: const Icon(Icons.play_arrow_rounded),
                label: Text(doc != null ? playLabel(doc) : 'Watch now'),
              ),
              if (progress != null) ...[
                const SizedBox(height: 8),
                Row(children: [
                  Expanded(child: WatchProgress(progress.position / progress.duration, track: c.veil.withValues(alpha: 0.15))),
                  const SizedBox(width: 10),
                  Text(timeLeft(progress.position, progress.duration), style: TextStyle(fontSize: 12.5, color: c.boneDim, fontFeatures: tnum)),
                ]),
              ],
              const SizedBox(height: 10),
              Row(children: [
                Expanded(child: OutlinedButton.icon(onPressed: () => context.push('$watch?together=1'), icon: const Icon(Icons.groups_rounded), label: const Text('Watch together'))),
                if (trailer != null) ...[
                  const SizedBox(width: 10),
                  Expanded(child: OutlinedButton.icon(onPressed: () => _showTrailer(context, trailer), icon: const Icon(Icons.movie_outlined), label: const Text('Trailer'))),
                ],
              ]),
              _FriendsWithTitle(type: widget.type, tmdbId: widget.tmdbId),
              const SizedBox(height: 20),
              _libraryPanel(context, d),
              if ((d['overview'] ?? '').toString().isNotEmpty || (d['tagline'] ?? '').toString().isNotEmpty) ...[
                const SizedBox(height: 28),
                SectionHeader('Story', padding: EdgeInsets.zero),
                if ((d['tagline'] ?? '').toString().isNotEmpty) Padding(padding: const EdgeInsets.only(top: 6), child: Text('${d['tagline']}', style: const TextStyle(fontWeight: FontWeight.w600))),
                if ((d['overview'] ?? '').toString().isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text('${d['overview']}', maxLines: _expanded ? null : 4, overflow: _expanded ? null : TextOverflow.ellipsis,
                      style: TextStyle(color: c.boneMuted, fontSize: 15.5, height: 1.5)),
                  if ('${d['overview']}'.length > 240)
                    TextButton(
                      style: TextButton.styleFrom(padding: EdgeInsets.zero, foregroundColor: c.accent),
                      onPressed: () => setState(() => _expanded = !_expanded),
                      child: Text(_expanded ? 'Show less' : 'Read more'),
                    ),
                ],
                _credits(context, d),
              ],
              if (_isSeries) ...[
                const SizedBox(height: 24),
                _Seasons(tmdbId: widget.tmdbId, seasons: regularSeasons(d['seasons']), pauseAt: doc?.pauseAt),
              ],
            ]),
          ),
        ),
        SliverToBoxAdapter(child: _Cast(credits: d['credits'])),
        if (_recs.isNotEmpty)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.only(top: 24),
              child: Shelf(title: 'More like this', children: [
                for (final r in _recs)
                  Builder(builder: (context) {
                    final t = libraryType(r['media_type'] ?? (_isSeries ? 'tv' : 'movie'));
                    return DiscoverTile(
                      item: r, type: t, owned: _recsOwned['$t:${r['id']}'], width: 136,
                      onAdd: (s) async {
                        try {
                          final genres = await context.read<TmdbService>().genres();
                          await _library.add(toLibraryPayload(r, t, [for (final g in (r['genre_ids'] as List? ?? [])) ?genres[g]]), s);
                          if (mounted) setState(() => _recsOwned['$t:${r['id']}'] = s);
                        } catch (e) {
                          if (context.mounted) toast(context, '$e', error: true);
                        }
                      },
                    );
                  }),
              ]),
            ),
          ),
        SliverToBoxAdapter(child: SizedBox(height: MediaQuery.paddingOf(context).bottom + 32)),
      ]),
    );
  }

  Widget _credits(BuildContext context, Map<String, dynamic> d) {
    final names = _isSeries
        ? [for (final c in (d['created_by'] as List? ?? [])) '${c['name']}']
        : [for (final c in (d['credits']?['crew'] as List? ?? [])) if (c['job'] == 'Director') '${c['name']}'];
    if (names.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Text.rich(TextSpan(children: [
        TextSpan(text: _isSeries ? 'Created by ' : 'Directed by '),
        TextSpan(text: names.join(', '), style: TextStyle(color: context.colors.bone)),
      ]), style: TextStyle(fontSize: 14, color: context.colors.boneDim)),
    );
  }

  Widget _libraryPanel(BuildContext context, Map<String, dynamic> d) {
    final c = context.colors;
    final doc = _doc;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: c.ink800, borderRadius: BorderRadius.circular(18)),
      child: !_docLoaded
          ? const Skeleton(height: 44)
          : doc == null
              ? Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                  FilledButton.icon(onPressed: _busy ? null : () => _add(TitleStatus.toWatch), icon: const Icon(Icons.add_rounded), label: const Text('Add to library')),
                  const SizedBox(height: 8),
                  Row(children: [
                    Expanded(child: OutlinedButton(onPressed: _busy ? null : () => _add(TitleStatus.watching), child: const Text("I'm watching it"))),
                    const SizedBox(width: 8),
                    Expanded(child: OutlinedButton(onPressed: _busy ? null : () => _add(TitleStatus.completed), child: const Text('Already seen'))),
                  ]),
                ])
              : Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Label('In your library as'),
                  const SizedBox(height: 8),
                  Wrap(spacing: 8, runSpacing: 8, children: [
                    for (final s in TitleStatus.values)
                      ChoiceChip(
                        selected: doc.status == s,
                        onSelected: _busy ? null : (_) => _setStatus(s),
                        avatar: StatusMark(s, size: 16),
                        label: Text(s.label, style: TextStyle(color: doc.status == s ? c.ink : c.boneMuted)),
                      ),
                  ]),
                  if (_isSeries) ...[
                    const SizedBox(height: 18),
                    const Label('Where you are'),
                    const SizedBox(height: 8),
                    _ProgressEditor(key: ValueKey(doc.pauseAt), pauseAt: doc.pauseAt, seasons: d['seasons'], busy: _busy, onSave: _saveProgress, onNext: _next),
                  ],
                  if (!_isSeries && (doc.status == TitleStatus.watching || doc.pauseAt.isNotEmpty)) ...[
                    const SizedBox(height: 18),
                    _MovieNote(key: ValueKey(doc.pauseAt), value: doc.pauseAt, onSave: _saveProgress),
                  ],
                  const SizedBox(height: 10),
                  const Divider(),
                  TextButton.icon(
                    style: TextButton.styleFrom(foregroundColor: c.danger, padding: EdgeInsets.zero),
                    onPressed: _busy ? null : _remove,
                    icon: const Icon(Icons.delete_outline_rounded, size: 20),
                    label: const Text('Remove from library'),
                  ),
                ]),
    );
  }
}

void _showTrailer(BuildContext context, Map<String, dynamic> video) {
  final controller = WebViewController()
    ..setJavaScriptMode(JavaScriptMode.unrestricted)
    ..setBackgroundColor(Colors.black)
    ..loadRequest(Uri.parse('https://www.youtube-nocookie.com/embed/${video['key']}?autoplay=1&rel=0&playsinline=1'));
  showDialog(
    context: context,
    builder: (_) => Dialog(
      backgroundColor: Colors.black,
      insetPadding: const EdgeInsets.symmetric(horizontal: 12),
      clipBehavior: Clip.antiAlias,
      child: AspectRatio(aspectRatio: 16 / 9, child: WebViewWidget(controller: controller)),
    ),
  );
}

class _AiringInfo extends StatelessWidget {
  const _AiringInfo({required this.details});
  final Map<String, dynamic> details;
  @override
  Widget build(BuildContext context) {
    final next = details['next_episode_to_air'];
    final c = context.colors;
    String code(Map e) => formatEpisode(Ep(e['season_number'], e['episode_number']));
    String? text;
    if (next != null) {
      final when = next['air_date'] != null ? 'airs ${shortDate(next['air_date'])}' : 'date TBA';
      text = 'Next episode ${code(next)} · $when';
    } else if (details['status'] == 'Ended' || details['status'] == 'Canceled') {
      text = details['status'] == 'Ended' ? 'Series ended' : 'Series canceled';
    } else if (details['status'] == 'Returning Series') {
      text = 'Returning, date TBA';
    }
    if (text == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Row(children: [
        Icon(Icons.event_outlined, size: 16, color: c.boneDim),
        const SizedBox(width: 8),
        Expanded(child: Text(text, style: TextStyle(color: c.boneMuted, fontSize: 14, fontFeatures: tnum))),
      ]),
    );
  }
}

// Season and episode steppers, bounded by TMDB's episode counts.
class _ProgressEditor extends StatefulWidget {
  const _ProgressEditor({super.key, required this.pauseAt, required this.seasons, required this.busy, required this.onSave, required this.onNext});
  final String pauseAt;
  final List? seasons;
  final bool busy;
  final ValueChanged<String> onSave;
  final VoidCallback onNext;
  @override
  State<_ProgressEditor> createState() => _ProgressEditorState();
}

class _ProgressEditorState extends State<_ProgressEditor> {
  late Ep _ep = parseEpisode(widget.pauseAt) ?? const Ep(1, 0);
  List<Map<String, dynamic>> get _seasons => regularSeasons(widget.seasons);
  int get _maxSeason => _seasons.isEmpty ? 99 : _seasons.last['season_number'] as int;
  int _maxEpisode(int season) => (_seasons.where((s) => s['season_number'] == season).firstOrNull?['episode_count'] as int?) ?? 999;

  Widget _stepper(String label, int value, int min, int max, ValueChanged<int> onChanged) {
    final c = context.colors;
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
        decoration: BoxDecoration(color: c.ink700, borderRadius: BorderRadius.circular(14)),
        child: Row(children: [
          IconButton(onPressed: value > min ? () => onChanged(value - 1) : null, icon: const Icon(Icons.remove_rounded), tooltip: 'Previous $label'),
          Expanded(child: Column(children: [
            Text(label, style: TextStyle(fontSize: 11.5, color: c.boneDim)),
            Text('$value', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, fontFeatures: tnum)),
          ])),
          IconButton(onPressed: value < max ? () => onChanged(value + 1) : null, icon: const Icon(Icons.add_rounded), tooltip: 'Next $label'),
        ]),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final code = _ep.episode == 0 ? '' : formatEpisode(_ep);
    final dirty = code.isNotEmpty && code != formatEpisode(parseEpisode(widget.pauseAt) ?? const Ep(0, 0));
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        _stepper('Season', _ep.season, 1, _maxSeason, (v) => setState(() => _ep = Ep(v, _ep.episode.clamp(0, _maxEpisode(v))))),
        const SizedBox(width: 8),
        _stepper('Episode', _ep.episode, 0, _maxEpisode(_ep.season), (v) => setState(() => _ep = Ep(_ep.season, v))),
      ]),
      const SizedBox(height: 10),
      Row(children: [
        Expanded(child: OutlinedButton(onPressed: dirty && !widget.busy ? () => widget.onSave(code) : null, child: const Text('Save'))),
        const SizedBox(width: 8),
        Expanded(child: FilledButton.icon(onPressed: widget.busy ? null : widget.onNext, icon: const Icon(Icons.skip_next_rounded), label: const Text('Next episode'))),
      ]),
    ]);
  }
}

class _MovieNote extends StatefulWidget {
  const _MovieNote({super.key, required this.value, required this.onSave});
  final String value;
  final ValueChanged<String> onSave;
  @override
  State<_MovieNote> createState() => _MovieNoteState();
}

class _MovieNoteState extends State<_MovieNote> {
  late final _text = TextEditingController(text: widget.value)..addListener(() => setState(() {}));
  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: TextField(controller: _text, maxLength: 40, decoration: const InputDecoration(labelText: 'Stopped at', hintText: 'e.g. 1h12', counterText: ''))),
        const SizedBox(width: 8),
        SizedBox(height: 52, child: OutlinedButton(onPressed: _text.text == widget.value ? null : () => widget.onSave(_text.text), child: const Text('Save'))),
      ]);
}

class _FriendsWithTitle extends StatefulWidget {
  const _FriendsWithTitle({required this.type, required this.tmdbId});
  final String type;
  final int tmdbId;
  @override
  State<_FriendsWithTitle> createState() => _FriendsWithTitleState();
}

class _FriendsWithTitleState extends State<_FriendsWithTitle> {
  List<Map<String, dynamic>>? _rows;
  @override
  void initState() {
    super.initState();
    context.read<SocialRepository>().titleFriends(widget.type, widget.tmdbId).then((r) {
      if (mounted) setState(() => _rows = r);
    }).catchError((_) {});
  }

  @override
  Widget build(BuildContext context) {
    final rows = _rows ?? [];
    if (rows.isEmpty) return const SizedBox.shrink();
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.only(top: 18),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Label('Friends with this'),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final r in rows)
            Builder(builder: (context) {
              final user = PublicUser.fromJson(r['user']);
              final status = TitleStatus.from(r['status']);
              final at = '${r['pauseAt'] ?? ''}';
              return ActionChip(
                onPressed: () => context.push('/user/${user.id}'),
                avatar: Avatar(seed: user.avatarSeed, size: 24),
                label: Row(mainAxisSize: MainAxisSize.min, children: [
                  Flexible(child: Text(user.username, overflow: TextOverflow.ellipsis, style: TextStyle(color: c.bone, fontWeight: FontWeight.w600))),
                  const SizedBox(width: 6),
                  StatusMark(status, size: 13),
                  const SizedBox(width: 4),
                  Text(widget.type == 'TV_SERIE' && at.isNotEmpty && (status == TitleStatus.watching || status == TitleStatus.waiting) ? displayEpisode(at) : status.label,
                      style: TextStyle(color: c.boneMuted, fontFeatures: tnum)),
                ]),
              );
            }),
        ]),
      ]),
    );
  }
}

class _Seasons extends StatelessWidget {
  const _Seasons({required this.tmdbId, required this.seasons, required this.pauseAt});
  final int tmdbId;
  final List<Map<String, dynamic>> seasons;
  final String? pauseAt;
  @override
  Widget build(BuildContext context) {
    final watched = parseEpisode(pauseAt);
    final c = context.colors;
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      SectionHeader('Seasons', padding: EdgeInsets.zero),
      const SizedBox(height: 8),
      for (final s in seasons)
        Container(
          margin: const EdgeInsets.only(bottom: 8),
          decoration: BoxDecoration(color: c.ink800, borderRadius: BorderRadius.circular(14)),
          clipBehavior: Clip.antiAlias,
          child: ExpansionTile(
            shape: const Border(), collapsedShape: const Border(),
            title: Text('${s['name']}', style: const TextStyle(fontWeight: FontWeight.w600)),
            subtitle: Text(
              [
                '${s['episode_count']} episodes',
                if (watched != null && watched.season > (s['season_number'] as int)) 'Watched'
                else if (watched != null && watched.season == s['season_number']) '${watched.episode} watched',
              ].join(' · '),
              style: TextStyle(color: c.boneDim, fontSize: 13, fontFeatures: tnum),
            ),
            children: [_SeasonEpisodes(tmdbId: tmdbId, season: s['season_number'], watched: watched)],
          ),
        ),
    ]);
  }
}

class _SeasonEpisodes extends StatelessWidget {
  const _SeasonEpisodes({required this.tmdbId, required this.season, required this.watched});
  final int tmdbId;
  final int season;
  final Ep? watched;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return FutureBuilder(
      future: context.read<TmdbService>().season(tmdbId, season),
      builder: (context, snap) {
        if (!snap.hasData) return const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator()));
        final eps = snap.data!['episodes'] as List? ?? [];
        return Column(children: [
          for (final e in eps)
            ListTile(
              onTap: () => context.push('/watch/TV_SERIE/$tmdbId?s=$season&e=${e['episode_number']}'),
              leading: SizedBox(
                width: 96,
                child: Stack(children: [
                  Artwork(path: e['still_path'], title: '', backdrop: true, size: 'w300', radius: 8),
                  if (watched != null && !Ep(season, e['episode_number']).isAfter(watched!))
                    Positioned.fill(child: Container(
                      decoration: BoxDecoration(color: c.scrim.withValues(alpha: 0.55), borderRadius: BorderRadius.circular(8)),
                      child: Icon(Icons.check_rounded, color: c.onScrim, size: 20),
                    )),
                ]),
              ),
              title: Text('${e['episode_number']}. ${e['name']}', maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14.5)),
              subtitle: Text(
                [if ((e['runtime'] ?? 0) > 0) runtime(e['runtime']), shortDate(e['air_date'])].where((s) => s.isNotEmpty).join(' · '),
                style: TextStyle(color: c.boneDim, fontSize: 12.5, fontFeatures: tnum),
              ),
            ),
          const SizedBox(height: 8),
        ]);
      },
    );
  }
}

class _Cast extends StatelessWidget {
  const _Cast({required this.credits});
  final dynamic credits;
  @override
  Widget build(BuildContext context) {
    final cast = [for (final p in (credits?['cast'] as List? ?? [])) p].take(16).toList();
    if (cast.isEmpty) return const SizedBox.shrink();
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.only(top: 28),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const SectionHeader('Cast'),
        const SizedBox(height: 10),
        SizedBox(
          height: 150,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: pagePad,
            itemCount: cast.length,
            separatorBuilder: (_, _) => const SizedBox(width: 12),
            itemBuilder: (_, i) {
              final p = cast[i];
              final img = tmdbImage(p['profile_path'], 'w185');
              return SizedBox(
                width: 84,
                child: Column(children: [
                  ClipOval(
                    child: SizedBox(
                      width: 72, height: 72,
                      child: img == null
                          ? Container(color: c.ink700, child: Icon(Icons.person_rounded, color: c.boneDim))
                          : CachedNetworkImage(imageUrl: img, fit: BoxFit.cover),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text('${p['name']}', maxLines: 1, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                  Text('${p['character'] ?? ''}', maxLines: 2, overflow: TextOverflow.ellipsis, textAlign: TextAlign.center, style: TextStyle(fontSize: 12, color: c.boneDim)),
                ]),
              );
            },
          ),
        ),
      ]),
    );
  }
}
