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

export const longDate = (date) => {
    if (!date) return ''
    return new Date(date + 'T00:00:00').toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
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
