import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/form.dart';
import '../ui/list.dart';
import '../ui/pickers.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

const _statuses = ['актив', 'сотилди', 'ёпилган'];
const Rec _noFilter = {'species': null, 'breed_id': null, 'region_id': null, 'district_id': null, 'status': null};

class MarketPage extends StatefulWidget {
  const MarketPage({super.key});
  @override
  State<MarketPage> createState() => _MarketPageState();
}

class _MarketPageState extends State<MarketPage> {
  final list = GlobalKey<DataListState>();
  Rec filter = _noFilter;
  String search = '';

  /// Қидирув майдонини дастурдан тозалаш учун
  int _searchKey = 0;

  int get _active => filter.values.where((v) => v != null).length;

  Future<void> _edit(Rec r) async {
    final x = await go<Object>(
      context,
      FormPage(
        title: r['id'] == null ? 'Янги эълон' : 'Эълонни таҳрирлаш',
        initial: {'breed_id': null, 'region_id': null, 'district_id': null, ...r},
        fields: (_) => [
          const F('photo', 'расм', type: T.photo),
          F('species', 'тури', type: T.select, options: strs(species), required: true),
          const F('breed_id', 'зоти', type: T.breed),
          const F('price', 'баҳоси, сўм', type: T.decimal, hint: 'бўш қолса — «келишилган нархда»'),
          const F('full_name', 'ФИШ', required: true),
          const F('phone', 'тел', type: T.phone, required: true, placeholder: '+998 90 123 45 67'),
          const F('region_id', 'вилояти', type: T.region),
          const F('district_id', 'тумани', type: T.district),
          F('status', 'ҳолати', type: T.select, options: strs(_statuses), required: true),
          const F('info', 'қўшимча маълумот', type: T.area),
        ],
        save: (s) => saveRec('/market', s),
      ),
    );
    if (x is! Map || !mounted) return;
    // сақланган эълонни яшириб қўядиган фильтр ва қидирув бўшатилади
    final hidden = search.isNotEmpty || filter.entries.any((e) => e.value != null && '${e.value}' != '${x[e.key]}');
    if (hidden) {
      setState(() {
        filter = _noFilter;
        search = '';
        _searchKey++;
      });
    } else {
      list.currentState?.reload(x);
    }
  }

  Future<void> _filter() async {
    final r = await showModalBottomSheet<Rec>(context: context, isScrollControlled: true, useSafeArea: true, builder: (_) => _FilterSheet(filter));
    if (r != null && mounted) setState(() => filter = r);
  }

  @override
  Widget build(BuildContext context) => SectionPage(
          title: 'Маркетплейс',
          sub: 'чорва савдоси',
          actions: [
            _active == 0
                ? IconButton(tooltip: 'Фильтр', onPressed: _filter, icon: const Icon(Icons.tune, color: C.brand))
                : TextButton.icon(onPressed: _filter, icon: const Icon(Icons.tune), label: Text('$_active', semanticsLabel: 'Фильтр: $_active')),
          ],
        search: SearchField(key: ValueKey(_searchKey), hint: 'ФИШ, телефон, зоти…', initial: search, onChanged: (v) => setState(() => search = v)),
        add: !can('market.create') ? null : AddButton('Эълон қўшиш', () => _edit({if (Session.I.own != null) ...{'full_name': Session.I.user?['full_name'], 'phone': Session.I.user?['phone']}, 'species': 'қорамол', 'status': 'актив', 'region_id': filter['region_id'], 'district_id': filter['district_id']})),
        body: DataList(
          key: list,
          path: path('/market', {...filter, 'search': search}),
          title: (_) => '',
          empty: 'Эълон топилмади',
          card: (m) => _Listing(
            m,
            onEdit: () => _edit(m),
            onDelete: () async {
              if (await deleteRec(context, '/market/${m['id']}', joinText([m['species'], m['breed_name']], ' — '))) list.currentState?.reload();
            },
          ),
        ),
      );
}

class _Listing extends StatelessWidget {
  final Rec m;
  final VoidCallback onEdit, onDelete;
  const _Listing(this.m, {required this.onEdit, required this.onDelete});
  @override
  Widget build(BuildContext context) {
    final active = m['status'] == 'актив';
    // чорвадор фақат ўз эълонини ўзгартиради
    final mine = Session.I.own == null || m['farmer_id'] == Session.I.ownId;
    final info = '${m['info'] ?? ''}'.trim();
    return Panel(
      padding: EdgeInsets.zero,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Stack(children: [
          Opacity(opacity: active ? 1 : .55, child: Photo(m['photo'] as String?, height: m['photo'] == null ? 110 : 210, width: double.infinity, radius: 0)),
          Positioned(top: 10, left: 10, child: StatusBadge('${m['status']}')),
        ]),
        Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(m['price'] == null ? 'Келишилган нархда' : '${fmtNum(m['price'])} сўм', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700, color: active ? C.brand : C.muted)),
            const SizedBox(height: 2),
            Text(joinText([m['species'], m['breed_name']], ' — '), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
            const SizedBox(height: 2),
            Text(joinText([m['region_name'], m['district_name'], fmtDate(m['created_at'])], ' · '), style: const TextStyle(color: C.muted, fontSize: 13)),
            if (info.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(info, style: const TextStyle(height: 1.35))),
            const SizedBox(height: 12),
            Text('${m['full_name'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w600)),
            const SizedBox(height: 8),
            if ('${m['phone'] ?? ''}'.trim().isNotEmpty)
              SizedBox(width: double.infinity, child: OutlinedButton.icon(onPressed: () => callPhone(m['phone']), icon: const Icon(Icons.call_outlined, size: 19), label: Text('${m['phone']}'))),
            if (mine && (can('market.update') || can('market.delete')))
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Row(spacing: 8, children: [
                  if (can('market.update')) Expanded(child: ActButton.edit(onEdit)),
                  if (can('market.delete')) Expanded(child: ActButton.delete(onDelete)),
                ]),
              ),
          ]),
        ),
      ]),
    );
  }
}

class _FilterSheet extends StatefulWidget {
  final Rec initial;
  const _FilterSheet(this.initial);
  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late Rec s = {...widget.initial};
  @override
  Widget build(BuildContext context) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
          child: Column(children: [
            FieldGroup(
              value: s,
              onChanged: (v) => setState(() => s = v),
              fields: [
                F('species', 'тури', type: T.select, options: strs(species), placeholder: 'барчаси'),
                const F('breed_id', 'зоти', type: T.breed, placeholder: 'барчаси'),
                const F('region_id', 'вилояти', type: T.region, placeholder: 'барчаси'),
                const F('district_id', 'тумани', type: T.district, placeholder: 'барчаси'),
                F('status', 'ҳолати', type: T.select, options: strs(_statuses), placeholder: 'барчаси'),
              ],
            ),
            Row(children: [
              Expanded(child: OutlinedButton(onPressed: () => Navigator.pop(context, _noFilter), child: const Text('Тозалаш'))),
              const SizedBox(width: 10),
              Expanded(child: FilledButton(onPressed: () => Navigator.pop(context, s), child: const Text('Кўрсатиш'))),
            ]),
          ]),
        ),
      );
}
