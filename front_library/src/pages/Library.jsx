import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FiGrid, FiList, FiSearch, FiFilm } from 'react-icons/fi'
import { getShows, getStats } from '../lib/api'
import { useLibrary } from '../lib/library'
import { SORTS, STATUS, STATUSES, StatusMark, TYPES } from '../lib/status'
import { LibraryTile } from '../components/Tile'
import ListRow from '../components/ListRow'
import Paginator from '../components/Paginator'
import EmptyState from '../components/EmptyState'
import { GridSkeleton, ListSkeleton } from '../components/Skeletons'
import Button from '../components/ui/Button'
import Heading from '../components/ui/Heading'
import Select from '../components/ui/Select'
import ChoiceGroup from '../components/ui/ChoiceGroup'
import { SearchField } from '../components/ui/TextField'
import useDebouncedValue from '../lib/useDebouncedValue'

const PAGE_SIZE = 42
const VIEW_KEY = 'library-view'

const readView = () => {
    try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid' } catch { return 'grid' }
}

export default function Library() {
    const [params, setParams] = useSearchParams()
    const { stats: allStats, version } = useLibrary()
    const [data, setData] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState(false)
    const [view, setView] = useState(readView)
    const controller = useRef()

    const status = params.get('status') || null
    const type = params.get('type') || null
    const title = params.get('q') || ''
    const sort = params.get('sort') || 'smart'
    const page = Math.max(parseInt(params.get('page') || '1', 10) || 1, 1)

    // Counts follow the type filter, so a Movies view counts movies only.
    const [typeStats, setTypeStats] = useState(null)
    useEffect(() => {
        if (!type) { setTypeStats(null); return }
        let alive = true
        getStats(type).then(s => alive && setTypeStats(s)).catch(() => {})
        return () => { alive = false }
    }, [type, version])
    const stats = type ? typeStats : allStats

    const [text, setText] = useState(title)
    const debounced = useDebouncedValue(text, 300)
    useEffect(() => { setText(title) }, [title])
    useEffect(() => { if (debounced !== title) update({ q: debounced }) }, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        document.title = `${status ? STATUS[status]?.label + ' · ' : ''}Library · TV Library`
    }, [status])

    useEffect(() => {
        controller.current?.abort()
        controller.current = new AbortController()
        setLoading(true)
        getShows({ status, type, title, sort, page, limit: PAGE_SIZE }, controller.current.signal)
            .then(res => { setData(res); setError(false); setLoading(false) })
            .catch(err => { if (err.code !== 'ERR_CANCELED') { setError(true); setLoading(false) } })
    }, [status, type, title, sort, page, version])

    function update(changes, keepPage) {
        setParams(prev => {
            const next = new URLSearchParams(prev)
            Object.entries(changes).forEach(([k, v]) => (v == null || v === '' ? next.delete(k) : next.set(k, String(v))))
            if (!keepPage) next.delete('page')
            if (next.get('sort') === 'smart') next.delete('sort')
            return next
        })
    }

    const changeView = (v) => {
        setView(v)
        try { localStorage.setItem(VIEW_KEY, v) } catch { /* private mode */ }
    }

    const changePage = (p) => {
        update({ page: p }, true)
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    const clearFilters = () => { setText(''); update({ q: null, type: null }) }

    const hasFilters = Boolean(type || title)
    const shows = useMemo(() => data?.shows || [], [data])
    // With the default sort and no status filter, the page reads as status sections.
    const grouped = sort === 'smart' && !status

    const groups = useMemo(() => {
        if (!grouped) return [{ key: 'all', items: shows }]
        const out = []
        shows.forEach(doc => {
            const last = out[out.length - 1]
            if (last && last.key === doc.status) last.items.push(doc)
            else out.push({ key: doc.status, items: [doc] })
        })
        return out
    }, [shows, grouped])

    const statusTabs = [
        { value: null, label: 'All', count: stats?.total },
        ...STATUSES.map(s => ({ value: s.key, label: s.label, count: stats?.status?.[s.key] || 0, icon: <StatusMark status={s.key} size={15} /> })),
    ]

    return (
        <div className="px-4 sm:px-8 lg:px-12 pt-8 lg:pt-12 pb-16">
            <header className="flex items-end justify-between gap-4">
                <Heading as="h1" size="page">Library</Heading>
                {data && <p className="mb-3 text-sm text-bone-dim tnum shrink-0">{data.total} title{data.total === 1 ? '' : 's'}</p>}
            </header>

            <div className="mt-6 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar">
                <ChoiceGroup variant="tabs" label="Status" value={status} onChange={(s) => update({ status: s })} options={statusTabs} />
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
                <SearchField
                    label="Search your library"
                    size="sm"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onClear={() => setText('')}
                    className="flex-1 min-w-[200px] sm:max-w-xs"
                />
                <ChoiceGroup
                    label="Type"
                    value={type}
                    onChange={(t) => update({ type: t })}
                    options={[{ value: null, label: 'All' }, ...TYPES.map(t => ({ value: t.key, label: t.label }))]}
                />
                <div className="flex items-center gap-3 w-full sm:w-auto sm:ml-auto">
                    <Select
                        label="Sort"
                        value={sort}
                        onChange={(s) => update({ sort: s })}
                        options={SORTS.map(s => ({ value: s.key, label: s.label }))}
                        align="end"
                        className="flex-1 sm:flex-none sm:w-56"
                    />
                    <ChoiceGroup
                        label="View"
                        value={view}
                        onChange={changeView}
                        options={[
                            { value: 'grid', aria: 'Grid view', icon: <FiGrid className="w-4 h-4" aria-hidden="true" /> },
                            { value: 'list', aria: 'List view', icon: <FiList className="w-4 h-4" aria-hidden="true" /> },
                        ]}
                    />
                </div>
            </div>

            {hasFilters && (
                <div className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-bone-muted">
                    <span>Filtered{title ? ` by “${title}”` : ''}{type ? ` · ${TYPES.find(t => t.key === type)?.label}` : ''}</span>
                    <Button variant="ghost" size="sm" className="!text-accent !px-2" onClick={clearFilters}>Clear filters</Button>
                </div>
            )}

            <div className="mt-8" aria-busy={loading}>
                {error && (
                    <EmptyState title="Library didn't load" action={<Button onClick={() => update({}, true)}>Try again</Button>}>
                        The server didn't answer. Check your connection and try again.
                    </EmptyState>
                )}

                {!error && loading && !data && (view === 'grid' ? <GridSkeleton /> : <ListSkeleton />)}

                {!error && data && shows.length === 0 && (
                    hasFilters || status
                        ? <EmptyState icon={FiSearch} title="Nothing matches" action={<Button onClick={() => { setText(''); update({ q: null, type: null, status: null }) }}>Show everything</Button>}>
                            {status && !hasFilters ? `You have no titles marked ${STATUS[status].label.toLowerCase()} yet.` : 'Try another search or remove a filter.'}
                        </EmptyState>
                        : <EmptyState icon={FiFilm} title="Start your library" action={<Button to="/discover" variant="primary">Find a title</Button>}>
                            Search for something you're watching or want to watch, and it will live here with your progress.
                        </EmptyState>
                )}

                {!error && shows.length > 0 && (
                    <div className={'transition-opacity duration-200 ' + (loading ? 'opacity-60' : '')}>
                        {groups.map(g => (
                            <section key={g.key} className="mb-10 last:mb-0">
                                {grouped && (
                                    <Heading
                                        className="mb-4"
                                        icon={<StatusMark status={g.key} size={20} />}
                                        count={stats?.status?.[g.key] ?? 0}
                                    >
                                        {STATUS[g.key]?.label}
                                    </Heading>
                                )}
                                {view === 'grid' ? (
                                    <div className="tile-group grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7 gap-x-4 gap-y-7">
                                        {g.items.map((doc, i) => <LibraryTile key={doc._id} doc={doc} eager={i < 12} />)}
                                    </div>
                                ) : (
                                    <ul className="flex flex-col">
                                        {g.items.map(doc => <ListRow key={doc._id} doc={doc} />)}
                                    </ul>
                                )}
                            </section>
                        ))}
                        <div className="mt-12">
                            <Paginator totalPages={data.total_pages} currentPage={page} onChange={changePage} />
                        </div>
                    </div>
                )}
            </div>
        </div>
    )
}
