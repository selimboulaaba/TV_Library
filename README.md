# WatchLibrary

[![Website](https://img.shields.io/website?url=https://watchlibrary.vercel.app)](https://watchlibrary.vercel.app/)

## About

**WatchLibrary** is a platform that allows me to manage my personal watchlist of movies and TV series. Easily add, remove, and track what I plan to watch. The application provides a simple interface to organize my watchlist by genre, release date, and more.

## Features

- **Home** opens on what you're watching: the latest in-progress title with "Next episode", then shelves for Continue watching, Up next, Waiting for new episodes, Recently finished, and Trending this week. Each shelf is ordered by most recently updated.
- **Library** with status tabs and counts, search, movie/series filter, genre filter, six sort orders (by status then recent, recently updated, recently added, title, release date, TMDB rating), and a grid or list view (the choice is remembered). The default sort groups the page by status.
- **Update in place**: every poster has quick actions (next episode, change status, remove). The list view edits status inline. Every change or removal can be undone from its toast.
- **Progress tracking**: season/episode steppers bounded by TMDB episode counts. "Next episode" rolls over into the next season and marks a series completed after its last episode.
- **Discover**: live TMDB search across movies and series, one-tap add to any status, and badges on titles already in your library.
- **Title pages**: trailer, certification, seasons, cast, where to watch (via JustWatch, for your region), and similar titles.
- Responsive, with a side rail on desktop and a bottom bar on phones. Keyboard accessible, and respects reduced motion.
- Powered by the [TMDB API](https://www.themoviedb.org/documentation/api).

## Environment

Frontend (`front_library/.env`): `VITE_BACK_URL` (API base URL), `VITE_TOKEN_TMDB` (TMDB read access token). Optional: `VITE_TMDB_URL`, `VITE_TMDB_IMG` to point at a different TMDB host.

Backend (`back_library/.env`): `MONGO_URI`, `FRONT_URL` (CORS origin).

Passwords are hashed with scrypt. Older plain-text passwords keep working and are re-hashed on the user's next sign-in.

## Technologies Used

- **Frontend**: React, Tailwind CSS
- **Backend**: Node.js, NestJS
- **Database**: MongoDB
- **API**: TMDB API
- **Hosting**: Vercel

## API Reference

- **TMDB API**: The TMDB API is used to fetch movie and TV series data, such as titles, genres, release dates, and other details. You can sign up for an API key and view the documentation [here](https://www.themoviedb.org/documentation/api).

## Project Link

You can access the **WatchLibrary** application [here](https://watchlibrary.vercel.app/).
