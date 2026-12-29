import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

// Shared behaviour for anything that opens from a trigger: placement below or
// above (whichever fits), or beside it with side 'right' (bottom edges lined
// up, for triggers at the foot of a sidebar), width matching, outside-click /
// Escape / scroll close.
// Panels render in a portal so scrolling rows never clip them.
export default function usePopover({ align = 'start', side = 'vertical', matchWidth = false, gap = 6 } = {}) {
    const [open, setOpen] = useState(false)
    const [pos, setPos] = useState(null)
    const triggerRef = useRef(null)
    const panelRef = useRef(null)

    const close = useCallback((focusTrigger = true) => {
        setOpen(false)
        setPos(null)
        if (focusTrigger) triggerRef.current?.focus()
    }, [])

    const toggle = useCallback(() => setOpen(o => !o), [])

    useLayoutEffect(() => {
        if (!open || !triggerRef.current || !panelRef.current) return
        const t = triggerRef.current.getBoundingClientRect()
        if (matchWidth) panelRef.current.style.minWidth = `${t.width}px`
        const p = panelRef.current.getBoundingClientRect()
        if (side === 'right') {
            const top = Math.max(8, Math.min(t.bottom - p.height, window.innerHeight - p.height - 8))
            setPos({ top, left: t.right + gap, origin: 'left bottom' })
            return
        }
        const below = t.bottom + gap + p.height < window.innerHeight || t.top < p.height
        const top = below ? t.bottom + gap : t.top - gap - p.height
        let left = align === 'end' ? t.right - p.width : t.left
        left = Math.max(8, Math.min(left, window.innerWidth - p.width - 8))
        setPos({ top, left, origin: `${align === 'end' ? 'right' : 'left'} ${below ? 'top' : 'bottom'}` })
    }, [open, align, side, matchWidth, gap])

    useEffect(() => {
        if (!open) return
        const onDown = (e) => {
            if (!panelRef.current?.contains(e.target) && !triggerRef.current?.contains(e.target)) close(false)
        }
        const onScroll = (e) => { if (!panelRef.current?.contains(e.target)) close(false) }
        document.addEventListener('pointerdown', onDown)
        window.addEventListener('resize', onScroll)
        window.addEventListener('scroll', onScroll, true)
        return () => {
            document.removeEventListener('pointerdown', onDown)
            window.removeEventListener('resize', onScroll)
            window.removeEventListener('scroll', onScroll, true)
        }
    }, [open, close])

    const panelStyle = {
        top: pos?.top ?? -9999,
        left: pos?.left ?? -9999,
        transformOrigin: pos?.origin,
        visibility: pos ? 'visible' : 'hidden',
    }

    return { open, setOpen, toggle, close, triggerRef, panelRef, panelStyle, ready: Boolean(pos) }
}

export const panelClass =
    'menu-pop fixed z-[70] rounded-xl bg-raised p-1.5 shadow-[0_16px_40px_-12px_rgb(0_0_0/calc(0.7*var(--sh)))] ring-1 ring-veil/[0.08]'

// Where popover panels portal to. A fullscreen element hides everything
// outside it, so panels opened in fullscreen go inside it instead.
export const popoverRoot = () => document.fullscreenElement || document.body
