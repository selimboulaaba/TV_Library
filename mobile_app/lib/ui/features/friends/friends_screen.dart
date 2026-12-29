import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../config.dart';
import '../../../data/repositories/social_repository.dart';
import '../../../data/services/pulse_service.dart';
import '../../../domain/format.dart';
import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../account/profile_sheet.dart';
import 'activity_item.dart';

String _atLine(String at) => isEpisodeCode(at) ? displayEpisode(at) : '';

class FriendsScreen extends StatefulWidget {
  const FriendsScreen({super.key});
  @override
  State<FriendsScreen> createState() => _FriendsScreenState();
}

class _FriendsScreenState extends State<FriendsScreen> {
  late final SocialRepository _social = context.read<SocialRepository>();
  FriendsData? _data;
  List<Activity>? _feed;
  bool _more = false, _loadingMore = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<void> _reload() async {
    context.read<PulseService>().refresh();
    try {
      final results = await Future.wait([_social.friends(), _social.feed()]);
      if (!mounted) return;
      final feed = results[1] as List<Activity>;
      setState(() { _data = results[0] as FriendsData; _feed = feed; _more = feed.length >= 30; _error = null; });
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  Future<void> _older() async {
    final last = _feed?.lastOrNull?.updatedAt;
    if (last == null || _loadingMore) return;
    setState(() => _loadingMore = true);
    try {
      final more = await _social.feed(before: last);
      if (mounted) setState(() { _feed = [...?_feed, ...more]; _more = more.length >= 30; });
    } catch (_) {}
    if (mounted) setState(() => _loadingMore = false);
  }

  @override
  Widget build(BuildContext context) {
    final requests = _data?.incoming.length ?? 0;
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Friends'),
          actions: const [ProfileButton(), SizedBox(width: 4)],
          bottom: TabBar(tabs: [
            const Tab(text: 'Activity'),
            Tab(child: Row(mainAxisSize: MainAxisSize.min, children: [
              const Text('People'),
              if (requests > 0) ...[const SizedBox(width: 6), Badge(label: Text('$requests'))],
            ])),
          ]),
        ),
        body: _error != null && _data == null
            ? ErrorRetry(message: _error!, onRetry: _reload)
            : TabBarView(children: [_activity(context), _People(data: _data, onChanged: _reload)]),
      ),
    );
  }

  Widget _activity(BuildContext context) {
    final watching = context.watch<PulseService>().pulse?.watching ?? [];
    final feed = _feed;
    final hasFriends = (_data?.friends.length ?? 0) > 0;
    return RefreshIndicator(
      onRefresh: _reload,
      child: ListView(padding: const EdgeInsets.only(bottom: 120), children: [
        if (watching.isNotEmpty) ...[
          const Label('Watching now', padding: EdgeInsets.fromLTRB(16, 14, 16, 8)),
          for (final w in watching) _WatchingNowCard(friend: w),
        ],
        Label('What your friends are up to', padding: const EdgeInsets.fromLTRB(16, 18, 16, 4)),
        if (feed == null)
          for (var i = 0; i < 4; i++) const Padding(padding: EdgeInsets.fromLTRB(16, 10, 16, 0), child: Skeleton(height: 60))
        else if (feed.isEmpty)
          Padding(
            padding: const EdgeInsets.all(16),
            child: EmptyState(
              icon: Icons.people_outline_rounded,
              title: hasFriends ? 'Nothing yet' : 'Better with friends',
              message: hasFriends
                  ? 'When your friends add, start or finish something, it shows up here.'
                  : "Add friends to follow what they watch, see who has a title you're curious about, and watch together.",
              action: hasFriends ? null : FilledButton.icon(onPressed: () => DefaultTabController.of(context).animateTo(1), icon: const Icon(Icons.person_add_alt_rounded), label: const Text('Find friends')),
            ),
          )
        else ...[
          for (final item in feed) ActivityItem(item: item),
          if (_more)
            Padding(
              padding: const EdgeInsets.all(16),
              child: Center(child: OutlinedButton(onPressed: _loadingMore ? null : _older, child: Text(_loadingMore ? 'Loading…' : 'Show older'))),
            ),
        ],
      ]),
    );
  }
}

class _WatchingNowCard extends StatelessWidget {
  const _WatchingNowCard({required this.friend});
  final WatchingFriend friend;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final n = friend.now;
    return Container(
      margin: const EdgeInsets.fromLTRB(16, 0, 16, 8),
      decoration: BoxDecoration(color: c.ink800, borderRadius: BorderRadius.circular(18)),
      clipBehavior: Clip.antiAlias,
      child: Stack(children: [
        if (tmdbImage(n.backdrop, 'w780') != null)
          Positioned.fill(child: Opacity(opacity: 0.22, child: CachedNetworkImage(imageUrl: tmdbImage(n.backdrop, 'w780')!, fit: BoxFit.cover))),
        Padding(
          padding: const EdgeInsets.all(12),
          child: Row(children: [
            Avatar(seed: friend.user.avatarSeed, size: 44, online: true),
            const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(friend.user.username, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
              Text('${n.title}${_atLine(n.at).isNotEmpty ? ' · ${_atLine(n.at)}' : ''}', maxLines: 1, overflow: TextOverflow.ellipsis,
                  style: TextStyle(color: c.boneMuted, fontSize: 13, fontFeatures: tnum)),
            ])),
            const SizedBox(width: 8),
            n.partyId != null
                ? FilledButton.icon(
                    style: FilledButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
                    onPressed: () => context.push('/party/${n.partyId}'), icon: const Icon(Icons.groups_rounded, size: 18), label: const Text('Join'))
                : OutlinedButton(
                    style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
                    onPressed: () => context.push('/title/${n.type}/${n.tmdbId}'), child: const Text('Open')),
          ]),
        ),
      ]),
    );
  }
}

// Requests, search, the friend list and sent requests.
class _People extends StatefulWidget {
  const _People({required this.data, required this.onChanged});
  final FriendsData? data;
  final Future<void> Function() onChanged;
  @override
  State<_People> createState() => _PeopleState();
}

class _PeopleState extends State<_People> {
  late final SocialRepository _social = context.read<SocialRepository>();
  final _search = TextEditingController();
  Timer? _debounce;
  List<PersonResult>? _results;
  String? _busy;

  @override
  void dispose() {
    _search.dispose();
    _debounce?.cancel();
    super.dispose();
  }

  void _onSearch(String v) {
    _debounce?.cancel();
    final q = v.trim();
    if (q.length < 2) return setState(() => _results = null);
    _debounce = Timer(const Duration(milliseconds: 250), () async {
      try {
        final r = await _social.search(q);
        if (mounted && _search.text.trim() == q) setState(() => _results = r);
      } catch (_) {}
    });
  }

  Future<void> _act(String id, Future<void> Function() fn) async {
    setState(() => _busy = id);
    try {
      await fn();
    } catch (e) {
      if (mounted) toast(context, '$e', error: true);
    }
    if (mounted) setState(() => _busy = null);
    await widget.onChanged();
  }

  Future<void> _request(PersonResult p) => _act(p.user.id, () async {
        final res = await _social.request(p.user.username);
        if (res['success'] != true) throw '${res['message']}';
        final accepted = res['status'] == 'accepted';
        setState(() => p.relation = accepted ? 'friend' : 'outgoing');
        if (mounted) toast(context, accepted ? 'You and ${p.user.username} are now friends' : 'Request sent to ${p.user.username}');
      });

  Future<void> _respond(FriendRequest r, bool accept) => _act(r.requestId, () async {
        final res = await _social.respond(r.requestId, accept);
        if (res['success'] != true) throw '${res['message']}';
        if (accept && mounted) toast(context, 'You and ${r.user.username} are now friends');
      });

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final d = widget.data;
    Widget person(PublicUser u, {String? sub, Color? subColor, List<Widget> actions = const [], VoidCallback? onTap}) => ListTile(
          contentPadding: const EdgeInsets.symmetric(horizontal: 16),
          onTap: onTap,
          leading: Avatar(seed: u.avatarSeed, size: 42),
          title: Text(u.username, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
          subtitle: sub == null ? null : Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: subColor ?? c.boneDim, fontSize: 13)),
          trailing: actions.isEmpty ? null : Row(mainAxisSize: MainAxisSize.min, children: actions),
        );

    return RefreshIndicator(
      onRefresh: widget.onChanged,
      child: ListView(padding: const EdgeInsets.only(bottom: 120), keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag, children: [
        if ((d?.incoming ?? []).isNotEmpty) ...[
          const Label('Requests', padding: EdgeInsets.fromLTRB(16, 16, 16, 0)),
          for (final r in d!.incoming)
            person(r.user, sub: 'Wants to be friends', actions: [
              FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 14)),
                onPressed: _busy == r.requestId ? null : () => _respond(r, true),
                child: const Text('Accept'),
              ),
              IconButton(onPressed: _busy == r.requestId ? null : () => _respond(r, false), icon: const Icon(Icons.close_rounded), tooltip: 'Decline ${r.user.username}'),
            ]),
        ],
        const Label('Add a friend', padding: EdgeInsets.fromLTRB(16, 16, 16, 8)),
        Padding(
          padding: pagePad,
          child: TextField(
            controller: _search,
            onChanged: (v) { setState(() {}); _onSearch(v); },
            autocorrect: false,
            decoration: InputDecoration(
              hintText: 'Search by username',
              prefixIcon: const Icon(Icons.search_rounded),
              suffixIcon: _search.text.isEmpty ? null : IconButton(tooltip: 'Clear', onPressed: () { _search.clear(); _onSearch(''); }, icon: const Icon(Icons.close_rounded)),
            ),
          ),
        ),
        if (_results != null && _results!.isEmpty)
          Padding(padding: const EdgeInsets.fromLTRB(16, 12, 16, 0), child: Text('No one by that name. Ask them how they signed up.', style: TextStyle(color: c.boneDim))),
        for (final p in _results ?? <PersonResult>[])
          person(p.user, onTap: p.relation == 'friend' ? () => context.push('/user/${p.user.id}') : null, actions: [
            if (p.relation == 'friend') Text('Friends', style: TextStyle(color: c.boneDim)),
            if (p.relation == 'outgoing') Text('Requested', style: TextStyle(color: c.boneDim)),
            if (p.relation == 'none' || p.relation == 'incoming')
              FilledButton.tonalIcon(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 14)),
                onPressed: _busy == p.user.id ? null : () => _request(p),
                icon: Icon(p.relation == 'incoming' ? Icons.check_rounded : Icons.person_add_alt_rounded, size: 18),
                label: Text(p.relation == 'incoming' ? 'Accept' : 'Add'),
              ),
          ]),
        Label('Your friends${(d?.friends.length ?? 0) > 0 ? ' · ${d!.friends.length}' : ''}', padding: const EdgeInsets.fromLTRB(16, 22, 16, 0)),
        if (d == null)
          for (var i = 0; i < 3; i++) const Padding(padding: EdgeInsets.fromLTRB(16, 10, 16, 0), child: Skeleton(height: 48))
        else if (d.friends.isEmpty)
          Padding(padding: const EdgeInsets.fromLTRB(16, 8, 16, 0), child: Text('No friends yet. Search for someone above.', style: TextStyle(color: c.boneDim)))
        else
          for (final f in d.friends)
            person(
              f.user,
              onTap: () => context.push('/user/${f.user.id}'),
              sub: f.now == null ? null : 'Watching ${f.now!.title}${_atLine(f.now!.at).isNotEmpty ? ' · ${_atLine(f.now!.at)}' : ''}',
              subColor: c.completed,
              actions: [
                if (f.now?.partyId != null)
                  FilledButton(
                    style: FilledButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 14)),
                    onPressed: () => context.push('/party/${f.now!.partyId}'),
                    child: const Text('Join'),
                  )
                else
                  Icon(Icons.chevron_right_rounded, color: c.boneDim),
              ],
            ),
        if ((d?.outgoing ?? []).isNotEmpty) ...[
          const Label('Sent requests', padding: EdgeInsets.fromLTRB(16, 22, 16, 0)),
          for (final r in d!.outgoing)
            person(r.user, sub: 'Waiting for an answer', actions: [
              TextButton(onPressed: _busy == r.requestId ? null : () => _act(r.requestId, () => _social.remove(r.user.id)), child: const Text('Cancel')),
            ]),
        ],
      ]),
    );
  }
}
