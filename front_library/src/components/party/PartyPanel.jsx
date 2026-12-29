import { useEffect, useRef, useState } from 'react'
import { FiMic, FiMicOff, FiVideo, FiVideoOff, FiPhoneOff, FiSend, FiUserPlus, FiRefreshCw } from 'react-icons/fi'
import Avatar from '../ui/Avatar'
import Button, { IconButton } from '../ui/Button'
import { clock, displayEpisode } from '../../lib/format'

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

const TONES = { ok: 'text-status-completed', warn: 'text-accent', dim: 'text-bone-dim' }

function People({ party, onInvite }) {
    const { members, myId, local } = party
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
                    const isMe = String(m.userId) === String(myId)
                    const s = syncLabel(m, mine, isMe)
                    return (
                        <li key={m.userId} className="flex items-center gap-3 py-2">
                            <Avatar seed={m.avatarSeed} size="sm" />
                            <div className="flex-1 min-w-0">
                                <p className="text-[14px] font-medium text-bone truncate">{m.username}{isMe && <span className="text-bone-dim font-normal"> (you)</span>}</p>
                                <p className={'text-[12px] tnum truncate ' + TONES[s.tone]}>{s.text}</p>
                            </div>
                            {m.callId && (
                                <span className="flex items-center gap-1 text-bone-dim" aria-label={`In the call${m.mic ? '' : ', muted'}${m.cam ? ', camera on' : ''}`}>
                                    {m.mic ? <FiMic className="w-3.5 h-3.5" /> : <FiMicOff className="w-3.5 h-3.5 text-danger" />}
                                    {m.cam && <FiVideo className="w-3.5 h-3.5" />}
                                </span>
                            )}
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}

function CallControls({ party }) {
    const { call } = party
    const [busy, setBusy] = useState(false)
    const join = async (video) => { setBusy(true); await party.joinCall(video); setBusy(false) }

    return (
        <section aria-label="Call" className="py-3 border-y border-veil/[0.06]">
            {!call.active ? (
                <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="primary" icon={FiMic} loading={busy} onClick={() => join(false)}>Join voice</Button>
                    <Button size="sm" icon={FiVideo} disabled={busy} onClick={() => join(true)}>With camera</Button>
                </div>
            ) : (
                <div className="flex items-center gap-2">
                    <IconButton variant={call.mic ? 'soft' : 'ghost'} icon={call.mic ? FiMic : FiMicOff} label={call.mic ? 'Mute' : 'Unmute'} onClick={() => party.setMic(!call.mic)} className={call.mic ? '' : '!text-danger'} />
                    <IconButton variant={call.cam ? 'soft' : 'ghost'} icon={call.cam ? FiVideo : FiVideoOff} label={call.cam ? 'Turn camera off' : 'Turn camera on'} onClick={() => party.setCam(!call.cam)} />
                    <span className="flex-1 text-[13px] text-bone-muted">In the call</span>
                    <Button size="sm" variant="danger" icon={FiPhoneOff} onClick={party.leaveCall}>Leave call</Button>
                </div>
            )}
            {call.error && <p className="mt-2 text-[13px] text-accent">{call.error}</p>}
        </section>
    )
}

function Chat({ party }) {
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
                <label htmlFor="party-chat" className="sr-only">Message</label>
                <input
                    id="party-chat"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    maxLength={500}
                    autoComplete="off"
                    placeholder="Message"
                    className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-ink-700 border border-ink-600 hover:border-ink-500 focus:border-ring outline-none text-sm text-bone placeholder:text-bone-dim"
                />
                <IconButton type="submit" icon={FiSend} label="Send" variant="primary" disabled={!text.trim() || sending} />
            </form>
        </section>
    )
}

// Sync controls under the player: send everyone to your spot.
export function SyncBar({ party, liveTime, canTrack }) {
    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-ink-800 p-3">
            <Button size="sm" variant="primary" icon={FiRefreshCw} disabled={!(liveTime > 0)} onClick={() => party.syncTo(liveTime)}>
                Sync everyone to me{liveTime > 0 ? ` · ${clock(liveTime)}` : ''}
            </Button>
            <Button size="sm" onClick={() => party.syncTo(0)}>Start together from 0:00</Button>
            <p className="flex-1 min-w-[220px] text-[12px] text-bone-dim">
                {canTrack
                    ? "Everyone's player jumps to the same spot, then a countdown says when to press play."
                    : "This server doesn't report its position, so syncing can only restart everyone together. Pick a server marked with a pulse to sync mid-way."}
            </p>
        </div>
    )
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
