import '../services/api_client.dart';
import '../services/session_store.dart';

class AuthResult {
  AuthResult.ok() : success = true, message = null, field = null;
  AuthResult.fail(this.message, [this.field]) : success = false;
  final bool success;
  final String? message;
  final String? field;
}

// Sign-in, sign-up and account changes; keeps the session in step.
class AuthRepository {
  AuthRepository(this._api, this._session);
  final ApiClient _api;
  final SessionStore _session;

  Future<AuthResult> _adopt(dynamic res) async {
    if (res is Map && res['success'] == true && res['data'] is Map) {
      final d = res['data'];
      await _session.signIn(id: '${d['_id']}', username: '${d['username']}', avatarSeed: d['avatarSeed']?.toString());
      return AuthResult.ok();
    }
    return AuthResult.fail(res is Map ? res['message']?.toString() ?? 'Something went wrong' : 'Something went wrong', res is Map ? res['field']?.toString() : null);
  }

  Future<AuthResult> login(String username, String password) async {
    try {
      return await _adopt(await _api.post('/tvs/login', {'username': username.trim(), 'password': password}));
    } on ApiException catch (e) {
      return AuthResult.fail(e.message);
    }
  }

  Future<AuthResult> register(String username, String password) async {
    try {
      final res = await _api.post('/tvs/register', {'username': username.trim(), 'password': password});
      if (res is Map && res['success'] == true) return await login(username, password);
      return AuthResult.fail(res is Map ? res['message']?.toString() : 'Something went wrong');
    } on ApiException catch (e) {
      return AuthResult.fail(e.message);
    }
  }

  // Pick up a name or avatar changed on another device.
  Future<void> refreshMe() async {
    final id = _session.userId;
    if (id == null) return;
    try {
      final res = await _api.get('/tvs/user/$id');
      if (res is Map && res['success'] == true) {
        final d = res['data'];
        if (d['avatarSeed'] != _session.avatarSeed || d['username'] != _session.username) {
          await _session.signIn(id: id, username: '${d['username']}', avatarSeed: d['avatarSeed']?.toString());
        }
      }
    } catch (_) {/* offline: keep what we have */}
  }

  Future<bool> saveAvatar(String seed) async {
    final previous = _session.avatarSeed;
    await _session.setAvatarSeed(seed);
    try {
      final res = await _api.patch('/tvs/user/${_session.userId}/avatar', {'seed': seed});
      if (res is Map && res['success'] == true) return true;
    } catch (_) {}
    await _session.setAvatarSeed(previous);
    return false;
  }

  // Change username and/or password; both need the current password.
  Future<AuthResult> updateAccount({required String currentPassword, String? username, String? newPassword}) async {
    try {
      final res = await _api.patch('/tvs/user/${_session.userId}/account', {
        'currentPassword': currentPassword,
        'username': ?username,
        'newPassword': ?newPassword,
      });
      return await _adopt(res);
    } on ApiException catch (e) {
      return AuthResult.fail(e.message);
    }
  }
}
