import { useEffect, useState } from 'react'
import { FiSkipForward, FiCheck, FiInfo, FiPlay, FiPlus, FiSearch } from 'react-icons/fi'
import { getOwnedMap, getShows, refreshTitleMeta } from '../lib/api'
import { getDetails, getTrending, img, libraryType, toLibraryPayload, getGenreMap } from '../lib/tmdb'
import { STATUS, StatusMark, TYPE } from '../lib/status'
import { clock, displayEpisode, playLabel, playbackInfo, releaseDate, runtime, timeLeft } from '../lib/format'
import { useLibrary } from '../lib/library'
import Row, { rowItem } from '../components/Row'
import { ContinueTile, DiscoverTile, LibraryTile, Rating, WatchProgress } from '../components/Tile'
import QuickActions from '../components/QuickActions'
import Button from '../components/ui/Button'
import Heading from '../components/ui/Heading'
import { RowSkeleton } from '../components/Skeletons'

const ROWS = [
    { status: 'WATCHING', limit: 20 },
    { status: 'TO_WATCH', limit: 24 },
    { status: 'WAITING', limit: 24 },
    { status: 'COMPLETED', limit: 24 },
]

// Waits between retries of a failed library load: about 30 s in all.
const RETRY_DELAYS = [1000, 2000, 3000, 4000, 5000, 7000, 8000]

function Hero({ doc, details, onUpdated }) {
    const { bumpEpisode, setStatus, add } = useLibrary()
    const [loaded, setLoaded] = useState(false)
    const isSeries = doc.type === 'TV_SERIE'
    const owned = Boolean(doc._id)
    const backdrop = details?.backdrop_path || doc.backdrop
    const genres = details?.genres?.map(g => g.name) || doc.genre || []
    const p = owned ? playbackInfo(doc) : null

    useEffect(() => { setLoaded(false) }, [backdrop])

    return (
        <section className="relative isolate overflow-hidden min-h-[430px] h-[min(58svh,540px)] flex items-end">
            {backdrop && (
                <img
                    src={img(backdrop, 'original')}
                    alt=""
                    data-loaded={loaded}
                    onLoad={() => setLoaded(true)}
                    className="img-fade absolute inset-0 -z-10 w-full h-full object-cover object-[center_20%]"
                />
            )}
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/55 to-ink/10" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink/90 via-ink/40 to-transparent" />

            <div className="w-full px-4 sm:px-8 lg:px-12 pb-6 sm:pb-10 enter">
                <div className="max-w-2xl">
                    <Heading as="h1" size="hero" clamp={2}>{doc.title}</Heading>
                    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-bone-muted">
                        {owned
                            ? <span className="inline-flex items-center gap-1.5 font-semibold text-bone"><StatusMark status={doc.status} size={15} />{p
                                ? <span className="tnum">{isSeries ? `${p.at.replace('E', ' · E')}, ` : ''}stopped at {clock(p.position)}</span>
                                : isSeries && doc.pauseAt ? <span className="tnum">Watched up to {displayEpisode(doc.pauseAt)}</span>
                                : !isSeries && doc.pauseAt ? <span className="tnum">Stopped at {doc.pauseAt}</span>
                                : STATUS[doc.status].label}</span>
                            : <span className="font-semibold text-bone">Trending this week</span>}
                        {doc.date && <span className="tnum">{releaseDate(doc.date)}</span>}
                        <span>{TYPE[doc.type]?.single}</span>
                        {!isSeries && details?.runtime > 0 && <span className="tnum">{runtime(details.runtime)}</span>}
                        {isSeries && details?.number_of_seasons > 0 && <span className="tnum">{details.number_of_seasons} season{details.number_of_seasons > 1 ? 's' : ''}</span>}
                        {(details?.vote_average || doc.rating) > 0 && <Rating value={details?.vote_average || doc.rating} />}
                        {genres.length > 0 && <span className="hidden sm:inline">{genres.slice(0, 3).join(', ')}</span>}
                    </div>
                    {p && (
                        <div className="mt-4 flex items-center gap-3 max-w-md">
                            <WatchProgress value={p.position / p.duration} className="flex-1 !bg-veil/20" />
                            <span className="text-[13px] text-bone-muted tnum shrink-0">{timeLeft(p.position, p.duration)}</span>
                        </div>
                    )}
                    {(details?.overview || doc.description) && (
                        <p className="mt-4 max-w-xl text-[15px] sm:text-base leading-relaxed text-bone/85 line-clamp-2 sm:line-clamp-3">{details?.overview || doc.description}</p>
                    )}
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                        <Button variant="primary" size="lg" icon={FiPlay} to={`/${doc.type}/${doc.tmdbId}/watch`}>{owned ? playLabel(doc) : 'Watch now'}</Button>
                        {owned && isSeries && (
                            <Button size="lg" icon={FiSkipForward} onClick={async () => onUpdated(await bumpEpisode(doc, details?.seasons))}>Mark next watched</Button>
                        )}
                        {owned && !isSeries && doc.status !== 'COMPLETED' && (
                            <Button size="lg" icon={FiCheck} onClick={async () => onUpdated(await setStatus(doc, 'COMPLETED'))}>Mark as watched</Button>
                        )}
                        {!owned && (
                            <Button size="lg" icon={FiPlus} onClick={async () => onUpdated(await add(doc.payload))}>Add to library</Button>
                        )}
                        <Button to={`/${doc.type}/${doc.tmdbId}`} size="lg" icon={FiInfo}>Details</Button>
                        {owned && <QuickActions doc={doc} onChange={onUpdated} variant="soft" size="lg" />}
                    </div>
                </div>
            </div>
        </section>
    )
}

export default function Home() {
    const { version, add } = useLibrary()
    const [rows, setRows] = useState(null)
    const [trending, setTrending] = useState(null)
    const [owned, setOwned] = useState({})
    const [heroDetails, setHeroDetails] = useState(null)
    const [error, setError] = useState(false)

    useEffect(() => { document.title = 'Home · TV Library' }, [])

    // Library rows, refreshed after every change anywhere in the app. A failed
    // load retries quietly for about half a minute (the API can still be
    // starting, or waking up on the server) before the error shows; the
    // skeletons stay up meanwhile, and the error clears if a later try works.
    useEffect(() => {
        let alive = true
        let timer
        const load = (attempt) => {
            Promise.all(ROWS.map(r => getShows({ status: r.status, sort: 'updated', limit: r.limit })))
                .then(results => {
                    if (!alive) return
                    setRows(Object.fromEntries(ROWS.map((r, i) => [r.status, results[i]])))
                    setError(false)
                })
                .catch(() => {
                    if (!alive) return
                    if (attempt >= RETRY_DELAYS.length) { setError(true); return }
                    timer = setTimeout(() => load(attempt + 1), RETRY_DELAYS[attempt])
                })
        }
        load(0)
        return () => { alive = false; clearTimeout(timer) }
    }, [version])

    useEffect(() => {
        getTrending('all', 'week').then(d => setTrending(d.results.filter(r => r.media_type !== 'person' && r.poster_path))).catch(() => setTrending([]))
    }, [])

    useEffect(() => {
        if (!trending?.length) return
        getOwnedMap(trending.map(t => ({ tmdbId: t.id, type: libraryType(t.media_type) }))).then(setOwned).catch(() => {})
    }, [trending, version])

    const watching = rows?.WATCHING?.shows || []
    const heroDoc = (() => {
        if (!rows) return null
        const first = watching[0] || rows.TO_WATCH?.shows?.[0]
        if (first) return first
        const t = trending?.[0]
        if (!t) return null
        const type = libraryType(t.media_type)
        return { title: t.title || t.name, type, tmdbId: t.id, date: t.release_date || t.first_air_date, backdrop: t.backdrop_path, description: t.overview, rating: t.vote_average, payload: toLibraryPayload(t, type, []) }
    })()

    // Details for the hero (season counts for rollover, backdrop, runtime).
    const heroKey = heroDoc ? `${heroDoc.type}:${heroDoc.tmdbId}` : null
    useEffect(() => {
        if (!heroKey) return
        const [type, id] = heroKey.split(':')
        getDetails(id, type).then(setHeroDetails).catch(() => setHeroDetails(null))
    }, [heroKey])

    // Older saves have no backdrop; fill them in quietly for the in-progress row.
    useEffect(() => {
        const missing = watching.filter(d => !d.backdrop).slice(0, 8)
        if (!missing.length) return
        Promise.all(missing.map(d =>
            getDetails(d.tmdbId, d.type)
                .then(det => refreshTitleMeta(d._id, toLibraryPayload(det, d.type)))
                .then(res => res?.show)
                .catch(() => null)
        )).then(updated => {
            const map = Object.fromEntries(updated.filter(Boolean).map(s => [s._id, s]))
            if (!Object.keys(map).length) return
            setRows(r => ({ ...r, WATCHING: { ...r.WATCHING, shows: r.WATCHING.shows.map(s => map[s._id] ? { ...s, backdrop: map[s._id].backdrop } : s) } }))
        })
    }, [rows?.WATCHING]) // eslint-disable-line react-hooks/exhaustive-deps

    const addFromTrending = async (item, type, status) => {
        const genres = await getGenreMap().catch(() => ({}))
        const show = await add(toLibraryPayload(item, type, (item.genre_ids || []).map(id => genres[id]).filter(Boolean)), status)
        if (show) setOwned(o => ({ ...o, [`${type}:${item.id}`]: { _id: show._id, status } }))
    }

    const total = rows ? ROWS.reduce((n, r) => n + (rows[r.status]?.total || 0), 0) : 0
    const isEmpty = rows && total === 0

    return (
        <div>
            {heroDoc
                ? <Hero doc={heroDoc} details={heroDetails?.id === heroDoc.tmdbId ? heroDetails : null} onUpdated={() => {}} />
                : <div className="skeleton min-h-[430px] h-[min(58svh,540px)]" aria-hidden="true" />}

            <div className="relative flex flex-col gap-8 sm:gap-10 pb-16 pt-2">
                {error && (
                    <p className="mx-4 sm:mx-8 lg:mx-12 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
                        Your library couldn't load. Check your connection and refresh the page.
                    </p>
                )}

                {isEmpty && (
                    <div className="mx-4 sm:mx-8 lg:mx-12 rounded-2xl bg-ink-800 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center gap-5 justify-between">
                        <div>
                            <Heading size="panel">Your shelf is empty</Heading>
                            <p className="mt-1 text-bone-muted max-w-lg">Add something you're watching now, or something a friend told you about. Tap + on any poster below, or search for a title.</p>
                        </div>
                        <Button to="/discover" variant="primary" icon={FiSearch} className="shrink-0">Find a title</Button>
                    </div>
                )}

                {!rows && !error && <><RowSkeleton wide count={4} /><RowSkeleton /></>}

                {rows && ROWS.map(({ status }) => {
                    const data = rows[status]
                    if (!data?.shows?.length) return null
                    const s = STATUS[status]
                    return (
                        <Row
                            key={status}
                            title={s.row}
                            count={data.total}
                            icon={<StatusMark status={status} size={20} />}
                            seeAll={data.total > data.shows.length || status !== 'WATCHING' ? `/library?status=${status}&sort=updated` : null}
                        >
                            {data.shows.map((doc, i) => status === 'WATCHING'
                                ? <ContinueTile key={doc._id} doc={doc} className={rowItem + ' w-[280px] sm:w-[360px] lg:w-[400px]'} />
                                : <LibraryTile key={doc._id} doc={doc} eager={i < 6} className={rowItem + ' w-[136px] sm:w-[160px] lg:w-[172px]'} />
                            )}
                        </Row>
                    )
                })}

                {trending?.length > 0 && (
                    <Row title="Trending this week" seeAll="/discover">
                        {trending.map(item => {
                            const type = libraryType(item.media_type)
                            return (
                                <DiscoverTile
                                    key={item.media_type + item.id}
                                    item={item}
                                    type={type}
                                    owned={owned[`${type}:${item.id}`]}
                                    onAdd={addFromTrending}
                                    className={rowItem + ' w-[136px] sm:w-[160px] lg:w-[172px]'}
                                />
                            )
                        })}
                    </Row>
                )}
            </div>
        </div>
    )
}
