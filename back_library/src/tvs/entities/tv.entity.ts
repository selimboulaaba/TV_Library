import mongoose, { Document } from "mongoose";
import { TvStatus } from "./tv.status.enum";
import { TvType } from "./tv.type.enum";

// One episode reference from TMDB, kept small: enough to say "S03E01 · Name · Mar 14".
const episodeRef = new mongoose.Schema({
    season: Number,
    episode: Number,
    name: String,
    airDate: String,
}, { _id: false });

// Where the in-app player stopped: the movie, or one episode ("S02E06"), in seconds.
const playbackRef = new mongoose.Schema({
    at: String,
    position: Number,
    duration: Number,
    updatedAt: Date,
}, { _id: false });

export const tvSchema = new mongoose.Schema({
    title: { type: String, required: true },
    description: { type: String, required: false, default: '' },
    poster: { type: String, required: false, default: '' },
    backdrop: { type: String, required: false, default: '' },
    genre: { type: [String], required: true },
    date: { type: String, required: false, default: '' },
    type: { type: String, required: true, enum: Object.values(TvType) },
    tmdbId: { type: Number, required: true },
    rating: { type: Number, required: false, default: 0 },
    runtime: { type: Number, required: false, default: 0 },
    seasons: { type: Number, required: false, default: 0 },
    episodes: { type: Number, required: false, default: 0 },
    pauseAt: { type: String, required: false, default: '' },
    status: { type: String, required: false, enum: Object.values(TvStatus), default: TvStatus.TO_WATCH },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    // Airing data for series, refreshed from TMDB by the sync job.
    tmdbStatus: { type: String, required: false, default: '' },   // "Returning Series", "Ended", …
    lastAired: { type: episodeRef, required: false, default: null },  // latest episode that has aired
    nextAiring: { type: episodeRef, required: false, default: null }, // next episode scheduled to air
    upNext: { type: episodeRef, required: false, default: null },     // the episode after the user's pauseAt
    newEpisodes: { type: Boolean, required: false, default: false },  // set when Waiting → Up next
    airCheckedAt: { type: Date, required: false, default: null },
    playback: { type: playbackRef, required: false, default: null },
}, { timestamps: true });

tvSchema.index({ userId: 1, tmdbId: 1, type: 1 });
tvSchema.index({ userId: 1, status: 1, updatedAt: -1 });

export interface EpisodeRef {
    season: number;
    episode: number;
    name?: string;
    airDate?: string;
}

export interface Playback {
    at: string;
    position: number;
    duration: number;
    updatedAt?: Date;
}

export interface Tv extends Document {
    title: string;
    description: string;
    poster: string;
    backdrop: string;
    genre: string[];
    date: string;
    type: TvType;
    tmdbId: number;
    rating: number;
    runtime: number;
    seasons: number;
    episodes: number;
    pauseAt: string;
    status: TvStatus;
    userId: mongoose.Schema.Types.ObjectId;
    tmdbStatus?: string;
    lastAired?: EpisodeRef | null;
    nextAiring?: EpisodeRef | null;
    upNext?: EpisodeRef | null;
    newEpisodes?: boolean;
    airCheckedAt?: Date | null;
    playback?: Playback | null;
    createdAt?: Date;
    updatedAt?: Date;
}
