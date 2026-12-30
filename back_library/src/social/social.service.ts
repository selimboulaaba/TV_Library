import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Friendship } from './entities/friendship.entity';
import { Activity } from './entities/activity.entity';
import { Party, PartyImage, PartyMember, PartyMessage, PartySignal } from './entities/party.entity';
import { User } from '../tvs/entities/user.entity';
import { Tv } from '../tvs/entities/tv.entity';
import { TvsService } from '../tvs/tvs.service';
import { FilterTvDto } from '../tvs/dto/filter-tv.dto';
import { TvType } from '../tvs/entities/tv.type.enum';

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const oid = (id: string) => (Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null);

// The player saves every 15 s; a save this recent means they're watching now.
const WATCHING_NOW_MS = 3 * 60 * 1000;
// A party member who hasn't checked in for this long has left.
export const PRESENT_MS = 20 * 1000;
// An empty party closes, but not straight away: the host needs a moment to
// load it after creating it, and reloading the page leaves and rejoins.
const NEW_PARTY_GRACE_MS = 60 * 1000;
const RELOAD_GRACE_MS = 30 * 1000;
const SWEEP_EVERY_MS = 60 * 1000;

export const publicUser = (user: Pick<User, '_id' | 'username' | 'avatarSeed'>) =>
  ({ _id: user._id, username: user.username, avatarSeed: user.avatarSeed || user.username });

@Injectable()
export class SocialService {
  constructor(
    @InjectModel('Friendship') private readonly friendshipModel: Model<Friendship>,
    @InjectModel('Activity') private readonly activityModel: Model<Activity>,
    @InjectModel('User') private readonly userModel: Model<User>,
    @InjectModel('Tv') private readonly tvModel: Model<Tv>,
    @InjectModel('Party') private readonly partyModel: Model<Party>,
    @InjectModel('PartyMember') private readonly memberModel: Model<PartyMember>,
    @InjectModel('PartyMessage') private readonly messageModel: Model<PartyMessage>,
    @InjectModel('PartyImage') private readonly imageModel: Model<PartyImage>,
    @InjectModel('PartySignal') private readonly signalModel: Model<PartySignal>,
    private readonly tvsService: TvsService,
  ) { }

  private lastSweep = 0;

  // Which of these parties (all of them without `ids`) still have someone in
  // them. The empty ones are closed on the way: deleted with their chat, and
  // their feed row says who came, or disappears if no one did.
  async liveParties(ids?: Types.ObjectId[]) {
    const live = new Set<string>();
    if (ids && !ids.length) return live;
    const parties = await this.partyModel.find(ids ? { _id: { $in: ids } } : {}).select('createdAt leftAt guests').lean();
    if (!parties.length) return live;
    const present = await this.memberModel.aggregate([
      { $match: { partyId: { $in: parties.map(p => p._id) } } },
      { $match: { $expr: { $lt: [{ $subtract: ['$$NOW', '$seenAt'] }, PRESENT_MS] } } },
      { $group: { _id: '$partyId' } },
    ]);
    const here = new Set(present.map(p => String(p._id)));
    const now = Date.now();
    const dead = [];
    for (const p of parties) {
      const young = now - new Date(p.createdAt).getTime() < NEW_PARTY_GRACE_MS;
      const reloading = p.leftAt && now - new Date(p.leftAt).getTime() < RELOAD_GRACE_MS;
      if (here.has(String(p._id)) || young || reloading) live.add(String(p._id));
      else dead.push(p);
    }
    if (dead.length) await this.closeParties(dead);
    return live;
  }

  private async closeParties(parties: { _id: unknown; guests?: string[] }[]) {
    const ids = parties.map(p => p._id);
    await this.partyModel.deleteMany({ _id: { $in: ids } });
    await Promise.all([
      this.memberModel.deleteMany({ partyId: { $in: ids } }),
      this.messageModel.deleteMany({ partyId: { $in: ids } }),
      this.imageModel.deleteMany({ partyId: { $in: ids } }),
      this.signalModel.deleteMany({ partyId: { $in: ids } }),
      ...parties.map(p => (p.guests?.length
        ? this.activityModel.updateMany({ kind: 'party', partyId: p._id }, { ended: true, guests: p.guests.slice(0, 10) }, { timestamps: false })
        : this.activityModel.deleteMany({ kind: 'party', partyId: p._id }))),
    ]).catch(() => { /* cleanup only */ });
  }

  // Closes every empty party, at most once a minute (called from the pulse).
  private async sweep() {
    if (Date.now() - this.lastSweep < SWEEP_EVERY_MS) return;
    this.lastSweep = Date.now();
    await this.liveParties().catch(() => { /* next time */ });
  }

  // Feed rows for parties say whether the party can still be joined.
  private async markLive<T extends { kind: string; partyId?: unknown }>(items: T[]) {
    const ids = items.filter(i => i.kind === 'party' && i.partyId).map(i => i.partyId as Types.ObjectId);
    const live = await this.liveParties(ids);
    return items.map(i => (i.kind === 'party' ? { ...i, live: Boolean(i.partyId && live.has(String(i.partyId))) } : i));
  }

  async friendIds(userId: Types.ObjectId) {
    const rows = await this.friendshipModel
      .find({ status: 'accepted', $or: [{ requester: userId }, { recipient: userId }] })
      .select('requester recipient');
    return rows.map(r => (r.requester.equals(userId) ? r.recipient : r.requester));
  }

  async areFriends(a: Types.ObjectId, b: Types.ObjectId) {
    if (a.equals(b)) return true;
    return Boolean(await this.friendshipModel.exists({
      status: 'accepted',
      $or: [{ requester: a, recipient: b }, { requester: b, recipient: a }],
    }));
  }

  async list(userId: string) {
    const me = oid(userId);
    if (!me) return { friends: [], incoming: [], outgoing: [] };
    const rows = await this.friendshipModel.find({ $or: [{ requester: me }, { recipient: me }] }).sort({ updatedAt: -1 });
    const otherIds = rows.map(r => (r.requester.equals(me) ? r.recipient : r.requester));
    const users = await this.userModel.find({ _id: { $in: otherIds } }).select('username avatarSeed');
    const byId = new Map(users.map(u => [String(u._id), publicUser(u)]));
    const now = await this.watchingNow(otherIds);

    const friends = [], incoming = [], outgoing = [];
    for (const r of rows) {
      const other = r.requester.equals(me) ? r.recipient : r.requester;
      const user = byId.get(String(other));
      if (!user) continue;
      if (r.status === 'accepted') friends.push({ ...user, since: r.updatedAt, now: now.get(String(other)) || null });
      else if (r.recipient.equals(me)) incoming.push({ requestId: r._id, user, at: r.createdAt });
      else outgoing.push({ requestId: r._id, user, at: r.createdAt });
    }
    friends.sort((a, b) => Number(Boolean(b.now)) - Number(Boolean(a.now)) || a.username.localeCompare(b.username));
    return { friends, incoming, outgoing };
  }

  // People by username, with how they relate to you.
  async search(userId: string, q: string) {
    const me = oid(userId);
    const text = String(q || '').trim().slice(0, 40);
    if (!me || text.length < 2) return [];
    const users = await this.userModel
      .find({ _id: { $ne: me }, username: { $regex: '^' + escapeRegex(text), $options: 'i' } })
      .select('username avatarSeed')
      .limit(10);
    const rows = await this.friendshipModel.find({
      $or: [{ requester: me, recipient: { $in: users.map(u => u._id) } }, { recipient: me, requester: { $in: users.map(u => u._id) } }],
    });
    return users.map(u => {
      const r = rows.find(x => x.requester.equals(u._id as Types.ObjectId) || x.recipient.equals(u._id as Types.ObjectId));
      const relation = !r ? 'none' : r.status === 'accepted' ? 'friend' : r.requester.equals(me) ? 'outgoing' : 'incoming';
      return { ...publicUser(u), relation, requestId: r?._id || null };
    });
  }

  async request(userId: string, username: string) {
    const me = oid(userId);
    const other = await this.userModel.findOne({ username: String(username || '').trim() });
    if (!me || !other) return { success: false, message: 'No one goes by that username' };
    if ((other._id as Types.ObjectId).equals(me)) return { success: false, message: "That's you" };
    const existing = await this.friendshipModel.findOne({
      $or: [{ requester: me, recipient: other._id }, { requester: other._id, recipient: me }],
    });
    if (existing?.status === 'accepted') return { success: false, message: `You and ${other.username} are already friends` };
    if (existing && existing.requester.equals(me)) return { success: true, status: 'pending' };
    if (existing) {
      // They had already asked you: asking back is accepting.
      existing.status = 'accepted';
      await existing.save();
      return { success: true, status: 'accepted' };
    }
    await this.friendshipModel.create({ requester: me, recipient: other._id });
    return { success: true, status: 'pending' };
  }

  async respond(userId: string, requestId: string, accept: boolean) {
    const me = oid(userId), id = oid(requestId);
    if (!me || !id) return { success: false, message: 'Request not found' };
    const row = await this.friendshipModel.findOne({ _id: id, recipient: me, status: 'pending' });
    if (!row) return { success: false, message: 'That request is no longer open' };
    if (accept) { row.status = 'accepted'; await row.save(); } else await row.deleteOne();
    return { success: true };
  }

  // Unfriend, cancel your request, or decline theirs.
  async remove(userId: string, otherId: string) {
    const me = oid(userId), other = oid(otherId);
    if (!me || !other) return { success: false };
    await this.friendshipModel.deleteOne({ $or: [{ requester: me, recipient: other }, { requester: other, recipient: me }] });
    return { success: true };
  }

  // Friends' recent activity, newest first. `before` pages back in time.
  async feed(userId: string, before?: string) {
    const me = oid(userId);
    if (!me) return { items: [] };
    const ids = await this.friendIds(me);
    if (!ids.length) return { items: [], friends: 0 };
    const query: any = { userId: { $in: ids } };
    if (before && !Number.isNaN(Date.parse(before))) query.updatedAt = { $lt: new Date(before) };
    const items = await this.markLive(await this.activityModel.find(query).sort({ updatedAt: -1 }).limit(30).lean());
    const users = await this.userModel.find({ _id: { $in: [...new Set(items.map(i => String(i.userId)))] } }).select('username avatarSeed');
    const byId = new Map(users.map(u => [String(u._id), publicUser(u)]));
    return {
      friends: ids.length,
      items: items.map(i => ({ ...i, user: byId.get(String(i.userId)) || null })).filter(i => i.user),
    };
  }

  // A friend's page: who they are, counts, and what they're up to.
  async profile(userId: string, friendId: string) {
    const me = oid(userId), other = oid(friendId);
    if (!me || !other) return { success: false, message: 'Not found' };
    const user = await this.userModel.findById(other).select('username avatarSeed createdAt');
    if (!user) return { success: false, message: 'Not found' };
    if (!(await this.areFriends(me, other))) return { success: false, message: 'Only friends can see this library', user: publicUser(user) };
    const [stats, now, recent] = await Promise.all([
      this.tvsService.stats(friendId),
      this.watchingNow([other]),
      this.activityModel.find({ userId: other }).sort({ updatedAt: -1 }).limit(12).lean(),
    ]);
    return { success: true, user: { ...publicUser(user), createdAt: user.createdAt }, stats, now: now.get(friendId) || null, recent: await this.markLive(recent) };
  }

  async library(userId: string, friendId: string, filter: FilterTvDto & { friendId?: string }) {
    const me = oid(userId), other = oid(friendId);
    if (!me || !other || !(await this.areFriends(me, other))) return { shows: [], total: 0, total_pages: 0 };
    const { title, status, type, genre, sort, order, page, limit } = filter;
    return this.tvsService.findAll({ title, status, type, genre, sort, order, page, limit, userId: friendId });
  }

  // Which friends have this title, and where they are in it.
  async titleFriends(userId: string, type: TvType, tmdbId: number) {
    const me = oid(userId);
    if (!me || !Number.isFinite(tmdbId)) return [];
    const ids = await this.friendIds(me);
    if (!ids.length) return [];
    const docs = await this.tvModel
      .find({ userId: { $in: ids }, tmdbId, type })
      .select('userId status pauseAt updatedAt playback')
      .sort({ updatedAt: -1 })
      .lean();
    const users = await this.userModel.find({ _id: { $in: docs.map(d => d.userId) } }).select('username avatarSeed');
    const byId = new Map(users.map(u => [String(u._id), publicUser(u)]));
    return docs
      .map(d => ({ user: byId.get(String(d.userId)), status: d.status, pauseAt: d.pauseAt, updatedAt: d.updatedAt }))
      .filter(d => d.user);
  }

  // What each of these people is watching right now, keyed by user id:
  // a watch party they're in, or else a title whose player saved moments ago.
  async watchingNow(userIds: Types.ObjectId[]) {
    const result = new Map<string, any>();
    if (!userIds.length) return result;
    const [members, playing] = await Promise.all([
      this.memberModel.aggregate([
        { $match: { userId: { $in: userIds } } },
        { $match: { $expr: { $lt: [{ $subtract: ['$$NOW', '$seenAt'] }, PRESENT_MS] } } },
        { $project: { userId: 1, partyId: 1, at: 1 } },
      ]),
      this.tvModel.aggregate([
        { $match: { userId: { $in: userIds }, 'playback.updatedAt': { $exists: true } } },
        { $match: { $expr: { $lt: [{ $subtract: ['$$NOW', '$playback.updatedAt'] }, WATCHING_NOW_MS] } } },
        { $sort: { 'playback.updatedAt': -1 } },
        { $project: { userId: 1, tmdbId: 1, type: 1, title: 1, poster: 1, backdrop: 1, 'playback.at': 1 } },
      ]),
    ]);
    for (const t of playing) {
      const key = String(t.userId);
      if (!result.has(key)) result.set(key, { tmdbId: t.tmdbId, type: t.type, title: t.title, poster: t.poster, backdrop: t.backdrop, at: t.playback?.at || '', partyId: null });
    }
    if (members.length) {
      const parties = await this.partyModel.find({ _id: { $in: members.map(m => m.partyId) } }).select('tmdbId type title poster backdrop season episode');
      const byId = new Map(parties.map(p => [String(p._id), p]));
      for (const m of members) {
        const p = byId.get(String(m.partyId));
        if (!p) continue;
        result.set(String(m.userId), { tmdbId: p.tmdbId, type: p.type, title: p.title, poster: p.poster, backdrop: p.backdrop, at: m.at || '', partyId: p._id });
      }
    }
    return result;
  }

  // Polled by the app every few seconds: open friend requests, party
  // invitations still worth answering, and which friends are watching now.
  async pulse(userId: string) {
    const me = oid(userId);
    if (!me) return { incoming: 0, invites: [], watching: [] };
    await this.sweep();
    const ids = await this.friendIds(me);
    const [incoming, parties, now] = await Promise.all([
      this.friendshipModel.countDocuments({ recipient: me, status: 'pending' }),
      this.partyModel.find({ invited: me, createdAt: { $gt: new Date(Date.now() - 6 * 3600 * 1000) } }).sort({ createdAt: -1 }).limit(5).lean(),
      this.watchingNow(ids),
    ]);

    // Only parties someone is still in, and that you aren't in already.
    const invites = [];
    for (const p of parties) {
      const present = await this.memberModel.aggregate([
        { $match: { partyId: p._id } },
        { $match: { $expr: { $lt: [{ $subtract: ['$$NOW', '$seenAt'] }, PRESENT_MS] } } },
        { $project: { userId: 1, username: 1, avatarSeed: 1 } },
      ]);
      if (!present.length || present.some(m => m.userId.equals(me))) continue;
      const host = present.find(m => m.userId.equals(p.hostId)) || present[0];
      invites.push({
        partyId: p._id, tmdbId: p.tmdbId, type: p.type, title: p.title, poster: p.poster, backdrop: p.backdrop,
        season: p.season, episode: p.episode,
        host: { _id: host.userId, username: host.username, avatarSeed: host.avatarSeed },
        members: present.length,
      });
    }

    const users = await this.userModel.find({ _id: { $in: [...now.keys()] } }).select('username avatarSeed');
    const watching = users.map(u => ({ user: publicUser(u), ...now.get(String(u._id)) }));
    return { incoming, invites, watching };
  }
}
