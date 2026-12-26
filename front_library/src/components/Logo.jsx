// Shelf Screen: a screen whose picture is a shelf of spines, TV and library in one frame.
export function LogoMark({ className = 'w-7 h-7', color = 'rgb(var(--marquee))' }) {
    return (
        <svg viewBox="0 0 256 256" className={className} aria-hidden="true" fill={color}>
            <path fillRule="evenodd" d="M56 36h144a28 28 0 0 1 28 28v100a28 28 0 0 1-28 28H56a28 28 0 0 1-28-28V64a28 28 0 0 1 28-28zm4 24a8 8 0 0 0-8 8v92a8 8 0 0 0 8 8h136a8 8 0 0 0 8-8V68a8 8 0 0 0-8-8z" />
            <rect x="74" y="92" width="22" height="64" rx="3" />
            <rect x="104" y="76" width="22" height="80" rx="3" />
            <rect x="134" y="104" width="22" height="52" rx="3" />
            <path d="M168 100h16l15 56h-16z" />
            <rect x="88" y="206" width="80" height="16" rx="8" />
        </svg>
    )
}

export default function Logo({ className = '' }) {
    return (
        <span className={'inline-flex items-center gap-2.5 ' + className}>
            <LogoMark />
            <span className="display text-[28px] text-bone">TV Library</span>
        </span>
    )
}
