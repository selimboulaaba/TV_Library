import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { controlParty, inviteToParty, leaveParty, leavePartyOnExit, likePartyMessage, sendPartyMessage, sendPartySignal, setPartyAdmin, syncParty } from './social'
import { getUserId } from './auth'
import { notifyError } from './notify'
import { PartyCall } from './call'

const BEAT_MS = 1000         // heartbeat while the window is visible or in a call
const IDLE_BEAT_MS = 4000    // hidden window, not in a call
const ADVANCING_MS = 2500    // no new player time for this long = paused

// Everything a watch party page needs: the shared state (title, episode,
// server, countdown), who's here and where their player is, the chat, and the
// call. One heartbeat a second keeps it all current; see PartyService.sync.
export function useParty(partyId) {
    const myId = getUserId()
    const [status, setStatus] = useState('loading') // loading | live | gone | forbidden | error
    const [message, setMessage] = useState('')
    const [party, setParty] = useState(null)
    const [members, setMembers] = useState([])
    const [messages, setMessages] = useState([])
    const [call, setCall] = useState(null)
    const [cue, setCue] = useState(null) // { id, position, by, deadline } (deadline in Date.now() ms)

    const local = useRef({ time: 0, duration: 0, at: '', lastTime: -1, advancedAt: 0 })
    const after = useRef(0)
    const likesAfter = useRef(0)
    const myLikes = useRef(new Map()) // seq → { like, at }: a like sent from here, until the server has it
    const join = useRef(true)
    const seenCues = useRef(new Map())
    const pending = useRef(null) // optimistic party changes, kept until the server agrees
    const server = useRef(null) // the party as the server last sent it
    const sentPlay = useRef(null) // { kind, at }: a pause or resume sent from here, until the server has it
    const callRef = useRef(null)
    if (!callRef.current) {
        callRef.current = new PartyCall({
            myId,
            send: (signal) => sendPartySignal(partyId, signal).catch(() => {}),
            onChange: () => setCall(callRef.current.snapshot()),
        })
    }

    useEffect(() => {
        let alive = true
        let timer = null
        let controller = null
        let failures = 0

        const beat = async () => {
            const c = callRef.current
            const l = local.current
            const playing = Date.now() - l.advancedAt < ADVANCING_MS
            controller = new AbortController()
            try {
                const res = await syncParty(partyId, {
                    join: join.current,
                    after: after.current,
                    likesAfter: likesAfter.current,
                    state: { time: l.time, duration: l.duration, at: l.at, playing, callId: c.callId, mic: c.mic, cam: c.cam },
                }, controller.signal)
                if (!alive) return
                failures = 0
                if (res.rejoin) { join.current = true; return schedule(0) }
                if (res.gone) { setStatus('gone'); c.stop(); return }
                if (res.forbidden) { setStatus('forbidden'); setMessage(res.message || ''); c.stop(); return }
                if (!res.success) return schedule()
                join.current = false

                const p = res.party
                server.current = p
                const mine = pending.current
                if (mine && Object.entries(mine).every(([k, v]) => p[k] === v)) pending.current = null
                setParty(pending.current ? { ...p, ...pending.current } : p)

                // A countdown is timed from when we first hear of it, using the
                // database's own count of what's left.
                if (p.cue?.id && p.cueIn != null) {
                    if (!seenCues.current.has(p.cue.id)) seenCues.current.set(p.cue.id, Date.now() + p.cueIn)
                    const deadline = seenCues.current.get(p.cue.id)
                    setCue(cur => (cur?.id === p.cue.id ? cur : { ...p.cue, deadline }))
                } else setCue(null)

                setMembers(res.members)
                if (res.messages.length) {
                    after.current = res.messages[res.messages.length - 1].seq
                    setMessages(list => {
                        const known = new Set(list.map(m => m.seq))
                        return [...list, ...res.messages.filter(m => !known.has(m.seq))].slice(-200)
                    })
                }
                // Likes that changed since last time. A like you just sent stays
                // as you left it for a few seconds, until the server has it.
                for (const [seq, mine] of myLikes.current) {
                    if (Date.now() - mine.at > 5000) myLikes.current.delete(seq)
                }
                if (res.likes?.length) {
                    likesAfter.current = Math.max(likesAfter.current, ...res.likes.map(l => l.rev || 0))
                    const id = String(myId)
                    const changed = new Map(res.likes.map(l => {
                        const mine = myLikes.current.get(l.seq)
                        const likes = l.likes.map(String).filter(x => !mine || x !== id)
                        return [l.seq, mine?.like ? [...likes, id] : likes]
                    }))
                    setMessages(list => list.map(m => (changed.has(m.seq) ? { ...m, likes: changed.get(m.seq) } : m)))
                }
                c.update(res.members)
                for (const s of res.signals) await c.signal(s).catch(() => {})
                setStatus('live')
            } catch (err) {
                if (!alive || err?.code === 'ERR_CANCELED') return
                failures += 1
                if (failures >= 5) setStatus(s => (s === 'loading' ? 'error' : s))
            }
            schedule()
        }

        const schedule = (ms) => {
            if (!alive) return
            const quiet = document.visibilityState === 'hidden' && !callRef.current.active
            timer = setTimeout(beat, ms ?? (quiet ? IDLE_BEAT_MS : BEAT_MS) * (failures > 2 ? 3 : 1))
        }

        beat()
        const onExit = () => leavePartyOnExit(partyId)
        window.addEventListener('pagehide', onExit)
        return () => {
            alive = false
            clearTimeout(timer)
            controller?.abort()
            window.removeEventListener('pagehide', onExit)
            callRef.current.stop()
            leaveParty(partyId).catch(() => {})
        }
    }, [partyId]) // eslint-disable-line react-hooks/exhaustive-deps

    // Called by the player page whenever the embedded player reports its time.
    // `paused`: the player said it paused, so it stops counting as playing now
    // rather than once its time has stood still for a while.
    const report = useCallback(({ time, duration, at, paused }) => {
        const l = local.current
        if (paused) l.advancedAt = 0
        if (Number.isFinite(time)) {
            // Only a running player moves forward; a new episode resetting to 0 doesn't count.
            if (!paused && duration > 0 && time > 0 && Math.abs(time - l.lastTime) > 0.2) l.advancedAt = Date.now()
            l.lastTime = time
            l.time = time
        }
        if (duration > 0) l.duration = duration
        if (at !== undefined && at !== l.at) { l.at = at; l.advancedAt = 0 }
    }, [])

    const change = useCallback(async (changes, label) => {
        const { sourceLabel, ...shared } = changes
        pending.current = { ...(pending.current || {}), ...shared }
        setParty(p => (p ? { ...p, ...shared } : p))
        const res = await controlParty(partyId, { ...shared, sourceLabel }).catch(() => null)
        if (!res?.success) { pending.current = null; notifyError(res?.message || `Couldn't ${label}. Try again.`) }
    }, [partyId])

    // Everyone to `position`: a countdown then play (sync, resume) or stop there (pause).
    const sendCue = useCallback(async (position, kind, failure) => {
        if (kind !== 'sync') sentPlay.current = { kind, at: Date.now() }
        const res = await controlParty(partyId, { cue: { position: Math.max(0, position), kind } }).catch(() => null)
        if (!res?.success) { sentPlay.current = null; notifyError(failure) }
    }, [partyId])

    // Whether the party is paused: the last cue was a pause. A pause or resume
    // just sent from here counts before the server's answer comes back.
    const isPaused = useCallback(() => {
        const mine = sentPlay.current
        if (mine && Date.now() - mine.at < 5000) return mine.kind === 'pause'
        return server.current?.cue?.kind === 'pause'
    }, [])

    const actions = useMemo(() => ({
        setEpisode: (ep) => change({ season: ep.season, episode: ep.episode }, 'change the episode'),
        setSource: (id, label) => change({ source: id, sourceLabel: label }, 'change the server'),
        syncTo: (position) => sendCue(position, 'sync', "Couldn't sync everyone. Try again."),
        pauseAll: (position) => sendCue(position, 'pause', "Couldn't pause for everyone."),
        resumeAll: (position) => sendCue(position, 'resume', "Couldn't resume for everyone."),
        isPaused,
        say: async (text, image) => {
            const res = await sendPartyMessage(partyId, text, image).catch(() => null)
            if (!res?.success) { notifyError(res?.message || "Your message didn't send."); return false }
            return true
        },
        // Like a message, or take the like back. Shows at once; undone if it fails.
        like: async (seq, on) => {
            const id = String(myId)
            const apply = (yes) => setMessages(list => list.map(m => {
                if (m.seq !== seq) return m
                const likes = (m.likes || []).map(String).filter(x => x !== id)
                return { ...m, likes: yes ? [...likes, id] : likes }
            }))
            myLikes.current.set(seq, { like: on, at: Date.now() })
            apply(on)
            const res = await likePartyMessage(partyId, seq, on).catch(() => null)
            if (!res?.success) { myLikes.current.delete(seq); apply(!on) }
        },
        // The host lets a member run the party too, or takes it back.
        setAdmin: async (memberId, admin) => {
            const res = await setPartyAdmin(partyId, memberId, admin).catch(() => null)
            if (!res?.success) notifyError(res?.message || "Couldn't change that. Try again.")
        },
        invite: async (ids) => {
            const res = await inviteToParty(partyId, ids).catch(() => null)
            if (!res?.success) { notifyError(res?.message || "Invites didn't send."); return false }
            return true
        },
        joinCall: (video) => callRef.current.start({ video }),
        leaveCall: () => callRef.current.stop(),
        setMic: (on) => callRef.current.setMic(on),
        setCam: (on) => callRef.current.setCam(on),
        pickDevice: (kind, deviceId) => callRef.current.switchDevice(kind, deviceId),
    }), [change, sendCue, isPaused, partyId, myId])

    // Who runs the party: the host and the admins they picked. Everyone else
    // follows the leader: the host when here, else the first admin here.
    const roles = useMemo(() => {
        const id = String(myId)
        const host = party ? String(party.hostId) : ''
        const admins = new Set((party?.admins || []).map(String))
        const isHost = host === id
        const here = members.map(m => String(m.userId))
        const leaderId = here.includes(host) ? host : here.find(m => admins.has(m)) || ''
        return { isHost, canControl: isHost || admins.has(id), hostId: host, admins, leader: members.find(m => String(m.userId) === leaderId) || null }
    }, [party, members, myId])

    return { status, message, party, members, messages, cue, call: call || callRef.current.snapshot(), myId, report, local, ...roles, ...actions }
}
