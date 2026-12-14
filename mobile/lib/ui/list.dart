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

/// Чатлар рўйхатидагидек ихчам қатор: номи, остида қисқа маълумот.
/// Таҳрир ва ўчириш «⋮» ичида (ёки қаторни босиб турганда), текширув тугмаси доим кўринади
class RecCard extends StatelessWidget {
  final String title;
  final List<Col> cols;
  final Rec row;
  final VoidCallback? onOpen;
  final List<ActButton> actions;
  final bool highlight;

  /// Қатор охирида йирик чиқадиган асосий сон
  final Col? lead;

  /// Ичига кириладиган ҳудуд қатори
  final bool drill;
  const RecCard({super.key, this.lead, this.drill = false, required this.title, required this.cols, required this.row, this.onOpen, this.actions = const [], this.highlight = false});

  @override
  Widget build(BuildContext context) {
    final shown = [for (final c in cols) if (c != lead) (c, c.show(row).trim())].where((x) => x.$2.isNotEmpty && !(x.$1.sum && numOf(row[x.$1.key]) == 0)).toList();
    final badges = shown.where((x) => x.$1.badge).toList();
    final facts = shown.where((x) => !x.$1.badge).toList();
    final more = actions.where((a) => !a.primary).toList();
    final name = title.trim().isEmpty ? '—' : title.trim();
    final menu = more.isEmpty ? null : () => showActions(context, name, more);
    return Material(
      color: highlight ? C.brandSoft : Colors.white,
      child: InkWell(
        onTap: onOpen ?? menu,
        onLongPress: menu,
        child: Container(
              margin: const EdgeInsets.only(left: 16),
              padding: const EdgeInsets.symmetric(vertical: 10),
              constraints: const BoxConstraints(minHeight: 64),
              decoration: const BoxDecoration(border: Border(bottom: BorderSide(color: Color(0xFFEEF1F4)))),
              child: Row(crossAxisAlignment: drill ? CrossAxisAlignment.center : CrossAxisAlignment.start, children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(name, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, height: 1.25)),
                    if (facts.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 3), child: _facts(facts)),
                    if (badges.isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Wrap(spacing: 6, runSpacing: 6, children: [
                          // битта белги ўзи тушунарли, бир нечтасида қайси бири эканини ёзамиз
                          for (final (c, v) in badges) Semantics(label: c.label, child: StatusBadge(v, prefix: badges.length > 1 ? c.label : null)),
                        ]),
                      ),
                    for (final a in actions.where((a) => a.primary)) Padding(padding: const EdgeInsets.only(top: 8), child: a),
                  ]),
                ),
                if (lead != null)
                  Text(
                    numOf(row[lead!.key]) == 0 ? '0' : lead!.show(row),
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: numOf(row[lead!.key]) == 0 ? C.muted : C.brand, height: 1.25),
                  ),
                if (drill) const Padding(padding: EdgeInsets.only(left: 4), child: Icon(Icons.chevron_right, color: Color(0xFFA3ADB7), size: 22)),
                if (menu == null) const SizedBox(width: 14) else IconButton(tooltip: 'Амаллар', onPressed: menu, icon: const Icon(Icons.more_vert, color: C.muted, size: 22)),
              ]),
        ),
      ),
    );
  }

  Widget _facts(List<(Col, String)> facts) {
    const muted = TextStyle(color: C.muted, fontSize: 13.5, height: 1.4);
    const strong = TextStyle(color: C.text, fontWeight: FontWeight.w500);
    // майдон кўп бўлса ҳар бири ўз қаторида — кўз билан топиш осон
    if (facts.where((x) => !x.$1.sum).length > 4) {
      return Text.rich(
        TextSpan(children: [
          for (final (i, (c, v)) in facts.indexed) ...[TextSpan(text: '${i > 0 ? '\n' : ''}${c.label}: '), TextSpan(text: v, style: strong)],
        ]),
        style: muted,
      );
    }
    // сонлар кўп бўлса — икки устун
    if (facts.length > 5) {
      Widget cell((Col, String) x) => Expanded(
            child: Text.rich(TextSpan(children: [TextSpan(text: x.$2, style: strong), TextSpan(text: ' ${x.$1.label}')]), style: muted.copyWith(fontSize: 13, height: 1.3)),
          );
      return Column(children: [
        for (var i = 0; i < facts.length; i += 2)
          Padding(
            padding: const EdgeInsets.only(bottom: 3),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              cell(facts[i]),
              const SizedBox(width: 10),
              i + 1 < facts.length ? cell(facts[i + 1]) : const Spacer(),
            ]),
          ),
      ]);
    }
    // \u00A0 — сон ўз номидан, нуқта эса олдинги сўздан ажралиб қолмасин
    String glue(String t) => t.length > 24 ? t : t.replaceAll(' ', '\u00A0');
    return Text.rich(
      TextSpan(children: [
        for (final (i, (c, v)) in facts.indexed) ...[
          if (!c.sum && c.key != 'phone') TextSpan(text: '${glue(c.label)}:\u00A0'),
          TextSpan(text: glue(v), style: strong),
          if (c.sum) TextSpan(text: '\u00A0${glue(c.label)}'),
          if (i < facts.length - 1) const TextSpan(text: '\u00A0\u00A0·  '),
        ],
      ]),
      style: muted,
    );
  }
}

/// Сервердан рўйхат юклаб, карточкаларда кўрсатади: пастга тортиб янгилаш, хато, бўш ҳолат, «Жами»
class DataList extends StatefulWidget {
  final String path;
  final List<Col> cols;
  final String Function(Rec r) title;
  final void Function(Rec r)? onOpen;
  final List<ActButton> Function(Rec r)? actions;
  final bool totals;
  final List<Widget> header;
  final String empty;
  final List<Rec> Function(List<Rec> rows)? transform;
  final Widget Function(Rec r)? card;

  /// Ўзига хос қатор (четидан четигача)
  final Widget Function(Rec r)? row;

  /// Ҳудудлар рўйхати: ичига кирилиши «›» билан билинади
  final bool drill;

  /// Биринчи сон қатор охирида йирик чиқади
  final bool lead;

  final void Function(List<Rec> rows)? onLoaded;
  const DataList({super.key, required this.path, this.cols = const [], required this.title, this.onOpen, this.actions, this.totals = false, this.header = const [], this.empty = 'Маълумот йўқ', this.transform, this.card, this.row, this.drill = false, this.lead = false, this.onLoaded});
  @override
  State<DataList> createState() => DataListState();
}

class DataListState extends State<DataList> {
  List<Rec>? rows;
  String? error;
  Object? _flash;
  int _seq = 0;
  InTabs? _tabs;
  bool _left = false;

  @override
  void initState() {
    super.initState();
    reload();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final t = InTabs.of(context);
    if (t?.controller == _tabs?.controller) return;
    _tabs?.controller.removeListener(_tabMoved);
    _tabs = t?..controller.addListener(_tabMoved);
  }

  @override
  void dispose() {
    _tabs?.controller.removeListener(_tabMoved);
    super.dispose();
  }

  /// Бошқа бўлимдан қайтилганда рўйхат жойида туради, маълумоти эса янгиланади
  void _tabMoved() {
    if (_tabs!.controller.index != _tabs!.index) {
      _left = true;
    } else if (_left) {
      _left = false;
      reload();
    }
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
    final lead = widget.lead ? widget.cols.where((c) => c.sum).firstOrNull : null;
    final sums = widget.totals && list.length > 1 ? widget.cols.where((c) => c.sum).toList() : const <Col>[];
    final head = <Widget>[
      for (final h in widget.header) Padding(padding: const EdgeInsets.fromLTRB(12, 0, 12, 10), child: h),
      if (error != null) Message(error!, icon: Icons.cloud_off_outlined, onRetry: reload),
      if (raw == null && error == null) const RowSkeleton(),
      if (raw != null && list.isEmpty) Message(widget.empty),
      if (sums.isNotEmpty)
        RecCard(title: 'Жами', highlight: true, cols: sums, row: {for (final c in sums) c.key: list.fold<num>(0, (s, r) => s + numOf(r[c.key]))}),
    ];
    return RefreshIndicator(
      onRefresh: reload,
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 760),
          child: ListView.builder(
            physics: const AlwaysScrollableScrollPhysics(),
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: EdgeInsets.fromLTRB(0, widget.header.isEmpty ? 0 : 12, 0, 16),
            itemCount: head.length + list.length,
            itemBuilder: (_, i) {
              if (i < head.length) return head[i];
              final n = i - head.length;
              final r = list[n];
              return Padding(
                key: ValueKey('r${r['id'] ?? n}'),
                padding: widget.card == null ? EdgeInsets.zero : const EdgeInsets.fromLTRB(12, 0, 12, 10),
                child: _Appear(
                  index: n,
                  child: (widget.card ?? widget.row)?.call(r) ??
                      RecCard(
                        title: widget.title(r),
                        cols: widget.cols,
                        row: r,
                        lead: lead,
                        drill: widget.drill,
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
      duration: Duration(milliseconds: 160 + index * 20),
      curve: Curves.easeOutCubic,
      builder: (_, t, c) => Opacity(opacity: t, child: Transform.translate(offset: Offset(0, 8 * (1 - t)), child: c)),
      child: child,
    );
  }
}
