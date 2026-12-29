import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/library_repository.dart';
import '../../../data/services/tmdb_service.dart';
import '../../../domain/models.dart';
import '../../core/tiles.dart';
import '../../core/widgets.dart';
import '../account/profile_sheet.dart';

// Live TMDB search across movies and series; trending when the box is empty.
class DiscoverScreen extends StatefulWidget {
  const DiscoverScreen({super.key});
  @override
  State<DiscoverScreen> createState() => _DiscoverScreenState();
}

class _DiscoverScreenState extends State<DiscoverScreen> {
  final _search = TextEditingController();
  final _scroll = ScrollController();
  Timer? _debounce;
  String _query = '';
  String _type = 'multi'; // multi | movie | tv
  final List<Map<String, dynamic>> _results = [];
  Map<String, TitleStatus> _owned = {};
  int _page = 0, _totalPages = 1, _request = 0;
  bool _loading = false;
  String? _error;

  late final TmdbService _tmdb = context.read<TmdbService>();
  late final LibraryRepository _library = context.read<LibraryRepository>();

  @override
  void initState() {
    super.initState();
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 600) _more();
    });
    _library.addListener(_refreshOwned);
    _more(reset: true);
  }

  @override
  void dispose() {
    _library.removeListener(_refreshOwned);
    _search.dispose();
    _scroll.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  String _typeOf(Map<String, dynamic> r) => r['media_type'] != null ? libraryType(r['media_type']) : (_type == 'movie' ? 'MOVIE' : 'TV_SERIE');

  Future<void> _more({bool reset = false}) async {
    if ((_loading && !reset) || (!reset && _page >= _totalPages)) return;
    final request = ++_request;
    setState(() { _loading = true; _error = null; if (reset) _results.clear(); });
    try {
      final next = reset ? 1 : _page + 1;
      final data = _query.isEmpty
          ? await _tmdb.trending(type: _type == 'multi' ? 'all' : _type, page: next)
          : await _tmdb.search(_query, page: next, type: _type);
      if (!mounted || request != _request) return;
      final rows = [
        for (final r in data['results'] as List)
          if (r['media_type'] != 'person' && r['poster_path'] != null) Map<String, dynamic>.from(r),
      ];
      setState(() {
        _results.addAll(rows);
        _page = next;
        _totalPages = (data['total_pages'] as num?)?.toInt() ?? 1;
        _loading = false;
      });
      _refreshOwned();
    } catch (e) {
      if (mounted && request == _request) setState(() { _loading = false; _error = '$e'; });
    }
  }

  Future<void> _refreshOwned() async {
    if (_results.isEmpty) return;
    final owned = await _library.ownedMap([for (final r in _results) (tmdbId: r['id'] as int, type: _typeOf(r))]);
    if (mounted) setState(() => _owned = owned);
  }

  void _onSearch(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (value.trim() == _query) return;
      _query = value.trim();
      _more(reset: true);
    });
  }

  Future<void> _add(Map<String, dynamic> item, TitleStatus status) async {
    final type = _typeOf(item);
    try {
      final genres = await _tmdb.genres();
      final names = [for (final id in (item['genre_ids'] as List? ?? [])) ?genres[id]];
      final show = await _library.add(toLibraryPayload(item, type, names), status);
      if (!mounted) return;
      setState(() => _owned['$type:${item['id']}'] = status);
      toast(context, 'Added ${show.title} to ${status.label}', undo: () => _library.remove(show));
    } catch (e) {
      if (mounted) toast(context, '$e', error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.sizeOf(context).width;
    final columns = width >= 900 ? 6 : width >= 600 ? 4 : 3;
    return Scaffold(
      appBar: AppBar(title: const Text('Discover'), actions: const [ProfileButton(), SizedBox(width: 4)]),
      body: CustomScrollView(controller: _scroll, keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, slivers: [
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
            child: TextField(
              controller: _search,
              onChanged: (v) { setState(() {}); _onSearch(v); },
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Search movies and series',
                prefixIcon: const Icon(Icons.search_rounded),
                suffixIcon: _search.text.isEmpty ? null : IconButton(tooltip: 'Clear', icon: const Icon(Icons.close_rounded), onPressed: () { _search.clear(); setState(() {}); _onSearch(''); }),
              ),
            ),
          ),
        ),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
            child: SegmentedButton<String>(
              segments: const [ButtonSegment(value: 'multi', label: Text('All')), ButtonSegment(value: 'movie', label: Text('Movies')), ButtonSegment(value: 'tv', label: Text('Series'))],
              selected: {_type},
              showSelectedIcon: false,
              onSelectionChanged: (v) { setState(() => _type = v.first); _more(reset: true); },
            ),
          ),
        ),
        SliverToBoxAdapter(child: Label(_query.isEmpty ? 'Trending this week' : 'Results for "$_query"', padding: const EdgeInsets.fromLTRB(16, 0, 16, 12))),
        if (_error != null && _results.isEmpty)
          SliverToBoxAdapter(child: ErrorRetry(message: _error!, onRetry: () => _more(reset: true)))
        else if (!_loading && _results.isEmpty)
          const SliverToBoxAdapter(child: Padding(padding: pagePad, child: EmptyState(icon: Icons.search_off_rounded, title: 'No matches', message: 'Try another spelling, or the original title.')))
        else
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
            sliver: SliverGrid(
              gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: columns, crossAxisSpacing: 10, mainAxisSpacing: 18, childAspectRatio: 0.48),
              delegate: SliverChildBuilderDelegate(
                (context, i) {
                  if (i >= _results.length) return const Skeleton(aspectRatio: 2 / 3);
                  final r = _results[i];
                  final type = _typeOf(r);
                  return DiscoverTile(item: r, type: type, owned: _owned['$type:${r['id']}'], onAdd: (s) => _add(r, s));
                },
                childCount: _results.length + (_loading && _results.isEmpty ? columns * 3 : 0),
              ),
            ),
          ),
        if (_loading && _results.isNotEmpty)
          const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.only(bottom: 24), child: Center(child: CircularProgressIndicator()))),
      ]),
    );
  }
}
