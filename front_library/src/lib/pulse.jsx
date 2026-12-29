import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { getPulse } from './social'

// Friend requests, party invitations and who's watching now, polled while
// the app is open (faster when visible). Drives the Friends badge and the
// invitation card.
const PulseContext = createContext({ pulse: null, refresh: () => {} })
const EVERY_MS = 15000

export function PulseProvider({ children }) {
    const [pulse, setPulse] = useState(null)
    const busy = useRef(false)

    const refresh = useCallback(async () => {
        if (busy.current) return
        busy.current = true
        try { setPulse(await getPulse()) } catch { /* offline: keep the last one */ }
        busy.current = false
    }, [])

    useEffect(() => {
        refresh()
        const t = setInterval(() => { if (document.visibilityState === 'visible') refresh() }, EVERY_MS)
        const onVisible = () => document.visibilityState === 'visible' && refresh()
        document.addEventListener('visibilitychange', onVisible)
        return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible) }
    }, [refresh])

    const value = useMemo(() => ({ pulse, refresh }), [pulse, refresh])
    return <PulseContext.Provider value={value}>{children}</PulseContext.Provider>
}

export const usePulse = () => useContext(PulseContext)
