import 'dart:async';

import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../../data/repositories/social_repository.dart';
import '../../../domain/format.dart';
import '../../../domain/models.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../watch/sources.dart';
import '../watch/watch_controller.dart';
import 'party_controller.dart';

// Big notice over the player when someone syncs, pauses or resumes. Syncs
// and resumes count down: players that can start by themselves do so at
// zero; with the others, everyone presses play. A pause shows who paused.
class CountdownOverlay extends StatefulWidget {
  const CountdownOverlay({super.key, required this.cue, required this.resumes, required this.autoStarts, this.needsPress = false, this.lostSpot});
  final Cue? cue;
  final bool resumes;
  final bool autoStarts;
  final bool needsPress;
  final double? lostSpot; // a sync couldn't put this player there: ask to skip
  @override
  State<CountdownOverlay> createState() => _CountdownOverlayState();
}

class _CountdownOverlayState extends State<CountdownOverlay> {
  Timer? _tick;
  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(milliseconds: 100), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final cue = widget.cue;
    final c = context.colors;
    Widget hint(String text) => IgnorePointer(
          child: Align(
            alignment: Alignment.topCenter,
            child: Container(
              margin: const EdgeInsets.all(10),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(color: c.scrim.withValues(alpha: 0.86), borderRadius: BorderRadius.circular(14)),
              child: Text(text, style: TextStyle(color: c.onScrim, fontSize: 13.5, fontWeight: FontWeight.w600)),
            ),
          ),
        );
    if (widget.needsPress) return hint("The player didn't start by itself. Press play and it catches up.");
    if (cue == null) return const SizedBox.shrink();
    final left = cue.deadline.difference(DateTime.now()).inMilliseconds;
    // A pause on a server that can't jump stays up longer: everyone pauses by hand.
    final shownFor = cue.isPause ? (widget.resumes ? 3500 : 8000) : 2500;
    if (left < -shownFor) {
      final lostSpot = widget.lostSpot;
      return lostSpot == null ? const SizedBox.shrink() : hint('Your player opened at its own saved spot. Skip to ${clock(lostSpot)} to be with everyone.');
    }
    final go = left <= 0;
    final spot = clock(cue.position);
    final String big, line, by;
    if (cue.isPause) {
      big = 'Paused';
      line = widget.resumes ? 'Everyone stopped at the same spot' : 'Pause your player too';
      by = '${cue.by} paused at $spot';
    } else if (cue.kind == 'resume') {
      big = go ? (widget.autoStarts ? 'Go' : 'Play') : '${(left / 1000).ceil()}';
      line = widget.autoStarts
          ? (go ? 'Resuming everyone together' : 'Everyone resumes at zero')
          : go ? 'Press play now' : 'Get ready to press play at zero';
      by = '${cue.by} resumed at $spot';
    } else {
      big = go ? (widget.autoStarts ? 'Go' : 'Play') : '${(left / 1000).ceil()}';
      line = widget.autoStarts
          ? (go ? 'Starting everyone together' : 'Everyone starts playing at zero')
          : go ? 'Press play now' : !widget.resumes && cue.position > 5 ? 'Skip to $spot and press play at zero' : 'Get ready to press play at zero';
      by = '${cue.by} synced everyone${cue.position > 5 ? ' to $spot' : ' to the start'}';
    }
    return IgnorePointer(
      child: Align(
        alignment: Alignment.topCenter,
        child: Container(
          margin: const EdgeInsets.all(10),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          decoration: BoxDecoration(color: c.scrim.withValues(alpha: 0.86), borderRadius: BorderRadius.circular(16)),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Text(big, style: display(context, cue.isPause ? 34 : 46, color: go && !cue.isPause ? c.marquee : c.onScrim)),
            const SizedBox(width: 12),
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 210),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                Text(line, style: TextStyle(color: c.onScrim, fontSize: 13.5, fontWeight: FontWeight.w600)),
                Text(by, style: TextStyle(color: c.onScrim.withValues(alpha: 0.7), fontSize: 12)),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

// Faces of everyone in the call, under the player.
class CallStrip extends StatelessWidget {
  const CallStrip({super.key, required this.party});
  final PartyController party;

  @override
  Widget build(BuildContext context) {
    final call = party.call;
    final others = party.members.where((m) => m.callId.isNotEmpty && m.userId != party.myId).toList();
    if (!call.active && others.isEmpty) return const SizedBox.shrink();
    return SizedBox(
      height: 104,
      child: ListView(scrollDirection: Axis.horizontal, padding: const EdgeInsets.fromLTRB(12, 8, 12, 4), children: callTiles(party)),
    );
  }
}

// Everyone in the call, others first and you last.
List<Widget> callTiles(PartyController party, {double? width = 150}) {
  final call = party.call;
  final others = party.members.where((m) => m.callId.isNotEmpty && m.userId != party.myId);
  final me = party.members.where((m) => m.userId == party.myId).firstOrNull;
  return [
    for (final m in others)
      Builder(builder: (_) {
        final p = call.active ? call.peers[m.userId] : null;
        final hasVideo = m.cam && p?.stream != null && (p!.stream!.getVideoTracks().isNotEmpty);
        return _Tile(
          name: m.username, seed: m.avatarSeed, renderer: hasVideo ? p.renderer : null, mic: m.mic,
          state: call.active ? (p?.state ?? 'connecting') : 'connected', width: width,
        );
      }),
    if (call.active && me != null)
      _Tile(name: 'You', seed: me.avatarSeed, renderer: call.cam ? call.localRenderer : null, mirror: true, mic: call.mic, state: 'connected', width: width),
  ];
}

// The same faces one under another, for the fullscreen side panel, under a
// header that folds them away.
class CallColumn extends StatelessWidget {
  const CallColumn({super.key, required this.party, required this.open, required this.onToggle});
  final PartyController party;
  final bool open;
  final VoidCallback onToggle;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final tiles = callTiles(party, width: null);
    if (tiles.isEmpty) return const SizedBox.shrink();
    return Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      InkWell(
        onTap: onToggle,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 6, 10, 6),
          child: Row(children: [
            Text('Cameras · ${tiles.length}', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: c.boneDim, fontFeatures: tnum)),
            const Spacer(),
            Icon(open ? Icons.expand_less_rounded : Icons.expand_more_rounded, size: 20, color: c.boneDim, semanticLabel: open ? 'Hide cameras' : 'Show cameras'),
          ]),
        ),
      ),
      if (open)
        Flexible(
          child: ListView.separated(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            shrinkWrap: true,
            itemCount: tiles.length,
            separatorBuilder: (_, _) => const SizedBox(height: 6),
            itemBuilder: (_, i) => AspectRatio(aspectRatio: 16 / 9, child: tiles[i]),
          ),
        ),
    ]);
  }
}

// For members: whose player they follow, how close they are, and a button
// to jump back to them.
class FollowBar extends StatelessWidget {
  const FollowBar({super.key, required this.party, required this.controller, this.compact = false});
  final PartyController party;
  final WatchController controller;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final lead = party.leader;
    final target = controller.leaderTime;
    final String state;
    Color color = c.boneDim;
    if (lead == null) {
      state = 'The host and admins are away';
    } else if (lead.at.isNotEmpty && party.myAt.isNotEmpty && lead.at != party.myAt) {
      state = 'On ${displayEpisode(lead.at)}';
      color = c.accent;
    } else if (target == null || (controller.liveTime ?? 0) <= 0) {
      state = 'Waiting for the players';
    } else if (!lead.playing) {
      state = 'Paused at ${clock(target)}';
    } else {
      final diff = (controller.estimatedTime - target).round();
      state = diff.abs() <= 3 ? 'In sync' : '${diff.abs()}s ${diff > 0 ? 'ahead' : 'behind'}';
      color = diff.abs() <= 3 ? c.completed : c.accent;
    }
    return Row(children: [
      Icon(Icons.link_rounded, size: 18, color: c.boneDim),
      const SizedBox(width: 8),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(lead == null ? 'Not following anyone' : 'Following ${lead.username}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
        Text(state, style: TextStyle(fontSize: 12.5, color: color, fontFeatures: tnum)),
      ])),
      if (controller.canResync)
        compact
            ? IconButton(onPressed: controller.resync, icon: const Icon(Icons.sync_rounded), tooltip: 'Resync me')
            : OutlinedButton.icon(onPressed: controller.resync, icon: const Icon(Icons.sync_rounded, size: 18), label: const Text('Resync me')),
    ]);
  }
}

// Mute, camera, devices and leave (or join), in one compact row.
class CallControlsBar extends StatefulWidget {
  const CallControlsBar({super.key, required this.party});
  final PartyController party;
  @override
  State<CallControlsBar> createState() => _CallControlsBarState();
}

class _CallControlsBarState extends State<CallControlsBar> {
  bool _joining = false;
  Future<void> _join(bool video) async {
    setState(() => _joining = true);
    await widget.party.call.start(video: video);
    if (mounted) setState(() => _joining = false);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final call = widget.party.call;
    final settings = IconButton(onPressed: () => showDeviceSheet(context, widget.party), icon: const Icon(Icons.settings_outlined), tooltip: 'Microphone and camera');
    if (!call.active) {
      return Row(children: [
        Expanded(child: FilledButton.icon(
          style: FilledButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 10)),
          onPressed: _joining ? null : () => _join(false), icon: const Icon(Icons.mic_rounded, size: 18), label: const Text('Voice'))),
        const SizedBox(width: 6),
        Expanded(child: OutlinedButton.icon(
          style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 10)),
          onPressed: _joining ? null : () => _join(true), icon: const Icon(Icons.videocam_rounded, size: 18), label: const Text('Camera'))),
        settings,
      ]);
    }
    return Row(children: [
      IconButton.filledTonal(onPressed: () => call.setMic(!call.mic), icon: Icon(call.mic ? Icons.mic_rounded : Icons.mic_off_rounded, color: call.mic ? null : c.danger), tooltip: call.mic ? 'Mute' : 'Unmute'),
      IconButton.filledTonal(onPressed: () => call.setCam(!call.cam), icon: Icon(call.cam ? Icons.videocam_rounded : Icons.videocam_off_rounded), tooltip: call.cam ? 'Turn camera off' : 'Turn camera on'),
      settings,
      const Spacer(),
      IconButton(onPressed: call.stop, icon: Icon(Icons.call_end_rounded, color: c.danger), tooltip: 'Leave call'),
    ]);
  }
}

class _Tile extends StatelessWidget {
  const _Tile({required this.name, required this.seed, required this.renderer, required this.mic, required this.state, this.mirror = false, this.width = 150});
  final String name;
  final String seed;
  final RTCVideoRenderer? renderer;
  final bool mic;
  final bool mirror;
  final String state;
  final double? width;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Container(
      width: width,
      margin: EdgeInsets.only(right: width == null ? 0 : 8),
      decoration: BoxDecoration(color: c.ink700, borderRadius: BorderRadius.circular(14)),
      clipBehavior: Clip.antiAlias,
      child: Stack(fit: StackFit.expand, children: [
        if (renderer != null)
          RTCVideoView(renderer!, mirror: mirror, objectFit: RTCVideoViewObjectFit.RTCVideoViewObjectFitCover)
        else
          Center(child: Avatar(seed: seed, size: 52)),
        Positioned(
          left: 6, bottom: 6, right: 6,
          child: Align(
            alignment: Alignment.centerLeft,
            child: Pill(child: Row(mainAxisSize: MainAxisSize.min, children: [
              if (!mic) ...[Icon(Icons.mic_off_rounded, size: 12, color: c.danger), const SizedBox(width: 4)],
              Flexible(child: Text(name, overflow: TextOverflow.ellipsis)),
            ])),
          ),
        ),
        if (state != 'connected')
          Positioned(
            right: 6, top: 6,
            child: Tooltip(
              message: state == 'failed' ? "Can't reach them directly; retrying" : 'Connecting',
              child: Container(
                width: 24, height: 24, padding: const EdgeInsets.all(5),
                decoration: BoxDecoration(color: c.scrim.withValues(alpha: 0.7), shape: BoxShape.circle),
                child: state == 'failed'
                    ? Icon(Icons.warning_amber_rounded, size: 14, color: c.accent)
                    : CircularProgressIndicator(strokeWidth: 2, color: c.onScrim),
              ),
            ),
          ),
      ]),
    );
  }
}

// The Party tab: sync controls, people and the call.
class PartyPanel extends StatefulWidget {
  const PartyPanel({super.key, required this.party, required this.liveTime, required this.syncSpot, required this.serverLabel, required this.autoStarts, required this.canSeek, required this.onInvite, required this.onCatchUp, this.controlled = false, this.follow});
  final PartyController party;
  final bool controlled; // the page commands the player (BingeAPI)
  final Widget? follow; // shown to members instead of the sync buttons
  final double? liveTime;
  final double? syncSpot; // where "Sync everyone to me" sends people
  final String serverLabel;
  final bool autoStarts;
  final bool canSeek;
  final VoidCallback onInvite;
  final ValueChanged<double>? onCatchUp;

  @override
  State<PartyPanel> createState() => _PartyPanelState();
}

class _PartyPanelState extends State<PartyPanel> {
  bool _joining = false;

  Future<void> _join(bool video) async {
    setState(() => _joining = true);
    await widget.party.call.start(video: video);
    if (mounted) setState(() => _joining = false);
  }

  // Where someone's player is compared with yours.
  (String, Color) _sync(PartyMember m, bool isMe) {
    final c = context.colors;
    final p = widget.party;
    if (m.duration <= 0) return ('Loading the player', c.boneDim);
    if (p.myAt.isNotEmpty && m.at.isNotEmpty && m.at != p.myAt) return ('On ${displayEpisode(m.at)}', c.accent);
    if (!m.playing) return ('Paused at ${clock(m.time)}', c.boneDim);
    if (isMe || p.myDuration <= 0) return ('Playing · ${clock(m.time)}', c.completed);
    final diff = (m.time + m.age / 1000 - p.myTime).round();
    if (diff.abs() <= 2) return ('In sync', c.completed);
    final gap = diff.abs() >= 90 ? '${(diff.abs() / 60).round()} min' : '${diff.abs()}s';
    return ('$gap ${diff > 0 ? 'ahead' : 'behind'}', diff.abs() > 10 ? c.accent : c.boneDim);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final party = widget.party;
    final call = party.call;

    // Someone already playing this episode, well ahead or behind you.
    final ahead = party.members
        .where((m) => m.userId != party.myId && m.playing && m.at == party.myAt && m.duration > 0)
        .map((m) => (m.username, m.time + m.age / 1000))
        .fold<(String, double)?>(null, (best, x) => best == null || x.$2 > best.$2 ? x : best);
    // Not while a cue is moving everyone, or while the party is paused.
    final cue = party.cue;
    final settled = cue == null || (!cue.isPause && DateTime.now().difference(cue.deadline) > const Duration(seconds: 45));
    final showCatchUp = widget.onCatchUp != null && settled && ahead != null && (ahead.$2 - (widget.liveTime ?? 0)).abs() > 15;

    return ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 24), children: [
          if (showCatchUp)
            Container(
              margin: const EdgeInsets.only(bottom: 10),
              padding: const EdgeInsets.fromLTRB(14, 6, 6, 6),
              decoration: BoxDecoration(color: c.ink800, borderRadius: BorderRadius.circular(14)),
              child: Row(children: [
                Expanded(child: Text('${ahead.$1} is at ${clock(ahead.$2)}', style: const TextStyle(fontFeatures: tnum))),
                FilledButton.icon(onPressed: () => widget.onCatchUp!(ahead.$2 + 4), icon: const Icon(Icons.fast_forward_rounded, size: 18), label: const Text('Catch up')),
              ]),
            ),
          if (party.canControl)
            Wrap(spacing: 8, runSpacing: 8, children: [
              FilledButton.icon(
                onPressed: widget.syncSpot != null ? () => party.syncTo(widget.syncSpot!) : null,
                icon: const Icon(Icons.sync_rounded, size: 18),
                label: Text('Sync everyone to me${(widget.liveTime ?? 0) > 0 ? ' · ${clock(widget.liveTime!)}' : ''}'),
              ),
              OutlinedButton(onPressed: () => party.syncTo(0), child: const Text('Restart together')),
            ])
          else if (widget.follow != null)
            widget.follow!,
          const SizedBox(height: 10),
          SyncModeNote(autoStarts: widget.autoStarts, canSeek: widget.canSeek, serverLabel: widget.serverLabel, controlled: widget.controlled),
          const SizedBox(height: 14),
          Row(children: [
            Text('Here now · ${party.members.length}', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w500, color: c.boneDim, fontFeatures: tnum)),
            const Spacer(),
            TextButton.icon(onPressed: widget.onInvite, icon: const Icon(Icons.person_add_alt_rounded, size: 18), label: const Text('Invite')),
          ]),
          for (final m in party.members)
            Builder(builder: (_) {
              final isMe = m.userId == party.myId;
              final (label, color) = _sync(m, isMe);
              return Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(children: [
                  Avatar(seed: m.avatarSeed, size: 34),
                  const SizedBox(width: 12),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      Flexible(child: Text.rich(TextSpan(children: [
                        TextSpan(text: m.username, style: const TextStyle(fontWeight: FontWeight.w600)),
                        if (isMe) TextSpan(text: ' (you)', style: TextStyle(color: c.boneDim)),
                      ]), maxLines: 1, overflow: TextOverflow.ellipsis)),
                      if (m.userId == party.state?.hostId)
                        Padding(padding: const EdgeInsets.only(left: 6), child: Icon(Icons.workspace_premium_rounded, size: 16, color: c.marquee, semanticLabel: 'host'))
                      else if (party.isAdmin(m.userId))
                        Padding(padding: const EdgeInsets.only(left: 6), child: Icon(Icons.shield_rounded, size: 15, color: c.completed, semanticLabel: 'admin')),
                    ]),
                    Text(label, style: TextStyle(fontSize: 12.5, color: color, fontFeatures: tnum)),
                  ])),
                  if (party.isHost && !isMe)
                    TextButton(
                      onPressed: () => party.setAdmin(m.userId, !party.isAdmin(m.userId)),
                      child: Text(party.isAdmin(m.userId) ? 'Remove admin' : 'Make admin'),
                    ),
                  if (m.callId.isNotEmpty) ...[
                    Icon(m.mic ? Icons.mic_none_rounded : Icons.mic_off_rounded, size: 18, color: m.mic ? c.boneDim : c.danger),
                    if (m.cam) Padding(padding: const EdgeInsets.only(left: 4), child: Icon(Icons.videocam_outlined, size: 18, color: c.boneDim)),
                  ],
                ]),
              );
            }),
          const SizedBox(height: 6),
          const Divider(),
          const SizedBox(height: 10),
          if (!call.active)
            Row(children: [
              Expanded(child: FilledButton.icon(onPressed: _joining ? null : () => _join(false), icon: const Icon(Icons.mic_rounded), label: const Text('Join voice'))),
              const SizedBox(width: 8),
              Expanded(child: OutlinedButton.icon(onPressed: _joining ? null : () => _join(true), icon: const Icon(Icons.videocam_rounded), label: const Text('With camera'))),
              const SizedBox(width: 4),
              IconButton(onPressed: () => showDeviceSheet(context, party), icon: const Icon(Icons.settings_outlined), tooltip: 'Microphone and camera'),
            ])
          else
            Row(children: [
              IconButton.filledTonal(
                onPressed: () => call.setMic(!call.mic),
                icon: Icon(call.mic ? Icons.mic_rounded : Icons.mic_off_rounded, color: call.mic ? null : c.danger),
                tooltip: call.mic ? 'Mute' : 'Unmute',
              ),
              IconButton.filledTonal(
                onPressed: () => call.setCam(!call.cam),
                icon: Icon(call.cam ? Icons.videocam_rounded : Icons.videocam_off_rounded),
                tooltip: call.cam ? 'Turn camera off' : 'Turn camera on',
              ),
              if (call.cam) IconButton.filledTonal(onPressed: call.switchCamera, icon: const Icon(Icons.cameraswitch_outlined), tooltip: 'Switch camera'),
              IconButton.filledTonal(onPressed: () => showDeviceSheet(context, party), icon: const Icon(Icons.settings_outlined), tooltip: 'Microphone and camera'),
              IconButton.filledTonal(
                onPressed: () => call.setSpeaker(!call.speaker),
                icon: Icon(call.speaker ? Icons.volume_up_rounded : Icons.hearing_rounded),
                tooltip: call.speaker ? 'Use earpiece' : 'Use speaker',
              ),
              const Spacer(),
              TextButton.icon(
                style: TextButton.styleFrom(foregroundColor: c.danger),
                onPressed: call.stop,
                icon: const Icon(Icons.call_end_rounded, size: 18),
                label: const Text('Leave call'),
              ),
            ]),
          if (call.error.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(call.error, style: TextStyle(color: c.accent, fontSize: 13))),
    ]);
  }
}

// Which microphone and camera the call uses.
Future<void> showDeviceSheet(BuildContext context, PartyController party) => showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (_) => _DeviceSheet(party: party),
    );

class _DeviceSheet extends StatefulWidget {
  const _DeviceSheet({required this.party});
  final PartyController party;
  @override
  State<_DeviceSheet> createState() => _DeviceSheetState();
}

class _DeviceSheetState extends State<_DeviceSheet> {
  List<MediaDeviceInfo> _mics = [], _cams = [];
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    _load();
    navigator.mediaDevices.ondevicechange = (_) => _load();
  }

  @override
  void dispose() {
    navigator.mediaDevices.ondevicechange = null;
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final d = await widget.party.call.listDevices();
      if (mounted) setState(() { _mics = d.mics; _cams = d.cams; _loaded = true; });
    } catch (_) {
      if (mounted) setState(() => _loaded = true);
    }
  }

  Widget _picker(String label, String kind, List<MediaDeviceInfo> devices, String value, String fallback) {
    final ids = devices.map((d) => d.deviceId).toSet();
    return DropdownButtonFormField<String>(
      initialValue: ids.contains(value) ? value : '',
      isExpanded: true,
      decoration: InputDecoration(labelText: label),
      items: [
        const DropdownMenuItem(value: '', child: Text('System default')),
        for (var i = 0; i < devices.length; i++)
          DropdownMenuItem(
            value: devices[i].deviceId,
            child: Text(devices[i].label.isNotEmpty ? devices[i].label : '$fallback ${i + 1}', overflow: TextOverflow.ellipsis),
          ),
      ],
      onChanged: (id) async {
        await widget.party.chooseDevice(kind, id ?? '');
        if (mounted) setState(() {});
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final call = widget.party.call;
    final unnamed = [..._mics, ..._cams].any((d) => d.label.isEmpty);
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Microphone and camera', style: display(context, 30)),
          const SizedBox(height: 14),
          if (!_loaded)
            const Padding(padding: EdgeInsets.all(20), child: Center(child: CircularProgressIndicator()))
          else ...[
            _picker('Microphone', 'audio', _mics, call.micId, 'Microphone'),
            const SizedBox(height: 14),
            _picker('Camera', 'video', _cams, call.camId, 'Camera'),
            if (unnamed) Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text("Device names show once you've joined the call and allowed access.", style: TextStyle(color: c.boneDim, fontSize: 13)),
            ),
            if (call.active) Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text('Changes apply right away; nobody gets disconnected.', style: TextStyle(color: c.boneDim, fontSize: 13)),
            ),
          ],
        ]),
      ),
    );
  }
}

// Whether this server syncs by itself, and what a sync will do.
class SyncModeNote extends StatelessWidget {
  const SyncModeNote({super.key, required this.autoStarts, required this.canSeek, required this.serverLabel, this.short = false, this.controlled = false});
  final bool autoStarts;
  final bool canSeek;
  final String serverLabel;
  final bool short;
  final bool controlled; // the page plays, pauses and seeks the player itself

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final color = autoStarts ? c.completed : c.accent;
    final autoServer = sources.any((s) => s.autoStarts && s.label == serverLabel);
    final text = controlled
        ? (short ? 'Everyone stays on the same second.' : "Everyone stays on the same second: the host's play, pause and jumps apply to everyone instantly.")
        : short
        ? (autoStarts ? 'Everyone starts by themselves. Pause and play are shared.' : 'Everyone presses play at zero. $autoSyncList sync automatically.')
        : autoStarts
            ? "Everyone's player jumps to the same spot and starts playing by itself after a short countdown. Pausing or resuming your player does the same for everyone."
            : autoServer
                ? "$serverLabel didn't start by itself on this phone last time, so here it's synced by hand: your player jumps to the spot and you press play when the countdown ends."
                : canSeek
                ? "$serverLabel can't be started from here: everyone's player jumps to the same spot, then each person presses play when the countdown ends. Switch to $autoSyncList for automatic sync."
                : "$serverLabel can't jump to a time or start by itself: after a sync, skip to the time shown and press play at zero. Switch to $autoSyncList for automatic sync.";
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(color: color.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(99)),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(autoStarts ? Icons.bolt_rounded : Icons.play_arrow_rounded, size: 15, color: color),
          const SizedBox(width: 4),
          Text(autoStarts ? 'Automatic sync' : 'Manual sync', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: color)),
        ]),
      ),
      const SizedBox(height: 6),
      Text(text, style: TextStyle(fontSize: 12.5, color: c.boneDim, height: 1.35)),
    ]);
  }
}

// The Chat tab: messages, newest at the bottom, and the box to write one.
class ChatPanel extends StatefulWidget {
  const ChatPanel({super.key, required this.party});
  final PartyController party;
  @override
  State<ChatPanel> createState() => _ChatPanelState();
}

class _ChatPanelState extends State<ChatPanel> {
  final _text = TextEditingController();
  final _scroll = ScrollController();
  bool _sending = false;
  int _seen = -1;

  @override
  void dispose() {
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final value = _text.text.trim();
    if (value.isEmpty || _sending) return;
    setState(() => _sending = true);
    final ok = await widget.party.say(value);
    if (!mounted) return;
    setState(() => _sending = false);
    if (ok) {
      _text.clear();
    } else {
      toast(context, "Your message didn't send.", error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final chats = widget.party.messages;
    // Follow new messages unless you've scrolled up to read.
    if (chats.length != _seen) {
      final first = _seen < 0;
      _seen = chats.length;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!_scroll.hasClients) return;
        final pos = _scroll.position;
        if (first || pos.maxScrollExtent - pos.pixels < 160) {
          _scroll.animateTo(pos.maxScrollExtent, duration: Duration(milliseconds: first ? 1 : 250), curve: Curves.easeOut);
        }
      });
    }
    return Column(children: [
      Expanded(
        child: chats.isEmpty
            ? Center(child: Text('Say hi. Messages stay with this party.', style: TextStyle(color: c.boneDim)))
            : ListView.builder(
                controller: _scroll,
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                itemCount: chats.length,
                itemBuilder: (_, i) => _Message(message: chats[i], mine: chats[i].userId == widget.party.myId),
              ),
      ),
      SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 6, 12, 8),
          child: Row(children: [
            Expanded(
              child: TextField(
                controller: _text,
                maxLength: 500,
                textInputAction: TextInputAction.send,
                textCapitalization: TextCapitalization.sentences,
                onSubmitted: (_) => _send(),
                decoration: const InputDecoration(hintText: 'Message', counterText: '', contentPadding: EdgeInsets.symmetric(horizontal: 16, vertical: 12)),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.filled(onPressed: _sending ? null : _send, icon: const Icon(Icons.send_rounded), tooltip: 'Send'),
          ]),
        ),
      ),
    ]);
  }
}

// "Chat" with the number of messages you haven't seen yet.
class ChatTabLabel extends StatefulWidget {
  const ChatTabLabel({super.key, required this.party, required this.index});
  final PartyController party;
  final int index;
  @override
  State<ChatTabLabel> createState() => _ChatTabLabelState();
}

class _ChatTabLabelState extends State<ChatTabLabel> {
  int _read = 0;
  TabController? _tabs;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _tabs?.removeListener(_onTab);
    _tabs = DefaultTabController.maybeOf(context)?..addListener(_onTab);
  }

  @override
  void dispose() {
    _tabs?.removeListener(_onTab);
    super.dispose();
  }

  void _onTab() => setState(() {});

  @override
  Widget build(BuildContext context) {
    final chats = widget.party.messages.where((m) => m.kind == 'chat').length;
    if (_tabs?.index == widget.index) _read = chats;
    final unread = chats - _read;
    return Tab(child: Row(mainAxisSize: MainAxisSize.min, children: [
      const Text('Chat'),
      if (unread > 0) ...[const SizedBox(width: 6), Badge(label: Text('$unread'))],
    ]));
  }
}

class _Message extends StatelessWidget {
  const _Message({required this.message, required this.mine});
  final PartyMessage message;
  final bool mine;
  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    if (message.kind == 'system') {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Center(child: Text(message.text, textAlign: TextAlign.center, style: TextStyle(fontSize: 12.5, color: c.boneDim))),
      );
    }
    return Align(
      alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.78),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 4),
          child: Column(crossAxisAlignment: mine ? CrossAxisAlignment.end : CrossAxisAlignment.start, children: [
            if (!mine) Padding(padding: const EdgeInsets.only(left: 4, bottom: 2), child: Text(message.username, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: c.boneMuted))),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 9),
              decoration: BoxDecoration(color: mine ? c.marquee : c.veil.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(18)),
              child: Text(message.text, style: TextStyle(color: mine ? c.marqueeInk : c.bone, fontSize: 14.5, height: 1.3)),
            ),
          ]),
        ),
      ),
    );
  }
}

// Pick friends to invite; they get a card with a Join button.
Future<void> showInviteSheet(BuildContext context, PartyController party) => showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (_) => _InviteSheet(party: party),
    );

class _InviteSheet extends StatefulWidget {
  const _InviteSheet({required this.party});
  final PartyController party;
  @override
  State<_InviteSheet> createState() => _InviteSheetState();
}

class _InviteSheetState extends State<_InviteSheet> {
  List<Friend>? _friends;
  final _picked = <String>{};
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    context.read<SocialRepository>().friends().then((d) {
      if (mounted) setState(() => _friends = d.friends);
    }).catchError((_) {
      if (mounted) setState(() => _friends = []);
    });
  }

  Future<void> _send() async {
    setState(() => _sending = true);
    final ok = await widget.party.invite(_picked.toList());
    if (!mounted) return;
    setState(() => _sending = false);
    toast(context, ok ? (_picked.length == 1 ? 'Invite sent' : '${_picked.length} invites sent') : "Invites didn't send.", error: !ok);
    if (ok) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final here = {for (final m in widget.party.members) m.userId};
    return SafeArea(
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.75),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 4),
            child: Text('Invite friends', style: display(context, 30)),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
            child: Text("They'll see an invitation to join you in ${widget.party.state?.title ?? 'this party'}.", style: TextStyle(color: c.boneMuted)),
          ),
          Flexible(
            child: _friends == null
                ? const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))
                : _friends!.isEmpty
                    ? Padding(padding: const EdgeInsets.all(20), child: Text('Add friends from the Friends tab first.', style: TextStyle(color: c.boneDim)))
                    : ListView(shrinkWrap: true, children: [
                        for (final f in _friends!)
                          CheckboxListTile(
                            value: here.contains(f.user.id) || _picked.contains(f.user.id),
                            onChanged: here.contains(f.user.id) ? null : (v) => setState(() => v == true ? _picked.add(f.user.id) : _picked.remove(f.user.id)),
                            secondary: Avatar(seed: f.user.avatarSeed, size: 40),
                            title: Text(f.user.username, maxLines: 1, overflow: TextOverflow.ellipsis),
                            subtitle: Text(here.contains(f.user.id) ? 'Already here' : f.now != null ? 'Watching ${f.now!.title}' : '', maxLines: 1, overflow: TextOverflow.ellipsis),
                          ),
                      ]),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
            child: FilledButton(
              onPressed: _picked.isEmpty || _sending ? null : _send,
              child: Text(_picked.length > 1 ? 'Invite ${_picked.length}' : 'Invite'),
            ),
          ),
        ]),
      ),
    );
  }
}
