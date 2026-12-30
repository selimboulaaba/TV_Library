import '../../domain/models.dart';
import '../services/api_client.dart';
import '../services/session_store.dart';
import 'library_repository.dart';

// Friends, their activity, and watch parties (same endpoints as the website).
class SocialRepository {
  SocialRepository(this._api, this._session);
  final ApiClient _api;
  final SessionStore _session;

  String get me => _session.userId ?? '';

  Future<FriendsData> friends() async => FriendsData(Map<String, dynamic>.from(await _api.get('/social/$me/friends')));

  Future<List<PersonResult>> search(String q) async =>
      [for (final p in (await _api.get('/social/$me/search', query: {'q': q}) as List)) PersonResult(Map<String, dynamic>.from(p))];

  Future<Map> request(String username) async => await _api.post('/social/request', {'userId': me, 'username': username}) as Map;
  Future<Map> respond(String requestId, bool accept) async =>
      await _api.post('/social/respond', {'userId': me, 'requestId': requestId, 'accept': accept}) as Map;
  Future<void> remove(String otherId) => _api.post('/social/remove', {'userId': me, 'otherId': otherId});

  Future<List<Activity>> feed({DateTime? before}) async {
    final res = await _api.get('/social/$me/feed', query: before == null ? null : {'before': before.toUtc().toIso8601String()});
    return [for (final i in (res['items'] as List? ?? [])) Activity(Map<String, dynamic>.from(i))];
  }

  Future<Pulse> pulse() async => Pulse(Map<String, dynamic>.from(await _api.get('/social/$me/pulse')));

  Future<Map<String, dynamic>> profile(String friendId) async => Map<String, dynamic>.from(await _api.get('/social/$me/profile/$friendId'));

  Future<LibraryPage> friendShows(String friendId, {String? status, int page = 1, int limit = 30}) async => LibraryPage(Map<String, dynamic>.from(
        await _api.post('/social/library', {'userId': me, 'friendId': friendId, 'status': ?status, 'sort': 'updated', 'page': page, 'limit': limit}),
      ));

  Future<List<Map<String, dynamic>>> titleFriends(String type, int tmdbId) async =>
      [for (final r in (await _api.get('/social/$me/title/$type/$tmdbId') as List)) Map<String, dynamic>.from(r)];

  // --- Parties ---

  Future<String> createParty(Map<String, dynamic> payload) async {
    final res = await _api.post('/parties', {...payload, 'userId': me});
    if (res is! Map || res['success'] != true) throw ApiException(res is Map ? '${res['message']}' : "Couldn't start a party");
    return '${res['party']['_id']}';
  }

  Future<Map<String, dynamic>> syncParty(String id, Map<String, dynamic> body) async =>
      Map<String, dynamic>.from(await _api.post('/parties/$id/sync', {...body, 'userId': me}, const Duration(seconds: 8)));

  Future<bool> controlParty(String id, Map<String, dynamic> changes) async {
    final res = await _api.post('/parties/$id/control', {...changes, 'userId': me});
    return res is Map && res['success'] == true;
  }

  // `image`: {data: a data URL, w, h}. Null when it worked, else the reason.
  Future<String?> sayInParty(String id, String text, {Map<String, dynamic>? image}) async {
    final res = await _api.post('/parties/$id/message', {'userId': me, 'text': text, 'image': ?image}, const Duration(seconds: 60));
    if (res is Map && res['success'] == true) return null;
    return res is Map ? '${res['message'] ?? ''}' : '';
  }

  Future<bool> likeMessage(String id, int seq, bool like) async {
    final res = await _api.post('/parties/$id/like', {'userId': me, 'seq': seq, 'like': like});
    return res is Map && res['success'] == true;
  }

  String imageUrl(String imageId) => _api.url('/parties/images/$imageId');

  Future<void> signal(String id, Map<String, dynamic> signal) => _api.post('/parties/$id/signal', {...signal, 'userId': me});

  // The host makes a member an admin or takes it back. Null when it worked,
  // else the server's reason.
  Future<String?> setPartyAdmin(String id, String memberId, bool admin) async {
    final res = await _api.post('/parties/$id/admin', {'userId': me, 'memberId': memberId, 'admin': admin});
    if (res is Map && res['success'] == true) return null;
    return res is Map ? '${res['message'] ?? ''}' : '';
  }

  Future<bool> invite(String id, List<String> friendIds) async {
    final res = await _api.post('/parties/$id/invite', {'userId': me, 'friendIds': friendIds});
    return res is Map && res['success'] == true;
  }

  Future<void> leaveParty(String id) => _api.post('/parties/$id/leave', {'userId': me});
}
