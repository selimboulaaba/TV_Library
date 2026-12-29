import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { FiArrowLeft, FiLock, FiPlay, FiUserMinus, FiUsers } from 'react-icons/fi'
import { getFriendProfile, getFriendShows, removeFriend } from '../lib/social'
import { getOwnedMap } from '../lib/api'
import { usePulse } from '../lib/pulse'
import { STATUS, STATUSES, StatusMark } from '../lib/status'
import { displayEpisode, longDate } from '../lib/format'
import { notify } from '../lib/notify'
import { FriendTile } from '../components/Tile'
import ActivityItem from '../components/social/ActivityItem'
import EmptyState from '../components/EmptyState'
import Paginator from '../components/Paginator'
import { GridSkeleton } from '../components/Skeletons'
import Avatar from '../components/ui/Avatar'
import Button from '../components/ui/Button'
import Heading from '../components/ui/Heading'
import ChoiceGroup from '../components/ui/ChoiceGroup'

const PAGE_SIZE = 36

// A friend's shelf, read-only: what they're watching, what they did lately,
// and their whole library by status, with "You too" on titles you share.
export default function Friend() {
    const { friendId } = useParams()
    const navigate = useNavigate()
    const { refresh } = usePulse()
    const [profile, setProfile] = useState(null)
    const [status, setStatus] = useState('WATCHING')
    const [page, setPage] = useState(1)
    const [shows, setShows] = useState(null)
    const [mine, setMine] = useState({})
    const controller = useRef()

    useEffect(() => {
        setProfile(null)
        getFriendProfile(friendId).then(setProfile).catch(() => setProfile({ success: false, message: "Couldn't load this profile." }))
    }, [friendId])

    // Open on the first status they actually have something in.
    useEffect(() => {
        const counts = profile?.stats?.status
        if (counts && !counts[status]) {
            const first = STATUSES.find(s => counts[s.key])
            if (first) setStatus(first.key)
        }
    }, [profile]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (profile?.user) document.title = `${profile.user.username} · TV Library`
    }, [profile])

    useEffect(() => {
        if (!profile?.success) return
        controller.current?.abort()
        controller.current = new AbortController()
        setShows(null)
        getFriendShows(friendId, { status, sort: 'updated', page, limit: PAGE_SIZE }, controller.current.signal)
            .then(res => {
                setShows(res)
                return getOwnedMap(res.shows.map(s => ({ tmdbId: s.tmdbId, type: s.type })))
            })
            .then(setMine)
            .catch(() => {})
    }, [friendId, status, page, profile?.success])

    const unfriend = async () => {
        if (!window.confirm(`Remove ${profile.user.username} from your friends? You'll stop seeing each other's activity.`)) return
        await removeFriend(friendId).catch(() => null)
        notify(`${profile.user.username} removed from your friends`)
        refresh()
        navigate('/friends')
    }

    const back = <Button variant="ghost" size="sm" icon={FiArrowLeft} className="-ml-3 mb-4" to="/friends">Friends</Button>

    if (!profile) {
        return (
            <div className="px-4 sm:px-8 lg:px-12 py-6 sm:py-10">
                {back}
                <div className="flex items-center gap-5"><div className="skeleton w-20 h-20 rounded-full" /><div className="skeleton h-12 w-64 rounded" /></div>
                <div className="mt-10"><GridSkeleton count={12} /></div>
            </div>
        )
    }

    if (!profile.success) {
        return (
            <div className="px-4 sm:px-8 lg:px-12 py-6 sm:py-10">
                {back}
                <EmptyState icon={FiLock} title={profile.user ? profile.user.username : 'Not available'}>
                    {profile.message || "This library is only visible to friends."}
                </EmptyState>
            </div>
        )
    }

    const { user, stats, now, recent } = profile
    const counts = stats?.status || {}

    return (
        <div className="px-4 sm:px-8 lg:px-12 py-6 sm:py-10 pb-16">
            {back}
            <header className="flex flex-col sm:flex-row sm:items-center gap-5">
                <Avatar seed={user.avatarSeed} size="xl" />
                <div className="flex-1 min-w-0">
                    <Heading as="h1" size="page" truncate>{user.username}</Heading>
                    <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[15px] text-bone-muted">
                        <span className="tnum"><span className="text-bone font-semibold">{stats?.total || 0}</span> titles</span>
                        {STATUSES.filter(s => counts[s.key]).map(s => (
                            <span key={s.key} className="inline-flex items-center gap-1.5 tnum"><StatusMark status={s.key} size={14} />{counts[s.key]} {s.label.toLowerCase()}</span>
                        ))}
                        {user.createdAt && <span>On TV Library since {longDate(user.createdAt)}</span>}
                    </p>
                </div>
                <Button variant="ghost" size="sm" icon={FiUserMinus} className="self-start sm:self-center" onClick={unfriend}>Unfriend</Button>
            </header>

            {now && (
                <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl bg-ink-800 p-4">
                    <span className="w-2.5 h-2.5 rounded-full bg-status-completed" aria-hidden="true" />
                    <p className="flex-1 min-w-0 text-[15px] text-bone">
                        Watching <span className="font-semibold">{now.title}</span>
                        {/^S\d+E\d+$/i.test(now.at || '') && <span className="text-bone-muted tnum"> · {displayEpisode(now.at)}</span>}
                        {now.partyId && <span className="text-bone-muted"> in a watch party</span>}
                    </p>
                    {now.partyId
                        ? <Button size="sm" variant="primary" icon={FiUsers} to={`/party/${now.partyId}`}>Join</Button>
                        : <Button size="sm" icon={FiPlay} to={`/${now.type}/${now.tmdbId}`}>Open</Button>}
                </div>
            )}

            <div className="mt-10 grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
                <section aria-label="Library">
                    <div className="overflow-x-auto no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
                        <ChoiceGroup
                            variant="tabs"
                            label="Status"
                            value={status}
                            onChange={(v) => { setStatus(v); setPage(1) }}
                            options={STATUSES.map(s => ({ value: s.key, label: s.label, icon: <StatusMark status={s.key} size={15} />, count: counts[s.key] || 0 }))}
                        />
                    </div>
                    <div className="mt-6">
                        {!shows && <GridSkeleton count={12} />}
                        {shows && !shows.shows.length && (
                            <p className="py-10 text-center text-bone-dim">Nothing in {STATUS[status].label.toLowerCase()}.</p>
                        )}
                        {shows?.shows?.length > 0 && (
                            <div className="tile-group grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-4 2xl:grid-cols-6 gap-x-4 gap-y-6">
                                {shows.shows.map((doc, i) => <FriendTile key={doc._id} doc={doc} mine={mine[`${doc.type}:${doc.tmdbId}`]} eager={i < 8} />)}
                            </div>
                        )}
                        <div className="mt-8"><Paginator totalPages={shows?.total_pages} currentPage={page} onChange={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }) }} /></div>
                    </div>
                </section>

                <aside aria-labelledby="recent-heading" className="rounded-2xl bg-ink-800 p-5">
                    <h2 id="recent-heading" className="text-sm font-medium text-bone-dim">Lately</h2>
                    {recent?.length
                        ? <ul>{recent.map(item => <ActivityItem key={item._id} item={item} showUser={false} />)}</ul>
                        : <p className="mt-2 text-sm text-bone-dim">Nothing recent.</p>}
                </aside>
            </div>
        </div>
    )
}
