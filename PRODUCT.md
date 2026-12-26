# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
The owner plus a small circle of friends and family. Each person keeps their own private library under their own account. They open it on a laptop or phone, usually in the evening, to decide what to watch, to note where they stopped, or to save something they just heard about.

## Product Purpose
TV Library is a personal watch tracker for movies and TV series. It answers four everyday questions: what should I watch next, where did I stop, how do I save this title I just heard about, and what have I already watched. Success means opening the app and acting within seconds, without hunting through pages.

## Positioning
A private shelf rather than a social network or a streaming catalogue: no feeds, no ratings for others, no recommendations engine. The library is organised around the owner's own progress (status, the episode they paused at, when they last touched it), with TMDB supplying artwork and facts.

## Operating Context
- Titles are found through TMDB search and saved with type (movie / series), status, and a free-text "paused at" marker such as S02E05.
- Statuses: To Watch, Watching, Waiting (for a new season or release), Completed, Dropped.
- Typical session: open library → see what is in progress → pick or update → close. Adding titles happens from conversations, so search must be fast on phone.

## Capabilities and Constraints
- Frontend: React 18 + Vite + Tailwind, framer-motion, react-router. Backend: NestJS + MongoDB (Mongoose). Deployed on Vercel.
- Data from TMDB (posters, backdrops, overview, genres, seasons, trailers, cast, recommendations, where to watch). Additional TMDB data may be used freely.
- Backend may be changed; existing stored documents must stay readable.
- Library ordering: combine recency (last updated) with status grouping; offer a sort control and both grid and list views.
- Authentication is a simple username/password with the user id stored locally (not a hardened auth system).

## Brand Commitments
Name: "TV Library". No other binding brand assets; the existing logo files in `front_library/public` are placeholders.

## Evidence on Hand
Real content comes from TMDB at runtime. No testimonials, user counts, or claims exist and none should be invented.

## Product Principles
1. Progress first: what I'm watching and where I stopped is always the first thing visible.
2. One step to update: status and episode changes happen in place, without navigating away.
3. The artwork is the interface: posters and backdrops carry recognition; chrome stays quiet.
4. Fast on a phone: search, add, and update must work one-handed.
5. My shelf, not a feed: nothing social, nothing that asks for attention it hasn't earned.
