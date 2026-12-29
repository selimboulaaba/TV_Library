import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { FiChevronRight, FiLoader, FiLogOut, FiPower, FiRefreshCw, FiSettings } from 'react-icons/fi'
import Avatar from './ui/Avatar'
import Button from './ui/Button'
import Pressable from './ui/Pressable'
import AccountDialog from './AccountDialog'
import usePopover, { panelClass, popoverRoot } from './ui/usePopover'
import { isLocalApp, quitApp, saveAvatar } from '../lib/api'
import { setAvatarSeed, signOut, useCurrentUser } from '../lib/auth'
import { notify, notifyError } from '../lib/notify'

// One row of the panel's action list, styled like the app's other menus.
function Action({ icon: Icon, tone, spin, children, ...props }) {
    return (
        <Pressable
            className={
                'w-full flex items-center gap-3 rounded-lg px-2.5 h-10 text-sm text-left outline-none transition-colors disabled:opacity-60 ' +
                (tone === 'danger' ? 'text-danger hover:bg-danger/10 focus-visible:bg-danger/10' : 'text-bone hover:bg-veil/[0.07] focus-visible:bg-veil/[0.07]')
            }
            {...props}
        >
            <Icon className={'w-4 h-4 shrink-0 ' + (spin ? 'animate-spin' : tone === 'danger' ? '' : 'text-bone-muted')} aria-hidden="true" />
            <span className="flex-1 truncate">{children}</span>
        </Pressable>
    )
}

const randomSeed = () => Math.random().toString(36).slice(2, 10)
const freshOptions = () => Array.from({ length: 7 }, randomSeed)

// The user's avatar, name and account actions. Opens a picker with the current
// avatar plus seven freshly generated ones; Shuffle deals seven more.
export default function ProfileMenu({ variant = 'rail' }) {
    const user = useCurrentUser()
    const navigate = useNavigate()
    const { open, setOpen, close, triggerRef, panelRef, panelStyle, ready } = usePopover(variant === 'rail' ? { side: 'right', gap: 24 } : { align: 'end', gap: 8 })
    const [options, setOptions] = useState(freshOptions)
    const [saving, setSaving] = useState(null)
    const [accountOpen, setAccountOpen] = useState(false)
    const [quitting, setQuitting] = useState(false)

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

    // The window closes itself a moment later. If it's still here after 10 s,
    // the shutdown didn't happen: say so instead of spinning forever.
    const handleQuit = async () => {
        setQuitting(true)
        const res = await quitApp().catch(() => null)
        const fail = () => { setQuitting(false); notifyError('TV Library could not be closed. Try again.') }
        if (!res?.success) fail()
        else setTimeout(fail, 10000)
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
    const rail = variant === 'rail'

    return (
        <>
            {rail ? (
                <Pressable
                    ref={triggerRef}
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
                    {/* Points the way the panel opens. */}
                    <FiChevronRight className={'w-4 h-4 text-bone-muted transition-transform duration-200 ' + (open ? 'translate-x-0.5' : '')} aria-hidden="true" />
                </Pressable>
            ) : (
                <Pressable
                    ref={triggerRef}
                    aria-haspopup="dialog"
                    aria-expanded={open}
                    aria-label="Profile"
                    onClick={() => setOpen(o => !o)}
                    className="grid place-items-center w-10 h-10 rounded-full transition-transform duration-150 active:scale-95"
                >
                    <Avatar seed={user.avatarSeed} size="sm" />
                </Pressable>
            )}

            {open && createPortal(
                <div
                    ref={panelRef}
                    role="dialog"
                    aria-label="Profile"
                    onKeyDown={onKeyDown}
                    // From the rail it opens just past the rail's edge, level with the
                    // trigger; in the phone bar it drops from the avatar.
                    className={panelClass + ' w-[17.5rem]'}
                    style={panelStyle}
                >
                    {/* The rail trigger already shows who's signed in; the phone one is just a face. */}
                    {!rail && (
                        <div className="flex items-center gap-3 px-2.5 pt-2 pb-3 mb-1.5 border-b border-veil/[0.06]">
                            <Avatar seed={user.avatarSeed} size="md" />
                            <p className="min-w-0 truncate font-semibold text-bone">{user.username || 'Signed in'}</p>
                        </div>
                    )}

                    <div className="flex items-center justify-between pl-2.5 pr-0.5">
                        <h2 className="text-[13px] text-bone-dim">Avatar</h2>
                        <Button variant="ghost" size="sm" icon={FiRefreshCw} className="!h-8 !px-2 !text-[13px]" onClick={() => setOptions(freshOptions())}>Shuffle</Button>
                    </div>

                    <div role="radiogroup" aria-label="Avatar" className="grid grid-cols-4 gap-2 px-2 pt-1 pb-2.5">
                        {seeds.map((seed, i) => {
                            const current = seed === user.avatarSeed
                            return (
                                <Pressable
                                    key={seed + i}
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
                                    <Avatar seed={seed} className={'!w-full !h-auto aspect-square ' + (saving === seed ? 'opacity-60' : '')} />
                                </Pressable>
                            )
                        })}
                    </div>

                    <div className="flex flex-col border-t border-veil/[0.06] pt-1.5">
                        <Action icon={FiSettings} onClick={() => { close(false); setAccountOpen(true) }}>Username and password</Action>
                        {isLocalApp && (
                            <Action icon={quitting ? FiLoader : FiPower} spin={quitting} disabled={quitting} onClick={handleQuit}>{quitting ? 'Closing…' : 'Quit TV Library'}</Action>
                        )}
                        <Action icon={FiLogOut} tone="danger" onClick={handleSignOut}>Sign out</Action>
                    </div>
                </div>,
                popoverRoot()
            )}
            <AccountDialog open={accountOpen} onClose={() => setAccountOpen(false)} />
        </>
    )
}
