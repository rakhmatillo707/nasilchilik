import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/drill.dart';
import '../ui/form.dart';
import '../ui/list.dart';
import '../ui/pickers.dart';
import '../ui/widgets.dart';

DrillSpec inseminatorsSpec() => DrillSpec(
      title: 'Осеменаторлар',
      report: 'inseminators',
      cols: const [
        Col('count', 'осеменатор', sum: true),
        Col('service_count', 'хизмат сони', sum: true),
        Col('svc_cattle', 'шундан қорамол', sum: true),
        Col('svc_sheep', 'шундан қўй', sum: true),
        Col('svc_other', 'шундан бошқа', sum: true),
      ],
      searchIn: '/inseminators',
      searchHint: 'Осеменаторни қидириш…',
      onPerson: (c, i) => go<void>(c, InseminatorPage(i['id'] as int)),
      district: InseminatorsListPage.new,
    );

Future<void> addInseminator(BuildContext context, Place p, VoidCallback reload) async {
  final r = await go<Object>(context, inseminatorForm({...p.geo, 'areas': p.regionId == null ? <Rec>[] : [p.geo]}));
  if (r is! Map || !context.mounted) return;
  reload();
  await go<void>(context, InseminatorPage(r['id'] as int));
  reload();
}

Widget inseminatorForm(Rec initial) => FormPage(
      title: initial['id'] == null ? 'Янги осеменатор' : 'Осеменаторни таҳрирлаш',
      initial: {'region_id': null, 'district_id': null, ...initial, 'areas': RowsEditor.keyed(initial['areas'])},
      fields: (s) => [
        const F('full_name', 'Ф.И.Ш', required: true),
        const F('phone', 'телефон рақами', type: T.phone, placeholder: '+998 90 123 45 67'),
        const F('region_id', 'савдо нуқтаси вилояти', type: T.region, required: true),
        const F('district_id', 'тумани', type: T.district, required: true),
        const F('address', 'савдо нуқтаси манзили'),
        F('passport', 'паспорт серияси ва рақами', pattern: passportRe, hint: 'масалан: AB1234567'),
        F('pinfl', 'ЖШШИР', type: T.integer, pattern: pinflRe, hint: '14 та рақам'),
        const F('birth_date', 'туғилган санаси', type: T.date),
        F('education', 'маълумоти', type: T.select, options: strs(educations)),
        const F('certificate', 'сертификат санаси ва рақами'),
        const F('location', 'локацияси', placeholder: '40.9, 72.2'),
        const F('photo', 'расми', type: T.photo),
      ],
      extra: (s, set) => [
        RowsEditor(
          title: 'Хизмат кўрсатиш манзиллари',
          addLabel: 'Манзил қўшиш',
          rows: (s['areas'] as List).cast<Rec>(),
          blank: () => {},
          onChanged: (v) => set('areas', v),
          fields: const [F('region_id', 'вилояти', type: T.region), F('district_id', 'тумани', type: T.district)],
        ),
      ],
      save: (s) => saveRec('/inseminators', {...s, 'areas': RowsEditor.clean(s['areas'])}),
    );

class InseminatorsListPage extends StatefulWidget {
  final Place place;
  const InseminatorsListPage(this.place, {super.key});
  @override
  State<InseminatorsListPage> createState() => _InseminatorsListPageState();
}

class _InseminatorsListPageState extends State<InseminatorsListPage> {
  final list = GlobalKey<DataListState>();
  String search = '';

  @override
  Widget build(BuildContext context) => SectionPage(
        title: 'Осеменаторлар',
        sub: widget.place.districtName,
        search: SearchField(hint: 'ФИШ, паспорт, ЖШШИР, телефон', initial: search, onChanged: (v) => setState(() => search = v)),
        add: !canCard('inseminators.create') ? null : AddButton('Осеменатор қўшиш', () => addInseminator(context, widget.place, () => list.currentState?.reload())),
        body: DataList(
          key: list,
          path: path('/inseminators', {'district_id': widget.place.districtId, 'year': widget.place.year, 'search': search}),
          title: (r) => '${r['full_name']}',
          empty: search.isEmpty ? 'Бу туманда осеменатор йўқ' : 'Топилмади',
          cols: const [Col('phone', 'телефон'), Col('education', 'маълумоти'), Col('service_count', 'хизмат сони', sum: true)],
          onOpen: (r) => go<void>(context, InseminatorPage(r['id'] as int)).then((_) => list.currentState?.reload()),
          actions: (r) => [
            ...[
              if (canCard('inseminators.update')) ActButton.edit(() async {
                final x = await go<Object>(context, inseminatorForm(r));
                if (x != null) list.currentState?.reload(x);
              }),
              if (can('inseminators.delete')) ActButton.delete(() async {
                if (await deleteRec(context, '/inseminators/${r['id']}', r['full_name'] as String?)) list.currentState?.reload();
              }),
            ],
          ],
        ),
      );
}

class InseminatorPage extends StatefulWidget {
  final int id;
  const InseminatorPage(this.id, {super.key});
  @override
  State<InseminatorPage> createState() => _InseminatorPageState();
}

class _InseminatorPageState extends State<InseminatorPage> {
  final list = GlobalKey<DataListState>();
  bool services = true;

  Future<void> _edit(Rec r) async {
    final x = await go<Object>(
      context,
      FormPage(
        title: r['id'] == null ? 'Янги хизмат' : 'Хизматни таҳрирлаш',
        initial: {'inseminator_id': widget.id, 'breed_id': null, 'service_date': today(), ...r},
        fields: (s) => [
          F('species', 'тури', type: T.select, options: strs(species), required: true),
          const F('breed_id', 'зоти', type: T.breed),
          const F('price', 'баҳоси, сўм', type: T.decimal, required: true),
          F('status', 'ҳолати', type: T.select, options: strs(const ['актив', 'бекор қилинган']), required: true),
          const F('service_date', 'санаси', type: T.date, required: true),
          const F('info', 'қўшимча маълумот', type: T.area),
          const F('photo', 'чорва расми', type: T.photo),
        ],
        save: (s) => saveRec('/services', s),
      ),
    );
    if (x != null) list.currentState?.reload(x);
  }

  List<Col> get _cols => services
      ? [
          Col('price', 'баҳоси, сўм', text: (r) => fmtNum(r['price'])),
          Col('service_date', 'санаси', text: (r) => fmtDate(r['service_date'])),
          const Col('status', 'ҳолати', badge: true),
          const Col('used_count', 'хизмат сони', sum: true),
          const Col('used_sum', 'хизмат суммаси', sum: true),
          const Col('info', 'қўшимча маълумот'),
        ]
      : [
          const Col('species', 'тури'),
          const Col('semen_breed', 'уруғ зоти'),
          const Col('tag_number', 'чорва рақами'),
          Col('insem_date', 'санаси', text: (r) => fmtDate(r['insem_date'])),
          const Col('price', 'баҳоси, сўм', sum: true),
          const Col('result_status', 'натижаси', badge: true),
        ];

  @override
  Widget build(BuildContext context) => Loader<Rec>(
        title: 'Осеменатор',
        load: () => apiRec('/inseminators/${widget.id}'),
        builder: (ins, reload) => SectionPage(
          title: '${ins['full_name']}',
          sub: joinText([ins['region_name'], ins['district_name']]),
          add: services && can('inseminators.create') ? AddButton('Хизмат қўшиш', () => _edit({'species': 'қорамол', 'status': 'актив'})) : null,
          body: DataList(
            key: list,
            path: services ? '/services?inseminator_id=${widget.id}' : '/inseminations?inseminator_id=${widget.id}',
            totals: true,
            empty: services ? 'Хизмат киритилмаган' : 'Уруғлантириш бўйича хизмат йўқ',
            title: (r) => services ? joinText([r['species'], r['breed_name']], ' — ') : '${r['farmer_name']}',
            header: [
              InfoPanel(
                phone: ins['phone'],
                photo: ins['photo'] as String?,
                onEdit: !canCard('inseminators.update')
                    ? null
                    : () async {
                        if (await go<Object>(context, inseminatorForm(ins)) != null) reload();
                      },
                rows: [
                  ('Телефон', ins['phone']),
                  ('Манзил', ins['address']),
                  ('Паспорт', ins['passport']),
                  ('ЖШШИР', ins['pinfl']),
                  ('Туғилган сана', fmtDate(ins['birth_date'])),
                  ('Маълумоти', ins['education']),
                  ('Сертификат', ins['certificate']),
                  ('Хизмат ҳудудлари', [for (final a in (ins['areas'] as List? ?? const [])) joinText([a['region_name'], a['district_name']])].join('; ')),
                ],
              ),
              Tabs(const ['Хизматлари', 'Уруғлантириш'], services ? 0 : 1, (i) => setState(() => services = i == 0)),
            ],
            cols: _cols,
            actions: (r) => [
              if (services) ...[
                if (can('inseminators.update')) ActButton.edit(() => _edit(r)),
                if (can('inseminators.delete')) ActButton.delete(() async {
                  if (await deleteRec(context, '/services/${r['id']}', joinText([r['species'], r['breed_name']], ' — '))) list.currentState?.reload();
                }),
              ],
            ],
          ),
        ),
      );
}
