import mongoose, { Document } from "mongoose";

// What friends see in their feed. Episode progress on the same title is folded
// into one row per sitting ("S01E03 → S01E06") instead of one row per episode.
//   added     saved a title (with the status it was saved as)
//   status    moved a title to another status
//   progress  watched episodes of a series
//   party     started a watch party (`ended` once everyone left, with who came)
export const activitySchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, required: true, enum: ['added', 'status', 'progress', 'party'] },
    tvId: { type: mongoose.Schema.Types.ObjectId, ref: 'Tv', required: false, default: null },
    tmdbId: { type: Number, required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    poster: { type: String, required: false, default: '' },
    backdrop: { type: String, required: false, default: '' },
    status: { type: String, required: false, default: '' },
    fromAt: { type: String, required: false, default: '' },  // first episode of the sitting
    pauseAt: { type: String, required: false, default: '' }, // latest episode
    partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: false, default: null },
    ended: { type: Boolean, default: false },
    guests: { type: [String], default: [] },
}, { timestamps: true });

activitySchema.index({ userId: 1, updatedAt: -1 });
activitySchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });

export interface Activity extends Document {
    userId: mongoose.Types.ObjectId;
    kind: 'added' | 'status' | 'progress' | 'party';
    tvId?: mongoose.Types.ObjectId | null;
    tmdbId: number;
    type: string;
    title: string;
    poster?: string;
    backdrop?: string;
    status?: string;
    fromAt?: string;
    pauseAt?: string;
    partyId?: mongoose.Types.ObjectId | null;
    ended?: boolean;
    guests?: string[];
    createdAt?: Date;
    updatedAt?: Date;
}
