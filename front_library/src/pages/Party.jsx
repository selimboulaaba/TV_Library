import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { FiUsers, FiLock, FiWifiOff } from 'react-icons/fi'
import { useParty } from '../lib/party'
import Watch from './Watch'
import EmptyState from '../components/EmptyState'
import Button from '../components/ui/Button'

// /party/:partyId: the watch page, driven by a shared party.
export default function Party() {
    const { partyId } = useParams()
    const [params, setParams] = useSearchParams()
    const party = useParty(partyId)
    // Read once: the flag is cleared below, before the player has loaded.
    const [inviteOnOpen] = useState(() => params.get('invite') === '1')

    // Opened once from "Watch together"; don't reopen on refresh.
    useEffect(() => {
        if (inviteOnOpen) setParams({}, { replace: true })
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    const wrap = (children) => <div className="px-4 sm:px-8 lg:px-12 py-12">{children}</div>

    if (party.status === 'gone') {
        return wrap(<EmptyState icon={FiUsers} title="This party has ended" action={<Button to="/friends">See what friends are watching</Button>}>Everyone left, or it was more than two days ago.</EmptyState>)
    }
    if (party.status === 'forbidden') {
        return wrap(<EmptyState icon={FiLock} title="Can't join this party" action={<Button to="/friends">Back to friends</Button>}>{party.message || 'Only the host\'s friends and people they invite can join.'}</EmptyState>)
    }
    if (party.status === 'error') {
        return wrap(<EmptyState icon={FiWifiOff} title="Couldn't reach the party" action={<Button onClick={() => window.location.reload()}>Try again</Button>}>Check your connection. The app needs the API running to join a party.</EmptyState>)
    }
    if (!party.party) {
        return (
            <div className="px-4 sm:px-8 lg:px-12 py-5" aria-busy="true">
                <div className="skeleton h-12 w-72 rounded-xl mb-4" />
                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
                    <div className="skeleton aspect-video rounded-2xl" />
                    <div className="skeleton min-h-[420px] rounded-2xl" />
                </div>
            </div>
        )
    }
    return <Watch key={`${party.party.type}:${party.party.tmdbId}`} party={party} inviteOnOpen={inviteOnOpen} />
}
