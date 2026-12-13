import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/drill.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'billing.dart';
import 'data.dart';
import 'farmers.dart';
import 'inseminations.dart';
import 'inseminators.dart';
import 'login.dart';
import 'market.dart';
import 'semen.dart';
import 'status.dart';
import 'users.dart';

class HomePage extends StatelessWidget {
  const HomePage({super.key});

  static final List<(String, String, IconData, Widget Function())> sections = [
    ('Чорвадорлар', 'чорвадор ва чорвалар', Icons.groups_outlined, () => DrillPage([farmersSpec()])),
    ('Уруғлантириш', 'қўшиш ва текширув', Icons.vaccines_outlined, () => DrillPage([inseminationsSpec()])),
    ('Жорий ҳолат', 'кимнинг муддати келди', Icons.monitor_heart_outlined, () => DrillPage(statusSpecs())),
    ('Маркетплейс', 'чорва савдоси', Icons.storefront_outlined, () => const MarketPage()),
    ('Осеменаторлар', 'ходим ва хизматлар', Icons.badge_outlined, () => DrillPage([inseminatorsSpec()])),
    ('Уруғ ҳисоби', 'кирим, чиқим, буюртма', Icons.inventory_2_outlined, () => DrillPage([semenSpec()])),
    ('Биллинг', 'тўлов ва обуна', Icons.payments_outlined, () => DrillPage([billingSpec()])),
    ('Маълумотлар', 'зот ва даврлар', Icons.menu_book_outlined, () => const DataPage()),
  ];

  Future<void> _signOut(BuildContext context) async {
    if (await ask(context, title: 'Чиқасизми?', text: 'Қайта кириш учун логин ва парол керак бўлади.', ok: 'Чиқиш', icon: Icons.logout)) Session.I.signOut();
  }

  @override
  Widget build(BuildContext context) {
    final u = Session.I.user ?? const {};
    final items = [...sections, if (Session.I.isAdmin) ('Фойдаланувчилар', 'логин ва ҳуқуқлар', Icons.manage_accounts_outlined, () => const UsersPage())];
    return Scaffold(
      appBar: AppBar(
        title: const Row(children: [Logo(size: 32), SizedBox(width: 10), Expanded(child: Text('Насилчилик', overflow: TextOverflow.ellipsis))]),
        actions: [
          PopupMenuButton<String>(
            tooltip: 'Меню',
            icon: const Icon(Icons.account_circle_outlined),
            onSelected: (v) => v == 'password' ? go<void>(context, passwordForm()) : _signOut(context),
            itemBuilder: (_) => const [
              PopupMenuItem(value: 'password', child: ListTile(contentPadding: EdgeInsets.zero, leading: Icon(Icons.key_outlined), title: Text('Паролни алмаштириш'))),
              PopupMenuItem(value: 'out', child: ListTile(contentPadding: EdgeInsets.zero, leading: Icon(Icons.logout), title: Text('Чиқиш'))),
            ],
          ),
        ],
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 900),
            child: CustomScrollView(slivers: [
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(16, 18, 16, 14),
                sliver: SliverToBoxAdapter(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${u['full_name'] ?? u['username'] ?? ''}', style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
                    Text('${u['position'] ?? 'Бўлимни танланг'}', style: const TextStyle(color: C.muted)),
                  ]),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 20),
                sliver: SliverGrid.builder(
                  gridDelegate: SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 220, mainAxisExtent: 88 + MediaQuery.textScalerOf(context).scale(42), crossAxisSpacing: 10, mainAxisSpacing: 10),
                  itemCount: items.length,
                  itemBuilder: (_, i) {
                    final (title, sub, icon, page) = items[i];
                    return Panel(
                      onTap: () => go<void>(context, page()),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Container(padding: const EdgeInsets.all(8), decoration: BoxDecoration(color: C.brandSoft, borderRadius: BorderRadius.circular(11)), child: Icon(icon, color: C.brand, size: 25)),
                        const Spacer(),
                        FittedBox(fit: BoxFit.scaleDown, child: Text(title, style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700))),
                        Text(sub, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: C.muted, fontSize: 12.5)),
                      ]),
                    );
                  },
                ),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}
