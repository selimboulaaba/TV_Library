import { Injectable } from '@nestjs/common';
import { CreateTvDto } from './dto/create-tv.dto';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { Tv } from './entities/tv.entity';
import { FilterTvDto } from './dto/filter-tv.dto';
import { TvStatus } from './entities/tv.status.enum';
import { TvType } from './entities/tv.type.enum';
import { CreateUserDto } from './dto/create-user.dto';
import { LoginUserDto } from './dto/login.dto';
import { User } from './entities/user.entity';
import { UpdateTvDto } from './dto/update-tv.dto';
import { mapLimit, normalizeGenres, tmdb, toEpisodeRef } from './tmdb';
import { EpisodeRef } from './entities/tv.entity';
import { ActivityService } from '../social/activity.service';

const scrypt = promisify(scryptCb) as (password: string, salt: string, keylen: number) => Promise<Buffer>;

// Order used by the "smart" sort: in-progress first, finished and abandoned last.
const STATUS_RANK = [TvStatus.WATCHING, TvStatus.TO_WATCH, TvStatus.WAITING, TvStatus.COMPLETED, TvStatus.DROPPED];

// "S02E05", "s2 e5", "2x05" → { season: 2, episode: 5 }
function parseEpisode(value?: string) {
  const match = String(value || '').match(/s?\s*(\d{1,3})\s*[ex×]\s*(\d{1,4})/i);
  return match ? { season: Number(match[1]), episode: Number(match[2]) } : null;
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt}$${hash.toString('hex')}`;
}

async function verifyPassword(password: string, stored: string) {
  if (!stored.startsWith('scrypt$')) {
    // Legacy plain-text password: compare directly, caller re-hashes on success.
    return password === stored;
  }
  const [, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash, 'hex');
  const actual = await scrypt(password, salt, expected.length);
  return timingSafeEqual(expected, actual);
}

@Injectable()
export class TvsService {
  constructor(
    @InjectModel('Tv') private readonly tvModel: Model<Tv>,
    @InjectModel('User') private readonly userModel: Model<User>,
    private readonly activity: ActivityService,
  ) { }

  async create(createTvDto: CreateTvDto) {
    try {
      const show = await this.findbyTMDBId(createTvDto.tmdbId, createTvDto.type, createTvDto.userId)
      if (show) {
        return { success: false, message: "Already in your library" }
      }
      const createdTv = await new this.tvModel({ ...createTvDto, genre: normalizeGenres(createTvDto.genre) }).save();
      await this.activity.added(createdTv);
      return { success: true, show: createdTv };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  async findbyTMDBId(tmdbId: number, type: TvType, userId?: string) {
    try {
      const query: any = { tmdbId, type };
      if (userId && Types.ObjectId.isValid(userId)) {
        query.userId = new Types.ObjectId(userId);
      }
      return await this.tvModel.findOne(query)
    } catch (error) {
      return null;
    }
  }

  async findAll(filter: FilterTvDto) {
    try {
      const limit = Math.min(Math.max(Number(filter.limit) || 24, 1), 100);
      const page = Math.max(Number(filter.page) || 1, 1);
      const direction = filter.order === 'asc' ? 1 : -1;

      const query: any = {};
      if (filter.title) {
        query.title = { $regex: escapeRegex(filter.title), $options: 'i' };
      }
      if (filter.status) {
        query.status = filter.status;
      }
      if (filter.type) {
        query.type = filter.type;
      }
      if (filter.genre) {
        query.genre = filter.genre;
      }
      if (filter.userId && Types.ObjectId.isValid(filter.userId)) {
        query.userId = new Types.ObjectId(filter.userId);
      } else {
        return { shows: [], total_pages: 0, total: 0 };
      }

      let sort: Record<string, 1 | -1>;
      switch (filter.sort) {
        case 'updated': sort = { lastTouched: direction, _id: -1 }; break;
        case 'added': sort = { _id: direction }; break;
        case 'title': sort = { titleKey: filter.order === 'desc' ? -1 : 1, _id: -1 }; break;
        case 'year': sort = { date: direction, _id: -1 }; break;
        case 'rating': sort = { rating: direction, _id: -1 }; break;
        default: sort = { statusRank: 1, lastTouched: -1, _id: -1 };
      }

      const pipeline = [
        { $match: query },
        {
          $addFields: {
            statusRank: { $indexOfArray: [STATUS_RANK, '$status'] },
            // Documents saved before timestamps existed fall back to their creation time.
            lastTouched: { $ifNull: ['$updatedAt', { $toDate: '$_id' }] },
            titleKey: { $toLower: '$title' },
          }
        },
        { $sort: sort },
        { $skip: limit * (page - 1) },
        { $limit: limit },
        { $project: { statusRank: 0, titleKey: 0 } }
      ] as any[];

      const [shows, total] = await Promise.all([
        this.tvModel.aggregate(pipeline),
        this.tvModel.countDocuments(query),
      ]);

      return { shows, total, total_pages: Math.ceil(total / limit) };
    } catch (error) {
      return { shows: [], total_pages: 0, total: 0, error: error.message };
    }
  }

  // Counts per status, type and genre. With `type`, everything is scoped to it,
  // so a Movies-only view shows only movie genres and movie counts.
  async stats(userId: string, type?: TvType) {
    if (!Types.ObjectId.isValid(userId)) {
      return { total: 0, status: {}, type: {}, genres: [] };
    }
    const match: any = { userId: new Types.ObjectId(userId) };
    if (type && Object.values(TvType).includes(type)) match.type = type;
    const [byStatus, byType, byGenre, total] = await Promise.all([
      this.tvModel.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      this.tvModel.aggregate([{ $match: match }, { $group: { _id: '$type', count: { $sum: 1 } } }]),
      this.tvModel.aggregate([
        { $match: match },
        { $unwind: '$genre' },
        { $group: { _id: '$genre', count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
      ]),
      this.tvModel.countDocuments(match),
    ]);
    const toMap = (rows: { _id: string; count: number }[]) =>
      Object.fromEntries(rows.filter(r => r._id).map(r => [r._id, r.count]));
    return {
      total,
      status: toMap(byStatus),
      type: toMap(byType),
      genres: byGenre.map(g => ({ name: g._id, count: g.count })),
    };
  }

  // Refresh airing data for a user's in-progress and waiting series from TMDB.
  // Only titles not checked in the last 6 hours (or invalidated by an edit) are
  // fetched, at most 20 per call, so this is cheap to call on every visit.
  // A Waiting series with a newly aired episode moves to Up next and is flagged.
  async syncAiring(userId: string) {
    if (!Types.ObjectId.isValid(userId) || !process.env.TMDB_TOKEN) {
      return { checked: 0, moved: 0, skipped: !process.env.TMDB_TOKEN ? 'TMDB_TOKEN not set' : 'bad user' };
    }
    const staleBefore = new Date(Date.now() - 6 * 3600 * 1000);
    const docs = await this.tvModel
      .find({
        userId: new Types.ObjectId(userId),
        type: TvType.TV_SERIE,
        status: { $in: [TvStatus.WATCHING, TvStatus.WAITING] },
        $or: [{ airCheckedAt: null }, { airCheckedAt: { $exists: false } }, { airCheckedAt: { $lt: staleBefore } }],
      })
      .sort({ airCheckedAt: 1 })
      .limit(20);

    const today = new Date().toISOString().slice(0, 10);
    const aired = (e?: EpisodeRef | null) => Boolean(e?.airDate && e.airDate <= today);
    const after = (a?: EpisodeRef | null, b?: EpisodeRef | null) =>
      Boolean(a && b && (a.season > b.season || (a.season === b.season && a.episode > b.episode)));

    const results = await mapLimit(docs, 4, async (doc) => {
      try {
        const paused = parseEpisode(doc.pauseAt);
        const season = paused?.season || 1;
        const details = await tmdb(`tv/${doc.tmdbId}`, { append_to_response: `season/${season},season/${season + 1}` });

        const lastAired = toEpisodeRef(details.last_episode_to_air);
        const nextAiring = toEpisodeRef(details.next_episode_to_air);
        const inSeason = (details[`season/${season}`]?.episodes || []) as any[];
        const nextInSeason = inSeason.find(e => e.episode_number === (paused?.episode || 0) + 1);
        const firstOfNext = (details[`season/${season + 1}`]?.episodes || [])[0];
        const upNext = toEpisodeRef(nextInSeason || firstOfNext);

        const changes: Record<string, unknown> = {
          tmdbStatus: details.status || '',
          lastAired,
          nextAiring,
          upNext,
          airCheckedAt: new Date(),
          seasons: details.number_of_seasons || doc.seasons,
          episodes: details.number_of_episodes || doc.episodes,
        };
        if (!doc.backdrop && details.backdrop_path) changes.backdrop = details.backdrop_path;
        if (!doc.rating && details.vote_average) changes.rating = details.vote_average;

        // With a recorded position, the next episode having aired is the signal.
        // Without one, only an episode newer than the last check counts, so a show
        // you're already caught up on doesn't get flagged on its first check.
        const hasNew = doc.status === TvStatus.WAITING && (
          paused ? aired(upNext) : Boolean(doc.lastAired) && after(lastAired, doc.lastAired) && aired(lastAired)
        );
        if (hasNew) {
          await this.tvModel.updateOne({ _id: doc._id }, { ...changes, status: TvStatus.TO_WATCH, newEpisodes: true });
          return 'moved';
        }
        await this.tvModel.updateOne({ _id: doc._id }, changes, { timestamps: false });
        return 'checked';
      } catch {
        // Leave it for the next sync; one bad title shouldn't stop the rest.
        return 'failed';
      }
    });

    return {
      checked: results.filter(r => r !== 'failed').length,
      moved: results.filter(r => r === 'moved').length,
      failed: results.filter(r => r === 'failed').length,
    };
  }

  async update(id: string, changes: UpdateTvDto) {
    try {
      const allowed: UpdateTvDto = {};
      if (changes.status !== undefined) {
        if (!Object.values(TvStatus).includes(changes.status)) {
          return { success: false, message: 'Unknown status' };
        }
        allowed.status = changes.status;
      }
      if (changes.pauseAt !== undefined) {
        allowed.pauseAt = String(changes.pauseAt).slice(0, 40);
      }
      // Any status or progress change acknowledges new episodes and makes the
      // next sync recompute what's up next from the new position.
      const reset = allowed.status !== undefined || allowed.pauseAt !== undefined ? { newEpisodes: false, airCheckedAt: null } : {};
      if (changes.playback !== undefined) {
        const p = changes.playback;
        const position = Number(p?.position), duration = Number(p?.duration);
        allowed.playback = p && Number.isFinite(position) && Number.isFinite(duration) && position >= 0 && duration > 0
          ? { at: String(p.at || '').slice(0, 12), position: Math.round(position), duration: Math.round(duration), updatedAt: new Date() }
          : null;
      }
      // The previous version tells friends' feeds what actually changed.
      const before = allowed.status !== undefined || allowed.pauseAt !== undefined ? await this.tvModel.findById(id) : null;
      const show = await this.tvModel.findByIdAndUpdate(id, { ...allowed, ...reset }, { new: true })
      if (show) {
        if (before) await this.activity.changed(before, show);
        return { success: true, show };
      }
      return { success: false, message: 'Title not found' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  // Fills artwork/facts missing on older documents without counting as a user update.
  async refreshMeta(id: string, meta: Partial<Pick<Tv, 'poster' | 'backdrop' | 'rating' | 'runtime' | 'seasons' | 'episodes' | 'description'>>) {
    try {
      const allowed: Record<string, unknown> = {};
      for (const key of ['poster', 'backdrop', 'description'] as const) {
        if (typeof meta[key] === 'string') allowed[key] = meta[key];
      }
      for (const key of ['rating', 'runtime', 'seasons', 'episodes'] as const) {
        if (Number.isFinite(Number(meta[key]))) allowed[key] = Number(meta[key]);
      }
      const show = await this.tvModel.findByIdAndUpdate(id, allowed, { new: true, timestamps: false });
      return show ? { success: true, show } : { success: false, message: 'Title not found' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  // Library state for a batch of TMDB results, keyed "TYPE:tmdbId".
  async owned(userId: string, items: { tmdbId: number; type: TvType }[]) {
    if (!Types.ObjectId.isValid(userId) || !Array.isArray(items) || items.length === 0) {
      return {};
    }
    const docs = await this.tvModel
      .find({
        userId: new Types.ObjectId(userId),
        $or: items.slice(0, 100).map(i => ({ tmdbId: Number(i.tmdbId), type: i.type })),
      })
      .select('_id tmdbId type status pauseAt');
    return Object.fromEntries(docs.map(d => [`${d.type}:${d.tmdbId}`, { _id: d._id, status: d.status, pauseAt: d.pauseAt }]));
  }

  updatePausedAt(id: string, pauseAt: string) {
    return this.update(id, { pauseAt });
  }

  updateStatus(id: string, status: TvStatus) {
    return this.update(id, { status });
  }

  async remove(id: string) {
    try {
      const show = await this.tvModel.findByIdAndDelete(id)
      if (show) {
        await this.activity.removed(show);
        return { success: true, show };
      }
      return { success: false, message: 'Title not found' };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  private publicUser(user: User) {
    return { _id: user._id, username: user.username, avatarSeed: user.avatarSeed || user.username };
  }

  async getUser(id: string) {
    if (!Types.ObjectId.isValid(id)) return { success: false, message: 'User not found' };
    const user = await this.userModel.findById(id);
    return user ? { success: true, data: this.publicUser(user) } : { success: false, message: 'User not found' };
  }

  async setAvatar(id: string, seed: string) {
    const clean = String(seed || '').trim().slice(0, 64);
    if (!Types.ObjectId.isValid(id) || !clean) return { success: false, message: 'Invalid avatar' };
    const user = await this.userModel.findByIdAndUpdate(id, { avatarSeed: clean }, { new: true });
    return user ? { success: true, data: this.publicUser(user) } : { success: false, message: 'User not found' };
  }

  // Change username and/or password. Both need the current password. A
  // username change keeps the same face: an avatar that followed the old name
  // is pinned to it.
  async updateAccount(id: string, body: { currentPassword: string; username?: string; newPassword?: string }) {
    try {
      if (!Types.ObjectId.isValid(id)) return { success: false, message: 'User not found' };
      const user = await this.userModel.findById(id);
      if (!user) return { success: false, message: 'User not found' };
      if (!(await verifyPassword(body.currentPassword || '', user.password))) {
        return { success: false, field: 'currentPassword', message: 'Your current password is wrong' };
      }

      const username = body.username === undefined ? user.username : String(body.username).trim();
      if (username !== user.username) {
        if (username.length < 3) return { success: false, field: 'username', message: 'Username needs at least 3 characters' };
        if (await this.userModel.exists({ username, _id: { $ne: user._id } })) {
          return { success: false, field: 'username', message: 'That username is taken' };
        }
        if (!user.avatarSeed) user.avatarSeed = user.username;
        user.username = username;
      }

      if (body.newPassword) {
        if (body.newPassword.length < 6) return { success: false, field: 'newPassword', message: 'Password needs at least 6 characters' };
        user.password = await hashPassword(body.newPassword);
      } else if (!user.password.startsWith('scrypt$')) {
        // Old plain-text password, verified above: store it hashed now.
        user.password = await hashPassword(body.currentPassword);
      }

      await user.save();
      return { success: true, data: this.publicUser(user) };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  async createUser(createUserDto: CreateUserDto) {
    try {
      const username = (createUserDto.username || '').trim();
      const password = createUserDto.password || '';
      if (username.length < 3) {
        return { success: false, message: 'Username needs at least 3 characters' };
      }
      if (password.length < 6) {
        return { success: false, message: 'Password needs at least 6 characters' };
      }
      if (await this.userModel.exists({ username })) {
        return { success: false, message: 'That username is taken' };
      }
      await new this.userModel({ username, password: await hashPassword(password) }).save();
      return { success: true };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }

  async login(loginUserDto: LoginUserDto) {
    try {
      const user = await this.userModel.findOne({ username: (loginUserDto.username || '').trim() });
      if (!user || !(await verifyPassword(loginUserDto.password || '', user.password))) {
        return { success: false, message: 'Wrong username or password' };
      }
      if (!user.password.startsWith('scrypt$')) {
        user.password = await hashPassword(loginUserDto.password);
        await user.save();
      }
      return { success: true, data: this.publicUser(user) };
    } catch (error) {
      return { success: false, message: error.message };
    }
  }
}
