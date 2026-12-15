import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Click саҳифасини браузерда (ёки Click иловасида) очади — backend/src/click.js
Future<void> openClick() async {
  try {
    final url = Uri.parse((await api('/subscription/pay', method: 'POST') as Rec)['url'] as String);
    if (!await launchUrl(url, mode: LaunchMode.externalApplication).onError((_, _) => false)) toast('Click саҳифаси очилмади', error: true);
  } on ApiError catch (e) {
    toast(e.message, error: true);
  }
}

/// Обуна тўланмагунча бошқа бўлимлар ўрнида шу саҳифа туради (main.dart)
class PayPage extends StatefulWidget {
  const PayPage({super.key});
  @override
  State<PayPage> createState() => _PayPageState();
}

class _PayPageState extends State<PayPage> with WidgetsBindingObserver {
  Object? price;
  bool busy = false;
  Timer? timer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _loadPrice();
    // тўлов тасдиғи Click'дан бир неча сония кейин келиши мумкин — ўзи очилади
    timer = Timer.periodic(const Duration(seconds: 5), (_) {
      final s = WidgetsBinding.instance.lifecycleState;
      if (s == null || s == AppLifecycleState.resumed) Session.I.refresh();
    });
  }

  @override
  void dispose() {
    timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Click'дан иловага қайтилганда дарров текширилади
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) return;
    Session.I.refresh();
    if (price == null) _loadPrice();
  }

  Future<void> _loadPrice() async {
    try {
      final r = await apiRec('/subscription');
      if (mounted) setState(() => price = r['price']);
    } on ApiError catch (_) {}
  }

  Future<void> _pay() async {
    setState(() => busy = true);
    await openClick();
    if (mounted) setState(() => busy = false);
  }

  Future<void> _check() async {
    setState(() => busy = true);
    await Session.I.refresh();
    if (!mounted) return;
    setState(() => busy = false);
    if (Session.I.needsPayment) toast('Тўлов ҳали келмади. Бир дақиқадан сўнг қайта текширинг', error: true);
  }

  Future<void> _signOut() async {
    if (await ask(context, title: 'Чиқасизми?', text: 'Қайта кириш учун логин ва парол керак бўлади.', ok: 'Чиқиш', icon: Icons.logout)) Session.I.signOut();
  }

  @override
  Widget build(BuildContext context) {
    final until = Session.I.user?['paid_until'];
    return Scaffold(
      appBar: AppBar(title: const Text('Обуна')),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        const SizedBox(height: 24),
        const Icon(Icons.payments_outlined, size: 56, color: C.brand),
        const SizedBox(height: 16),
        Text(until == null ? 'Обунани тўланг' : 'Обуна муддати тугади', textAlign: TextAlign.center, style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w600)),
        const SizedBox(height: 10),
        Text(
          until == null
              ? 'Аризангиз тасдиқланган. Тизимдан фойдаланиш учун бир йиллик обунани тўланг.'
              : 'Обунангиз ${fmtDate(until)} куни тугаган. Давом этиш учун янги йилга тўланг.',
          textAlign: TextAlign.center,
          style: const TextStyle(color: C.muted, fontSize: 15, height: 1.45),
        ),
        const SizedBox(height: 20),
        Text('${price == null ? '…' : fmtNum(price)} сўм / 1 йил', textAlign: TextAlign.center, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700)),
        const SizedBox(height: 24),
        FilledButton(onPressed: busy ? null : _pay, child: const Text('Click орқали тўлаш')),
        const SizedBox(height: 10),
        OutlinedButton(onPressed: busy ? null : _check, child: const Text('Тўладим, текшириш')),
        const SizedBox(height: 10),
        TextButton(onPressed: _signOut, child: const Text('Чиқиш')),
      ]),
    );
  }
}
