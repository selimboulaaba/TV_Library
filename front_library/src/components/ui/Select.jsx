import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FiCheck, FiChevronDown } from 'react-icons/fi'
import usePopover, { panelClass, popoverRoot } from './usePopover'

const SIZES = {
    sm: 'h-9 pl-3 pr-2.5 text-sm rounded-lg gap-2',
    md: 'h-10 pl-3.5 pr-3 text-sm rounded-xl gap-2',
}

// Custom select: a button that opens a listbox. Keyboard: Enter/Space/arrows open,
// arrows move, Home/End jump, Enter selects, Escape closes, typing jumps to a match.
// options: [{ value, label, icon?: ReactNode, hint?: string }]
export default function Select({
    options, value, onChange, label, hideLabel = true, placeholder = 'Select', size = 'md',
    align = 'start', variant = 'field', className = '', buttonClassName = '', renderValue,
}) {
    const id = useId()
    const { open, setOpen, close, triggerRef, panelRef, panelStyle, ready } = usePopover({ align, matchWidth: true })
    const selectedIndex = options.findIndex(o => o.value === value)
    const [active, setActive] = useState(Math.max(selectedIndex, 0))
    const typed = useRef({ text: '', at: 0 })
    const selected = options[selectedIndex]

    useEffect(() => { if (open) setActive(Math.max(selectedIndex, 0)) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (open && ready) panelRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
    }, [active, open, ready, panelRef])
    useEffect(() => { if (open && ready) panelRef.current?.focus() }, [open, ready, panelRef])

    const choose = (i) => {
        const o = options[i]
        if (!o) return
        close()
        if (o.value !== value) onChange(o.value)
    }

    const onTriggerKey = (e) => {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); setOpen(true) }
    }

    const onListKey = (e) => {
        const last = options.length - 1
        if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, last)) }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)) }
        else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
        else if (e.key === 'End') { e.preventDefault(); setActive(last) }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active) }
        else if (e.key === 'Escape') { e.preventDefault(); close() }
        else if (e.key === 'Tab') close(false)
        else if (e.key.length === 1) {
            const now = Date.now()
            typed.current = { text: (now - typed.current.at > 700 ? '' : typed.current.text) + e.key.toLowerCase(), at: now }
            const i = options.findIndex(o => String(o.label).toLowerCase().startsWith(typed.current.text))
            if (i >= 0) setActive(i)
        }
    }

    const look = variant === 'field'
        ? 'bg-ink-800 border border-ink-600 hover:border-ink-500 aria-expanded:border-ring'
        : 'bg-transparent border border-transparent hover:bg-ink-800 aria-expanded:bg-ink-800'

    return (
        <div className={'min-w-0 ' + className}>
            {label && <span id={`${id}-label`} className={hideLabel ? 'sr-only' : 'block mb-1.5 text-sm font-medium text-bone-muted'}>{label}</span>}
            <button
                ref={triggerRef}
                type="button"
                role="combobox"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={open ? `${id}-list` : undefined}
                aria-labelledby={label ? `${id}-label ${id}-value` : undefined}
                onClick={() => setOpen(o => !o)}
                onKeyDown={onTriggerKey}
                className={
                    `w-full inline-flex items-center justify-between ${SIZES[size]} ${look} font-medium text-bone text-left ` +
                    'outline-none transition-[border-color,background-color] duration-150 ' + buttonClassName
                }
            >
                <span id={`${id}-value`} className="flex items-center gap-2 min-w-0 truncate">
                    {renderValue ? renderValue(selected) : (
                        <>
                            {selected?.icon}
                            <span className="truncate">{selected?.label ?? <span className="text-bone-dim">{placeholder}</span>}</span>
                        </>
                    )}
                </span>
                <FiChevronDown className={'w-4 h-4 shrink-0 text-bone-muted transition-transform duration-200 ease-out ' + (open ? 'rotate-180' : '')} aria-hidden="true" />
            </button>
            {open && createPortal(
                <ul
                    ref={panelRef}
                    id={`${id}-list`}
                    role="listbox"
                    tabIndex={-1}
                    aria-labelledby={label ? `${id}-label` : undefined}
                    aria-activedescendant={`${id}-opt-${active}`}
                    onKeyDown={onListKey}
                    className={panelClass + ' max-h-[min(22rem,60vh)] overflow-y-auto outline-none'}
                    style={panelStyle}
                >
                    {options.map((o, i) => {
                        const isSelected = o.value === value
                        return (
                            <li
                                key={String(o.value)}
                                id={`${id}-opt-${i}`}
                                data-index={i}
                                role="option"
                                aria-selected={isSelected}
                                onPointerMove={() => setActive(i)}
                                onClick={() => choose(i)}
                                className={
                                    'flex items-center gap-3 rounded-lg px-3 h-10 text-sm cursor-pointer select-none transition-colors ' +
                                    (i === active ? 'bg-veil/[0.08] text-bone' : 'text-bone-muted')
                                }
                            >
                                {o.icon && <span className="w-4 h-4 grid place-items-center shrink-0">{o.icon}</span>}
                                <span className={'flex-1 truncate ' + (isSelected ? 'text-bone font-medium' : '')}>{o.label}</span>
                                {o.hint != null && <span className="tnum text-[13px] text-bone-dim">{o.hint}</span>}
                                <FiCheck className={'w-4 h-4 shrink-0 text-accent ' + (isSelected ? '' : 'invisible')} aria-hidden="true" />
                            </li>
                        )
                    })}
                </ul>,
                popoverRoot()
            )}
        </div>
    )
}
