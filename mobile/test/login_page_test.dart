import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:nasilchilik/api.dart';
import 'package:nasilchilik/main.dart';
import 'package:nasilchilik/pages/login_intro.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Кириш саҳифаси: бўлим очилганда форма яширилади, «Кириш» уни қайтаради
void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
    await Session.I.signOut();
    await Session.I.load();
    client = MockClient((r) async => http.Response.bytes(utf8.encode(jsonEncode({'enabled': true, 'sms': false})), 200));
    await Session.I.setServer('https://nasilchilik.uz');
  });

  for (final (name, size, scale) in const [('телефон', Size(375, 812), 1.0), ('кичик телефон, катта ёзув', Size(320, 568), 1.6), ('планшет', Size(1180, 820), 1.0), ('ётиқ телефон', Size(844, 390), 1.0)]) {
    testWidgets('бўлим → «Кириш» → форма: $name', (t) async {
      t.view.physicalSize = size;
      t.view.devicePixelRatio = 1;
      t.platformDispatcher.textScaleFactorTestValue = scale;
      addTearDown(t.view.reset);
      addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
      await t.pumpWidget(const App());
      await t.pumpAndSettle();
      expect(find.text('Тизимга кириш'), findsOneWidget);
      await t.enterText(find.byType(TextField).first, 'sinov');

      for (final s in Section.values) {
        final tab = find.descendant(of: find.byType(IntroTabs), matching: find.text(s.label));
        await t.ensureVisible(tab);
        await t.tap(tab);
        await t.pumpAndSettle();
        expect(find.text('Тизимга кириш'), findsNothing);
        expect(find.text(s.title), findsOneWidget);
        expect(find.widgetWithText(FilledButton, 'Кириш'), findsOneWidget);
        expect(t.takeException(), isNull);
      }

      await t.tap(find.widgetWithText(FilledButton, 'Кириш'));
      await t.pumpAndSettle();
      expect(find.text('Тизимга кириш'), findsOneWidget);
      expect(find.text('sinov'), findsOneWidget); // ёзилгани сақланади

      // телефоннинг «орқага» тугмаси ҳам формани қайтаради
      final tab = find.descendant(of: find.byType(IntroTabs), matching: find.text(Section.market.label));
      await t.ensureVisible(tab);
      await t.tap(tab);
      await t.pumpAndSettle();
      await t.binding.handlePopRoute();
      await t.pumpAndSettle();
      expect(find.text('Тизимга кириш'), findsOneWidget);
      expect(t.takeException(), isNull);
    });
  }
}
