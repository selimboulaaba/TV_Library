import { useEffect, useRef, useState } from 'react'
import { FiCheck, FiX } from 'react-icons/fi'
import { getFriends } from '../../lib/social'
import { notify } from '../../lib/notify'
import Avatar from '../ui/Avatar'
import Button, { IconButton } from '../ui/Button'
import Heading from '../ui/Heading'

// Pick friends to invite; they get a card with a Join button wherever they
// are in the app.
export default function InviteDialog({ open, onClose, party }) {
    const ref = useRef(null)
    const [friends, setFriends] = useState(null)
    const [picked, setPicked] = useState(() => new Set())
    const [sending, setSending] = useState(false)

    useEffect(() => {
        const el = ref.current
        if (!el) return
        if (open && !el.open) el.showModal()
        if (!open && el.open) el.close()
        if (open) {
            setPicked(new Set())
            getFriends().then(d => setFriends(d.friends)).catch(() => setFriends([]))
        }
    }, [open])

    const here = new Set(party.members.map(m => String(m.userId)))
    const toggle = (id) => setPicked(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

    const send = async () => {
        setSending(true)
        const ok = await party.invite([...picked])
        setSending(false)
        if (ok) { notify(picked.size === 1 ? 'Invite sent' : `${picked.size} invites sent`); onClose() }
    }

    return (
        <dialog
            ref={ref}
            onClose={onClose}
            onClick={(e) => { if (e.target === ref.current) onClose() }}
            className="w-[min(440px,calc(100vw-24px))] max-w-none p-0 rounded-2xl bg-raised text-bone shadow-2xl backdrop:bg-black/70"
            aria-labelledby="invite-heading"
        >
            <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                    <Heading as="h2" size="card" id="invite-heading">Invite friends</Heading>
                    <IconButton icon={FiX} label="Close" size="sm" onClick={onClose} className="-mr-1 -mt-1" />
                </div>
                <p className="mt-1 text-sm text-bone-muted">They'll see an invitation to join you in {party.party?.title}.</p>

                <ul className="mt-4 max-h-[50svh] overflow-y-auto -mx-2">
                    {!friends && [0, 1, 2].map(i => <li key={i} className="skeleton h-12 rounded-xl mx-2 my-1" />)}
                    {friends?.length === 0 && <li className="px-2 py-4 text-sm text-bone-dim">Add friends from the Friends page first.</li>}
                    {friends?.map(f => {
                        const id = String(f._id)
                        const isHere = here.has(id)
                        const on = picked.has(id)
                        return (
                            <li key={id}>
                                <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={on}
                                    disabled={isHere}
                                    onClick={() => toggle(id)}
                                    className="w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left hover:bg-veil/[0.05] disabled:opacity-50 disabled:hover:bg-transparent"
                                >
                                    <Avatar seed={f.avatarSeed} size="md" />
                                    <span className="flex-1 min-w-0">
                                        <span className="block text-[15px] font-medium truncate">{f.username}</span>
                                        <span className="block text-[13px] text-bone-dim truncate">{isHere ? 'Already here' : f.now ? `Watching ${f.now.title}` : ' '}</span>
                                    </span>
                                    <span className={'grid place-items-center w-6 h-6 rounded-md border ' + (on ? 'bg-marquee border-marquee text-marquee-ink' : 'border-ink-500')}>
                                        {on && <FiCheck className="w-4 h-4" aria-hidden="true" />}
                                    </span>
                                </button>
                            </li>
                        )
                    })}
                </ul>

                <div className="mt-5 flex justify-end gap-2">
                    <Button variant="ghost" onClick={onClose}>Not now</Button>
                    <Button variant="primary" disabled={!picked.size} loading={sending} onClick={send}>
                        {picked.size > 1 ? `Invite ${picked.size}` : 'Invite'}
                    </Button>
                </div>
            </div>
        </dialog>
    )
}
