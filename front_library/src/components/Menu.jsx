import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import usePopover, { panelClass, popoverRoot } from './ui/usePopover'
import Pressable from './ui/Pressable'

// Action menu opened from any trigger. The trigger is rendered by the caller
// via a render prop so it can be any button style.
export default function Menu({ trigger, children, align = 'end', label }) {
    const { open, setOpen, close, triggerRef, panelRef, panelStyle, ready } = usePopover({ align })

    useEffect(() => {
        if (open && ready) panelRef.current?.querySelector('[role="menuitem"]:not(:disabled)')?.focus()
    }, [open, ready, panelRef])

    const onKeyDown = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); close() }
        else if (e.key === 'Tab') close(false)
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
            e.preventDefault()
            const items = [...panelRef.current.querySelectorAll('[role="menuitem"]:not(:disabled)')]
            const i = items.indexOf(document.activeElement)
            const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
            items[next]?.focus()
        }
    }

    return (
        <>
            {trigger({
                ref: triggerRef,
                'aria-haspopup': 'menu',
                'aria-expanded': open,
                label,
                onClick: (e) => { e.preventDefault(); e.stopPropagation(); setOpen(o => !o) },
            })}
            {open && createPortal(
                <div
                    ref={panelRef}
                    role="menu"
                    aria-label={label}
                    onKeyDown={onKeyDown}
                    onClick={(e) => e.stopPropagation()}
                    className={panelClass + ' min-w-[13rem]'}
                    style={panelStyle}
                >
                    {typeof children === 'function' ? children({ close }) : children}
                </div>,
                popoverRoot()
            )}
        </>
    )
}

export function MenuItem({ icon: Icon, children, onSelect, close, checked, tone, disabled }) {
    return (
        <Pressable
            role="menuitem"
            disabled={disabled}
            onClick={() => { close?.(); onSelect?.() }}
            className={
                'w-full flex items-center gap-3 rounded-lg px-3 h-10 text-sm text-left outline-none transition-colors disabled:opacity-40 ' +
                (tone === 'danger' ? 'text-danger hover:bg-danger/10 focus:bg-danger/10' : 'text-bone hover:bg-veil/[0.07] focus:bg-veil/[0.07]')
            }
        >
            {Icon && <span className="w-4 h-4 grid place-items-center shrink-0">{typeof Icon === 'function' ? <Icon className="w-4 h-4" /> : Icon}</span>}
            <span className="flex-1">{children}</span>
            {checked && <span className="w-1.5 h-1.5 rounded-full bg-marquee" aria-label="current" />}
        </Pressable>
    )
}

export function MenuLabel({ children }) {
    return <p className="px-3 pt-1.5 pb-1 text-xs text-bone-dim">{children}</p>
}

export function MenuDivider() {
    return <div className="my-1 h-px bg-veil/[0.06]" role="separator" />
}
