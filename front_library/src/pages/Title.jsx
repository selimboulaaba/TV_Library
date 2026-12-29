import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { FiPlay, FiFilm, FiPlus, FiCheck, FiTrash2, FiArrowLeft, FiPlayCircle, FiCalendar, FiChevronDown, FiUsers } from 'react-icons/fi'
import { getOwnedMap, getOwnedTitle, refreshTitleMeta } from '../lib/api'
import { certification, getDetails, getGenreMap, getSeason, img, libraryType, pickTrailer, toLibraryPayload } from '../lib/tmdb'
import { STATUS, STATUSES, StatusMark, TYPE } from '../lib/status'
import { displayEpisode, longDate, parseEpisode, playLabel, playbackInfo, releaseDate, runtime, shortDate, timeLeft } from '../lib/format'
import { useLibrary } from '../lib/library'
import { notify } from '../lib/notify'
import { getTitleFriends } from '../lib/social'
import Avatar from '../components/ui/Avatar'
import Artwork from '../components/Artwork'
import ProgressEditor from '../components/ProgressEditor'
import TrailerDialog from '../components/TrailerDialog'
import Row, { rowItem } from '../components/Row'
import { DiscoverTile, Rating, WatchProgress } from '../components/Tile'
import EmptyState from '../components/EmptyState'
import Button from '../components/ui/Button'
import Pressable from '../components/ui/Pressable'
import Heading from '../components/ui/Heading'
import Chip from '../components/ui/Chip'
import ChoiceGroup from '../components/ui/ChoiceGroup'
import TextField from '../components/ui/TextField'

// Where the series stands on air: the next scheduled episode, or that it ended.
function AiringInfo({ details }) {
    const next = details.next_episode_to_air
    const last = details.last_episode_to_air
    const code = (e) => `S${String(e.season_number).padStart(2, '0')}E${String(e.episode_number).padStart(2, '0')}`
    let text = null
    if (next) {
        const when = next.air_date ? `airs ${shortDate(next.air_date)}` : 'date TBA'
        text = <>Next episode <span className="text-bone font-medium tnum">{code(next)}</span>{next.name && !/^Episode \d+$/.test(next.name) ? ` · ${next.name}` : ''} · {when}</>
    } else if (details.status === 'Ended' || details.status === 'Canceled') {
        text = <>{details.status === 'Ended' ? 'Ended' : 'Canceled'}{last?.air_date ? ` after ${code(last)}, ${shortDate(last.air_date)}` : ''}</>
    } else if (details.status === 'Returning Series') {
        text = <>Renewed; next season date not announced yet</>
    }
    if (!text) return null
    return <p className="mt-4 flex items-center gap-2 text-[15px] text-bone-muted"><FiCalendar className="w-4 h-4 shrink-0" aria-hidden="true" /><span>{text}</span></p>
}

const todayIso = () => new Date().toISOString().slice(0, 10)
const airedLabel = (date) => (!date ? 'Date TBA' : date > todayIso() ? `Airs ${longDate(date)}` : longDate(date))

// One season's episodes, loaded the first time its row opens.
function EpisodeRows({ tmdbId, season, watchedUpTo }) {
    const [episodes, setEpisodes] = useState(null)

    useEffect(() => {
        let alive = true
        getSeason(tmdbId, season).then(d => alive && setEpisodes(d.episodes || [])).catch(() => alive && setEpisodes([]))
        return () => { alive = false }
    }, [tmdbId, season])

    if (!episodes) {
        return (
            <ol className="flex flex-col gap-1 p-2" aria-busy="true">
                {Array.from({ length: 4 }, (_, i) => <li key={i} className="skeleton h-12 rounded-lg" />)}
            </ol>
        )
    }
    if (!episodes.length) return <p className="px-4 py-3 text-sm text-bone-dim">No episode list for this season yet.</p>

    return (
        <ol className="flex flex-col p-2">
            {episodes.map(e => {
                const n = e.episode_number
                const watched = watchedUpTo && (season < watchedUpTo.season || (season === watchedUpTo.season && n <= watchedUpTo.episode))
                const aired = e.air_date && e.air_date <= todayIso()
                const generic = !e.name || /^Episode \d+$/i.test(e.name)
                return (
                    <li key={e.id} className="group flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-veil/[0.04] transition-colors">
                        <span className={'grid place-items-center w-8 h-8 rounded-full shrink-0 text-[13px] font-semibold tnum ' + (watched ? 'bg-status-completed/15 text-status-completed' : 'bg-veil/[0.06] text-bone-muted')}>
                            {watched ? <FiCheck className="w-4 h-4" aria-label="Watched" /> : n}
                        </span>
                        <div className="flex-1 min-w-0">
                            <p className={'text-[15px] leading-snug truncate ' + (generic ? 'text-bone-muted' : 'text-bone font-medium')} title={e.name}>
                                {watched && <span className="tnum text-bone-dim mr-1.5">{n}.</span>}
                                {generic ? `Episode ${n}` : e.name}
                            </p>
                            <p className="text-[13px] text-bone-dim tnum">
                                {[airedLabel(e.air_date), e.runtime ? runtime(e.runtime) : null].filter(Boolean).join(' · ')}
                            </p>
                        </div>
                        {aired && (
                            <Link
                                to={`/TV_SERIE/${tmdbId}/watch?s=${season}&e=${n}`}
                                aria-label={`Play S${String(season).padStart(2, '0')}E${String(n).padStart(2, '0')}`}
                                title="Play"
                                className="grid place-items-center w-9 h-9 rounded-full shrink-0 text-bone-muted hover:text-marquee-ink hover:bg-marquee transition-colors md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100"
                            >
                                <FiPlay className="w-4 h-4" aria-hidden="true" />
                            </Link>
                        )}
                    </li>
                )
            })}
        </ol>
    )
}

// Seasons as an accordion: premiere date and progress up top, every episode inside.
function Seasons({ tmdbId, seasons, pauseAt }) {
    const watchedUpTo = parseEpisode(pauseAt)
    const list = (seasons || []).filter(s => s.episode_count > 0)
    // All closed to start. A season's episodes stay mounted after its first
    // opening, so closing animates too and reopening doesn't refetch.
    const [open, setOpen] = useState(() => new Set())
    const [mounted, setMounted] = useState(() => new Set())
    if (!list.length) return null

    const toggle = (n) => {
        setMounted(m => (m.has(n) ? m : new Set([...m, n])))
        setOpen(o => { const next = new Set(o); next.has(n) ? next.delete(n) : next.add(n); return next })
    }

    return (
        <section>
            <Heading>Seasons</Heading>
            <ul className="mt-4 flex flex-col gap-2">
                {list.map(s => {
                    const n = s.season_number
                    const isOpen = open.has(n)
                    const watchedHere = !watchedUpTo ? 0 : n < watchedUpTo.season && n > 0 ? s.episode_count : n === watchedUpTo.season ? Math.min(watchedUpTo.episode, s.episode_count) : 0
                    const panelId = `season-${n}-episodes`
                    return (
                        <li key={s.id} className={'rounded-xl overflow-hidden ' + (watchedUpTo?.season === n ? 'bg-veil/[0.07]' : 'bg-ink-800')}>
                            <Pressable
                                onClick={() => toggle(n)}
                                aria-expanded={isOpen}
                                aria-controls={panelId}
                                className="w-full flex items-center gap-3 p-2 pr-4 text-left hover:bg-veil/[0.03] transition-colors"
                            >
                                <Artwork path={s.poster_path} title="" size="w92" className="w-11 rounded-md shrink-0" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-[15px] font-medium text-bone truncate">{s.name}</p>
                                    <p className="text-[13px] text-bone-dim tnum">
                                        {[airedLabel(s.air_date), `${s.episode_count} episode${s.episode_count > 1 ? 's' : ''}`].join(' · ')}
                                    </p>
                                </div>
                                {watchedHere > 0 && (
                                    <span className={'text-[13px] font-medium tnum shrink-0 ' + (watchedHere === s.episode_count ? 'text-status-completed' : 'text-accent')}>
                                        {watchedHere === s.episode_count ? 'Watched' : `${watchedHere}/${s.episode_count} watched`}
                                    </span>
                                )}
                                <FiChevronDown className={'w-5 h-5 text-bone-muted shrink-0 transition-transform duration-200 motion-reduce:transition-none ' + (isOpen ? 'rotate-180' : '')} aria-hidden="true" />
                            </Pressable>
                            <div
                                id={panelId}
                                inert={isOpen ? undefined : ''}
                                className={'accordion-panel grid ' + (isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}
                            >
                                <div className="overflow-hidden min-h-0">
                                    {mounted.has(n) && (
                                        <div className={'accordion-content border-t border-veil/[0.06] ' + (isOpen ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2')}>
                                            <EpisodeRows tmdbId={tmdbId} season={n} watchedUpTo={watchedUpTo} />
                                        </div>
                                    )}
                                </div>
                            </div>
                        </li>
                    )
                })}
            </ul>
        </section>
    )
}

function Cast({ credits }) {
    const cast = (credits?.cast || []).slice(0, 18)
    if (!cast.length) return null
    return (
        <Row title="Cast">
            {cast.map(p => (
                <div key={p.credit_id} className={rowItem + ' w-[112px] sm:w-[128px]'}>
                    <div className="aspect-[2/3] rounded-xl overflow-hidden bg-ink-700">
                        {p.profile_path
                            ? <img src={img(p.profile_path, 'w185')} alt="" loading="lazy" className="w-full h-full object-cover" />
                            : <div className="w-full h-full grid place-items-center display text-3xl text-bone-dim">{p.name.split(' ').map(n => n[0]).slice(0, 2).join('')}</div>}
                    </div>
                    <p className="mt-2 text-sm font-medium text-bone truncate">{p.name}</p>
                    <p className="text-[13px] text-bone-dim truncate">{p.character}</p>
                </div>
            ))}
        </Row>
    )
}

// Friends who have this title, and where they are in it.
function FriendsWithTitle({ type, tmdbId, isSeries }) {
    const [rows, setRows] = useState(null)
    useEffect(() => {
        let alive = true
        getTitleFriends(type, tmdbId).then(r => alive && setRows(r)).catch(() => alive && setRows([]))
        return () => { alive = false }
    }, [type, tmdbId])
    if (!rows?.length) return null
    return (
        <section className="mt-6" aria-labelledby="friends-title-heading">
            <h2 id="friends-title-heading" className="text-sm text-bone-dim mb-2">Friends with this</h2>
            <ul className="flex flex-wrap gap-2">
                {rows.map(r => (
                    <li key={r.user._id}>
                        <Link to={`/friends/${r.user._id}`} className="flex items-center gap-2.5 h-11 pl-1.5 pr-3.5 rounded-full bg-veil/[0.06] hover:bg-veil/[0.1] transition-colors">
                            <Avatar seed={r.user.avatarSeed} size="sm" />
                            <span className="text-sm">
                                <span className="font-medium text-bone">{r.user.username}</span>
                                <span className="ml-1.5 inline-flex items-center gap-1 text-bone-muted">
                                    <StatusMark status={r.status} size={13} />
                                    {isSeries && r.pauseAt && (r.status === 'WATCHING' || r.status === 'WAITING')
                                        ? <span className="tnum">{displayEpisode(r.pauseAt)}</span>
                                        : STATUS[r.status]?.label}
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    )
}

export default function Title() {
    const { id, type } = useParams()
    const navigate = useNavigate()
    const { add, setStatus, setProgress, bumpEpisode, remove, version } = useLibrary()
    const [details, setDetails] = useState(null)
    const [doc, setDoc] = useState(undefined)
    const [error, setError] = useState(false)
    const [trailerOpen, setTrailerOpen] = useState(false)
    const [busy, setBusy] = useState(false)
    const [expanded, setExpanded] = useState(false)
    const [loaded, setLoaded] = useState(false)
    const [recsOwned, setRecsOwned] = useState({})
    const [movieNote, setMovieNote] = useState('')
    const refreshed = useRef(false)

    const valid = type === 'MOVIE' || type === 'TV_SERIE'
    const isSeries = type === 'TV_SERIE'

    useEffect(() => {
        if (!valid) return
        setDetails(null); setDoc(undefined); setError(false); setLoaded(false); refreshed.current = false
        getDetails(id, type).then(setDetails).catch(() => setError(true))
    }, [id, type, valid])

    useEffect(() => {
        if (!valid) return
        getOwnedTitle(id, type).then(d => setDoc(d && d._id ? d : null)).catch(() => setDoc(null))
    }, [id, type, valid, version])

    useEffect(() => { setMovieNote(doc?.pauseAt || '') }, [doc?.pauseAt])

    useEffect(() => {
        if (details) document.title = `${details.title || details.name} · TV Library`
    }, [details])

    // Fill artwork and facts missing on older saves, once per visit.
    useEffect(() => {
        if (!doc || !details || refreshed.current) return
        if (!doc.backdrop || !doc.rating || (isSeries && !doc.seasons)) {
            refreshed.current = true
            refreshTitleMeta(doc._id, toLibraryPayload(details, type)).catch(() => {})
        }
    }, [doc, details, isSeries, type])

    const recs = details?.recommendations?.results?.filter(r => r.poster_path).slice(0, 18) || []
    useEffect(() => {
        if (!recs.length) return
        getOwnedMap(recs.map(r => ({ tmdbId: r.id, type: libraryType(r.media_type || (isSeries ? 'tv' : 'movie')) }))).then(setRecsOwned).catch(() => {})
    }, [details, version]) // eslint-disable-line react-hooks/exhaustive-deps

    if (!valid) return <div className="p-12"><EmptyState title="Unknown title">This link doesn't point to a movie or series.</EmptyState></div>

    if (error) {
        return (
            <div className="px-4 sm:px-8 lg:px-12 py-12">
                <EmptyState title="Couldn't load this title" action={<Button onClick={() => navigate(0)}>Try again</Button>}>
                    TMDB didn't answer, or this title no longer exists.
                </EmptyState>
            </div>
        )
    }

    if (!details) {
        return (
            <div aria-busy="true">
                <div className="skeleton h-[46svh] min-h-[320px]" />
                <div className="px-4 sm:px-8 lg:px-12 -mt-32 relative flex gap-8">
                    <div className="skeleton w-40 sm:w-56 aspect-[2/3] rounded-2xl shrink-0" />
                    <div className="flex-1 pt-36 hidden sm:block"><div className="skeleton h-14 w-2/3 rounded" /><div className="skeleton h-4 w-1/3 rounded mt-4" /></div>
                </div>
            </div>
        )
    }

    const title = details.title || details.name
    const trailer = pickTrailer(details.videos?.results)
    const cert = certification(details, type)
    const date = isSeries ? details.first_air_date : details.release_date
    const owned = Boolean(doc)

    // The watch page picks the episode: one you stopped partway, else the next unwatched.
    const watchLink = `/${type}/${id}/watch`
    const watchLabel = doc ? playLabel(doc) : 'Watch now'
    const progress = playbackInfo(doc)

    const doAdd = async (status) => {
        setBusy(true)
        const show = await add(toLibraryPayload(details, type), status)
        if (show) setDoc(show)
        setBusy(false)
    }

    const changeStatus = async (status) => {
        const show = await setStatus(doc, status)
        if (show) setDoc(show)
    }

    const saveProgress = async (value) => {
        const show = await setProgress(doc, value)
        if (show) { setDoc(show); notify(`Progress saved: ${displayEpisode(value)}`) }
    }

    const next = async () => {
        const show = await bumpEpisode(doc, details.seasons)
        if (show) setDoc(show)
    }

    const doRemove = async () => {
        if (await remove(doc)) setDoc(null)
    }

    return (
        <div className="pb-16">
            {/* Backdrop */}
            <div className="relative h-[30svh] min-h-[220px] md:h-[46svh] md:min-h-[320px] max-h-[560px] overflow-hidden">
                {details.backdrop_path && (
                    <img
                        src={img(details.backdrop_path, 'original')}
                        alt=""
                        data-loaded={loaded}
                        onLoad={() => setLoaded(true)}
                        className="img-fade absolute inset-0 w-full h-full object-cover object-[center_25%]"
                    />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/50 to-ink/20" />
                <Button variant="overlay" size="sm" icon={FiArrowLeft} onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))} className="absolute top-4 left-4 sm:left-8 lg:left-12">Back</Button>
            </div>

            <div className="px-4 sm:px-8 lg:px-12 -mt-20 md:-mt-48 relative">
                <div className="flex flex-col md:flex-row gap-6 md:gap-10">
                    {/* Poster + trailer */}
                    <div className="hidden md:block shrink-0 w-52 lg:w-64 self-start">
                        <div className="relative rounded-2xl overflow-hidden shadow-[0_24px_48px_-16px_rgb(0_0_0/calc(0.9*var(--sh)))]">
                            <Artwork path={details.poster_path} title={title} size="w500" eager />
                        </div>
                        <Button block variant="primary" icon={FiPlay} className="mt-3" to={watchLink}>{watchLabel}</Button>
                        <Button block icon={FiUsers} className="mt-2" to={`${watchLink}?together=1`}>Watch together</Button>
                        {progress && (
                            <div className="mt-2 flex items-center gap-2">
                                <WatchProgress value={progress.position / progress.duration} className="flex-1 !bg-veil/15" />
                                <span className="text-[12px] text-bone-dim tnum">{timeLeft(progress.position, progress.duration)}</span>
                            </div>
                        )}
                        {trailer && (
                            <Button block icon={FiFilm} className="mt-2" onClick={() => setTrailerOpen(true)}>Play trailer</Button>
                        )}
                    </div>

                    {/* Facts and actions */}
                    <div className="flex-1 min-w-0 md:pt-28 lg:pt-36 enter">
                        <div className="flex items-end gap-4">
                            <div className="md:hidden w-24 shrink-0 rounded-xl overflow-hidden shadow-[0_16px_32px_-12px_rgb(0_0_0/calc(0.9*var(--sh)))]">
                                <Artwork path={details.poster_path} title={title} size="w185" eager />
                            </div>
                            <Heading as="h1" size="title">{title}</Heading>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[15px] text-bone-muted">
                            {date && <span className="tnum" title={isSeries ? 'First aired' : 'Released'}>{releaseDate(date)}</span>}
                            <span>{TYPE[type].single}</span>
                            {cert && <span className="px-1.5 rounded border border-veil/25 text-[13px] leading-5">{cert}</span>}
                            {!isSeries && details.runtime > 0 && <span className="tnum">{runtime(details.runtime)}</span>}
                            {isSeries && details.number_of_seasons > 0 && (
                                <span className="tnum">{details.number_of_seasons} season{details.number_of_seasons > 1 ? 's' : ''} · {details.number_of_episodes} episodes</span>
                            )}
                            {isSeries && details.status && details.status !== 'Ended' && <span>{details.status === 'Returning Series' ? 'Returning' : details.status}</span>}
                            {details.vote_average > 0 && <Rating value={details.vote_average} />}
                            <Button variant="quietLink" size="inline" icon={FiPlay} className="md:hidden !text-[15px]" to={watchLink}>{watchLabel}</Button>
                            <Button variant="quietLink" size="inline" icon={FiUsers} className="md:hidden !text-[15px]" to={`${watchLink}?together=1`}>Together</Button>
                            {trailer && (
                                <Button variant="quietLink" size="inline" icon={FiFilm} className="md:hidden !text-[15px]" onClick={() => setTrailerOpen(true)}>Trailer</Button>
                            )}
                        </div>
                        {details.genres?.length > 0 && (
                            <ul className="mt-4 flex flex-wrap gap-2">
                                {details.genres.map(g => (
                                    <li key={g.id}>
                                        <Chip>{g.name}</Chip>
                                    </li>
                                ))}
                            </ul>
                        )}

                        {isSeries && <AiringInfo details={details} />}

                        <FriendsWithTitle type={type} tmdbId={id} isSeries={isSeries} />

                        {/* Library controls */}
                        <div className="mt-6 md:mt-8 rounded-2xl bg-ink-800 p-4 sm:p-5">
                            {doc === undefined ? (
                                <div className="skeleton h-11 w-64 rounded-xl" />
                            ) : !owned ? (
                                <div className="flex flex-wrap items-center gap-3">
                                    <Button variant="primary" icon={FiPlus} disabled={busy} onClick={() => doAdd('TO_WATCH')}>Add to library</Button>
                                    <Button icon={FiPlayCircle} disabled={busy} onClick={() => doAdd('WATCHING')}>I'm watching it</Button>
                                    <Button variant="ghost" icon={FiCheck} disabled={busy} onClick={() => doAdd('COMPLETED')}>Already seen</Button>
                                </div>
                            ) : (
                                <div className="flex flex-col gap-5">
                                    <div>
                                        <p className="text-sm text-bone-dim mb-2">In your library as</p>
                                        <ChoiceGroup
                                            variant="chips"
                                            label="Status"
                                            value={doc.status}
                                            onChange={changeStatus}
                                            options={STATUSES.map(s => ({ value: s.key, label: s.label, icon: <StatusMark status={s.key} size={16} /> }))}
                                        />
                                    </div>

                                    {isSeries && (
                                        <div>
                                            <p className="text-sm text-bone-dim mb-2">Where you are</p>
                                            <ProgressEditor pauseAt={doc.pauseAt} seasons={details.seasons} onSave={saveProgress} onNext={next} />
                                        </div>
                                    )}

                                    {!isSeries && (doc.status === 'WATCHING' || doc.pauseAt) && (
                                        <form
                                            className="flex flex-wrap items-end gap-3"
                                            onSubmit={(e) => { e.preventDefault(); if (movieNote !== doc.pauseAt) saveProgress(movieNote) }}
                                        >
                                            <TextField
                                                label="Stopped at"
                                                className="flex-1 min-w-[200px] max-w-xs"
                                                value={movieNote}
                                                onChange={(e) => setMovieNote(e.target.value)}
                                                placeholder="e.g. 1h12"
                                                maxLength={40}
                                            />
                                            <Button type="submit" disabled={movieNote === (doc.pauseAt || '')}>Save</Button>
                                        </form>
                                    )}

                                    <div className="pt-4 border-t border-veil/[0.06]">
                                        <Button variant="danger" size="sm" icon={FiTrash2} className="-ml-3" onClick={doRemove}>Remove from library</Button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Overview */}
                        {(details.tagline || details.overview) && (
                            <section className="mt-10 max-w-[68ch]">
                                <Heading>Story</Heading>
                                {details.tagline && <p className="mt-2 text-bone font-medium">{details.tagline}</p>}
                                {details.overview && (
                                    <>
                                        <p className={'mt-2 text-[16px] leading-relaxed text-bone-muted ' + (expanded ? '' : 'line-clamp-4')}>{details.overview}</p>
                                        {details.overview.length > 320 && (
                                            <Button variant="link" size="inline" className="mt-2" onClick={() => setExpanded(e => !e)} aria-expanded={expanded}>
                                                {expanded ? 'Show less' : 'Read more'}
                                            </Button>
                                        )}
                                    </>
                                )}
                                {(details.created_by?.length > 0 || details.credits?.crew?.some(c => c.job === 'Director')) && (
                                    <p className="mt-4 text-sm text-bone-dim">
                                        {isSeries ? 'Created by ' : 'Directed by '}
                                        <span className="text-bone">
                                            {(isSeries ? details.created_by.map(c => c.name) : details.credits.crew.filter(c => c.job === 'Director').map(c => c.name)).join(', ')}
                                        </span>
                                    </p>
                                )}
                            </section>
                        )}

                        {isSeries && (
                            <div className="mt-10">
                                <Seasons key={id} tmdbId={id} seasons={details.seasons} pauseAt={doc?.pauseAt} />
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="mt-12 flex flex-col gap-10">
                <Cast credits={details.credits} />
                {recs.length > 0 && (
                    <Row title="More like this">
                        {recs.map(r => {
                            const t = libraryType(r.media_type || (isSeries ? 'tv' : 'movie'))
                            return (
                                <DiscoverTile
                                    key={r.id}
                                    item={r}
                                    type={t}
                                    owned={recsOwned[`${t}:${r.id}`]}
                                    onAdd={async (item, tt, status) => {
                                        const genres = await getGenreMap().catch(() => ({}))
                                        const show = await add(toLibraryPayload(item, tt, (item.genre_ids || []).map(g => genres[g]).filter(Boolean)), status)
                                        if (show) setRecsOwned(o => ({ ...o, [`${tt}:${item.id}`]: { _id: show._id, status } }))
                                    }}
                                    className={rowItem + ' w-[136px] sm:w-[160px] lg:w-[172px]'}
                                />
                            )
                        })}
                    </Row>
                )}
            </div>

            <TrailerDialog video={trailer} open={trailerOpen} onClose={() => setTrailerOpen(false)} />
        </div>
    )
}
