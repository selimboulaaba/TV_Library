import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../config.dart';
import '../../../data/repositories/library_repository.dart';
import '../../../data/services/tmdb_service.dart';
import '../../../domain/format.dart';
import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/tiles.dart';
import '../../core/widgets.dart';
import '../account/profile_sheet.dart';

const _rows = [TitleStatus.watching, TitleStatus.toWatch, TitleStatus.waiting, TitleStatus.completed];

// What you're watching first, then your shelves, then what's trending.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  Map<TitleStatus, LibraryPage>? _rows_;
  List<Map<String, dynamic>>? _trending;
  Map<String, TitleStatus> _owned = {};
  String? _error;
  int _seen = -1;
  late final LibraryRepository _library = context.read<LibraryRepository>();

  @override
  void initState() {
    super.initState();
    _library.addListener(_onLibrary);
    _load();
    _loadTrending();
  }

  @override
  void dispose() {
    _library.removeListener(_onLibrary);
    super.dispose();
  }

  void _onLibrary() {
    if (_library.version != _seen) _load();
  }

  Future<void> _load() async {
    _seen = _library.version;
    try {
      final pages = await Future.wait([for (final s in _rows) _library.shows(status: s.key, sort: 'updated', limit: s == TitleStatus.watching ? 20 : 24)]);
      if (!mounted) return;
      setState(() { _rows_ = {for (var i = 0; i < _rows.length; i++) _rows[i]: pages[i]}; _error = null; });
      _refreshOwned();
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _loadTrending() async {
    try {
      final data = await context.read<TmdbService>().trending();
      final list = [for (final r in data['results'] as List) if (r['media_type'] != 'person' && r['poster_path'] != null) Map<String, dynamic>.from(r)];
      if (!mounted) return;
      setState(() => _trending = list);
      _refreshOwned();
    } catch (_) {
      if (mounted) setState(() => _trending = []);
    }
  }

  Future<void> _refreshOwned() async {
    final t = _trending;
    if (t == null || t.isEmpty) return;
    final owned = await _library.ownedMap([for (final i in t) (tmdbId: i['id'] as int, type: libraryType(i['media_type']))]);
    if (mounted) setState(() => _owned = owned);
  }

  Future<void> _addTrending(Map<String, dynamic> item, TitleStatus status) async {
    final type = libraryType(item['media_type']);
    try {
      final genres = await context.read<TmdbService>().genres();
      final names = [for (final id in (item['genre_ids'] as List? ?? [])) ?genres[id]];
      final show = await _library.add(toLibraryPayload(item, type, names), status);
      if (!mounted) return;
      setState(() => _owned['$type:${item['id']}'] = status);
      toast(context, 'Added ${show.title} to ${status.label}', undo: () => _library.remove(show));
    } catch (e) {
      if (mounted) toast(context, '$e', error: true);
    }
  }

  Future<void> _refresh() async {
    await Future.wait([_load(), _loadTrending(), _library.syncAiring()]);
  }

  @override
  Widget build(BuildContext context) {
    final rows = _rows_;
    final watching = rows?[TitleStatus.watching]?.shows ?? [];
    final total = rows == null ? 0 : rows.values.fold<int>(0, (n, p) => n + p.total);
    final heroDoc = watching.firstOrNull ?? rows?[TitleStatus.toWatch]?.shows.firstOrNull;
    final heroTrend = heroDoc == null ? _trending?.firstOrNull : null;

    return RefreshIndicator(
      onRefresh: _refresh,
      edgeOffset: MediaQuery.paddingOf(context).top,
      child: CustomScrollView(slivers: [
        SliverToBoxAdapter(
          child: rows == null && _error == null
              ? const _HeroSkeleton()
              : heroDoc != null
                  ? _Hero(doc: heroDoc)
                  : heroTrend != null
                      ? _TrendingHero(item: heroTrend, owned: _owned['${libraryType(heroTrend['media_type'])}:${heroTrend['id']}'], onAdd: (s) => _addTrending(heroTrend, s))
                      : const _HeroSkeleton(),
        ),
        if (_error != null) SliverToBoxAdapter(child: ErrorRetry(message: _error!, onRetry: _load)),
        if (rows != null && total == 0)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
              child: EmptyState(
                title: 'Your shelf is empty',
                message: "Add something you're watching now, or something a friend told you about. Tap + on any poster below, or search for a title.",
                action: FilledButton.icon(onPressed: () => context.go('/discover'), icon: const Icon(Icons.search_rounded), label: const Text('Find a title')),
              ),
            ),
          ),
        if (rows != null)
          for (final s in _rows)
            if ((rows[s]?.shows ?? []).isNotEmpty)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.only(top: 22),
                  child: Shelf(
                    title: s.row,
                    count: rows[s]!.total,
                    icon: StatusMark(s, size: 20),
                    height: s == TitleStatus.watching ? 180 : null,
                    seeAll: () => context.go('/library?status=${s.key}'),
                    children: [
                      for (final doc in rows[s]!.shows)
                        s == TitleStatus.watching ? ContinueTile(doc: doc, width: 290) : LibraryTile(doc: doc, width: 136),
                    ],
                  ),
                ),
              ),
        if (rows == null && _error == null)
          const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.only(top: 22), child: _ShelfSkeleton())),
        if ((_trending ?? []).isNotEmpty)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.only(top: 22),
              child: Shelf(
                title: 'Trending this week',
                seeAll: () => context.go('/discover'),
                children: [
                  for (final item in _trending!)
                    DiscoverTile(
                      item: item,
                      type: libraryType(item['media_type']),
                      owned: _owned['${libraryType(item['media_type'])}:${item['id']}'],
                      onAdd: (s) => _addTrending(item, s),
                      width: 136,
                    ),
                ],
              ),
            ),
          ),
        const SliverToBoxAdapter(child: SizedBox(height: 32)),
      ]),
    );
  }
}

class _HeroFrame extends StatelessWidget {
  const _HeroFrame({required this.backdrop, required this.child});
  final String? backdrop;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final top = MediaQuery.paddingOf(context).top;
    return Stack(children: [
      Positioned.fill(
        child: backdrop == null || backdrop!.isEmpty
            ? ColoredBox(color: c.ink800)
            : CachedNetworkImage(imageUrl: tmdbImage(backdrop, 'w1280')!, fit: BoxFit.cover, alignment: const Alignment(0, -0.4), fadeInDuration: const Duration(milliseconds: 300)),
      ),
      Positioned.fill(child: DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(
        begin: Alignment.bottomCenter, end: Alignment.topCenter, stops: const [0, 0.55, 1],
        colors: [c.ink, c.ink.withValues(alpha: 0.6), c.ink.withValues(alpha: 0.25)],
      )))),
      Padding(
        padding: EdgeInsets.fromLTRB(16, top + 4, 4, 0),
        child: Row(children: [
          Icon(Icons.live_tv_rounded, color: c.marquee, size: 24),
          const SizedBox(width: 8),
          Text('TV Library', style: display(context, 26, color: Colors.white)),
          const Spacer(),
          const ProfileButton(),
        ]),
      ),
      Padding(padding: EdgeInsets.fromLTRB(16, top + 150, 16, 8), child: child),
    ]);
  }
}

class _Hero extends StatelessWidget {
  const _Hero({required this.doc});
  final TitleDoc doc;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final library = context.read<LibraryRepository>();
    final p = playbackInfo(doc);
    final status = p != null
        ? '${doc.isSeries ? '${displayEpisode(p.at)}, ' : ''}stopped at ${clock(p.position)}'
        : doc.isSeries && doc.pauseAt.isNotEmpty
            ? 'Watched up to ${displayEpisode(doc.pauseAt)}'
            : !doc.isSeries && doc.pauseAt.isNotEmpty
                ? 'Stopped at ${doc.pauseAt}'
                : doc.status.label;
    return _HeroFrame(
      backdrop: doc.backdrop,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(doc.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: display(context, 56)),
        const SizedBox(height: 8),
        Wrap(spacing: 10, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
          Row(mainAxisSize: MainAxisSize.min, children: [
            StatusMark(doc.status, size: 15),
            const SizedBox(width: 6),
            Text(status, style: const TextStyle(fontWeight: FontWeight.w700, fontFeatures: tnum)),
          ]),
          if (year(doc.date).isNotEmpty) Text(year(doc.date), style: TextStyle(color: c.boneMuted)),
          if (doc.rating > 0) Rating(doc.rating, color: c.boneMuted),
        ]),
        if (p != null) ...[
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: WatchProgress(p.position / p.duration, track: c.veil.withValues(alpha: 0.18))),
            const SizedBox(width: 10),
            Text(timeLeft(p.position, p.duration), style: TextStyle(fontSize: 13, color: c.boneMuted, fontFeatures: tnum)),
          ]),
        ],
        if (doc.description.isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(doc.description, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(color: c.bone.withValues(alpha: 0.85), height: 1.4)),
        ],
        const SizedBox(height: 16),
        Row(children: [
          Expanded(
            child: FilledButton.icon(
              onPressed: () => context.push(watchPath(doc.type, doc.tmdbId)),
              icon: const Icon(Icons.play_arrow_rounded),
              label: Text(playLabel(doc), overflow: TextOverflow.ellipsis),
            ),
          ),
          const SizedBox(width: 10),
          if (doc.isSeries)
            IconButton.filledTonal(
              tooltip: 'Mark next episode watched',
              onPressed: () async {
                try {
                  final (_, text) = await library.bumpEpisode(doc, null);
                  if (context.mounted) toast(context, text);
                } catch (e) {
                  if (context.mounted) toast(context, '$e', error: true);
                }
              },
              icon: const Icon(Icons.skip_next_rounded),
            ),
          IconButton.filledTonal(tooltip: 'Details', onPressed: () => context.push(titlePath(doc.type, doc.tmdbId)), icon: const Icon(Icons.info_outline_rounded)),
          IconButton.filledTonal(tooltip: 'More actions', onPressed: () => showQuickActions(context, doc), icon: const Icon(Icons.more_horiz_rounded)),
        ]),
      ]),
    );
  }
}

class _TrendingHero extends StatelessWidget {
  const _TrendingHero({required this.item, required this.owned, required this.onAdd});
  final Map<String, dynamic> item;
  final TitleStatus? owned;
  final Future<void> Function(TitleStatus) onAdd;

  @override
  Widget build(BuildContext context) {
    final type = libraryType(item['media_type']);
    final title = '${item['title'] ?? item['name']}';
    return _HeroFrame(
      backdrop: item['backdrop_path'],
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: display(context, 56)),
        const SizedBox(height: 6),
        const Text('Trending this week', style: TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 10),
        Text('${item['overview'] ?? ''}', maxLines: 3, overflow: TextOverflow.ellipsis, style: TextStyle(color: context.colors.bone.withValues(alpha: 0.85), height: 1.4)),
        const SizedBox(height: 16),
        Row(children: [
          Expanded(child: FilledButton.icon(onPressed: () => context.push(watchPath(type, item['id'])), icon: const Icon(Icons.play_arrow_rounded), label: const Text('Watch now'))),
          const SizedBox(width: 10),
          Expanded(
            child: OutlinedButton.icon(
              onPressed: owned != null ? null : () => onAdd(TitleStatus.toWatch),
              icon: Icon(owned != null ? Icons.check_rounded : Icons.add_rounded),
              label: Text(owned != null ? owned!.label : 'Add', overflow: TextOverflow.ellipsis),
            ),
          ),
        ]),
      ]),
    );
  }
}

class _HeroSkeleton extends StatelessWidget {
  const _HeroSkeleton();
  @override
  Widget build(BuildContext context) => SizedBox(height: MediaQuery.paddingOf(context).top + 420, child: ColoredBox(color: context.colors.ink800));
}

class _ShelfSkeleton extends StatelessWidget {
  const _ShelfSkeleton();
  @override
  Widget build(BuildContext context) => Padding(
        padding: pagePad,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Skeleton(width: 200, height: 26, radius: 6),
          const SizedBox(height: 14),
          SizedBox(height: 170, child: Row(children: [const Expanded(child: Skeleton()), const SizedBox(width: 12), const Expanded(child: Skeleton())])),
        ]),
      );
}
