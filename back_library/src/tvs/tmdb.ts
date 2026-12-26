// Minimal TMDB client for server-side jobs (airing sync, backfill).
// Uses the same v4 "Read Access Token" as the frontend, from TMDB_TOKEN.
import { EpisodeRef } from './entities/tv.entity';

const BASE = 'https://api.themoviedb.org/3/';

export async function tmdb<T = any>(path: string, params: Record<string, string> = {}): Promise<T> {
    const token = process.env.TMDB_TOKEN;
    if (!token) throw new Error('TMDB_TOKEN is not set');
    const url = new URL(path, BASE);
    Object.entries({ language: 'en-US', ...params }).forEach(([k, v]) => url.searchParams.set(k, v));
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, accept: 'application/json' } });
    if (!res.ok) throw new Error(`TMDB ${res.status} for ${path}`);
    return res.json() as Promise<T>;
}

export const toEpisodeRef = (e: any): EpisodeRef | null =>
    e ? { season: e.season_number, episode: e.episode_number, name: e.name || '', airDate: e.air_date || '' } : null;

// TV genres come combined ("Sci-Fi & Fantasy"); split them into the movie names
// so one genre list works for both types.
const GENRE_SPLIT: Record<string, string[]> = {
    'Action & Adventure': ['Action', 'Adventure'],
    'Sci-Fi & Fantasy': ['Science Fiction', 'Fantasy'],
    'War & Politics': ['War', 'Politics'],
};

export const normalizeGenres = (genres: string[] = []): string[] =>
    [...new Set(genres.flatMap(g => GENRE_SPLIT[g] || [g]))];

// Runs `fn` over items with at most `limit` in flight (TMDB allows ~40 req/s).
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const out: R[] = new Array(items.length);
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (i < items.length) {
            const idx = i++;
            out[idx] = await fn(items[idx]);
        }
    }));
    return out;
}
