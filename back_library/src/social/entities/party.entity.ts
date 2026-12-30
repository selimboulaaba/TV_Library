import mongoose, { Document } from "mongoose";

// A watch party: what's playing and where everyone should be. Every person's
// own copy of the app talks to the same database, so these collections are the
// meeting point. Times that several computers compare (presence, countdowns)
// are written with the database clock ($$NOW), never a local one.

// "Everyone go to `position`, then press play when the countdown ends at `at`"
// (kind 'sync' or 'resume'), or "everyone stop at `position`" (kind 'pause').
const cueRef = new mongoose.Schema({
    id: String,
    kind: { type: String, default: 'sync' },
    position: Number,
    at: Date,
    by: String,
}, { _id: false });

export const partySchema = new mongoose.Schema({
    hostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tmdbId: { type: Number, required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    poster: { type: String, required: false, default: '' },
    backdrop: { type: String, required: false, default: '' },
    season: { type: Number, required: false, default: 0 },
    episode: { type: Number, required: false, default: 0 },
    source: { type: String, required: false, default: '' },
    cue: { type: cueRef, required: false, default: null },
    invited: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    // Members the host lets run the party too (sync, pause, server, episode).
    admins: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    seq: { type: Number, default: 0 }, // last chat message number
    likesRev: { type: Number, default: 0 }, // bumped on every like, so heartbeats pick up changed likes
    guests: { type: [String], default: [] }, // usernames of everyone but the host who joined
    leftAt: { type: Date, required: false, default: null }, // last time someone left (a reload leaves and rejoins)
    expiresAt: { type: Date, required: true },
}, { timestamps: true });

partySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
partySchema.index({ invited: 1, expiresAt: -1 });

// One row per person in a party, rewritten on every heartbeat.
export const partyMemberSchema = new mongoose.Schema({
    partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    username: { type: String, required: true },
    avatarSeed: { type: String, default: '' },
    seenAt: { type: Date },
    time: { type: Number, default: 0 },       // player position, seconds
    duration: { type: Number, default: 0 },
    playing: { type: Boolean, default: false },
    at: { type: String, default: '' },        // episode the player is on
    callId: { type: String, default: '' },    // set while in the voice/video call
    mic: { type: Boolean, default: false },
    cam: { type: Boolean, default: false },
});

partyMemberSchema.index({ partyId: 1, userId: 1 }, { unique: true });
partyMemberSchema.index({ userId: 1, seenAt: -1 });
partyMemberSchema.index({ seenAt: 1 }, { expireAfterSeconds: 24 * 3600 });

export const partyMessageSchema = new mongoose.Schema({
    partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
    seq: { type: Number, required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false, default: null },
    username: { type: String, default: '' },
    kind: { type: String, enum: ['chat', 'system'], default: 'chat' },
    text: { type: String, default: '' },
    // A photo sent with the message; its bytes live in PartyImage.
    image: { type: new mongoose.Schema({ id: String, w: Number, h: Number }, { _id: false }), required: false, default: null },
    likes: { type: [String], default: [] }, // user ids
    likesRev: { type: Number, default: 0 },  // the party's likesRev when these likes last changed
    createdAt: { type: Date, default: Date.now },
});

partyMessageSchema.index({ partyId: 1, seq: 1 });
partyMessageSchema.index({ partyId: 1, likesRev: 1 });
partyMessageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });

// Photos sent in the chat, served by GET /parties/images/:id so heartbeats
// stay small.
export const partyImageSchema = new mongoose.Schema({
    partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
    mime: { type: String, required: true },
    data: { type: Buffer, required: true },
    createdAt: { type: Date, default: Date.now },
});

partyImageSchema.index({ partyId: 1 });
partyImageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });

// WebRTC offers and answers between two call sessions, picked up (and
// deleted) by the recipient's next heartbeat.
export const partySignalSchema = new mongoose.Schema({
    partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
    from: { type: String, required: true },
    to: { type: String, required: true },
    fromCall: { type: String, required: true },
    toCall: { type: String, required: true },
    kind: { type: String, enum: ['offer', 'answer'], required: true },
    sdp: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
});

partySignalSchema.index({ partyId: 1, to: 1 });
partySignalSchema.index({ createdAt: 1 }, { expireAfterSeconds: 120 });

export interface Cue {
    id: string;
    kind: 'sync' | 'pause' | 'resume';
    position: number;
    at: Date;
    by: string;
}

export interface Party extends Document {
    hostId: mongoose.Types.ObjectId;
    tmdbId: number;
    type: string;
    title: string;
    poster?: string;
    backdrop?: string;
    season: number;
    episode: number;
    source: string;
    cue?: Cue | null;
    invited: mongoose.Types.ObjectId[];
    admins: mongoose.Types.ObjectId[];
    seq: number;
    likesRev: number;
    guests: string[];
    leftAt?: Date | null;
    expiresAt: Date;
    createdAt?: Date;
    updatedAt?: Date;
}

export interface PartyMember extends Document {
    partyId: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    username: string;
    avatarSeed: string;
    seenAt?: Date;
    time: number;
    duration: number;
    playing: boolean;
    at: string;
    callId: string;
    mic: boolean;
    cam: boolean;
}

export interface PartyMessage extends Document {
    partyId: mongoose.Types.ObjectId;
    seq: number;
    userId?: mongoose.Types.ObjectId | null;
    username: string;
    kind: 'chat' | 'system';
    text: string;
    image?: { id: string; w: number; h: number } | null;
    likes: string[];
    likesRev: number;
    createdAt: Date;
}

export interface PartyImage extends Document {
    partyId: mongoose.Types.ObjectId;
    mime: string;
    data: Buffer;
    createdAt: Date;
}

export interface PartySignal extends Document {
    partyId: mongoose.Types.ObjectId;
    from: string;
    to: string;
    fromCall: string;
    toCall: string;
    kind: 'offer' | 'answer';
    sdp: string;
    createdAt: Date;
}
