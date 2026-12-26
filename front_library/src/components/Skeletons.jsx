export function TileSkeleton({ className = '' }) {
    return (
        <div className={'min-w-0 ' + className} aria-hidden="true">
            <div className="skeleton aspect-[2/3] rounded-xl" />
            <div className="skeleton h-3.5 w-3/4 rounded mt-3" />
            <div className="skeleton h-3 w-1/3 rounded mt-2" />
        </div>
    )
}

export function RowSkeleton({ count = 8, wide }) {
    return (
        <div className="px-4 sm:px-8 lg:px-12" aria-hidden="true">
            <div className="skeleton h-7 w-56 rounded" />
            <div className="flex gap-4 overflow-hidden pt-4">
                {Array.from({ length: count }).map((_, i) =>
                    wide
                        ? <div key={i} className="skeleton shrink-0 aspect-video w-[300px] sm:w-[360px] rounded-xl" />
                        : <TileSkeleton key={i} className="shrink-0 w-[140px] sm:w-[164px]" />
                )}
            </div>
        </div>
    )
}

export function GridSkeleton({ count = 18 }) {
    return (
        <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-x-4 gap-y-6" aria-hidden="true">
            {Array.from({ length: count }).map((_, i) => <TileSkeleton key={i} />)}
        </div>
    )
}

export function ListSkeleton({ count = 8 }) {
    return (
        <div className="flex flex-col" aria-hidden="true">
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} className="flex items-center gap-4 py-3 border-b border-veil/[0.05]">
                    <div className="skeleton w-12 aspect-[2/3] rounded-md" />
                    <div className="flex-1">
                        <div className="skeleton h-4 w-1/3 rounded" />
                        <div className="skeleton h-3 w-1/4 rounded mt-2" />
                    </div>
                </div>
            ))}
        </div>
    )
}
