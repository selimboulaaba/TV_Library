import { useEffect, useRef, useState } from 'react'
import { FiMicOff, FiLoader, FiAlertTriangle } from 'react-icons/fi'
import Avatar from '../ui/Avatar'

let audioContext = null

// True while the stream's microphone is picking up voice.
function useSpeaking(stream, enabled = true) {
    const [speaking, setSpeaking] = useState(false)
    const audioTracks = stream?.getAudioTracks().length || 0
    useEffect(() => {
        if (!enabled || !stream || !audioTracks) { setSpeaking(false); return }
        let source, analyser, timer
        try {
            audioContext ??= new (window.AudioContext || window.webkitAudioContext)()
            if (audioContext.state === 'suspended') audioContext.resume().catch(() => {})
            source = audioContext.createMediaStreamSource(stream)
            analyser = audioContext.createAnalyser()
            analyser.fftSize = 512
            source.connect(analyser)
            const data = new Uint8Array(analyser.fftSize)
            timer = setInterval(() => {
                analyser.getByteTimeDomainData(data)
                let sum = 0
                for (let i = 0; i < data.length; i++) { const v = (data[i] - 128) / 128; sum += v * v }
                setSpeaking(Math.sqrt(sum / data.length) > 0.04)
            }, 180)
        } catch { /* no Web Audio: no indicator */ }
        return () => { clearInterval(timer); try { source?.disconnect() } catch { /* already gone */ } }
    }, [stream, enabled, audioTracks])
    return speaking
}

// Always muted: sound plays through <CallAudio>, so voices aren't heard twice.
function Video({ stream, mirror }) {
    const ref = useRef(null)
    useEffect(() => { if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream }, [stream])
    return <video ref={ref} autoPlay playsInline muted className={'absolute inset-0 w-full h-full object-cover ' + (mirror ? '-scale-x-100' : '')} />
}

// Remote sound plays through its own element, whatever the tiles show.
function Sound({ stream }) {
    const ref = useRef(null)
    useEffect(() => { if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream }, [stream])
    return <audio ref={ref} autoPlay />
}

// Everyone's voice, once, wherever their tiles are shown (or not shown).
export function CallAudio({ party }) {
    const { call } = party
    if (!call.active) return null
    return call.remotes.map(r => <Sound key={r.userId} stream={r.stream} />)
}

function Tile({ member, stream, local, state, mic, cam, fill, big = false }) {
    const speaking = useSpeaking(stream, mic)
    const showVideo = cam && stream?.getVideoTracks().some(t => t.readyState === 'live')
    return (
        <li className={'relative aspect-video overflow-hidden bg-ink-700 ' + (big ? 'rounded-2xl ' : 'rounded-xl ') + (fill ? 'w-full' : 'shrink-0 w-40 sm:w-48')}>
            {showVideo
                ? <Video stream={stream} mirror={local} />
                : <span className="absolute inset-0 grid place-items-center"><Avatar seed={member.avatarSeed} size={big ? 'xl' : 'lg'} /></span>}
            <span className="absolute left-1.5 bottom-1.5 right-1.5 flex items-center gap-1.5 min-w-0">
                <span className="inline-flex items-center gap-1 max-w-full h-6 px-2 rounded-full bg-scrim/70 backdrop-blur text-[12px] font-medium text-on-scrim truncate">
                    {!mic && <FiMicOff className="w-3 h-3 shrink-0 text-danger" aria-label="muted" />}
                    <span className="truncate">{local ? 'You' : member.username}</span>
                </span>
            </span>
            {!local && state !== 'connected' && (
                <span className="absolute right-1.5 top-1.5 grid place-items-center w-6 h-6 rounded-full bg-scrim/70 text-on-scrim" title={state === 'failed' ? "Can't reach them directly; retrying" : 'Connecting'}>
                    {state === 'failed' ? <FiAlertTriangle className="w-3.5 h-3.5 text-accent" /> : <FiLoader className="w-3.5 h-3.5 animate-spin" />}
                </span>
            )}
            {/* The speaking ring sits inside the tile, over the video: an outer
                ring gets clipped by the scrolling row around the tiles. */}
            <span aria-hidden="true" className={'pointer-events-none absolute inset-0 ' + (big ? 'rounded-2xl' : 'rounded-xl') + ' ring-[3px] ring-inset transition-[box-shadow] duration-150 ' + (speaking ? 'ring-status-completed' : 'ring-transparent')} />
        </li>
    )
}

// Faces of everyone in the call, you last: a row under the player, a column
// (`stack`) beside the fullscreen chat, or big tiles filling the fullscreen
// Cameras view (`wall`). Their voices play through <CallAudio>.
export default function CallStrip({ party, stack = false, wall = false }) {
    const { call, members, myId } = party
    const inCall = members.filter(m => m.callId && String(m.userId) !== String(myId))
    if (!call.active && !inCall.length) return null
    const me = members.find(m => String(m.userId) === String(myId))
    const remotes = new Map(call.remotes.map(r => [String(r.userId), r]))
    const count = inCall.length + (call.active && me ? 1 : 0)
    const fill = stack || wall
    const layout = wall
        ? 'grid gap-2.5 content-center ' + (count > 4 ? 'grid-cols-2' : 'grid-cols-1')
        : stack ? 'flex flex-col gap-2' : 'flex gap-2.5 overflow-x-auto no-scrollbar pb-1'

    return (
        <ul className={layout} aria-label="Call">
            {inCall.map(m => {
                const r = call.active ? remotes.get(String(m.userId)) : null
                return <Tile key={m.userId} member={m} stream={r?.stream} state={call.active ? r?.state || 'connecting' : 'connected'} mic={m.mic} cam={m.cam && Boolean(r)} fill={fill} big={wall} />
            })}
            {call.active && me && <Tile member={me} stream={call.local} local state="connected" mic={call.mic} cam={call.cam} fill={fill} big={wall} />}
        </ul>
    )
}
