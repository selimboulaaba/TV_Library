import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../config.dart';

// Who is signed in, which backend to talk to, and the theme. Kept on the
// device; every screen listens to it.
class SessionStore extends ChangeNotifier {
  SessionStore(this._prefs);

  static Future<SessionStore> load() async => SessionStore(await SharedPreferences.getInstance());

  final SharedPreferences _prefs;

  String? get userId => _prefs.getString('user');
  String get username => _prefs.getString('username') ?? '';
  String get avatarSeed => _prefs.getString('avatarSeed') ?? (username.isEmpty ? 'guest' : username);
  bool get signedIn => userId != null;

  String get apiUrl => _prefs.getString('apiUrl') ?? AppConfig.defaultApiUrl;

  ThemeMode get themeMode => switch (_prefs.getString('theme')) {
        'light' => ThemeMode.light,
        'dark' => ThemeMode.dark,
        _ => ThemeMode.system,
      };

  Future<void> signIn({required String id, required String username, String? avatarSeed}) async {
    await _prefs.setString('user', id);
    await _prefs.setString('username', username);
    await _prefs.setString('avatarSeed', (avatarSeed == null || avatarSeed.isEmpty) ? username : avatarSeed);
    notifyListeners();
  }

  Future<void> setAvatarSeed(String seed) async {
    await _prefs.setString('avatarSeed', seed);
    notifyListeners();
  }

  Future<void> signOut() async {
    await _prefs.remove('user');
    await _prefs.remove('username');
    await _prefs.remove('avatarSeed');
    notifyListeners();
  }

  Future<void> setApiUrl(String url) async {
    final clean = url.trim().replaceAll(RegExp(r'/+$'), '');
    if (clean.isEmpty || clean == AppConfig.defaultApiUrl) {
      await _prefs.remove('apiUrl');
    } else {
      await _prefs.setString('apiUrl', clean);
    }
    notifyListeners();
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    if (mode == ThemeMode.system) {
      await _prefs.remove('theme');
    } else {
      await _prefs.setString('theme', mode == ThemeMode.light ? 'light' : 'dark');
    }
    notifyListeners();
  }

  // Small per-device conveniences (preferred server, library view, ...).
  String? read(String key) => _prefs.getString(key);
  Future<void> write(String key, String value) => _prefs.setString(key, value);
}
