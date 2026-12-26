// Display headings in League Gothic. Sizes are fixed steps so every page
// reads the same; `.display` carries the descender-safe padding.
const SIZES = {
    hero: 'text-[52px] sm:text-[72px] lg:text-[88px]',
    page: 'text-[52px] sm:text-[64px] lg:text-[72px]',
    title: 'text-[44px] sm:text-[60px] md:text-[72px] lg:text-[88px]',
    section: 'text-[30px] sm:text-[34px]',
    card: 'text-[26px]',
    panel: 'text-[32px] sm:text-[36px]',
}

const CLAMP = { 1: 'line-clamp-1', 2: 'line-clamp-2', 3: 'line-clamp-3' }

export default function Heading({ as: Tag = 'h2', size = 'section', icon, count, truncate, clamp, className = '', children, ...props }) {
    const text = (
        <span className={`display ${SIZES[size]} text-bone min-w-0 break-words ${truncate ? 'block truncate' : ''} ${clamp ? CLAMP[clamp] : ''}`}>
            {children}
        </span>
    )
    if (!icon && count == null) return <Tag className={'min-w-0 ' + className} {...props}>{text}</Tag>
    return (
        <Tag className={'flex items-center gap-2.5 min-w-0 ' + className} {...props}>
            {icon}
            {text}
            {count > 0 && <span className="tnum text-sm text-bone-dim shrink-0">{count}</span>}
        </Tag>
    )
}
