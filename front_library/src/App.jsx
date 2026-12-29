import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { LibraryProvider } from './lib/library'
import { PulseProvider } from './lib/pulse'
import { getUserId } from './lib/auth'
import AppShell from './components/AppShell'
import Home from './pages/Home'
import Library from './pages/Library'
import Discover from './pages/Discover'
import Title from './pages/Title'
import Watch from './pages/Watch'
import Friends from './pages/Friends'
import Friend from './pages/Friend'
import Party from './pages/Party'
import { Login, Register } from './pages/Auth'
import NotFound from './pages/NotFound'

function RequireUser({ children }) {
    const location = useLocation()
    if (!getUserId()) return <Navigate to="/login" replace state={{ from: location }} />
    return <LibraryProvider><PulseProvider>{children}</PulseProvider></LibraryProvider>
}

// Old "search" links keep working.
function LegacySearch() {
    const { search } = useLocation()
    const params = new URLSearchParams(search)
    const next = new URLSearchParams()
    if (params.get('q')) next.set('q', params.get('q'))
    if (params.get('mediaType') === 'tv') next.set('type', 'tv')
    return <Navigate to={`/discover${next.toString() ? '?' + next : ''}`} replace />
}

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="login" element={<Login />} />
                <Route path="register" element={<Register />} />
                <Route element={<RequireUser><AppShell /></RequireUser>}>
                    <Route index element={<Home />} />
                    <Route path="library" element={<Library />} />
                    <Route path="discover" element={<Discover />} />
                    <Route path="search" element={<LegacySearch />} />
                    <Route path="friends" element={<Friends />} />
                    <Route path="friends/:friendId" element={<Friend />} />
                    <Route path="party/:partyId" element={<Party />} />
                    <Route path=":type/:id" element={<Title />} />
                    <Route path=":type/:id/watch" element={<Watch />} />
                </Route>
                <Route path="*" element={<NotFound />} />
            </Routes>
        </BrowserRouter>
    )
}
