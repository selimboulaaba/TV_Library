import { useEffect, useState } from 'react'

// Lorelei (Lisa Wischofsky, CC0) on a soft colour from the app's palette.
// Generated locally from the seed: same seed, same face, no network request.
// The generator loads lazily so it stays out of the main bundle.
const BACKGROUNDS = ['F4B740', 'FF9B85', '9DB9FF', '8FD9B6', 'F0A6D4', 'ECEAE4']

const SIZES = { xs: 'w-7 h-7', sm: 'w-8 h-8', md: 'w-10 h-10', lg: 'w-14 h-14', xl: 'w-20 h-20' }

let generator = null
const loadGenerator = () =>
    (generator ??= Promise.all([import('@dicebear/core'), import('@dicebear/lorelei')]).then(([core, lorelei]) =>
        (seed) => core.createAvatar(lorelei, { seed: seed || 'guest', backgroundColor: BACKGROUNDS, backgroundType: ['solid'] }).toDataUri()
    ))

const cache = new Map()

export default function Avatar({ seed, size = 'sm', className = '', alt = '' }) {
    const [src, setSrc] = useState(() => cache.get(seed) || null)

    useEffect(() => {
        if (cache.has(seed)) { setSrc(cache.get(seed)); return }
        let alive = true
        loadGenerator().then(make => {
            const uri = make(seed)
            cache.set(seed, uri)
            if (alive) setSrc(uri)
        }).catch(() => {})
        return () => { alive = false }
    }, [seed])

    const cls = `${SIZES[size]} shrink-0 rounded-full bg-ink-700 ${className}`
    return src
        ? <img src={src} alt={alt} className={cls} draggable={false} />
        : <span className={cls + ' inline-block'} aria-hidden={alt ? undefined : true} role={alt ? 'img' : undefined} aria-label={alt || undefined} />
}
