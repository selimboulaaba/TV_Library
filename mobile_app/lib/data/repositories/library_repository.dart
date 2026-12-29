import 'package:material_ui/material_ui.dart';

import '../../domain/format.dart';
import '../../domain/models.dart';
import '../services/api_client.dart';
import '../services/session_store.dart';

class LibraryPage {
  LibraryPage(Map<String, dynamic> m)
      : shows = [for (final s in (m['shows'] as List? ?? [])) TitleDoc(Map<String, dynamic>.from(s))],
        total = (m['total'] as num?)?.toInt() ?? 0,
        totalPages = (m['total_pages'] as num?)?.toInt() ?? 0;
  final List<TitleDoc> shows;
  final int total;
  final int totalPages;
}

class LibraryStats {
  LibraryStats(Map<String, dynamic> m)
      : total = (m['total'] as num?)?.toInt() ?? 0,
        status = {for (final e in (m['status'] as Map? ?? {}).entries) '${e.key}': (e.value as num).toInt()},
        genres = [for (final g in (m['genres'] as List? ?? [])) '${g['name']}'];
  final int total;
  final Map<String, int> status;
  final List<String> genres;
  int count(TitleStatus s) => status[s.key] ?? 0;
}

// The signed-in user's library. `version` bumps after every change so open
// screens refetch, like the website's `changed()`.
class LibraryRepository extends ChangeNotifier {
  LibraryRepository(this._api, this._session);
  final ApiClient _api;
  final SessionStore _session;

  int version = 0;
  LibraryStats? stats;

  String get _me => _session.userId ?? '';

  void changed() {
    version++;
    refreshStats();
    notifyListeners();
  }

  Future<void> refreshStats() async {
    if (_session.userId == null) return;
    try {
      stats = LibraryStats(Map<String, dynamic>.from(await _api.get('/tvs/stats/$_me')));
      notifyListeners();
    } catch (_) {}
  }

  Future<LibraryPage> shows({String? status, String? type, String? title, String? genre, String sort = 'smart', int page = 1, int limit = 24}) async {
    final res = await _api.post('/tvs/paginate', {
      'page': page, 'limit': limit, 'sort': sort, 'userId': _me,
      'status': ?status, 'type': ?type, 'genre': ?genre,
      if (title != null && title.isNotEmpty) 'title': title,
    });
    return LibraryPage(Map<String, dynamic>.from(res));
  }

  Future<LibraryStats> statsFor(String? type) async =>
      LibraryStats(Map<String, dynamic>.from(await _api.get('/tvs/stats/$_me', query: type == null ? null : {'type': type})));

  Future<TitleDoc?> owned(int tmdbId, String type) async {
    final res = await _api.get('/tvs/tmdb/$tmdbId/$type', query: {'userId': _me});
    return res is Map && res['_id'] != null ? TitleDoc(Map<String, dynamic>.from(res)) : null;
  }

  // Library state for a batch of TMDB results, keyed "TYPE:tmdbId".
  Future<Map<String, TitleStatus>> ownedMap(List<({int tmdbId, String type})> items) async {
    if (items.isEmpty) return {};
    try {
      final res = await _api.post('/tvs/owned', {'userId': _me, 'items': [for (final i in items) {'tmdbId': i.tmdbId, 'type': i.type}]});
      return {for (final e in (res as Map).entries) '${e.key}': TitleStatus.from(e.value['status'])};
    } catch (_) {
      return {};
    }
  }

  // Refresh airing data for in-progress and waiting series; returns how many moved to Up next.
  Future<int> syncAiring() async {
    try {
      final res = await _api.post('/tvs/sync', {'userId': _me});
      if (res is Map && (res['checked'] ?? 0) > 0) changed();
      return (res is Map ? res['moved'] as num? : 0)?.toInt() ?? 0;
    } catch (_) {
      return 0;
    }
  }

  Future<TitleDoc> add(Map<String, dynamic> payload, TitleStatus status) async {
    final res = await _api.post('/tvs', {...payload, 'status': status.key, 'userId': _me});
    if (res is! Map || res['success'] != true) throw ApiException(res is Map ? '${res['message']}' : 'Could not add it');
    changed();
    return TitleDoc(Map<String, dynamic>.from(res['show']));
  }

  Future<TitleDoc> update(TitleDoc doc, Map<String, dynamic> changes, {bool quiet = false}) async {
    final res = await _api.patch('/tvs/${doc.id}', changes);
    if (res is! Map || res['success'] != true) throw ApiException(res is Map ? '${res['message']}' : 'Could not save');
    if (!quiet) changed();
    return TitleDoc(Map<String, dynamic>.from(res['show']));
  }

  Future<void> remove(TitleDoc doc) async {
    final res = await _api.delete('/tvs/${doc.id}');
    if (res is! Map || res['success'] != true) throw ApiException('Could not remove it');
    changed();
  }

  // Re-add a removed title (the Undo on "Removed").
  Future<void> restore(TitleDoc doc) async {
    final copy = Map<String, dynamic>.from(doc.raw)..removeWhere((k, _) => const {'_id', 'createdAt', 'updatedAt', '__v'}.contains(k));
    await _api.post('/tvs', {...copy, 'userId': _me});
    changed();
  }

  // One episode forward, rolling over seasons; finishing marks it completed.
  // Returns the new document and what happened, for the toast.
  Future<(TitleDoc, String)> bumpEpisode(TitleDoc doc, List? seasons) async {
    final next = nextEpisode(doc.pauseAt, seasons);
    if (next == null) {
      return (await update(doc, {'status': TitleStatus.completed.key}), 'Finished ${doc.title}. Marked completed');
    }
    final code = formatEpisode(next);
    final changes = {'pauseAt': code, if (doc.status != TitleStatus.watching) 'status': TitleStatus.watching.key};
    return (await update(doc, changes), '${doc.title}: now at ${displayEpisode(code)}');
  }

  Future<void> refreshMeta(TitleDoc doc, Map<String, dynamic> meta) async {
    try {
      await _api.patch('/tvs/${doc.id}/meta', meta);
    } catch (_) {}
  }
}
