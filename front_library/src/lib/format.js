// "S02E05", "s2 e5", "2x05" → { season: 2, episode: 5 }
export const parseEpisode = (value) => {
    const match = String(value || '').match(/s?\s*(\d{1,3})\s*[ex×]\s*(\d{1,4})/i)
    return match ? { season: Number(match[1]), episode: Number(match[2]) } : null
}

const pad = (n) => String(n).padStart(2, '0')

export const formatEpisode = ({ season, episode }) => `S${pad(season)}E${pad(episode)}`

export const displayEpisode = (value) => {
    const ep = parseEpisode(value)
    return ep ? `S${pad(ep.season)} · E${pad(ep.episode)}` : value || ''
}

// Next episode, rolling into the next season when the episode counts are known.
// Returns null when the series is finished.
export const nextEpisode = (value, seasons) => {
    const current = parseEpisode(value) || { season: 1, episode: 0 }
    const regular = (seasons || []).filter(s => s.season_number > 0)
    const thisSeason = regular.find(s => s.season_number === current.season)
    if (thisSeason && current.episode >= thisSeason.episode_count) {
        const following = regular.find(s => s.season_number === current.season + 1 && s.episode_count > 0)
        return following ? { season: following.season_number, episode: 1 } : null
    }
    return { season: current.season, episode: current.episode + 1 }
}

// 4325 → "1:12:05", 610 → "10:10"
export const clock = (seconds) => {
    const s = Math.max(0, Math.floor(seconds || 0))
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
    return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

// Typed movie notes back to seconds: "1h12", "1h 12m", "72m", "1:12:05", "45:10".
export const parseClock = (value) => {
    const text = String(value || '').trim().toLowerCase()
    const hm = text.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*m?(?:in)?)?\s*(?:(\d+)\s*s)?$/)
    if (hm && (hm[1] || hm[2] || hm[3]) && /[hms]/.test(text)) return (Number(hm[1] || 0) * 3600) + (Number(hm[2] || 0) * 60) + Number(hm[3] || 0)
    const parts = text.split(':').map(Number)
    if (parts.length >= 2 && parts.length <= 3 && parts.every(Number.isFinite)) return parts.reduce((total, n) => total * 60 + n, 0)
    return null
}

// "23 min left", "1h 05m left"
export const timeLeft = (position, duration) => {
    const minutes = Math.max(1, Math.round((duration - position) / 60))
    return `${runtime(minutes)} left`
}

// The saved player position for this movie or episode, while it's still worth resuming.
export const resumePoint = (doc, at = '') => {
    const p = doc?.playback
    if (!p || p.at !== at || !(p.duration > 0)) return null
    if (p.position < 30 || p.position / p.duration > 0.95) return null
    return p
}

// Any unfinished player position on a title, for progress bars and Resume buttons.
export const playbackInfo = (doc) => {
    const p = doc?.playback
    return p ? resumePoint(doc, p.at) : null
}

// What the Play button says: "Resume 1:12:05", "Resume S02E06", "Play S02E07", "Play".
export const playLabel = (doc) => {
    const p = playbackInfo(doc)
    if (p) return doc.type === 'TV_SERIE' ? `Resume ${p.at}` : `Resume ${clock(p.position)}`
    if (doc.type === 'TV_SERIE' && doc.pauseAt && doc.upNext && !(doc.upNext.airDate > new Date().toISOString().slice(0, 10))) return `Play ${code(doc.upNext)}`
    if (doc.type === 'TV_SERIE' && !doc.pauseAt) return 'Play S01E01'
    return 'Play'
}

export const year = (date) => (date ? String(date).slice(0, 4) : '')

const today = () => new Date().toISOString().slice(0, 10)
const isFuture = (date) => Boolean(date && date > today())

// "Mar 14", or "Mar 14, 2027" when it's not this year.
export const shortDate = (date) => {
    if (!date) return ''
    const d = new Date(date + 'T00:00:00')
    const sameYear = d.getFullYear() === new Date().getFullYear()
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
}

const code = (e) => `S${pad(e.season)}E${pad(e.episode)}`

// What a Waiting title is waiting for, in one short line.
//   series: "S03 returns Mar 14" · "S02E06 airs Mar 14" · "Returning, date TBA" · "Series ended"
//   movies: "Out Jun 5" (future release), otherwise nothing
export const waitingLine = (doc) => {
    if (doc.type === 'MOVIE') return isFuture(doc.date) ? `Out ${shortDate(doc.date)}` : ''
    const next = doc.nextAiring
    if (next?.airDate) return next.episode === 1 ? `S${pad(next.season)} returns ${shortDate(next.airDate)}` : `${code(next)} airs ${shortDate(next.airDate)}`
    if (next) return `${code(next)} date TBA`
    if (doc.tmdbStatus === 'Returning Series') return 'Returning, date TBA'
    if (doc.tmdbStatus === 'Ended' || doc.tmdbStatus === 'Canceled') return doc.tmdbStatus === 'Ended' ? 'Series ended' : 'Series canceled'
    return ''
}

// The episode after where you paused: "Next: S02E06 · The Grim Barbarity" or "S03E01 airs Mar 14".
export const upNextLine = (doc) => {
    const e = doc.upNext
    if (!e) return ''
    if (isFuture(e.airDate)) return `${code(e)} airs ${shortDate(e.airDate)}`
    return `Next: ${code(e)}${e.name && !/^Episode \d+$/.test(e.name) ? ` · ${e.name}` : ''}`
}

export const runtime = (minutes) => {
    if (!minutes) return ''
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return h ? `${h}h ${m ? pad(m) + 'm' : ''}`.trim() : `${m}m`
}

// "Apr 17, 2011". TMDB sometimes only knows the year or month; show what exists.
export const longDate = (date) => {
    if (!/^\d{4}/.test(date || '')) return ''
    const [y, m, d] = String(date).split('-').map(Number)
    if (!m) return String(y || '')
    const value = new Date(y, m - 1, d || 1)
    if (Number.isNaN(value.getTime())) return String(date)
    return value.toLocaleDateString(undefined, d ? { year: 'numeric', month: 'short', day: 'numeric' } : { year: 'numeric', month: 'short' })
}

// Release line for detail views: "Apr 17, 2011", or "Out Mar 14, 2027" when it's still to come.
export const releaseDate = (date) => {
    const text = longDate(date)
    return text && isFuture(date) ? `Out ${text}` : text
}

const rtf = typeof Intl !== 'undefined' && Intl.RelativeTimeFormat ? new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' }) : null

export const relativeTime = (iso) => {
    if (!iso || !rtf) return ''
    const diff = (new Date(iso).getTime() - Date.now()) / 1000
    const steps = [[60, 'second'], [3600, 'minute'], [86400, 'hour'], [604800, 'day'], [2629800, 'week'], [31557600, 'month'], [Infinity, 'year']]
    const divisors = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 }
    for (const [limit, unit] of steps) {
        if (Math.abs(diff) < limit) return rtf.format(Math.round(diff / divisors[unit]), unit)
    }
    return ''
}

// Mongo ObjectIds start with a creation timestamp; older docs have no updatedAt.
export const touchedAt = (doc) => doc.updatedAt || (doc._id ? new Date(parseInt(doc._id.slice(0, 8), 16) * 1000).toISOString() : null)
