import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'pages/home.dart';
import 'pages/login.dart';
import 'pages/pay.dart';
import 'ui/theme.dart';
import 'ui/widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Session.I.load();
  runApp(const App());
}

class App extends StatefulWidget {
  const App({super.key});
  @override
  State<App> createState() => _AppState();
}

class _AppState extends State<App> {
  bool signedIn = Session.I.signedIn, unpaid = Session.I.needsPayment;

  @override
  void initState() {
    super.initState();
    Session.I.addListener(_sync);
  }

  @override
  void dispose() {
    Session.I.removeListener(_sync);
    super.dispose();
  }

  void _sync() {
    // чиқилганда ва обуна тугаганда очиқ саҳифаларнинг ҳаммаси ёпилади
    if ((signedIn && !Session.I.signedIn) || (!unpaid && Session.I.needsPayment)) navKey.currentState?.popUntil((r) => r.isFirst);
    setState(() {
      signedIn = Session.I.signedIn;
      unpaid = Session.I.needsPayment;
    });
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Насилчилик',
        debugShowCheckedModeBanner: false,
        navigatorKey: navKey,
        scaffoldMessengerKey: messengerKey,
        theme: appTheme(),
        locale: const Locale('uz'),
        supportedLocales: const [Locale('uz')],
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        home: !signedIn
            ? const LoginPage()
            : unpaid
            ? const PayPage()
            : HomePage(key: ValueKey(Session.I.access)) /* роль ўзгарса меню ва ҳуқуқлар янгиланади */,
      );
}
