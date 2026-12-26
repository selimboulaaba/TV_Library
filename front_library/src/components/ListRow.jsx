import { Link } from 'react-router-dom'
import Artwork from './Artwork'
import QuickActions from './QuickActions'
import { Rating } from './Tile'
import { STATUSES, StatusMark, TYPE } from '../lib/status'
import Select from './ui/Select'
import { displayEpisode, relativeTime, touchedAt, year } from '../lib/format'
import { useLibrary } from '../lib/library'

// Dense row for the list view: everything about a title on one line,
// with its status editable in place.
export default function ListRow({ doc }) {
    const { setStatus } = useLibrary()
    const progress = doc.type === 'TV_SERIE' ? displayEpisode(doc.pauseAt) : doc.pauseAt

    return (
        <li className="group grid grid-cols-[48px_1fr_auto] sm:grid-cols-[48px_minmax(0,1fr)_110px_160px_auto] md:grid-cols-[48px_minmax(0,1fr)_110px_160px_120px_auto] items-center gap-x-4 py-3 border-b border-veil/[0.05] hover:bg-veil/[0.02] -mx-3 px-3 rounded-lg transition-colors">
            <Link to={`/${doc.type}/${doc.tmdbId}`} className="block rounded-md overflow-hidden" tabIndex={-1} aria-hidden="true">
                <Artwork path={doc.poster} title="" size="w92" />
            </Link>
            <div className="min-w-0">
                <Link to={`/${doc.type}/${doc.tmdbId}`} className="block text-[15px] font-medium text-bone truncate hover:underline">
                    {doc.title}
                </Link>
                <p className="mt-0.5 flex items-center gap-2 text-[13px] text-bone-dim truncate">
                    <span>{[year(doc.date), TYPE[doc.type]?.single].filter(Boolean).join(' · ')}</span>
                    {doc.rating > 0 && <Rating value={doc.rating} />}
                    <span className="hidden lg:inline truncate">{(doc.genre || []).slice(0, 3).join(', ')}</span>
                </p>
                {progress && <p className="sm:hidden mt-0.5 text-[13px] tnum text-bone-muted">{progress}</p>}
            </div>
            <span className="hidden sm:block text-sm tnum text-bone-muted truncate">{progress || <span className="text-bone-dim">–</span>}</span>
            <Select
                className="hidden sm:block"
                variant="quiet"
                size="sm"
                label={`Status of ${doc.title}`}
                value={doc.status}
                onChange={(status) => setStatus(doc, status)}
                options={STATUSES.map(s => ({ value: s.key, label: s.label, icon: <StatusMark status={s.key} size={15} /> }))}
            />
            <span className="hidden md:block text-[13px] text-bone-dim truncate" title={touchedAt(doc) ? new Date(touchedAt(doc)).toLocaleString() : ''}>
                {relativeTime(touchedAt(doc))}
            </span>
            <QuickActions doc={doc} variant="ghost" />
        </li>
    )
}
