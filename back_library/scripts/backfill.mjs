// One-time backfill for titles saved before the redesign.
//
// Fills what older documents are missing, without touching anyone's status,
// progress or "recently updated" order:
//   - artwork and facts from TMDB: poster, backdrop, rating, runtime, seasons,
//     episodes, overview, release date
//   - createdAt / updatedAt, taken from the document's ObjectId creation time
//   - genres split into one shared list ("Sci-Fi & Fantasy" → Science Fiction, Fantasy)
//   - clears airCheckedAt on in-progress series so the next visit syncs airing data
//
// Usage (from back_library/):
//   npm run backfill                 dry run against MONGO_URI (prints what would change)
//   npm run backfill -- --atlas      dry run against MONGO_URI_ATLAS
//   npm run backfill -- --atlas --apply    write the changes
//
// Atlas needs outbound port 27017; run it from a network that allows it.
import 'dotenv/config'
import dns from 'node:dns'
import mongoose from 'mongoose'

const args = new Set(process.argv.slice(2))
const APPLY = args.has('--apply')
const uri = args.has('--atlas') ? process.env.MONGO_URI_ATLAS : process.env.MONGO_URI
const TOKEN = process.env.TMDB_TOKEN

if (!uri) { console.error(`Missing ${args.has('--atlas') ? 'MONGO_URI_ATLAS' : 'MONGO_URI'} in back_library/.env`); process.exit(1) }
if (!TOKEN) { console.error('Missing TMDB_TOKEN in back_library/.env'); process.exit(1) }

// Some networks' DNS refuses SRV lookups; main.ts does the same.
if (uri.startsWith('mongodb+srv')) dns.setServers(['8.8.8.8', '8.8.4.4'])

const GENRE_SPLIT = {
    'Action & Adventure': ['Action', 'Adventure'],
    'Sci-Fi & Fantasy': ['Science Fiction', 'Fantasy'],
    'War & Politics': ['War', 'Politics'],
}
const normalizeGenres = (genres = []) => [...new Set(genres.flatMap(g => GENRE_SPLIT[g] || [g]))]

const tmdb = async (path) => {
    for (let attempt = 0; attempt < 3; attempt++) {
        const res = await fetch(`https://api.themoviedb.org/3/${path}?language=en-US`, { headers: { Authorization: `Bearer ${TOKEN}` } })
        if (res.status === 429) { await new Promise(r => setTimeout(r, 1500)); continue }
        if (res.status === 404) return null
        if (!res.ok) throw new Error(`TMDB ${res.status} for ${path}`)
        return res.json()
    }
    throw new Error(`TMDB rate limit for ${path}`)
}

const needsTmdb = (d) =>
    !d.poster || !d.backdrop || !d.rating || !d.description || !d.date ||
    (d.type === 'MOVIE' ? !d.runtime : !d.seasons || !d.episodes)

async function main() {
    console.log(`${APPLY ? 'APPLYING' : 'DRY RUN'} against ${args.has('--atlas') ? 'Atlas' : 'MONGO_URI'}…`)
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 })
    const tvs = mongoose.connection.db.collection('tvs')
    const docs = await tvs.find({}).toArray()
    console.log(`${docs.length} titles found`)

    const counts = {}
    const bump = (k) => { counts[k] = (counts[k] || 0) + 1 }
    let updated = 0, failed = 0
    const cache = new Map()

    for (const [i, d] of docs.entries()) {
        const set = {}
        try {
            const created = d._id.getTimestamp()
            if (!d.createdAt) { set.createdAt = created; bump('createdAt') }
            if (!d.updatedAt) { set.updatedAt = d.createdAt || created; bump('updatedAt') }

            const genres = normalizeGenres(d.genre)
            if (JSON.stringify(genres) !== JSON.stringify(d.genre || [])) { set.genre = genres; bump('genre') }

            if (needsTmdb(d)) {
                const key = `${d.type}:${d.tmdbId}`
                if (!cache.has(key)) cache.set(key, await tmdb(`${d.type === 'MOVIE' ? 'movie' : 'tv'}/${d.tmdbId}`))
                const t = cache.get(key)
                if (t) {
                    const fill = (field, value) => { if (!d[field] && value) { set[field] = value; bump(field) } }
                    fill('poster', t.poster_path)
                    fill('backdrop', t.backdrop_path)
                    fill('rating', t.vote_average)
                    fill('description', t.overview)
                    fill('date', d.type === 'MOVIE' ? t.release_date : t.first_air_date)
                    if (d.type === 'MOVIE') fill('runtime', t.runtime)
                    else { fill('seasons', t.number_of_seasons); fill('episodes', t.number_of_episodes) }
                    if (!d.genre?.length && t.genres?.length) { set.genre = normalizeGenres(t.genres.map(g => g.name)); bump('genre') }
                } else bump('notOnTmdb')
            }

            if (d.type === 'TV_SERIE' && ['WATCHING', 'WAITING'].includes(d.status) && d.airCheckedAt !== null) {
                set.airCheckedAt = null; bump('airingSyncQueued')
            }

            if (Object.keys(set).length) {
                updated++
                if (APPLY) await tvs.updateOne({ _id: d._id }, { $set: set })
            }
        } catch (e) {
            failed++
            console.warn(`  skipped "${d.title}": ${e.message}`)
        }
        if ((i + 1) % 25 === 0) console.log(`  ${i + 1}/${docs.length}`)
    }

    console.log(`\n${APPLY ? 'Updated' : 'Would update'} ${updated} of ${docs.length} titles${failed ? `, ${failed} failed` : ''}.`)
    console.log('Fields filled:', counts)
    if (!APPLY && updated) console.log('\nRun again with --apply to write these changes.')
    await mongoose.disconnect()
}

main().catch(async (e) => {
    console.error(e.message)
    if (/Server selection|Could not connect|ETIMEDOUT|ECONNREFUSED|timed out/i.test(e.message)) {
        console.error('Could not reach the database. Atlas needs outbound port 27017; try another network (e.g. a phone hotspot).')
    }
    await mongoose.disconnect().catch(() => {})
    process.exit(1)
})
