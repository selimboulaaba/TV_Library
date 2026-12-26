import { useEffect, useRef, useState } from 'react'
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi'
import Button, { IconButton } from './ui/Button'
import Heading from './ui/Heading'

// A horizontally scrolling shelf. Native scroll, snap and touch; arrow
// buttons page through it on desktop.
export default function Row({ title, count, icon, seeAll, children, empty }) {
    const scroller = useRef(null)
    const [edges, setEdges] = useState({ start: true, end: false })

    const update = () => {
        const el = scroller.current
        if (!el) return
        setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 })
    }

    useEffect(() => {
        update()
        const el = scroller.current
        if (!el) return
        const ro = new ResizeObserver(update)
        ro.observe(el)
        return () => ro.disconnect()
    }, [children])

    const page = (dir) => {
        const el = scroller.current
        el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' })
    }

    return (
        <section className="relative">
            <div className="flex items-end justify-between gap-4 px-4 sm:px-8 lg:px-12">
                <Heading icon={icon} count={count ?? 0} truncate>{title}</Heading>
                <div className="flex items-center gap-1 shrink-0 mb-1">
                    {seeAll && <Button to={seeAll} variant="ghost" size="sm">See all</Button>}
                    <IconButton icon={FiChevronLeft} size="sm" className="!w-9 !h-9 hidden md:inline-flex" onClick={() => page(-1)} disabled={edges.start} label={`Scroll ${title} back`} />
                    <IconButton icon={FiChevronRight} size="sm" className="!w-9 !h-9 hidden md:inline-flex" onClick={() => page(1)} disabled={edges.end} label={`Scroll ${title} forward`} />
                </div>
            </div>
            {empty ? (
                <div className="px-4 sm:px-8 lg:px-12 pt-3">{empty}</div>
            ) : (
                <div
                    ref={scroller}
                    onScroll={update}
                    className="tile-group no-scrollbar flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-px-4 sm:scroll-px-8 lg:scroll-px-12 px-4 sm:px-8 lg:px-12 pt-3 pb-4"
                >
                    {children}
                </div>
            )}
        </section>
    )
}

export const rowItem = 'snap-start shrink-0'
