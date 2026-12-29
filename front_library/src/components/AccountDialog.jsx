import { useEffect, useRef, useState } from 'react'
import { FiX } from 'react-icons/fi'
import { updateAccount } from '../lib/api'
import { signIn, useCurrentUser } from '../lib/auth'
import { notify } from '../lib/notify'
import Button, { IconButton } from './ui/Button'
import Heading from './ui/Heading'
import TextField from './ui/TextField'

const EMPTY = { username: '', currentPassword: '', newPassword: '', confirm: '' }

// Change your username and/or password. Leave the new password empty to keep
// the one you have. Either change asks for your current password.
export default function AccountDialog({ open, onClose }) {
    const ref = useRef(null)
    const user = useCurrentUser()
    const [form, setForm] = useState(EMPTY)
    const [errors, setErrors] = useState({})
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        const el = ref.current
        if (!el) return
        if (open && !el.open) { setForm({ ...EMPTY, username: user.username }); setErrors({}); el.showModal() }
        if (!open && el.open) el.close()
    }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

    const set = (key) => (e) => { setForm(f => ({ ...f, [key]: e.target.value })); setErrors(er => ({ ...er, [key]: null, form: null })) }

    const username = form.username.trim()
    const changesName = username !== user.username
    const changesPassword = form.newPassword.length > 0
    const canSave = (changesName || changesPassword) && form.currentPassword && !saving

    const submit = async (e) => {
        e.preventDefault()
        const next = {}
        if (changesName && username.length < 3) next.username = 'Username needs at least 3 characters'
        if (changesPassword && form.newPassword.length < 6) next.newPassword = 'Password needs at least 6 characters'
        if (changesPassword && form.confirm !== form.newPassword) next.confirm = "The two passwords don't match"
        if (Object.keys(next).length) { setErrors(next); return }

        setSaving(true)
        const res = await updateAccount({
            currentPassword: form.currentPassword,
            ...(changesName ? { username } : {}),
            ...(changesPassword ? { newPassword: form.newPassword } : {}),
        }).catch(() => null)
        setSaving(false)
        if (!res?.success) {
            setErrors({ [res?.field || 'form']: res?.message || "Couldn't save. Check your connection and try again." })
            return
        }
        signIn(res.data)
        notify(changesName && changesPassword ? 'Username and password updated' : changesName ? `You're now ${res.data.username}` : 'Password updated')
        onClose()
    }

    return (
        <dialog
            ref={ref}
            onClose={onClose}
            onClick={(e) => { if (e.target === ref.current) onClose() }}
            className="w-[min(440px,calc(100vw-24px))] max-w-none p-0 rounded-2xl bg-raised text-bone shadow-2xl backdrop:bg-black/70"
            aria-labelledby="account-heading"
        >
            <form onSubmit={submit} className="p-5 flex flex-col gap-4" noValidate>
                <div className="flex items-start justify-between gap-3">
                    <Heading as="h2" size="card" id="account-heading">Account</Heading>
                    <IconButton icon={FiX} label="Close" size="sm" onClick={onClose} className="-mr-1 -mt-1" />
                </div>

                <TextField label="Username" value={form.username} onChange={set('username')} error={errors.username} autoComplete="username" maxLength={40} />
                <TextField
                    label="New password"
                    type="password"
                    value={form.newPassword}
                    onChange={set('newPassword')}
                    error={errors.newPassword}
                    hint="Leave empty to keep your current password"
                    autoComplete="new-password"
                />
                {changesPassword && (
                    <TextField label="Repeat new password" type="password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} autoComplete="new-password" />
                )}
                <div className="pt-4 border-t border-veil/[0.06]">
                    <TextField
                        label="Current password"
                        type="password"
                        value={form.currentPassword}
                        onChange={set('currentPassword')}
                        error={errors.currentPassword}
                        hint="Needed to save any change"
                        autoComplete="current-password"
                    />
                </div>

                {errors.form && <p className="text-[13px] text-danger" role="alert">{errors.form}</p>}

                <div className="flex justify-end gap-2">
                    <Button variant="ghost" onClick={onClose}>Cancel</Button>
                    <Button type="submit" variant="primary" disabled={!canSave} loading={saving}>Save</Button>
                </div>
            </form>
        </dialog>
    )
}
