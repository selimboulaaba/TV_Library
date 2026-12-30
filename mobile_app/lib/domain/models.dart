// Clean models over the backend's JSON. Every field is optional on the wire,
// so the parsers default generously: older documents must stay readable.

String _s(dynamic v) => v == null ? '' : v.toString();
int _i(dynamic v) => v is num ? v.toInt() : int.tryParse(_s(v)) ?? 0;
double _d(dynamic v) => v is num ? v.toDouble() : double.tryParse(_s(v)) ?? 0;
DateTime? _t(dynamic v) => v == null ? null : DateTime.tryParse(v.toString())?.toLocal();
Map<String, dynamic>? _m(dynamic v) => v is Map ? Map<String, dynamic>.from(v) : null;

enum TitleStatus {
  watching('WATCHING', 'Watching', 'Continue watching'),
  toWatch('TO_WATCH', 'To watch', 'Up next'),
  waiting('WAITING', 'Waiting', 'Waiting for new releases'),
  completed('COMPLETED', 'Completed', 'Recently finished'),
  dropped('DROPPED', 'Dropped', 'Dropped');

  const TitleStatus(this.key, this.label, this.row);
  final String key;
  final String label;
  final String row;

  static TitleStatus from(String? key) => values.firstWhere((s) => s.key == key, orElse: () => TitleStatus.toWatch);
}

class EpisodeRef {
  EpisodeRef({required this.season, required this.episode, this.name = '', this.airDate = ''});
  final int season;
  final int episode;
  final String name;
  final String airDate;

  static EpisodeRef? fromJson(dynamic json) {
    final m = _m(json);
    if (m == null) return null;
    return EpisodeRef(season: _i(m['season']), episode: _i(m['episode']), name: _s(m['name']), airDate: _s(m['airDate']));
  }
}

class Playback {
  Playback({required this.at, required this.position, required this.duration});
  final String at;
  final double position;
  final double duration;

  static Playback? fromJson(dynamic json) {
    final m = _m(json);
    if (m == null) return null;
    return Playback(at: _s(m['at']), position: _d(m['position']), duration: _d(m['duration']));
  }
}

// A title in someone's library.
class TitleDoc {
  TitleDoc(this.raw)
      : id = _s(raw['_id']),
        title = _s(raw['title']),
        description = _s(raw['description']),
        poster = _s(raw['poster']),
        backdrop = _s(raw['backdrop']),
        genre = [for (final g in (raw['genre'] as List? ?? [])) _s(g)],
        date = _s(raw['date']),
        type = _s(raw['type']),
        tmdbId = _i(raw['tmdbId']),
        rating = _d(raw['rating']),
        seasons = _i(raw['seasons']),
        pauseAt = _s(raw['pauseAt']),
        status = TitleStatus.from(raw['status']),
        tmdbStatus = _s(raw['tmdbStatus']),
        nextAiring = EpisodeRef.fromJson(raw['nextAiring']),
        upNext = EpisodeRef.fromJson(raw['upNext']),
        newEpisodes = raw['newEpisodes'] == true,
        playback = Playback.fromJson(raw['playback']),
        updatedAt = _t(raw['updatedAt']);

  final Map<String, dynamic> raw;
  final String id;
  final String title;
  final String description;
  final String poster;
  final String backdrop;
  final List<String> genre;
  final String date;
  final String type;
  final int tmdbId;
  final double rating;
  final int seasons;
  final String pauseAt;
  final TitleStatus status;
  final String tmdbStatus;
  final EpisodeRef? nextAiring;
  final EpisodeRef? upNext;
  final bool newEpisodes;
  final Playback? playback;
  final DateTime? updatedAt;

  bool get isSeries => type == 'TV_SERIE';
}

class PublicUser {
  PublicUser({required this.id, required this.username, required this.avatarSeed});
  final String id;
  final String username;
  final String avatarSeed;

  factory PublicUser.fromJson(dynamic json) {
    final m = _m(json) ?? {};
    final name = _s(m['username']);
    final seed = _s(m['avatarSeed']);
    return PublicUser(id: _s(m['_id']), username: name, avatarSeed: seed.isEmpty ? name : seed);
  }
}

// What a friend is watching right now (a party, or a player that saved moments ago).
class NowWatching {
  NowWatching(Map<String, dynamic> m)
      : tmdbId = _i(m['tmdbId']),
        type = _s(m['type']),
        title = _s(m['title']),
        poster = _s(m['poster']),
        backdrop = _s(m['backdrop']),
        at = _s(m['at']),
        partyId = m['partyId'] == null ? null : _s(m['partyId']);
  final int tmdbId;
  final String type;
  final String title;
  final String poster;
  final String backdrop;
  final String at;
  final String? partyId;

  static NowWatching? fromJson(dynamic json) => _m(json) == null ? null : NowWatching(_m(json)!);
}

class Friend {
  Friend(Map<String, dynamic> m)
      : user = PublicUser.fromJson(m),
        now = NowWatching.fromJson(m['now']);
  final PublicUser user;
  final NowWatching? now;
}

class FriendRequest {
  FriendRequest(Map<String, dynamic> m)
      : requestId = _s(m['requestId']),
        user = PublicUser.fromJson(m['user']);
  final String requestId;
  final PublicUser user;
}

class FriendsData {
  FriendsData(Map<String, dynamic> m)
      : friends = [for (final f in (m['friends'] as List? ?? [])) Friend(Map<String, dynamic>.from(f))],
        incoming = [for (final r in (m['incoming'] as List? ?? [])) FriendRequest(Map<String, dynamic>.from(r))],
        outgoing = [for (final r in (m['outgoing'] as List? ?? [])) FriendRequest(Map<String, dynamic>.from(r))];
  final List<Friend> friends;
  final List<FriendRequest> incoming;
  final List<FriendRequest> outgoing;
}

class PersonResult {
  PersonResult(Map<String, dynamic> m)
      : user = PublicUser.fromJson(m),
        relation = _s(m['relation']);
  final PublicUser user;
  String relation; // none | friend | outgoing | incoming
}

class Activity {
  Activity(Map<String, dynamic> m)
      : id = _s(m['_id']),
        kind = _s(m['kind']),
        tmdbId = _i(m['tmdbId']),
        type = _s(m['type']),
        title = _s(m['title']),
        poster = _s(m['poster']),
        status = _s(m['status']),
        fromAt = _s(m['fromAt']),
        pauseAt = _s(m['pauseAt']),
        partyId = m['partyId'] == null ? null : _s(m['partyId']),
        live = m['live'] == true,
        guests = [for (final g in (m['guests'] as List? ?? [])) _s(g)],
        createdAt = _t(m['createdAt']),
        updatedAt = _t(m['updatedAt']),
        user = m['user'] == null ? null : PublicUser.fromJson(m['user']);
  final String id;
  final String kind;
  final int tmdbId;
  final String type;
  final String title;
  final String poster;
  final String status;
  final String fromAt;
  final String pauseAt;
  final String? partyId;
  final bool live; // a party someone is still in: it can be joined
  final List<String> guests; // who came to a party that has ended
  final DateTime? createdAt;
  final DateTime? updatedAt;
  final PublicUser? user;
}

class PartyInvite {
  PartyInvite(Map<String, dynamic> m)
      : partyId = _s(m['partyId']),
        title = _s(m['title']),
        poster = _s(m['poster']),
        season = _i(m['season']),
        episode = _i(m['episode']),
        members = _i(m['members']),
        host = PublicUser.fromJson(m['host']);
  final String partyId;
  final String title;
  final String poster;
  final int season;
  final int episode;
  final int members;
  final PublicUser host;
}

class WatchingFriend {
  WatchingFriend(Map<String, dynamic> m)
      : user = PublicUser.fromJson(m['user']),
        now = NowWatching(m);
  final PublicUser user;
  final NowWatching now;
}

class Pulse {
  Pulse(Map<String, dynamic> m)
      : incoming = _i(m['incoming']),
        invites = [for (final i in (m['invites'] as List? ?? [])) PartyInvite(Map<String, dynamic>.from(i))],
        watching = [for (final w in (m['watching'] as List? ?? [])) WatchingFriend(Map<String, dynamic>.from(w))];
  final int incoming;
  final List<PartyInvite> invites;
  final List<WatchingFriend> watching;
}

// --- Watch parties ---

// Someone synced (a countdown, then everyone plays), resumed (the same, but
// shorter) or paused (everyone stops at `position`). The latest cue is also
// the party's play state.
class Cue {
  Cue({required this.id, required this.position, required this.by, required this.deadline, this.kind = 'sync'});
  final String id;
  final String kind; // sync | pause | resume
  bool get isPause => kind == 'pause';
  final double position;
  final String by;
  final DateTime deadline; // local clock, from the database's "ms left"
}

class PartyState {
  PartyState(Map<String, dynamic> m)
      : id = _s(m['_id']),
        hostId = _s(m['hostId']),
        tmdbId = _i(m['tmdbId']),
        type = _s(m['type']),
        title = _s(m['title']),
        poster = _s(m['poster']),
        backdrop = _s(m['backdrop']),
        season = _i(m['season']),
        episode = _i(m['episode']),
        source = _s(m['source']),
        cueRaw = _m(m['cue']),
        cueIn = m['cueIn'] == null ? null : _d(m['cueIn']),
        admins = [for (final a in (m['admins'] as List? ?? [])) _s(a)];
  final String id;
  final String hostId;
  final int tmdbId;
  final String type;
  final String title;
  final String poster;
  final String backdrop;
  final int season;
  final int episode;
  final String source;
  final Map<String, dynamic>? cueRaw;
  final double? cueIn;
  final List<String> admins; // members the host lets run the party too

  bool get isSeries => type == 'TV_SERIE';

  PartyState copyWith({int? season, int? episode, String? source}) => PartyState({
        '_id': id, 'hostId': hostId, 'tmdbId': tmdbId, 'type': type, 'title': title, 'poster': poster, 'backdrop': backdrop,
        'season': season ?? this.season, 'episode': episode ?? this.episode, 'source': source ?? this.source,
        'cue': cueRaw, 'cueIn': cueIn, 'admins': admins,
      });
}

class PartyMember {
  PartyMember(Map<String, dynamic> m)
      : userId = _s(m['userId']),
        username = _s(m['username']),
        avatarSeed = _s(m['avatarSeed']).isEmpty ? _s(m['username']) : _s(m['avatarSeed']),
        time = _d(m['time']),
        duration = _d(m['duration']),
        playing = m['playing'] == true,
        at = _s(m['at']),
        callId = _s(m['callId']),
        mic = m['mic'] == true,
        cam = m['cam'] == true,
        age = _d(m['age']);
  final String userId;
  final String username;
  final String avatarSeed;
  final double time;
  final double duration;
  final bool playing;
  final String at;
  final String callId;
  final bool mic;
  final bool cam;
  final double age; // ms since their last heartbeat, by the database clock
}

// A photo in the chat, served by GET /parties/images/:id.
class PartyImage {
  PartyImage(Map<String, dynamic> m)
      : id = _s(m['id']),
        width = _d(m['w']) > 0 ? _d(m['w']) : 1,
        height = _d(m['h']) > 0 ? _d(m['h']) : 1;
  final String id;
  final double width;
  final double height;
}

class PartyMessage {
  PartyMessage(Map<String, dynamic> m)
      : seq = _i(m['seq']),
        userId = _s(m['userId']),
        username = _s(m['username']),
        kind = _s(m['kind']),
        text = _s(m['text']),
        image = _m(m['image']) == null ? null : PartyImage(_m(m['image'])!),
        likes = [for (final l in (m['likes'] as List? ?? [])) _s(l)],
        createdAt = (_t(m['createdAt']) ?? DateTime.now()).toLocal();
  final int seq;
  final String userId;
  final String username;
  final String kind;
  final String text;
  final PartyImage? image;
  List<String> likes; // user ids; changes as people like it
  final DateTime createdAt;
}
