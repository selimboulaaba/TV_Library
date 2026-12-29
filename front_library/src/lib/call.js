// Voice and video for a watch party: every pair of people connects directly
// (WebRTC mesh), so sound and video never pass through a server and cost
// nothing. Fine for a handful of friends; each extra person adds one upload.
//
// Setting up a connection needs an offer and an answer to cross over; those
// ride on the party heartbeat (see useParty). Each person in the call has a
// random `callId` per session, so a stale offer from a previous session is
// never mistaken for the current one. Of each pair, the lower user id offers.
//
// Public STUN servers find each computer's public address, which connects
// most home networks. Strict networks (some mobile carriers, offices) also
// need a TURN relay: set VITE_TURN_URLS / VITE_TURN_USERNAME /
// VITE_TURN_CREDENTIAL in front_library/.env (Cloudflare and Metered both
// have free tiers).

const env = import.meta.env
const ICE_SERVERS = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    ...(env.VITE_TURN_URLS ? [{ urls: env.VITE_TURN_URLS.split(',').map(u => u.trim()), username: env.VITE_TURN_USERNAME, credential: env.VITE_TURN_CREDENTIAL }] : []),
]
const RETRY_MS = 12000

// The microphone and camera picked in the call settings, remembered per
// browser. Empty means the system default.
const PREF_KEYS = { audio: 'call.mic', video: 'call.cam' }
export const getDevicePref = (kind) => { try { return localStorage.getItem(PREF_KEYS[kind]) || '' } catch { return '' } }
export const setDevicePref = (kind, id) => { try { id ? localStorage.setItem(PREF_KEYS[kind], id) : localStorage.removeItem(PREF_KEYS[kind]) } catch { /* private mode */ } }

const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
const VIDEO = { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 24 } }

// getUserMedia with the picked devices. One that's gone (unplugged, or the
// id changed) falls back to the default instead of failing the call.
async function capture({ audio = false, video = false }) {
    const mic = audio && getDevicePref('audio'), cam = video && getDevicePref('video')
    const constraints = (pick) => ({
        audio: audio ? { ...AUDIO, ...(pick && mic ? { deviceId: { exact: mic } } : {}) } : false,
        video: video ? { ...VIDEO, ...(pick && cam ? { deviceId: { exact: cam } } : {}) } : false,
    })
    try {
        return await navigator.mediaDevices.getUserMedia(constraints(true))
    } catch (err) {
        if (!(mic || cam) || !['OverconstrainedError', 'NotFoundError', 'NotReadableError'].includes(err?.name)) throw err
        return navigator.mediaDevices.getUserMedia(constraints(false))
    }
}

// Microphones and cameras on this computer. Names only show once the site
// has been allowed to use them.
export async function listDevices() {
    const all = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) || []
    const named = (list, word) => list.map((d, i) => ({ id: d.deviceId, label: d.label || `${word} ${i + 1}` }))
    return {
        mics: named(all.filter(d => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications'), 'Microphone'),
        cams: named(all.filter(d => d.kind === 'videoinput'), 'Camera'),
        labelled: all.some(d => d.label),
    }
}

const randomId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

// The whole description in one message, instead of trickling candidates one
// heartbeat at a time. Gathering is usually done well within the timeout.
const gathered = (pc) => new Promise(resolve => {
    if (pc.iceGatheringState === 'complete') return resolve()
    const done = () => { clearTimeout(timer); pc.removeEventListener('icegatheringstatechange', check); resolve() }
    const check = () => pc.iceGatheringState === 'complete' && done()
    const timer = setTimeout(done, 3000)
    pc.addEventListener('icegatheringstatechange', check)
})

export class PartyCall {
    constructor({ myId, send, onChange }) {
        this.myId = String(myId)
        this.send = send          // (signal) => Promise, posts an offer/answer
        this.onChange = onChange  // () => void, after anything visible changes
        this.callId = ''
        this.local = null
        this.mic = false
        this.cam = false
        this.peers = new Map()    // userId → { pc, remoteCall, stream, state, offeredAt }
        this.error = ''
    }

    get active() { return Boolean(this.callId) }

    snapshot() {
        return {
            active: this.active,
            callId: this.callId,
            mic: this.mic,
            cam: this.cam,
            hasVideo: Boolean(this.local?.getVideoTracks().length),
            local: this.local,
            error: this.error,
            remotes: [...this.peers.entries()].map(([userId, p]) => ({ userId, stream: p.stream, state: p.state })),
        }
    }

    async start({ video }) {
        this.error = ''
        let stream = null
        try {
            stream = await capture({ audio: true, video })
        } catch (err) {
            // No camera, or camera refused: fall back to voice only.
            if (video) {
                try { stream = await capture({ audio: true }) } catch { /* handled below */ }
                if (stream) this.error = "Your camera isn't available, so you joined with voice only."
            }
            if (!stream) {
                this.error = err?.name === 'NotAllowedError'
                    ? 'Microphone access was blocked. Allow it in the browser (the icon at the left of the address bar), then try again.'
                    : "No microphone was found."
                this.onChange()
                return false
            }
        }
        this.local = stream
        this.mic = stream.getAudioTracks().length > 0
        this.cam = stream.getVideoTracks().length > 0
        stream.getTracks().forEach(t => this.watch(t))
        this.callId = randomId()
        this.onChange()
        return true
    }

    // A device unplugged or taken by another app ends its track on its own.
    watch(t) {
        t.addEventListener('ended', () => {
            if (!this.local?.getTracks().includes(t)) return
            if (t.kind === 'video') { this.cam = false; this.error = 'Your camera stopped. Turn it back on to rejoin with video.' }
            else { this.mic = false; this.error = 'Your microphone stopped. Leave the call and join again to fix it.' }
            this.local.removeTrack(t)
            this.onChange()
        })
    }

    // Picking another microphone or camera mid-call swaps the track in every
    // connection, without reconnecting anyone.
    async switchDevice(kind, deviceId) {
        setDevicePref(kind, deviceId)
        const old = kind === 'audio' ? this.local?.getAudioTracks()[0] : this.local?.getVideoTracks()[0]
        if (!old) { this.onChange(); return }
        let track
        try {
            track = (await capture({ [kind]: true }))[kind === 'audio' ? 'getAudioTracks' : 'getVideoTracks']()[0]
        } catch {
            this.error = kind === 'audio' ? "That microphone isn't available." : "That camera isn't available."
            this.onChange()
            return
        }
        track.enabled = old.enabled
        for (const { pc } of this.peers.values()) {
            const sender = pc.getSenders().find(s => s.track === old)
            if (sender) await sender.replaceTrack(track).catch(() => {})
        }
        // A new stream object, so <video> elements pick the new track up.
        this.local = new MediaStream([...this.local.getTracks().filter(t => t !== old), track])
        old.stop()
        this.watch(track)
        this.error = ''
        this.onChange()
    }

    stop() {
        for (const userId of [...this.peers.keys()]) this.drop(userId)
        this.local?.getTracks().forEach(t => t.stop())
        this.local = null
        this.callId = ''
        this.mic = this.cam = false
        this.onChange()
    }

    setMic(on) {
        this.local?.getAudioTracks().forEach(t => { t.enabled = on })
        this.mic = on && Boolean(this.local?.getAudioTracks().length)
        this.onChange()
    }

    // Turning the camera on after joining with voice only starts a new session
    // with video; everyone reconnects to it on their next heartbeat.
    async setCam(on) {
        if (on && !this.local?.getVideoTracks().length) {
            const mic = this.mic
            this.stop()
            if (await this.start({ video: true })) this.setMic(mic)
            return
        }
        this.local?.getVideoTracks().forEach(t => { t.enabled = on })
        this.cam = on && Boolean(this.local?.getVideoTracks().length)
        this.onChange()
    }

    drop(userId) {
        const p = this.peers.get(userId)
        if (!p) return
        p.pc.onconnectionstatechange = null
        p.pc.ontrack = null
        p.pc.close()
        this.peers.delete(userId)
    }

    peer(userId, remoteCall) {
        this.drop(userId)
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
        const p = { pc, remoteCall, stream: new MediaStream(), state: 'connecting', offeredAt: 0 }
        this.local?.getTracks().forEach(t => pc.addTrack(t, this.local))
        pc.ontrack = (e) => { p.stream.addTrack(e.track); this.onChange() }
        pc.onconnectionstatechange = () => {
            p.state = pc.connectionState === 'connected' ? 'connected' : pc.connectionState === 'failed' ? 'failed' : p.state
            this.onChange()
        }
        this.peers.set(userId, p)
        return p
    }

    async offer(userId, remoteCall) {
        const p = this.peer(userId, remoteCall)
        const { pc } = p
        // Always offer to receive both, so a voice-only person still sees others' cameras.
        if (!this.local?.getVideoTracks().length) pc.addTransceiver('video', { direction: 'recvonly' })
        if (!this.local?.getAudioTracks().length) pc.addTransceiver('audio', { direction: 'recvonly' })
        p.offeredAt = Date.now()
        await pc.setLocalDescription(await pc.createOffer())
        await gathered(pc)
        if (this.peers.get(userId) !== p) return
        await this.send({ to: userId, fromCall: this.callId, toCall: remoteCall, kind: 'offer', sdp: pc.localDescription.sdp })
        this.onChange()
    }

    // Called on every heartbeat with the people currently in the party.
    update(members) {
        if (!this.active) return
        const inCall = new Map(members.filter(m => m.callId && String(m.userId) !== this.myId).map(m => [String(m.userId), m.callId]))
        for (const [userId, p] of this.peers) {
            if (inCall.get(userId) !== p.remoteCall) { this.drop(userId); this.onChange() }
        }
        for (const [userId, remoteCall] of inCall) {
            if (this.myId > userId) continue // they offer
            const p = this.peers.get(userId)
            const stuck = p && p.state !== 'connected' && Date.now() - p.offeredAt > RETRY_MS
            if (!p || stuck) this.offer(userId, remoteCall).catch(() => {})
        }
    }

    async signal(s) {
        if (!this.active) return
        const from = String(s.from)
        if (s.kind === 'offer') {
            const p = this.peer(from, s.fromCall)
            const { pc } = p
            await pc.setRemoteDescription({ type: 'offer', sdp: s.sdp })
            await pc.setLocalDescription(await pc.createAnswer())
            await gathered(pc)
            if (this.peers.get(from) !== p) return
            await this.send({ to: from, fromCall: this.callId, toCall: s.fromCall, kind: 'answer', sdp: pc.localDescription.sdp })
        } else if (s.kind === 'answer') {
            const p = this.peers.get(from)
            if (p && p.remoteCall === s.fromCall && p.pc.signalingState === 'have-local-offer') {
                await p.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp })
            }
        }
        this.onChange()
    }
}
