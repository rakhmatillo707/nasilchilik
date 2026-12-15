import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/drill.dart';
import '../ui/form.dart';
import '../ui/list.dart';
import '../ui/pickers.dart';
import '../ui/widgets.dart';

DrillSpec inseminationsSpec() => DrillSpec(
      title: 'Уруғлантириш',
      report: 'inseminations',
      cols: const [
        Col('total', 'уруғлантирилди', sum: true),
        Col('total_sum', 'млн. сўм', sum: true, fmt: fmtMln),
        Col('progress', 'жараёнда', sum: true),
        Col('progress_sum', 'жараёнда, млн. сўм', sum: true, fmt: fmtMln),
        Col('positive', 'натижаси ижобий', sum: true),
        Col('positive_sum', 'ижобий, млн. сўм', sum: true, fmt: fmtMln),
        Col('negative', 'қайта уруғлантиришга', sum: true),
        Col('negative_sum', 'қайта, млн. сўм', sum: true, fmt: fmtMln),
      ],
      searchHint: 'Чорвадорни қидириш…',
      onPerson: (c, f) => go<void>(c, FarmerInseminationsPage(f['id'] as int)),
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
        title: 'Уруғлантириш · ${widget.place.year}',
        sub: widget.place.districtName,
        body: DataList(
          key: list,
          path: path('/reports/inseminations/farmers', {'district_id': widget.place.districtId, 'year': widget.place.year}),
          title: (r) => '${r['full_name']}',
          totals: true,
          empty: 'Бу туманда чорвадор йўқ',
          onOpen: (r) => go<void>(context, FarmerInseminationsPage(r['id'] as int)).then((_) => list.currentState?.reload()),
          cols: const [
            Col('mahalla', 'МФЙ'),
            Col('phone', 'телефон'),
            Col('animals', 'жами чорва', sum: true),
            Col('inseminated', 'уруғланди', sum: true),
            Col('positive', 'ижобий', sum: true),
            Col('negative', 'салбий', sum: true),
            Col('progress', 'жараёнда', sum: true),
          ],
        ),
      );
}

class FarmerInseminationsPage extends StatefulWidget {
  final int id;
  const FarmerInseminationsPage(this.id, {super.key});
  @override
  State<FarmerInseminationsPage> createState() => _FarmerInseminationsPageState();
}

class _FarmerInseminationsPageState extends State<FarmerInseminationsPage> {
  final list = GlobalKey<DataListState>();

  Future<void> _open(Widget form) async {
    final x = await go<Object>(context, form);
    if (x != null) list.currentState?.reload(x);
  }

  @override
  Widget build(BuildContext context) => Loader<Rec>(
        title: 'Уруғлантириш',
        load: () => apiRec('/farmers/${widget.id}'),
        builder: (f, _) => SectionPage(
          title: '${f['full_name']}',
          sub: 'уруғлантириш маълумотлари',
          add: !can('inseminations.create') ? null : AddButton('Уруғлантириш', () => _open(inseminationForm(f, {'insem_date': today()}))),
          body: DataList(
            key: list,
            path: '/inseminations?farmer_id=${widget.id}',
            empty: 'Уруғлантириш киритилмаган',
            title: (r) => joinText([r['species'], r['tag_number'], r['nickname']], ' · '),
            header: [
              InfoPanel(phone: f['phone'], rows: [('Ҳудуд', joinText([f['region_name'], f['district_name'], f['mahalla']])), ('Телефон', f['phone'])]),
            ],
            cols: [
              Col('insem_date', 'уруғлантирилган', text: (r) => fmtDate(r['insem_date'])),
              Col('result', 'натижаси', badge: true, text: (r) => r['check1_result'] == 'қайта уруғлантириш' ? 'қайта уруғлантириш' : '${r['result_status'] ?? ''}'),
              const Col('animal_breed', 'чорва зоти'),
              const Col('semen_breed', 'уруғ зоти'),
              const Col('inseminator_name', 'осеменатор'),
              const Col('inseminator_phone', 'осеменатор телефони'),
              Col('check', 'аниқлаш санаси', text: (r) => fmtDate(r['check1_date'] ?? r['check_end'])),
              Col('birth', 'туғиш даври', text: (r) => r['result_status'] == 'салбий' || r['birth_start'] == null ? '' : '${fmtDate(r['birth_start'])} – ${fmtDate(r['birth_end'])}'),
              Col('birth_date', 'туғилди', text: (r) => fmtDate(r['birth_date'])),
              const Col('calves_count', 'туғилгани сони'),
              const Col('note', 'изоҳ'),
            ],
            actions: (r) => [
              ...[
                if (can('inseminations.update')) ActButton.check(() => _open(resultForm(r))),
                if (can('inseminations.update')) ActButton.edit(() => _open(inseminationForm(f, r))),
                if (can('inseminations.delete')) ActButton.delete(() async {
                  if (await deleteRec(context, '/inseminations/${r['id']}', joinText([r['species'], r['tag_number'], fmtDate(r['insem_date'])], ' '))) list.currentState?.reload();
                }),
              ],
            ],
          ),
        ),
      );
}

Widget inseminationForm(Rec farmer, Rec initial) {
  // боқувдагилар; эски ёзув таҳрирланса — унинг чорваси сотилган бўлса ҳам рўйхатда туради
  Future<List<Rec>> animals() async =>
      (await apiList(path('/animals', {'farmer_id': farmer['id'], 'sex': 'урғочи'}))).where((a) => a['status'] == 'боқувда' || a['id'] == initial['animal_id']).toList();

  // аввал шу тумандаги осеменаторлар, кейин қолганлари
  Future<List<Opt>> inseminators() async {
    final all = await apiList('/inseminators');
    bool near(Rec i) => i['district_id'] == farmer['district_id'];
    return recs([...all.where(near), ...all.where((i) => !near(i))], (i) => '${i['full_name']}${i['district_name'] == null ? '' : ' (${i['district_name']})'}');
  }

  Future<List<Opt>> breedsFor(Object? animalId, Object? chosen) async {
    final sp = animalId == null ? null : (await animals()).where((a) => a['id'] == animalId).firstOrNull?['species'];
    return recs(activeBreeds(await Refs.breeds(sp), chosen), (b) => sp == null ? '${b['species']} — ${b['name_cyr']}' : '${b['name_cyr']}');
  }

  /// Бошқа турдаги чорва танлангач, аввалги уруғ зоти рўйхатда кўринмайди — бирга юборилмасин
  Future<Rec> fitBreed(Rec s) async {
    final breed = (await Refs.breeds()).where((b) => b['id'] == s['semen_breed_id']).firstOrNull;
    final animal = breed == null ? null : (await animals()).where((a) => a['id'] == s['animal_id']).firstOrNull;
    return animal == null || animal['species'] == breed!['species'] ? s : {...s, 'semen_breed_id': null};
  }

  final me = Session.I.own == 'inseminator' ? Session.I.ownId : null; // осеменатор фақат ўз номидан ёзади
  return FormPage(
    title: initial['id'] == null ? 'Янги уруғлантириш' : 'Уруғлантиришни таҳрирлаш',
    initial: {...initial, 'inseminator_id': ?me},
    top: [
      Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: InfoPanel(rows: [('Чорвадор', farmer['full_name']), ('Ҳудуд', joinText([farmer['region_name'], farmer['district_name'], farmer['mahalla']]))]),
      ),
    ],
    fields: (s) => [
      F('animal_id', 'чорваси', type: T.select, required: true, load: () async => recs(await animals(), (a) => joinText([a['species'], a['breed_name'], a['tag_number'], a['nickname']], ' '))),
      F('inseminator_id', 'осеменатор', type: T.select, disabled: me != null, load: inseminators),
      const F('insem_date', 'уруғлантирилган сана', type: T.date, required: true),
      const F('semen_batch', 'уруғ партияси', placeholder: '01.11.2026 №55'),
      F('semen_breed_id', 'уруғ маълумоти (зоти)', type: T.select, load: () => breedsFor(s['animal_id'], s['semen_breed_id']), loadKey: s['animal_id']),
      const F('price', 'хизмат нархи, сўм', type: T.decimal),
      const F('semen_info', 'уруғ ҳақида қўшимча', type: T.area),
      const F('note', 'изоҳ', type: T.area),
      const F('photo', 'расми', type: T.photo),
    ],
    save: (s) async => saveRec('/inseminations', await fitBreed(s)),
  );
}

/// Бўғозлик, УЗИ, ректал текширув ва туғиш натижаси
Widget resultForm(Rec r) {
  String? plan(Object? d) => d == null ? null : 'режа: ${fmtDate(d)}';
  String? range(String label, Object? a, Object? b) => a == null ? null : '$label: ${fmtDate(a)} – ${fmtDate(b)}';
  const later = ['uzd_date', 'uzd_result', 'rectal_date', 'rectal_result', 'birth_date', 'birth_result', 'calves_count'];
  return FormPage(
    title: 'Текширув натижалари',
    initial: r,
    top: [
      Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: InfoPanel(rows: [('Чорва', joinText([r['species'], r['tag_number'], r['nickname']], ' · ')), ('Уруғлантирилган', fmtDate(r['insem_date']))]),
      ),
    ],
    fields: (s) => [
      F('check1_date', 'бўғозлик 1-текшируви санаси', type: T.date, hint: range('режа', r['check_start'], r['check_end'])),
      F('check1_result', '1-текширув натижаси', type: T.select, options: strs(const ['бўғоз', 'қайта уруғлантириш'])),
      if (s['check1_result'] == 'бўғоз') ...[
        F('uzd_date', 'УЗИ санаси', type: T.date, hint: plan(r['uzd_plan'])),
        F('uzd_result', 'УЗИ натижаси', type: T.select, options: strs(const ['тасдиқ', 'рад'])),
        F('rectal_date', 'ректал текширув санаси', type: T.date, hint: plan(r['rectal_plan'])),
        F('rectal_result', 'ректал текширув натижаси', type: T.select, options: strs(const ['тасдиқ', 'рад'])),
        F('birth_date', 'туғилган санаси', type: T.date, hint: range('тахминан', r['birth_start'], r['birth_end'])),
        F('birth_result', 'туғиш натижаси', type: T.select, options: strs(const ['ғуножин', 'буқача', 'эгизак', 'ўлик туғилди'])),
        const F('calves_count', 'сони', type: T.integer),
      ],
    ],
    save: (s) => saveRec('/inseminations', s['check1_result'] == 'бўғоз' ? s : {...s, for (final k in later) k: null}),
  );
}
