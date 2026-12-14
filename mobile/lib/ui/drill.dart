import 'package:material_ui/material_ui.dart';

import '../api.dart';
import 'list.dart';
import 'pickers.dart';
import 'theme.dart';
import 'widgets.dart';

/// Танланган туман (ва йил)
class Place {
  final int? regionId, districtId;
  final String? regionName, districtName;
  final int year;
  const Place({this.regionId, this.regionName, this.districtId, this.districtName, required this.year});

  /// Янги ёзув формасига бошланғич ҳудуд
  Rec get geo => {'region_id': ?regionId, 'district_id': ?districtId};
}

/// Республика → вилоят → туман жамланмаси қандай кўрсатилиши
class DrillSpec {
  /// Бир нечта кўриниш бўлса (урғочи/эркак) — тугмадаги ёзув
  final String tab;
  final String title, report;
  final Rec extra;
  final List<Col> cols;
  final bool byYear;

  /// Биринчи сон ўзи тушунарлими (қатор охирида номсиз чиқади)
  final bool lead;
  final Widget Function(Place p) district;
  final String? searchHint;
  final String searchIn;
  final void Function(BuildContext context, Rec person)? onPerson;
  final String? addLabel;
  final void Function(BuildContext context, Place p, VoidCallback reload)? onAdd;
  final List<Widget> Function(BuildContext context)? top;
  const DrillSpec({this.tab = '', required this.title, required this.report, this.extra = const {}, required this.cols, this.byYear = true, this.lead = true, required this.district, this.searchHint, this.searchIn = '/farmers', this.onPerson, this.addLabel, this.onAdd, this.top});
}

class YearButton extends StatelessWidget {
  final int year;
  final ValueChanged<int> onChanged;
  const YearButton(this.year, this.onChanged, {super.key});
  @override
  Widget build(BuildContext context) => TextButton.icon(
        style: TextButton.styleFrom(foregroundColor: C.brand, padding: const EdgeInsets.only(left: 10, right: 6)),
        iconAlignment: IconAlignment.end,
        onPressed: () async {
          final p = await pickYear(context, title: 'Йилни танланг', value: year, first: 2015);
          if (p?.value != null) onChanged(p!.value!);
        },
        icon: const Icon(Icons.expand_more, size: 20),
        label: Text('$year'),
      );
}

class DrillPage extends StatefulWidget {
  final List<DrillSpec> specs;
  final int tab;
  final Place? place;
  const DrillPage(this.specs, {super.key, this.tab = 0, this.place});
  @override
  State<DrillPage> createState() => _DrillPageState();
}

class _DrillPageState extends State<DrillPage> {
  final list = GlobalKey<DataListState>();
  late int tab = widget.tab;
  late int year = widget.place?.year ?? curYear;

  DrillSpec get spec => widget.specs[tab];
  Place get here => Place(regionId: widget.place?.regionId, regionName: widget.place?.regionName, year: year);

  void _open(Rec r) {
    final id = r['id'] as int, name = '${r['name']}';
    if (here.regionId == null) {
      go(context, DrillPage(widget.specs, tab: tab, place: Place(regionId: id, regionName: name, year: year))).then((_) => list.currentState?.reload());
    } else {
      go(context, spec.district(Place(regionId: here.regionId, regionName: here.regionName, districtId: id, districtName: name, year: year))).then((_) => list.currentState?.reload());
    }
  }

  @override
  Widget build(BuildContext context) => SectionPage(
        title: spec.title,
        sub: here.regionName ?? 'Республика бўйича',
        actions: [if (spec.byYear) YearButton(year, (y) => setState(() => year = y))],
        search: spec.onPerson == null ? null : SearchLauncher(hint: spec.searchHint!, onTap: () => go(context, PersonSearchPage(endpoint: spec.searchIn, hint: 'ФИШ, телефон ёки паспорт', onPick: spec.onPerson!))),
        add: spec.onAdd == null ? null : AddButton(spec.addLabel!, () => spec.onAdd!(context, here, () => list.currentState?.reload())),
        body: DataList(
          key: list,
          path: path('/reports/${spec.report}', {'region_id': here.regionId, 'year': year, ...spec.extra}),
          cols: spec.cols,
          title: (r) => '${r['name']}',
          totals: true,
          drill: true,
          lead: spec.lead,
          onOpen: _open,
          header: [
            if (widget.specs.length > 1)
              Tabs([for (final s in widget.specs) s.tab], tab, (i) => setState(() => tab = i)),
            ...?spec.top?.call(context),
          ],
        ),
      );
}
