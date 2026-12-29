// Text rules shared by every screen, matching the website's lib/format.js.
import 'models.dart';

String _pad(int n) => n.toString().padLeft(2, '0');

class Ep {
  const Ep(this.season, this.episode);
  final int season;
  final int episode;
  @override
  bool operator ==(Object other) => other is Ep && other.season == season && other.episode == episode;
  @override
  int get hashCode => Object.hash(season, episode);
  bool isAfter(Ep o) => season > o.season || (season == o.season && episode > o.episode);
}

// "S02E05", "s2 e5", "2x05" → Ep(2, 5)
Ep? parseEpisode(String? value) {
  final m = RegExp(r's?\s*(\d{1,3})\s*[ex×]\s*(\d{1,4})', caseSensitive: false).firstMatch(value ?? '');
  return m == null ? null : Ep(int.parse(m.group(1)!), int.parse(m.group(2)!));
}

String formatEpisode(Ep e) => 'S${_pad(e.season)}E${_pad(e.episode)}';

String displayEpisode(String? value) {
  final e = parseEpisode(value);
  return e == null ? (value ?? '') : 'S${_pad(e.season)} · E${_pad(e.episode)}';
}

bool isEpisodeCode(String? value) => RegExp(r'^S\d+E\d+$', caseSensitive: false).hasMatch(value ?? '');

// TMDB seasons: [{season_number, episode_count}]. Regular seasons only.
List<Map<String, dynamic>> regularSeasons(List? seasons) => [
      for (final s in (seasons ?? []))
        if ((s['season_number'] ?? 0) > 0 && (s['episode_count'] ?? 0) > 0) Map<String, dynamic>.from(s),
    ];

// Next episode, rolling into the next season. Null when the series is over.
Ep? nextEpisode(String? value, List? seasons) {
  final current = parseEpisode(value) ?? const Ep(1, 0);
  final regular = regularSeasons(seasons);
  final thisSeason = regular.where((s) => s['season_number'] == current.season).firstOrNull;
  if (thisSeason != null && current.episode >= (thisSeason['episode_count'] as int)) {
    final following = regular.where((s) => s['season_number'] == current.season + 1).firstOrNull;
    return following == null ? null : Ep(current.season + 1, 1);
  }
  return Ep(current.season, current.episode + 1);
}

Ep? previousEpisode(Ep current, List? seasons) {
  if (current.episode > 1) return Ep(current.season, current.episode - 1);
  final prev = regularSeasons(seasons).where((s) => s['season_number'] == current.season - 1).firstOrNull;
  return prev == null ? null : Ep(current.season - 1, prev['episode_count'] as int);
}

// 4325 → "1:12:05", 610 → "10:10"
String clock(num seconds) {
  final s = seconds < 0 ? 0 : seconds.floor();
  final h = s ~/ 3600, m = (s % 3600) ~/ 60, sec = s % 60;
  return h > 0 ? '$h:${_pad(m)}:${_pad(sec)}' : '$m:${_pad(sec)}';
}

String runtime(int minutes) {
  if (minutes <= 0) return '';
  final h = minutes ~/ 60, m = minutes % 60;
  return h > 0 ? (m > 0 ? '${h}h ${_pad(m)}m' : '${h}h') : '${m}m';
}

String timeLeft(double position, double duration) {
  final minutes = ((duration - position) / 60).round();
  return '${runtime(minutes < 1 ? 1 : minutes)} left';
}

// The saved player position for this movie/episode, while worth resuming.
Playback? resumePoint(TitleDoc? doc, [String at = '']) {
  final p = doc?.playback;
  if (p == null || p.at != at || p.duration <= 0) return null;
  if (p.position < 30 || p.position / p.duration > 0.95) return null;
  return p;
}

Playback? playbackInfo(TitleDoc? doc) => doc?.playback == null ? null : resumePoint(doc, doc!.playback!.at);

String _today() => DateTime.now().toIso8601String().substring(0, 10);
bool _isFuture(String? date) => date != null && date.isNotEmpty && date.compareTo(_today()) > 0;
String _code(EpisodeRef e) => 'S${_pad(e.season)}E${_pad(e.episode)}';

String playLabel(TitleDoc doc) {
  final p = playbackInfo(doc);
  if (p != null) return doc.isSeries ? 'Resume ${p.at}' : 'Resume ${clock(p.position)}';
  if (doc.isSeries && doc.pauseAt.isNotEmpty && doc.upNext != null && !_isFuture(doc.upNext!.airDate)) return 'Play ${_code(doc.upNext!)}';
  if (doc.isSeries && doc.pauseAt.isEmpty) return 'Play S01E01';
  return 'Play';
}

const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

String shortDate(String? date) {
  final d = DateTime.tryParse(date ?? '');
  if (d == null) return '';
  return d.year == DateTime.now().year ? '${_months[d.month - 1]} ${d.day}' : '${_months[d.month - 1]} ${d.day}, ${d.year}';
}

String longDate(String? date) {
  final m = RegExp(r'^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?').firstMatch(date ?? '');
  if (m == null) return '';
  final y = m.group(1)!;
  if (m.group(2) == null) return y;
  final month = _months[int.parse(m.group(2)!) - 1];
  return m.group(3) == null ? '$month $y' : '$month ${int.parse(m.group(3)!)}, $y';
}

String releaseDate(String? date) {
  final text = longDate(date);
  return text.isNotEmpty && _isFuture(date) ? 'Out $text' : text;
}

String year(String? date) => (date ?? '').length >= 4 ? date!.substring(0, 4) : '';

String waitingLine(TitleDoc doc) {
  if (!doc.isSeries) return _isFuture(doc.date) ? 'Out ${shortDate(doc.date)}' : '';
  final next = doc.nextAiring;
  if (next != null && next.airDate.isNotEmpty) {
    return next.episode == 1 ? 'S${_pad(next.season)} returns ${shortDate(next.airDate)}' : '${_code(next)} airs ${shortDate(next.airDate)}';
  }
  if (next != null) return '${_code(next)} date TBA';
  if (doc.tmdbStatus == 'Returning Series') return 'Returning, date TBA';
  if (doc.tmdbStatus == 'Ended') return 'Series ended';
  if (doc.tmdbStatus == 'Canceled') return 'Series canceled';
  return '';
}

String upNextLine(TitleDoc doc) {
  final e = doc.upNext;
  if (e == null) return '';
  if (_isFuture(e.airDate)) return '${_code(e)} airs ${shortDate(e.airDate)}';
  final named = e.name.isNotEmpty && !RegExp(r'^Episode \d+$').hasMatch(e.name);
  return 'Next: ${_code(e)}${named ? ' · ${e.name}' : ''}';
}

// Caption under a poster: where you are, what you wait for, or year · type.
String tileCaption(TitleDoc doc) {
  if (doc.status == TitleStatus.waiting) {
    final line = waitingLine(doc);
    if (line.isNotEmpty) return line;
  }
  if (doc.isSeries && doc.pauseAt.isNotEmpty && (doc.status == TitleStatus.watching || doc.status == TitleStatus.waiting)) {
    return displayEpisode(doc.pauseAt);
  }
  return [year(doc.date), doc.isSeries ? 'Series' : 'Movie'].where((s) => s.isNotEmpty).join(' · ');
}

String relativeTime(DateTime? when) {
  if (when == null) return '';
  final diff = DateTime.now().difference(when);
  if (diff.inSeconds < 45) return 'just now';
  if (diff.inMinutes < 60) return '${diff.inMinutes} min ago';
  if (diff.inHours < 24) return '${diff.inHours} h ago';
  if (diff.inDays == 1) return 'yesterday';
  if (diff.inDays < 7) return '${diff.inDays} days ago';
  if (diff.inDays < 30) return '${diff.inDays ~/ 7} wk ago';
  if (diff.inDays < 365) return '${diff.inDays ~/ 30} mo ago';
  return '${diff.inDays ~/ 365} yr ago';
}
