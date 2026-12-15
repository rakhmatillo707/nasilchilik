import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/form.dart';
import '../ui/list.dart';
import '../ui/pickers.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

const _notes = [
  'биринчи уруғлантириш куни — сигир туққан санадан кейин 40–60 кун ичида уруғлантирилади',
  'бўғозлигини 1-текшируви — уруғлантирилган санага 18–21 кун қўшиб аниқланади',
  'УЗД — 1-текширувда бўғоз деб аниқланса, уруғ қўйилган санага 30 кун қўшиб аниқланади',
  'ректал текшириш — уруғ қўйилган санага 90 кун қўшиб аниқланади',
  'тахминий туғиш санаси — уруғ қўйилган санага 278–285 кун қўшиб аниқланади',
];

/// Маълумотлар: чорва зотлари ва биологик даврлар
class DataPage extends StatefulWidget {
  const DataPage({super.key});
  @override
  State<DataPage> createState() => _DataPageState();
}

class _DataPageState extends State<DataPage> {
  final list = GlobalKey<DataListState>();
  bool breeds = true;
  Object? sp;

  Future<void> _edit(Rec r) async {
    final x = await go<Object>(context, breeds ? _breedForm(r) : _periodForm(r));
    if (x == null) return;
    Refs.clear(); // танлов рўйхатларида янги зот дарҳол чиқсин
    list.currentState?.reload(x);
  }

  Widget _breedForm(Rec r) => FormPage(
        title: r['id'] == null ? 'Янги зот' : 'Зотни таҳрирлаш',
        initial: r,
        fields: (_) => [
          F('species', 'тури', type: T.select, options: strs(species), required: true),
          const F('name_cyr', 'зот номи, кирилл', required: true),
          const F('name_lat', 'зот номи, лотин'),
          const F('name_ru', 'зот номи, рус тилида'),
          F('status', 'ҳолати', type: T.select, options: strs(const ['актив', 'нофаол']), required: true),
        ],
        save: (s) => saveRec('/breeds', s),
      );

  Widget _periodForm(Rec r) => FormPage(
        title: r['id'] == null ? 'Янги давр' : 'Даврни таҳрирлаш',
        initial: r,
        fields: (_) => [
          F('species', 'тури', type: T.select, options: strs(species), required: true),
          for (final (k, label) in const [
            ('first_insem_min', 'биринчи уруғлантириш куни (дан)'),
            ('first_insem_max', 'биринчи уруғлантириш куни (гача)'),
            ('check1_min', 'бўғозликнинг 1-текшируви, кун (дан)'),
            ('check1_max', 'бўғозликнинг 1-текшируви, кун (гача)'),
            ('uzd_days', 'УЗД текшируви, кун'),
            ('rectal_days', 'ректал текшириш, кун'),
            ('birth_min', 'тахминий туғиш, кун (дан)'),
            ('birth_max', 'тахминий туғиш, кун (гача)'),
          ])
            F(k, label, type: T.integer, required: true),
        ],
        extra: (_, _) => [
          for (final n in _notes) Padding(padding: const EdgeInsets.only(bottom: 6), child: Text('• $n', style: const TextStyle(color: C.muted, fontSize: 13, height: 1.35))),
        ],
        save: (s) => saveRec('/periods', s),
      );

  @override
  Widget build(BuildContext context) => SectionPage(
        title: 'Маълумотлар',
        sub: breeds ? 'чорва зотлари' : 'биологик даврлар',
        add: !can('data.create') ? null : AddButton(
          breeds ? 'Зот қўшиш' : 'Давр қўшиш',
          () => _edit(breeds
              ? {'species': sp ?? 'қорамол', 'status': 'актив'}
              : {'first_insem_min': 40, 'first_insem_max': 60, 'check1_min': 18, 'check1_max': 21, 'uzd_days': 30, 'rectal_days': 90, 'birth_min': 278, 'birth_max': 285}),
        ),
        body: DataList(
          key: list,
          path: breeds ? path('/breeds', {'species': sp}) : '/periods',
          title: (r) => '${breeds ? r['name_cyr'] : r['species']}',
          header: [
            Tabs(const ['Зоти бўйича', 'Даври бўйича'], breeds ? 0 : 1, (i) => setState(() => breeds = i == 0)),
            if (breeds) SelectBox(f: F('species', 'тури', placeholder: 'барча турлар', options: strs(species)), value: sp, onChanged: (v) => setState(() => sp = v)),
          ],
          cols: breeds
              ? [
                  const Col('species', 'тури'),
                  const Col('status', 'ҳолати', badge: true),
                  const Col('name_lat', 'лотин'),
                  const Col('name_ru', 'рус тили'),
                  Col('created_at', 'киритилган', text: (r) => fmtDate(r['created_at'])),
                ]
              : [
                  Col('first', '1-уруғлантириш', text: (r) => '${r['first_insem_min']}–${r['first_insem_max']} кун'),
                  Col('check', '1-текширув', text: (r) => '${r['check1_min']}–${r['check1_max']} кун'),
                  Col('uzd', 'УЗД', text: (r) => '${r['uzd_days']} кун'),
                  Col('rectal', 'ректал', text: (r) => '${r['rectal_days']} кун'),
                  Col('birth', 'туғилиш', text: (r) => '${r['birth_min']}–${r['birth_max']} кун'),
                ],
          actions: (r) => [
            ...[
              if (can('data.update')) ActButton.edit(() => _edit(r)),
              if (can('data.delete')) ActButton.delete(() async {
                if (!await deleteRec(context, '/${breeds ? 'breeds' : 'periods'}/${r['id']}', '${breeds ? r['name_cyr'] : r['species']}')) return;
                Refs.clear();
                list.currentState?.reload();
              }),
            ],
          ],
        ),
      );
}
