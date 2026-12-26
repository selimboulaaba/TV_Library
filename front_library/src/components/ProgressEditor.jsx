import { useEffect, useState } from 'react'
import { FiMinus, FiPlus, FiSkipForward } from 'react-icons/fi'
import { formatEpisode, parseEpisode } from '../lib/format'
import Button, { IconButton } from './ui/Button'

function Stepper({ label, value, min, max, onChange }) {
    return (
        <div role="group" aria-label={label} className="flex items-center gap-1 rounded-xl bg-ink-800 border border-ink-600 p-1">
            <IconButton icon={FiMinus} size="sm" className="!w-9 !h-9 !rounded-lg" onClick={() => onChange(value - 1)} disabled={value <= min} label={`Previous ${label.toLowerCase()}`} />
            <div className="w-16 text-center">
                <div className="text-[11px] text-bone-dim leading-none">{label}</div>
                <div className="tnum text-lg font-semibold text-bone leading-tight" aria-live="polite">{String(value).padStart(2, '0')}</div>
            </div>
            <IconButton icon={FiPlus} size="sm" className="!w-9 !h-9 !rounded-lg" onClick={() => onChange(value + 1)} disabled={max != null && value >= max} label={`Next ${label.toLowerCase()}`} />
        </div>
    )
}

// Season/episode steppers bounded by TMDB's episode counts. Changes save
// after a short pause so stepping through several episodes is one update.
export default function ProgressEditor({ pauseAt, seasons, onSave, onNext }) {
    const regular = (seasons || []).filter(s => s.season_number > 0)
    const initial = parseEpisode(pauseAt) || { season: regular[0]?.season_number || 1, episode: 0 }
    const [ep, setEp] = useState(initial)

    useEffect(() => { setEp(parseEpisode(pauseAt) || initial) }, [pauseAt]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        const value = formatEpisode(ep)
        if (ep.episode === 0 || value === formatEpisode(parseEpisode(pauseAt) || { season: -1, episode: -1 })) return
        const t = setTimeout(() => onSave(value), 700)
        return () => clearTimeout(t)
    }, [ep]) // eslint-disable-line react-hooks/exhaustive-deps

    const seasonInfo = regular.find(s => s.season_number === ep.season)
    const maxSeason = regular.length ? Math.max(...regular.map(s => s.season_number)) : null

    return (
        <div className="flex flex-wrap items-center gap-3">
            <Stepper label="Season" value={ep.season} min={1} max={maxSeason} onChange={(season) => setEp({ season, episode: 1 })} />
            <Stepper label="Episode" value={ep.episode} min={0} max={seasonInfo?.episode_count} onChange={(episode) => setEp(e => ({ ...e, episode }))} />
            <Button variant="primary" size="lg" icon={FiSkipForward} className="!h-[50px]" onClick={onNext}>Next episode</Button>
            {seasonInfo?.episode_count > 0 && (
                <p className="basis-full text-[13px] text-bone-dim tnum">
                    {ep.episode === 0 ? 'Not started' : `Episode ${ep.episode} of ${seasonInfo.episode_count}`} in season {ep.season}
                </p>
            )}
        </div>
    )
}
