// Third-party embed players, keyed by TMDB id, best first. These hosts move
// domains often; when one stops loading, update or remove it here.
//   movie(id) / tv(id, season, episode) → iframe URL
//   tracks: the player reports its position back, so your spot saves itself
//   resumes: it accepts a start time (?startAt=), so reopening picks up where you stopped
//   autoplay: the query parameter that starts playback on load, so a watch
//     party sync can start everyone's player without anyone pressing play

export const SOURCES = [
    {
        id: 'vidlink',
        label: 'VidLink',
        tracks: true,
        resumes: true,
        autoplay: 'autoplay',
        movie: (id) => `https://vidlink.pro/movie/${id}`,
        tv: (id, s, e) => `https://vidlink.pro/tv/${id}/${s}/${e}`,
    },
    {
        id: 'vidfast',
        label: 'VidFast',
        tracks: true,
        resumes: true,
        autoplay: 'autoPlay',
        movie: (id) => `https://vidfast.vc/movie/${id}`,
        tv: (id, s, e) => `https://vidfast.vc/tv/${id}/${s}/${e}`,
    },
    {
        id: 'vidnest',
        label: 'VidNest',
        tracks: true,
        resumes: true,
        autoplay: 'autoplay',
        movie: (id) => `https://vidnest.fun/movie/${id}`,
        tv: (id, s, e) => `https://vidnest.fun/tv/${id}/${s}/${e}`,
    },
    {
        id: 'vidrock',
        label: 'VidRock',
        tracks: true,
        movie: (id) => `https://vidrock.net/movie/${id}`,
        tv: (id, s, e) => `https://vidrock.net/tv/${id}/${s}/${e}`,
    },
    {
        id: 'bingeapi',
        label: 'BingeAPI',
        tracks: true,
        movie: (id) => `https://bingeapi.st/embed/movie/${id}?theme=dark`,
        tv: (id, s, e) => `https://bingeapi.st/embed/tv/${id}/${s}/${e}?theme=dark`,
    },
    {
        id: 'vixsrc',
        label: 'VixSrc',
        tracks: true,
        movie: (id) => `https://vixsrc.to/movie/${id}`,
        tv: (id, s, e) => `https://vixsrc.to/tv/${id}/${s}/${e}`,
    },
    {
        id: 'vidup',
        label: 'VidUp',
        resumes: true,
        movie: (id) => `https://vidup.to/movie/${id}`,
        tv: (id, s, e) => `https://vidup.to/tv/${id}/${s}/${e}`,
    },
    {
        id: 'vsembed',
        label: 'VSEmbed',
        movie: (id) => `https://vsembed.ru/embed/movie/${id}/`,
        tv: (id, s, e) => `https://vsembed.ru/embed/tv/${id}/${s}/${e}/`,
    },
    {
        id: 'vidzee',
        label: 'VidZee',
        movie: (id) => `https://player.vidzee.wtf/embed/movie/${id}`,
        tv: (id, s, e) => `https://player.vidzee.wtf/embed/tv/${id}/${s}/${e}`,
    },
    {
        id: 'vidapi',
        label: 'VidAPI',
        movie: (id) => `https://stream.vidapi.site/vkng?tmdb=${id}`,
        tv: (id, s, e) => `https://stream.vidapi.site/vkng?tmdb=${id}&season=${s}&episode=${e}`,
    },
    {
        id: 'framex',
        label: 'FrameX',
        movie: (id) => `https://framextv.app/embed/${id}`,
        tv: (id, s, e) => `https://framextv.app/embed/${id}/${s}/${e}`,
    },
]

// Servers a watch party can start by itself: they jump to a time and autoplay.
export const autoSyncs = (source) => Boolean(source.autoplay && source.resumes)
export const AUTO_SYNC_LABELS = SOURCES.filter(autoSyncs).map(s => s.label)
const list = (names) => names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] || ''
export const AUTO_SYNC_LIST = list(AUTO_SYNC_LABELS)

export const sourceUrl = (source, type, id, season, episode, start, autoplay = false) => {
    const url = new URL(type === 'TV_SERIE' ? source.tv(id, season, episode) : source.movie(id))
    if (source.resumes && start) url.searchParams.set('startAt', String(Math.floor(start)))
    if (source.autoplay && autoplay) url.searchParams.set(source.autoplay, 'true')
    return url.href
}

// Players announce their position in one of three shapes:
//   { type: 'PLAYER_EVENT', data: { event, currentTime, duration } }   most players
//   { type: 'PLAYER_EVENT', event: { event, currentTime, duration } }  VixSrc
//   { source: 'bingeapi_player', event: 'time' | 'duration', info }    BingeAPI
// Some send JSON strings. Returns { time?, duration?, ended? } or null.
export const readPlayerMessage = (raw) => {
    let msg = raw
    if (typeof msg === 'string') { try { msg = JSON.parse(msg) } catch { return null } }
    if (!msg || typeof msg !== 'object') return null
    if (msg.source === 'bingeapi_player') {
        if (msg.event === 'time' || msg.event === 'seek') return { time: Number(msg.info) }
        if (msg.event === 'duration') return { duration: Number(msg.info) }
        if (msg.event === 'ended') return { ended: true }
        return null
    }
    if (msg.type === 'PLAYER_EVENT') {
        const d = msg.data || msg.event
        if (!d || typeof d !== 'object') return null
        return { time: Number(d.currentTime), duration: Number(d.duration), ended: d.event === 'ended' }
    }
    return null
}

// Remembered per browser: the last server you picked, and the pop-up shield.
const read = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback } catch { return fallback } }
const write = (key, value) => { try { localStorage.setItem(key, value) } catch { /* private mode */ } }

export const getPreferredSource = () => read('watch.source', SOURCES[0].id)
export const setPreferredSource = (id) => write('watch.source', id)
export const getShield = () => read('watch.shield', '1') === '1'
export const setShield = (on) => write('watch.shield', on ? '1' : '0')
