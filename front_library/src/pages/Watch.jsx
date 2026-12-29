import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { FiArrowLeft, FiCheck, FiChevronLeft, FiChevronRight, FiPlus, FiRotateCcw, FiShield, FiActivity, FiUsers, FiUserPlus, FiFastForward, FiMaximize, FiX, FiChevronsLeft, FiChevronsRight, FiZap } from 'react-icons/fi'
import { getOwnedTitle } from '../lib/api'
import { createParty } from '../lib/social'
import { getDetails, getSeason, img, toLibraryPayload } from '../lib/tmdb'
import { clock, formatEpisode, nextEpisode, parseEpisode, releaseDate, resumePoint, runtime, shortDate, timeLeft } from '../lib/format'
import { useLibrary } from '../lib/library'
import { notify, notifyError } from '../lib/notify'
import { SOURCES, AUTO_SYNC_LIST, autoSyncs, getPreferredSource, getShield, readPlayerMessage, setPreferredSource, setShield, sourceUrl } from '../lib/sources'
import Button, { IconButton } from '../components/ui/Button'
import Heading from '../components/ui/Heading'
import Select from '../components/ui/Select'
import ChoiceGroup from '../components/ui/ChoiceGroup'
import Pressable from '../components/ui/Pressable'
import Switch from '../components/ui/Switch'
import EmptyState from '../components/EmptyState'
import PartyPanel, { CallControls, Chat, SyncBar } from '../components/party/PartyPanel'
import CallStrip, { CallAudio } from '../components/party/CallStrip'
import Countdown from '../components/party/Countdown'
import InviteDialog from '../components/party/InviteDialog'

// Without allow-popups / allow-top-navigation the player can't open ad tabs or
// send this page elsewhere. A few players refuse to run sandboxed.
const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-presentation'
const SAVE_EVERY = 15 // seconds of playback between saves
const FINISHED = 0.95 // share of the runtime that counts as watched (credits)

// Auto-starting a sync: each player reloads at the shared spot with autoplay on.
// Loading takes a few seconds, so it opens that much further in; how long is
// learnt per browser from how far off the last sync landed.
const SYNC_TOLERANCE = 2.5 // seconds off the shared spot that still count as in sync
const SYNC_WINDOW = 45000  // ms after a sync during which a late player is corrected
const MAX_CORRECTIONS = 2
const readLoadLead = () => { try { const v = Number(localStorage.getItem('watch.loadLead')); return Number.isFinite(v) && v > 0 ? v : 3 } catch { return 3 } }
const writeLoadLead = (v) => { try { localStorage.setItem('watch.loadLead', v.toFixed(1)) } catch { /* private mode */ } }
const readSide = () => { try { return localStorage.getItem('party.side') !== '0' } catch { return true } }

const today = () => new Date().toISOString().slice(0, 10)
const isAfter = (a, b) => a.season > b.season || (a.season === b.season && a.episode > b.episode)
const sameEp = (a, b) => a && b && a.season === b.season && a.episode === b.episode

function ProgressBar({ value, className = '' }) {
    return (
        <span className={'block h-1 rounded-full bg-veil/15 overflow-hidden ' + className} aria-hidden="true">
            <span className="block h-full rounded-full bg-marquee" style={{ width: `${Math.min(100, Math.max(2, value * 100))}%` }} />
        </span>
    )
}

// One season's episodes: stills, watched marks, where you stopped, what hasn't aired.
function EpisodeList({ tmdbId, seasons, current, watchedUpTo, playback, onPick }) {
    const [season, setSeason] = useState(current.season)
    const [data, setData] = useState(null)
    const listRef = useRef(null)

    useEffect(() => { setSeason(current.season) }, [current.season])
    useEffect(() => {
        let alive = true
        setData(null)
        getSeason(tmdbId, season).then(d => alive && setData(d)).catch(() => alive && setData({ episodes: [] }))
        return () => { alive = false }
    }, [tmdbId, season])

    // Keep the playing episode in view when the list loads or the episode changes.
    useEffect(() => {
        listRef.current?.querySelector('[data-current="true"]')?.scrollIntoView({ block: 'nearest' })
    }, [data, current.episode])

    const episodes = data?.episodes || []
    const watchedCount = episodes.filter(e => watchedUpTo && !isAfter({ season, episode: e.episode_number }, watchedUpTo)).length
    const saved = parseEpisode(playback?.at)

    return (
        <section className="flex flex-col min-h-0 rounded-2xl bg-ink-800 lg:h-full" aria-label="Episodes">
            <div className="flex items-center gap-3 p-3 border-b border-veil/[0.06]">
                <Select
                    label="Season" size="sm" className="flex-1 min-w-0"
                    value={season}
                    onChange={setSeason}
                    options={seasons.map(s => ({ value: s.season_number, label: s.name, hint: `${s.episode_count} ep` }))}
                />
                {episodes.length > 0 && <span className="shrink-0 text-[13px] text-bone-dim tnum">{watchedCount}/{episodes.length} watched</span>}
            </div>
            <ol ref={listRef} className="flex-1 min-h-0 overflow-y-auto p-2 max-h-[60svh] lg:max-h-none">
                {!data && Array.from({ length: 6 }, (_, i) => (
                    <li key={i} className="flex gap-3 p-2"><span className="skeleton w-28 aspect-video rounded-lg shrink-0" /><span className="flex-1"><span className="skeleton block h-4 w-3/4 rounded" /><span className="skeleton block h-3 w-1/3 rounded mt-2" /></span></li>
                ))}
                {episodes.map(e => {
                    const ep = { season, episode: e.episode_number }
                    const isCurrent = sameEp(ep, current)
                    const watched = watchedUpTo && !isAfter(ep, watchedUpTo)
                    const unaired = e.air_date ? e.air_date > today() : true
                    const partial = sameEp(ep, saved) && playback.duration > 0 ? playback.position / playback.duration : 0
                    return (
                        <li key={e.id}>
                            <Pressable
                                data-current={isCurrent}
                                disabled={unaired && !isCurrent}
                                onClick={() => onPick(ep)}
                                aria-current={isCurrent ? 'true' : undefined}
                                className={'w-full flex gap-3 p-2 rounded-xl text-left transition-colors disabled:opacity-45 ' + (isCurrent ? 'bg-veil/[0.09] ring-1 ring-marquee/60' : 'hover:bg-veil/[0.05]')}
                            >
                                <span className="relative w-28 aspect-video rounded-lg overflow-hidden bg-ink-700 shrink-0">
                                    {e.still_path && <img src={img(e.still_path, 'w300')} alt="" loading="lazy" className="w-full h-full object-cover" />}
                                    {watched && !isCurrent && (
                                        <span className="absolute inset-0 grid place-items-center bg-scrim/55"><FiCheck className="w-5 h-5 text-on-scrim" aria-hidden="true" /></span>
                                    )}
                                    {isCurrent && <span className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-marquee text-marquee-ink">Playing</span>}
                                    {partial > 0 && <ProgressBar value={partial} className="absolute inset-x-1.5 bottom-1.5" />}
                                </span>
                                <span className="flex-1 min-w-0 py-0.5">
                                    <span className="block text-[14px] font-medium text-bone leading-snug line-clamp-2">
                                        <span className="tnum text-bone-dim mr-1.5">{e.episode_number}.</span>{e.name}
                                    </span>
                                    <span className="mt-1 block text-[12px] text-bone-dim tnum">
                                        {unaired
                                            ? (e.air_date ? `Airs ${shortDate(e.air_date)}` : 'Date TBA')
                                            : [e.runtime ? runtime(e.runtime) : null, watched ? 'Watched' : partial > 0 ? timeLeft(playback.position, playback.duration) : shortDate(e.air_date)].filter(Boolean).join(' · ')}
                                    </span>
                                </span>
                            </Pressable>
                        </li>
                    )
                })}
                {data && !episodes.length && <li className="p-4 text-sm text-bone-dim">No episode list for this season.</li>}
            </ol>
        </section>
    )
}

// Previous / next with the episode's name, so you know where the button goes.
function StepButton({ dir, target, names, onClick }) {
    const Icon = dir === 'prev' ? FiChevronLeft : FiChevronRight
    const name = target && names[`${target.season}:${target.episode}`]
    return (
        <Pressable
            disabled={!target}
            onClick={onClick}
            className={'group flex items-center gap-3 min-w-0 flex-1 rounded-xl bg-veil/[0.06] hover:bg-veil/[0.1] px-3 py-2.5 transition-colors disabled:opacity-40 disabled:pointer-events-none ' + (dir === 'next' ? 'flex-row-reverse text-right' : 'text-left')}
        >
            <Icon className="w-5 h-5 shrink-0 text-bone-muted group-hover:text-bone transition-colors" aria-hidden="true" />
            <span className="min-w-0">
                <span className="block text-[12px] text-bone-dim">{dir === 'prev' ? 'Previous' : 'Next'}{target ? ` · ${formatEpisode(target)}` : ''}</span>
                <span className="block text-[14px] font-medium text-bone truncate">{target ? name || `Episode ${target.episode}` : dir === 'prev' ? 'Start of the series' : 'Last episode'}</span>
            </span>
        </Pressable>
    )
}

// Solo, or with `party` (from useParty) as a watch party: the party then
// decides the title, episode and server, and the side panel holds the
// people, the call and the chat.
export default function Watch({ party, inviteOnOpen = false }) {
    const route = useParams()
    const id = party ? String(party.party.tmdbId) : route.id
    const type = party ? party.party.type : route.type
    const [params, setParams] = useSearchParams()
    const navigate = useNavigate()
    const { add, savePlayback, changed } = useLibrary()
    const [details, setDetails] = useState(null)
    const [doc, setDoc] = useState(undefined) // undefined while loading, null when not in the library
    const [error, setError] = useState(false)
    const [sourceId, setSourceId] = useState(getPreferredSource)
    const [shield, setShieldState] = useState(getShield)
    const [start, setStart] = useState(null) // seconds the player opens at; null until decided
    const [live, setLive] = useState(null) // { time, duration } reported by the player
    const [finished, setFinished] = useState(false)
    const [names, setNames] = useState({})
    const [starting, setStarting] = useState(false)
    const [inviteOpen, setInviteOpen] = useState(inviteOnOpen)
    const [panel, setPanel] = useState('party')
    const [autoplay, setAutoplay] = useState(false) // open the next player load already playing
    const [theater, setTheater] = useState(false) // fullscreen: player left, call and chat right
    const [side, setSide] = useState(readSide)
    const [stalled, setStalled] = useState(false) // a sync's autoplay didn't start this player
    const stageRef = useRef(null)

    const valid = type === 'MOVIE' || type === 'TV_SERIE'
    const isSeries = type === 'TV_SERIE'

    useEffect(() => {
        if (!valid) return
        getDetails(id, type).then(setDetails).catch(() => setError(true))
        getOwnedTitle(id, type).then(d => setDoc(d && d._id ? d : null)).catch(() => setDoc(null))
    }, [id, type, valid])

    useEffect(() => {
        if (details) document.title = `Watch ${details.title || details.name} · TV Library`
    }, [details])

    // Leaving the page refreshes Home and the library with the saved position.
    useEffect(() => () => changed(), [changed])

    const seasons = useMemo(() => (details?.seasons || []).filter(s => s.season_number > 0 && s.episode_count > 0), [details])
    const watchedUpTo = parseEpisode(doc?.pauseAt)

    // Which episode: the URL, else one you stopped partway through, else the one
    // after the last you watched, else the first.
    const partySeason = party?.party.season, partyEpisode = party?.party.episode
    const current = useMemo(() => {
        if (!isSeries) return null
        if (party) return { season: partySeason || 1, episode: partyEpisode || 1 }
        if (params.get('s') && params.get('e')) return { season: Number(params.get('s')), episode: Number(params.get('e')) }
        const partway = parseEpisode(resumePoint(doc, doc?.playback?.at || '') ? doc.playback.at : '')
        if (partway) return partway
        if (watchedUpTo) return nextEpisode(doc.pauseAt, details?.seasons) || watchedUpTo
        return { season: seasons[0]?.season_number || 1, episode: 1 }
    }, [isSeries, params, doc, watchedUpTo, details, seasons, party ? 1 : 0, partySeason, partyEpisode]) // eslint-disable-line react-hooks/exhaustive-deps

    // Pin the chosen episode in the URL, so saving progress (which changes the
    // library entry) never moves the player to another episode by itself.
    useEffect(() => {
        if (!party && isSeries && details && doc !== undefined && current && !(params.get('s') && params.get('e'))) {
            setParams({ s: String(current.season), e: String(current.episode) }, { replace: true })
        }
    }, [isSeries, details, doc, current, params, setParams]) // eslint-disable-line react-hooks/exhaustive-deps

    const at = current ? formatEpisode(current) : ''
    const prev = useMemo(() => {
        if (!current) return null
        if (current.episode > 1) return { season: current.season, episode: current.episode - 1 }
        const p = seasons.find(s => s.season_number === current.season - 1)
        return p ? { season: p.season_number, episode: p.episode_count } : null
    }, [current, seasons])
    const next = useMemo(() => (current ? nextEpisode(at, details?.seasons) : null), [current, at, details])

    // Names for the previous/next buttons and the title line.
    useEffect(() => {
        if (!isSeries || !current) return
        const wanted = [...new Set([current, prev, next].filter(Boolean).map(e => e.season))].filter(s => !(`${s}:loaded` in names))
        wanted.forEach(s => getSeason(id, s).then(d => setNames(n => ({
            ...n, [`${s}:loaded`]: true,
            ...Object.fromEntries((d.episodes || []).map(e => [`${s}:${e.episode_number}`, e.name])),
        }))).catch(() => {}))
    }, [isSeries, id, current, prev, next]) // eslint-disable-line react-hooks/exhaustive-deps

    const source = SOURCES.find(s => s.id === (party?.party.source || sourceId)) || SOURCES[0]

    // New episode (or the library entry arriving): open at the saved spot, if any.
    useEffect(() => {
        if (doc === undefined) return
        setStart(resumePoint(doc, at)?.position || 0)
        setLive(null)
        setFinished(false)
        setAutoplay(false)
    }, [at, doc === undefined]) // eslint-disable-line react-hooks/exhaustive-deps

    const partyRef = useRef(party); partyRef.current = party
    const docRef = useRef(doc); docRef.current = doc
    const finishedRef = useRef(false); finishedRef.current = finished
    const lastSaved = useRef(0)
    const liveRef = useRef(null)

    // Someone synced the party. Players that take an autoplay parameter reload
    // at the shared spot the moment the countdown ends and start by themselves;
    // one already playing within a couple of seconds of it is left alone. Other
    // players reload at the spot now, and everyone presses play at zero.
    const cue = party?.cue
    const autoStarts = autoSyncs(source)
    const [cueKey, setCueKey] = useState('')
    const sync = useRef(null) // { position, deadline, corrections, loadedAt, checked }
    const sharedSpot = () => sync.current.position + Math.max(0, Date.now() - sync.current.deadline) / 1000

    const reloadAt = useCallback((seconds, play) => {
        setStart(Math.max(0, seconds))
        setAutoplay(play)
        setLive(null)
        liveRef.current = null
        lastSaved.current = 0
        setCueKey(k => k + '+')
        if (sync.current) { sync.current.loadedAt = Date.now(); sync.current.checked = false }
    }, [])

    useEffect(() => {
        setStalled(false)
        if (!cue || cue.deadline - Date.now() < -3000) return
        if (!autoStarts) {
            sync.current = null
            reloadAt(cue.position, false)
            return
        }
        sync.current = { position: cue.position, deadline: cue.deadline, corrections: 0, loadedAt: 0, checked: true }
        const go = () => {
            const l = liveRef.current
            const playing = l && Number.isFinite(l.time) && Date.now() - (partyRef.current?.local.current.advancedAt || 0) < 2500
            const now = playing ? l.time + (Date.now() - l.at) / 1000 : -1
            if (playing && Math.abs(now - sharedSpot()) <= SYNC_TOLERANCE) return
            reloadAt(sharedSpot() + (cue.position > 0 ? readLoadLead() : 0), true)
        }
        const t = setTimeout(go, Math.max(0, cue.deadline - Date.now()))
        return () => clearTimeout(t)
    }, [cue?.id]) // eslint-disable-line react-hooks/exhaustive-deps

    // After a sync reload: once the player is running, see how far off it
    // landed, learn the load time from it, and reload once more if it's late.
    const checkSync = useCallback((time, prevTime) => {
        const s = sync.current
        if (!s || s.checked || !s.loadedAt || Date.now() - s.deadline > SYNC_WINDOW) return
        if (!(Number.isFinite(prevTime) && time > prevTime + 0.1 && time - prevTime < 3)) return
        s.checked = true
        setStalled(false)
        const off = sharedSpot() - time // positive: this player is behind
        if (s.position > 0) writeLoadLead(Math.min(15, Math.max(0.5, readLoadLead() + off)))
        if (Math.abs(off) > SYNC_TOLERANCE && s.corrections < MAX_CORRECTIONS) {
            s.corrections += 1
            reloadAt(sharedSpot() + readLoadLead(), true)
        }
    }, [reloadAt]) // eslint-disable-line react-hooks/exhaustive-deps

    // Autoplay can be refused (a browser that wants a click first): say so.
    useEffect(() => {
        if (!autoStarts || !cue) return
        const t = setInterval(() => {
            const s = sync.current
            if (s && !s.checked && s.loadedAt && Date.now() - s.loadedAt > 12000 && Date.now() - s.deadline < SYNC_WINDOW) setStalled(true)
        }, 1000)
        return () => clearInterval(t)
    }, [autoStarts, cue?.id]) // eslint-disable-line react-hooks/exhaustive-deps

    const save = useCallback(async (time, duration) => {
        const d = docRef.current
        if (!d || !(duration > 0) || time < 5) return
        lastSaved.current = time
        const changes = { playback: { at, position: time, duration } }
        if (!isSeries) changes.pauseAt = clock(time)
        if (d.status !== 'WATCHING' && d.status !== 'COMPLETED' && time >= 60) changes.status = 'WATCHING'
        const show = await savePlayback(d, changes)
        if (show) setDoc(show)
    }, [at, isSeries, savePlayback])

    // Reaching the credits: an episode counts as watched; a movie asks.
    const finish = useCallback(async () => {
        finishedRef.current = true
        setFinished(true)
        const d = docRef.current
        if (!d || !isSeries) return
        const watched = parseEpisode(d.pauseAt)
        const changes = { playback: null }
        if (!watched || isAfter(current, watched)) changes.pauseAt = at
        if (d.status !== 'WATCHING') changes.status = 'WATCHING'
        const show = await savePlayback(d, changes)
        if (show) { setDoc(show); if (changes.pauseAt) notify(`${at.replace('E', ' · E')} marked as watched`) }
    }, [at, current, isSeries, savePlayback])

    // Listen to the player. Only one player is on the page, and nested player
    // frames post from deeper windows, so any message from another window counts.
    useEffect(() => {
        const onMessage = (e) => {
            if (e.source === window) return
            const m = readPlayerMessage(e.data)
            if (!m) return
            const prevLive = liveRef.current || {}
            const time = Number.isFinite(m.time) && m.time >= 0 ? m.time : prevLive.time
            const duration = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : prevLive.duration
            if (Number.isFinite(time)) checkSync(time, prevLive.time)
            liveRef.current = { time, duration, at: Date.now() }
            setLive(liveRef.current)
            partyRef.current?.report({ time, duration, at })
            if (!(duration > 0) || !Number.isFinite(time)) return
            if (m.ended || (duration > 300 && time / duration >= FINISHED)) { if (!finishedRef.current) finish(); return }
            if (Math.abs(time - lastSaved.current) >= SAVE_EVERY) save(time, duration)
        }
        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
    }, [save, finish, at, checkSync])

    // Tell the party which episode this player is on, even before it plays.
    useEffect(() => { party?.report({ at, time: 0, duration: 0 }) }, [at]) // eslint-disable-line react-hooks/exhaustive-deps

    // Save when the tab is hidden or the page closes, not just every 15 s.
    useEffect(() => {
        const flush = () => { const l = liveRef.current; if (l?.duration && !finishedRef.current && Math.abs(l.time - lastSaved.current) >= 3) save(l.time, l.duration) }
        const onHide = () => document.visibilityState === 'hidden' && flush()
        document.addEventListener('visibilitychange', onHide)
        return () => { document.removeEventListener('visibilitychange', onHide); flush() }
    }, [save])

    const goTo = useCallback((ep) => {
        const l = liveRef.current
        if (l?.duration && !finishedRef.current) save(l.time, l.duration)
        liveRef.current = null
        lastSaved.current = 0
        if (partyRef.current) partyRef.current.setEpisode(ep)
        else setParams({ s: String(ep.season), e: String(ep.episode) }, { replace: true })
    }, [save, setParams])

    // Shift+N / Shift+P step through episodes.
    useEffect(() => {
        if (!isSeries) return
        const onKey = (e) => {
            if (!e.shiftKey || e.target.closest?.('input, textarea, [role="listbox"]')) return
            if (e.key === 'N' && next) goTo(next)
            if (e.key === 'P' && prev) goTo(prev)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [isSeries, next, prev, goTo])

    const pickSource = (value) => {
        // Carry the current position over to the new server when it can resume.
        const l = liveRef.current
        if (l?.time > 30) setStart(l.time)
        setSourceId(value)
        setPreferredSource(value)
        if (party) party.setSource(value, SOURCES.find(s => s.id === value)?.label)
    }
    const toggleShield = () => setShieldState(on => { setShield(!on); return !on })

    const addToLibrary = async () => {
        const show = await add(toLibraryPayload(details, type), 'WATCHING')
        if (show) setDoc(show)
    }
    // Turn this into a watch party at the same episode and server.
    const startParty = useCallback(async () => {
        if (!details) return
        setStarting(true)
        const res = await createParty({
            tmdbId: Number(id), type, title: details.title || details.name,
            poster: details.poster_path || '', backdrop: details.backdrop_path || '',
            season: current?.season, episode: current?.episode, source: source.id,
        }).catch(() => null)
        if (!res?.success) { setStarting(false); notifyError(res?.message || "Couldn't start a watch party. Try again."); return }
        navigate(`/party/${res.party._id}?invite=1`)
    }, [details, id, type, current, source.id, navigate])

    // "Watch together" on a title page lands here with ?together=1.
    const together = !party && params.get('together') === '1'
    useEffect(() => {
        if (together && details && doc !== undefined && (!isSeries || current) && !starting) startParty()
    }, [together, details, doc, current]) // eslint-disable-line react-hooks/exhaustive-deps

    // Jump your own player to where a friend already is (joining mid-way).
    const catchUpTo = (() => {
        if (!party || cue || !source.resumes) return null
        const ahead = party.members
            .filter(m => String(m.userId) !== String(party.myId) && m.playing && m.at === at && m.duration > 0)
            .map(m => ({ name: m.username, time: m.time + m.age / 1000 }))
            .sort((a, b) => b.time - a.time)[0]
        return ahead && Math.abs(ahead.time - (live?.time || 0)) > 15 ? ahead : null
    })()
    const catchUp = () => reloadAt(catchUpTo.time + (autoStarts ? readLoadLead() : 4), autoStarts)

    // Fullscreen holds the player and the side panel together. Browsers without
    // element fullscreen (iPhone Safari) get the same layout filling the window.
    const openTheater = () => {
        setTheater(true)
        stageRef.current?.requestFullscreen?.().catch(() => {})
    }
    const closeTheater = () => {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
        setTheater(false)
    }
    const toggleSide = () => setSide(on => { try { localStorage.setItem('party.side', on ? '0' : '1') } catch { /* private mode */ } return !on })
    useEffect(() => {
        if (!theater) return
        const onChange = () => { if (!document.fullscreenElement) setTheater(false) }
        const onKey = (e) => { if (e.key === 'Escape' && !document.fullscreenElement) setTheater(false) }
        document.addEventListener('fullscreenchange', onChange)
        window.addEventListener('keydown', onKey)
        return () => { document.removeEventListener('fullscreenchange', onChange); window.removeEventListener('keydown', onKey) }
    }, [theater])

    const markMovieWatched = async () => {
        const show = await savePlayback(doc, { status: 'COMPLETED', playback: null, pauseAt: '' })
        if (show) { setDoc(show); notify(`${details.title} marked as watched`) }
    }

    if (!valid) return <div className="p-12"><EmptyState title="Unknown title">This link doesn't point to a movie or series.</EmptyState></div>
    if (error) return <div className="p-12"><EmptyState title="Couldn't load this title">TMDB didn't answer, or this title no longer exists.</EmptyState></div>

    const title = details ? details.title || details.name : ''
    const ready = details && doc !== undefined && start !== null
    const src = ready ? sourceUrl(source, type, id, current?.season, current?.episode, source.resumes ? start : 0, autoplay) : null
    const resumedFrom = start > 0 && source.resumes ? start : 0
    const savedHere = resumePoint(doc, at)
    const epName = current && names[`${current.season}:${current.episode}`]

    return (
        <div className="px-4 sm:px-8 lg:px-12 py-5 pb-16">
            <div className="flex items-center gap-3 mb-4">
                <Button variant="ghost" size="sm" icon={FiArrowLeft} className="-ml-3 shrink-0" onClick={() => navigate(`/${type}/${id}`)}>{party ? 'Leave' : 'Details'}</Button>
                <div className="min-w-0 flex-1">
                    <Heading as="h1" size="card" truncate>{title || ' '}</Heading>
                    <p className="text-[14px] text-bone-muted tnum truncate">
                        {isSeries && current
                            ? <><span className="text-bone font-medium">{formatEpisode(current)}</span>{epName ? ` · ${epName}` : ''}</>
                            : details ? [releaseDate(details.release_date), details.runtime ? runtime(details.runtime) : null].filter(Boolean).join(' · ') : ' '}
                    </p>
                </div>
                {party
                    ? <>
                        <Button size="sm" variant="ghost" icon={FiMaximize} className="shrink-0" onClick={openTheater}><span className="hidden sm:inline">Fullscreen</span></Button>
                        <span className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-marquee/15 text-accent text-[13px] font-semibold shrink-0"><FiUsers className="w-3.5 h-3.5" aria-hidden="true" />Watch party</span>
                        <Button size="sm" icon={FiUserPlus} className="shrink-0" onClick={() => setInviteOpen(true)}>Invite</Button>
                    </>
                    : <Button size="sm" icon={FiUsers} className="shrink-0" loading={starting} disabled={!details} onClick={startParty}>Watch together</Button>}
            </div>

            <div className={isSeries || party ? 'grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] lg:items-stretch' : 'max-w-[1200px]'}>
                <div className="flex flex-col gap-3 min-w-0">
                    <div ref={stageRef} className={theater ? 'fixed inset-0 z-[100] flex bg-black' : 'relative'}>
                    <div className={theater ? 'relative flex-1 min-w-0 h-full bg-black' : 'relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl'}>
                        {src
                            ? <iframe
                                key={src + shield + cueKey}
                                className="absolute inset-0 w-full h-full"
                                src={src}
                                title={`${title} · ${source.label}`}
                                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                                allowFullScreen
                                referrerPolicy="origin"
                                sandbox={shield ? SANDBOX : undefined}
                            />
                            : <div className="skeleton absolute inset-0" />}
                        {party && <Countdown cue={cue} resumes={source.resumes} autoStarts={autoStarts} />}
                        {party && stalled && (
                            <div className="pointer-events-none absolute inset-x-0 bottom-16 flex justify-center p-4 z-10" role="status">
                                <p className="rounded-xl bg-scrim/85 backdrop-blur px-4 py-2.5 text-[14px] text-on-scrim shadow-2xl">Your browser didn't let the player start by itself. Press play and it catches up.</p>
                            </div>
                        )}
                        {theater && !side && (
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
                                <IconButton variant="soft" icon={FiChevronsLeft} label="Show call and chat" onClick={toggleSide} className="!bg-scrim/70 !text-on-scrim backdrop-blur" />
                                <IconButton variant="soft" icon={FiX} label="Exit fullscreen" onClick={closeTheater} className="!bg-scrim/70 !text-on-scrim backdrop-blur" />
                            </div>
                        )}
                    </div>
                    {theater && side && (
                        <aside className="flex flex-col gap-3 w-[340px] xl:w-[380px] max-w-[45vw] h-full min-h-0 p-3 bg-ink-800 border-l border-veil/[0.06]" aria-label="Call and chat">
                            <div className="flex items-center gap-1">
                                <p className="flex-1 min-w-0 text-sm font-medium text-bone truncate">{title}{current ? ` · ${formatEpisode(current)}` : ''}</p>
                                <IconButton icon={FiChevronsRight} label="Hide call and chat" onClick={toggleSide} />
                                <IconButton icon={FiX} label="Exit fullscreen" onClick={closeTheater} />
                            </div>
                            <SyncBar party={party} liveTime={source.tracks ? live?.time : 0} canTrack={source.tracks && source.resumes} autoStarts={autoStarts} sourceLabel={source.label} compact />
                            <div className="max-h-[40%] overflow-y-auto no-scrollbar shrink-0 empty:hidden"><CallStrip party={party} grid /></div>
                            <CallControls party={party} />
                            <Chat party={party} />
                        </aside>
                    )}
                    </div>

                    {party && <CallAudio party={party} />}
                    {party && !theater && <CallStrip party={party} />}
                    {party && catchUpTo && (
                        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-ink-800 p-3">
                            <p className="flex-1 min-w-[200px] text-[14px] text-bone">{catchUpTo.name} is at <span className="tnum">{clock(catchUpTo.time)}</span>.</p>
                            <Button size="sm" variant="primary" icon={FiFastForward} onClick={catchUp}>Catch up</Button>
                        </div>
                    )}
                    {party && <SyncBar party={party} liveTime={source.tracks ? live?.time : 0} canTrack={source.tracks && source.resumes} autoStarts={autoStarts} sourceLabel={source.label} />}

                    {/* What's happening with your spot */}
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 min-h-[28px] text-[13px] text-bone-muted">
                        {doc === null && details && (
                            <span className="inline-flex flex-wrap items-center gap-2">
                                Not in your library, so your spot isn't saved.
                                <Button size="sm" variant="secondary" icon={FiPlus} onClick={addToLibrary}>Add and track</Button>
                            </span>
                        )}
                        {doc && resumedFrom > 0 && (
                            <span className="inline-flex items-center gap-2">
                                Resumed at <span className="text-bone tnum">{clock(resumedFrom)}</span>
                                <Button variant="link" size="inline" icon={FiRotateCcw} onClick={() => setStart(0)}>Start over</Button>
                            </span>
                        )}
                        {doc && !resumedFrom && savedHere && !source.resumes && (
                            <span>You stopped at <span className="text-bone tnum">{clock(savedHere.position)}</span>. This server can't jump there, so skip ahead in the player.</span>
                        )}
                        {doc && source.tracks && live?.duration > 0 && !finished && (
                            <span className="inline-flex items-center gap-2 tnum"><FiActivity className="w-3.5 h-3.5 text-status-watching" aria-hidden="true" />Saving your spot · {clock(live.time)} / {clock(live.duration)}</span>
                        )}
                        {doc && !source.tracks && (
                            <span>This server doesn't report progress. Servers marked <FiActivity className="inline w-3.5 h-3.5 -mt-0.5" aria-label="tracked" /> save your spot by themselves.</span>
                        )}
                    </div>

                    {finished && !isSeries && doc && doc.status !== 'COMPLETED' && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink-800 p-4">
                            <p className="text-[15px] text-bone">Finished {title}?</p>
                            <Button variant="primary" icon={FiCheck} onClick={markMovieWatched}>Mark as watched</Button>
                        </div>
                    )}

                    {isSeries && current && (
                        <div className="flex gap-2">
                            <StepButton dir="prev" target={prev} names={names} onClick={() => goTo(prev)} />
                            <StepButton dir="next" target={next} names={names} onClick={() => goTo(next)} />
                        </div>
                    )}

                    <div className="rounded-2xl bg-ink-800 p-4 flex flex-col gap-3">
                        <div className="flex items-baseline justify-between gap-3">
                            <p className="text-sm font-medium text-bone">Server</p>
                            <p className="text-[12px] text-bone-dim">
                                If one doesn't play, try the next. <FiActivity className="inline w-3 h-3 -mt-0.5" aria-hidden="true" /> saves your spot
                                {party && <> · <FiZap className="inline w-3 h-3 -mt-0.5" aria-hidden="true" /> syncs automatically</>}
                            </p>
                        </div>
                        <ChoiceGroup
                            label="Server"
                            variant="chips"
                            size="sm"
                            value={source.id}
                            onChange={pickSource}
                            options={SOURCES.map(s => ({
                                value: s.id,
                                label: s.label,
                                after: (on) => <>
                                    {s.tracks && <FiActivity className={'w-3.5 h-3.5 ' + (on ? 'text-ink/70' : 'text-status-watching')} aria-label="saves your spot" />}
                                    {party && autoSyncs(s) && <FiZap className={'w-3.5 h-3.5 ' + (on ? 'text-ink/70' : 'text-accent')} aria-label="syncs automatically" />}
                                </>,
                            }))}
                        />
                        {party && (
                            <p className="text-[12px] text-bone-dim">
                                {autoStarts
                                    ? <>In a party, {source.label} syncs automatically: when someone syncs, everyone's player jumps to the same spot and starts by itself.</>
                                    : <>{source.label} has to be synced by hand: after a sync, everyone presses play when the countdown ends{source.resumes ? '' : ', and it can only restart from the beginning'}. Only {AUTO_SYNC_LIST} sync automatically.</>}
                            </p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 border-t border-veil/[0.06]">
                            <Switch checked={shield} onChange={toggleShield} icon={FiShield}>Block pop-ups</Switch>
                            <span className="text-[12px] text-bone-dim">Stops the player from opening ad tabs or redirecting this page. Turn it off only if a server stays black.</span>
                        </div>
                    </div>
                </div>

                {party ? (
                    <div className="min-h-0 lg:relative">
                        <div className="lg:absolute lg:inset-0 flex flex-col gap-3 min-h-0">
                            {isSeries && current && seasons.length > 0 && (
                                <ChoiceGroup
                                    variant="segmented"
                                    size="sm"
                                    label="Side panel"
                                    className="self-start"
                                    value={panel}
                                    onChange={setPanel}
                                    options={[{ value: 'party', label: 'Party' }, { value: 'episodes', label: 'Episodes' }]}
                                />
                            )}
                            <div className={'flex-1 min-h-[420px] lg:min-h-0 rounded-2xl bg-ink-800 flex flex-col ' + (panel === 'party' || !isSeries ? '' : 'hidden')}>
                                <PartyPanel party={party} onInvite={() => setInviteOpen(true)} />
                            </div>
                            {isSeries && current && seasons.length > 0 && panel === 'episodes' && (
                                <div className="flex-1 min-h-0">
                                    <EpisodeList tmdbId={id} seasons={seasons} current={current} watchedUpTo={watchedUpTo} playback={doc?.playback} onPick={goTo} />
                                </div>
                            )}
                        </div>
                    </div>
                ) : isSeries && current && seasons.length > 0 && (
                    <div className="min-h-0 lg:relative">
                        <div className="lg:absolute lg:inset-0">
                            <EpisodeList tmdbId={id} seasons={seasons} current={current} watchedUpTo={watchedUpTo} playback={doc?.playback} onPick={goTo} />
                        </div>
                    </div>
                )}
            </div>
            {party && <InviteDialog open={inviteOpen} onClose={() => setInviteOpen(false)} party={party} />}
        </div>
    )
}
