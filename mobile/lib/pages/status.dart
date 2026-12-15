import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/drill.dart';
import '../ui/list.dart';
import '../ui/widgets.dart';
import 'farmers.dart';
import 'inseminations.dart';

const _states = {'before': 'уруғлантиришгача', 'inseminated': 'уруғлантирилган', 'overdue': 'муддати ўтган', 'male': 'эркак'};

List<DrillSpec> statusSpecs() => [_spec(true), _spec(false)];

DrillSpec _spec(bool female) => DrillSpec(
      tab: female ? 'Урғочи' : 'Эркак',
      title: 'Жорий ҳолат',
      report: 'status',
      byYear: false,
      extra: {'sex': female ? 'female' : 'male'},
      cols: [
        const Col('farmers', 'чорвадор', sum: true),
        const Col('animals', 'чорва', sum: true),
        if (female) ...const [
          Col('before', 'уруғлантиришгача', sum: true),
          Col('overdue', 'муддати ўтган', sum: true),
          Col('inseminated', 'уруғлантирилди', sum: true),
        ],
      ],
      searchHint: 'Чорвадорни қидириш…',
      onPerson: (c, f) => go<void>(c, StatusFarmerPage(f['id'] as int, female: female)),
      district: (p) => _DistrictPage(p, female),
    );

class _DistrictPage extends StatefulWidget {
  final Place place;
  final bool female;
  const _DistrictPage(this.place, this.female);
  @override
  State<_DistrictPage> createState() => _DistrictPageState();
}

class _DistrictPageState extends State<_DistrictPage> {
  final list = GlobalKey<DataListState>();
  @override
  Widget build(BuildContext context) => SectionPage(
        title: 'Жорий ҳолат · ${widget.female ? 'урғочи' : 'эркак'}',
        sub: widget.place.districtName,
        body: DataList(
          key: list,
          path: path('/reports/status/farmers', {'district_id': widget.place.districtId, 'sex': widget.female ? 'female' : 'male'}),
          title: (r) => '${r['full_name']}',
          totals: true,
          empty: 'Бу туманда чорвадор йўқ',
          onOpen: (r) => go<void>(context, StatusFarmerPage(r['id'] as int, female: widget.female)).then((_) => list.currentState?.reload()),
          cols: [
            const Col('mahalla', 'МФЙ'),
            const Col('animals', 'жами чорва', sum: true),
            if (widget.female) ...const [
              Col('before', 'уруғлантиришгача', sum: true),
              Col('inseminated', 'уруғлантирилган', sum: true),
              Col('overdue', 'муддати ўтган', sum: true),
            ],
          ],
        ),
      );
}

/// Уруғлантириш босқичлари: ҳақиқий сана, бўлмаса режа
List<Col> _stages() {
  String done(Rec r, String date, String plan) {
    if (r[date] != null) return fmtDate(r[date]);
    return r['check1_result'] == 'бўғоз' && r[plan] != null ? 'режа: ${fmtDate(r[plan])}' : '';
  }

  return [
    Col('insem_date', 'уруғлантирилган', text: (r) => fmtDate(r['insem_date'])),
    Col('check', 'текшириш муддати', text: (r) => r['check_start'] == null ? '' : '${fmtDate(r['check_start'])} – ${fmtDate(r['check_end'])}'),
    Col('check1_date', 'текширилди', text: (r) => fmtDate(r['check1_date'])),
    const Col('check1_result', 'текширув натижаси', badge: true),
    Col('uzd', 'УЗИ санаси', text: (r) => done(r, 'uzd_date', 'uzd_plan')),
    const Col('uzd_result', 'УЗИ натижаси', badge: true),
    Col('rectal', 'ректал текширув', text: (r) => done(r, 'rectal_date', 'rectal_plan')),
    const Col('rectal_result', 'ректал натижаси', badge: true),
    Col('birth', 'тахминий туғиш', text: (r) => r['check1_result'] == 'бўғоз' && r['birth_start'] != null ? '${fmtDate(r['birth_start'])} – ${fmtDate(r['birth_end'])}' : ''),
    Col('birth_date', 'туғилган', text: (r) => fmtDate(r['birth_date'])),
    const Col('birth_result', 'туғиш натижаси'),
  ];
}

class StatusFarmerPage extends StatefulWidget {
  final int id;
  final bool female;

  /// Урғочи/эркак шу саҳифанинг ўзида алмаштирилади (чорвадорнинг ўзига)
  final bool choose;
  const StatusFarmerPage(this.id, {super.key, required this.female, this.choose = false});
  @override
  State<StatusFarmerPage> createState() => _StatusFarmerPageState();
}

class _StatusFarmerPageState extends State<StatusFarmerPage> {
  final list = GlobalKey<DataListState>();
  late bool female = widget.female;
  @override
  Widget build(BuildContext context) => Loader<Rec>(
        title: 'Жорий ҳолат',
        load: () => apiRec('/farmers/${widget.id}'),
        builder: (f, _) => SectionPage(
          title: '${f['full_name']}',
          sub: 'чорванинг жорий ҳолати',
          body: DataList(
            key: list,
            path: path('/reports/status/animals', {'farmer_id': widget.id, 'sex': female ? 'female' : 'male'}),
            empty: female ? 'Боқувда урғочи чорва йўқ' : 'Боқувда эркак чорва йўқ',
            title: (r) => joinText([r['species'], r['tag_number'], r['nickname']], ' · '),
            header: [
              InfoPanel(phone: f['phone'], rows: [('Ҳудуд', joinText([f['region_name'], f['district_name'], f['mahalla']])), ('Телефон', f['phone'])]),
              if (widget.choose) Tabs(const ['Урғочи', 'Эркак'], female ? 0 : 1, (i) => setState(() => female = i == 0)),
            ],
            onOpen: (r) => go<void>(context, StatusAnimalPage(r['id'] as int, farmer: f)).then((_) => list.currentState?.reload()),
            cols: [
              if (female) Col('st', 'ҳолати', badge: true, text: (r) => _states[r['st']] ?? ''),
              const Col('breed_name', 'зоти'),
              const Col('sex', 'жинси'),
              const Col('birth_year', 'туғилган йили'),
              if (female) ...[
                Col('last_calving_date', 'охирги туққан санаси', text: (r) => fmtDate(r['last_calving_date'])),
                Col('next_insem_date', 'келгуси уруғлантириш', text: (r) => fmtDate(r['next_insem_date'])),
                ..._stages(),
              ],
            ],
          ),
        ),
      );
}

class StatusAnimalPage extends StatefulWidget {
  final int id;
  final Rec farmer;
  const StatusAnimalPage(this.id, {super.key, required this.farmer});
  @override
  State<StatusAnimalPage> createState() => _StatusAnimalPageState();
}

class _StatusAnimalPageState extends State<StatusAnimalPage> {
  final list = GlobalKey<DataListState>();

  Future<void> _open(Widget form, VoidCallback reload) async {
    final x = await go<Object>(context, form);
    if (x == null) return;
    list.currentState?.reload(x);
    reload(); // туғилган сана чорванинг охирги туққан санасини ўзгартиради
  }

  @override
  Widget build(BuildContext context) => Loader<Rec>(
        title: 'Жорий ҳолат',
        load: () => apiRec('/animals/${widget.id}'),
        builder: (a, reload) {
          final female = a['sex'] == 'урғочи';
          return SectionPage(
            title: animalName(a),
            sub: '${widget.farmer['full_name']}',
            add: !female || !can('inseminations.create') ? null : AddButton('Уруғлантириш', () => _open(inseminationForm(widget.farmer, {'animal_id': a['id'], 'insem_date': today()}), reload)),
            body: DataList(
              key: list,
              path: '/inseminations?animal_id=${widget.id}',
              empty: 'Бу чорва ҳали уруғлантирилмаган',
              title: (r) => '${r['inseminator_name'] ?? 'Осеменатор кўрсатилмаган'}',
              header: [
                InfoPanel(photo: a['photo'] as String?, rows: [
                  ('Тури', a['species']),
                  ('Зоти', a['breed_name']),
                  ('Жинси', a['sex']),
                  ('Туғилган йили', a['birth_year']),
                  ('Ранги', a['color']),
                  if (female) ('Охирги туққан', fmtDate(a['last_calving_date'])),
                ]),
              ],
              cols: _stages(),
              actions: (r) => [if (can('inseminations.update')) ActButton.check(() => _open(resultForm(r), reload))],
            ),
          );
        },
      );
}
