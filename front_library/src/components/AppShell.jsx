import { NavLink, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { FiHome, FiGrid, FiSearch } from 'react-icons/fi'
import Logo from './Logo'
import { ThemeButton, ThemeSwitch } from './ThemeToggle'
import ProfileMenu from './ProfileMenu'
import { STATUSES, StatusMark } from '../lib/status'
import { useLibrary } from '../lib/library'
import { getMe } from '../lib/api'
import { setAvatarSeed, getAvatarSeed } from '../lib/auth'
import { useEffect } from 'react'

const NAV = [
    { to: '/', label: 'Home', Icon: FiHome, end: true },
    { to: '/library', label: 'Library', Icon: FiGrid },
    { to: '/discover', label: 'Discover', Icon: FiSearch },
]

function RailLink({ to, label, Icon, end }) {
    return (
        <NavLink
            to={to}
            end={end}
            className={({ isActive }) =>
                'flex items-center gap-3 h-11 px-3 rounded-xl text-[15px] font-medium transition-colors ' +
                (isActive ? 'bg-veil/[0.08] text-bone' : 'text-bone-muted hover:text-bone hover:bg-veil/[0.04]')
            }
        >
            {({ isActive }) => (
                <>
                    <Icon className={'w-[18px] h-[18px] ' + (isActive ? 'text-accent' : '')} aria-hidden="true" />
                    {label}
                </>
            )}
        </NavLink>
    )
}

export default function AppShell() {
    const { stats } = useLibrary()
    const { pathname } = useLocation()
    const [params] = useSearchParams()
    const activeStatus = pathname === '/library' ? params.get('status') : null

    useEffect(() => { window.scrollTo(0, 0) }, [pathname])

    // Pick up an avatar changed on another device.
    useEffect(() => {
        getMe().then(res => {
            if (res?.success && res.data.avatarSeed !== getAvatarSeed()) setAvatarSeed(res.data.avatarSeed)
        }).catch(() => {})
    }, [])

    return (
        <div className="min-h-dvh">
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-marquee focus:text-marquee-ink focus:font-semibold">Skip to content</a>

            {/* Desktop rail */}
            <aside className="hidden lg:flex fixed inset-y-0 left-0 z-40 w-[var(--rail-w)] flex-col border-r border-veil/[0.06] bg-ink px-4 py-6">
                <NavLink to="/" className="px-2 mb-8 rounded-lg" aria-label="TV Library home">
                    <Logo />
                </NavLink>

                <nav className="flex flex-col gap-1" aria-label="Main">
                    {NAV.map(item => <RailLink key={item.to} {...item} />)}
                </nav>

                <div className="mt-9">
                    <h2 className="px-3 mb-2 text-sm font-medium text-bone-dim">Your shelf</h2>
                    <ul className="flex flex-col">
                        {STATUSES.map(s => {
                            const active = activeStatus === s.key
                            return (
                                <li key={s.key}>
                                    <NavLink
                                        to={`/library?status=${s.key}`}
                                        className={
                                            'flex items-center gap-3 h-9 px-3 rounded-lg text-sm transition-colors ' +
                                            (active ? 'bg-veil/[0.08] text-bone' : 'text-bone-muted hover:text-bone hover:bg-veil/[0.04]')
                                        }
                                    >
                                        <StatusMark status={s.key} size={15} />
                                        <span className="flex-1">{s.label}</span>
                                        <span className="tnum text-bone-dim">{stats ? stats.status?.[s.key] || 0 : ''}</span>
                                    </NavLink>
                                </li>
                            )
                        })}
                    </ul>
                </div>

                <ThemeSwitch className="mt-auto mb-4" />
                <div className="pt-3 border-t border-veil/[0.06]">
                    <ProfileMenu variant="rail" />
                </div>
            </aside>

            {/* Phone top bar */}
            <header className="lg:hidden sticky top-0 z-40 flex items-center justify-between h-14 px-4 bg-ink/85 backdrop-blur-md border-b border-veil/[0.06]">
                <NavLink to="/" aria-label="TV Library home" className="rounded-lg"><Logo /></NavLink>
                <div className="flex items-center">
                    <ThemeButton />
                    <ProfileMenu variant="compact" />
                </div>
            </header>

            <main id="main" className="lg:pl-[var(--rail-w)] pb-24 lg:pb-0 min-w-0">
                <Outlet />
            </main>

            {/* Phone bottom bar */}
            <nav
                className="lg:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-3 bg-ink/90 backdrop-blur-md border-t border-veil/[0.06]"
                style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
                aria-label="Main"
            >
                {NAV.map(({ to, label, Icon, end }) => (
                    <NavLink
                        key={to}
                        to={to}
                        end={end}
                        className={({ isActive }) =>
                            'flex flex-col items-center justify-center gap-1 h-16 text-xs font-medium transition-colors ' +
                            (isActive ? 'text-bone' : 'text-bone-dim')
                        }
                    >
                        {({ isActive }) => (
                            <>
                                <Icon className={'w-5 h-5 ' + (isActive ? 'text-accent' : '')} aria-hidden="true" />
                                {label}
                            </>
                        )}
                    </NavLink>
                ))}
            </nav>
        </div>
    )
}
