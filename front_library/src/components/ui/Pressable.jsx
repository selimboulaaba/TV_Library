import { forwardRef } from 'react'
import { Link } from 'react-router-dom'

// Unstyled clickable surface for custom layouts (rows, cards, tiles) that
// Button doesn't fit. Pass `to` for an in-app link; otherwise it's a button
// that never submits a form by accident.
const Pressable = forwardRef(function Pressable({ to, type = 'button', className = '', children, ...props }, ref) {
    if (to) return <Link ref={ref} to={to} className={className} {...props}>{children}</Link>
    return <button ref={ref} type={type} className={className} {...props}>{children}</button>
})

export default Pressable
