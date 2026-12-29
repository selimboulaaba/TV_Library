import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { FiChevronUp, FiLogOut, FiRefreshCw, FiSettings } from 'react-icons/fi'
import Avatar from './ui/Avatar'
import Button from './ui/Button'
import AccountDialog from './AccountDialog'
import usePopover, { panelClass } from './ui/usePopover'
import { saveAvatar } from '../lib/api'
import { setAvatarSeed, signOut, useCurrentUser } from '../lib/auth'
import { notify, notifyError } from '../lib/notify'

const randomSeed = () => Math.random().toString(36).slice(2, 10)
const freshOptions = () => Array.from({ length: 7 }, randomSeed)

// The user's avatar, name and account actions. Opens a picker with the current
// avatar plus seven freshly generated ones; Shuffle deals seven more.
export default function ProfileMenu({ variant = 'rail' }) {
    const user = useCurrentUser()
    const navigate = useNavigate()
    const { open, setOpen, close, triggerRef, panelRef, panelStyle, ready } = usePopover({ align: variant === 'rail' ? 'start' : 'end' })
    const [options, setOptions] = useState(freshOptions)
    const [saving, setSaving] = useState(null)
    const [accountOpen, setAccountOpen] = useState(false)

    useEffect(() => { if (open) setOptions(freshOptions()) }, [open])
    useEffect(() => { if (open && ready) panelRef.current?.querySelector('[aria-checked="true"]')?.focus() }, [open, ready, panelRef])

    const choose = async (seed) => {
        if (seed === user.avatarSeed) return
        const previous = user.avatarSeed
        setAvatarSeed(seed)
        setSaving(seed)
        const res = await saveAvatar(seed).catch(() => null)
        setSaving(null)
        if (!res?.success) { setAvatarSeed(previous); notifyError('Your avatar could not be saved. Try again.'); return }
        notify('New avatar saved')
    }

    const handleSignOut = () => {
        close(false)
        signOut()
        navigate('/login', { replace: true })
    }

    const onKeyDown = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close() }
        if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return
        const items = [...panelRef.current.querySelectorAll('[role="radio"]')]
        const i = items.indexOf(document.activeElement)
        if (i < 0) return
        e.preventDefault()
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[e.key]
        items[(i + step + items.length) % items.length]?.focus()
    }

    const seeds = [user.avatarSeed, ...options]

    return (
        <>
            {variant === 'rail' ? (
                <button
                    ref={triggerRef}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    onClick={() => setOpen(o => !o)}
                    className="w-full flex items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-veil/[0.05] aria-expanded:bg-veil/[0.06]"
                >
                    <Avatar seed={user.avatarSeed} size="md" />
                    <span className="flex-1 min-w-0">
                        <span className="block truncate text-sm font-medium text-bone">{user.username || 'Signed in'}</span>
                        <span className="block text-[12px] text-bone-dim">Profile</span>
                    </span>
                    <FiChevronUp className={'w-4 h-4 text-bone-muted transition-transform duration-200 ' + (open ? '' : 'rotate-180')} aria-hidden="true" />
                </button>
            ) : (
                <button
                    ref={triggerRef}
                    type="button"
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-label="Profile"
                    onClick={() => setOpen(o => !o)}
                    className="grid place-items-center w-10 h-10 rounded-full transition-transform duration-150 active:scale-95"
                >
                    <Avatar seed={user.avatarSeed} size="sm" />
                </button>
            )}

            {open && createPortal(
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-label="Profile"
                    onKeyDown={onKeyDown}
                    className={panelClass + ' w-[18.5rem] p-4'}
                    style={panelStyle}
                >
                    <div className="flex items-center gap-3">
                        <Avatar seed={user.avatarSeed} size="lg" />
                        <div className="min-w-0">
                            <p className="truncate font-semibold text-bone">{user.username || 'Signed in'}</p>
                            <p className="text-[13px] text-bone-dim">Pick a new avatar</p>
                        </div>
                    </div>

                    <div role="radiogroup" aria-label="Avatar" className="mt-4 grid grid-cols-4 gap-2.5">
                        {seeds.map((seed, i) => {
                            const current = seed === user.avatarSeed
                            return (
                                <button
                                    key={seed + i}
                                    type="button"
                                    role="radio"
                                    aria-checked={current}
                                    aria-label={current ? 'Current avatar' : `Avatar option ${i}`}
                                    tabIndex={current ? 0 : -1}
                                    onClick={() => choose(seed)}
                                    className={
                                        'relative rounded-full transition-[transform,box-shadow] duration-150 ease-out active:scale-95 hover:scale-[1.06] ' +
                                        (current ? 'ring-2 ring-ring ring-offset-2 ring-offset-raised' : '')
                                    }
                                >
                                    <Avatar seed={seed} size="lg" className={saving === seed ? 'opacity-60' : ''} />
                                </button>
                            )
                        })}
                    </div>

                    <div className="mt-3 flex justify-end">
                        <Button variant="ghost" size="sm" icon={FiRefreshCw} className="-mr-2" onClick={() => setOptions(freshOptions())}>Shuffle</Button>
                    </div>

                    {/* Account actions, one per row so long labels never collide. */}
                    <div className="mt-2 -mx-2 flex flex-col gap-0.5 border-t border-veil/[0.06] pt-2">
                        <Button variant="ghost" size="sm" block icon={FiSettings} className="!justify-start" onClick={() => { close(false); setAccountOpen(true) }}>Username and password</Button>
                        <Button variant="danger" size="sm" block icon={FiLogOut} className="!justify-start" onClick={handleSignOut}>Sign out</Button>
                    </div>
                </div>,
                document.body
            )}
            <AccountDialog open={accountOpen} onClose={() => setAccountOpen(false)} />
        </>
    )
}
