import { useEffect, useState } from 'react'

// The value, settled: updates only after `delay` ms without a change.
export default function useDebouncedValue(value, delay = 300) {
    const [settled, setSettled] = useState(value)
    useEffect(() => {
        const t = setTimeout(() => setSettled(value), delay)
        return () => clearTimeout(t)
    }, [value, delay])
    return settled
}
