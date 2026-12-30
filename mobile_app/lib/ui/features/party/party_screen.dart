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
import 'party_controller.dart';
import 'party_widgets.dart';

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
  // Fullscreen: show the call and chat beside the player (remembered).
  late bool _side = context.read<SessionStore>().read('party.side') != '0';
  late bool _camsOpen = context.read<SessionStore>().read('party.cams') != '0';
  // With the panel hidden: chat messages not seen yet, and the newest ones
  // shown briefly over the player.
  int _readSeq = 0;
  int _lastSeq = -1;
  final List<PartyMessage> _toasts = [];

  void _setCams(bool on) {
    setState(() => _camsOpen = on);
    context.read<SessionStore>().write('party.cams', on ? '1' : '0');
  }

  bool get _landscape => MediaQuery.orientationOf(context) == Orientation.landscape;

  void _setSide(bool on) {
    setState(() {
      _side = on;
      if (on) _toasts.clear();
    });
    context.read<SessionStore>().write('party.side', on ? '1' : '0');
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
    } else if (mounted && _landscape && !_side) {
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

  double _panelWidth(BuildContext context) => min(360, MediaQuery.sizeOf(context).width * 0.45);

  Widget _roundButton(IconData icon, String label, VoidCallback onTap) => IconButton.filledTonal(
        onPressed: onTap, icon: Icon(icon), tooltip: label,
        style: IconButton.styleFrom(backgroundColor: Colors.black54, foregroundColor: Colors.white),
      );

  // Fullscreen side panel: title, sync, faces, call controls, then the chat.
  Widget _sidePanel(BuildContext context, WatchController w) {
    final c = context.colors;
    final cur = w.current;
    final height = MediaQuery.sizeOf(context).height;
    return ColoredBox(
      color: c.ink,
      child: SafeArea(
        left: false,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 4, 4, 0),
            child: Row(children: [
              Expanded(child: Text(
                '${w.title}${cur != null ? ' · ${formatEpisode(cur)}' : ''}',
                maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700),
              )),
              IconButton(onPressed: () => _setSide(false), icon: const Icon(Icons.keyboard_double_arrow_right_rounded), tooltip: 'Hide call and chat'),
              IconButton(onPressed: exitFullscreen, icon: const Icon(Icons.fullscreen_exit_rounded), tooltip: 'Exit fullscreen'),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: _party.canControl
                ? Row(children: [
                    Expanded(child: FilledButton(
                      style: FilledButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 8)),
                      onPressed: w.source.tracks && w.syncSpot != null ? () => _party.syncTo(w.syncSpot!) : null,
                      child: const Text('Sync to me', overflow: TextOverflow.ellipsis),
                    )),
                    const SizedBox(width: 6),
                    Expanded(child: OutlinedButton(
                      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 38), padding: const EdgeInsets.symmetric(horizontal: 8)),
                      onPressed: () => _party.syncTo(0),
                      child: const Text('Restart together', overflow: TextOverflow.ellipsis),
                    )),
                  ])
                : FollowBar(party: _party, controller: w, compact: true),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 6),
            child: SyncModeNote(autoStarts: w.autoStartsHere, canSeek: w.source.resumes, serverLabel: w.source.label, short: true, controlled: w.source.control),
          ),
          ConstrainedBox(
            constraints: BoxConstraints(maxHeight: height * 0.45),
            child: CallColumn(party: _party, open: _camsOpen, onToggle: () => _setCams(!_camsOpen)),
          ),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4), child: CallControlsBar(party: _party)),
          const Divider(),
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
    // Chat counts as read while the side panel shows it.
    if (landscape && _side && _lastSeq > _readSeq) _readSeq = _lastSeq;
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
              width: landscape && _side ? MediaQuery.sizeOf(context).width - _panelWidth(context) : null,
              exitButton: false,
              overlay: Stack(fit: StackFit.expand, children: [
                CountdownOverlay(cue: _party.cue, resumes: w.source.resumes || w.source.control, autoStarts: w.autoStartsHere, needsPress: w.needsPress, lostSpot: w.lostSpot),
                if (landscape && !_side && _toasts.isNotEmpty)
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
                                  TextSpan(text: m.text, style: TextStyle(color: c.onScrim)),
                                ]), maxLines: 3, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13.5)),
                              ),
                          ]),
                        ),
                      ),
                    ),
                  ),
                if (landscape && !_side)
                  Positioned(
                    right: 10, top: 0, bottom: 0,
                    child: SafeArea(
                      left: false,
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                        Badge(
                          isLabelVisible: unread > 0,
                          label: Text('$unread'),
                          child: _roundButton(Icons.forum_rounded, unread > 0 ? 'Show call and chat, $unread new' : 'Show call and chat', () => _setSide(true)),
                        ),
                        const SizedBox(height: 10),
                        _roundButton(Icons.fullscreen_exit_rounded, 'Exit fullscreen', exitFullscreen),
                      ]),
                    ),
                  ),
              ]),
            ),
            if (landscape && _side) SizedBox(width: _panelWidth(context), child: _sidePanel(context, w)),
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
