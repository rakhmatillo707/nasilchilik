import 'package:flutter/services.dart';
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
import 'market.dart';
import 'profile.dart';
import 'semen.dart';
import 'status.dart';
import 'today.dart';
import 'users.dart';

/// Кундалик бўлимлар пастдаги менюда, қолганлари «Меню» ичида; суриб ҳам алмаштирилади
class HomePage extends StatefulWidget {
  const HomePage({super.key});
  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> with SingleTickerProviderStateMixin {
  /// Чорвадорга рўйхат ўрнига тўғри ўз саҳифаси очилади
  final int? farmer = Session.I.own == 'farmer' ? Session.I.ownId : null;
  late final List<(String, String, IconData, Widget)> sections = [
    if (can('status.view') || can('inseminations.view')) ('Бугун', 'Бугун', Icons.event_available_outlined, const TodayPage()),
    if (farmer != null && can('farmers.view')) ('Чорваларим', 'Чорваларим', Icons.pets_outlined, FarmerPage(farmer!))
    else if (can('farmers.view')) ('Чорвадорлар', 'Чорвадорлар', Icons.people_outline, DrillPage([farmersSpec()])),
    if (can('inseminations.view')) ('Уруғлантириш', 'Уруғлантириш', Icons.vaccines_outlined, farmer != null ? FarmerInseminationsPage(farmer!) : DrillPage([inseminationsSpec()])),
    if (can('status.view')) ('Ҳолат', 'Жорий ҳолат', Icons.monitor_heart_outlined, farmer != null ? StatusFarmerPage(farmer!, female: true, choose: true) : DrillPage(statusSpecs())),
    ('Меню', 'Меню', Icons.menu, const _MenuPage()),
  ];
  late final tabs = TabController(length: sections.length, vsync: this)..addListener(_moved);
  int at = 0;

  @override
  void initState() {
    super.initState();
    Session.I.refresh(); // рухсатлар ўзгарган бўлса, саҳифа янгидан қурилади (main.dart)
  }

  void _moved() {
    if (at != tabs.index) setState(() => at = tabs.index);
  }

  @override
  void dispose() {
    tabs.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PopScope(
        // «орқага» аввал биринчи бўлимга қайтаради, кейин иловадан чиқаради
        canPop: false,
        onPopInvokedWithResult: (done, _) {
          if (done) return;
          tabs.index == 0 ? SystemNavigator.pop() : tabs.animateTo(0);
        },
        child: Scaffold(
          appBar: AppBar(
            title: Text(sections[at].$2),
            actions: [
              if (sections[at].$1 == 'Бугун') Padding(padding: const EdgeInsets.only(right: 4), child: Text(fmtDate(today()), style: const TextStyle(color: C.muted, fontSize: 14))),
              IconButton(
                tooltip: 'Профиль',
                padding: EdgeInsets.zero,
                onPressed: () => go<void>(context, const ProfilePage()),
                icon: ListenableBuilder(listenable: Session.I, builder: (_, _) => Avatar(Session.I.user ?? const {}, size: 34)),
              ),
              const SizedBox(width: 8),
            ],
          ),
          bottomNavigationBar: Material(
            color: Colors.white,
            child: SafeArea(
              top: false,
              child: DecoratedBox(
                decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))),
                child: Row(children: [
                  for (final (i, (label, _, icon, _)) in sections.indexed)
                    // узун ёзувга кўпроқ жой
                    Expanded(flex: label.length > 7 ? 5 : 3, child: _NavItem(label, icon, selected: at == i, onTap: () => tabs.animateTo(i))),
                ]),
              ),
            ),
          ),
          body: TabBarView(
            controller: tabs,
            children: [
              for (final (i, (_, _, _, page)) in sections.indexed) InTabs(controller: tabs, index: i, child: _Keep(child: page)),
            ],
          ),
        ),
      );
}

class _NavItem extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;
  const _NavItem(this.label, this.icon, {required this.selected, required this.onTap});
  @override
  Widget build(BuildContext context) {
    final color = selected ? C.brand : C.muted;
    return Semantics(
      selected: selected,
      button: true,
      child: InkWell(
        onTap: onTap,
        child: SizedBox(
          height: 58,
          child: Column(children: [
            Container(height: 3, margin: const EdgeInsets.symmetric(horizontal: 12), color: selected ? C.brand : Colors.transparent),
            const Spacer(),
            Icon(icon, color: color, size: 24),
            const SizedBox(height: 2),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 2),
              child: FittedBox(child: Text(label, style: TextStyle(fontSize: 11.5, color: color, fontWeight: selected ? FontWeight.w600 : FontWeight.w500))),
            ),
            const Spacer(),
          ]),
        ),
      ),
    );
  }
}

/// Камроқ ишлатиладиган бўлимлар ва профиль
class _MenuPage extends StatelessWidget {
  const _MenuPage();

  @override
  Widget build(BuildContext context) {
    void open(Widget page) => go<void>(context, page);
    final id = Session.I.ownId; // ўз картасига боғланган логин: рўйхат ўрнига ўз саҳифаси
    final farmer = id != null && Session.I.own == 'farmer', inseminator = id != null && Session.I.own == 'inseminator';
    return ListView(children: [
      if (can('market.view')) MenuRow(Icons.storefront_outlined, 'Бозор', 'чорва сотув эълонлари', () => open(const MarketPage())),
      if (inseminator && can('inseminators.view')) MenuRow(Icons.badge_outlined, 'Хизматларим', 'хизмат турлари ва нархлари', () => open(InseminatorPage(id)))
      else if (can('inseminators.view')) MenuRow(Icons.badge_outlined, 'Осеменаторлар', 'ходимлар ва хизматлари', () => open(DrillPage([inseminatorsSpec()]))),
      if (inseminator && can('semen.view')) MenuRow(Icons.science_outlined, 'Уруғ ҳисобим', 'кирим, чиқим, буюртма', () => open(SemenInseminatorPage(id, year: curYear)))
      else if (can('semen.view')) MenuRow(Icons.science_outlined, 'Уруғ ҳисоби', 'кирим, чиқим, буюртма', () => open(DrillPage([semenSpec()]))),
      if (farmer && can('billing.view')) MenuRow(Icons.payments_outlined, 'Тўловларим', 'тўлов ва обуна', () => open(BillingFarmerPage(id)))
      else if (can('billing.view')) MenuRow(Icons.payments_outlined, 'Биллинг', 'тўлов ва обуна', () => open(DrillPage([billingSpec()]))),
      if (can('data.view')) MenuRow(Icons.menu_book_outlined, 'Маълумотлар', 'зотлар ва биологик даврлар', () => open(const DataPage())),
      if (can('users.view')) MenuRow(Icons.admin_panel_settings_outlined, 'Фойдаланувчилар', 'логин ва ҳуқуқлар', () => open(const UsersPage())),
      const SizedBox(height: 14),
      ProfileRow(() => open(const ProfilePage())),
      const SizedBox(height: 16),
    ]);
  }
}

/// Бўлим алмашганда рўйхат ва танланган йил/фильтр жойида қолади
class _Keep extends StatefulWidget {
  final Widget child;
  const _Keep({required this.child});
  @override
  State<_Keep> createState() => _KeepState();
}

class _KeepState extends State<_Keep> with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;
  @override
  Widget build(BuildContext context) {
    super.build(context);
    return widget.child;
  }
}
