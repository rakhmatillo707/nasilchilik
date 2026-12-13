import 'package:material_ui/material_ui.dart';

import '../api.dart';
import 'theme.dart';
import 'widgets.dart';

/// Ёзувнинг битта кўрсаткичи
class Col {
  final String key, label;

  /// Йиғиндиси ҳисобланадиган сон
  final bool sum;

  /// Сонни матнга айлантириш (йиғиндига ҳам қўлланади)
  final String Function(Object? v) fmt;
  final String Function(Rec r)? text;
  final bool badge;
  const Col(this.key, this.label, {this.sum = false, this.fmt = fmtNum, this.text, this.badge = false});

  String show(Rec r) => text != null ? text!(r) : (sum ? fmt(r[key]) : '${r[key] ?? ''}');
}

/// Номи — сарлавҳа, қолган майдонлари икки устунли карточка
class RecCard extends StatelessWidget {
  final int? index;
  final String title;
  final List<Col> cols;
  final Rec row;
  final VoidCallback? onOpen;
  final List<Widget> actions;
  final bool highlight;
  const RecCard({super.key, this.index, required this.title, required this.cols, required this.row, this.onOpen, this.actions = const [], this.highlight = false});

  @override
  Widget build(BuildContext context) {
    final shown = [for (final c in cols) (c, c.show(row).trim())].where((x) => x.$2.isNotEmpty && !(x.$1.sum && numOf(row[x.$1.key]) == 0)).toList();
    final card = Panel(
      padding: EdgeInsets.zero,
      color: highlight ? C.brandSoft : Colors.white,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        // ичига фақат номи босилганда кирилади
        Semantics(
          container: true,
          button: onOpen != null,
          child: InkWell(
            onTap: onOpen,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 10, 10),
              child: Row(children: [
                if (index != null) ...[
                  Container(
                    constraints: const BoxConstraints(minWidth: 27),
                    height: 27,
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                    alignment: Alignment.center,
                    decoration: BoxDecoration(color: highlight ? Colors.white : C.brandSoft, borderRadius: BorderRadius.circular(14)),
                    child: Text('$index', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: C.brand)),
                  ),
                  const SizedBox(width: 10),
                ],
                Expanded(child: Text(title.trim().isEmpty ? '—' : title, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, height: 1.25, color: onOpen == null ? C.text : C.brand))),
                if (onOpen != null) const Icon(Icons.chevron_right, color: Color(0xFFA9B5BF)),
              ]),
            ),
          ),
        ),
        if (shown.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
            child: LayoutBuilder(builder: (_, box) {
              // қисқа сонлар уч устунга сиғади
              final short = box.maxWidth > 280 && shown.every((x) => x.$1.label.length <= 12 && x.$2.length <= 10);
              final n = box.maxWidth > 560 ? 4 : (short ? 3 : 2);
              final w = (box.maxWidth - 14 * (n - 1)) / n;
              return Wrap(spacing: 14, runSpacing: 10, children: [
                for (final (c, v) in shown)
                  SizedBox(
                    // узун матн бутун қаторни эгаллайди
                    width: v.length > 30 && !c.badge ? box.maxWidth : w,
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(c.label, style: const TextStyle(fontSize: 12, color: C.muted, height: 1.2)),
                      const SizedBox(height: 2),
                      c.badge ? StatusBadge(v) : Text(v, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500)),
                    ]),
                  ),
              ]);
            }),
          ),
        if (actions.isNotEmpty)
          Container(
            padding: const EdgeInsets.fromLTRB(14, 10, 14, 12),
            decoration: const BoxDecoration(border: Border(top: BorderSide(color: Color(0xFFEEF1F4)))),
            child: Row(children: [
              for (var i = 0; i < actions.length; i++) ...[if (i > 0) const SizedBox(width: 8), Expanded(child: actions[i])],
            ]),
          ),
      ]),
    );
    return card;
  }
}

/// Сервердан рўйхат юклаб, карточкаларда кўрсатади: пастга тортиб янгилаш, хато, бўш ҳолат, «Жами»
class DataList extends StatefulWidget {
  final String path;
  final List<Col> cols;
  final String Function(Rec r) title;
  final void Function(Rec r)? onOpen;
  final List<Widget> Function(Rec r)? actions;
  final bool totals, numbered;
  final List<Widget> header;
  final String empty;
  final List<Rec> Function(List<Rec> rows)? transform;
  final Widget Function(Rec r)? card;

  /// Рўйхат остидаги «+» тугмаси охирги карточкани ёпиб қўймаслиги учун жой
  final bool fabSpace;
  final void Function(List<Rec> rows)? onLoaded;
  const DataList({super.key, required this.path, this.cols = const [], required this.title, this.onOpen, this.actions, this.totals = false, this.numbered = true, this.header = const [], this.empty = 'Маълумот йўқ', this.transform, this.card, this.fabSpace = false, this.onLoaded});
  @override
  State<DataList> createState() => DataListState();
}

class DataListState extends State<DataList> {
  List<Rec>? rows;
  String? error;
  Object? _flash;
  int _seq = 0;

  @override
  void initState() {
    super.initState();
    reload();
  }

  @override
  void didUpdateWidget(DataList oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.path != widget.path) {
      rows = null;
      reload();
    }
  }

  /// [saved] — ҳозиргина сақланган ёзув, бир оз ажралиб кўринади
  Future<void> reload([Object? saved]) async {
    final n = ++_seq;
    if (error != null && mounted) setState(() => error = null);
    try {
      final r = await apiList(widget.path);
      if (!mounted || n != _seq) return;
      final id = saved is Map ? saved['id'] : null;
      setState(() {
        rows = r;
        _flash = id;
      });
      widget.onLoaded?.call(r);
      if (id != null) {
        await Future<void>.delayed(const Duration(milliseconds: 1800));
        if (mounted && _flash == id) setState(() => _flash = null);
      }
    } on ApiError catch (e) {
      if (!mounted || n != _seq) return;
      rows == null ? setState(() => error = e.message) : toast(e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final raw = rows;
    final list = raw == null ? const <Rec>[] : (widget.transform?.call(raw) ?? raw);
    final sums = widget.totals && list.length > 1 ? widget.cols.where((c) => c.sum).toList() : const <Col>[];
    final head = <Widget>[
      for (final h in widget.header) Padding(padding: const EdgeInsets.only(bottom: 10), child: h),
      if (error != null) Message(error!, icon: Icons.cloud_off_outlined, onRetry: reload),
      if (raw == null && error == null) const Skeleton(),
      if (raw != null && list.isEmpty) Message(widget.empty),
      if (sums.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: RecCard(title: 'Жами', highlight: true, cols: sums, row: {for (final c in sums) c.key: list.fold<num>(0, (s, r) => s + numOf(r[c.key]))}),
        ),
    ];
    return RefreshIndicator(
      onRefresh: reload,
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 760),
          child: ListView.builder(
            physics: const AlwaysScrollableScrollPhysics(),
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: EdgeInsets.fromLTRB(12, 12, 12, (widget.fabSpace ? 92 : 20) + MediaQuery.paddingOf(context).bottom),
            itemCount: head.length + list.length,
            itemBuilder: (_, i) {
              if (i < head.length) return head[i];
              final n = i - head.length;
              final r = list[n];
              return Padding(
                key: ValueKey('r${r['id'] ?? n}'),
                padding: const EdgeInsets.only(bottom: 10),
                child: _Appear(
                  index: n,
                  child: widget.card?.call(r) ??
                      RecCard(
                        index: widget.numbered ? n + 1 : null,
                        title: widget.title(r),
                        cols: widget.cols,
                        row: r,
                        highlight: _flash != null && _flash == r['id'],
                        onOpen: widget.onOpen == null ? null : () => widget.onOpen!(r),
                        actions: widget.actions?.call(r) ?? const [],
                      ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

/// Карточка юмшоқ чиқиб келади (телефонда анимация ўчирилган бўлса — дарҳол)
class _Appear extends StatelessWidget {
  final int index;
  final Widget child;
  const _Appear({required this.index, required this.child});
  @override
  Widget build(BuildContext context) {
    if (index > 10 || MediaQuery.disableAnimationsOf(context)) return child;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: 0, end: 1),
      duration: Duration(milliseconds: 240 + index * 35),
      curve: Curves.easeOutCubic,
      builder: (_, t, c) => Opacity(opacity: t, child: Transform.translate(offset: Offset(0, 18 * (1 - t)), child: c)),
      child: child,
    );
  }
}
