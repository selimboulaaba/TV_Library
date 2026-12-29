import { FiChevronLeft, FiChevronRight } from 'react-icons/fi'
import { IconButton } from './ui/Button'
import Pressable from './ui/Pressable'

const pagesAround = (current, total) => {
    const set = new Set([1, total, current - 1, current, current + 1].filter(p => p >= 1 && p <= total))
    const sorted = [...set].sort((a, b) => a - b)
    const out = []
    sorted.forEach((p, i) => {
        if (i && p - sorted[i - 1] > 1) out.push('gap-' + p)
        out.push(p)
    })
    return out
}

export default function Paginator({ totalPages, currentPage, onChange }) {
    if (!totalPages || totalPages < 2) return null
    const item = 'grid place-items-center min-w-10 h-10 px-2 rounded-lg text-sm font-medium tnum transition-colors'
    return (
        <nav className="flex items-center justify-center gap-1" aria-label="Pagination">
            <IconButton icon={FiChevronLeft} label="Previous page" disabled={currentPage <= 1} onClick={() => onChange(currentPage - 1)} />
            {pagesAround(currentPage, totalPages).map(p =>
                typeof p === 'string'
                    ? <span key={p} className="w-6 text-center text-bone-dim" aria-hidden="true">…</span>
                    : (
                        <Pressable
                            key={p}
                            onClick={() => onChange(p)}
                            aria-current={p === currentPage ? 'page' : undefined}
                            className={item + (p === currentPage ? ' bg-bone text-ink' : ' text-bone-muted hover:text-bone hover:bg-veil/[0.06]')}
                        >
                            {p}
                        </Pressable>
                    )
            )}
            <IconButton icon={FiChevronRight} label="Next page" disabled={currentPage >= totalPages} onClick={() => onChange(currentPage + 1)} />
        </nav>
    )
}
