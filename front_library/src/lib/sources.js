// Third-party embed players, keyed by TMDB id, best first. These hosts move
// domains often; when one stops loading, update or remove it here.
//   movie(id) / tv(id, season, episode) → iframe URL
//   tracks: the player reports its position back, so your spot saves itself
//   resumes: it accepts a start time (?startAt=), so reopening picks up where you stopped
//   autoplay: the query parameter that starts playback on load, so a watch
//     party sync can start everyone's player without anyone pressing play
//     (autoplayValues: what it takes for on/off, when not true/false)
//   control: the page can play, pause and jump the player with postMessage
//     (see playerCommand), so a party stays on the same second without reloads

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
        control: true,
        autoplay: 'autoplay',
        autoplayValues: ['1', '0'],
        movie: (id) => `https://bingeapi.st/embed/movie/${id}?theme=dark`,
        tv: (id, s, e) => `https://bingeapi.st/embed/tv/${id}/${s}/${e}?theme=dark`,
    },
    {
        id: 'vixsrc',
        label: 'VixSrc',
        tracks: true,
        resumes: true,
        autoplay: 'autoplay',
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

// Servers a watch party can start by itself: commanded directly, or they jump
// to a time and autoplay. `seeks`: it can be put on a given second at all.
export const autoSyncs = (source) => Boolean(source.control || (source.autoplay && source.resumes))
export const seeks = (source) => Boolean(source.control || source.resumes)
// The server a new watch party starts on: the one the page controls directly.
export const PARTY_SOURCE = 'bingeapi'
export const AUTO_SYNC_LABELS = SOURCES.filter(autoSyncs).map(s => s.label)
const list = (names) => names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] || ''
export const AUTO_SYNC_LIST = list(AUTO_SYNC_LABELS)

// `start`: seconds to open at; null leaves it to the player (which may pick
// up its own saved spot). 0 is sent too, so "restart together" really starts
// at 0:00. `autoplay`: true or false sets the player's parameter (VidLink
// plays by itself unless told not to); undefined leaves its default.
export const sourceUrl = (source, type, id, season, episode, start, autoplay) => {
    const url = new URL(type === 'TV_SERIE' ? source.tv(id, season, episode) : source.movie(id))
    if (source.resumes && Number.isFinite(start) && start >= 0) url.searchParams.set('startAt', String(Math.floor(start)))
    if (source.autoplay && autoplay !== undefined) url.searchParams.set(source.autoplay, (source.autoplayValues || ['true', 'false'])[autoplay ? 0 : 1])
    return url.href
}

// Play, pause or jump a player that takes commands (source.control). Players
// drop commands sent before they've loaded: send only after their first message.
export const playerCommand = (frame, command, value) => {
    try { frame?.contentWindow?.postMessage({ source: 'bingeapi_player_command', command, value }, '*') } catch { /* frame gone */ }
}

// Players announce their position in one of three shapes:
//   { type: 'PLAYER_EVENT', data: { event, currentTime, duration } }   most players
//   { type: 'PLAYER_EVENT', event: { event, currentTime, duration } }  VixSrc
//   { source: 'bingeapi_player', event: 'time' | 'duration', info }    BingeAPI
// Some send JSON strings. Returns { time?, duration?, ended?, event? } or
// null; `event` is 'play' or 'pause' when the viewer started or paused it.
export const readPlayerMessage = (raw) => {
    let msg = raw
    if (typeof msg === 'string') { try { msg = JSON.parse(msg) } catch { return null } }
    if (!msg || typeof msg !== 'object') return null
    if (msg.source === 'bingeapi_player') {
        if (msg.event === 'time' || msg.event === 'seek') return { time: Number(msg.info) }
        if (msg.event === 'duration') return { duration: Number(msg.info) }
        if (msg.event === 'ended') return { ended: true }
        if (msg.event === 'play' || msg.event === 'pause') return { event: msg.event }
        return null
    }
    if (msg.type === 'PLAYER_EVENT') {
        const d = msg.data || msg.event
        if (!d || typeof d !== 'object') return null
        const event = d.event === 'play' || d.event === 'pause' ? d.event : undefined
        return { time: Number(d.currentTime), duration: Number(d.duration), ended: d.event === 'ended', event }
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
