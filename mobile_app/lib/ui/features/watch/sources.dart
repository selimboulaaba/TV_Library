import 'dart:convert';

// Third-party embed players, best first (same list as the website's
// lib/sources.js). These hosts move domains often; update them here.
//   tracks: the player reports its position, so your spot saves itself
//   resumes: it accepts a start time
//   autoplay: the URL parameter that makes it start by itself (watch-party
//             automatic sync needs it together with `resumes`)
class Source {
  const Source({required this.id, required this.label, required this.movie, required this.tv, this.tracks = false, this.resumes = false, this.autoplay});
  final String id;
  final String label;
  final bool tracks;
  final bool resumes;
  final String? autoplay;
  final String Function(int id) movie;
  final String Function(int id, int s, int e) tv;

  bool get autoStarts => autoplay != null && resumes;

  String url(String type, int id, {int season = 1, int episode = 1, int start = 0, bool play = false}) {
    final base = Uri.parse(type == 'TV_SERIE' ? tv(id, season, episode) : movie(id));
    final query = {
      ...base.queryParameters,
      if (resumes && start > 0) 'startAt': '$start',
      if (play && autoplay != null) autoplay!: 'true',
    };
    return base.replace(queryParameters: query.isEmpty ? null : query).toString();
  }
}

final sources = <Source>[
  Source(id: 'vidlink', label: 'VidLink', tracks: true, resumes: true, autoplay: 'autoplay',
      movie: (id) => 'https://vidlink.pro/movie/$id', tv: (id, se, e) => 'https://vidlink.pro/tv/$id/$se/$e'),
  Source(id: 'vidfast', label: 'VidFast', tracks: true, resumes: true, autoplay: 'autoPlay',
      movie: (id) => 'https://vidfast.vc/movie/$id', tv: (id, se, e) => 'https://vidfast.vc/tv/$id/$se/$e'),
  Source(id: 'vidnest', label: 'VidNest', tracks: true, resumes: true, autoplay: 'autoplay',
      movie: (id) => 'https://vidnest.fun/movie/$id', tv: (id, se, e) => 'https://vidnest.fun/tv/$id/$se/$e'),
  Source(id: 'vidrock', label: 'VidRock', tracks: true,
      movie: (id) => 'https://vidrock.net/movie/$id', tv: (id, se, e) => 'https://vidrock.net/tv/$id/$se/$e'),
  Source(id: 'bingeapi', label: 'BingeAPI', tracks: true,
      movie: (id) => 'https://bingeapi.st/embed/movie/$id?theme=dark', tv: (id, se, e) => 'https://bingeapi.st/embed/tv/$id/$se/$e?theme=dark'),
  Source(id: 'vixsrc', label: 'VixSrc', tracks: true,
      movie: (id) => 'https://vixsrc.to/movie/$id', tv: (id, se, e) => 'https://vixsrc.to/tv/$id/$se/$e'),
  Source(id: 'vidup', label: 'VidUp', resumes: true,
      movie: (id) => 'https://vidup.to/movie/$id', tv: (id, se, e) => 'https://vidup.to/tv/$id/$se/$e'),
  Source(id: 'vsembed', label: 'VSEmbed',
      movie: (id) => 'https://vsembed.ru/embed/movie/$id/', tv: (id, se, e) => 'https://vsembed.ru/embed/tv/$id/$se/$e/'),
  Source(id: 'vidzee', label: 'VidZee',
      movie: (id) => 'https://player.vidzee.wtf/embed/movie/$id', tv: (id, se, e) => 'https://player.vidzee.wtf/embed/tv/$id/$se/$e'),
  Source(id: 'vidapi', label: 'VidAPI',
      movie: (id) => 'https://stream.vidapi.site/vkng?tmdb=$id', tv: (id, se, e) => 'https://stream.vidapi.site/vkng?tmdb=$id&season=$se&episode=$e'),
  Source(id: 'framex', label: 'FrameX',
      movie: (id) => 'https://framextv.app/embed/$id', tv: (id, se, e) => 'https://framextv.app/embed/$id/$se/$e'),
];

Source sourceById(String? id) => sources.firstWhere((s) => s.id == id, orElse: () => sources.first);

class PlayerMessage {
  PlayerMessage({this.time, this.duration, this.ended = false});
  final double? time;
  final double? duration;
  final bool ended;
}

double? _num(dynamic v) => v is num ? v.toDouble() : double.tryParse('$v');

// Players announce their position in one of three shapes (see sources.js).
PlayerMessage? readPlayerMessage(String raw) {
  dynamic msg;
  try {
    msg = jsonDecode(raw);
    if (msg is String) msg = jsonDecode(msg);
  } catch (_) {
    return null;
  }
  if (msg is! Map) return null;
  if (msg['source'] == 'bingeapi_player') {
    return switch (msg['event']) {
      'time' || 'seek' => PlayerMessage(time: _num(msg['info'])),
      'duration' => PlayerMessage(duration: _num(msg['info'])),
      'ended' => PlayerMessage(ended: true),
      _ => null,
    };
  }
  if (msg['type'] == 'PLAYER_EVENT') {
    final d = msg['data'] ?? msg['event'];
    if (d is! Map) return null;
    return PlayerMessage(time: _num(d['currentTime']), duration: _num(d['duration']), ended: d['event'] == 'ended');
  }
  return null;
}
