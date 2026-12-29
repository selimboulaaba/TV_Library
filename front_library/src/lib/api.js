import axios from 'axios'
import { getUserId } from './auth'

const http = axios.create({ baseURL: import.meta.env.VITE_BACK_URL + '/tvs' })

export const login = (payload) => http.post('/login', payload).then(r => r.data)
export const register = (payload) => http.post('/register', payload).then(r => r.data)

export const getMe = () => http.get('/user/' + getUserId()).then(r => r.data)
export const saveAvatar = (seed) => http.patch(`/user/${getUserId()}/avatar`, { seed }).then(r => r.data)
// { currentPassword, username?, newPassword? }
export const updateAccount = (changes) => http.patch(`/user/${getUserId()}/account`, changes).then(r => r.data)

export const getShows = (filters = {}, signal) =>
    http.post('/paginate', { page: 1, ...filters, userId: getUserId() }, { signal }).then(r => r.data)

export const getStats = (type) => http.get('/stats/' + getUserId(), { params: type ? { type } : {} }).then(r => r.data)

// Refreshes airing data for in-progress and waiting series; returns { checked, moved }.
export const syncAiring = () => http.post('/sync', { userId: getUserId() }).then(r => r.data)

export const getOwnedTitle = (tmdbId, type) =>
    http.get(`/tmdb/${tmdbId}/${type}`, { params: { userId: getUserId() } }).then(r => r.data || null)

export const getOwnedMap = (items) =>
    items.length ? http.post('/owned', { userId: getUserId(), items }).then(r => r.data || {}) : Promise.resolve({})

export const addTitle = (payload) => http.post('', { ...payload, userId: getUserId() }).then(r => r.data)

export const updateTitle = (id, changes) => http.patch('/' + id, changes).then(r => r.data)

export const refreshTitleMeta = (id, meta) => http.patch(`/${id}/meta`, meta).then(r => r.data)

export const removeTitle = (id) => http.delete('/' + id).then(r => r.data)

// Desktop app only: closes the window and stops the local API and site.
export const isLocalApp = import.meta.env.VITE_LOCAL_APP === '1'
export const quitApp = () => axios.post(import.meta.env.VITE_BACK_URL + '/app/quit').then(r => r.data)
