import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import 'session_store.dart';

class ApiException implements Exception {
  ApiException(this.message, {this.offline = false});
  final String message;
  final bool offline;
  @override
  String toString() => message;
}

// JSON over HTTP to the TV Library backend (the same API the website uses).
// Like the website, requests say who the user is with `userId`.
class ApiClient {
  ApiClient(this._session, {http.Client? client}) : _http = client ?? http.Client();

  final SessionStore _session;
  final http.Client _http;

  Uri _uri(String path, [Map<String, String>? query]) {
    final base = Uri.parse(_session.apiUrl);
    final full = '${base.path.replaceAll(RegExp(r'/+$'), '')}$path';
    return base.replace(path: full, queryParameters: query == null || query.isEmpty ? null : query);
  }

  Future<dynamic> _send(Future<http.Response> Function() request, {Duration timeout = const Duration(seconds: 20)}) async {
    http.Response res;
    try {
      res = await request().timeout(timeout);
    } on TimeoutException {
      throw ApiException("The server didn't answer in time.", offline: true);
    } catch (_) {
      throw ApiException("Can't reach the server. Check your connection or the server address.", offline: true);
    }
    if (res.statusCode >= 500) throw ApiException('The server had a problem (${res.statusCode}). Try again.');
    if (res.statusCode == 404) throw ApiException("The server doesn't know this request. Is the server address right?");
    if (res.body.isEmpty) return null;
    try {
      return jsonDecode(utf8.decode(res.bodyBytes));
    } catch (_) {
      throw ApiException('The server sent something unexpected. Is the server address right?');
    }
  }

  // The full address of a path, for images and links.
  String url(String path) => _uri(path).toString();

  static const _json = {'Content-Type': 'application/json', 'Accept': 'application/json'};

  Future<dynamic> get(String path, {Map<String, String>? query, Duration? timeout}) =>
      _send(() => _http.get(_uri(path, query), headers: _json), timeout: timeout ?? const Duration(seconds: 20));

  Future<dynamic> post(String path, [Object? body, Duration? timeout]) =>
      _send(() => _http.post(_uri(path), headers: _json, body: jsonEncode(body ?? {})), timeout: timeout ?? const Duration(seconds: 20));

  Future<dynamic> patch(String path, [Object? body]) => _send(() => _http.patch(_uri(path), headers: _json, body: jsonEncode(body ?? {})));

  Future<dynamic> delete(String path) => _send(() => _http.delete(_uri(path), headers: _json));

  // Is there a TV Library backend at this address? Used by the server setting.
  static Future<bool> probe(String baseUrl) async {
    try {
      final base = Uri.parse(baseUrl.trim().replaceAll(RegExp(r'/+$'), ''));
      if (!base.hasScheme || base.host.isEmpty) return false;
      final res = await http.get(base.replace(path: '${base.path}/tvs/user/000000000000000000000000')).timeout(const Duration(seconds: 8));
      final body = jsonDecode(res.body);
      return body is Map && body.containsKey('success');
    } catch (_) {
      return false;
    }
  }
}
