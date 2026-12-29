import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { FiUsers, FiX } from 'react-icons/fi'
import { usePulse } from '../../lib/pulse'
import { img } from '../../lib/tmdb'
import { displayEpisode } from '../../lib/format'
import Avatar from '../ui/Avatar'
import Button, { IconButton } from '../ui/Button'

const DISMISSED = 'party.dismissed'
const readDismissed = () => { try { return JSON.parse(sessionStorage.getItem(DISMISSED) || '[]') } catch { return [] } }
const writeDismissed = (ids) => { try { sessionStorage.setItem(DISMISSED, JSON.stringify(ids.slice(-20))) } catch { /* private mode */ } }

// "Sam invited you to watch …" card, wherever you are in the app.
export default function PartyInvites() {
    const { pulse } = usePulse()
    const { pathname } = useLocation()
    const [dismissed, setDismissed] = useState(readDismissed)

    const invite = (pulse?.invites || []).find(i => !dismissed.includes(String(i.partyId)) && pathname !== `/party/${i.partyId}`)
    if (!invite) return null

    const dismiss = () => {
        const next = [...dismissed, String(invite.partyId)]
        setDismissed(next)
        writeDismissed(next)
    }
    const others = invite.members - 1

    return (
        <div
            role="dialog"
            aria-label="Watch party invitation"
            className="fixed z-50 right-4 left-4 sm:left-auto sm:w-[380px] bottom-[calc(76px+env(safe-area-inset-bottom))] lg:bottom-6 lg:right-6 rounded-2xl bg-raised shadow-[0_24px_48px_-12px_rgb(0_0_0/calc(0.7*var(--sh)))] border border-veil/[0.08] overflow-hidden enter"
        >
            <div className="relative flex gap-3 p-4">
                {invite.backdrop && <img src={img(invite.backdrop, 'w780')} alt="" className="absolute inset-0 w-full h-full object-cover opacity-15" />}
                <div className="relative w-14 shrink-0 aspect-[2/3] rounded-lg overflow-hidden bg-ink-700">
                    {invite.poster && <img src={img(invite.poster, 'w154')} alt="" className="w-full h-full object-cover" />}
                </div>
                <div className="relative flex-1 min-w-0">
                    <p className="flex items-center gap-2 text-[13px] text-bone-muted">
                        <Avatar seed={invite.host.avatarSeed} size="xs" />
                        <span className="truncate"><span className="font-semibold text-bone">{invite.host.username}</span> invited you{others > 0 ? ` · ${others} more watching` : ''}</span>
                    </p>
                    <p className="mt-1.5 text-[15px] font-semibold text-bone leading-snug line-clamp-2">{invite.title}</p>
                    {invite.season > 0 && <p className="text-[13px] text-bone-dim tnum">{displayEpisode(`S${invite.season}E${invite.episode}`)}</p>}
                    <div className="mt-3 flex gap-2">
                        <Button size="sm" variant="primary" icon={FiUsers} to={`/party/${invite.partyId}`} onClick={dismiss}>Join</Button>
                        <Button size="sm" variant="ghost" onClick={dismiss}>Not now</Button>
                    </div>
                </div>
                <IconButton icon={FiX} size="sm" label="Dismiss" onClick={dismiss} className="relative -mr-1 -mt-1 self-start" />
            </div>
        </div>
    )
}
