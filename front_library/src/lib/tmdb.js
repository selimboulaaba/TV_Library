import axios from 'axios'

const http = axios.create({
    baseURL: import.meta.env.VITE_TMDB_URL || 'https://api.themoviedb.org/3/',
    headers: {
        accept: 'application/json',
        Authorization: 'Bearer ' + import.meta.env.VITE_TOKEN_TMDB,
    },
})

const IMG = import.meta.env.VITE_TMDB_IMG || 'https://image.tmdb.org/t/p/'

export const img = (path, size = 'w500') => (path ? IMG + size + path : null)

export const mediaPath = (type) => (type === 'MOVIE' ? 'movie' : 'tv')
export const libraryType = (mediaType) => (mediaType === 'movie' ? 'MOVIE' : 'TV_SERIE')

// Two-letter region for "where to watch", taken from the browser locale.
export const region = (() => {
    const match = (navigator.language || 'en-US').match(/-([A-Z]{2})/i)
    return match ? match[1].toUpperCase() : 'US'
})()

export const searchTitles = (query, page = 1, type = 'multi', signal) =>
    http.get('search/' + type, { params: { query, page, language: 'en-US', include_adult: false }, signal }).then(r => r.data)

export const getTrending = (type = 'all', window = 'week', page = 1) =>
    http.get(`trending/${type}/${window}`, { params: { language: 'en-US', page } }).then(r => r.data)

export const getDetails = (tmdbId, type) =>
    http.get(`${mediaPath(type)}/${tmdbId}`, {
        params: {
            language: 'en-US',
            append_to_response: 'videos,credits,recommendations,watch/providers,content_ratings,release_dates',
        },
    }).then(r => r.data)

export const getSeason = (tmdbId, season) =>
    http.get(`tv/${tmdbId}/season/${season}`, { params: { language: 'en-US' } }).then(r => r.data)

let genreCache = null
export const getGenreMap = async () => {
    if (genreCache) return genreCache
    const [movie, tv] = await Promise.all([
        http.get('genre/movie/list', { params: { language: 'en-US' } }),
        http.get('genre/tv/list', { params: { language: 'en-US' } }),
    ])
    genreCache = Object.fromEntries([...movie.data.genres, ...tv.data.genres].map(g => [g.id, g.name]))
    return genreCache
}

export const pickTrailer = (videos = []) => {
    const yt = videos.filter(v => v.site === 'YouTube')
    return (
        yt.find(v => v.type === 'Trailer' && v.official && /official trailer/i.test(v.name)) ||
        yt.find(v => v.type === 'Trailer' && v.official) ||
        yt.find(v => v.type === 'Trailer') ||
        yt.find(v => v.type === 'Teaser') ||
        null
    )
}

export const certification = (details, type) => {
    if (type === 'MOVIE') {
        const rows = details.release_dates?.results || []
        const row = rows.find(r => r.iso_3166_1 === region) || rows.find(r => r.iso_3166_1 === 'US')
        return row?.release_dates?.find(d => d.certification)?.certification || ''
    }
    const rows = details.content_ratings?.results || []
    return (rows.find(r => r.iso_3166_1 === region) || rows.find(r => r.iso_3166_1 === 'US'))?.rating || ''
}

// TV genres come combined ("Sci-Fi & Fantasy"); split them into the movie names
// so one genre list works for both types. The backend applies the same rule.
const GENRE_SPLIT = {
    'Action & Adventure': ['Action', 'Adventure'],
    'Sci-Fi & Fantasy': ['Science Fiction', 'Fantasy'],
    'War & Politics': ['War', 'Politics'],
}
export const normalizeGenres = (genres = []) => [...new Set(genres.flatMap(g => GENRE_SPLIT[g] || [g]))]

// Normalise a TMDB search/trending/detail record into what the library stores.
export const toLibraryPayload = (item, type, genreNames) => ({
    title: item.title || item.name,
    description: item.overview || '',
    poster: item.poster_path || '',
    backdrop: item.backdrop_path || '',
    genre: normalizeGenres(genreNames ?? (item.genres || []).map(g => g.name)),
    date: (type === 'MOVIE' ? item.release_date : item.first_air_date) || '',
    type,
    tmdbId: item.id,
    rating: item.vote_average || 0,
    runtime: item.runtime || 0,
    seasons: item.number_of_seasons || 0,
    episodes: item.number_of_episodes || 0,
})
