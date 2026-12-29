import 'dart:convert';
import 'dart:ui' as ui;

import 'package:http/http.dart' as http;

import '../../config.dart';

// TMDB: artwork, facts, seasons and search. Responses stay as JSON maps,
// read through the small accessors in domain/models.dart.
class TmdbService {
  TmdbService({http.Client? client}) : _http = client ?? http.Client();
  final http.Client _http;
  final _cache = <String, dynamic>{};

  // Two-letter region for age ratings, from the phone's locale.
  static String get region => ui.PlatformDispatcher.instance.locale.countryCode?.toUpperCase() ?? 'US';

  Future<dynamic> _get(String path, [Map<String, String> query = const {}, bool cache = true]) async {
    final uri = Uri.parse('${AppConfig.tmdbApi}$path').replace(queryParameters: {'language': 'en-US', ...query});
    final key = uri.toString();
    if (cache && _cache.containsKey(key)) return _cache[key];
    final res = await _http.get(uri, headers: {'accept': 'application/json', 'Authorization': 'Bearer ${AppConfig.tmdbToken}'}).timeout(const Duration(seconds: 20));
    if (res.statusCode == 401) throw Exception('TMDB refused the token. Rebuild the app with a valid TMDB_TOKEN.');
    if (res.statusCode != 200) throw Exception('TMDB answered ${res.statusCode}');
    final data = jsonDecode(utf8.decode(res.bodyBytes));
    if (cache) _cache[key] = data;
    return data;
  }

  Future<Map<String, dynamic>> search(String query, {int page = 1, String type = 'multi'}) async =>
      (await _get('search/$type', {'query': query, 'page': '$page', 'include_adult': 'false'}, false)) as Map<String, dynamic>;

  Future<Map<String, dynamic>> trending({String type = 'all', String window = 'week', int page = 1}) async =>
      (await _get('trending/$type/$window', {'page': '$page'})) as Map<String, dynamic>;

  Future<Map<String, dynamic>> details(int tmdbId, String type) async => (await _get(
        '${type == 'MOVIE' ? 'movie' : 'tv'}/$tmdbId',
        {'append_to_response': 'videos,credits,recommendations,content_ratings,release_dates'},
      )) as Map<String, dynamic>;

  Future<Map<String, dynamic>> season(int tmdbId, int season) async => (await _get('tv/$tmdbId/season/$season')) as Map<String, dynamic>;

  Map<int, String>? _genres;
  Future<Map<int, String>> genres() async {
    if (_genres != null) return _genres!;
    final lists = await Future.wait([_get('genre/movie/list'), _get('genre/tv/list')]);
    _genres = {
      for (final l in lists)
        for (final g in (l['genres'] as List)) g['id'] as int: g['name'] as String,
    };
    return _genres!;
  }
}

// TV genres come combined ("Sci-Fi & Fantasy"); split them into the movie
// names, as the website and backend do.
const _genreSplit = {
  'Action & Adventure': ['Action', 'Adventure'],
  'Sci-Fi & Fantasy': ['Science Fiction', 'Fantasy'],
  'War & Politics': ['War', 'Politics'],
};

List<String> normalizeGenres(Iterable<String> genres) =>
    {for (final g in genres) ...(_genreSplit[g] ?? [g])}.toList();

String libraryType(String? mediaType) => mediaType == 'movie' ? 'MOVIE' : 'TV_SERIE';

// A TMDB search/trending/detail record in the shape the library stores.
Map<String, dynamic> toLibraryPayload(Map<String, dynamic> item, String type, [List<String>? genreNames]) => {
      'title': item['title'] ?? item['name'] ?? '',
      'description': item['overview'] ?? '',
      'poster': item['poster_path'] ?? '',
      'backdrop': item['backdrop_path'] ?? '',
      'genre': normalizeGenres(genreNames ?? [for (final g in (item['genres'] as List? ?? [])) g['name'] as String]),
      'date': (type == 'MOVIE' ? item['release_date'] : item['first_air_date']) ?? '',
      'type': type,
      'tmdbId': item['id'],
      'rating': item['vote_average'] ?? 0,
      'runtime': item['runtime'] ?? 0,
      'seasons': item['number_of_seasons'] ?? 0,
      'episodes': item['number_of_episodes'] ?? 0,
    };

Map<String, dynamic>? pickTrailer(List videos) {
  final yt = videos.where((v) => v['site'] == 'YouTube').cast<Map<String, dynamic>>().toList();
  for (final test in <bool Function(Map<String, dynamic>)>[
    (v) => v['type'] == 'Trailer' && v['official'] == true && RegExp('official trailer', caseSensitive: false).hasMatch(v['name'] ?? ''),
    (v) => v['type'] == 'Trailer' && v['official'] == true,
    (v) => v['type'] == 'Trailer',
    (v) => v['type'] == 'Teaser',
  ]) {
    for (final v in yt) {
      if (test(v)) return v;
    }
  }
  return null;
}

String certification(Map<String, dynamic> details, String type) {
  final region = TmdbService.region;
  if (type == 'MOVIE') {
    final rows = (details['release_dates']?['results'] as List? ?? []);
    final row = rows.firstWhere((r) => r['iso_3166_1'] == region, orElse: () => rows.firstWhere((r) => r['iso_3166_1'] == 'US', orElse: () => null));
    if (row == null) return '';
    for (final d in row['release_dates'] as List) {
      if ((d['certification'] ?? '').toString().isNotEmpty) return d['certification'];
    }
    return '';
  }
  final rows = (details['content_ratings']?['results'] as List? ?? []);
  final row = rows.firstWhere((r) => r['iso_3166_1'] == region, orElse: () => rows.firstWhere((r) => r['iso_3166_1'] == 'US', orElse: () => null));
  return row?['rating'] ?? '';
}
