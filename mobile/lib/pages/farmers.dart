import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/drill.dart';
import '../ui/form.dart';
import '../ui/list.dart';
import '../ui/pickers.dart';
import '../ui/widgets.dart';

DrillSpec farmersSpec() => DrillSpec(
      title: 'Чорвадорлар',
      report: 'farmers',
      byYear: false,
      cols: const [Col('count', 'чорвадор', sum: true), Col('cattle', 'қорамол', sum: true), Col('sheep', 'қўй', sum: true)],
      searchHint: 'Чорвадорни қидириш…',
      onPerson: (c, f) => go<void>(c, FarmerPage(f['id'] as int)),
      district: FarmersListPage.new,
    );

Future<void> addFarmer(BuildContext context, Place p, VoidCallback reload) async {
  final r = await go<Object>(context, farmerForm({...p.geo}));
  if (r is! Map || !context.mounted) return;
  reload();
  await go<void>(context, FarmerPage(r['id'] as int));
  reload();
}

Widget farmerForm(Rec initial) => FormPage(
      title: initial['id'] == null ? 'Янги чорвадор' : 'Чорвадорни таҳрирлаш',
      initial: {'region_id': null, 'district_id': null, ...initial},
      fields: (s) => [
        const F('full_name', 'Ф.И.Ш', required: true),
        const F('phone', 'телефон рақами', type: T.phone, placeholder: '+998 90 123 45 67'),
        const F('region_id', 'вилоят', type: T.region, required: true),
        const F('district_id', 'тумани', type: T.district, required: true),
        F('mahalla', 'МФЙ', type: T.combo, load: () async => strs((await api(path('/mahallas', {'district_id': s['district_id']})) as List).cast<String>())),
        const F('address', 'манзили'),
        F('passport', 'паспорт серияси ва рақами', pattern: passportRe, hint: 'масалан: AB1234567'),
        F('pinfl', 'ЖШШИР', type: T.integer, pattern: pinflRe, hint: '14 та рақам'),
        const F('birth_date', 'туғилган санаси', type: T.date),
        const F('location', 'локацияси', placeholder: '40.9, 72.2'),
      ],
      save: (s) => saveRec('/farmers', s),
    );

class FarmersListPage extends StatefulWidget {
  final Place place;
  const FarmersListPage(this.place, {super.key});
  @override
  State<FarmersListPage> createState() => _FarmersListPageState();
}

class _FarmersListPageState extends State<FarmersListPage> {
  final list = GlobalKey<DataListState>();
  String search = '';

  @override
  Widget build(BuildContext context) => SectionPage(
        title: 'Чорвадорлар',
        sub: widget.place.districtName,
        search: SearchField(hint: 'ФИШ, паспорт, ЖШШИР, телефон', initial: search, onChanged: (v) => setState(() => search = v)),
        add: !canCard('farmers.create') ? null : AddButton('Чорвадор қўшиш', () => addFarmer(context, widget.place, () => list.currentState?.reload())),
        body: DataList(
          key: list,
          path: path('/farmers', {'district_id': widget.place.districtId, 'search': search}),
          title: (r) => '${r['full_name']}',
          totals: true,
          empty: search.isEmpty ? 'Бу туманда чорвадор йўқ' : 'Топилмади',
          cols: const [Col('mahalla', 'МФЙ'), Col('phone', 'телефон'), Col('cattle_count', 'қорамол', sum: true), Col('sheep_count', 'қўй', sum: true)],
          onOpen: (r) => go<void>(context, FarmerPage(r['id'] as int)).then((_) => list.currentState?.reload()),
          actions: (r) => [
            ...[
              if (canCard('farmers.update')) ActButton.edit(() async {
                final x = await go<Object>(context, farmerForm(r));
                if (x != null) list.currentState?.reload(x);
              }),
              if (can('farmers.delete')) ActButton.delete(() async {
                if (await deleteRec(context, '/farmers/${r['id']}', r['full_name'] as String?)) list.currentState?.reload();
              }),
            ],
          ],
        ),
      );
}

String animalName(Rec r) {
  final own = joinText([r['tag_number'], r['nickname']], ' · ');
  return own.isEmpty ? joinText([r['species'], r['breed_name']], ' — ') : own;
}

class FarmerPage extends StatefulWidget {
  final int id;
  const FarmerPage(this.id, {super.key});
  @override
  State<FarmerPage> createState() => _FarmerPageState();
}

class _FarmerPageState extends State<FarmerPage> {
  final list = GlobalKey<DataListState>();
  Object? breed;

  Future<void> _edit(Rec a) async {
    final x = await go<Object>(context, AnimalForm(farmerId: widget.id, initial: a));
    if (x != null) list.currentState?.reload(x);
  }

  @override
  Widget build(BuildContext context) => Loader<Rec>(
        title: 'Чорвадор',
        load: () => apiRec('/farmers/${widget.id}'),
        builder: (f, reload) => SectionPage(
          title: '${f['full_name']}',
          sub: 'чорва маълумотлари',
          add: !can('farmers.create') ? null : AddButton('Чорва қўшиш', () => _edit({'species': 'қорамол', 'sex': 'урғочи', 'status': 'боқувда'})),
          body: DataList(
            key: list,
            path: path('/animals', {'farmer_id': widget.id, 'breed_id': breed}),
            empty: breed == null ? 'Чорва киритилмаган' : 'Бу зотдаги чорва йўқ',
            title: animalName,
            header: [
              InfoPanel(
                phone: f['phone'],
                onEdit: !canCard('farmers.update')
                    ? null
                    : () async {
                        if (await go<Object>(context, farmerForm(f)) != null) reload();
                      },
                rows: [
                  ('Ҳудуд', joinText([f['region_name'], f['district_name'], f['mahalla']])),
                  ('Манзил', f['address']),
                  ('Телефон', f['phone']),
                  ('Паспорт', f['passport']),
                  ('ЖШШИР', f['pinfl']),
                  ('Туғилган сана', fmtDate(f['birth_date'])),
                ],
              ),
              SelectBox(
                f: const F('breed', 'зоти бўйича', placeholder: 'зоти бўйича: барчаси'),
                value: breed,
                load: () async => recs(await Refs.breeds(), (b) => '${b['species']} — ${b['name_cyr']}'),
                onChanged: (v) => setState(() => breed = v),
              ),
            ],
            cols: [
              const Col('species', 'тури'),
              const Col('breed_name', 'зоти'),
              const Col('sex', 'жинси'),
              const Col('birth_year', 'туғилган йили'),
              const Col('status', 'ҳозирда', badge: true),
              const Col('calves_count', 'бузоқ сони', sum: true),
              Col('mother', 'онаси', text: (r) => joinText([r['mother_breed'], (r['mother'] as Map?)?['birth_year']])),
              Col('father', 'отаси', text: (r) => joinText([r['father_breed'], (r['father'] as Map?)?['birth_year']])),
            ],
            actions: (r) => [
              ...[
                if (can('farmers.update')) ActButton.edit(() => _edit(r)),
                if (can('farmers.delete')) ActButton.delete(() async {
                  if (await deleteRec(context, '/animals/${r['id']}', joinText([r['tag_number'], r['nickname']], ' '))) list.currentState?.reload();
                }),
              ],
            ],
          ),
        ),
      );
}

Rec _map(Object? v) => v is Map ? v.cast<String, dynamic>() : {};

class AnimalForm extends StatelessWidget {
  final int farmerId;
  final Rec initial;
  const AnimalForm({super.key, required this.farmerId, required this.initial});

  @override
  Widget build(BuildContext context) => FormPage(
        title: initial['id'] == null ? 'Янги чорва' : 'Чорвани таҳрирлаш',
        initial: {
          'farmer_id': farmerId,
          'breed_id': null,
          ...initial,
          'mother': _map(initial['mother']),
          'father': _map(initial['father']),
          'calves': RowsEditor.keyed(initial['calves']),
        },
        fields: (s) => [
          F('species', 'тури', type: T.select, options: strs(species), required: true),
          const F('breed_id', 'зоти', type: T.breed),
          const F('tag_number', 'рақами'),
          const F('nickname', 'лақаби'),
          F('sex', 'жинси', type: T.select, options: strs(sexes), required: true),
          const F('birth_year', 'туғилган йили', type: T.year),
          const F('color', 'ранги'),
          F('status', 'ҳозирда', type: T.select, options: strs(animalStatus), required: true),
          if (s['sex'] == 'урғочи') const F('last_calving_date', 'охирги туққан санаси', type: T.date),
          const F('notes', 'қўшимча маълумот', type: T.area),
          const F('photo', 'расми', type: T.photo),
        ],
        extra: (s, set) => [
          ParentSection(title: 'Онаси', farmerId: farmerId, selfId: s['id'], female: true, species: s['species'], value: _map(s['mother']), onChanged: (v) => set('mother', v)),
          ParentSection(title: 'Отаси', farmerId: farmerId, selfId: s['id'], female: false, species: s['species'], value: _map(s['father']), onChanged: (v) => set('father', v)),
          RowsEditor(
            title: 'Бузоқлари',
            addLabel: 'Бузоқ қўшиш',
            rows: (s['calves'] as List).cast<Rec>(),
            blank: () => {},
            onChanged: (v) => set('calves', v),
            fields: [
              const F('birth_date', 'туққан санаси', type: T.date),
              F('father_breed_id', 'отаси зоти', type: T.select, load: () async => recs(await Refs.breeds(s['species']), (b) => '${b['name_cyr']}')),
              F('sex', 'жинси', type: T.select, options: strs(const ['урғочи', 'эркак'])),
            ],
          ),
        ],
        save: (s) => saveRec('/animals', {...s, 'calves': RowsEditor.clean(s['calves'])}),
      );
}

/// Чорванинг онаси ёки отаси; ўзида боқаётган бўлса рўйхатдан танланади
class ParentSection extends StatelessWidget {
  final String title;
  final int farmerId;
  final Object? selfId, species;
  final bool female;
  final Rec value;
  final ValueChanged<Rec> onChanged;
  const ParentSection({super.key, required this.title, required this.farmerId, required this.selfId, required this.female, required this.species, required this.value, required this.onChanged});

  Future<List<Rec>> _own() async => [
        for (final a in await apiList('/animals?farmer_id=$farmerId'))
          if ((a['sex'] == 'урғочи') == female && a['id'] != selfId) a,
      ];

  Future<void> _changed(Rec v) async {
    v = {...v}..remove('species');
    final picked = v['animal_id'];
    if (picked == null || picked == value['animal_id']) return onChanged(v);
    try {
      final a = (await _own()).firstWhere((x) => x['id'] == picked);
      onChanged({...v, 'breed_id': a['breed_id'], 'number': a['tag_number'], 'nickname': a['nickname'], 'birth_year': a['birth_year'], 'color': a['color']});
    } on ApiError catch (e) {
      toast(e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) => Section(title: title, children: [
        FieldGroup(
          value: {...value, 'species': species},
          onChanged: _changed,
          fields: [
            F('status', 'ҳозирда', type: T.select, options: strs(const ['боқаябман', 'сотилган', 'сўйилган', 'номаълум'])),
            if (value['status'] == 'боқаябман')
              F('animal_id', 'ўзимдаги чорвадан танлаш', type: T.select, load: () async => recs(await _own(), (c) => '${c['tag_number'] ?? '—'} ${c['nickname'] ?? ''} (${c['breed_name'] ?? c['species']})')),
            const F('breed_id', 'зоти', type: T.breed),
            const F('number', 'рақами'),
            const F('nickname', 'лақаби'),
            const F('birth_year', 'туғилган йили', type: T.year),
            const F('color', 'ранги'),
            const F('notes', 'қўшимча маълумот', type: T.area),
          ],
        ),
      ]);
}
