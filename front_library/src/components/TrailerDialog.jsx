import { useEffect, useRef } from 'react'
import { FiX } from 'react-icons/fi'
import { IconButton } from './ui/Button'

// Native <dialog>: focus trap, Escape and inert background come for free.
export default function TrailerDialog({ video, open, onClose }) {
    const ref = useRef(null)

    useEffect(() => {
        const el = ref.current
        if (!el) return
        if (open && !el.open) el.showModal()
        if (!open && el.open) el.close()
    }, [open])

    return (
        <dialog
            ref={ref}
            onClose={onClose}
            onClick={(e) => { if (e.target === ref.current) onClose() }}
            className="trailer-dialog w-[min(1100px,calc(100vw-24px))] max-w-none p-0 bg-transparent backdrop:bg-black/80"
            aria-label={video?.name || 'Trailer'}
        >
            {open && video && (
                <div className="relative">
                    <IconButton icon={FiX} onClick={onClose} label="Close trailer" className="absolute -top-12 right-0 !text-on-scrim hover:!bg-on-scrim/10" />
                    <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl">
                        <iframe
                            className="w-full h-full"
                            src={`https://www.youtube-nocookie.com/embed/${video.key}?autoplay=1&rel=0`}
                            title={video.name}
                            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                            allowFullScreen
                        />
                    </div>
                </div>
            )}
        </dialog>
    )
}
