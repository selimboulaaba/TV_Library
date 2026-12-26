import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { login, register } from '../lib/api'
import { getUserId, signIn } from '../lib/auth'
import { getTrending, img } from '../lib/tmdb'
import { notify } from '../lib/notify'
import Logo from '../components/Logo'
import { ThemeButton } from '../components/ThemeToggle'
import Button from '../components/ui/Button'
import Heading from '../components/ui/Heading'
import TextField from '../components/ui/TextField'

// A dim wall of this week's posters behind the form.
function PosterWall() {
    const [posters, setPosters] = useState([])
    useEffect(() => {
        Promise.all([getTrending('all', 'week', 1), getTrending('all', 'week', 2)])
            .then(([a, b]) => setPosters([...a.results, ...b.results].filter(r => r.poster_path).map(r => r.poster_path)))
            .catch(() => {})
    }, [])
    return (
        <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
            <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-3 p-3 -rotate-6 scale-125 origin-center opacity-50">
                {posters.slice(0, 40).map((p, i) => (
                    <img key={p + i} src={img(p, 'w185')} alt="" className="fade-in w-full aspect-[2/3] object-cover rounded-lg" style={{ animationDelay: `${(i % 8) * 40}ms` }} />
                ))}
            </div>
            <div className="absolute inset-0 bg-gradient-to-b from-ink/70 via-ink/85 to-ink" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,rgb(var(--ink))_75%)]" />
        </div>
    )
}

function AuthForm({ mode }) {
    const isLogin = mode === 'login'
    const navigate = useNavigate()
    const [username, setUsername] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    useEffect(() => { document.title = (isLogin ? 'Sign in' : 'Create account') + ' · TV Library' }, [isLogin])

    if (getUserId()) return <Navigate to="/" replace />

    const submit = async (e) => {
        e.preventDefault()
        setError('')
        if (!username.trim() || !password) { setError('Enter a username and a password.'); return }
        if (!isLogin && password.length < 6) { setError('Use at least 6 characters for your password.'); return }
        setLoading(true)
        try {
            const res = isLogin ? await login({ username, password }) : await register({ username, password })
            if (!res.success) { setError(res.message || 'That didn\'t work. Try again.'); return }
            if (isLogin) {
                signIn(res.data)
                navigate('/', { replace: true })
            } else {
                const auto = await login({ username, password })
                if (auto.success) { signIn(auto.data); navigate('/', { replace: true }); notify('Welcome! Your library is ready.') }
                else navigate('/login')
            }
        } catch {
            setError('Can\'t reach the server. Check your connection and try again.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="relative min-h-dvh grid place-items-center px-4 py-12 isolate">
            <PosterWall />
            <ThemeButton className="absolute top-4 right-4 z-10" />
            <div className="relative w-full max-w-[400px] enter">
                <div className="flex justify-center mb-8"><Logo className="scale-125" /></div>
                <div className="rounded-3xl bg-ink-800/95 backdrop-blur-xl p-6 sm:p-8 shadow-[0_32px_64px_-24px_rgb(0_0_0/calc(0.9*var(--sh)))] ring-1 ring-veil/[0.06]">
                    <Heading as="h1" size="panel" className="!text-[44px]">{isLogin ? 'Welcome back' : 'Start your shelf'}</Heading>
                    <p className="mt-1 text-[15px] text-bone-muted">
                        {isLogin ? 'Pick up where you paused.' : 'Track what you watch, where you stopped, and what\'s next.'}
                    </p>

                    <form onSubmit={submit} className="mt-7 flex flex-col gap-4" noValidate>
                        <TextField
                            label="Username"
                            autoComplete="username"
                            autoCapitalize="none"
                            spellCheck={false}
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            autoFocus
                        />
                        <TextField
                            label="Password"
                            type="password"
                            autoComplete={isLogin ? 'current-password' : 'new-password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            hint={isLogin ? undefined : 'At least 6 characters.'}
                        />

                        {error && <p role="alert" className="rounded-xl bg-danger/10 px-3.5 py-2.5 text-sm text-danger">{error}</p>}

                        <Button type="submit" variant="primary" size="lg" className="mt-2" loading={loading}>
                            {isLogin ? 'Sign in' : 'Create account'}
                        </Button>
                    </form>
                </div>
                <p className="mt-6 text-center text-[15px] text-bone-muted">
                    {isLogin ? 'New here? ' : 'Already have an account? '}
                    <Button to={isLogin ? '/register' : '/login'} variant="quietLink" size="inline" className="!text-[15px]">
                        {isLogin ? 'Create an account' : 'Sign in'}
                    </Button>
                </p>
            </div>
        </div>
    )
}

export const Login = () => <AuthForm mode="login" />
export const Register = () => <AuthForm mode="register" />
