// ============================================================
// eruso API Client
// 원본 앱(React Native) 그대로 포팅
//
// BASE_URL 분기:
//   FORCE_LOCAL = true  → https://api.erum2026.co.kr  (에뮬레이터 adb reverse)
//   FORCE_LOCAL = false → http://123.215.44.172:9090   (실기기/LTE/Wi-Fi)
//
// 에뮬레이터 실행 시:
//   adb -s emulator-5554 reverse tcp:8200 tcp:8200
// ============================================================

import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

// ── ★ 이 값만 바꾸세요 ──────────────────────────────────────────
//   에뮬레이터(로컬) 테스트:  true
//   실기기/배포:             false
const bool kForceLocal = false;
// ────────────────────────────────────────────────────────────

const String _localUrl = 'https://api.erum2026.co.kr';
const String _pubUrl   = 'http://123.215.44.172:9090';

/// 원본 앱의 BASE_URL 과 동일
const String kBaseUrl = kForceLocal ? _localUrl : _pubUrl;

// ── 토큰 키 상수 ─────────────────────────────────────────────
const String _kAccessToken  = 'access_token';
const String _kRefreshToken = 'refresh_token';
const String _kUserInfo     = 'user_info';

// ── ApiClient ────────────────────────────────────────────────
class ApiClient {
  static final ApiClient _instance = ApiClient._internal();
  factory ApiClient() => _instance;
  ApiClient._internal();

  final http.Client _client = http.Client();

  // ── 토큰 관리 (원본 SecureStore → SharedPreferences) ──────
  Future<String?> getAccessToken() async {
    final p = await SharedPreferences.getInstance();
    return p.getString(_kAccessToken);
  }

  Future<void> saveTokens(String access, String? refresh) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_kAccessToken, access);
    if (refresh != null && refresh.isNotEmpty) {
      await p.setString(_kRefreshToken, refresh);
    }
  }

  Future<void> saveUser(Map<String, dynamic> user) async {
    final p = await SharedPreferences.getInstance();
    await p.setString(_kUserInfo, jsonEncode(user));
  }

  Future<Map<String, dynamic>?> getUser() async {
    final p = await SharedPreferences.getInstance();
    final s = p.getString(_kUserInfo);
    if (s == null) return null;
    try { return jsonDecode(s) as Map<String, dynamic>; } catch (_) { return null; }
  }

  Future<void> clearTokens() async {
    final p = await SharedPreferences.getInstance();
    await p.remove(_kAccessToken);
    await p.remove(_kRefreshToken);
    await p.remove(_kUserInfo);
  }

  // ── 헤더 빌더 ─────────────────────────────────────────────
  Future<Map<String, String>> _headers({bool multipart = false}) async {
    final token = await getAccessToken();
    return {
      if (!multipart) 'Content-Type': 'application/json',
      'Accept': 'application/json',
      if (token != null && token.isNotEmpty)
        'Authorization': 'Bearer $token',
    };
  }

  // ── GET ───────────────────────────────────────────────────
  Future<dynamic> get(String path) async {
    final uri = Uri.parse('$kBaseUrl/api$path');
    final headers = await _headers();
    http.Response res;
    try {
      res = await _client.get(uri, headers: headers)
          .timeout(const Duration(seconds: 15));
    } on SocketException {
      throw ApiException(0, '서버에 연결할 수 없습니다. 네트워크를 확인해 주세요.');
    }
    return _handleResponse(res, path, 'GET');
  }

  // ── POST ──────────────────────────────────────────────────
  Future<dynamic> post(String path, Map<String, dynamic> body) async {
    final uri = Uri.parse('$kBaseUrl/api$path');
    final headers = await _headers();
    http.Response res;
    try {
      res = await _client.post(uri, headers: headers, body: jsonEncode(body))
          .timeout(const Duration(seconds: 15));
    } on SocketException {
      throw ApiException(0, '서버에 연결할 수 없습니다. 네트워크를 확인해 주세요.');
    }
    return _handleResponse(res, path, 'POST');
  }

  // ── PUT ───────────────────────────────────────────────────
  Future<dynamic> put(String path, Map<String, dynamic> body) async {
    final uri = Uri.parse('$kBaseUrl/api$path');
    final headers = await _headers();
    http.Response res;
    try {
      res = await _client.put(uri, headers: headers, body: jsonEncode(body))
          .timeout(const Duration(seconds: 15));
    } on SocketException {
      throw ApiException(0, '서버에 연결할 수 없습니다.');
    }
    return _handleResponse(res, path, 'PUT');
  }

  // ── PATCH ─────────────────────────────────────────────────
  Future<dynamic> patch(String path, Map<String, dynamic> body) async {
    final uri = Uri.parse('$kBaseUrl/api$path');
    final headers = await _headers();
    http.Response res;
    try {
      res = await _client.patch(uri, headers: headers, body: jsonEncode(body))
          .timeout(const Duration(seconds: 15));
    } on SocketException {
      throw ApiException(0, '서버에 연결할 수 없습니다.');
    }
    return _handleResponse(res, path, 'PATCH');
  }

  // ── DELETE ────────────────────────────────────────────────
  Future<dynamic> delete(String path) async {
    final uri = Uri.parse('$kBaseUrl/api$path');
    final headers = await _headers();
    http.Response res;
    try {
      res = await _client.delete(uri, headers: headers)
          .timeout(const Duration(seconds: 15));
    } on SocketException {
      throw ApiException(0, '서버에 연결할 수 없습니다.');
    }
    return _handleResponse(res, path, 'DELETE');
  }

  // ── Multipart (사진 업로드) ───────────────────────────────
  Future<dynamic> uploadFile(
    String path,
    String fieldName,
    String filePath, {
    String? mimeType,
  }) async {
    final uri = Uri.parse('$kBaseUrl/api$path');
    final token = await getAccessToken();
    final req = http.MultipartRequest('POST', uri);
    if (token != null && token.isNotEmpty) {
      req.headers['Authorization'] = 'Bearer $token';
    }
    final ext = filePath.split('.').last.toLowerCase();
    final mime = mimeType ?? _mimeOf(ext);
    req.files.add(await http.MultipartFile.fromPath(
      fieldName, filePath, 
    ));
    try {
      final streamed = await req.send().timeout(const Duration(seconds: 30));
      final res = await http.Response.fromStream(streamed);
      return _handleResponse(res, path, 'UPLOAD');
    } on SocketException {
      throw ApiException(0, '업로드에 실패했습니다. 네트워크를 확인해 주세요.');
    }
  }

  String _mimeOf(String ext) {
    const m = {
      'jpg': 'image/jpeg', 'jpeg': 'image/jpeg',
      'png': 'image/png',  'gif': 'image/gif',
      'webp': 'image/webp', 'heic': 'image/heic',
    };
    return m[ext] ?? 'image/jpeg';
  }

  // ── 응답 처리 + 401 Refresh ───────────────────────────────
  Future<dynamic> _handleResponse(
    http.Response res, String path, String method, {bool retried = false}
  ) async {
    if (kDebugMode) debugPrint('[$method] $path → ${res.statusCode}');

    // 401 → 토큰 갱신 후 1회 재시도
    if (res.statusCode == 401 && !retried) {
      final refreshed = await _refreshToken();
      if (refreshed) {
        // 재시도
        final headers = await _headers();
        final uri = res.request!.url;
        http.Response retryRes;
        if (method == 'GET') {
          retryRes = await _client.get(uri, headers: headers)
              .timeout(const Duration(seconds: 15));
        } else {
          // POST/PUT 등은 body를 재전송하기 어려우므로 그냥 에러 throw
          await clearTokens();
          throw ApiException(401, '세션이 만료됐습니다. 다시 로그인해 주세요.');
        }
        return _handleResponse(retryRes, path, method, retried: true);
      } else {
        await clearTokens();
        throw ApiException(401, '세션이 만료됐습니다. 다시 로그인해 주세요.');
      }
    }

    final body = utf8.decode(res.bodyBytes);
    if (res.statusCode >= 200 && res.statusCode < 300) {
      if (body.isEmpty) return <String, dynamic>{};
      try { return jsonDecode(body); } catch (_) { return body; }
    }

    // 에러 메시지 파싱 (FastAPI detail 형식)
    String msg = 'API 오류 (${res.statusCode})';
    try {
      final json = jsonDecode(body);
      final detail = json['detail'];
      if (detail is String) msg = detail;
      else if (detail is List) msg = (detail as List).map((d) => d['msg']).join('\n');
    } catch (_) {}
    throw ApiException(res.statusCode, msg);
  }

  // ── 토큰 갱신 ─────────────────────────────────────────────
  Future<bool> _refreshToken() async {
    try {
      final p = await SharedPreferences.getInstance();
      final refresh = p.getString(_kRefreshToken);
      if (refresh == null || refresh.isEmpty) return false;

      final res = await http.post(
        Uri.parse('$kBaseUrl/api/auth/refresh'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'refresh_token': refresh}),
      ).timeout(const Duration(seconds: 10));

      if (res.statusCode == 200) {
        final data = jsonDecode(utf8.decode(res.bodyBytes));
        final newToken = data['access_token'] as String?;
        if (newToken != null) {
          await p.setString(_kAccessToken, newToken);
          return true;
        }
      }
    } catch (_) {}
    return false;
  }
}

// ── Auth API (원본 auth.js 포팅) ─────────────────────────────
class AuthApi {
  final _client = ApiClient();

  /// 원본: appLogin(login_id, password)
  /// POST /auth/login → { user: { access_token, refresh_token, ... } }
  Future<Map<String, dynamic>> login(String loginId, String password) async {
    final res = await _client.post('/auth/login', {
      'login_id': loginId,
      'password': password,
    });
    final data = res as Map<String, dynamic>;

    // 원본과 동일한 토큰 추출 로직
    final user   = data['user'] as Map<String, dynamic>? ?? {};
    final access  = user['access_token']  as String? ?? data['access_token']  as String? ?? '';
    final refresh = user['refresh_token'] as String? ?? data['refresh_token'] as String? ?? '';

    if (access.isEmpty) throw ApiException(0, '로그인 응답에 토큰이 없습니다.');

    await _client.saveTokens(access, refresh);
    await _client.saveUser({...user, 'access_token': access, 'refresh_token': refresh});
    return data;
  }

  /// 원본: appRegister(data) → POST /app/register (원스텝 + 추모관 자동생성)
  Future<Map<String, dynamic>> register(Map<String, dynamic> data) async {
    final res = await _client.post('/app/register', data);
    final d = res as Map<String, dynamic>;

    // 원본: saveTokens(res.data.user) + saveUser(res.data.user)
    final user    = d['user'] as Map<String, dynamic>? ?? {};
    final access  = user['access_token']  as String? ?? '';
    final refresh = user['refresh_token'] as String? ?? '';
    if (access.isNotEmpty) {
      await _client.saveTokens(access, refresh);
      await _client.saveUser(user);
    }
    return d;
  }

  /// 로그아웃
  Future<void> logout() => _client.clearTokens();

  /// 내 프로필 — GET /auth/me
  Future<Map<String, dynamic>?> getProfile() async {
    try {
      final res = await _client.get('/auth/me');
      return res as Map<String, dynamic>?;
    } catch (_) { return null; }
  }
}

// ── Memorial API (원본 memorial.js 포팅) ─────────────────────
class MemorialApi {
  final _client = ApiClient();

  /// 원본: getMyMemorials() → GET /app/my-memorial
  Future<List<Map<String, dynamic>>> getMyMemorials() async {
    try {
      final res = await _client.get('/app/my-memorial');
      final list = res is List ? res : ((res as Map?)?['memorials'] ?? []);
      return List<Map<String, dynamic>>.from(list as List);
    } catch (_) { return []; }
  }

  /// 원본: createMemorial(data) → POST /app/memorial/create
  Future<Map<String, dynamic>> createMemorial(Map<String, dynamic> data) async {
    final res = await _client.post('/app/memorial/create', data);
    return res as Map<String, dynamic>;
  }

  /// 원본: updateMemorial(id, data) → PUT /app/memorial/{id}
  Future<Map<String, dynamic>> updateMemorial(String id, Map<String, dynamic> data) async {
    final res = await _client.put('/app/memorial/$id', data);
    return res as Map<String, dynamic>;
  }

  /// 원본: setMemorialPublic(id, isPublic) → PATCH /app/memorial/{id}/public
  Future<void> setMemorialPublic(String id, bool isPublic) async {
    await _client.patch('/app/memorial/$id/public', {'is_public': isPublic});
  }

  /// 원본: getMemorialPhotos(roomId) → GET /app/memorial/{roomId}/photos
  Future<List<Map<String, dynamic>>> getPhotos(String roomId) async {
    try {
      final res = await _client.get('/app/memorial/$roomId/photos');
      final list = res is List ? res : [];
      // 원본과 동일: photo_url / url / image_url 통일
      return list.map<Map<String, dynamic>>((p) {
        final m = Map<String, dynamic>.from(p as Map);
        m['photo_url'] = m['photo_url'] ?? m['url'] ?? m['image_url'];
        return m;
      }).toList();
    } catch (_) { return []; }
  }

  /// 원본: deletePhoto(roomId, photoId) → DELETE /app/memorial/{roomId}/photo/{photoId}
  Future<void> deletePhoto(String roomId, String photoId) async {
    await _client.delete('/app/memorial/$roomId/photo/$photoId');
  }

  /// 원본: getGuestbook(roomId) → GET /memorial-rooms/{roomId}/guestbook
  Future<List<Map<String, dynamic>>> getGuestbook(String roomId) async {
    try {
      final res = await _client.get('/memorial-rooms/$roomId/guestbook');
      final list = res is List ? res : ((res as Map?)?['entries'] ?? []);
      return List<Map<String, dynamic>>.from(list as List);
    } catch (_) { return []; }
  }

  /// 원본: postGuestbookGuest() → POST /memorial-rooms/{roomId}/guestbook (비로그인 포함)
  Future<void> postGuestbook(String roomId, Map<String, dynamic> data) async {
    await _client.post('/memorial-rooms/$roomId/guestbook', data);
  }

  /// 공유 URL
  String getShareUrl(String roomId) => '$kBaseUrl/api/app/memorial/$roomId/share';
}

// ── Exception ─────────────────────────────────────────────────
class ApiException implements Exception {
  final int statusCode;
  final String message;
  ApiException(this.statusCode, this.message);

  String get friendlyMessage {
    if (statusCode == 0) return message;           // 네트워크 오류
    if (statusCode == 401) return message;          // 인증 오류
    if (statusCode == 404) return '요청한 정보를 찾을 수 없습니다.';
    if (statusCode == 422) return message;          // 유효성 검사
    if (statusCode >= 500) return '서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.';
    return message;
  }

  @override
  String toString() => 'ApiException($statusCode): $message';
}
