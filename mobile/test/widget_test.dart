import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nasilchilik/api.dart';
import 'package:nasilchilik/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Серверсиз: сўровларга тайёр жавоб қайтаради
void main() {
  final sent = <http.Request>[];
  var expired = false;

  http.Response reply(Object body, [int status = 200]) => http.Response.bytes(utf8.encode(jsonEncode(body)), status);

  setUp(() async {
    sent.clear();
    expired = false;
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    await Session.I.signOut();
    await Session.I.load();
    client = MockClient((r) async {
      sent.add(r);
      final p = r.url.path;
      if (p == '/api/health') return reply({'ok': true});
      if (p == '/api/auth/login') {
        return jsonDecode(r.body)['password'] == 'to-gri-parol'
            ? reply({
                'token': 't',
                'user': {'id': 1, 'username': 'admin', 'full_name': 'Тест Админ', 'role': 'admin'},
              })
            : reply({'error': 'Логин ёки парол нотўғри'}, 401);
      }
      if (expired) return reply({'error': 'Сессия муддати тугади, қайта киринг'}, 401);
      if (p == '/api/reports/farmers') {
        return reply([
          {'id': 1, 'name': r.url.queryParameters['region_id'] == null ? 'Андижон вилояти' : 'Асака тумани', 'count': 2, 'cattle': 5, 'sheep': 0},
        ]);
      }
      if (p == '/api/farmers') {
        return reply([
          {'id': 7, 'full_name': 'Алиев Вали', 'phone': '+998901234567', 'cattle_count': 5, 'sheep_count': 0},
        ]);
      }
      return reply([]);
    });
  });

  Future<void> enter(WidgetTester t, String password) async {
    await t.pumpWidget(const App());
    await t.enterText(find.byType(TextField).at(0), '192.168.1.5');
    await t.enterText(find.byType(TextField).at(1), 'admin');
    await t.enterText(find.byType(TextField).at(2), password);
    await t.tap(find.text('Кириш'));
    await t.pumpAndSettle();
  }

  testWidgets('нотўғри парол хабари', (t) async {
    await enter(t, 'xato');
    expect(find.text('Логин ёки парол нотўғри'), findsOneWidget);
  });

  testWidgets('кириш, вилоят → туман → рўйхат, бўш форма сақланмайди', (t) async {
    await enter(t, 'to-gri-parol');
    expect(find.text('Тест Админ'), findsOneWidget);
    expect(sent.first.url.toString(), 'http://192.168.1.5:4000/api/health');

    await t.tap(find.text('Чорвадорлар'));
    await t.pumpAndSettle();
    await t.tap(find.text('Андижон вилояти'));
    await t.pumpAndSettle();
    expect(sent.last.url.queryParameters['region_id'], '1');
    expect(sent.last.headers['Authorization'], 'Bearer t');
    await t.tap(find.text('Асака тумани'));
    await t.pumpAndSettle();
    expect(find.text('Алиев Вали'), findsOneWidget);

    await t.tap(find.text('Чорвадор қўшиш'));
    await t.pumpAndSettle();
    await t.tap(find.text('Сақлаш'));
    await t.pumpAndSettle();
    expect(find.text('Тўлдирилиши шарт'), findsWidgets);
    expect(sent.where((r) => r.method == 'POST' && r.url.path == '/api/farmers'), isEmpty);
  });

  testWidgets('сессия тугаса кириш саҳифасига қайтади', (t) async {
    await enter(t, 'to-gri-parol');
    expired = true;
    await t.tap(find.text('Чорвадорлар'));
    await t.pumpAndSettle();
    expect(find.text('Сессия муддати тугади, қайта киринг'), findsOneWidget);
    expect(find.text('Кириш'), findsOneWidget);
  });

  test('узилган уланишда ўқиш такрорланади, ёзиш эса йўқ', () async {
    var n = 0;
    client = MockClient((r) async {
      n++;
      if (n == 1) throw http.ClientException('closed');
      return reply([]);
    });
    await Session.I.setServer('http://192.168.1.5:4000');
    expect(await apiList('/farmers'), isEmpty);
    n = 0;
    await expectLater(saveRec('/farmers', {'full_name': 'A'}), throwsA(isA<ApiError>()));
    expect(n, 1);
  });
}
