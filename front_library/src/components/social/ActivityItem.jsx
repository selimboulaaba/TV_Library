import { Link } from 'react-router-dom'
import { FiUsers } from 'react-icons/fi'
import Avatar from '../ui/Avatar'
import Button from '../ui/Button'
import { img } from '../../lib/tmdb'
import { StatusMark, STATUS } from '../../lib/status'
import { displayEpisode, relativeTime } from '../../lib/format'

const STATUS_VERB = {
    WATCHING: 'started watching',
    COMPLETED: 'finished',
    DROPPED: 'dropped',
    WAITING: 'is waiting for more of',
    TO_WATCH: 'wants to watch',
}

// "watched S01 · E03 to S01 · E06 of", "finished", "added … to To watch"
function sentence(item) {
    switch (item.kind) {
        case 'added': return { before: 'added', after: <>to <span className="text-bone">{STATUS[item.status]?.label || 'their library'}</span></> }
        case 'status': return { before: STATUS_VERB[item.status] || 'updated' }
        case 'progress': return {
            before: <>watched <span className="text-bone tnum">{item.fromAt && item.fromAt !== item.pauseAt ? `${displayEpisode(item.fromAt)} to ${displayEpisode(item.pauseAt)}` : displayEpisode(item.pauseAt)}</span> of</>,
        }
        case 'party': return { before: 'started a watch party for', after: item.pauseAt ? <span className="tnum">· {displayEpisode(item.pauseAt)}</span> : null }
        default: return { before: 'updated' }
    }
}

// A party is worth joining for a few hours after it starts; the party page
// says so if it has already ended.
const isFresh = (item) => item.kind === 'party' && item.partyId && Date.now() - new Date(item.createdAt).getTime() < 6 * 3600 * 1000

// One line of a friend's activity: who, what, which title, when.
export default function ActivityItem({ item, showUser = true }) {
    const { before, after } = sentence(item)
    const titleLink = `/${item.type}/${item.tmdbId}`
    const icon = item.kind === 'party'
        ? <FiUsers className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
        : <StatusMark status={item.kind === 'progress' ? 'WATCHING' : item.status} size={14} />

    return (
        <li className="flex gap-3 py-3.5 border-b border-veil/[0.05] last:border-b-0">
            {showUser && item.user && (
                <Link to={`/friends/${item.user._id}`} className="shrink-0 rounded-full" aria-label={item.user.username}>
                    <Avatar seed={item.user.avatarSeed} size="md" />
                </Link>
            )}
            <div className="flex-1 min-w-0">
                <p className="text-[15px] leading-snug text-bone-muted">
                    {showUser && item.user && <Link to={`/friends/${item.user._id}`} className="font-semibold text-bone hover:underline underline-offset-4">{item.user.username}</Link>}{' '}
                    {before}{' '}
                    <Link to={titleLink} className="font-semibold text-bone hover:underline underline-offset-4">{item.title}</Link>
                    {after && <> {after}</>}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-[13px] text-bone-dim">
                    {icon}
                    <span>{relativeTime(item.updatedAt || item.createdAt)}</span>
                </p>
                {isFresh(item) && (
                    <Button size="sm" variant="primary" icon={FiUsers} className="mt-2.5" to={`/party/${item.partyId}`}>Join the party</Button>
                )}
            </div>
            <Link to={titleLink} className="shrink-0 w-11 aspect-[2/3] rounded-md overflow-hidden bg-ink-700" tabIndex={-1} aria-hidden="true">
                {item.poster && <img src={img(item.poster, 'w92')} alt="" loading="lazy" className="w-full h-full object-cover" />}
            </Link>
        </li>
    )
}
