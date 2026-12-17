import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Click саҳифасини браузерда (ёки Click иловасида) очади — backend/src/click.js
Future<void> openClick(int planId) async {
  try {
    final url = Uri.parse((await api('/subscription/pay', method: 'POST', body: {'plan_id': planId}) as Rec)['url'] as String);
    if (!await launchUrl(url, mode: LaunchMode.externalApplication).onError((_, _) => false)) toast('Click саҳифаси очилмади', error: true);
  } on ApiError catch (e) {
    toast(e.message, error: true);
  }
}

/// Обуна тўланмагунча бошқа бўлимлар ўрнида шу саҳифа туради (main.dart); узайтириш учун профилдан ҳам очилади
class PayPage extends StatefulWidget {
  const PayPage({super.key});
  @override
  State<PayPage> createState() => _PayPageState();
}

class _PayPageState extends State<PayPage> with WidgetsBindingObserver {
  List<Rec>? plans;
  bool busy = false;
  Timer? timer;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _loadPlans();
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
    if (plans == null) _loadPlans();
  }

  Future<void> _loadPlans() async {
    try {
      final r = await apiRec('/subscription');
      if (mounted) setState(() => plans = ((r['plans'] ?? const []) as List).cast<Rec>());
    } on ApiError catch (_) {}
  }

  Future<void> _pay(int planId) async {
    setState(() => busy = true);
    await openClick(planId);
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
    return ListenableBuilder(listenable: Session.I, builder: (context, _) => _page(context));
  }

  Widget _page(BuildContext context) {
    final until = Session.I.user?['paid_until'];
    final blocked = Session.I.needsPayment;
    return Scaffold(
      appBar: AppBar(title: const Text('Обуна')),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        const SizedBox(height: 24),
        const Icon(Icons.payments_outlined, size: 56, color: C.brand),
        const SizedBox(height: 16),
        Text(!blocked ? (until == null ? 'Обуна олиш' : 'Обунани узайтириш') : until == null ? 'Обунани тўланг' : 'Обуна муддати тугади', textAlign: TextAlign.center, style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w600)),
        const SizedBox(height: 10),
        Text(
          !blocked
              ? (until == null ? 'Тарифни танланг. Обуна тўловдан кейин ўзи очилади.' : 'Обунангиз ${fmtDate(until)} гача. Янги муддат ундан кейин бошланади.')
              : until == null
              ? 'Аризангиз тасдиқланган. Тизимдан фойдаланиш учун тариф танлаб, обунани тўланг.'
              : 'Обунангиз ${fmtDate(until)} куни тугаган. Давом этиш учун тариф танлаб, тўланг.',
          textAlign: TextAlign.center,
          style: const TextStyle(color: C.muted, fontSize: 15, height: 1.45),
        ),
        const SizedBox(height: 20),
        if (plans == null) const Center(child: CircularProgressIndicator()),
        if (plans?.isEmpty ?? false) const Text('Ҳозирча сотувда тариф йўқ', textAlign: TextAlign.center, style: TextStyle(color: C.muted)),
        for (final p in plans ?? const <Rec>[]) ...[
          Panel(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text('${p['name']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
              const SizedBox(height: 4),
              Text('${fmtNum(p['price'])} сўм / ${p['months']} ой', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w700)),
              if (joinText([p['info']]).isNotEmpty) Text('${p['info']}', style: const TextStyle(color: C.muted, fontSize: 13.5)),
              const SizedBox(height: 12),
              FilledButton(onPressed: busy ? null : () => _pay(p['id'] as int), child: const Text('Click орқали тўлаш')),
            ]),
          ),
          const SizedBox(height: 10),
        ],
        if (blocked) ...[
          OutlinedButton(onPressed: busy ? null : _check, child: const Text('Тўладим, текшириш')),
          const SizedBox(height: 10),
          TextButton(onPressed: _signOut, child: const Text('Чиқиш')),
        ],
      ]),
    );
  }
}
