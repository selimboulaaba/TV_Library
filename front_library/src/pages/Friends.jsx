import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FiCheck, FiUserPlus, FiUsers, FiX, FiPlay, FiClock } from 'react-icons/fi'
import { getFeed, getFriends, removeFriend, requestFriend, respondToRequest, searchPeople } from '../lib/social'
import { usePulse } from '../lib/pulse'
import { img } from '../lib/tmdb'
import { displayEpisode } from '../lib/format'
import { notify, notifyError } from '../lib/notify'
import useDebouncedValue from '../lib/useDebouncedValue'
import ActivityItem from '../components/social/ActivityItem'
import EmptyState from '../components/EmptyState'
import Avatar from '../components/ui/Avatar'
import Button, { IconButton } from '../components/ui/Button'
import Heading from '../components/ui/Heading'
import ChoiceGroup from '../components/ui/ChoiceGroup'
import { SearchField } from '../components/ui/TextField'

// "S01 · E04" for an episode, nothing for a movie.
const atLine = (at) => (at && /^S\d+E\d+$/i.test(at) ? displayEpisode(at) : '')

// Friends watching right now: join their party, or open what they're on.
function WatchingNow({ watching }) {
    if (!watching?.length) return null
    return (
        <section aria-labelledby="now-heading">
            <h2 id="now-heading" className="mb-3 text-sm font-medium text-bone-dim">Watching now</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {watching.map(w => (
                    <li key={w.user._id} className="relative flex items-center gap-3 rounded-2xl bg-ink-800 p-3 overflow-hidden">
                        {w.backdrop && <img src={img(w.backdrop, 'w780')} alt="" className="absolute inset-0 w-full h-full object-cover opacity-20" />}
                        <span className="relative">
                            <Avatar seed={w.user.avatarSeed} size="md" />
                            <span className="absolute -right-0.5 -bottom-0.5 w-3 h-3 rounded-full bg-status-completed ring-2 ring-ink-800" aria-hidden="true" />
                        </span>
                        <div className="relative flex-1 min-w-0">
                            <p className="text-[15px] text-bone truncate"><span className="font-semibold">{w.user.username}</span></p>
                            <p className="text-[13px] text-bone-muted truncate">{w.title}{atLine(w.at) ? ` · ${atLine(w.at)}` : ''}</p>
                        </div>
                        {w.partyId
                            ? <Button size="sm" variant="primary" icon={FiUsers} className="relative shrink-0" to={`/party/${w.partyId}`}>Join</Button>
                            : <Button size="sm" icon={FiPlay} className="relative shrink-0" to={`/${w.type}/${w.tmdbId}`}>Open</Button>}
                    </li>
                ))}
            </ul>
        </section>
    )
}

function Person({ user, children, sub, to }) {
    const name = <span className="block text-[15px] font-medium text-bone truncate">{user.username}</span>
    return (
        <li className="flex items-center gap-3 py-2.5">
            <Avatar seed={user.avatarSeed} size="md" />
            <div className="flex-1 min-w-0">
                {to ? <Link to={to} className="hover:underline underline-offset-4">{name}</Link> : name}
                {sub && <span className="block text-[13px] text-bone-dim truncate">{sub}</span>}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">{children}</div>
        </li>
    )
}

// Find people by username and send a request.
function AddFriend({ onChanged }) {
    const [text, setText] = useState('')
    const q = useDebouncedValue(text.trim(), 250)
    const [results, setResults] = useState(null)
    const [busy, setBusy] = useState(null)

    useEffect(() => {
        if (q.length < 2) { setResults(null); return }
        const controller = new AbortController()
        searchPeople(q, controller.signal).then(setResults).catch(() => {})
        return () => controller.abort()
    }, [q])

    const send = async (person) => {
        setBusy(person._id)
        const res = await requestFriend(person.username).catch(() => null)
        setBusy(null)
        if (!res?.success) { notifyError(res?.message); return }
        notify(res.status === 'accepted' ? `You and ${person.username} are now friends` : `Request sent to ${person.username}`)
        setResults(r => r?.map(p => p._id === person._id ? { ...p, relation: res.status === 'accepted' ? 'friend' : 'outgoing' } : p))
        onChanged()
    }

    return (
        <section aria-labelledby="add-heading">
            <h2 id="add-heading" className="mb-2 text-sm font-medium text-bone-dim">Add a friend</h2>
            <SearchField label="Search by username" value={text} onChange={(e) => setText(e.target.value)} onClear={() => setText('')} size="sm" />
            {results && (
                <ul className="mt-1">
                    {results.length === 0 && <li className="py-3 text-sm text-bone-dim">No one by that name. Usernames are exact; ask them how they signed up.</li>}
                    {results.map(p => (
                        <Person key={p._id} user={p} to={p.relation === 'friend' ? `/friends/${p._id}` : null}>
                            {p.relation === 'friend' && <span className="text-[13px] text-bone-dim">Friends</span>}
                            {p.relation === 'outgoing' && <span className="text-[13px] text-bone-dim">Requested</span>}
                            {(p.relation === 'none' || p.relation === 'incoming') && (
                                <Button size="sm" variant={p.relation === 'incoming' ? 'primary' : 'secondary'} icon={p.relation === 'incoming' ? FiCheck : FiUserPlus} loading={busy === p._id} onClick={() => send(p)}>
                                    {p.relation === 'incoming' ? 'Accept' : 'Add'}
                                </Button>
                            )}
                        </Person>
                    ))}
                </ul>
            )}
        </section>
    )
}

function People({ data, onChanged }) {
    const respond = async (req, accept) => {
        const res = await respondToRequest(req.requestId, accept).catch(() => null)
        if (!res?.success) { notifyError(res?.message); return }
        if (accept) notify(`You and ${req.user.username} are now friends`)
        onChanged()
    }
    const cancel = async (req) => {
        await removeFriend(req.user._id).catch(() => null)
        onChanged()
    }

    return (
        <div className="flex flex-col gap-7">
            {data?.incoming?.length > 0 && (
                <section aria-labelledby="req-heading">
                    <h2 id="req-heading" className="text-sm font-medium text-bone-dim">Requests</h2>
                    <ul>
                        {data.incoming.map(r => (
                            <Person key={r.requestId} user={r.user} sub="Wants to be friends">
                                <Button size="sm" variant="primary" icon={FiCheck} onClick={() => respond(r, true)}>Accept</Button>
                                <IconButton icon={FiX} size="sm" label={`Decline ${r.user.username}`} onClick={() => respond(r, false)} />
                            </Person>
                        ))}
                    </ul>
                </section>
            )}

            <AddFriend onChanged={onChanged} />

            <section aria-labelledby="list-heading">
                <h2 id="list-heading" className="text-sm font-medium text-bone-dim">
                    Your friends {data?.friends?.length > 0 && <span className="tnum">· {data.friends.length}</span>}
                </h2>
                {!data && <div className="mt-3 flex flex-col gap-3">{[0, 1, 2].map(i => <div key={i} className="skeleton h-10 rounded-xl" />)}</div>}
                {data && !data.friends.length && <p className="mt-2 text-sm text-bone-dim">No friends yet. Search for someone above.</p>}
                <ul>
                    {data?.friends?.map(f => (
                        <Person
                            key={f._id}
                            user={f}
                            to={`/friends/${f._id}`}
                            sub={f.now ? <span className="text-status-completed">Watching {f.now.title}{atLine(f.now.at) ? ` · ${atLine(f.now.at)}` : ''}</span> : null}
                        >
                            {f.now?.partyId && <Button size="sm" variant="primary" icon={FiUsers} to={`/party/${f.now.partyId}`}>Join</Button>}
                        </Person>
                    ))}
                </ul>
            </section>

            {data?.outgoing?.length > 0 && (
                <section aria-labelledby="sent-heading">
                    <h2 id="sent-heading" className="text-sm font-medium text-bone-dim">Sent requests</h2>
                    <ul>
                        {data.outgoing.map(r => (
                            <Person key={r.requestId} user={r.user} sub={<span className="inline-flex items-center gap-1"><FiClock className="w-3 h-3" aria-hidden="true" />Waiting for an answer</span>}>
                                <Button size="sm" variant="ghost" icon={FiX} onClick={() => cancel(r)}>Cancel</Button>
                            </Person>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    )
}

function Feed({ hasFriends }) {
    const [items, setItems] = useState(null)
    const [more, setMore] = useState(false)
    const [loading, setLoading] = useState(false)

    const load = useCallback(async (before) => {
        setLoading(true)
        try {
            const res = await getFeed(before)
            setItems(list => before ? [...(list || []), ...res.items] : res.items)
            setMore(res.items.length >= 30)
        } catch {
            if (!before) setItems([])
        }
        setLoading(false)
    }, [])

    useEffect(() => { load() }, [load, hasFriends])

    if (!items) return <div className="flex flex-col gap-4">{[0, 1, 2, 3].map(i => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>
    if (!items.length) {
        return (
            <EmptyState icon={FiUsers} title={hasFriends ? 'Nothing yet' : 'Better with friends'}>
                {hasFriends
                    ? "When your friends add, start or finish something, it shows up here."
                    : 'Add friends to follow what they watch, see who has a title you\'re curious about, and watch together.'}
            </EmptyState>
        )
    }
    return (
        <div>
            <ul>{items.map(item => <ActivityItem key={item._id} item={item} />)}</ul>
            {more && (
                <div className="mt-4 flex justify-center">
                    <Button loading={loading} onClick={() => load(items[items.length - 1].updatedAt)}>Show older</Button>
                </div>
            )}
        </div>
    )
}

export default function Friends() {
    const { pulse, refresh } = usePulse()
    const [data, setData] = useState(null)
    const [tab, setTab] = useState('activity')

    const reload = useCallback(() => {
        getFriends().then(setData).catch(() => setData({ friends: [], incoming: [], outgoing: [] }))
        refresh()
    }, [refresh])

    useEffect(() => { document.title = 'Friends · TV Library' }, [])
    useEffect(() => { reload() }, [reload])

    const incoming = data?.incoming?.length || 0
    const hasFriends = Boolean(data?.friends?.length)

    return (
        <div className="px-4 sm:px-8 lg:px-12 py-6 sm:py-10 pb-16">
            <Heading as="h1" size="page">Friends</Heading>

            <div className="mt-6"><WatchingNow watching={pulse?.watching} /></div>

            <ChoiceGroup
                variant="tabs"
                label="Show"
                className="lg:hidden mt-6"
                value={tab}
                onChange={setTab}
                options={[
                    { value: 'activity', label: 'Activity' },
                    { value: 'people', label: 'People', count: incoming || undefined },
                ]}
            />

            <div className="mt-6 grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
                <section aria-label="Activity" className={tab === 'activity' ? '' : 'hidden lg:block'}>
                    <h2 className="hidden lg:block mb-1 text-sm font-medium text-bone-dim">What your friends are up to</h2>
                    <Feed hasFriends={hasFriends} />
                </section>
                <aside className={'lg:sticky lg:top-6 rounded-2xl lg:bg-ink-800 lg:p-5 ' + (tab === 'people' ? '' : 'hidden lg:block')}>
                    <People data={data} onChanged={reload} />
                </aside>
            </div>
        </div>
    )
}
