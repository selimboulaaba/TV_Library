import { FiPlayCircle, FiBookmark, FiClock, FiCheckCircle, FiXCircle } from 'react-icons/fi'

// Ordered the way the library reads: in progress first, finished and abandoned last.
export const STATUSES = [
    { key: 'WATCHING', label: 'Watching', row: 'Continue watching', color: 'rgb(var(--st-watching))', Icon: FiPlayCircle },
    { key: 'TO_WATCH', label: 'To watch', row: 'Up next', color: 'rgb(var(--st-towatch))', Icon: FiBookmark },
    { key: 'WAITING', label: 'Waiting', row: 'Waiting for new releases', color: 'rgb(var(--st-waiting))', Icon: FiClock },
    { key: 'COMPLETED', label: 'Completed', row: 'Recently finished', color: 'rgb(var(--st-completed))', Icon: FiCheckCircle },
    { key: 'DROPPED', label: 'Dropped', row: 'Dropped', color: 'rgb(var(--st-dropped))', Icon: FiXCircle },
]

export const STATUS = Object.fromEntries(STATUSES.map(s => [s.key, s]))

export const TYPES = [
    { key: 'MOVIE', label: 'Movies', single: 'Movie' },
    { key: 'TV_SERIE', label: 'Series', single: 'Series' },
]

export const TYPE = Object.fromEntries(TYPES.map(t => [t.key, t]))

export const SORTS = [
    { key: 'smart', label: 'By status, then recent' },
    { key: 'updated', label: 'Recently updated' },
    { key: 'added', label: 'Recently added' },
    { key: 'title', label: 'Title A–Z' },
    { key: 'year', label: 'Release date' },
    { key: 'rating', label: 'TMDB rating' },
]

export function StatusMark({ status, className = '', size = 14 }) {
    const s = STATUS[status]
    if (!s) return null
    const { Icon } = s
    return <Icon aria-hidden="true" style={{ color: s.color, width: size, height: size }} className={'shrink-0 ' + className} />
}

export function StatusPill({ status, className = '' }) {
    const s = STATUS[status]
    if (!s) return null
    return (
        <span className={'inline-flex items-center gap-1.5 rounded-full bg-ink-900/80 backdrop-blur px-2 py-1 text-xs font-medium text-bone ' + className}>
            <StatusMark status={status} size={13} />
            {s.label}
        </span>
    )
}
