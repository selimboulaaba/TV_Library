import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomBytes } from 'crypto';
import { Party, PartyMember, PartyMessage, PartySignal } from './entities/party.entity';
import { User } from '../tvs/entities/user.entity';
import { TvType } from '../tvs/entities/tv.type.enum';
import { ActivityService } from './activity.service';
import { PRESENT_MS, SocialService } from './social.service';

const oid = (id: string) => (Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null);
const PARTY_LIFETIME_MS = 2 * 24 * 3600 * 1000;
// How long before a cue takes effect: a sync gives everyone time to load the
// player; a resume only a moment to show who resumed; a pause is immediate.
const CUE_LEAD_MS = { sync: 6000, resume: 3000, pause: 0 };
type CueKind = keyof typeof CUE_LEAD_MS;
const pad = (n: number) => String(n).padStart(2, '0');
const num = (v: unknown, max: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), max) : 0;
};
// Values written through an update pipeline: $literal stops a name such as
// "$bob" from being read as a field path.
const lit = (v: unknown) => ({ $literal: v });

export interface MemberState {
  time?: number;
  duration?: number;
  playing?: boolean;
  at?: string;
  callId?: string;
  mic?: boolean;
  cam?: boolean;
}

@Injectable()
export class PartyService {
  constructor(
    @InjectModel('Party') private readonly partyModel: Model<Party>,
    @InjectModel('PartyMember') private readonly memberModel: Model<PartyMember>,
    @InjectModel('PartyMessage') private readonly messageModel: Model<PartyMessage>,
    @InjectModel('PartySignal') private readonly signalModel: Model<PartySignal>,
    @InjectModel('User') private readonly userModel: Model<User>,
    private readonly social: SocialService,
    private readonly activity: ActivityService,
  ) { }

  private async say(partyId: Types.ObjectId, text: string, user?: { _id: unknown; username: string } | null, kind: 'chat' | 'system' = 'system') {
    const party = await this.partyModel.findByIdAndUpdate(partyId, { $inc: { seq: 1 } }, { new: true, timestamps: false }).select('seq');
    if (!party) return null;
    return this.messageModel.create({ partyId, seq: party.seq, userId: user?._id || null, username: user?.username || '', kind, text });
  }

  // The host, anyone invited, and the host's friends may join.
  private async mayJoin(party: Party, userId: Types.ObjectId) {
    if (party.hostId.equals(userId) || party.invited.some(i => i.equals(userId))) return true;
    return this.social.areFriends(party.hostId, userId);
  }

  async create(userId: string, body: { tmdbId: number; type: TvType; title: string; poster?: string; backdrop?: string; season?: number; episode?: number; source?: string; invite?: string[] }) {
    const me = oid(userId);
    const user = me && await this.userModel.findById(me).select('username avatarSeed');
    if (!user) return { success: false, message: 'Sign in again to start a party' };
    if (!Number.isFinite(Number(body.tmdbId)) || !Object.values(TvType).includes(body.type) || !body.title) {
      return { success: false, message: 'Pick something to watch first' };
    }
    const friends = await this.social.friendIds(me);
    const invited = (body.invite || []).filter(id => friends.some(f => f.equals(id)));
    const isSeries = body.type === TvType.TV_SERIE;
    const party = await this.partyModel.create({
      hostId: me,
      tmdbId: Number(body.tmdbId),
      type: body.type,
      title: String(body.title).slice(0, 200),
      poster: String(body.poster || '').slice(0, 200),
      backdrop: String(body.backdrop || '').slice(0, 200),
      season: isSeries ? num(body.season, 999) || 1 : 0,
      episode: isSeries ? num(body.episode, 9999) || 1 : 0,
      source: String(body.source || '').slice(0, 40),
      invited: invited.map(id => new Types.ObjectId(id)),
      expiresAt: new Date(Date.now() + PARTY_LIFETIME_MS),
    });
    await this.say(party._id as Types.ObjectId, `${user.username} started the party`);
    await this.activity.partyStarted(me, party);
    return { success: true, party: { _id: party._id } };
  }

  async invite(partyId: string, userId: string, friendIds: string[]) {
    const id = oid(partyId), me = oid(userId);
    if (!id || !me) return { success: false };
    const friends = await this.social.friendIds(me);
    const ids = (friendIds || []).filter(f => friends.some(x => x.equals(f))).map(f => new Types.ObjectId(f));
    if (!ids.length) return { success: false, message: 'Pick at least one friend' };
    const party = await this.partyModel.findByIdAndUpdate(id, { $addToSet: { invited: { $each: ids } } }, { new: true });
    return party ? { success: true, invited: party.invited } : { success: false, message: 'This party has ended' };
  }

  // Heartbeat, about once a second per person: stores where your player is
  // and whether you're in the call, and returns the party, who's here, new
  // chat since message `after`, and any call offers/answers addressed to you.
  // `join` is sent on the first heartbeat; later ones only touch an existing row.
  async sync(partyId: string, userId: string, state: MemberState = {}, after = 0, join = false) {
    const id = oid(partyId), me = oid(userId);
    if (!id || !me) return { success: false, gone: true };

    const fields = {
      time: lit(num(state.time, 1e6)),
      duration: lit(num(state.duration, 1e6)),
      playing: lit(Boolean(state.playing)),
      at: lit(String(state.at || '').slice(0, 12)),
      callId: lit(String(state.callId || '').slice(0, 40)),
      mic: lit(Boolean(state.mic)),
      cam: lit(Boolean(state.cam)),
      seenAt: '$$NOW',
    };

    if (join) {
      const party = await this.partyModel.findById(id);
      if (!party) return { success: false, gone: true };
      if (!(await this.mayJoin(party, me))) return { success: false, forbidden: true, message: 'Only friends of the host can join this party' };
      const user = await this.userModel.findById(me).select('username avatarSeed');
      if (!user) return { success: false, forbidden: true };
      const res = await this.memberModel.updateOne(
        { partyId: id, userId: me },
        [{ $set: { ...fields, username: lit(user.username), avatarSeed: lit(user.avatarSeed || user.username) } }],
        { upsert: true },
      );
      if (res.upsertedCount) await this.say(id, `${user.username} joined`);
    } else {
      const res = await this.memberModel.updateOne({ partyId: id, userId: me }, [{ $set: fields }]);
      if (!res.matchedCount) return { success: false, rejoin: true };
    }

    const [[party], members] = await Promise.all([
      this.partyModel.aggregate([
        { $match: { _id: id } },
        // Milliseconds until the countdown ends, by the database clock, so a
        // computer whose clock is off still counts down with everyone else.
        { $addFields: { cueIn: { $cond: [{ $ifNull: ['$cue.at', false] }, { $subtract: ['$cue.at', '$$NOW'] }, null] } } },
        { $project: { invited: 0, expiresAt: 0, __v: 0 } },
      ]),
      this.memberModel.aggregate([
        { $match: { partyId: id } },
        { $addFields: { age: { $subtract: ['$$NOW', '$seenAt'] } } },
        { $match: { age: { $lt: PRESENT_MS } } },
        { $sort: { _id: 1 } },
        { $project: { partyId: 0, seenAt: 0, __v: 0 } },
      ]),
    ]);
    if (!party) return { success: false, gone: true };

    const since = Number(after) || 0;
    const [messages, signals] = await Promise.all([
      party.seq > since
        ? this.messageModel.find({ partyId: id, seq: { $gt: since, $gte: party.seq - 60 } }).sort({ seq: 1 }).lean()
        : [],
      state.callId ? this.signalModel.find({ partyId: id, to: String(me), toCall: state.callId }).lean() : [],
    ]);
    if (signals.length) await this.signalModel.deleteMany({ _id: { $in: signals.map(s => s._id) } });

    return {
      success: true,
      party,
      members,
      messages,
      signals: signals.map(s => ({ from: s.from, fromCall: s.fromCall, kind: s.kind, sdp: s.sdp })),
    };
  }

  private async member(id: Types.ObjectId, me: Types.ObjectId) {
    return this.memberModel.findOne({ partyId: id, userId: me }).select('username');
  }

  // Changes everyone sees: the episode, the server, or a cue: a countdown to
  // sync, someone pausing, or someone resuming. The latest cue is also the
  // party's play state (paused after a pause, playing otherwise). Only the
  // host and the admins they picked run the party.
  async control(partyId: string, userId: string, body: { season?: number; episode?: number; source?: string; sourceLabel?: string; cue?: { position: number; kind?: CueKind } }) {
    const id = oid(partyId), me = oid(userId);
    const who = id && me && await this.member(id, me);
    if (!who) return { success: false, message: 'Join the party first' };
    const party = await this.partyModel.findById(id).select('hostId admins');
    if (!party) return { success: false, message: 'This party has ended' };
    if (!party.hostId.equals(me) && !(party.admins || []).some(a => a.equals(me))) {
      return { success: false, message: 'Only the host and admins can change this' };
    }
    const user = { _id: me, username: who.username };

    if (body.season !== undefined && body.episode !== undefined) {
      const season = num(body.season, 999), episode = num(body.episode, 9999);
      if (!season || !episode) return { success: false };
      await this.partyModel.updateOne({ _id: id }, { season, episode, cue: null });
      await this.say(id, `${user.username} switched to S${pad(season)}E${pad(episode)}`);
    }
    if (body.source !== undefined) {
      await this.partyModel.updateOne({ _id: id }, { source: String(body.source).slice(0, 40), cue: null });
      await this.say(id, `${user.username} switched the server to ${String(body.sourceLabel || body.source).slice(0, 40)}`);
    }
    if (body.cue) {
      const position = num(body.cue.position, 1e6);
      const kind: CueKind = body.cue.kind && body.cue.kind in CUE_LEAD_MS ? body.cue.kind : 'sync';
      await this.partyModel.updateOne({ _id: id }, [{
        $set: { cue: { id: lit(randomBytes(6).toString('hex')), kind: lit(kind), position: lit(position), by: lit(user.username), at: { $add: ['$$NOW', CUE_LEAD_MS[kind]] } } },
      }]);
      const spot = `${Math.floor(position / 60)}:${pad(Math.floor(position % 60))}`;
      const verb = { sync: 'synced everyone to', pause: 'paused at', resume: 'resumed at' }[kind];
      await this.say(id, `${user.username} ${verb} ${spot}`);
    }
    return { success: true };
  }

  // The host gives or takes back a member's right to run the party.
  async setAdmin(partyId: string, userId: string, memberId: string, admin: boolean) {
    const id = oid(partyId), me = oid(userId), target = oid(memberId);
    if (!id || !me || !target) return { success: false };
    const party = await this.partyModel.findById(id).select('hostId');
    if (!party) return { success: false, message: 'This party has ended' };
    if (!party.hostId.equals(me)) return { success: false, message: 'Only the host can choose admins' };
    if (party.hostId.equals(target)) return { success: false, message: 'The host can already change everything' };
    const [host, who] = await Promise.all([this.member(id, me), this.member(id, target)]);
    if (!who) return { success: false, message: "They're not in the party anymore" };
    await this.partyModel.updateOne({ _id: id }, admin ? { $addToSet: { admins: target } } : { $pull: { admins: target } });
    await this.say(id, admin ? `${host?.username || 'The host'} made ${who.username} an admin` : `${who.username} is no longer an admin`);
    return { success: true };
  }

  async message(partyId: string, userId: string, text: string) {
    const id = oid(partyId), me = oid(userId);
    const clean = String(text || '').trim().slice(0, 500);
    if (!clean) return { success: false };
    const who = id && me && await this.member(id, me);
    if (!who) return { success: false, message: 'Join the party first' };
    const msg = await this.say(id, clean, { _id: me, username: who.username }, 'chat');
    return msg ? { success: true, seq: msg.seq } : { success: false };
  }

  async signal(partyId: string, userId: string, body: { to: string; fromCall: string; toCall: string; kind: 'offer' | 'answer'; sdp: string }) {
    const id = oid(partyId), me = oid(userId);
    if (!id || !me || !oid(body.to) || !['offer', 'answer'].includes(body.kind) || !body.sdp || body.sdp.length > 30000) return { success: false };
    if (!(await this.member(id, me))) return { success: false };
    await this.signalModel.create({
      partyId: id, from: String(me), to: String(body.to),
      fromCall: String(body.fromCall).slice(0, 40), toCall: String(body.toCall).slice(0, 40),
      kind: body.kind, sdp: body.sdp,
    });
    return { success: true };
  }

  async leave(partyId: string, userId: string) {
    const id = oid(partyId), me = oid(userId);
    const who = id && me && await this.member(id, me);
    if (!who) return { success: true };
    await this.memberModel.deleteOne({ _id: who._id });
    await this.say(id, `${who.username} left`);
    return { success: true };
  }
}
