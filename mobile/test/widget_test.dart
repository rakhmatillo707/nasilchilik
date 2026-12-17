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
  var expired = false, smsOn = false, unpaid = false;

  http.Response reply(Object body, [int status = 200]) => http.Response.bytes(utf8.encode(jsonEncode(body)), status);

  setUp(() async {
    sent.clear();
    expired = false;
    smsOn = false;
    unpaid = false;
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    await Session.I.signOut();
    await Session.I.load();
    client = MockClient((r) async {
      sent.add(r);
      final p = r.url.path;
      if (p == '/api/apply' && r.method == 'GET') return reply({'enabled': true, 'sms': smsOn, 'login_sms': smsOn});
      if (p == '/api/apply/code') return reply({'ok': true});
      if (p == '/api/apply') return reply({'ok': true}, 201);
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
      if (p == '/api/roles') {
        return reply([
          {'id': 1, 'code': 'admin', 'name': 'Администратор', 'is_active': true, 'allowed': true},
          {'id': 2, 'code': 'farmer', 'name': 'Чорвадор', 'is_active': true, 'allowed': true, 'scope': 'farmer'},
        ]);
      }
      if (p == '/api/auth/me') return reply({...?Session.I.user, 'needs_payment': unpaid});
      if (p == '/api/subscription') return reply({'plans': [{'id': 1, 'name': 'Йиллик', 'months': 12, 'price': 44000}]});
      if (unpaid) return reply({'error': 'Обуна тўланмаган'}, 402);
      if (p == '/api/auth/profile') return reply({...?Session.I.user, ...jsonDecode(r.body) as Map<String, dynamic>});
      if (p == '/api/reports/farmers') {
        return reply([
          {'id': 1, 'name': r.url.queryParameters['region_id'] == null ? 'Андижон вилояти' : 'Асака тумани', 'count': 2, 'cattle': 5, 'sheep': 0},
        ]);
      }
      if (p == '/api/reports/tasks') {
        return reply([
          {'id': 3, 'kind': 'check', 'bucket': 'late', 'total': 1, 'due_from': '2026-12-01', 'due_to': '2026-12-04', 'late_days': 10, 'in_days': -13, 'insem_id': 9, 'species': 'қорамол', 'tag_number': '123', 'farmer_id': 7, 'farmer_name': 'Алиев Вали', 'farmer_phone': '901234567', 'mahalla': 'Ибрат'},
        ]);
      }
      if (p == '/api/inseminations/9') return reply({'id': 9, 'animal_id': 3, 'species': 'қорамол', 'insem_date': '2026-11-13'});
      if (p == '/api/users' && r.method == 'POST') return reply({'id': 5, 'username': 'vali'}, 201);
      if (p == '/api/farmers/7') return reply({'id': 7, 'full_name': 'Алиев Вали', 'phone': '+998901234567'});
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
    await t.ensureVisible(find.widgetWithText(FilledButton, 'Кириш'));
    await t.tap(find.widgetWithText(FilledButton, 'Кириш'));
    await t.pumpAndSettle();
  }

  Future<void> openApply(WidgetTester t) async {
    await Session.I.setServer('https://nasilchilik.uz');
    await t.pumpWidget(const App());
    await t.pumpAndSettle();
    await t.ensureVisible(find.text('Ариза ташлаш'));
    await t.tap(find.text('Ариза ташлаш'));
    await t.pumpAndSettle();
  }

  Future<void> press(WidgetTester t, String label) async {
    final b = find.widgetWithText(FilledButton, label);
    await t.ensureVisible(b);
    await t.tap(b);
    await t.pumpAndSettle();
  }

  testWidgets('ариза: SMS уланмаган бўлса кодсиз юборилади', (t) async {
    await openApply(t);
    await press(t, 'Аризани юбориш');
    expect(find.text('Исм ва фамилиянгизни киритинг'), findsOneWidget);
    await t.enterText(find.byType(TextField).at(0), 'Али Валиев');
    await t.enterText(find.byType(TextField).at(1), 'ав 12-34567'); // кириллда ёзилса ҳам лотинга ўгирилади
    await t.enterText(find.byType(TextField).at(2), '+998 93 111-22-55');
    expect(find.text('93 111 22 55'), findsOneWidget);
    await press(t, 'Аризани юбориш');
    expect(find.text('Манзилингизни тўлиқ киритинг'), findsOneWidget);
    await t.enterText(find.byType(TextField).at(3), 'Андижон, Асака, Ибрат маҳалласи');
    await press(t, 'Аризани юбориш');
    expect(find.text('Аризангиз юборилди'), findsOneWidget);
    expect(sent.last.url.path, '/api/apply');
    expect(jsonDecode(sent.last.body), {'phone': '931112255', 'full_name': 'Али Валиев', 'passport': 'AB1234567', 'address': 'Андижон, Асака, Ибрат маҳалласи'});
    await press(t, 'Кириш ойнасига қайтиш');
    expect(find.text('Тизимга кириш'), findsOneWidget);
  });

  testWidgets('ариза: SMS уланган бўлса код сўралади', (t) async {
    smsOn = true;
    await openApply(t);
    await t.enterText(find.byType(TextField).at(0), 'Али Валиев');
    await t.enterText(find.byType(TextField).at(1), 'AB1234567');
    await t.enterText(find.byType(TextField).at(2), '931112255');
    await t.enterText(find.byType(TextField).at(3), 'Андижон, Асака');
    await press(t, 'SMS код олиш');
    expect(sent.last.url.path, '/api/apply/code');
    expect(jsonDecode(sent.last.body)['full_name'], isNotEmpty); // SMS кетмаса, сервер аризани кодсиз сақлайди
    await t.enterText(find.byType(TextField), '12');
    await press(t, 'Аризани юбориш');
    expect(find.textContaining('та рақамни киритинг'), findsOneWidget);
    await t.enterText(find.byType(TextField), '123456');
    await press(t, 'Аризани юбориш');
    expect(find.text('Аризангиз юборилди'), findsOneWidget);
    expect(jsonDecode(sent.last.body)['code'], '123456');
  });

  for (final (name, size, scale) in const [('кичик телефон, катта ёзув', Size(320, 568), 1.6), ('планшет', Size(1180, 820), 1.0), ('ётиқ телефон', Size(844, 390), 1.0)]) {
    testWidgets('кириш саҳифаси сиғади: $name', (t) async {
      t.view.physicalSize = size;
      t.view.devicePixelRatio = 1;
      t.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(t.view.reset);
      addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
      await openApply(t);
      expect(t.takeException(), isNull);
    });
  }

  testWidgets('нотўғри парол хабари', (t) async {
    await enter(t, 'xato');
    expect(find.text('Логин ёки парол нотўғри'), findsOneWidget);
  });

  testWidgets('кириш, вилоят → туман → рўйхат, бўш форма сақланмайди', (t) async {
    await enter(t, 'to-gri-parol');
    await t.tap(find.text('Чорвадорлар'));
    await t.pumpAndSettle();
    expect(sent.first.url.toString(), 'http://192.168.1.5:4000/api/health');
    expect(find.byTooltip('Чорвадор қўшиш'), findsNothing); // қўшиш фақат туман ичида

    await t.tap(find.text('Андижон вилояти'));
    await t.pumpAndSettle();
    expect(sent.last.url.queryParameters['region_id'], '1');
    expect(sent.last.headers['Authorization'], 'Bearer t');
    expect(find.byTooltip('Чорвадор қўшиш'), findsNothing);
    await t.tap(find.text('Асака тумани'));
    await t.pumpAndSettle();
    expect(find.text('Алиев Вали'), findsOneWidget);

    await t.tap(find.byTooltip('Чорвадор қўшиш'));
    await t.pumpAndSettle();
    await t.tap(find.text('Сақлаш'));
    await t.pumpAndSettle();
    expect(find.text('Тўлдирилиши шарт'), findsWidgets);
    expect(sent.where((r) => r.method == 'POST' && r.url.path == '/api/farmers'), isEmpty);
  });

  testWidgets('бўлимлар суриб алмашади, қайтилганда янгиланади; амаллар «⋮» ичида', (t) async {
    await enter(t, 'to-gri-parol');
    int loads(String p) => sent.where((r) => r.url.path == p).length;
    await t.tap(find.text('Чорвадорлар'));
    await t.pumpAndSettle();
    expect(loads('/api/reports/farmers'), 1);
    await t.fling(find.text('Андижон вилояти'), const Offset(-400, 0), 1500);
    await t.pumpAndSettle();
    expect(loads('/api/reports/inseminations'), 1);
    await t.tap(find.text('Чорвадорлар'));
    await t.pumpAndSettle();
    expect(loads('/api/reports/farmers'), 2);

    await t.tap(find.text('Андижон вилояти'));
    await t.pumpAndSettle();
    await t.tap(find.text('Асака тумани'));
    await t.pumpAndSettle();
    await t.tap(find.byTooltip('Амаллар'));
    await t.pumpAndSettle();
    await t.tap(find.text('Ўчириш'));
    await t.pumpAndSettle();
    expect(find.text('Ўчирилсинми?'), findsOneWidget);
    expect(sent.where((r) => r.method == 'DELETE'), isEmpty);
  });

  testWidgets('«Бугун»: кечиккан иш кўринади, натижаси шу ердан киритилади; қолган бўлимлар менюда', (t) async {
    t.view.physicalSize = const Size(360, 720);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await enter(t, 'to-gri-parol');
    expect(find.text('Кечиккан 1'), findsOneWidget);
    expect(find.text('10 кун кечикди'), findsOneWidget);
    await t.tap(find.text('Алиев Вали'));
    await t.pumpAndSettle();
    await t.tap(find.text('Натижани киритиш'));
    await t.pumpAndSettle();
    expect(sent.last.url.path, '/api/inseminations/9');
    expect(find.text('Текширув натижалари'), findsOneWidget);
    await t.tap(find.byTooltip('Ёпиш'));
    await t.pumpAndSettle();
    await t.tap(find.text('Меню'));
    await t.pumpAndSettle();
    expect(find.text('Тест Админ'), findsOneWidget);
    await t.tap(find.text('Уруғ ҳисоби'));
    await t.pumpAndSettle();
    expect(sent.last.url.path, '/api/reports/semen');
  });

  testWidgets('профиль: логин ва телефон алмашади, расм ўчирилади', (t) async {
    t.view.physicalSize = const Size(360, 720);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await enter(t, 'to-gri-parol');
    const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    await Session.I.setUser({...?Session.I.user, 'photo': px});
    await t.tap(find.text('Меню'));
    await t.pumpAndSettle();
    await t.tap(find.text('Тест Админ'));
    await t.pumpAndSettle();

    await t.tap(find.text('Ўчириш'));
    await t.pumpAndSettle();
    await t.tap(find.text('Ўчириш').last);
    await t.pumpAndSettle();
    expect(jsonDecode(sent.last.body), {'photo': null});
    expect(find.text('Расм қўйиш'), findsOneWidget);

    await t.scrollUntilVisible(find.text('Таҳрирлаш'), 100, scrollable: find.byType(Scrollable).last);
    await t.pumpAndSettle();
    await t.tap(find.text('Таҳрирлаш'));
    await t.pumpAndSettle();
    await t.enterText(find.byType(TextField).at(1), 'yangi');
    await t.enterText(find.byType(TextField).at(2), '+998 90 abc123 45 67'); // ҳарфлар ёзилмайди
    await t.tap(find.text('Сақлаш'));
    await t.pumpAndSettle();
    expect(jsonDecode(sent.last.body), {'full_name': 'Тест Админ', 'username': 'yangi', 'phone': '+998 90 123 45 67', 'position': null, 'role': 'admin'});
    expect(Session.I.user?['username'], 'yangi');
    expect(find.text('+998 90 123 45 67'), findsOneWidget);

    // чиқиш профил ичида
    await t.scrollUntilVisible(find.text('Чиқиш'), 100, scrollable: find.byType(Scrollable).last);
    await t.pumpAndSettle();
    await t.tap(find.text('Чиқиш'));
    await t.pumpAndSettle();
    await t.tap(find.text('Чиқиш').last);
    await t.pumpAndSettle();
    expect(Session.I.signedIn, isFalse);
    expect(find.widgetWithText(FilledButton, 'Кириш'), findsOneWidget);
  });

  testWidgets('рухсатлар: кассирда фақат биллинг, ўчириш тугмаси йўқ; рухсат ўзгарса меню янгиланади', (t) async {
    await enter(t, 'to-gri-parol');
    await Session.I.setUser({...?Session.I.user, 'role': 'r1', 'permissions': ['billing.view', 'billing.create']});
    await t.pumpAndSettle();
    expect(find.text('Бугун'), findsNothing);
    expect(find.text('Чорвадорлар'), findsNothing);
    expect(find.text('Биллинг'), findsOneWidget);
    expect(find.text('Бозор'), findsNothing);
    expect(find.text('Фойдаланувчилар'), findsNothing);
    expect(can('billing.create'), isTrue);
    expect(can('billing.delete'), isFalse);
    await Session.I.setUser({...?Session.I.user, 'permissions': ['farmers.view', 'users.view']});
    await t.pumpAndSettle();
    expect(find.text('Чорвадорлар'), findsWidgets);
    await t.tap(find.text('Меню'));
    await t.pumpAndSettle();
    expect(find.text('Фойдаланувчилар'), findsOneWidget);
    expect(find.text('Биллинг'), findsNothing);
  });

  testWidgets('чорвадор роли: ўз саҳифалари очилади, картасини ўзгартириш ва чорвадор қўшиш тугмаси йўқ', (t) async {
    await enter(t, 'to-gri-parol');
    await Session.I.setUser({
      ...?Session.I.user,
      'role': 'farmer',
      'scope': {'type': 'farmer', 'id': 7},
      'permissions': ['farmers.view', 'farmers.create', 'farmers.update', 'inseminations.view', 'status.view', 'billing.view', 'market.view', 'market.create', 'market.update'],
    });
    await t.pumpAndSettle();
    expect(find.text('Чорвадорлар'), findsNothing);
    expect(canCard('farmers.create'), isFalse);
    await t.tap(find.text('Чорваларим'));
    await t.pumpAndSettle();
    expect(sent.any((r) => r.url.path == '/api/farmers/7'), isTrue);
    expect(find.text('Чорва қўшиш'), findsOneWidget);
    expect(find.text('Таҳрирлаш'), findsNothing);
    await t.tap(find.text('Ҳолат'));
    await t.pumpAndSettle();
    await t.tap(find.text('Эркак'));
    await t.pumpAndSettle();
    expect(sent.last.url.queryParameters, {'farmer_id': '7', 'sex': 'male'});
    await t.tap(find.text('Меню'));
    await t.pumpAndSettle();
    expect(find.text('Тўловларим'), findsOneWidget);
  });

  testWidgets('фойдаланувчи қўшиш: чорвадор роли картага боғланади', (t) async {
    t.view.physicalSize = const Size(400, 1600);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    await enter(t, 'to-gri-parol');
    await Session.I.setUser({...?Session.I.user, 'permissions': ['users.view', 'users.create']});
    await t.pumpAndSettle();
    await t.tap(find.text('Фойдаланувчилар'));
    await t.pumpAndSettle();
    await t.tap(find.text('Қўшиш'));
    await t.pumpAndSettle();
    expect(find.text('Рўйхатдан танлаш'), findsNothing);
    await t.enterText(find.byType(TextField).at(0), 'vali');
    await t.enterText(find.byType(TextField).at(1), 'parol-123');
    await t.tap(find.text('танланг…'));
    await t.pumpAndSettle();
    await t.tap(find.text('Чорвадор'));
    await t.pumpAndSettle();
    await t.tap(find.text('Рўйхатдан танлаш'));
    await t.pumpAndSettle();
    await t.enterText(find.byType(TextField), 'Алиев');
    await t.pump(const Duration(milliseconds: 400));
    await t.pumpAndSettle();
    await t.tap(find.text('Алиев Вали'));
    await t.pumpAndSettle();
    await t.tap(find.text('Сақлаш'));
    await t.pumpAndSettle();
    final post = sent.lastWhere((r) => r.method == 'POST' && r.url.path == '/api/users');
    expect(jsonDecode(post.body), containsPair('farmer_id', 7));
    expect(jsonDecode(post.body), containsPair('role', 'farmer'));
    await t.pump(const Duration(seconds: 2)); // янги қаторни ажратиб кўрсатиш тугасин
  });

  testWidgets('парол алмашса янги токен ишлатилади', (t) async {
    await enter(t, 'to-gri-parol');
    await Session.I.setToken('t2');
    await apiList('/market');
    expect(sent.last.headers['Authorization'], 'Bearer t2');
    await Session.I.signOut();
    await t.pumpAndSettle();
  });

  testWidgets('сессия тугаса кириш саҳифасига қайтади', (t) async {
    await enter(t, 'to-gri-parol');
    expired = true;
    await t.tap(find.text('Уруғлантириш'));
    await t.pumpAndSettle();
    expect(find.text('Сессия муддати тугади, қайта киринг'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Кириш'), findsOneWidget);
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

  testWidgets('обуна тўланмаган бўлса фақат тўлов саҳифаси очилади, тўлангач бўлимлар чиқади', (t) async {
    unpaid = true;
    await enter(t, 'to-gri-parol');
    expect(find.text('${fmtNum(44000)} сўм / 12 ой'), findsOneWidget);
    expect(find.text('Меню'), findsNothing);
    unpaid = false;
    await t.tap(find.text('Тўладим, текшириш'));
    await t.pumpAndSettle();
    expect(find.text('Click орқали тўлаш'), findsNothing);
    expect(find.text('Меню'), findsWidgets);
  });
}
