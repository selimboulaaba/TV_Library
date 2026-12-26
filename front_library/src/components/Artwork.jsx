import { useState } from 'react'
import { img } from '../lib/tmdb'

// One registration for all artwork: posters are always 2:3, backdrops 16:9.
// Missing or broken images fall back to a titled placeholder in the same frame.
export default function Artwork({ path, title, kind = 'poster', size, className = '', eager = false }) {
    const [state, setState] = useState(path ? 'loading' : 'error')
    const src = img(path, size || (kind === 'poster' ? 'w342' : 'w780'))
    const ratio = kind === 'poster' ? 'aspect-[2/3]' : 'aspect-video'

    return (
        <div className={`relative overflow-hidden bg-ink-700 ${ratio} ${className}`}>
            {state !== 'error' && (
                <img
                    src={src}
                    alt=""
                    loading={eager ? 'eager' : 'lazy'}
                    decoding="async"
                    data-loaded={state === 'loaded'}
                    onLoad={() => setState('loaded')}
                    onError={() => setState('error')}
                    className="img-fade absolute inset-0 w-full h-full object-cover"
                />
            )}
            {state === 'error' && (
                <div className="absolute inset-0 grid place-items-center p-3 bg-gradient-to-b from-ink-600 to-ink-700">
                    <span className="display text-center text-2xl text-bone-muted line-clamp-4">{title}</span>
                </div>
            )}
        </div>
    )
}
