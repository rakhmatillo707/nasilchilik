import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// Сервердан келган битта ёзув
typedef Rec = Map<String, dynamic>;

class ApiError implements Exception {
  final String message;
  final int status;
  const ApiError(this.message, [this.status = 0]);
  @override
  String toString() => message;
}

/* ---------- сервер манзили ---------- */

/// Уй/идора тармоғидаги манзилми (фақат шуларга оддий http рухсат этилади)
bool isLocalHost(String host) {
  if (host == 'localhost' || host.endsWith('.local')) return true;
  final p = host.split('.').map(int.tryParse).toList();
  if (p.length != 4 || p.any((x) => x == null || x < 0 || x > 255)) return false;
  return p[0] == 10 || p[0] == 127 || (p[0] == 192 && p[1] == 168) || (p[0] == 172 && p[1]! >= 16 && p[1]! <= 31);
}

/// Фойдаланувчи ёзган манзилни тўлиқ кўринишга келтиради.
/// `192.168.1.5` → `http://192.168.1.5:4000`,  `nasilchilik.uz` → `https://nasilchilik.uz`
String normalizeServer(String input) {
  var s = input.trim().replaceAll(RegExp(r'\s'), '');
  if (s.isEmpty) throw const ApiError('Сервер манзилини киритинг');
  final hasScheme = RegExp(r'^https?://', caseSensitive: false).hasMatch(s);
  final uri = Uri.tryParse(hasScheme ? s : 'http://$s');
  if (uri == null || uri.host.isEmpty) throw const ApiError('Сервер манзили нотўғри ёзилган');
  final local = isLocalHost(uri.host);
  // интернетдаги серверга парол очиқ ҳолда кетмаслиги учун доим https
  final scheme = local ? (hasScheme ? uri.scheme : 'http') : 'https';
  final port = uri.hasPort ? ':${uri.port}' : (local && !hasScheme ? ':4000' : '');
  return '$scheme://${uri.host}$port';
}

/* ---------- сессия ---------- */

class Session extends ChangeNotifier {
  Session._();
  static final Session I = Session._();

  static const _secure = FlutterSecureStorage();
  static const _tokenKey = 'token', _userKey = 'user', _serverKey = 'server';

  /// Йиғиш пайтида берилади: --dart-define=API_URL=https://nasilchilik.uz
  static const defaultServer = String.fromEnvironment('API_URL');

  String server = '';
  String? token;
  Rec? user;

  /// Сессия тугаганда кириш саҳифасида кўрсатиладиган сабаб
  String? notice;

  bool get signedIn => token != null && user != null;
  /// Йиллик обуна тўланмаган: фақат тўлов саҳифаси очилади
  bool get needsPayment => user?['needs_payment'] == true;
  bool get isAdmin => user?['role'] == 'admin';

  /// «Фақат ўзиники» роли (backend/src/scope.js): 'farmer' ёки 'inseminator', қолганларда null
  String? get own {
    final t = (user?['scope'] as Map?)?['type'];
    return t == 'farmer' || t == 'inseminator' ? t as String : null;
  }

  /// Шу логин боғланган карта id'си (ҳали боғланмаган бўлса null)
  int? get ownId => own == null ? null : (user!['scope'] as Map)['id'] as int?;

  /// Рухсатлар сервердан келади (backend/src/roles.js) ва сервер ҳам текширади: 'farmers.create', 'users.view' …
  bool can(String perm) {
    final list = user?['permissions'];
    if (list is List) return list.contains(perm);
    // илова янгилангандан кейин, /auth/me жавоби келгунча — эски учта роль бўйича
    if (isAdmin) return true;
    if (perm.startsWith('users.') || perm.startsWith('roles.')) return false;
    return user?['role'] == 'operator' || perm.endsWith('.view');
  }

  /// Роль ёки рухсатлар ўзгарганини билиш учун
  String get access => '${user?['role']} $own $ownId ${(user?['permissions'] as List?)?.join(' ')}';

  Future<void> load() async {
    final p = await SharedPreferences.getInstance();
    server = p.getString(_serverKey) ?? (defaultServer.isEmpty ? '' : normalizeServer(defaultServer));
    try {
      token = await _secure.read(key: _tokenKey);
      final u = p.getString(_userKey);
      user = u == null ? null : jsonDecode(u) as Rec;
    } catch (_) {
      token = null; // сақланган калит очилмаса — қайта киради
    }
    notifyListeners();
  }

  Future<void> setServer(String url) async {
    server = url;
    (await SharedPreferences.getInstance()).setString(_serverKey, url);
  }

  Future<void> signIn(String username, String password) async {
    final r = await api('/auth/login', method: 'POST', body: {'username': username.trim(), 'password': password}) as Rec;
    token = r['token'] as String;
    user = r['user'] as Rec;
    notice = null;
    Refs.clear();
    await _secure.write(key: _tokenKey, value: token);
    (await SharedPreferences.getInstance()).setString(_userKey, jsonEncode(user));
    notifyListeners();
  }

  /// Парол алмашганда сервер шу қурилмага янги токен беради (эскилари бекор бўлади)
  Future<void> setToken(Object? t) async {
    if (token == null || t is! String) return;
    token = t;
    await _secure.write(key: _tokenKey, value: t);
  }

  /// Сайтда роль, рухсат ёки профиль ўзгарган бўлса — янгиланади; алоқа бўлмаса сақлангани қолади
  Future<void> refresh() async {
    try {
      await setUser(await apiRec('/auth/me'));
    } on ApiError catch (_) {}
  }

  /// Профиль ўзгарганда (расм, логин, телефон)
  Future<void> setUser(Rec u) async {
    if (token == null) return;
    user = u;
    notifyListeners();
    (await SharedPreferences.getInstance()).setString(_userKey, jsonEncode(u));
  }

  Future<void> signOut([String? why]) async {
    if (token == null) return;
    token = null;
    user = null;
    notice = why;
    Refs.clear();
    notifyListeners();
    await _secure.delete(key: _tokenKey);
    (await SharedPreferences.getInstance()).remove(_userKey);
  }
}

bool can(String perm) => Session.I.can(perm);

/// Чорвадор ва осеменатор ўз картасини ўзгартира олмайди (сервер рад этади) — тугмаси ҳам чиқмайди
bool canCard(String perm) => can(perm) && Session.I.own == null;

/* ---------- сўровлар ---------- */

http.Client client = http.Client();

/// Сўров манзили; бўш параметрлар тушириб қолдирилади
String path(String base, [Map<String, Object?> params = const {}]) {
  final q = {
    for (final e in params.entries)
      if (e.value != null && '${e.value}'.isNotEmpty) e.key: '${e.value}',
  };
  return q.isEmpty ? base : '$base?${Uri(queryParameters: q).query}';
}

Future<dynamic> api(String path, {String method = 'GET', Object? body, String? server}) async {
  final s = Session.I;
  final sentToken = s.token;
  Future<http.Response> send() async {
    final req = http.Request(method, Uri.parse('${server ?? s.server}/api$path'));
    if (sentToken != null && server == null) req.headers['Authorization'] = 'Bearer $sentToken';
    if (body != null) {
      req.headers['Content-Type'] = 'application/json';
      req.body = jsonEncode(body);
    }
    return http.Response.fromStream(await client.send(req).timeout(const Duration(seconds: 20))).timeout(const Duration(seconds: 40));
  }

  http.Response res;
  try {
    try {
      res = await send();
    } on http.ClientException {
      // бўш турган уланиш узилиб қолган бўлиши мумкин; ўқиш сўровини такрорлаш хавфсиз
      if (method != 'GET') rethrow;
      res = await send();
    }
  } catch (_) {
    throw const ApiError('Сервер билан алоқа йўқ. Интернетни текширинг');
  }
  dynamic data;
  try {
    data = jsonDecode(utf8.decode(res.bodyBytes));
  } catch (_) {
    data = null;
  }
  if (res.statusCode >= 400) {
    final msg = data is Map && data['error'] is String ? data['error'] as String : 'Хато: ${res.statusCode}';
    if (res.statusCode == 401 && path != '/auth/login' && sentToken != null && sentToken == s.token) s.signOut(msg);
    // обуна муддати иш пайтида тугади
    if (res.statusCode == 402 && s.user != null && !s.needsPayment) s.setUser({...s.user!, 'needs_payment': true});
    throw ApiError(msg, res.statusCode);
  }
  if (data == null) throw const ApiError('Сервердан нотўғри жавоб келди. Манзилни текширинг');
  return data;
}

Future<List<Rec>> apiList(String path) async => (await api(path) as List).cast<Rec>();
Future<Rec> apiRec(String path) async => await api(path) as Rec;

/// Янги ёзув — POST, борини ўзгартириш — PUT
Future<Rec> saveRec(String base, Rec s) async =>
    await api(s['id'] == null ? base : '$base/${s['id']}', method: s['id'] == null ? 'POST' : 'PUT', body: s) as Rec;

/// Кам ўзгарадиган рўйхатлар (вилоят, туман, зот) — бир марта юкланади
class Refs {
  static final Map<String, Future<List<Rec>>> _cache = {};

  static Future<List<Rec>> _get(String p) => _cache[p] ??= apiList(p).onError((e, st) {
        _cache.remove(p); // хато эслаб қолинмасин
        Error.throwWithStackTrace(e!, st);
      });

  static Future<List<Rec>> regions() => _get('/regions');
  static Future<List<Rec>> districts(Object? regionId) => _empty(regionId) ? Future.value(const []) : _get(path('/districts', {'region_id': regionId}));
  static Future<List<Rec>> breeds([Object? species]) async {
    final all = await _get('/breeds');
    return _empty(species) ? all : all.where((b) => b['species'] == species).toList();
  }

  static bool _empty(Object? v) => v == null || v == '';
  static void clear() => _cache.clear();
}

/* ---------- форматлаш ---------- */

String _two(int n) => n.toString().padLeft(2, '0');

String isoDate(DateTime d) => '${d.year}-${_two(d.month)}-${_two(d.day)}';
String today() => isoDate(DateTime.now());
String addDays(String iso, int n) {
  final d = DateTime.parse(iso);
  return isoDate(DateTime(d.year, d.month, d.day + n));
}

/// Бир йиллик даврнинг охирги куни (кабиса йилида ҳам бир кун йўқолмайди)
String _yearEnd(String iso) {
  final d = DateTime.parse(iso);
  return isoDate(DateTime(d.year + 1, d.month, d.day - 1));
}

/// Янги обуна даври: амалдаги обуна бўлса, у тугаган куннинг эртасидан бошланади (тўланган кунлар куймайди)
Rec nextPeriod(List<Rec> subs, String now) {
  var start = now;
  for (final s in [...subs]..sort((a, b) => '${a['start_date']}'.compareTo('${b['start_date']}'))) {
    if ('${s['start_date']}'.compareTo(start) <= 0 && '${s['end_date']}'.compareTo(start) >= 0) start = addDays('${s['end_date']}', 1);
  }
  return {'start_date': start, 'end_date': _yearEnd(start)};
}

/// Нофаол зот янги ёзувга таклиф қилинмайди, лекин аввал танланган бўлса кўринади
List<Rec> activeBreeds(List<Rec> rows, [Object? chosen]) => rows.where((b) => b['status'] != 'нофаол' || '${b['id']}' == '$chosen').toList();

int get curYear => DateTime.now().year;

/// '2026-12-13' → '13.12.2026'
String fmtDate(Object? v) {
  if (v == null || v == '') return '';
  final d = DateTime.tryParse('$v');
  if (d == null) return '$v';
  final l = d.isUtc ? d.toLocal() : d;
  return '${_two(l.day)}.${_two(l.month)}.${l.year}';
}

num numOf(Object? v) => v is num ? v : num.tryParse('${v ?? ''}'.replaceAll(RegExp(r'\s'), '').replaceAll(',', '.')) ?? 0;

/// 1250000 → '1 250 000'
String fmtNum(Object? v, [int digits = 0]) {
  if (v == null || v == '') return '';
  final n = numOf(v);
  final parts = n.abs().toStringAsFixed(digits).split('.');
  final whole = parts[0].replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => ' ');
  return '${n < 0 ? '−' : ''}$whole${digits > 0 ? ',${parts[1]}' : ''}';
}

String fmtMln(Object? v) => fmtNum(v, 2);

/// Бўш бўлмаганларини ажратгич билан қўшади
String joinText(Iterable<Object?> parts, [String sep = ', ']) => parts.where((p) => p != null && '$p'.trim().isNotEmpty).join(sep);

const species = ['қорамол', 'қўй', 'эчки', 'от'];
const animalStatus = ['боқувда', 'сотилган', 'сўйилган'];
const sexes = ['урғочи', 'буқа', 'эркак'];
const educations = ['олий', 'ўрта махсус', 'ўрта'];
