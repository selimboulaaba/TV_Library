import { useEffect, useState } from 'react'
import { clock } from '../../lib/format'

// Big notice over the player when someone syncs, pauses or resumes the party.
// Syncs and resumes count down: players with an autoplay parameter start by
// themselves at zero (see Watch); with the others, everyone presses play
// together. A pause shows who paused. Clicks pass through to the player.
export default function Countdown({ cue, resumes, autoStarts }) {
    const [left, setLeft] = useState(() => (cue ? cue.deadline - Date.now() : 0))
    const kind = cue?.kind || 'sync'

    useEffect(() => {
        if (!cue) return
        const tick = () => setLeft(cue.deadline - Date.now())
        tick()
        const t = setInterval(tick, 100)
        return () => clearInterval(t)
    }, [cue])

    // A pause on a server that can't jump stays up longer: everyone has to pause by hand.
    const shownFor = kind === 'pause' ? (resumes ? 3500 : 8000) : 2500
    if (!cue || left < -shownFor) return null
    const seconds = Math.ceil(left / 1000)
    const go = left <= 0
    const spot = clock(cue.position)

    let big, line, by
    if (kind === 'pause') {
        big = 'Paused'
        line = resumes ? 'Everyone stopped at the same spot' : 'Pause your player too'
        by = `${cue.by} paused at ${spot}`
    } else if (kind === 'resume') {
        big = go ? (autoStarts ? 'Go' : 'Play') : seconds
        line = autoStarts
            ? (go ? 'Resuming everyone together' : 'Everyone resumes at zero')
            : go ? 'Press play now' : 'Get ready to press play at zero'
        by = `${cue.by} resumed at ${spot}`
    } else {
        big = go ? (autoStarts ? 'Go' : 'Play') : seconds
        line = autoStarts
            ? (go ? 'Starting everyone together' : 'Everyone starts playing at zero')
            : go
                ? 'Press play now'
                : !resumes && cue.position > 5
                    ? <>Skip to <span className="tnum font-semibold">{spot}</span> and press play at zero</>
                    : 'Get ready to press play at zero'
        by = `${cue.by} synced everyone${cue.position > 5 ? ` to ${spot}` : ' to the start'}`
    }

    return (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center p-4 z-10" role="status" aria-live="assertive">
            <div className="flex items-center gap-4 rounded-2xl bg-scrim/85 backdrop-blur px-5 py-3 text-on-scrim shadow-2xl">
                <span className={'display tnum leading-none ' + (kind === 'pause' ? 'text-[40px]' : 'text-[56px]') + (go && kind !== 'pause' ? ' text-marquee' : '')}>{big}</span>
                <span className="text-[14px] leading-snug max-w-[240px]">
                    {line}
                    <span className="block text-[12px] text-on-scrim/70">{by}</span>
                </span>
            </div>
        </div>
    )
}
