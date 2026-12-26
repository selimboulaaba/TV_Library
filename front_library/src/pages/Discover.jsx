import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FiSearch } from 'react-icons/fi'
import { getGenreMap, getTrending, libraryType, searchTitles, toLibraryPayload } from '../lib/tmdb'
import { getOwnedMap } from '../lib/api'
import { useLibrary } from '../lib/library'
import { DiscoverTile } from '../components/Tile'
import Row, { rowItem } from '../components/Row'
import Paginator from '../components/Paginator'
import EmptyState from '../components/EmptyState'
import { GridSkeleton, RowSkeleton } from '../components/Skeletons'
import Button from '../components/ui/Button'
import Heading from '../components/ui/Heading'
import ChoiceGroup from '../components/ui/ChoiceGroup'
import { SearchField } from '../components/ui/TextField'

const KINDS = [
    { key: 'multi', label: 'All' },
    { key: 'movie', label: 'Movies' },
    { key: 'tv', label: 'Series' },
]

const withType = (item, kind) => ({ ...item, media_type: item.media_type || kind })

function useOwned(items, version) {
    const [owned, setOwned] = useState({})
    const key = items.map(i => i.media_type + i.id).join(',')
    useEffect(() => {
        if (!items.length) return
        getOwnedMap(items.map(i => ({ tmdbId: i.id, type: libraryType(i.media_type) }))).then(setOwned).catch(() => {})
    }, [key, version]) // eslint-disable-line react-hooks/exhaustive-deps
    return [owned, setOwned]
}

export default function Discover() {
    const [params, setParams] = useSearchParams()
    const { add, version } = useLibrary()
    const query = params.get('q') || ''
    const kind = params.get('type') || 'multi'
    const page = Math.max(parseInt(params.get('page') || '1', 10) || 1, 1)

    const [text, setText] = useState(query)
    const [results, setResults] = useState(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState(false)
    const [trending, setTrending] = useState(null)
    const controller = useRef()
    const input = useRef()

    useEffect(() => { document.title = (query ? `${query} · ` : '') + 'Discover · TV Library' }, [query])
    useEffect(() => { setText(query) }, [query])

    // Type-to-search, debounced, written to the URL so back/forward work.
    useEffect(() => {
        const t = setTimeout(() => {
            if (text.trim() === query) return
            setParams(prev => {
                const next = new URLSearchParams(prev)
                text.trim() ? next.set('q', text.trim()) : next.delete('q')
                next.delete('page')
                return next
            }, { replace: true })
        }, 350)
        return () => clearTimeout(t)
    }, [text]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!query) { setResults(null); return }
        controller.current?.abort()
        controller.current = new AbortController()
        setLoading(true)
        searchTitles(query, page, kind, controller.current.signal)
            .then(d => {
                setResults({ ...d, results: d.results.filter(r => (r.media_type || kind) !== 'person').map(r => withType(r, kind)) })
                setError(false)
                setLoading(false)
            })
            .catch(err => { if (err.code !== 'ERR_CANCELED') { setError(true); setLoading(false) } })
    }, [query, kind, page])

    useEffect(() => {
        Promise.all([getTrending('movie', 'week'), getTrending('tv', 'week')])
            .then(([m, t]) => setTrending({ movie: m.results.map(r => withType(r, 'movie')), tv: t.results.map(r => withType(r, 'tv')) }))
            .catch(() => setTrending({ movie: [], tv: [] }))
    }, [])

    const visible = [...(results?.results || []), ...(query ? [] : [...(trending?.movie || []), ...(trending?.tv || [])])]
    const [owned, setOwned] = useOwned(visible, version)

    const onAdd = async (item, type, status) => {
        const genres = await getGenreMap().catch(() => ({}))
        const show = await add(toLibraryPayload(item, type, (item.genre_ids || []).map(id => genres[id]).filter(Boolean)), status)
        if (show) setOwned(o => ({ ...o, [`${type}:${item.id}`]: { _id: show._id, status } }))
    }

    const setKind = (k) => setParams(prev => {
        const next = new URLSearchParams(prev)
        k === 'multi' ? next.delete('type') : next.set('type', k)
        next.delete('page')
        return next
    })

    const tile = (item, className) => {
        const type = libraryType(item.media_type)
        return <DiscoverTile key={item.media_type + item.id} item={item} type={type} owned={owned[`${type}:${item.id}`]} onAdd={onAdd} className={className} />
    }

    return (
        <div className="pt-8 lg:pt-12 pb-16">
            <div className="px-4 sm:px-8 lg:px-12">
                <Heading as="h1" size="page">Discover</Heading>
                <form onSubmit={(e) => { e.preventDefault(); input.current?.blur() }} className="mt-5 max-w-3xl" role="search">
                    <SearchField
                        ref={input}
                        size="lg"
                        label="Search movies and series"
                        autoFocus={window.matchMedia?.('(pointer: fine)').matches}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onClear={() => { setText(''); input.current?.focus() }}
                    />
                </form>
                <ChoiceGroup
                    variant="chips"
                    size="sm"
                    label="Type"
                    className="mt-4"
                    value={kind}
                    onChange={setKind}
                    options={KINDS.map(k => ({ value: k.key, label: k.label }))}
                />
            </div>

            {query ? (
                <div className="px-4 sm:px-8 lg:px-12 mt-10" aria-busy={loading} aria-live="polite">
                    {error && <EmptyState title="Search failed" action={<Button onClick={() => setParams(p => p)}>Try again</Button>}>TMDB didn't answer. Check your connection.</EmptyState>}
                    {!error && loading && !results && <GridSkeleton count={12} />}
                    {!error && results && results.results.length === 0 && (
                        <EmptyState icon={FiSearch} title={`No results for “${query}”`}>Check the spelling, or try the original title.</EmptyState>
                    )}
                    {!error && results?.results.length > 0 && (
                        <>
                            <p className="mb-5 text-sm text-bone-dim tnum">{results.total_results.toLocaleString()} results</p>
                            <div className={'tile-group grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-x-4 gap-y-7 transition-opacity duration-200 ' + (loading ? 'opacity-60' : '')}>
                                {results.results.map(item => tile(item))}
                            </div>
                            <div className="mt-12">
                                <Paginator
                                    totalPages={Math.min(results.total_pages, 500)}
                                    currentPage={page}
                                    onChange={(p) => { setParams(prev => { const n = new URLSearchParams(prev); n.set('page', p); return n }); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                                />
                            </div>
                        </>
                    )}
                </div>
            ) : (
                <div className="mt-10 flex flex-col gap-10">
                    {!trending && <><RowSkeleton /><RowSkeleton /></>}
                    {(kind === 'multi' || kind === 'movie') && trending?.movie.length > 0 && (
                        <Row title="Trending movies">{trending.movie.map(item => tile(item, rowItem + ' w-[136px] sm:w-[160px] lg:w-[172px]'))}</Row>
                    )}
                    {(kind === 'multi' || kind === 'tv') && trending?.tv.length > 0 && (
                        <Row title="Trending series">{trending.tv.map(item => tile(item, rowItem + ' w-[136px] sm:w-[160px] lg:w-[172px]'))}</Row>
                    )}
                </div>
            )}
        </div>
    )
}
