import { Link } from 'react-router-dom'
import { FiPlus, FiCheck, FiPlay, FiStar } from 'react-icons/fi'
import Artwork from './Artwork'
import QuickActions from './QuickActions'
import Menu, { MenuItem, MenuLabel } from './Menu'
import { IconButton } from './ui/Button'
import { STATUS, STATUSES, StatusMark, TYPE } from '../lib/status'
import { clock, displayEpisode, playLabel, playbackInfo, timeLeft, upNextLine, waitingLine, year } from '../lib/format'

const frame =
    'tile-frame relative block rounded-xl overflow-hidden bg-ink-700 shadow-[0_8px_24px_-12px_rgb(0_0_0/calc(0.8*var(--sh)))] ' +
    'transition-transform duration-200 ease-out'

const caption = (doc) => {
    if (doc.status === 'WAITING') {
        const line = waitingLine(doc)
        if (line) return <span className="tnum text-bone">{line}</span>
    }
    if (doc.type === 'TV_SERIE' && doc.pauseAt && (doc.status === 'WATCHING' || doc.status === 'WAITING')) {
        return <span className="tnum text-bone">{displayEpisode(doc.pauseAt)}</span>
    }
    return [year(doc.date), TYPE[doc.type]?.single].filter(Boolean).join(' · ')
}

// Marquee pill for a show that just got new episodes (moved from Waiting to Up next).
function NewBadge() {
    return (
        <span className="absolute left-2 bottom-2 inline-flex items-center h-6 px-2 rounded-full bg-marquee text-marquee-ink text-[11px] font-semibold shadow-[0_4px_12px_-4px_rgb(0_0_0/calc(0.6*var(--sh)))]">
            New episodes
        </span>
    )
}

export function Rating({ value, className = '' }) {
    return (
        <span className={'inline-flex items-center gap-1 tnum ' + className} aria-label={`TMDB rating ${value.toFixed(1)} out of 10`}>
            <FiStar className="w-3 h-3 text-accent fill-current" aria-hidden="true" />
            {value.toFixed(1)}
        </span>
    )
}

// Title and meta under every poster. Titles get two lines before they clamp,
// and the full title is always available on hover.
function Caption({ title, children }) {
    return (
        <div className="pt-2.5 pr-1">
            <h3 className="text-[15px] font-medium leading-snug text-bone line-clamp-2 break-words" title={title}>{title}</h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-bone-dim min-w-0">{children}</p>
        </div>
    )
}

// Revealed inside the focused poster. The panel never grows past the frame:
// genres take one line, the detail at most three, and everything clamps.
// (No `block` next to `line-clamp`: Tailwind would let it override the clamp.)
function TileInfo({ rating, genres, detail }) {
    if (!(rating > 0) && !genres?.length && !detail) return null
    return (
        <span className="tile-info absolute inset-x-0 bottom-0 flex flex-col gap-1 max-h-[70%] overflow-hidden px-3 pb-3 pt-12 bg-gradient-to-t from-scrim via-scrim/90 to-transparent text-left pointer-events-none">
            {(rating > 0 || genres?.length > 0) && (
                <span className="flex items-center gap-2 min-w-0 text-[12px] text-on-scrim/80">
                    {rating > 0 && <Rating value={rating} className="font-semibold text-on-scrim shrink-0" />}
                    {genres?.length > 0 && <span className="truncate">{genres.slice(0, 2).join(', ')}</span>}
                </span>
            )}
            {detail && <span className="text-[12px] leading-snug text-on-scrim/90 line-clamp-3 break-words">{detail}</span>}
        </span>
    )
}

// A saved title: poster, status, where you paused, and its actions in reach.
export function LibraryTile({ doc, className = '', eager }) {
    return (
        <div className={'tile group relative min-w-0 ' + className}>
            <Link to={`/${doc.type}/${doc.tmdbId}`} className={frame} aria-label={`${doc.title}, ${STATUS[doc.status]?.label}${doc.newEpisodes ? ', new episodes' : ''}`}>
                <Artwork path={doc.poster} title={doc.title} eager={eager} />
                <span className="absolute left-2 top-2 grid place-items-center w-7 h-7 rounded-full bg-scrim/70 backdrop-blur text-on-scrim" title={STATUS[doc.status]?.label}>
                    <StatusMark status={doc.status} size={15} />
                </span>
                {doc.newEpisodes && <NewBadge />}
                <TileInfo
                    rating={doc.rating}
                    genres={doc.genre}
                    detail={(doc.status === 'WAITING' && waitingLine(doc)) || (doc.type === 'TV_SERIE' && doc.pauseAt ? `At ${displayEpisode(doc.pauseAt)} · ${STATUS[doc.status]?.label}` : STATUS[doc.status]?.label)}
                />
            </Link>
            <QuickActions doc={doc} className="tile-action absolute right-2 top-2" />
            <Caption title={doc.title}><span className="truncate">{caption(doc)}</span></Caption>
        </div>
    )
}

// Thin marquee bar for how far into a movie or episode you are.
export function WatchProgress({ value, className = '' }) {
    return (
        <span className={'block h-1 rounded-full bg-on-scrim/25 overflow-hidden ' + className} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-label="Watched">
            <span className="block h-full rounded-full bg-marquee" style={{ width: `${Math.min(100, Math.max(2, value * 100))}%` }} />
        </span>
    )
}

// Landscape card for what's in progress: where you stopped, how far in, and Play.
export function ContinueTile({ doc, className = '' }) {
    const isSeries = doc.type === 'TV_SERIE'
    const p = playbackInfo(doc)
    const line = p
        ? (isSeries ? `${p.at.replace('E', ' · E')} · ${timeLeft(p.position, p.duration)}` : `Stopped at ${clock(p.position)} · ${timeLeft(p.position, p.duration)}`)
        : isSeries ? (doc.pauseAt ? `Watched up to ${displayEpisode(doc.pauseAt)}` : 'Not started') : (doc.pauseAt ? `Stopped at ${doc.pauseAt}` : 'Not started')
    return (
        <div className={'tile group relative min-w-0 ' + className}>
            <Link to={`/${doc.type}/${doc.tmdbId}`} className={frame} aria-label={doc.title}>
                <Artwork path={doc.backdrop || doc.poster} kind="backdrop" size="w780" title={doc.title} />
                <span className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-scrim/95 via-scrim/50 to-transparent" />
                <span className="absolute left-3 right-16 bottom-3 min-w-0">
                    <span className="display block text-[26px] text-on-scrim truncate" title={doc.title}>{doc.title}</span>
                    <span className="block text-sm text-on-scrim/75 tnum truncate">{line}</span>
                    {!p && isSeries && upNextLine(doc) && (
                        <span className="block text-[13px] text-on-scrim tnum truncate" title={upNextLine(doc)}>{upNextLine(doc)}</span>
                    )}
                    {p && <WatchProgress value={p.position / p.duration} className="mt-2" />}
                </span>
            </Link>
            <QuickActions doc={doc} className="tile-action absolute right-2 top-2" />
            <IconButton
                to={`/${doc.type}/${doc.tmdbId}/watch`}
                icon={FiPlay}
                variant="primary"
                label={`${playLabel(doc)}: ${doc.title}`}
                className="absolute right-3 bottom-3"
            />
        </div>
    )
}

// A TMDB result: shows whether it's already saved, and saves in one tap.
export function DiscoverTile({ item, type, owned, onAdd, className = '' }) {
    const title = item.title || item.name
    const date = item.release_date || item.first_air_date
    return (
        <div className={'tile group relative min-w-0 ' + className}>
            <Link to={`/${type}/${item.id}`} className={frame} aria-label={title}>
                <Artwork path={item.poster_path} title={title} />
                <TileInfo rating={item.vote_average} detail={item.overview} />
                {owned && (
                    <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-full bg-scrim/75 backdrop-blur px-2 h-7 text-xs font-medium text-on-scrim">
                        <StatusMark status={owned.status} size={13} />
                        {STATUS[owned.status]?.label}
                    </span>
                )}
            </Link>
            {owned ? (
                <span className="tile-action absolute right-2 top-2 grid place-items-center w-9 h-9 rounded-full bg-scrim/70 text-status-completed" title="In your library">
                    <FiCheck className="w-[18px] h-[18px]" aria-label="In your library" />
                </span>
            ) : (
                <Menu
                    label={`Add ${title} to your library`}
                    trigger={(props) => <IconButton {...props} icon={FiPlus} variant="primary" className="tile-action absolute right-2 top-2 !w-9 !h-9" />}
                >
                    {({ close }) => (
                        <>
                            <MenuLabel>Add to…</MenuLabel>
                            {STATUSES.slice(0, 4).map(s => (
                                <MenuItem key={s.key} icon={<StatusMark status={s.key} size={16} />} close={close} onSelect={() => onAdd(item, type, s.key)}>
                                    {s.label}
                                </MenuItem>
                            ))}
                        </>
                    )}
                </Menu>
            )}
            <Caption title={title}>
                <span className="truncate">{[year(date), TYPE[type]?.single].filter(Boolean).join(' · ')}</span>
                {item.vote_average > 0 && <Rating value={item.vote_average} className="shrink-0" />}
            </Caption>
        </div>
    )
}

// A title in a friend's library: their status and where they are, no actions.
// `mine` is your own status for the same title, when you have it too.
export function FriendTile({ doc, mine, className = '', eager }) {
    return (
        <div className={'tile group relative min-w-0 ' + className}>
            <Link to={`/${doc.type}/${doc.tmdbId}`} className={frame} aria-label={`${doc.title}, ${STATUS[doc.status]?.label}`}>
                <Artwork path={doc.poster} title={doc.title} eager={eager} />
                <span className="absolute left-2 top-2 grid place-items-center w-7 h-7 rounded-full bg-scrim/70 backdrop-blur text-on-scrim" title={STATUS[doc.status]?.label}>
                    <StatusMark status={doc.status} size={15} />
                </span>
                {mine && (
                    <span className="absolute right-2 top-2 inline-flex items-center gap-1 h-6 px-2 rounded-full bg-scrim/75 backdrop-blur text-[11px] font-medium text-on-scrim" title={`In your library: ${STATUS[mine.status]?.label}`}>
                        <FiCheck className="w-3 h-3" aria-hidden="true" />You too
                    </span>
                )}
                <TileInfo rating={doc.rating} genres={doc.genre} detail={doc.type === 'TV_SERIE' && doc.pauseAt ? `At ${displayEpisode(doc.pauseAt)} · ${STATUS[doc.status]?.label}` : STATUS[doc.status]?.label} />
            </Link>
            <Caption title={doc.title}><span className="truncate">{caption(doc)}</span></Caption>
        </div>
    )
}
