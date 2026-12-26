import { Link } from 'react-router-dom'

// Small rounded label. With `to` it is a link (genres jump to the filtered library).
export default function Chip({ to, children, className = '' }) {
    const cls = 'inline-flex h-8 items-center rounded-full bg-veil/[0.07] px-3 text-sm text-bone transition-colors ' + className
    if (to) return <Link to={to} className={cls + ' hover:bg-veil/[0.12]'}>{children}</Link>
    return <span className={cls}>{children}</span>
}
