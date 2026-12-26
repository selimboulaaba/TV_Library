import { useEffect, useState } from 'react'

const USER_KEY = 'user'
const NAME_KEY = 'username'
const AVATAR_KEY = 'avatarSeed'
const EVENT = 'tvlibrary:user'

const read = (key) => {
    try { return localStorage.getItem(key) } catch { return null }
}
const write = (key, value) => {
    try { value == null ? localStorage.removeItem(key) : localStorage.setItem(key, value) } catch { /* private mode */ }
}

export const getUserId = () => read(USER_KEY) || null
export const getUsername = () => read(NAME_KEY) || ''
export const getAvatarSeed = () => read(AVATAR_KEY) || getUsername() || 'guest'

const announce = () => window.dispatchEvent(new Event(EVENT))

export const signIn = ({ _id, username, avatarSeed }) => {
    write(USER_KEY, _id)
    if (username) write(NAME_KEY, username)
    write(AVATAR_KEY, avatarSeed || username || null)
    announce()
}

export const setAvatarSeed = (seed) => {
    write(AVATAR_KEY, seed)
    announce()
}

export const signOut = () => {
    write(USER_KEY, null)
    write(NAME_KEY, null)
    write(AVATAR_KEY, null)
    announce()
}

// Current user's name and avatar; every component using it updates together.
export function useCurrentUser() {
    const snapshot = () => ({ id: getUserId(), username: getUsername(), avatarSeed: getAvatarSeed() })
    const [user, setUser] = useState(snapshot)
    useEffect(() => {
        const update = () => setUser(snapshot())
        window.addEventListener(EVENT, update)
        window.addEventListener('storage', update)
        return () => {
            window.removeEventListener(EVENT, update)
            window.removeEventListener('storage', update)
        }
    }, [])
    return user
}
