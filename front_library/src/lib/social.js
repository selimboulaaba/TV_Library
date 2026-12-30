import axios from 'axios'
import { getUserId } from './auth'

// Friends, their activity, and watch parties. Same API host as the library.
const http = axios.create({ baseURL: import.meta.env.VITE_BACK_URL })
const me = () => getUserId()
const data = (r) => r.data

export const getFriends = () => http.get(`/social/${me()}/friends`).then(data)
export const searchPeople = (q, signal) => http.get(`/social/${me()}/search`, { params: { q }, signal }).then(data)
export const requestFriend = (username) => http.post('/social/request', { userId: me(), username }).then(data)
export const respondToRequest = (requestId, accept) => http.post('/social/respond', { userId: me(), requestId, accept }).then(data)
export const removeFriend = (otherId) => http.post('/social/remove', { userId: me(), otherId }).then(data)

export const getFeed = (before) => http.get(`/social/${me()}/feed`, { params: before ? { before } : {} }).then(data)
export const getPulse = () => http.get(`/social/${me()}/pulse`).then(data)
export const getFriendProfile = (friendId) => http.get(`/social/${me()}/profile/${friendId}`).then(data)
export const getFriendShows = (friendId, filters = {}, signal) =>
    http.post('/social/library', { page: 1, ...filters, userId: me(), friendId }, { signal }).then(data)
export const getTitleFriends = (type, tmdbId) => http.get(`/social/${me()}/title/${type}/${tmdbId}`).then(data)

export const createParty = (payload) => http.post('/parties', { ...payload, userId: me() }).then(data)
export const syncParty = (id, body, signal) => http.post(`/parties/${id}/sync`, { ...body, userId: me() }, { signal, timeout: 8000 }).then(data)
export const controlParty = (id, changes) => http.post(`/parties/${id}/control`, { ...changes, userId: me() }).then(data)
// `image`: { data (a data URL), w, h }, from shrinkImage in lib/images.
export const sendPartyMessage = (id, text, image) => http.post(`/parties/${id}/message`, { userId: me(), text, image }, { timeout: 60000 }).then(data)
export const likePartyMessage = (id, seq, like) => http.post(`/parties/${id}/like`, { userId: me(), seq, like }).then(data)
export const partyImageUrl = (imageId) => `${import.meta.env.VITE_BACK_URL}/parties/images/${imageId}`
export const sendPartySignal = (id, signal) => http.post(`/parties/${id}/signal`, { ...signal, userId: me() }).then(data)
export const setPartyAdmin = (id, memberId, admin) => http.post(`/parties/${id}/admin`, { userId: me(), memberId, admin }).then(data)
export const inviteToParty = (id, friendIds) => http.post(`/parties/${id}/invite`, { userId: me(), friendIds }).then(data)
export const leaveParty = (id) => http.post(`/parties/${id}/leave`, { userId: me() }).then(data)

// Leaving when the window closes: a request that outlives the page. If it
// doesn't get through, the party notices you're gone after 20 seconds anyway.
export const leavePartyOnExit = (id) => {
    try {
        fetch(`${import.meta.env.VITE_BACK_URL}/parties/${id}/leave`, {
            method: 'POST', keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: me() }),
        }).catch(() => {})
    } catch { /* closing anyway */ }
}
