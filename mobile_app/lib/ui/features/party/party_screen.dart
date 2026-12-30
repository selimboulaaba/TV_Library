import 'dart:async';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/library_repository.dart';
import '../../../data/repositories/social_repository.dart';
import '../../../data/services/pulse_service.dart';
import '../../../data/services/session_store.dart';
import '../../../data/services/tmdb_service.dart';
import '../../../domain/format.dart';
import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../watch/watch_controller.dart';
import '../watch/watch_widgets.dart';
import 'party_chat.dart';
import 'party_controller.dart';
import 'party_widgets.dart';

// What fullscreen shows beside the movie: nothing, the cameras, or the chat.
const _views = [
  (id: 'movie', label: 'Just the movie', icon: Icons.movie_outlined),
  (id: 'cams', label: 'Cameras', icon: Icons.videocam_outlined),
  (id: 'chat', label: 'Chat', icon: Icons.forum_outlined),
];

// A watch party: the player follows the party; the Party tab holds the
// people, the call and the chat.
class PartyScreen extends StatefulWidget {
  const PartyScreen({super.key, required this.partyId, this.inviteOnOpen = false});
  final String partyId;
  final bool inviteOnOpen;
  @override
  State<PartyScreen> createState() => _PartyScreenState();
}

class _PartyScreenState extends State<PartyScreen> with WidgetsBindingObserver {
  late final PartyController _party = PartyController(partyId: widget.partyId, social: context.read<SocialRepository>(), session: context.read<SessionStore>());
  late final PulseService _pulse = context.read<PulseService>();
  WatchController? _w;
  bool _invited = false;
  // Fullscreen view (remembered): 'movie', 'cams' or 'chat'.
  late String _view = () {
    final saved = context.read<SessionStore>().read('party.view');
    return _views.any((v) => v.id == saved) ? saved! : 'cams';
  }();
  late bool _camsOpen = context.read<SessionStore>().read('party.cams') != '0';
  // Without the chat on screen: messages not seen yet, and the newest ones
  // shown briefly over the player.
  int _readSeq = 0;
  int _lastSeq = -1;
  final List<PartyMessage> _toasts = [];

  void _setCams(bool on) {
    setState(() => _camsOpen = on);
    context.read<SessionStore>().write('party.cams', on ? '1' : '0');
  }

  bool get _landscape => MediaQuery.orientationOf(context) == Orientation.landscape;

  bool get _chatShown => _view == 'chat';

  void _setView(String id) {
    setState(() {
      _view = id;
      if (id == 'chat') _toasts.clear();
    });
    context.read<SessionStore>().write('party.view', id);
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _party.addListener(_onParty);
    WidgetsBinding.instance.addPostFrameCallback((_) => _pulse.setCurrentParty(widget.partyId));
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _party.removeListener(_onParty);
    _w?.removeListener(_onWatch);
    _w?.dispose();
    _party.dispose();
    Future.microtask(() => _pulse.setCurrentParty(null));
    SystemChrome.setPreferredOrientations([]);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) _w?.flush();
  }

  void _onParty() {
    final chats = _party.messages.where((m) => m.kind == 'chat').toList();
    final newest = chats.isEmpty ? 0 : chats.last.seq;
    if (_lastSeq < 0) {
      _readSeq = newest; // what was there on arrival counts as seen
    } else if (mounted && _landscape && !_chatShown) {
      for (final m in chats.where((m) => m.seq > _lastSeq && m.userId != _party.myId)) {
        setState(() => _toasts.add(m));
        Timer(const Duration(seconds: 5), () { if (mounted) setState(() => _toasts.remove(m)); });
      }
    }
    _lastSeq = newest;
    final s = _party.state;
    if (s != null && _w == null) {
      // The party knows what's playing: start the player for it.
      setState(() {
        _w = WatchController(
          type: s.type,
          tmdbId: s.tmdbId,
          library: context.read<LibraryRepository>(),
          tmdb: context.read<TmdbService>(),
          session: context.read<SessionStore>(),
          party: _party,
        )..addListener(_onWatch);
      });
      if (widget.inviteOnOpen && !_invited) {
        _invited = true;
        WidgetsBinding.instance.addPostFrameCallback((_) { if (mounted) showInviteSheet(context, _party); });
      }
    }
    final n = _party.notice;
    if (n != null) {
      _party.notice = null;
      toast(context, n, error: true);
    }
  }

  void _onWatch() {
    final n = _w?.notice;
    if (n != null) {
      _w!.notice = null;
      toast(context, n);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: Listenable.merge([_party, ?_w]),
      builder: (context, _) {
        switch (_party.status) {
          case PartyStatus.gone:
            return _message(Icons.groups_outlined, 'This party has ended', 'Everyone left, or it was more than two days ago.');
          case PartyStatus.forbidden:
            return _message(Icons.lock_outline_rounded, "Can't join this party", _party.message.isNotEmpty ? _party.message : "Only the host's friends and people they invite can join.");
          case PartyStatus.error:
            return _message(Icons.wifi_off_rounded, "Couldn't reach the party", _party.message);
          default:
        }
        final w = _w;
        if (w == null) {
          return Scaffold(appBar: AppBar(), body: const Column(children: [Skeleton(aspectRatio: 16 / 9, radius: 0), SizedBox(height: 16), Center(child: CircularProgressIndicator())]));
        }
        return _body(context, w);
      },
    );
  }

  // Width of the panel beside the movie in fullscreen (none in the Movie view).
  double _panelWidth(BuildContext context) {
    final w = MediaQuery.sizeOf(context).width;
    return switch (_view) { 'cams' => min(320, w * 0.36), 'chat' => min(360, w * 0.45), _ => 0 };
  }

  Widget _roundButton(IconData icon, String label, VoidCallback? onTap, {bool on = false}) => IconButton.filledTonal(
        onPressed: onTap, icon: Icon(icon), tooltip: label,
        style: IconButton.styleFrom(
          backgroundColor: on ? Colors.white : Colors.black54,
          foregroundColor: on ? Colors.black : Colors.white,
          disabledBackgroundColor: Colors.black38,
          disabledForegroundColor: Colors.white38,
        ),
      );

  // Fullscreen controls over the movie: pick the view, sync, leave fullscreen.
  Widget _toolbar(WatchController w, int unread) {
    final canSync = _party.canControl ? (w.source.tracks && w.syncSpot != null) : w.canResync;
    return Column(mainAxisSize: MainAxisSize.min, children: [
      for (final v in _views) ...[
        Badge(
          isLabelVisible: v.id == 'chat' && unread > 0,
          label: Text('$unread'),
          child: _roundButton(v.icon, v.id == 'chat' && unread > 0 ? '${v.label}, $unread new' : v.label, () => _setView(v.id), on: _view == v.id),
        ),
        const SizedBox(height: 8),
      ],
      const SizedBox(height: 6),
      _party.canControl
          ? _roundButton(Icons.sync_rounded, 'Sync everyone to me', canSync ? () => _party.syncTo(w.syncSpot!) : null)
          : _roundButton(Icons.my_location_rounded, 'Resync me', canSync ? w.resync : null),
      const SizedBox(height: 8),
      _roundButton(Icons.fullscreen_exit_rounded, 'Exit fullscreen', exitFullscreen),
    ]);
  }

  // Cameras view: everyone's face, as big as the panel allows, and the call controls.
  Widget _camsPanel(BuildContext context) {
    final c = context.colors;
    final tiles = callTiles(_party, width: null);
    return ColoredBox(
      color: Colors.black,
      child: SafeArea(
        left: false,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Expanded(
            child: tiles.isEmpty
                ? Center(child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Text("No one's on camera yet. Join the call to watch each other's reactions.", textAlign: TextAlign.center, style: TextStyle(color: c.onScrim.withValues(alpha: 0.7))),
                  ))
                : Center(
                    child: GridView.count(
                      shrinkWrap: true,
                      crossAxisCount: tiles.length > 3 ? 2 : 1,
                      childAspectRatio: 16 / 9,
                      mainAxisSpacing: 8,
                      crossAxisSpacing: 8,
                      padding: const EdgeInsets.all(10),
                      children: tiles,
                    ),
                  ),
          ),
          Container(
            margin: const EdgeInsets.fromLTRB(8, 0, 8, 8),
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
            decoration: BoxDecoration(color: c.ink, borderRadius: BorderRadius.circular(16)),
            child: CallControlsBar(party: _party),
          ),
        ]),
      ),
    );
  }

  // Chat view: the faces (folded away if you like), call controls, then the chat.
  Widget _chatPanel(BuildContext context) {
    final c = context.colors;
    final height = MediaQuery.sizeOf(context).height;
    return ColoredBox(
      color: c.ink,
      child: SafeArea(
        left: false,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          ConstrainedBox(
            constraints: BoxConstraints(maxHeight: height * 0.4),
            child: CallColumn(party: _party, open: _camsOpen, onToggle: () => _setCams(!_camsOpen)),
          ),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), child: CallControlsBar(party: _party)),
          const Divider(height: 1),
          Expanded(child: ChatPanel(party: _party)),
        ]),
      ),
    );
  }

  Widget _message(IconData icon, String title, String text) => Scaffold(
        appBar: AppBar(),
        body: Padding(
          padding: const EdgeInsets.all(16),
          child: EmptyState(
            icon: icon, title: title, message: text,
            action: OutlinedButton(onPressed: () => context.go('/friends'), child: const Text('Back to friends')),
          ),
        ),
      );

  Widget _body(BuildContext context, WatchController w) {
    final c = context.colors;
    final landscape = MediaQuery.orientationOf(context) == Orientation.landscape;
    final cur = w.current;
    // Chat counts as read while the Chat view shows it.
    if (landscape && _chatShown && _lastSeq > _readSeq) _readSeq = _lastSeq;
    final unread = _party.messages.where((m) => m.kind == 'chat' && m.seq > _readSeq && m.userId != _party.myId).length;
    final subtitle = w.isSeries && cur != null ? '${formatEpisode(cur)}${w.nameOf(cur) != null ? ' · ${w.nameOf(cur)}' : ''}' : 'Watch party';
    final tabs = [const Tab(text: 'Party'), ChatTabLabel(party: _party, index: 1), if (w.isSeries) const Tab(text: 'Episodes'), const Tab(text: 'Server')];

    return PopScope(
      canPop: !landscape,
      onPopInvokedWithResult: (didPop, _) { if (!didPop) exitFullscreen(); },
      child: DefaultTabController(
        length: tabs.length,
        child: Scaffold(
          backgroundColor: landscape ? Colors.black : null,
          resizeToAvoidBottomInset: true,
          appBar: landscape
              ? null
              : AppBar(
                  titleSpacing: 0,
                  leading: IconButton(onPressed: () => context.pop(), icon: const Icon(Icons.close_rounded), tooltip: 'Leave the party'),
                  title: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Icon(Icons.groups_rounded, size: 18, color: c.accent),
                      const SizedBox(width: 6),
                      Flexible(child: Text(w.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: display(context, 24))),
                    ]),
                    Text(subtitle, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13, color: c.boneMuted, fontFeatures: tnum)),
                  ]),
                  actions: [
                    IconButton(onPressed: enterFullscreen, icon: const Icon(Icons.fullscreen_rounded), tooltip: 'Fullscreen'),
                    IconButton(onPressed: () => showInviteSheet(context, _party), icon: const Icon(Icons.person_add_alt_rounded), tooltip: 'Invite'),
                  ],
                ),
          // One Flex for both layouts, the player always its first child, so
          // turning the phone resizes the player instead of reloading it.
          body: Flex(direction: landscape ? Axis.horizontal : Axis.vertical, crossAxisAlignment: CrossAxisAlignment.start, children: [
            PlayerFrame(
              controller: w,
              landscape: landscape,
              width: landscape && _view != 'movie' ? MediaQuery.sizeOf(context).width - _panelWidth(context) : null,
              exitButton: false,
              overlay: Stack(fit: StackFit.expand, children: [
                CountdownOverlay(cue: _party.cue, resumes: w.source.resumes || w.source.control, autoStarts: w.autoStartsHere, needsPress: w.needsPress, lostSpot: w.lostSpot),
                if (landscape && !_chatShown && _toasts.isNotEmpty)
                  Positioned(
                    left: 12, bottom: 16,
                    child: SafeArea(
                      right: false,
                      child: IgnorePointer(
                        child: ConstrainedBox(
                          constraints: const BoxConstraints(maxWidth: 320),
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                            for (final m in _toasts.skip(max(0, _toasts.length - 3)))
                              Container(
                                margin: const EdgeInsets.only(top: 6),
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                decoration: BoxDecoration(color: c.scrim.withValues(alpha: 0.82), borderRadius: BorderRadius.circular(12)),
                                child: Text.rich(TextSpan(children: [
                                  TextSpan(text: '${m.username}  ', style: TextStyle(fontWeight: FontWeight.w700, color: c.marquee)),
                                  TextSpan(text: m.text.isNotEmpty ? m.text : '📷 Photo', style: TextStyle(color: c.onScrim)),
                                ]), maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5)),
                              ),
                          ]),
                        ),
                      ),
                    ),
                  ),
                if (landscape)
                  Positioned(
                    right: 10, top: 0, bottom: 0,
                    child: SafeArea(
                      left: false,
                      right: _view == 'movie',
                      child: Center(child: SingleChildScrollView(child: _toolbar(w, unread))),
                    ),
                  ),
              ]),
            ),
            if (landscape && _view == 'cams') SizedBox(width: _panelWidth(context), child: _camsPanel(context)),
            if (landscape && _view == 'chat') SizedBox(width: _panelWidth(context), child: _chatPanel(context)),
            if (!landscape) ...[
              CallStrip(party: _party),
              SpotLine(controller: w),
              TabBar(isScrollable: true, tabAlignment: TabAlignment.start, tabs: tabs),
              Expanded(
                child: TabBarView(children: [
                  PartyPanel(
                    party: _party,
                    liveTime: w.source.tracks ? w.liveTime : null,
                    syncSpot: w.source.tracks ? w.syncSpot : null,
                    serverLabel: w.source.label,
                    autoStarts: w.autoStartsHere,
                    canSeek: w.source.resumes,
                    controlled: w.source.control,
                    follow: FollowBar(party: _party, controller: w),
                    onInvite: () => showInviteSheet(context, _party),
                    onCatchUp: w.source.resumes && _party.canControl ? w.catchUp : null,
                  ),
                  ChatPanel(party: _party),
                  if (w.isSeries) EpisodeList(controller: w),
                  ServerPanel(controller: w, inParty: true),
                ]),
              ),
            ],
          ]),
        ),
      ),
    );
  }
}
