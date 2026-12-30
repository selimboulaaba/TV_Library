import { useRef } from 'react'

// One accessible single-choice control in three looks:
//  segmented — joined buttons in a track (type filter, grid/list)
//  chips     — separate pills that wrap (status picker, discover type)
//  tabs      — underlined tabs with counts (library status)
// options: [{ value, label?, icon?: ReactNode, after?: ReactNode | (on) => ReactNode, count?, aria? }]
// `after` sits behind the label (status badges); as a function it can restyle for the selected look.
// Arrow keys move the selection, as native radio groups do. `disabled` shows
// the choice without letting it change.
export default function ChoiceGroup({ options, value, onChange, label, variant = 'segmented', size = 'md', disabled = false, className = '' }) {
    const ref = useRef(null)
    const role = variant === 'tabs' ? 'tablist' : 'radiogroup'
    const itemRole = variant === 'tabs' ? 'tab' : 'radio'
    const index = Math.max(options.findIndex(o => o.value === value), 0)

    const onKeyDown = (e) => {
        const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
        if (disabled || (!(e.key in keys) && e.key !== 'Home' && e.key !== 'End')) return
        e.preventDefault()
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : (index + keys[e.key] + options.length) % options.length
        onChange(options[next].value)
        ref.current?.querySelectorAll(`[role="${itemRole}"]`)[next]?.focus()
    }

    const styles = {
        segmented: {
            group: 'inline-flex p-1 rounded-xl bg-ink-800 border border-ink-600 ' + (size === 'sm' ? 'h-9' : 'h-10'),
            item: 'inline-flex items-center justify-center gap-1.5 px-3 rounded-lg text-sm font-medium transition-colors',
            on: 'bg-ink-600 text-bone',
            off: 'text-bone-muted hover:text-bone',
        },
        chips: {
            group: 'flex flex-wrap gap-2',
            item: 'inline-flex items-center gap-2 px-3.5 rounded-xl text-sm font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.97] ' + (size === 'sm' ? 'h-9' : 'h-10'),
            on: 'bg-bone text-ink',
            off: 'bg-veil/[0.06] text-bone-muted hover:text-bone hover:bg-veil/[0.1]',
        },
        tabs: {
            group: 'flex gap-1 min-w-max border-b border-veil/[0.06]',
            item: 'relative flex items-center gap-2 h-11 px-3 text-[15px] font-medium transition-colors',
            on: 'text-bone',
            off: 'text-bone-muted hover:text-bone',
        },
    }[variant]

    return (
        <div ref={ref} role={role} aria-label={label} aria-disabled={disabled || undefined} onKeyDown={onKeyDown} className={styles.group + ' ' + (disabled ? 'opacity-60 ' : '') + className}>
            {options.map((o, i) => {
                const on = o.value === value
                return (
                    <button
                        key={String(o.value)}
                        type="button"
                        role={itemRole}
                        aria-checked={variant === 'tabs' ? undefined : on}
                        aria-selected={variant === 'tabs' ? on : undefined}
                        aria-label={o.aria}
                        title={o.aria}
                        tabIndex={i === index ? 0 : -1}
                        disabled={disabled}
                        onClick={() => onChange(o.value)}
                        className={styles.item + ' ' + (on ? styles.on : styles.off) + (disabled ? ' pointer-events-none' : '')}
                    >
                        {o.icon}
                        {o.label}
                        {typeof o.after === 'function' ? o.after(on) : o.after}
                        {o.count != null && <span className={'tnum text-[13px] ' + (on && variant === 'chips' ? 'opacity-70' : 'text-bone-dim')}>{o.count}</span>}
                        {variant === 'tabs' && (
                            <span className={'absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-marquee transition-opacity ' + (on ? 'opacity-100' : 'opacity-0')} />
                        )}
                    </button>
                )
            })}
        </div>
    )
}
