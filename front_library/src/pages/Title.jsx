import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { FiPlay, FiPlus, FiCheck, FiTrash2, FiArrowLeft, FiPlayCircle, FiCalendar } from 'react-icons/fi'
import { getOwnedMap, getOwnedTitle, refreshTitleMeta } from '../lib/api'
import { certification, getDetails, getGenreMap, img, libraryType, pickTrailer, region, toLibraryPayload } from '../lib/tmdb'
import { STATUSES, StatusMark, TYPE } from '../lib/status'
import { displayEpisode, longDate, parseEpisode, runtime, shortDate, year } from '../lib/format'
import { useLibrary } from '../lib/library'
import { notify } from '../lib/notify'
import Artwork from '../components/Artwork'
import ProgressEditor from '../components/ProgressEditor'
import TrailerDialog from '../components/TrailerDialog'
import Row, { rowItem } from '../components/Row'
import { DiscoverTile, Rating } from '../components/Tile'
import EmptyState from '../components/EmptyState'
import Button from '../components/ui/Button'
import Heading from '../components/ui/Heading'
import Chip from '../components/ui/Chip'
import ChoiceGroup from '../components/ui/ChoiceGroup'
import TextField from '../components/ui/TextField'

function Providers({ data }) {
    const local = data?.results?.[region]
    if (!local) return null
    const groups = [['flatrate', 'Stream'], ['free', 'Free'], ['ads', 'With ads'], ['rent', 'Rent'], ['buy', 'Buy']]
        .map(([key, label]) => [label, local[key] || []])
        .filter(([, list]) => list.length)
    if (!groups.length) return null
    return (
        <section>
            <Heading>Where to watch</Heading>
            <div className="mt-4 flex flex-col gap-4">
                {groups.map(([label, list]) => (
                    <div key={label} className="flex items-center gap-4">
                        <span className="w-20 shrink-0 text-sm text-bone-dim">{label}</span>
                        <ul className="flex flex-wrap gap-2">
                            {list.map(p => (
                                <li key={p.provider_id}>
                                    <a href={local.link} target="_blank" rel="noopener noreferrer" title={p.provider_name} className="block rounded-xl overflow-hidden ring-1 ring-veil/10 hover:ring-veil/30 transition-shadow">
                                        <img src={img(p.logo_path, 'w92')} alt={p.provider_name} className="w-11 h-11" loading="lazy" />
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
            <p className="mt-3 text-xs text-bone-dim">Availability in {region}, from JustWatch.</p>
        </section>
    )
}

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

function Seasons({ seasons, pauseAt }) {
    const current = parseEpisode(pauseAt)
    const list = (seasons || []).filter(s => s.episode_count > 0)
    if (!list.length) return null
    return (
        <section>
            <Heading>Seasons</Heading>
            <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
                {list.map(s => {
                    const isCurrent = current?.season === s.season_number
                    return (
                        <li key={s.id} className={'flex items-center gap-3 rounded-xl p-2 pr-4 ' + (isCurrent ? 'bg-veil/[0.07]' : 'bg-ink-800')}>
                            <Artwork path={s.poster_path} title="" size="w92" className="w-11 rounded-md shrink-0" />
                            <div className="flex-1 min-w-0">
                                <p className="text-[15px] font-medium text-bone truncate">{s.name}</p>
                                <p className="text-[13px] text-bone-dim tnum">{[year(s.air_date), `${s.episode_count} episodes`].filter(Boolean).join(' · ')}</p>
                            </div>
                            {isCurrent && <span className="text-[13px] font-medium tnum text-accent">At E{String(current.episode).padStart(2, '0')}</span>}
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
                        {trailer && (
                            <Button block icon={FiPlay} className="mt-3" onClick={() => setTrailerOpen(true)}>Play trailer</Button>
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
                            {date && <span title={longDate(date)}>{year(date)}</span>}
                            <span>{TYPE[type].single}</span>
                            {cert && <span className="px-1.5 rounded border border-veil/25 text-[13px] leading-5">{cert}</span>}
                            {!isSeries && details.runtime > 0 && <span className="tnum">{runtime(details.runtime)}</span>}
                            {isSeries && details.number_of_seasons > 0 && (
                                <span className="tnum">{details.number_of_seasons} season{details.number_of_seasons > 1 ? 's' : ''} · {details.number_of_episodes} episodes</span>
                            )}
                            {isSeries && details.status && details.status !== 'Ended' && <span>{details.status === 'Returning Series' ? 'Returning' : details.status}</span>}
                            {details.vote_average > 0 && <Rating value={details.vote_average} />}
                            {trailer && (
                                <Button variant="quietLink" size="inline" icon={FiPlay} className="md:hidden !text-[15px]" onClick={() => setTrailerOpen(true)}>Trailer</Button>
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

                        <div className="mt-10 grid gap-10 xl:grid-cols-2">
                            <Providers data={details['watch/providers']} />
                            {isSeries && <Seasons seasons={details.seasons} pauseAt={doc?.pauseAt} />}
                        </div>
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
