import 'dart:async';
import 'dart:math';

import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:permission_handler/permission_handler.dart';

import '../../../config.dart';
import '../../../domain/models.dart';

// Voice and video for a watch party, the same protocol as the website's
// lib/call.js, so phones and browsers share one call: every pair connects
// directly (WebRTC mesh); offers and answers ride on the party heartbeat;
// each session has a random callId; of each pair, the lower user id offers;
// descriptions are sent whole, after ICE gathering.

final _iceServers = [
  {'urls': ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']},
  if (AppConfig.turnUrls.isNotEmpty)
    {'urls': AppConfig.turnUrls.split(',').map((u) => u.trim()).toList(), 'username': AppConfig.turnUsername, 'credential': AppConfig.turnCredential},
];

const _retry = Duration(seconds: 12);

class RemotePeer {
  RemotePeer(this.pc, this.remoteCall);
  final RTCPeerConnection pc;
  final String remoteCall;
  MediaStream? stream;
  final renderer = RTCVideoRenderer();
  String state = 'connecting'; // connecting | connected | failed
  DateTime offeredAt = DateTime.fromMillisecondsSinceEpoch(0);
  bool rendererReady = false;
}

class PartyCall {
  PartyCall({required this.myId, required this.send, required this.onChange});

  final String myId;
  final Future<void> Function(Map<String, dynamic> signal) send;
  final void Function() onChange;

  String callId = '';
  MediaStream? local;
  // Chosen devices (empty: system default), remembered by the screen.
  String micId = '';
  String camId = '';
  final localRenderer = RTCVideoRenderer();
  bool _localRendererReady = false;
  bool mic = false;
  bool cam = false;
  String error = '';
  bool speaker = true;
  final peers = <String, RemotePeer>{};

  bool get active => callId.isNotEmpty;
  bool get hasVideo => (local?.getVideoTracks().isNotEmpty ?? false);

  String _randomId() {
    final r = Random.secure();
    return List.generate(12, (_) => 'abcdefghijklmnopqrstuvwxyz0123456789'[r.nextInt(36)]).join();
  }

  Future<bool> start({required bool video}) async {
    error = '';
    final perms = await [Permission.microphone, if (video) Permission.camera].request();
    if (perms[Permission.microphone] != PermissionStatus.granted) {
      error = 'Microphone access is off. Allow it in Settings → Apps → TV Library → Permissions.';
      onChange();
      return false;
    }
    final wantVideo = video && perms[Permission.camera] == PermissionStatus.granted;
    MediaStream? stream;
    // The chosen devices first; if one is gone (unplugged, id changed), the
    // defaults, so a stale choice never stops you joining.
    for (final chosen in [true, false]) {
      if (!chosen && micId.isEmpty && camId.isEmpty) break;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          'audio': _audioConstraints(chosen ? micId : ''),
          'video': wantVideo ? _videoConstraints(chosen ? camId : '') : false,
        });
        break;
      } catch (_) {}
    }
    if (stream == null && wantVideo) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({'audio': _audioConstraints(''), 'video': false});
      } catch (_) {}
    }
    if (stream == null) {
      error = "Couldn't start your microphone. Another app may be using it.";
      onChange();
      return false;
    }
    if (video && !wantVideo) error = 'Camera access is off, so you joined with voice only.';
    if (video && wantVideo && stream.getVideoTracks().isEmpty) error = "Your camera isn't available, so you joined with voice only.";

    local = stream;
    mic = stream.getAudioTracks().isNotEmpty;
    cam = stream.getVideoTracks().isNotEmpty;
    if (!_localRendererReady) {
      await localRenderer.initialize();
      _localRendererReady = true;
    }
    localRenderer.srcObject = stream;
    await Helper.setSpeakerphoneOn(speaker);
    callId = _randomId();
    onChange();
    return true;
  }

  Map<String, dynamic> _audioConstraints(String id) => {
        'echoCancellation': true, 'noiseSuppression': true, 'autoGainControl': true,
        if (id.isNotEmpty) 'deviceId': {'exact': id},
      };

  Map<String, dynamic> _videoConstraints(String id) => {
        if (id.isNotEmpty) 'deviceId': {'exact': id} else 'facingMode': 'user',
        'width': {'ideal': 640}, 'height': {'ideal': 360}, 'frameRate': {'ideal': 24},
      };

  // Microphones and cameras on this phone. Labels can be empty until access
  // has been allowed.
  Future<({List<MediaDeviceInfo> mics, List<MediaDeviceInfo> cams})> listDevices() async {
    final all = await navigator.mediaDevices.enumerateDevices();
    return (
      mics: all.where((d) => d.kind == 'audioinput' && d.deviceId != 'default' && d.deviceId != 'communications').toList(),
      cams: all.where((d) => d.kind == 'videoinput').toList(),
    );
  }

  // Use another microphone or camera mid-call: capture just that track and
  // swap it into every connection. Nobody reconnects; mute stays mute.
  Future<bool> switchDevice(String kind, String id) async {
    if (kind == 'audio') micId = id; else camId = id;
    final stream = local;
    if (stream == null) return true;
    final old = (kind == 'audio' ? stream.getAudioTracks() : stream.getVideoTracks()).firstOrNull;
    if (old == null) return true; // not sending this kind: used next time
    MediaStream fresh;
    try {
      fresh = await navigator.mediaDevices.getUserMedia(
        kind == 'audio' ? {'audio': _audioConstraints(id), 'video': false} : {'audio': false, 'video': _videoConstraints(id)},
      );
    } catch (_) {
      error = "Couldn't switch to that ${kind == 'audio' ? 'microphone' : 'camera'}.";
      onChange();
      return false;
    }
    final track = (kind == 'audio' ? fresh.getAudioTracks() : fresh.getVideoTracks()).first;
    track.enabled = old.enabled;
    for (final p in peers.values) {
      for (final sender in await p.pc.getSenders()) {
        if (sender.track?.id == old.id) await sender.replaceTrack(track);
      }
    }
    await stream.removeTrack(old);
    await stream.addTrack(track);
    await old.stop();
    if (_localRendererReady) localRenderer.srcObject = stream;
    error = '';
    onChange();
    return true;
  }

  Future<void> stop() async {
    for (final id in peers.keys.toList()) {
      await _drop(id);
    }
    for (final t in local?.getTracks() ?? <MediaStreamTrack>[]) {
      await t.stop();
    }
    await local?.dispose();
    local = null;
    if (_localRendererReady) localRenderer.srcObject = null;
    callId = '';
    mic = cam = false;
    onChange();
  }

  Future<void> dispose() async {
    await stop();
    if (_localRendererReady) await localRenderer.dispose();
  }

  void setMic(bool on) {
    for (final t in local?.getAudioTracks() ?? <MediaStreamTrack>[]) {
      t.enabled = on;
    }
    mic = on && (local?.getAudioTracks().isNotEmpty ?? false);
    onChange();
  }

  // Turning the camera on after joining with voice only starts a new session
  // with video; everyone reconnects on their next heartbeat.
  Future<void> setCam(bool on) async {
    if (on && !hasVideo) {
      final wasMic = mic;
      await stop();
      if (await start(video: true)) setMic(wasMic);
      return;
    }
    for (final t in local?.getVideoTracks() ?? <MediaStreamTrack>[]) {
      t.enabled = on;
    }
    cam = on && hasVideo;
    onChange();
  }

  Future<void> switchCamera() async {
    final track = local?.getVideoTracks().firstOrNull;
    if (track != null) await Helper.switchCamera(track);
  }

  Future<void> setSpeaker(bool on) async {
    speaker = on;
    await Helper.setSpeakerphoneOn(on);
    onChange();
  }

  Future<void> _drop(String userId) async {
    final p = peers.remove(userId);
    if (p == null) return;
    p.pc.onTrack = null;
    p.pc.onConnectionState = null;
    await p.pc.close();
    if (p.rendererReady) {
      p.renderer.srcObject = null;
      await p.renderer.dispose();
    }
  }

  Future<RemotePeer> _peer(String userId, String remoteCall) async {
    await _drop(userId);
    final pc = await createPeerConnection({'iceServers': _iceServers, 'sdpSemantics': 'unified-plan'});
    final p = RemotePeer(pc, remoteCall);
    peers[userId] = p;
    await p.renderer.initialize();
    p.rendererReady = true;
    for (final t in local?.getTracks() ?? <MediaStreamTrack>[]) {
      await pc.addTrack(t, local!);
    }
    pc.onTrack = (event) async {
      if (event.streams.isNotEmpty) {
        p.stream = event.streams.first;
      } else {
        p.stream ??= await createLocalMediaStream('remote-$userId');
        await p.stream!.addTrack(event.track);
      }
      p.renderer.srcObject = p.stream;
      onChange();
    };
    pc.onConnectionState = (state) {
      if (state == RTCPeerConnectionState.RTCPeerConnectionStateConnected) p.state = 'connected';
      if (state == RTCPeerConnectionState.RTCPeerConnectionStateFailed) p.state = 'failed';
      onChange();
    };
    return p;
  }

  // Wait until the description carries its ICE candidates (or 3 seconds).
  Future<void> _gathered(RTCPeerConnection pc) async {
    if (pc.iceGatheringState == RTCIceGatheringState.RTCIceGatheringStateComplete) return;
    final done = Completer<void>();
    pc.onIceGatheringState = (s) {
      if (s == RTCIceGatheringState.RTCIceGatheringStateComplete && !done.isCompleted) done.complete();
    };
    await done.future.timeout(const Duration(seconds: 3), onTimeout: () {});
  }

  Future<void> _offer(String userId, String remoteCall) async {
    final p = await _peer(userId, remoteCall);
    final pc = p.pc;
    // Always offer to receive both, so a voice-only person still sees cameras.
    if (!hasVideo) {
      await pc.addTransceiver(kind: RTCRtpMediaType.RTCRtpMediaTypeVideo, init: RTCRtpTransceiverInit(direction: TransceiverDirection.RecvOnly));
    }
    if (local?.getAudioTracks().isEmpty ?? true) {
      await pc.addTransceiver(kind: RTCRtpMediaType.RTCRtpMediaTypeAudio, init: RTCRtpTransceiverInit(direction: TransceiverDirection.RecvOnly));
    }
    p.offeredAt = DateTime.now();
    await pc.setLocalDescription(await pc.createOffer());
    await _gathered(pc);
    if (peers[userId] != p) return;
    final desc = await pc.getLocalDescription();
    await send({'to': userId, 'fromCall': callId, 'toCall': remoteCall, 'kind': 'offer', 'sdp': desc?.sdp});
    onChange();
  }

  final _offering = <String>{};

  // Called on every heartbeat with the people in the party.
  void update(List<PartyMember> members) {
    if (!active) return;
    final inCall = {for (final m in members) if (m.callId.isNotEmpty && m.userId != myId) m.userId: m.callId};
    for (final entry in peers.entries.toList()) {
      if (inCall[entry.key] != entry.value.remoteCall) {
        _drop(entry.key).then((_) => onChange());
      }
    }
    inCall.forEach((userId, remoteCall) {
      if (myId.compareTo(userId) > 0 || _offering.contains(userId)) return; // they offer
      final p = peers[userId];
      final stuck = p != null && p.state != 'connected' && DateTime.now().difference(p.offeredAt) > _retry;
      if (p == null || stuck) {
        _offering.add(userId);
        _offer(userId, remoteCall).catchError((_) {}).whenComplete(() => _offering.remove(userId));
      }
    });
  }

  Future<void> signal(Map<String, dynamic> s) async {
    if (!active) return;
    final from = '${s['from']}';
    if (s['kind'] == 'offer') {
      final p = await _peer(from, '${s['fromCall']}');
      await p.pc.setRemoteDescription(RTCSessionDescription('${s['sdp']}', 'offer'));
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      await _gathered(p.pc);
      if (peers[from] != p) return;
      final desc = await p.pc.getLocalDescription();
      await send({'to': from, 'fromCall': callId, 'toCall': s['fromCall'], 'kind': 'answer', 'sdp': desc?.sdp});
    } else if (s['kind'] == 'answer') {
      final p = peers[from];
      if (p != null && p.remoteCall == s['fromCall'] && p.pc.signalingState == RTCSignalingState.RTCSignalingStateHaveLocalOffer) {
        await p.pc.setRemoteDescription(RTCSessionDescription('${s['sdp']}', 'answer'));
      }
    }
    onChange();
  }
}
