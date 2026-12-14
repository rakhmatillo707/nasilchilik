import 'package:material_ui/material_ui.dart';

import '../api.dart';
import 'theme.dart';

class Opt {
  final Object value;
  final String label;
  const Opt(this.value, this.label);
}

List<Opt> strs(List<String> v) => [for (final s in v) Opt(s, s)];
List<Opt> recs(List<Rec> rows, String Function(Rec) label) => [for (final r in rows) Opt(r['id'] as Object, label(r).trim())];

/// Танлов натижаси. Ойна шунчаки ёпилса null қайтади, «бўш» танланса value = null
class Picked<T> {
  final T? value;
  const Picked(this.value);
}

Widget _sheetTitle(String t) => Padding(
      padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
      child: Text(t.isEmpty ? t : t[0].toUpperCase() + t.substring(1), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
    );

/* ---------- рўйхатдан танлаш ---------- */

Future<Picked<Object>?> pickOption(BuildContext context, {required String title, required List<Opt> options, Object? value, String? emptyLabel, String noneText = 'Рўйхат бўш'}) {
  FocusManager.instance.primaryFocus?.unfocus();
  return showModalBottomSheet<Picked<Object>>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _OptionSheet(title: title, options: options, value: value, emptyLabel: emptyLabel, noneText: noneText),
  );
}

class _OptionSheet extends StatefulWidget {
  final String title, noneText;
  final List<Opt> options;
  final Object? value;
  final String? emptyLabel;
  const _OptionSheet({required this.title, required this.options, this.value, this.emptyLabel, required this.noneText});
  @override
  State<_OptionSheet> createState() => _OptionSheetState();
}

class _OptionSheetState extends State<_OptionSheet> {
  String q = '';

  Widget _item(String label, bool on, VoidCallback tap, {bool muted = false}) => Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10),
        child: ListTile(
          onTap: tap,
          selected: on,
          selectedTileColor: C.brandSoft,
          selectedColor: C.brand,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          title: Text(label, style: TextStyle(fontSize: 16, fontWeight: on ? FontWeight.w600 : FontWeight.w400, color: on ? C.brand : (muted ? C.muted : C.text))),
          trailing: on ? const Icon(Icons.check, color: C.brand) : null,
        ),
      );

  @override
  Widget build(BuildContext context) {
    final shown = widget.options.where((o) => o.label.toLowerCase().contains(q)).toList();
    final hasValue = widget.value != null && widget.value != '';
    final withEmpty = widget.emptyLabel != null && q.isEmpty && widget.options.isNotEmpty;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .75),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          _sheetTitle(widget.title),
          if (widget.options.length > 8)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
              child: TextField(
                onChanged: (v) => setState(() => q = v.trim().toLowerCase()),
                decoration: const InputDecoration(hintText: 'Қидириш…', prefixIcon: Icon(Icons.search, color: C.muted)),
              ),
            ),
          Flexible(
            child: ListView(
              shrinkWrap: true,
              padding: EdgeInsets.only(bottom: 12 + MediaQuery.paddingOf(context).bottom),
              children: [
                if (withEmpty) _item(widget.emptyLabel!, !hasValue, () => Navigator.pop(context, const Picked<Object>(null)), muted: true),
                for (final o in shown) _item(o.label, hasValue && '${o.value}' == '${widget.value}', () => Navigator.pop(context, Picked<Object>(o.value))),
                if (shown.isEmpty) Padding(padding: const EdgeInsets.all(28), child: Text(q.isEmpty ? widget.noneText : 'Топилмади', textAlign: TextAlign.center, style: const TextStyle(color: C.muted))),
              ],
            ),
          ),
        ]),
      ),
    );
  }
}

/* ---------- сана ва йил ---------- */

const _months = ['Январ', 'Феврал', 'Март', 'Апрел', 'Май', 'Июн', 'Июл', 'Август', 'Сентябр', 'Октябр', 'Ноябр', 'Декабр'];
const _days = ['Ду', 'Се', 'Чо', 'Па', 'Жу', 'Ша', 'Як'];
const _firstYear = 1930;
int get _lastYear => curYear + 3;

/// Сана танлаш. Қиймат — 'YYYY-MM-DD'
Future<Picked<String>?> pickDate(BuildContext context, {required String title, String? value, bool clearable = true}) {
  FocusManager.instance.primaryFocus?.unfocus();
  return showModalBottomSheet<Picked<String>>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => _CalendarSheet(title: title, value: value, clearable: clearable),
  );
}

Future<Picked<int>?> pickYear(BuildContext context, {required String title, int? value, int? first, bool clearable = false}) {
  FocusManager.instance.primaryFocus?.unfocus();
  return showModalBottomSheet<Picked<int>>(
    context: context,
    useSafeArea: true,
    isScrollControlled: true,
    builder: (c) => SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        _sheetTitle(title),
        Flexible(child: _YearGrid(value: value, first: first ?? _firstYear, last: first == null ? curYear : curYear + 1, onPick: (y) => Navigator.pop(c, Picked<int>(y)))),
        if (clearable && value != null) Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: TextButton(onPressed: () => Navigator.pop(c, const Picked<int>(null)), child: const Text('Тозалаш'))),
        const SizedBox(height: 8),
      ]),
    ),
  );
}

class _YearGrid extends StatefulWidget {
  final int? value;
  final int first, last;
  final ValueChanged<int> onPick;
  const _YearGrid({required this.value, required this.first, required this.last, required this.onPick});
  @override
  State<_YearGrid> createState() => _YearGridState();
}

class _YearGridState extends State<_YearGrid> {
  static const _cols = 4, _rowH = 54.0;
  late final ScrollController _sc;

  @override
  void initState() {
    super.initState();
    // танланган (ёки жорий) йил кўриниб турсин
    final row = (widget.last - (widget.value ?? curYear)).clamp(0, widget.last - widget.first) ~/ _cols;
    _sc = ScrollController(initialScrollOffset: row > 2 ? (row - 2) * _rowH : 0);
  }

  @override
  void dispose() {
    _sc.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final n = widget.last - widget.first + 1;
    return ConstrainedBox(
      constraints: const BoxConstraints(maxHeight: _rowH * 5.5),
      child: GridView.builder(
        controller: _sc,
        shrinkWrap: true,
        padding: const EdgeInsets.symmetric(horizontal: 14),
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: _cols, mainAxisExtent: _rowH),
        itemCount: n,
        itemBuilder: (_, i) {
          final y = widget.last - i; // энг янгиси юқорида
          return _Cell(text: '$y', on: y == widget.value, now: y == curYear, onTap: () => widget.onPick(y));
        },
      ),
    );
  }
}

class _Cell extends StatelessWidget {
  final String text;
  final bool on, now, faded, red;
  final VoidCallback onTap;
  const _Cell({required this.text, required this.onTap, this.on = false, this.now = false, this.faded = false, this.red = false});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.all(2),
        child: Material(
          color: on ? C.brand : Colors.transparent,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8), side: now && !on ? const BorderSide(color: C.brand, width: 1.5) : BorderSide.none),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: Center(
              child: Text(text,
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: on || now ? FontWeight.w600 : FontWeight.w400,
                    color: on
                        ? Colors.white
                        : faded
                            ? const Color(0xFFB4BDC6)
                            : red
                                ? C.red
                                : now
                                    ? C.brand
                                    : C.text,
                  )),
            ),
          ),
        ),
      );
}

class _CalendarSheet extends StatefulWidget {
  final String title;
  final String? value;
  final bool clearable;
  const _CalendarSheet({required this.title, this.value, required this.clearable});
  @override
  State<_CalendarSheet> createState() => _CalendarSheetState();
}

enum _View { days, months, years }

class _CalendarSheetState extends State<_CalendarSheet> {
  late final DateTime? selected = DateTime.tryParse(widget.value ?? '');
  late DateTime month = DateTime((selected ?? DateTime.now()).year, (selected ?? DateTime.now()).month);
  _View view = _View.days;

  void _done(DateTime d) => Navigator.pop(context, Picked<String>(isoDate(d)));

  Widget _body() {
    switch (view) {
      case _View.years:
        return _YearGrid(
          value: month.year,
          first: _firstYear,
          last: _lastYear,
          onPick: (y) => setState(() {
            month = DateTime(y, month.month);
            view = _View.months;
          }),
        );
      case _View.months:
        return GridView.count(
          crossAxisCount: 3,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          childAspectRatio: 2.2,
          padding: const EdgeInsets.symmetric(horizontal: 14),
          children: [
            for (var m = 1; m <= 12; m++)
              _Cell(
                text: _months[m - 1],
                on: m == month.month,
                onTap: () => setState(() {
                  month = DateTime(month.year, m);
                  view = _View.days;
                }),
              ),
          ],
        );
      case _View.days:
        final start = DateTime(month.year, month.month, 2 - month.weekday); // душанбадан
        final now = today();
        final sel = selected == null ? '' : isoDate(selected!);
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Column(children: [
            Row(children: [for (final d in _days) Expanded(child: Text(d, textAlign: TextAlign.center, style: const TextStyle(color: C.muted, fontSize: 13)))]),
            const SizedBox(height: 4),
            for (var w = 0; w < 6; w++)
              Row(children: [
                for (var i = 0; i < 7; i++)
                  Expanded(
                    child: Builder(builder: (_) {
                      final d = DateTime(start.year, start.month, start.day + w * 7 + i);
                      final iso = isoDate(d);
                      return SizedBox(height: 44, child: _Cell(text: '${d.day}', on: iso == sel, now: iso == now, faded: d.month != month.month, red: i == 6, onTap: () => _done(d)));
                    }),
                  ),
              ]),
          ]),
        );
    }
  }

  void _shift(int by) => setState(() => month = view == _View.months ? DateTime(month.year + by, month.month) : DateTime(month.year, month.month + by));

  @override
  Widget build(BuildContext context) => SafeArea(
        child: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Align(alignment: Alignment.centerLeft, child: _sheetTitle(widget.title)),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Row(children: [
                IconButton(tooltip: 'Олдинги', onPressed: view == _View.years ? null : () => _shift(-1), icon: const Icon(Icons.chevron_left, size: 30), color: C.brand),
                Expanded(
                  child: TextButton.icon(
                    iconAlignment: IconAlignment.end,
                    style: TextButton.styleFrom(foregroundColor: C.text),
                    onPressed: () => setState(() => view = view == _View.years ? _View.days : _View.years),
                    icon: Icon(view == _View.years ? Icons.expand_less : Icons.expand_more, color: C.muted),
                    label: Text(view == _View.days ? '${_months[month.month - 1]} ${month.year}' : '${month.year}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
                  ),
                ),
                IconButton(tooltip: 'Кейинги', onPressed: view == _View.years ? null : () => _shift(1), icon: const Icon(Icons.chevron_right, size: 30), color: C.brand),
              ]),
            ),
            GestureDetector(
              onHorizontalDragEnd: view != _View.days ? null : (d) => (d.primaryVelocity ?? 0).abs() < 200 ? null : _shift(d.primaryVelocity! < 0 ? 1 : -1),
              child: _body(),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 6, 12, 8),
              child: Row(children: [
                if (widget.clearable && selected != null)
                  TextButton(style: TextButton.styleFrom(foregroundColor: C.muted), onPressed: () => Navigator.pop(context, const Picked<String>(null)), child: const Text('Тозалаш')),
                const Spacer(),
                TextButton(onPressed: () => _done(DateTime.now()), child: const Text('Бугун')),
              ]),
            ),
          ]),
        ),
      );
}
