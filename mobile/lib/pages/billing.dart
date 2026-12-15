import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/drill.dart';
import '../ui/form.dart';
import '../ui/list.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

DrillSpec billingSpec() => DrillSpec(
      title: 'Биллинг',
      report: 'billing',
      cols: const [Col('users', 'фойдаланувчи', sum: true), Col('amount', 'тўлов, млн. сўм', sum: true, fmt: fmtMln)],
      searchHint: 'Тўлов қўшиш учун чорвадорни қидиринг…',
      onPerson: (c, f) => go<void>(c, BillingFarmerPage(f['id'] as int)),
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
  Widget build(BuildContext context) => SectionPage(
        title: 'Тўловлар · ${widget.place.year}',
        sub: widget.place.districtName,
        body: DataList(
          key: list,
          path: path('/payments', {'district_id': widget.place.districtId, 'year': widget.place.year}),
          title: (r) => '${r['farmer_name']}',
          totals: true,
          empty: 'Бу йилда тўлов йўқ',
          onOpen: (r) => go<void>(context, BillingFarmerPage(r['farmer_id'] as int)).then((_) => list.currentState?.reload()),
          cols: [
            Col('pay_date', 'тўлов санаси', text: (r) => fmtDate(r['pay_date'])),
            const Col('amount', 'суммаси, сўм', sum: true),
            const Col('farmer_phone', 'телефон'),
            const Col('farmer_id', 'айди'),
          ],
        ),
      );
}

class BillingFarmerPage extends StatefulWidget {
  final int id;
  const BillingFarmerPage(this.id, {super.key});
  @override
  State<BillingFarmerPage> createState() => _BillingFarmerPageState();
}

class _BillingFarmerPageState extends State<BillingFarmerPage> {
  final list = GlobalKey<DataListState>();
  bool pays = true;

  Future<(Rec, bool, List<Rec>)> _load() async {
    final f = await apiRec('/farmers/${widget.id}');
    final now = today();
    final subs = await apiList('/subscriptions?farmer_id=${widget.id}');
    final active = subs.any((s) => '${s['start_date']}'.compareTo(now) <= 0 && '${s['end_date']}'.compareTo(now) >= 0);
    return (f, active, subs);
  }

  Future<void> _edit(Rec r, VoidCallback reload) async {
    final x = await go<Object>(
      context,
      FormPage(
        title: r['id'] == null ? 'Янги тўлов' : 'Тўловни таҳрирлаш',
        initial: {'farmer_id': widget.id, ...r},
        fields: (_) => const [
          F('pay_date', 'тўлов санаси', type: T.date, required: true),
          F('amount', 'суммаси, сўм', type: T.decimal, required: true),
          F('start_date', 'обуна бошланиши', type: T.date),
          F('end_date', 'обуна тугаши', type: T.date),
        ],
        extra: (_, _) => const [Text('Тўлов қўлда киритилади: бу ерда пул ечилмайди, фақат ҳисобга ёзилади.', style: TextStyle(color: C.muted, fontSize: 13))],
        save: (s) => saveRec('/payments', s),
      ),
    );
    if (x == null) return;
    list.currentState?.reload(x);
    reload();
  }

  @override
  Widget build(BuildContext context) => Loader<(Rec, bool, List<Rec>)>(
        title: 'Биллинг',
        load: _load,
        builder: (data, reload) {
          final (f, active, subs) = data;
          return SectionPage(
            title: '${f['full_name']}',
            sub: 'тўлов ва обуна',
            add: !pays || !can('billing.create') ? null : AddButton('Тўлов қўшиш', () => _edit({'pay_date': today(), ...nextPeriod(subs, today())}, reload)),
            body: DataList(
              key: list,
              path: '${pays ? '/payments' : '/subscriptions'}?farmer_id=${widget.id}',
              totals: true,
              empty: pays ? 'Тўлов йўқ' : 'Обуна йўқ',
              title: (r) => fmtDate(pays ? r['pay_date'] : r['sub_date']),
              header: [
                InfoPanel(phone: f['phone'], rows: [('Ҳудуд', joinText([f['region_name'], f['district_name'], f['mahalla']])), ('Телефон', f['phone']), ('Обуна', active ? 'фаол' : 'йўқ')]),
                Tabs(const ['Тўловлар', 'Обуна'], pays ? 0 : 1, (i) => setState(() => pays = i == 0)),
              ],
              cols: [
                const Col('amount', 'суммаси, сўм', sum: true),
                Col('period', 'обуна даври', text: (r) => r['start_date'] == null ? '' : '${fmtDate(r['start_date'])} – ${fmtDate(r['end_date'])}'),
              ],
              actions: (r) => [
                if (pays) ...[
                  if (can('billing.update')) ActButton.edit(() => _edit(r, reload)),
                  if (can('billing.delete')) ActButton.delete(() async {
                    if (!await deleteRec(context, '/payments/${r['id']}', 'Тўлов ${fmtDate(r['pay_date'])}')) return;
                    list.currentState?.reload();
                    reload();
                  }),
                ],
              ],
            ),
          );
        },
      );
}
