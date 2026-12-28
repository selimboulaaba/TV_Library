import { forwardRef } from 'react'
import { Link } from 'react-router-dom'
import { FiLoader } from 'react-icons/fi'

const VARIANTS = {
    primary: 'bg-marquee text-marquee-ink hover:bg-marquee-hover',
    secondary: 'bg-veil/10 text-bone hover:bg-veil/[0.16]',
    ghost: 'text-bone-muted hover:text-bone hover:bg-veil/[0.06]',
    danger: 'text-danger hover:bg-danger/10',
    overlay: 'bg-ink/60 backdrop-blur text-bone hover:bg-ink/80',
    link: 'text-accent hover:underline underline-offset-4 active:scale-100',
    quietLink: 'text-bone underline decoration-veil/30 underline-offset-4 hover:decoration-bone active:scale-100',
}

const SIZES = {
    sm: 'h-9 px-3 text-sm rounded-lg gap-1.5',
    md: 'h-11 px-4 text-[15px] rounded-xl gap-2',
    lg: 'h-12 px-5 text-[15px] rounded-xl gap-2',
    inline: 'h-auto px-0 text-sm gap-1.5 rounded',
}

const ICON_SIZES = { sm: 'w-4 h-4', md: 'w-[18px] h-[18px]', lg: 'w-[18px] h-[18px]', inline: 'w-3.5 h-3.5' }

const base =
    'inline-flex items-center justify-center whitespace-nowrap font-semibold select-none ' +
    'transition-[transform,background-color,color,opacity] duration-150 ease-out active:scale-[0.97] ' +
    'disabled:opacity-50 disabled:pointer-events-none'

// One button for the whole app. Pass `to` for an in-app link, `href` for an
// external one; otherwise it renders a <button>.
const Button = forwardRef(function Button(
    { variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, loading, block, to, href, className = '', children, type = 'button', ...props },
    ref
) {
    const cls = `${base} ${VARIANTS[variant]} ${SIZES[size]} ${block ? 'w-full' : ''} ${className}`
    const iconCls = ICON_SIZES[size]
    const content = (
        <>
            {loading ? <FiLoader className={iconCls + ' animate-spin'} aria-hidden="true" /> : Icon && <Icon className={iconCls} aria-hidden="true" />}
            {children}
            {IconRight && <IconRight className={iconCls} aria-hidden="true" />}
        </>
    )
    if (to) return <Link ref={ref} to={to} className={cls} {...props}>{content}</Link>
    if (href) return <a ref={ref} href={href} className={cls} target="_blank" rel="noopener noreferrer" {...props}>{content}</a>
    return <button ref={ref} type={type} className={cls} disabled={props.disabled || loading} aria-busy={loading || undefined} {...props}>{content}</button>
})

export default Button

const ICON_BUTTON_SIZES = { sm: 'w-8 h-8', md: 'w-10 h-10', lg: 'w-12 h-12' }
const ICON_BUTTON_VARIANTS = {
    ghost: 'text-bone-muted hover:text-bone hover:bg-veil/[0.08]',
    soft: 'bg-veil/10 text-bone hover:bg-veil/[0.16]',
    scrim: 'bg-scrim/70 backdrop-blur text-on-scrim hover:bg-scrim/90',
    primary: 'bg-marquee text-marquee-ink hover:bg-marquee-hover',
}

// Icon-only button. `label` is required: it becomes the accessible name and tooltip.
export const IconButton = forwardRef(function IconButton(
    { icon: Icon, label, size = 'md', variant = 'ghost', className = '', type = 'button', to, ...props },
    ref
) {
    const cls =
        'inline-flex items-center justify-center shrink-0 rounded-full transition-[transform,background-color,color,opacity] duration-150 ease-out active:scale-[0.94] ' +
        'disabled:opacity-30 disabled:pointer-events-none ' +
        `${ICON_BUTTON_SIZES[size]} ${ICON_BUTTON_VARIANTS[variant]} ${className}`
    const icon = <Icon className={size === 'sm' ? 'w-4 h-4' : 'w-[18px] h-[18px]'} aria-hidden="true" />
    if (to) return <Link ref={ref} to={to} aria-label={label} title={label} className={cls} {...props}>{icon}</Link>
    return (
        <button ref={ref} type={type} aria-label={label} title={label} className={cls} {...props}>
            {icon}
        </button>
    )
})
