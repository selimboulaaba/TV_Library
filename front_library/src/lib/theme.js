// Theme preference: 'system' follows the OS, 'light' and 'dark' pin it.
// index.html applies the stored choice before first paint; this keeps it in sync.
const KEY = 'theme'
const media = window.matchMedia('(prefers-color-scheme: light)')

export const getThemePreference = () => {
    try {
        const t = localStorage.getItem(KEY)
        return t === 'light' || t === 'dark' ? t : 'system'
    } catch {
        return 'system'
    }
}

export const resolveTheme = (pref = getThemePreference()) =>
    pref === 'system' ? (media.matches ? 'light' : 'dark') : pref

export const applyTheme = (pref = getThemePreference()) => {
    const theme = resolveTheme(pref)
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#F3F4F7' : '#0B0C10')
    return theme
}

export const setThemePreference = (pref) => {
    try {
        pref === 'system' ? localStorage.removeItem(KEY) : localStorage.setItem(KEY, pref)
    } catch { /* private mode: still applies for this visit */ }
    applyTheme(pref)
}

export const onSystemThemeChange = (cb) => {
    const handler = () => { if (getThemePreference() === 'system') cb(applyTheme('system')) }
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
}
