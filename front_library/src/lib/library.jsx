import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { addTitle, getStats, removeTitle, syncAiring, updateTitle } from './api'
import { getUserId } from './auth'
import { STATUS } from './status'
import { formatEpisode, nextEpisode } from './format'
import { notify, notifyError, notifyUndo } from './notify'

const LibraryContext = createContext(null)

export function LibraryProvider({ children }) {
    const [stats, setStats] = useState(null)
    // Bumped after every mutation so open views can refetch.
    const [version, setVersion] = useState(0)

    const refreshStats = useCallback(() => {
        if (!getUserId()) return
        getStats().then(setStats).catch(() => {})
    }, [])

    useEffect(() => { refreshStats() }, [refreshStats, version])

    // Airing sync: the server only refetches series that are stale or were just
    // edited, so calling it after each change is cheap. When it moved or updated
    // anything, views refetch once (the follow-up sync finds nothing to do).
    const syncing = useRef(false)
    useEffect(() => {
        if (!getUserId()) return
        const t = setTimeout(async () => {
            if (syncing.current) return
            syncing.current = true
            try {
                const res = await syncAiring()
                if (res?.moved) notify(res.moved === 1 ? 'A show you were waiting for has new episodes' : `${res.moved} shows you were waiting for have new episodes`)
                if (res?.checked) setVersion(v => v + 1)
            } catch { /* offline or no TMDB token on the server: try again next time */ }
            syncing.current = false
        }, 800)
        return () => clearTimeout(t)
    }, [version])

    const changed = useCallback(() => setVersion(v => v + 1), [])

    const setStatus = useCallback(async (doc, status, { silent } = {}) => {
        const previous = doc.status
        if (previous === status) return doc
        const res = await updateTitle(doc._id, { status }).catch(() => null)
        if (!res?.success) { notifyError(res?.message); return null }
        changed()
        if (!silent) {
            notifyUndo(`${doc.title} moved to ${STATUS[status].label}`, async () => {
                await updateTitle(doc._id, { status: previous })
                changed()
            })
        }
        return res.show
    }, [changed])

    const setProgress = useCallback(async (doc, pauseAt) => {
        const res = await updateTitle(doc._id, { pauseAt }).catch(() => null)
        if (!res?.success) { notifyError(res?.message); return null }
        changed()
        return res.show
    }, [changed])

    // Advance one episode. With season data the counter rolls over, and
    // finishing the last episode marks the series completed.
    const bumpEpisode = useCallback(async (doc, seasons) => {
        const next = nextEpisode(doc.pauseAt, seasons)
        if (!next) {
            const show = await setStatus(doc, 'COMPLETED', { silent: true })
            if (show) notifyUndo(`Finished ${doc.title}. Marked completed`, async () => { await updateTitle(doc._id, { status: doc.status }); changed() })
            return show
        }
        const changes = { pauseAt: formatEpisode(next) }
        if (doc.status !== 'WATCHING') changes.status = 'WATCHING'
        const res = await updateTitle(doc._id, changes).catch(() => null)
        if (!res?.success) { notifyError(res?.message); return null }
        changed()
        notify(`${doc.title}: now at ${changes.pauseAt.replace('E', ' · E')}`)
        return res.show
    }, [changed, setStatus])

    const add = useCallback(async (payload, status = 'TO_WATCH') => {
        const res = await addTitle({ ...payload, status }).catch(() => null)
        if (!res?.success) { notifyError(res?.message); return null }
        changed()
        notifyUndo(`Added ${payload.title} to ${STATUS[status].label}`, async () => {
            await removeTitle(res.show._id)
            changed()
        })
        return res.show
    }, [changed])

    const remove = useCallback(async (doc) => {
        const res = await removeTitle(doc._id).catch(() => null)
        if (!res?.success) { notifyError(res?.message); return false }
        changed()
        notifyUndo(`Removed ${doc.title}`, async () => {
            // eslint-disable-next-line no-unused-vars
            const { _id, createdAt, updatedAt, __v, ...rest } = doc
            await addTitle(rest)
            changed()
        })
        return true
    }, [changed])

    // Player position, saved every few seconds while watching. Quiet on purpose:
    // no toast and no refetch; the watch page calls `changed` once when it closes.
    const savePlayback = useCallback(async (doc, changes) => {
        const res = await updateTitle(doc._id, changes).catch(() => null)
        return res?.success ? res.show : null
    }, [])

    const value = useMemo(
        () => ({ stats, version, refreshStats, changed, setStatus, setProgress, bumpEpisode, add, remove, savePlayback }),
        [stats, version, refreshStats, changed, setStatus, setProgress, bumpEpisode, add, remove, savePlayback]
    )

    return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>
}

export const useLibrary = () => useContext(LibraryContext)
