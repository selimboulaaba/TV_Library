import { useEffect, useRef, useState } from 'react'
import { FiMic, FiMicOff, FiVideo, FiVideoOff, FiPhoneOff, FiSend, FiUserPlus, FiRefreshCw, FiSettings, FiZap, FiPlay, FiStar, FiShield, FiShieldOff, FiCrosshair } from 'react-icons/fi'
import Avatar from '../ui/Avatar'
import Button, { IconButton } from '../ui/Button'
import Select from '../ui/Select'
import TextField from '../ui/TextField'
import { clock, displayEpisode } from '../../lib/format'
import { getDevicePref, listDevices } from '../../lib/call'
import { AUTO_SYNC_LIST } from '../../lib/sources'

// Where someone's player is compared with yours: "in sync", "4s ahead",
// "paused", or the episode they're on if it isn't yours.
function syncLabel(member, mine, isMe) {
    if (!member.duration) return { text: 'Loading the player', tone: 'dim' }
    if (mine.at && member.at && member.at !== mine.at) return { text: `On ${displayEpisode(member.at)}`, tone: 'warn' }
    if (!member.playing) return { text: `Paused at ${clock(member.time)}`, tone: 'dim' }
    if (isMe || !mine.duration) return { text: `Playing · ${clock(member.time)}`, tone: 'ok' }
    const theirs = member.time + member.age / 1000
    const diff = Math.round(theirs - mine.time)
    if (Math.abs(diff) <= 2) return { text: 'In sync', tone: 'ok' }
    return { text: `${Math.abs(diff)}s ${diff > 0 ? 'ahead' : 'behind'}`, tone: Math.abs(diff) > 10 ? 'warn' : 'dim' }
}

const CUE_LEAD_S = 6 // the server starts a sync's countdown this far ahead (PartyService CUE_LEAD_MS)

const TONES = { ok: 'text-status-completed', warn: 'text-accent', dim: 'text-bone-dim' }

function People({ party, onInvite }) {
    const { members, myId, local, hostId, admins, isHost } = party
    const l = local.current
    const mine = { time: l.time + (Date.now() - l.advancedAt < 2500 ? (Date.now() - l.advancedAt) / 1000 : 0), duration: l.duration, at: l.at }
    return (
        <section aria-labelledby="people-heading">
            <div className="flex items-center justify-between gap-2">
                <h3 id="people-heading" className="text-sm font-medium text-bone-dim">Here now <span className="tnum">· {members.length}</span></h3>
                <Button size="sm" variant="ghost" icon={FiUserPlus} className="-mr-2" onClick={onInvite}>Invite</Button>
            </div>
            <ul className="mt-1">
                {members.map(m => {
                    const id = String(m.userId)
                    const isMe = id === String(myId)
                    const s = syncLabel(m, mine, isMe)
                    const role = id === hostId ? 'Host' : admins.has(id) ? 'Admin' : ''
                    return (
                        <li key={m.userId} className="flex items-center gap-3 py-2">
                            <Avatar seed={m.avatarSeed} size="sm" />
                            <div className="flex-1 min-w-0">
                                <p className="flex items-center gap-1.5 min-w-0 text-[14px] font-medium text-bone">
                                    <span className="truncate">{m.username}{isMe && <span className="text-bone-dim font-normal"> (you)</span>}</span>
                                    {role && (
                                        <span className="inline-flex items-center gap-1 h-5 px-1.5 rounded-full bg-marquee/15 text-accent text-[11px] font-semibold shrink-0">
                                            {role === 'Host' ? <FiStar className="w-3 h-3" aria-hidden="true" /> : <FiShield className="w-3 h-3" aria-hidden="true" />}{role}
                                        </span>
                                    )}
                                </p>
                                <p className={'text-[12px] tnum truncate ' + TONES[s.tone]}>{s.text}</p>
                            </div>
                            {m.callId && (
                                <span className="flex items-center gap-1 text-bone-dim" aria-label={`In the call${m.mic ? '' : ', muted'}${m.cam ? ', camera on' : ''}`}>
                                    {m.mic ? <FiMic className="w-3.5 h-3.5" /> : <FiMicOff className="w-3.5 h-3.5 text-danger" />}
                                    {m.cam && <FiVideo className="w-3.5 h-3.5" />}
                                </span>
                            )}
                            {isHost && !isMe && (
                                <IconButton
                                    size="sm"
                                    icon={admins.has(id) ? FiShieldOff : FiShield}
                                    label={admins.has(id) ? `Remove ${m.username} as admin` : `Make ${m.username} an admin: they can sync, pause and change the server or episode`}
                                    onClick={() => party.setAdmin(id, !admins.has(id))}
                                />
                            )}
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}

// Which microphone and camera the call uses.
function DeviceSettings({ party }) {
    const [devices, setDevices] = useState(null)
    const [picked, setPicked] = useState(() => ({ audio: getDevicePref('audio'), video: getDevicePref('video') }))

    useEffect(() => {
        const load = () => listDevices().then(setDevices)
        load()
        navigator.mediaDevices?.addEventListener?.('devicechange', load)
        return () => navigator.mediaDevices?.removeEventListener?.('devicechange', load)
    }, [party.call.active])

    const pick = (kind, id) => { setPicked(p => ({ ...p, [kind]: id })); party.pickDevice(kind, id) }
    const field = (kind, label, list) => (
        <Select
            label={label}
            hideLabel={false}
            size="sm"
            value={list.some(d => d.id === picked[kind]) ? picked[kind] : ''}
            onChange={(id) => pick(kind, id)}
            options={[{ value: '', label: 'System default' }, ...list.map(d => ({ value: d.id, label: d.label }))]}
        />
    )

    if (!devices) return null
    return (
        <div className="mt-3 flex flex-col gap-2.5 rounded-xl bg-veil/[0.04] p-3">
            {field('audio', 'Microphone', devices.mics)}
            {field('video', 'Camera', devices.cams)}
            {!devices.labelled && <p className="text-[12px] text-bone-dim">Device names show once you've joined the call and allowed access.</p>}
        </div>
    )
}

export function CallControls({ party }) {
    const { call } = party
    const [busy, setBusy] = useState(false)
    const [settings, setSettings] = useState(false)
    const join = async (video) => { setBusy(true); await party.joinCall(video); setBusy(false) }
    const gear = <IconButton variant={settings ? 'soft' : 'ghost'} icon={FiSettings} label="Microphone and camera" aria-expanded={settings} onClick={() => setSettings(o => !o)} />

    return (
        <section aria-label="Call" className="py-3 border-y border-veil/[0.06]">
            {!call.active ? (
                <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="primary" icon={FiMic} loading={busy} onClick={() => join(false)}>Join voice</Button>
                    <Button size="sm" icon={FiVideo} disabled={busy} onClick={() => join(true)}>With camera</Button>
                    <span className="flex-1" />
                    {gear}
                </div>
            ) : (
                <div className="flex items-center gap-2">
                    <IconButton variant={call.mic ? 'soft' : 'ghost'} icon={call.mic ? FiMic : FiMicOff} label={call.mic ? 'Mute' : 'Unmute'} onClick={() => party.setMic(!call.mic)} className={call.mic ? '' : '!text-danger'} />
                    <IconButton variant={call.cam ? 'soft' : 'ghost'} icon={call.cam ? FiVideo : FiVideoOff} label={call.cam ? 'Turn camera off' : 'Turn camera on'} onClick={() => party.setCam(!call.cam)} />
                    {gear}
                    <span className="flex-1" />
                    <Button size="sm" variant="danger" icon={FiPhoneOff} onClick={party.leaveCall}>Leave</Button>
                </div>
            )}
            {settings && <DeviceSettings party={party} />}
            {call.error && <p className="mt-2 text-[13px] text-accent">{call.error}</p>}
        </section>
    )
}

export function Chat({ party }) {
    const { messages, myId } = party
    const [text, setText] = useState('')
    const [sending, setSending] = useState(false)
    const listRef = useRef(null)
    const stick = useRef(true)

    // Follow new messages unless you've scrolled up to read.
    useEffect(() => {
        const el = listRef.current
        if (el && stick.current) el.scrollTop = el.scrollHeight
    }, [messages.length])

    const submit = async (e) => {
        e.preventDefault()
        const value = text.trim()
        if (!value || sending) return
        setSending(true)
        stick.current = true
        if (await party.say(value)) setText('')
        setSending(false)
    }

    return (
        <section aria-label="Chat" className="flex flex-col min-h-0 flex-1">
            <ol
                ref={listRef}
                onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40 }}
                className="flex-1 min-h-[180px] overflow-y-auto py-2 flex flex-col gap-2"
                aria-live="polite"
            >
                {messages.length === 0 && <li className="m-auto text-[13px] text-bone-dim">Say hi. Messages stay with this party.</li>}
                {messages.map(m => m.kind === 'system'
                    ? <li key={m.seq} className="text-center text-[12px] text-bone-dim">{m.text}</li>
                    : (
                        <li key={m.seq} className={'max-w-[85%] ' + (String(m.userId) === String(myId) ? 'self-end text-right' : 'self-start')}>
                            {String(m.userId) !== String(myId) && <span className="block text-[12px] font-medium text-bone-muted mb-0.5">{m.username}</span>}
                            <span className={'inline-block text-left rounded-2xl px-3 py-2 text-[14px] leading-snug break-words ' + (String(m.userId) === String(myId) ? 'bg-marquee text-marquee-ink' : 'bg-veil/[0.08] text-bone')}>{m.text}</span>
                        </li>
                    ))}
            </ol>
            <form onSubmit={submit} className="flex items-center gap-2 pt-2">
                <TextField
                    label="Message"
                    hideLabel
                    size="sm"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    maxLength={500}
                    autoComplete="off"
                    placeholder="Message"
                    className="flex-1"
                />
                <IconButton type="submit" icon={FiSend} label="Send" variant="primary" disabled={!text.trim() || sending} />
            </form>
        </section>
    )
}

// Sync controls under the player: send everyone to your spot. Players that
// can be started from here begin playing on their own when the countdown ends.
// Says whether this server syncs by itself or needs everyone to press play.
function SyncMode({ autoStarts, commanded, canTrack, sourceLabel, short }) {
    const badge = commanded
        ? <span className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-status-completed/15 text-status-completed text-[12px] font-semibold shrink-0"><FiZap className="w-3 h-3" aria-hidden="true" />Live sync</span>
        : autoStarts
        ? <span className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-status-completed/15 text-status-completed text-[12px] font-semibold shrink-0"><FiZap className="w-3 h-3" aria-hidden="true" />Automatic sync</span>
        : <span className="inline-flex items-center gap-1 h-6 px-2 rounded-full bg-marquee/15 text-accent text-[12px] font-semibold shrink-0"><FiPlay className="w-3 h-3" aria-hidden="true" />Manual sync</span>
    const text = commanded
        ? (short ? 'Everyone stays on your second: play, pause and jumps are shared.' : `Everyone stays on the same second as you: when you play, pause or jump in ${sourceLabel}, everyone's player does the same at once.`)
        : autoStarts
        ? (short ? 'Everyone starts by themselves. Pause and play are shared.' : "Everyone's player jumps to the same spot and starts playing by itself after a short countdown. Pausing or resuming your player does the same for everyone.")
        : canTrack
            ? (short ? `Everyone presses play at zero. ${AUTO_SYNC_LIST} sync automatically.` : `${sourceLabel} can't be started from here: everyone's player jumps to the same spot, then each person presses play when the countdown ends. Switch to ${AUTO_SYNC_LIST} for automatic sync.`)
            : (short ? `Restarts from 0:00; everyone presses play. ${AUTO_SYNC_LIST} sync automatically.` : `${sourceLabel} can't jump to a time or start by itself, so syncing restarts everyone from the beginning and each person presses play at zero. Switch to ${AUTO_SYNC_LIST} for automatic sync.`)
    return (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
            {badge}
            <p className="flex-1 min-w-[180px] text-[12px] text-bone-dim">{text}</p>
        </div>
    )
}

export function SyncBar({ party, liveTime, canTrack, autoStarts, commanded = false, sourceLabel, compact = false }) {
    // While you're playing, the countdown is aimed at where you'll be when it
    // ends, so your own player carries on without a jump.
    const ahead = liveTime > 0 && Date.now() - party.local.current.advancedAt < 2500 ? CUE_LEAD_S : 0
    const buttons = <>
        <Button size="sm" variant="primary" icon={FiRefreshCw} disabled={!(liveTime > 0)} onClick={() => party.syncTo(liveTime + ahead)}>
            Sync everyone to me{liveTime > 0 && !compact ? ` · ${clock(liveTime)}` : ''}
        </Button>
        <Button size="sm" onClick={() => party.syncTo(0)}>{compact ? 'Restart together' : 'Start together from 0:00'}</Button>
    </>
    const mode = <SyncMode autoStarts={autoStarts} commanded={commanded} canTrack={canTrack} sourceLabel={sourceLabel} short={compact} />
    if (compact) return <div className="flex flex-col gap-2"><div className="flex flex-wrap gap-2">{buttons}</div>{mode}</div>
    return (
        <div className="flex flex-col gap-2.5 rounded-2xl bg-ink-800 p-3">
            <div className="flex flex-wrap items-center gap-2">{buttons}</div>
            {mode}
        </div>
    )
}

// For members: who they follow and how close they are. The host and admins
// run the party; a member's player keeps up with the leader by itself, and
// "Resync" pulls it back right away (after pausing it yourself, for one).
export function FollowBar({ party, liveTime, autoFollows, onResync, compact = false }) {
    const { leader } = party
    const l = party.local.current
    const mine = { time: (liveTime || 0) + (Date.now() - l.advancedAt < 2500 ? 0.5 : 0), duration: l.duration, at: l.at }
    const state = leader && syncLabel(leader, mine, false)
    const status = leader
        ? <p className="flex-1 min-w-0 text-[14px] text-bone truncate">Following <span className="font-semibold">{leader.username}</span>{state && <span className={' text-[13px] ' + TONES[state.tone]}> · {state.text}</span>}</p>
        : <p className="flex-1 min-w-0 text-[14px] text-bone-muted">Waiting for the host or an admin to join</p>
    const note = autoFollows
        ? 'The host runs the party: your player follows them by itself.'
        : "The host runs the party. This server can't follow by itself: press play when they sync."
    const body = <>
        <div className="flex items-center gap-2 min-w-0">
            {status}
            <Button size="sm" icon={FiCrosshair} disabled={!leader} onClick={onResync}>Resync</Button>
        </div>
        <p className="text-[12px] text-bone-dim">{note}</p>
    </>
    if (compact) return <div className="flex flex-col gap-1.5">{body}</div>
    return <div className="flex flex-col gap-1.5 rounded-2xl bg-ink-800 p-3">{body}</div>
}

export default function PartyPanel({ party, onInvite }) {
    return (
        <div className="flex flex-col gap-3 h-full min-h-0 p-4">
            <People party={party} onInvite={onInvite} />
            <CallControls party={party} />
            <Chat party={party} />
        </div>
    )
}
