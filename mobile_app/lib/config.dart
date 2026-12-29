// Build-time settings, passed with --dart-define (see build_apk.ps1):
//   API_URL     the backend, e.g. https://tv-library-api.example.com
//   TMDB_TOKEN  TMDB v4 read access token (the same one the website uses)
//   TURN_URLS / TURN_USERNAME / TURN_CREDENTIAL  optional relay for calls
// The backend address can also be changed in the app (login screen → Server).
class AppConfig {
  // 10.0.2.2 is the computer running the Android emulator.
  static const defaultApiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:3050');
  static const tmdbToken = String.fromEnvironment('TMDB_TOKEN');
  static const tmdbApi = 'https://api.themoviedb.org/3/';
  static const tmdbImages = 'https://image.tmdb.org/t/p/';
  static const turnUrls = String.fromEnvironment('TURN_URLS');
  static const turnUsername = String.fromEnvironment('TURN_USERNAME');
  static const turnCredential = String.fromEnvironment('TURN_CREDENTIAL');
}

String? tmdbImage(String? path, [String size = 'w500']) =>
    path == null || path.isEmpty ? null : '${AppConfig.tmdbImages}$size$path';
