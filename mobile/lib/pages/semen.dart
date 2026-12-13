import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/drill.dart';
import '../ui/form.dart';
import '../ui/list.dart';
import '../ui/pickers.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

const _orderStatus = ['актив', 'етказилди', 'бекор қилинди'];

DrillSpec semenSpec() => DrillSpec(
      title: 'Уруғ ҳисоби',
      report: 'semen',
      cols: const [
        Col('start_staff', 'йил бошида, ходим', sum: true),
        Col('start_qty', 'йил бошида, уруғ', sum: true),
        Col('bought_staff', 'сотиб олган ходим', sum: true),
        Col('bought', 'сотиб олинди', sum: true),
        Col('used_staff', 'уруғлантирган ходим', sum: true),
        Col('used', 'ишлатилди', sum: true),
        Col('end_staff', 'йил охирига, ходим', sum: true),
        Col('end_qty', 'йил охирига, уруғ', sum: true),
      ],
      searchIn: '/inseminators',
      searchHint: 'Осеменаторни қидириш…',
      onPerson: (c, i) => go<void>(c, SemenInseminatorPage(i['id'] as int, year: curYear)),
      top: (c) => [
        Panel(
          onTap: () => go<void>(c, const OrdersPage()),
          child: const Row(children: [
            Icon(Icons.local_shipping_outlined, color: C.brand),
            SizedBox(width: 12),
            Expanded(child: Text('Уруғ буюртмалари', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 15.5, color: C.brand))),
            Icon(Icons.chevron_right, color: Color(0xFFA9B5BF)),
          ]),
        ),
      ],
      district: _DistrictPage.new,
    );

class _DistrictPage extends StatefulWidget {
  final Place place;
  const _DistrictPage(this.place);
  @override
  State<_DistrictPage> createState() => _DistrictPageState();
}

class _DistrictPageState extends State<_DistrictPage> {
  final list = GlobalKey<DataListState>();
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: BarTitle('Уруғ ҳисоби · ${widget.place.year}', widget.place.districtName)),
        body: DataList(
          key: list,
          path: path('/reports/semen/inseminators', {'district_id': widget.place.districtId, 'year': widget.place.year}),
          title: (r) => '${r['full_name']}',
          totals: true,
          empty: 'Бу туманда осеменатор йўқ',
          onOpen: (r) => go<void>(context, SemenInseminatorPage(r['id'] as int, year: widget.place.year)).then((_) => list.currentState?.reload()),
          cols: const [
            Col('phone', 'телефон'),
            Col('start_qty', 'йил бошига', sum: true),
            Col('bought', 'сотиб олди', sum: true),
            Col('used', 'ишлатди', sum: true),
            Col('balance', 'қолдиқ', sum: true),
          ],
        ),
      );
}

List<Col> _orderCols({required bool person}) => [
      if (person) ...[
        Col('place', 'ҳудуд', text: (r) => joinText([r['region_name'], r['district_name']])),
        const Col('inseminator_phone', 'телефон'),
        Col('order_date', 'буюртма санаси', text: (r) => fmtDate(r['order_date'])),
      ],
      const Col('status', 'ҳолати', badge: true),
      const Col('qty', 'сони', sum: true),
      const Col('total', 'суммаси, сўм', sum: true),
      Col('items', 'таркиби', text: (r) => [for (final i in (r['items'] as List? ?? const [])) '${joinText([i['species'], i['breed_name']], ' ')} — ${i['qty']} та'].join('; ')),
      Col('delivered_date', 'етказилган сана', text: (r) => fmtDate(r['delivered_date'])),
      const Col('delivered_qty', 'етказилган сони', sum: true),
      const Col('delivered_sum', 'етказилган суммаси', sum: true),
    ];

/// Ҳамма осеменаторларнинг буюртмалари
class OrdersPage extends StatefulWidget {
  const OrdersPage({super.key});
  @override
  State<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends State<OrdersPage> {
  final list = GlobalKey<DataListState>();
  int year = curYear;
  Object? region, status;
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const BarTitle('Уруғ буюртмалари', 'Республика бўйича'), actions: [YearButton(year, (y) => setState(() => year = y))]),
        body: DataList(
          key: list,
          path: path('/orders', {'region_id': region, 'status': status, 'year': year}),
          title: (r) => '${r['inseminator_name']}',
          totals: true,
          empty: 'Буюртма топилмади',
          header: [
            Row(children: [
              Expanded(child: SelectBox(f: const F('region', 'вилоят', placeholder: 'барча вилоят'), value: region, load: () async => recs(await Refs.regions(), (r) => '${r['name']}'), onChanged: (v) => setState(() => region = v))),
              const SizedBox(width: 10),
              Expanded(child: SelectBox(f: F('status', 'ҳолати', placeholder: 'барча ҳолат', options: strs(_orderStatus)), value: status, onChanged: (v) => setState(() => status = v))),
            ]),
          ],
          onOpen: (r) => go<void>(context, SemenInseminatorPage(r['inseminator_id'] as int, year: year, orders: true)).then((_) => list.currentState?.reload()),
          cols: _orderCols(person: true),
        ),
      );
}

int _signed(Rec t) => (t['tx_type'] == 'кирим' ? 1 : -1) * numOf(t['qty']).toInt();
int _yearOf(Rec t) => int.parse('${t['tx_date']}'.substring(0, 4));

/// Шу йилги ҳаракатлар қолдиғи билан, охиргиси юқорида. [rows] сана бўйича ўсиш тартибида
List<Rec> semenLedger(List<Rec> rows, int year) {
  var bal = semenBalance(rows, year - 1);
  return [
    for (final t in rows.where((t) => _yearOf(t) == year)) {...t, 'balance': bal += _signed(t)},
  ].reversed.toList();
}

/// [year] йил охиридаги қолдиқ
int semenBalance(List<Rec> rows, int year) => rows.where((t) => _yearOf(t) <= year).fold(0, (s, t) => s + _signed(t));

class SemenInseminatorPage extends StatefulWidget {
  final int id, year;
  final bool orders;
  const SemenInseminatorPage(this.id, {super.key, required this.year, this.orders = false});
  @override
  State<SemenInseminatorPage> createState() => _SemenInseminatorPageState();
}

class _SemenInseminatorPageState extends State<SemenInseminatorPage> {
  final list = GlobalKey<DataListState>();
  late bool orders = widget.orders;
  late int year = widget.year;
  List<Rec> all = const [];

  Future<void> _open(Widget form) async {
    if (await go<Object>(context, form) != null) list.currentState?.reload();
  }

  Future<void> _editTx(Rec t) async {
    if (t['insemination_id'] != null) {
      await ask(context, title: 'Автоматик ёзув', text: 'Бу ёзув уруғлантириш маълумотидан яратилган. Уни «Уруғлантириш» бўлимидан ўзгартиринг.', ok: 'Тушунарли', cancel: null);
      return;
    }
    if (t['batch_id'] == null) return _open(_txForm({...t}..remove('balance')));
    try {
      final b = await apiRec('/semen-batches/${t['batch_id']}');
      if (mounted) await _open(_batchForm(b));
    } on ApiError catch (e) {
      toast(e.message, error: true);
    }
  }

  Future<void> _add() async {
    if (orders) {
      return _open(_orderForm({
        'inseminator_id': widget.id,
        'order_date': today(),
        'status': 'актив',
        'items': [
          {'species': 'қорамол', 'breed_id': null},
        ],
      }));
    }
    final p = await pickOption(context, title: 'Нимани киритасиз?', options: const [Opt('in', 'Уруғ кирими (сотиб олиш)'), Opt('out', 'Уруғ чиқими')]);
    if (p == null || !mounted) return;
    await _open(p.value == 'in'
        ? _batchForm({'inseminator_id': widget.id, 'batch_date': today(), 'species': 'қорамол'})
        : _txForm({'inseminator_id': widget.id, 'tx_date': today(), 'tx_type': 'чиқим', 'qty': 1}));
  }

  Future<void> _delete(Rec r) async {
    final target = orders ? '/orders/${r['id']}' : (r['batch_id'] != null ? '/semen-batches/${r['batch_id']}' : '/semen-transactions/${r['id']}');
    if (await deleteRec(context, target, orders ? 'Буюртма ${fmtDate(r['order_date'])}' : '${r['tx_type']} ${fmtDate(r['tx_date'])}')) list.currentState?.reload();
  }

  Widget _stat(String label, int v) => Expanded(
        child: Panel(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(label, style: const TextStyle(color: C.muted, fontSize: 12.5)),
            const SizedBox(height: 2),
            Text(fmtNum(v), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          ]),
        ),
      );

  @override
  Widget build(BuildContext context) => Loader<Rec>(
        title: 'Уруғ ҳисоби',
        load: () => apiRec('/inseminators/${widget.id}'),
        builder: (ins, _) => Scaffold(
          appBar: AppBar(
            title: BarTitle('${ins['full_name']}', joinText([ins['region_name'], ins['district_name']])),
            actions: [if (!orders) YearButton(year, (y) => setState(() => year = y))],
          ),
          floatingActionButton: AddButton(orders ? 'Буюртма қўшиш' : 'Кирим / чиқим', _add),
          body: DataList(
            key: list,
            path: orders ? '/orders?inseminator_id=${widget.id}' : '/semen-transactions?inseminator_id=${widget.id}',
            onLoaded: (r) {
              if (!orders) setState(() => all = r);
            },
            transform: orders ? null : (r) => semenLedger(r, year),
            totals: orders,
            fabSpace: true,
            empty: orders ? 'Буюртма йўқ' : '$year йилда ҳаракат йўқ',
            title: (r) => orders ? 'Буюртма · ${fmtDate(r['order_date'])}' : '${fmtDate(r['tx_date'])} · ${r['tx_type']}',
            header: [
              Tabs(const ['Уруғ ҳисоби', 'Буюртма'], orders ? 1 : 0, (i) => setState(() => orders = i == 1)),
              if (!orders) Row(children: [_stat('йил бошига қолдиқ', semenBalance(all, year - 1)), const SizedBox(width: 10), _stat('йил охирига қолдиқ', semenBalance(all, year))]),
            ],
            cols: orders
                ? _orderCols(person: false)
                : [
                    Col('qty', 'сони', text: (r) => '${r['tx_type'] == 'кирим' ? '+' : '−'}${fmtNum(r['qty'])}'),
                    Col('balance', 'қолдиқ', text: (r) => fmtNum(r['balance'])),
                    const Col('price', 'нархи, сўм', sum: true),
                    const Col('amount', 'сумма, сўм', sum: true),
                    const Col('description', 'мазмуни'),
                  ],
            actions: (r) => [
              if (Session.I.canEdit) ...[
                ActButton.edit(() => orders ? _open(_orderForm(r)) : _editTx(r)),
                if (orders || r['insemination_id'] == null) ActButton.delete(() => _delete(r)),
              ],
            ],
          ),
        ),
      );
}

Rec _withPrice(Rec s) => {...s, 'price': numOf(s['price'])};

Widget _txForm(Rec initial) => FormPage(
      title: 'Уруғ ҳаракати',
      initial: initial,
      fields: (_) => [
        const F('tx_date', 'санаси', type: T.date, required: true),
        F('tx_type', 'тури', type: T.select, options: strs(const ['кирим', 'чиқим']), required: true),
        const F('qty', 'сони', type: T.integer, required: true),
        const F('price', 'нархи, сўм', type: T.decimal),
        const F('description', 'мазмуни', type: T.area),
      ],
      save: (s) => saveRec('/semen-transactions', _withPrice(s)),
    );

Widget _batchForm(Rec initial) => FormPage(
      title: initial['id'] == null ? 'Уруғ кирими' : 'Киримни таҳрирлаш',
      initial: {'breed_id': null, ...initial, 'pedigree': (initial['pedigree'] as Map?)?.cast<String, dynamic>() ?? <String, dynamic>{}},
      fields: (_) => [
        const F('batch_date', 'санаси', type: T.date, required: true),
        const F('qty', 'уруғ сони', type: T.integer, required: true),
        const F('supplier', 'кимдан сотиб олинди'),
        const F('price', 'бир дона нархи, сўм', type: T.decimal),
        F('species', 'тури', type: T.select, options: strs(species)),
        const F('breed_id', 'зоти', type: T.breed),
        const F('bull_nickname', 'буқа лақаби'),
        const F('bull_number', 'буқа рақами'),
        const F('bull_birth_year', 'туғилган йили', type: T.year),
        const F('country', 'давлати'),
      ],
      extra: (s, set) {
        final p = s['pedigree'] as Rec;
        return [
          for (final (k, title) in const [('mother', 'Онаси ҳақида маълумот'), ('father_mother', 'Отасининг онаси ҳақида маълумот'), ('mother_mother', 'Онасининг онаси ҳақида маълумот')])
            Section(title: title, children: [
              FieldGroup(
                value: (p[k] as Map?)?.cast<String, dynamic>() ?? const {},
                onChanged: (v) => set('pedigree', {...p, k: v}),
                fields: const [
                  F('nickname', 'лақаби'),
                  F('number', 'рақами'),
                  F('milk', 'сут, л', type: T.decimal),
                  F('fat', 'ёғ, %', type: T.decimal),
                  F('protein', 'оқсил, %', type: T.decimal),
                ],
              ),
            ]),
        ];
      },
      save: (s) => saveRec('/semen-batches', _withPrice(s)),
    );

Widget _orderForm(Rec initial) {
  num sum(Rec i) => numOf(i['qty']) * numOf(i['price']);
  return FormPage(
    title: initial['id'] == null ? 'Янги буюртма' : 'Буюртмани таҳрирлаш',
    initial: {...initial, 'items': RowsEditor.keyed(initial['items'])},
    fields: (s) => [
      const F('order_date', 'санаси', type: T.date, required: true),
      F('status', 'ҳолати', type: T.select, options: strs(_orderStatus), required: true),
      if (s['status'] == 'етказилди') ...const [
        F('delivered_date', 'етказилган санаси', type: T.date),
        F('delivered_qty', 'етказилган сони', type: T.integer),
        F('delivered_sum', 'етказилган суммаси', type: T.decimal),
      ],
    ],
    extra: (s, set) {
      final items = (s['items'] as List).cast<Rec>();
      return [
        RowsEditor(
          title: 'Буюртма таркиби',
          addLabel: 'Қатор қўшиш',
          rows: items,
          blank: () => {'species': 'қорамол', 'breed_id': null},
          onChanged: (v) => set('items', v),
          fields: [
            F('species', 'тури', type: T.select, options: strs(species), required: true),
            const F('breed_id', 'зоти', type: T.breed),
            const F('qty', 'сони', type: T.integer),
            const F('price', 'баҳоси, сўм', type: T.decimal),
          ],
          footer: (r) => Text('суммаси: ${fmtNum(sum(r))} сўм', style: const TextStyle(color: C.muted)),
          total: Text('Жами: ${fmtNum(items.fold<num>(0, (a, i) => a + sum(i)))} сўм', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
        ),
      ];
    },
    save: (s) async {
      final items = RowsEditor.clean(s['items']);
      // сервер сонсиз қаторни ташлаб юборади — фойдаланувчи билиб турсин
      if (!items.any((i) => numOf(i['qty']) > 0)) throw const ApiError('Буюртма таркибида камида битта қаторнинг сонини киритинг');
      return saveRec('/orders', {
        ...s,
        'items': [for (final i in items) _withPrice(i)],
      });
    },
  );
}
