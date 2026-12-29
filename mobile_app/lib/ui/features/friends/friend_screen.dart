import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/library_repository.dart';
import '../../../data/repositories/social_repository.dart';
import '../../../data/services/pulse_service.dart';
import '../../../domain/format.dart';
import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/tiles.dart';
import '../../core/widgets.dart';
import 'activity_item.dart';

// A friend's shelf, read-only: what they're watching, their library by
// status (with "You too" on shared titles) and what they did lately.
class FriendScreen extends StatefulWidget {
  const FriendScreen({super.key, required this.friendId});
  final String friendId;
  @override
  State<FriendScreen> createState() => _FriendScreenState();
}

class _FriendScreenState extends State<FriendScreen> {
  late final SocialRepository _social = context.read<SocialRepository>();
  Map<String, dynamic>? _profile;
  String? _error;
  TitleStatus _status = TitleStatus.watching;
  List<TitleDoc>? _shows;
  Map<String, TitleStatus> _mine = {};
  int _page = 1, _totalPages = 1;
  bool _loadingMore = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final p = await _social.profile(widget.friendId);
      if (!mounted) return;
      setState(() { _profile = p; _error = null; });
      if (p['success'] == true) {
        final counts = Map<String, dynamic>.from(p['stats']?['status'] ?? {});
        if ((counts[_status.key] ?? 0) == 0) {
          _status = TitleStatus.values.firstWhere((s) => (counts[s.key] ?? 0) > 0, orElse: () => _status);
        }
        _loadShows();
      }
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _loadShows({bool more = false}) async {
    if (more && (_loadingMore || _page >= _totalPages)) return;
    setState(() { if (more) { _loadingMore = true; } else { _shows = null; } });
    try {
      final page = await _social.friendShows(widget.friendId, status: _status.key, page: more ? _page + 1 : 1);
      if (!mounted) return;
      final mine = await context.read<LibraryRepository>().ownedMap([for (final s in page.shows) (tmdbId: s.tmdbId, type: s.type)]);
      if (!mounted) return;
      setState(() {
        _shows = more ? [...?_shows, ...page.shows] : page.shows;
        _mine = {..._mine, ...mine};
        _page = more ? _page + 1 : 1;
        _totalPages = page.totalPages;
        _loadingMore = false;
      });
    } catch (_) {
      if (mounted) setState(() { _shows ??= []; _loadingMore = false; });
    }
  }

  Future<void> _unfriend(PublicUser user) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (d) => AlertDialog(
        title: Text('Remove ${user.username}?'),
        content: const Text("You'll stop seeing each other's activity and libraries."),
        actions: [
          TextButton(onPressed: () => Navigator.pop(d, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(d, true), style: TextButton.styleFrom(foregroundColor: context.colors.danger), child: const Text('Unfriend')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    await _social.remove(widget.friendId).catchError((_) {});
    if (!mounted) return;
    context.read<PulseService>().refresh();
    toast(context, '${user.username} removed from your friends');
    context.pop();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final p = _profile;
    if (_error != null && p == null) return Scaffold(appBar: AppBar(), body: ErrorRetry(message: _error!, onRetry: _load));
    if (p == null) return Scaffold(appBar: AppBar(), body: const Center(child: CircularProgressIndicator()));
    final user = p['user'] == null ? null : PublicUser.fromJson(p['user']);
    if (p['success'] != true) {
      return Scaffold(
        appBar: AppBar(),
        body: Padding(
          padding: const EdgeInsets.all(16),
          child: EmptyState(icon: Icons.lock_outline_rounded, title: user?.username ?? 'Not available', message: '${p['message'] ?? 'This library is only visible to friends.'}'),
        ),
      );
    }
    final counts = Map<String, dynamic>.from(p['stats']?['status'] ?? {});
    final total = p['stats']?['total'] ?? 0;
    final now = NowWatching.fromJson(p['now']);
    final recent = [for (final a in (p['recent'] as List? ?? [])) Activity(Map<String, dynamic>.from(a))];
    final width = MediaQuery.sizeOf(context).width;
    final columns = width >= 600 ? 4 : 3;

    return Scaffold(
      appBar: AppBar(actions: [
        PopupMenuButton<String>(
          onSelected: (_) => _unfriend(user!),
          itemBuilder: (_) => [PopupMenuItem(value: 'remove', child: Text('Unfriend', style: TextStyle(color: c.danger)))],
        ),
      ]),
      body: NotificationListener<ScrollNotification>(
        onNotification: (n) {
          if (n.metrics.pixels > n.metrics.maxScrollExtent - 500) _loadShows(more: true);
          return false;
        },
        child: CustomScrollView(slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 0),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Avatar(seed: user!.avatarSeed, size: 76),
                  const SizedBox(width: 16),
                  Expanded(child: Text(user.username, maxLines: 2, overflow: TextOverflow.ellipsis, style: display(context, 44))),
                ]),
                const SizedBox(height: 12),
                Wrap(spacing: 14, runSpacing: 6, children: [
                  Text('$total titles', style: const TextStyle(fontWeight: FontWeight.w700, fontFeatures: tnum)),
                  for (final s in TitleStatus.values)
                    if ((counts[s.key] ?? 0) > 0)
                      Row(mainAxisSize: MainAxisSize.min, children: [
                        StatusMark(s, size: 14),
                        const SizedBox(width: 5),
                        Text('${counts[s.key]} ${s.label.toLowerCase()}', style: TextStyle(color: c.boneMuted, fontFeatures: tnum)),
                      ]),
                ]),
                if (now != null) ...[
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.fromLTRB(14, 10, 10, 10),
                    decoration: BoxDecoration(color: c.ink800, borderRadius: BorderRadius.circular(16)),
                    child: Row(children: [
                      Container(width: 10, height: 10, decoration: BoxDecoration(color: c.completed, shape: BoxShape.circle)),
                      const SizedBox(width: 12),
                      Expanded(child: Text.rich(TextSpan(children: [
                        const TextSpan(text: 'Watching '),
                        TextSpan(text: now.title, style: const TextStyle(fontWeight: FontWeight.w700)),
                        if (isEpisodeCode(now.at)) TextSpan(text: ' · ${displayEpisode(now.at)}', style: TextStyle(color: c.boneMuted)),
                        if (now.partyId != null) TextSpan(text: ' in a watch party', style: TextStyle(color: c.boneMuted)),
                      ]))),
                      const SizedBox(width: 8),
                      now.partyId != null
                          ? FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => context.push('/party/${now.partyId}'), child: const Text('Join'))
                          : OutlinedButton(style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)), onPressed: () => context.push(titlePath(now.type, now.tmdbId)), child: const Text('Open')),
                    ]),
                  ),
                ],
              ]),
            ),
          ),
          SliverToBoxAdapter(
            child: SizedBox(
              height: 60,
              child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.fromLTRB(16, 16, 16, 4), children: [
                for (final s in TitleStatus.values)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      selected: _status == s,
                      onSelected: (_) { setState(() => _status = s); _loadShows(); },
                      avatar: StatusMark(s, size: 16),
                      label: Text('${s.label}  ${counts[s.key] ?? 0}', style: TextStyle(color: _status == s ? c.ink : c.boneMuted, fontFeatures: tnum)),
                    ),
                  ),
              ]),
            ),
          ),
          if (_shows == null)
            const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())))
          else if (_shows!.isEmpty)
            SliverToBoxAdapter(child: Padding(padding: const EdgeInsets.all(32), child: Center(child: Text('Nothing in ${_status.label.toLowerCase()}.', style: TextStyle(color: c.boneDim)))))
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
              sliver: SliverGrid(
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: columns, crossAxisSpacing: 10, mainAxisSpacing: 18, childAspectRatio: 0.5),
                delegate: SliverChildBuilderDelegate((_, i) => FriendTile(doc: _shows![i], mine: _mine['${_shows![i].type}:${_shows![i].tmdbId}']), childCount: _shows!.length),
              ),
            ),
          if (_loadingMore) const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator()))),
          if (recent.isNotEmpty) ...[
            const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.only(top: 18), child: SectionHeader('Lately'))),
            SliverList.list(children: [for (final a in recent) ActivityItem(item: a, showUser: false)]),
          ],
          SliverToBoxAdapter(child: SizedBox(height: MediaQuery.paddingOf(context).bottom + 24)),
        ]),
      ),
    );
  }
}
