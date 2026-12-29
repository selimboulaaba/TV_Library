import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Activity } from './entities/activity.entity';
import { Tv } from '../tvs/entities/tv.entity';
import { TvType } from '../tvs/entities/tv.type.enum';

// A status change this soon after the previous one replaces it, so undo and
// quick corrections don't leave a trail. Progress keeps folding for a sitting.
const CORRECTION_MS = 10 * 60 * 1000;
const SITTING_MS = 6 * 3600 * 1000;

// Records library changes for friends' feeds. Never throws: a feed row going
// missing must not fail the change the user actually asked for.
@Injectable()
export class ActivityService {
  constructor(@InjectModel('Activity') private readonly activityModel: Model<Activity>) { }

  private base(doc: Tv) {
    return {
      userId: doc.userId,
      tvId: doc._id,
      tmdbId: doc.tmdbId,
      type: doc.type,
      title: doc.title,
      poster: doc.poster || '',
      backdrop: doc.backdrop || '',
    };
  }

  private latest(doc: Tv, kinds: string[], within: number) {
    return this.activityModel
      .findOne({ userId: doc.userId, tvId: doc._id, kind: { $in: kinds }, updatedAt: { $gt: new Date(Date.now() - within) } })
      .sort({ updatedAt: -1 });
  }

  async added(doc: Tv) {
    try {
      await this.activityModel.create({ ...this.base(doc), kind: 'added', status: doc.status });
    } catch { /* feed only */ }
  }

  // Called after a status or progress edit with the document before and after it.
  async changed(before: Tv, after: Tv) {
    try {
      if (before.status !== after.status) {
        const recent = await this.latest(after, ['added', 'status'], CORRECTION_MS);
        if (recent) await recent.updateOne({ status: after.status });
        else await this.activityModel.create({ ...this.base(after), kind: 'status', status: after.status });
      }
      // Movie "pauseAt" is a timestamp the player rewrites every few seconds, not news.
      if (after.type === TvType.TV_SERIE && after.pauseAt && before.pauseAt !== after.pauseAt) {
        const sitting = await this.latest(after, ['progress'], SITTING_MS);
        if (sitting) await sitting.updateOne({ pauseAt: after.pauseAt });
        else await this.activityModel.create({ ...this.base(after), kind: 'progress', fromAt: after.pauseAt, pauseAt: after.pauseAt });
      }
    } catch { /* feed only */ }
  }

  // Removing right after adding (the Undo on the "Added" toast) erases the trace.
  async removed(doc: Tv) {
    try {
      await this.activityModel.deleteMany({ userId: doc.userId, tvId: doc._id, createdAt: { $gt: new Date(Date.now() - CORRECTION_MS) } });
    } catch { /* feed only */ }
  }

  async partyStarted(userId: Types.ObjectId, party: { _id: unknown; tmdbId: number; type: string; title: string; poster?: string; backdrop?: string; season?: number; episode?: number }) {
    try {
      const at = party.season ? `S${String(party.season).padStart(2, '0')}E${String(party.episode).padStart(2, '0')}` : '';
      await this.activityModel.create({
        userId, kind: 'party', partyId: party._id, tmdbId: party.tmdbId, type: party.type,
        title: party.title, poster: party.poster || '', backdrop: party.backdrop || '', pauseAt: at,
      });
    } catch { /* feed only */ }
  }
}
