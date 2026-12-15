import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/drill.dart';
import '../ui/list.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'farmers.dart';
import 'inseminations.dart';
import 'market.dart';
import 'status.dart';

const _kinds = {
  'check': ('бўғозлик текшируви', Color(0xFF8A5A12)),
  'uzd': ('УЗИ текшируви', Color(0xFF24589A)),
  'rectal': ('ректал текширув', Color(0xFF24589A)),
  'birth': ('туғиш вақти', Color(0xFF1D6B42)),
  'insem': ('уруғлантириш', Color(0xFF1D6B42)),
};
const _buckets = [('now', 'Бугун'), ('late', 'Кечиккан'), ('soon', '14 кунда')];
const _none = {'now': 'Бугунга иш йўқ', 'late': 'Кечиккан иш йўқ', 'soon': 'Яқин 14 кунда иш йўқ'};

String _animal(Rec t) => joinText([t['species'], t['tag_number'], t['nickname']], ' · ');
(String, Color) _kind(Rec t) => _kinds[t['kind']] ?? ('${t['kind']}', C.muted);
String _when(Rec t) => switch (t['bucket']) {
      'late' => '${t['late_days']} кун кечикди',
      'soon' => t['in_days'] == 1 ? 'эртага' : '${t['in_days']} кундан кейин',
      _ => '${fmtDate(t['due_to'])} гача',
    };

/// Бош экран: бугун қайси чорвага қараш керак
class TodayPage extends StatefulWidget {
  const TodayPage({super.key});
  @override
  State<TodayPage> createState() => _TodayPageState();
}

class _TodayPageState extends State<TodayPage> {
  final list = GlobalKey<DataListState>();
  List<Rec> rows = const [];
  String? picked;

  Iterable<Rec> _in(String b) => rows.where((t) => t['bucket'] == b);
  int _total(String b) => numOf(_in(b).firstOrNull?['total']).toInt();

  // ўзи танламагунча — иши бор биринчи бўлим
  String get bucket => picked ?? _buckets.map((b) => b.$1).firstWhere((b) => _in(b).isNotEmpty, orElse: () => 'now');

  Future<void> _start(Rec t) async {
    try {
      final form = t['kind'] == 'insem'
          ? inseminationForm({...t, 'id': t['farmer_id'], 'full_name': t['farmer_name']}, {'animal_id': t['id'], 'insem_date': today()})
          : resultForm(await apiRec('/inseminations/${t['insem_id']}'));
      if (!mounted) return;
      if (await go<Object>(context, form) != null) list.currentState?.reload();
    } on ApiError catch (e) {
      toast(e.message, error: true);
    }
  }

  Future<void> _history(Rec t) async {
    await go<void>(context, StatusAnimalPage(t['id'] as int, farmer: {...t, 'id': t['farmer_id'], 'full_name': t['farmer_name']}));
    list.currentState?.reload();
  }

  Future<void> _task(Rec t) async {
    final run = await showModalBottomSheet<VoidCallback>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (c) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(_animal(t), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
            const SizedBox(height: 2),
            Text('${_kind(t).$1} · ${_when(t)}', style: const TextStyle(color: C.muted, fontSize: 14)),
            const SizedBox(height: 12),
            InfoPanel(rows: [
              ('Чорвадор', t['farmer_name']),
              ('Ҳудуд', joinText([t['district_name'], t['mahalla']])),
              ('Телефон', t['farmer_phone']),
              ('Зоти', t['breed_name']),
              ('Муддати', '${fmtDate(t['due_from'])} – ${fmtDate(t['due_to'])}'),
            ]),
            const SizedBox(height: 12),
            Row(spacing: 10, children: [
              if ('${t['farmer_phone'] ?? ''}'.isNotEmpty)
                Expanded(child: OutlinedButton.icon(onPressed: () => Navigator.pop(c, () => callPhone(t['farmer_phone'])), icon: const Icon(Icons.call_outlined, size: 19), label: const Text('Қўнғироқ'))),
              if (can('status.view')) Expanded(child: OutlinedButton(onPressed: () => Navigator.pop(c, () => _history(t)), child: const Text('Тарихи'))),
            ]),
            if (can(t['kind'] == 'insem' ? 'inseminations.create' : 'inseminations.update')) ...[
              const SizedBox(height: 10),
              FilledButton(onPressed: () => Navigator.pop(c, () => _start(t)), child: Text(t['kind'] == 'insem' ? 'Уруғлантиришни киритиш' : 'Натижани киритиш')),
            ],
          ]),
        ),
      ),
    );
    run?.call();
  }

  void _find(String hint, void Function(BuildContext c, Rec f) onPick) => go<void>(context, PersonSearchPage(endpoint: '/farmers', hint: hint, onPick: onPick));

  Future<void> _add() async {
    final run = await showModalBottomSheet<VoidCallback>(
      context: context,
      builder: (c) => SafeArea(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Padding(padding: EdgeInsets.fromLTRB(16, 0, 16, 8), child: Text('Нима қўшасиз?', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600))),
          if (can('inseminations.create')) MenuRow(Icons.vaccines_outlined, 'Уруғлантириш', 'чорвадорни топиб, ёзув қўшиш', () => Navigator.pop(c, () => _find('Чорвадор: ФИШ, телефон', (c, f) => go<void>(c, FarmerInseminationsPage(f['id'] as int))))),
          if (canCard('farmers.create')) MenuRow(Icons.person_add_alt_outlined, 'Янги чорвадор', 'исми, телефони, ҳудуди', () => Navigator.pop(c, () => addFarmer(context, Place(year: curYear), () {}))),
          if (can('market.create')) MenuRow(Icons.storefront_outlined, 'Сотув эълони', 'бозорга чорва қўйиш', () => Navigator.pop(c, () => go<void>(context, const MarketPage()))),
          const SizedBox(height: 8),
        ]),
      ),
    );
    run?.call();
  }

  @override
  Widget build(BuildContext context) => SectionPage(
        title: 'Бугун',
        search: !can('farmers.view') || Session.I.own == 'farmer' ? null : SearchLauncher(hint: 'Чорвадорни қидириш…', onTap: () => _find('ФИШ, телефон ёки паспорт', (c, f) => go<void>(c, FarmerPage(f['id'] as int)))),
        add: !(can('inseminations.create') || canCard('farmers.create') || can('market.create')) ? null : AddButton('Қўшиш', _add),
        body: DataList(
          key: list,
          path: '/reports/tasks',
          title: (_) => '',
          empty: _none[bucket]!,
          onLoaded: (r) => setState(() => rows = r),
          transform: (r) => r.where((t) => t['bucket'] == bucket).toList(),
          header: [
            Tabs([for (final (k, label) in _buckets) '$label ${_total(k)}'], _buckets.indexWhere((b) => b.$1 == bucket), (i) => setState(() => picked = _buckets[i].$1)),
            if (_total(bucket) > _in(bucket).length) Text('Энг яқин ${_in(bucket).length} та кўрсатилди, жами ${_total(bucket)}', style: const TextStyle(color: C.muted, fontSize: 13)),
          ],
          row: (t) => _TaskRow(t, onTap: () => _task(t)),
        ),
      );
}

class _TaskRow extends StatelessWidget {
  final Rec t;
  final VoidCallback onTap;
  const _TaskRow(this.t, {required this.onTap});
  @override
  Widget build(BuildContext context) {
    final (kind, color) = _kind(t);
    final late = t['bucket'] == 'late';
    return Material(
      color: Colors.white,
      child: InkWell(
        onTap: onTap,
        child: Container(
          margin: const EdgeInsets.only(left: 16),
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Color(0xFFEEF1F4)))),
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(spacing: 8, children: [
                  Expanded(child: Text(kind, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: color))),
                  Text(_when(t), style: TextStyle(fontSize: 13, color: late ? C.red : C.muted, fontWeight: late ? FontWeight.w600 : FontWeight.w400)),
                ]),
                const SizedBox(height: 2),
                Text('${t['farmer_name']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, height: 1.25)),
                const SizedBox(height: 2),
                Text(joinText([_animal(t), t['mahalla'] ?? t['district_name']], ' · '), style: const TextStyle(color: C.muted, fontSize: 13.5)),
              ]),
            ),
            if ('${t['farmer_phone'] ?? ''}'.isEmpty)
              const SizedBox(width: 16)
            else
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6),
                child: IconButton(tooltip: 'Қўнғироқ', onPressed: () => callPhone(t['farmer_phone']), icon: const Icon(Icons.call_outlined, color: C.brand)),
              ),
          ]),
        ),
      ),
    );
  }
}
