import { useEffect, useState } from 'react'
import { clock } from '../../lib/format'

// Big countdown over the player after someone syncs the party. Players with
// an autoplay parameter start by themselves at zero (see Watch); with the
// others, everyone presses play together. Clicks pass through to the player.
export default function Countdown({ cue, resumes, autoStarts }) {
    const [left, setLeft] = useState(() => (cue ? cue.deadline - Date.now() : 0))

    useEffect(() => {
        if (!cue) return
        const tick = () => setLeft(cue.deadline - Date.now())
        tick()
        const t = setInterval(tick, 100)
        return () => clearInterval(t)
    }, [cue])

    if (!cue || left < -2500) return null
    const seconds = Math.ceil(left / 1000)
    const go = left <= 0

    return (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center p-4 z-10" role="status" aria-live="assertive">
            <div className="flex items-center gap-4 rounded-2xl bg-scrim/85 backdrop-blur px-5 py-3 text-on-scrim shadow-2xl">
                <span className={'display tnum text-[56px] leading-none ' + (go ? 'text-marquee' : '')}>{go ? (autoStarts ? 'Go' : 'Play') : seconds}</span>
                <span className="text-[14px] leading-snug max-w-[240px]">
                    {autoStarts
                        ? (go ? 'Starting everyone together' : 'Everyone starts playing at zero')
                        : go
                        ? 'Press play now'
                        : !resumes && cue.position > 5
                            ? <>Skip to <span className="tnum font-semibold">{clock(cue.position)}</span> and press play at zero</>
                            : 'Get ready to press play at zero'}
                    <span className="block text-[12px] text-on-scrim/70">{cue.by} synced everyone{cue.position > 5 ? ` to ${clock(cue.position)}` : ' to the start'}</span>
                </span>
            </div>
        </div>
    )
}
