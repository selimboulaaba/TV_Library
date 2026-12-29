import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/library_repository.dart';
import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/tiles.dart';
import '../../core/widgets.dart';
import '../account/profile_sheet.dart';

const _sorts = {
  'smart': 'By status, then recent',
  'updated': 'Recently updated',
  'added': 'Recently added',
  'title': 'Title A–Z',
  'year': 'Release date',
  'rating': 'TMDB rating',
};

const _pageSize = 30;

class LibraryScreen extends StatefulWidget {
  const LibraryScreen({super.key, this.initialStatus});
  final String? initialStatus;
  @override
  State<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends State<LibraryScreen> {
  late final LibraryRepository _library = context.read<LibraryRepository>();
  final _search = TextEditingController();
  final _scroll = ScrollController();
  Timer? _debounce;

  TitleStatus? _status;
  String? _type;
  String _sort = 'smart';
  String _query = '';

  List<TitleDoc> _items = [];
  int _page = 0, _totalPages = 1, _total = 0, _seen = -1, _request = 0;
  bool _loading = false;
  String? _error;
  LibraryStats? _typeStats;

  @override
  void initState() {
    super.initState();
    _status = widget.initialStatus == null ? null : TitleStatus.from(widget.initialStatus);
    _library.addListener(_onLibrary);
    _scroll.addListener(() {
      if (_scroll.position.pixels > _scroll.position.maxScrollExtent - 600) _more();
    });
    _reload();
  }

  @override
  void didUpdateWidget(LibraryScreen old) {
    super.didUpdateWidget(old);
    // "See all" from Home lands here with a status.
    if (widget.initialStatus != old.initialStatus && widget.initialStatus != null) {
      setState(() => _status = TitleStatus.from(widget.initialStatus));
      _reload();
    }
  }

  @override
  void dispose() {
    _library.removeListener(_onLibrary);
    _search.dispose();
    _scroll.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  void _onLibrary() {
    if (_library.version != _seen) _reload(keepItems: true);
  }

  Future<void> _reload({bool keepItems = false}) async {
    _seen = _library.version;
    _page = 0;
    _totalPages = 1;
    if (!keepItems) setState(() => _items = []);
    if (_type != null) {
      _library.statsFor(_type).then((s) { if (mounted) setState(() => _typeStats = s); }).catchError((_) {});
    } else {
      _typeStats = null;
    }
    await _more(reset: true);
  }

  Future<void> _more({bool reset = false}) async {
    if ((_loading && !reset) || (!reset && _page >= _totalPages)) return;
    final request = ++_request;
    setState(() { _loading = true; _error = null; });
    try {
      final page = await _library.shows(status: _status?.key, type: _type, title: _query, sort: _sort, page: reset ? 1 : _page + 1, limit: _pageSize);
      if (!mounted || request != _request) return;
      setState(() {
        _items = reset ? page.shows : [..._items, ...page.shows];
        _page = reset ? 1 : _page + 1;
        _totalPages = page.totalPages;
        _total = page.total;
        _loading = false;
      });
    } catch (e) {
      if (mounted && request == _request) setState(() { _loading = false; _error = '$e'; });
    }
  }

  void _onSearch(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 300), () {
      if (value.trim() == _query) return;
      _query = value.trim();
      _reload();
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final stats = _type == null ? context.watch<LibraryRepository>().stats : _typeStats;
    final width = MediaQuery.sizeOf(context).width;
    final columns = width >= 900 ? 6 : width >= 600 ? 4 : 3;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Library'),
        actions: [
          PopupMenuButton<String>(
            tooltip: 'Sort',
            icon: const Icon(Icons.sort_rounded),
            initialValue: _sort,
            onSelected: (v) { setState(() => _sort = v); _reload(); },
            itemBuilder: (_) => [for (final e in _sorts.entries) CheckedPopupMenuItem(value: e.key, checked: e.key == _sort, child: Text(e.value))],
          ),
          const ProfileButton(),
          const SizedBox(width: 4),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _reload,
        child: CustomScrollView(controller: _scroll, slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
              child: TextField(
                controller: _search,
                onChanged: _onSearch,
                textInputAction: TextInputAction.search,
                decoration: InputDecoration(
                  hintText: 'Search your library',
                  prefixIcon: const Icon(Icons.search_rounded),
                  suffixIcon: _search.text.isEmpty ? null : IconButton(tooltip: 'Clear', icon: const Icon(Icons.close_rounded), onPressed: () { _search.clear(); _onSearch(''); setState(() {}); }),
                ),
              ),
            ),
          ),
          SliverToBoxAdapter(
            child: SizedBox(
              height: 56,
              child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.fromLTRB(16, 12, 16, 4), children: [
                _chip(label: 'All', count: stats?.total, selected: _status == null, onTap: () { setState(() => _status = null); _reload(); }),
                for (final s in TitleStatus.values)
                  _chip(
                    label: s.label, count: stats?.count(s), selected: _status == s, icon: StatusMark(s, size: 16),
                    onTap: () { setState(() => _status = s); _reload(); },
                  ),
              ]),
            ),
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
              child: Row(children: [
                Expanded(
                  child: SegmentedButton<String?>(
                    segments: const [
                      ButtonSegment(value: null, label: Text('All')),
                      ButtonSegment(value: 'MOVIE', label: Text('Movies')),
                      ButtonSegment(value: 'TV_SERIE', label: Text('Series')),
                    ],
                    selected: {_type},
                    showSelectedIcon: false,
                    onSelectionChanged: (v) { setState(() => _type = v.first); _reload(); },
                  ),
                ),
              ]),
            ),
          ),
          if (_error != null && _items.isEmpty)
            SliverToBoxAdapter(child: ErrorRetry(message: _error!, onRetry: _reload))
          else if (!_loading && _items.isEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: pagePad,
                child: EmptyState(
                  icon: Icons.movie_outlined,
                  title: _query.isNotEmpty ? 'No matches' : _status != null ? 'Nothing in ${_status!.label.toLowerCase()}' : 'Nothing here yet',
                  message: _query.isNotEmpty ? 'Nothing in your library matches "$_query".' : 'Titles you save show up here.',
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
              sliver: SliverGrid(
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: columns, crossAxisSpacing: 10, mainAxisSpacing: 18, childAspectRatio: 0.48),
                delegate: SliverChildBuilderDelegate(
                  (context, i) => i < _items.length ? LibraryTile(doc: _items[i]) : const Skeleton(aspectRatio: 2 / 3),
                  childCount: _items.length + (_loading && _items.isEmpty ? columns * 3 : 0),
                ),
              ),
            ),
          if (_loading && _items.isNotEmpty)
            const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.only(bottom: 24), child: Center(child: CircularProgressIndicator()))),
          if (_items.isNotEmpty && !_loading && _page >= _totalPages)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.only(bottom: 28),
                child: Center(child: Text('$_total title${_total == 1 ? '' : 's'}', style: TextStyle(color: c.boneDim, fontFeatures: tnum))),
              ),
            ),
        ]),
      ),
    );
  }

  Widget _chip({required String label, int? count, required bool selected, Widget? icon, required VoidCallback onTap}) {
    final c = context.colors;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: ChoiceChip(
        selected: selected,
        onSelected: (_) => onTap(),
        avatar: icon,
        label: Text(count == null ? label : '$label  $count', style: TextStyle(color: selected ? c.ink : c.boneMuted, fontFeatures: tnum)),
      ),
    );
  }
}
