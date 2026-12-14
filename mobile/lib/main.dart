import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'pages/home.dart';
import 'pages/login.dart';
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
  bool signedIn = Session.I.signedIn;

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
    // чиқилганда очиқ саҳифаларнинг ҳаммаси ёпилади
    if (signedIn && !Session.I.signedIn) navKey.currentState?.popUntil((r) => r.isFirst);
    setState(() => signedIn = Session.I.signedIn);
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
        home: signedIn ? HomePage(key: ValueKey(Session.I.user?['role'])) /* роль ўзгарса меню ва ҳуқуқлар янгиланади */ : const LoginPage(),
      );
}
