import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import 'theme.dart';

final navKey = GlobalKey<NavigatorState>();
final messengerKey = GlobalKey<ScaffoldMessengerState>();

Future<T?> go<T>(BuildContext context, Widget page) => Navigator.of(context).push<T>(MaterialPageRoute(builder: (_) => page));

void toast(String text, {bool error = false}) {
  messengerKey.currentState
    ?..clearSnackBars()
    ..showSnackBar(SnackBar(
      backgroundColor: error ? C.red : const Color(0xFF1D479F),
      // пастки тугмаларни ёпиб қўймасин
      margin: const EdgeInsets.fromLTRB(12, 0, 12, 76),
      duration: Duration(milliseconds: error ? 4000 : 2200),
      content: Row(children: [
        Icon(error ? Icons.error_outline : Icons.check_circle_outline, color: Colors.white, size: 20),
        const SizedBox(width: 10),
        Expanded(child: Text(text, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w500))),
      ]),
    ));
}

/// Тасдиқлаш ойнаси. [cancel] null бўлса — битта тугма
Future<bool> ask(BuildContext context, {required String title, required String text, required String ok, String? cancel = 'Бекор қилиш', bool danger = false, IconData? icon}) async {
  final color = danger ? C.red : C.brand;
  final yes = await showDialog<bool>(
    context: context,
    builder: (c) => AlertDialog(
      icon: Icon(icon ?? (danger ? Icons.delete_outline : Icons.info_outline), color: color, size: 34),
      title: Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
      content: Text(text, textAlign: TextAlign.center, style: const TextStyle(color: C.muted, height: 1.4)),
      actionsPadding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
      actions: [
        Row(children: [
          if (cancel != null) ...[
            Expanded(child: OutlinedButton(onPressed: () => Navigator.pop(c, false), child: FittedBox(child: Text(cancel)))),
            const SizedBox(width: 10),
          ],
          Expanded(child: FilledButton(style: FilledButton.styleFrom(backgroundColor: color), onPressed: () => Navigator.pop(c, true), child: FittedBox(child: Text(ok)))),
        ]),
      ],
    ),
  );
  return yes ?? false;
}

/// Сўраб, ўчиради. Ўчирилса true
Future<bool> deleteRec(BuildContext context, String apiPath, String? name) async {
  final what = (name ?? '').trim().isEmpty ? '' : '«${name!.trim()}» ўчирилади. ';
  if (!await ask(context, title: 'Ўчирилсинми?', text: '$whatБу амални қайтариб бўлмайди.', ok: 'Ўчириш', danger: true)) return false;
  try {
    await api(apiPath, method: 'DELETE');
    HapticFeedback.mediumImpact();
    toast('Ўчирилди');
    return true;
  } on ApiError catch (e) {
    toast(e.message, error: true);
    return false;
  }
}

Future<void> callPhone(Object? phone) async {
  final digits = '${phone ?? ''}'.replaceAll(RegExp(r'\D'), '');
  if (digits.isEmpty) return;
  // 9 хонали рақам — мамлакат кодисиз ёзилган
  final ok = await launchUrl(Uri(scheme: 'tel', path: digits.length == 9 ? '+998$digits' : '+$digits')).onError((_, _) => false);
  if (!ok) toast('Қўнғироқ қилиб бўлмади', error: true);
}

/* ---------- майда виджетлар ---------- */

class StatusBadge extends StatelessWidget {
  final String text;
  final String? prefix;
  const StatusBadge(this.text, {super.key, this.prefix});
  @override
  Widget build(BuildContext context) {
    final (bg, fg) = statusColors(text);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(5)),
      child: Text(prefix == null ? text : '$prefix: $text', style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: fg)),
    );
  }
}

/// Оқ карточка; [onTap] берилса босилади
class Panel extends StatelessWidget {
  final Widget child;
  final EdgeInsets padding;
  final Color color;
  final VoidCallback? onTap;
  const Panel({super.key, required this.child, this.padding = const EdgeInsets.all(14), this.color = Colors.white, this.onTap});
  @override
  Widget build(BuildContext context) => Material(
        color: color,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: const BorderSide(color: C.line)),
        child: InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
      );
}

class Message extends StatelessWidget {
  final IconData icon;
  final String text;
  final VoidCallback? onRetry;
  const Message(this.text, {super.key, this.icon = Icons.inbox_outlined, this.onRetry});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 40, horizontal: 24),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 48, color: const Color(0xFFB9C4CC)),
          const SizedBox(height: 10),
          Text(text, textAlign: TextAlign.center, style: const TextStyle(color: C.muted, fontSize: 15)),
          if (onRetry != null) ...[
            const SizedBox(height: 14),
            OutlinedButton.icon(onPressed: onRetry, icon: const Icon(Icons.refresh), label: const Text('Қайта уриниш')),
          ],
        ]),
      );
}

/// Юкланаётганда кўринадиган кулранг карточкалар
class Skeleton extends StatefulWidget {
  final int count;
  const Skeleton({super.key, this.count = 4});
  @override
  State<Skeleton> createState() => _SkeletonState();
}

class _SkeletonState extends State<Skeleton> with SingleTickerProviderStateMixin {
  late final _c = AnimationController(vsync: this, duration: const Duration(milliseconds: 900))..repeat(reverse: true);
  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Widget _bar(double w) => FractionallySizedBox(
        widthFactor: w,
        alignment: Alignment.centerLeft,
        child: Container(height: 13, decoration: BoxDecoration(color: const Color(0xFFE6EBEE), borderRadius: BorderRadius.circular(6))),
      );

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Юкланмоқда',
        child: FadeTransition(
          opacity: Tween(begin: 1.0, end: .45).animate(_c),
          child: Column(children: [
            for (var i = 0; i < widget.count; i++)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Panel(child: Column(children: [_bar(.6), const SizedBox(height: 12), _bar(.9), const SizedBox(height: 9), _bar(.4)])),
              ),
          ]),
        ),
      );
}

/// Рўйхат юкланаётганда: икки чизиқли қаторлар
class RowSkeleton extends StatelessWidget {
  const RowSkeleton({super.key});
  @override
  Widget build(BuildContext context) {
    Widget bar(double w) => Container(width: w, height: 12, decoration: BoxDecoration(color: const Color(0xFFE6EBEE), borderRadius: BorderRadius.circular(6)));
    return Semantics(
      label: 'Юкланмоқда',
      child: ColoredBox(
        color: Colors.white,
        child: Column(children: [
          for (var i = 0; i < 7; i++)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
              child: Row(children: [Column(crossAxisAlignment: CrossAxisAlignment.start, children: [bar(150), const SizedBox(height: 9), bar(210)])]),
            ),
        ]),
      ),
    );
  }
}

/// Бош саҳифадаги бўлимлар қатори ичида эканини билдиради
class InTabs extends InheritedWidget {
  final TabController controller;
  final int index;
  const InTabs({super.key, required this.controller, required this.index, required super.child});
  static InTabs? of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<InTabs>();
  @override
  bool updateShouldNotify(InTabs old) => old.controller != controller || old.index != index;
}

/// Саҳифа: ҳамма бошқарув пастда, бош бармоқ етадиган қаторда — орқага · қидирув · йил/фильтр · қўшиш.
/// Бош саҳифадаги бўлимлар ичида сарлавҳа ва «орқага» чиқмайди
class SectionPage extends StatelessWidget {
  final String title;
  final String? sub;
  final List<Widget> actions;
  final Widget body;
  final Widget? search;
  final AddButton? add;
  const SectionPage({super.key, required this.title, this.sub, this.actions = const [], required this.body, this.search, this.add});

  @override
  Widget build(BuildContext context) {
    final tabs = InTabs.of(context) != null;
    final back = !tabs && Navigator.canPop(context);
    final plus = add != null && Session.I.canEdit ? add : null;
    final bar = [
      if (back)
        SizedBox(
          width: 52,
          height: 48,
          child: OutlinedButton(
            style: OutlinedButton.styleFrom(padding: EdgeInsets.zero),
            onPressed: () => Navigator.maybePop(context),
            child: const Icon(Icons.arrow_back, semanticLabel: 'Орқага'),
          ),
        ),
      if (search != null) Expanded(child: search!) else if (plus == null && actions.isNotEmpty) const Spacer(),
      ...actions,
      // қидирув бўлмаса тугма бутун энини эгаллайди ва номи билан чиқади
      if (plus != null) search == null ? Expanded(child: plus) : AddButton(plus.label, plus.onTap, compact: true),
    ];
    return Scaffold(
      appBar: tabs ? null : AppBar(automaticallyImplyLeading: false, title: BarTitle(title, sub)),
      body: Column(children: [
        Expanded(child: MediaQuery.removePadding(context: context, removeBottom: true, child: body)),
        if (bar.isNotEmpty)
          Container(
            decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: C.line))),
            child: SafeArea(
              top: false,
              child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8), child: Row(spacing: 8, children: bar)),
            ),
          ),
      ]),
    );
  }
}

/// Битта ёзувни юклаб кўрсатади
class Loader<T> extends StatefulWidget {
  final Future<T> Function() load;
  final Widget Function(T data, Future<void> Function() reload) builder;
  final String title;
  const Loader({super.key, required this.load, required this.builder, this.title = ''});
  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  T? data;
  String? error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (error != null) setState(() => error = null);
    try {
      final d = await widget.load();
      if (mounted) setState(() => data = d);
    } on ApiError catch (e) {
      if (!mounted) return;
      data == null ? setState(() => error = e.message) : toast(e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (data != null) return widget.builder(data as T, _load);
    return SectionPage(
      title: widget.title,
      body: error != null
          ? Center(child: Message(error!, icon: Icons.cloud_off_outlined, onRetry: _load))
          : const SingleChildScrollView(padding: EdgeInsets.all(12), child: Skeleton()),
    );
  }
}

/// data:image/...;base64 расм
class Photo extends StatefulWidget {
  final String? data;
  final double? width, height;
  final double radius;
  final bool zoom;
  const Photo(this.data, {super.key, this.width, this.height, this.radius = 12, this.zoom = true});
  @override
  State<Photo> createState() => _PhotoState();
}

class _PhotoState extends State<Photo> {
  Uint8List? bytes;

  @override
  void initState() {
    super.initState();
    _decode();
  }

  @override
  void didUpdateWidget(Photo old) {
    super.didUpdateWidget(old);
    if (old.data != widget.data) _decode();
  }

  void _decode() {
    final d = widget.data;
    try {
      bytes = d == null || !d.startsWith('data:') ? null : base64Decode(d.substring(d.indexOf(',') + 1));
    } catch (_) {
      bytes = null;
    }
  }

  Widget _none() => Container(
        width: widget.width,
        height: widget.height,
        color: const Color(0xFFEEF1F3),
        alignment: Alignment.center,
        child: const Icon(Icons.image_not_supported_outlined, color: Color(0xFFA9B5BF), size: 32),
      );

  @override
  Widget build(BuildContext context) {
    final b = bytes;
    return ClipRRect(
      borderRadius: BorderRadius.circular(widget.radius),
      child: b == null
          ? _none()
          : GestureDetector(
              onTap: !widget.zoom
                  ? null
                  : () => showDialog<void>(
                        context: context,
                        builder: (c) => Dialog.fullscreen(
                          backgroundColor: Colors.black,
                          child: Stack(children: [
                            Positioned.fill(child: InteractiveViewer(maxScale: 5, child: Image.memory(b))),
                            SafeArea(child: Align(alignment: Alignment.topRight, child: IconButton(tooltip: 'Ёпиш', onPressed: () => Navigator.pop(c), icon: const Icon(Icons.close, color: Colors.white, size: 30)))),
                          ]),
                        ),
                      ),
              child: Image.memory(b, width: widget.width, height: widget.height, fit: BoxFit.cover, gaplessPlayback: true, errorBuilder: (_, _, _) => _none()),
            ),
    );
  }
}

/// Ёзишдан тўхтаганда хабар берадиган қидирув майдони
class SearchField extends StatefulWidget {
  final String hint;
  final String initial;
  final ValueChanged<String> onChanged;
  final bool autofocus;
  const SearchField({super.key, required this.hint, required this.onChanged, this.initial = '', this.autofocus = false});
  @override
  State<SearchField> createState() => _SearchFieldState();
}

class _SearchFieldState extends State<SearchField> {
  late final _c = TextEditingController(text: widget.initial);
  Timer? _t;

  @override
  void dispose() {
    _t?.cancel();
    _c.dispose();
    super.dispose();
  }

  void _changed(String v) {
    setState(() {});
    _t?.cancel();
    _t = Timer(const Duration(milliseconds: 350), () => widget.onChanged(v.trim()));
  }

  @override
  Widget build(BuildContext context) => TextField(
        controller: _c,
        autofocus: widget.autofocus,
        onChanged: _changed,
        textInputAction: TextInputAction.search,
        decoration: InputDecoration(
          hintText: widget.hint,
          prefixIcon: const Icon(Icons.search, color: C.muted),
          suffixIcon: _c.text.isEmpty
              ? null
              : IconButton(
                  tooltip: 'Тозалаш',
                  icon: const Icon(Icons.close, size: 20),
                  onPressed: () {
                    _c.clear();
                    _changed('');
                  }),
        ),
      );
}

/// Босилганда қидирув саҳифасини очадиган майдон
class SearchLauncher extends StatelessWidget {
  final String hint;
  final VoidCallback onTap;
  const SearchLauncher({super.key, required this.hint, required this.onTap});
  @override
  Widget build(BuildContext context) => Material(
        color: C.bg,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: const BorderSide(color: C.line)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Container(
            constraints: const BoxConstraints(minHeight: 48),
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(children: [
          const Icon(Icons.search, color: C.muted),
          const SizedBox(width: 10),
          Expanded(child: Text(hint, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: C.muted, fontSize: 15))),
            ]),
          ),
        ),
      );
}

/// Қатордаги амал тугмаси: таҳрир · ўчир · текширув
class ActButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color bg, fg;
  final VoidCallback onTap;

  /// Қаторда доим кўринадими (акс ҳолда «⋮» ичида)
  final bool primary;
  const ActButton.edit(this.onTap, {super.key}) : primary = false, icon = Icons.edit_outlined, label = 'таҳрир', bg = C.brandSoft, fg = C.brand;
  const ActButton.delete(this.onTap, {super.key}) : primary = false, icon = Icons.delete_outline, label = 'ўчир', bg = C.redSoft, fg = C.red;
  const ActButton.check(this.onTap, {super.key}) : primary = true, icon = Icons.fact_check_outlined, label = 'текширув', bg = C.brand, fg = Colors.white;
  String get menuLabel => fg == C.red ? 'Ўчириш' : 'Таҳрирлаш';
  @override
  Widget build(BuildContext context) => FilledButton(
        style: FilledButton.styleFrom(
          backgroundColor: bg,
          foregroundColor: fg,
          minimumSize: const Size(0, 42),
          padding: const EdgeInsets.symmetric(horizontal: 8),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
        ),
        onPressed: onTap,
        child: FittedBox(child: Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: 18), const SizedBox(width: 6), Text(label)])),
      );
}

/// Пастдан чиқадиган амаллар рўйхати
Future<void> showActions(BuildContext context, String title, List<ActButton> actions) async {
  final a = await showModalBottomSheet<ActButton>(
    context: context,
    builder: (c) => SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 10),
          child: Row(children: [
            Expanded(child: Text(title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16.5, fontWeight: FontWeight.w600))),
          ]),
        ),
        const Divider(),
        for (final a in actions)
          ListTile(
            minTileHeight: 54,
            contentPadding: const EdgeInsets.symmetric(horizontal: 28),
            leading: Icon(a.icon, color: a.fg),
            title: Text(a.menuLabel, style: TextStyle(fontSize: 16, color: a.fg == C.red ? C.red : C.text)),
            onTap: () => Navigator.pop(c, a),
          ),
        const SizedBox(height: 6),
      ]),
    ),
  );
  a?.onTap();
}

class AddButton extends StatelessWidget {
  final String label;
  final VoidCallback onTap;

  /// Фақат «+» (номи босиб турганда чиқади)
  final bool compact;
  const AddButton(this.label, this.onTap, {super.key, this.compact = false});
  @override
  Widget build(BuildContext context) => compact
      ? Tooltip(
          message: label,
          child: FilledButton(style: FilledButton.styleFrom(minimumSize: const Size(56, 48), padding: EdgeInsets.zero), onPressed: onTap, child: const Icon(Icons.add, size: 26)),
        )
      : FilledButton.icon(onPressed: onTap, icon: const Icon(Icons.add), label: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis));
}

/// Меню қатори: белги, номи ва қисқа изоҳи
class MenuRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? sub;
  final VoidCallback onTap;
  final Color color;
  const MenuRow(this.icon, this.title, this.sub, this.onTap, {super.key, this.color = C.brand});
  @override
  Widget build(BuildContext context) => Material(
        color: Colors.white,
        child: ListTile(
          minTileHeight: sub == null ? 54 : 62,
          contentPadding: const EdgeInsets.symmetric(horizontal: 16),
          shape: const Border(bottom: BorderSide(color: Color(0xFFEEF1F4))),
          leading: Icon(icon, color: color),
          title: Text(title, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: color == C.red ? C.red : C.text)),
          subtitle: sub == null ? null : Text(sub!, style: const TextStyle(color: C.muted, fontSize: 13.5)),
          onTap: onTap,
        ),
      );
}

/// Саҳифа ичидаги бўлимларни алмаштириш
class Tabs extends StatelessWidget {
  final List<String> labels;
  final int value;
  final ValueChanged<int> onChanged;
  const Tabs(this.labels, this.value, this.onChanged, {super.key});
  @override
  Widget build(BuildContext context) => SegmentedButton<int>(
        showSelectedIcon: false,
        style: SegmentedButton.styleFrom(backgroundColor: Colors.white, foregroundColor: C.muted, selectedBackgroundColor: C.brandSoft, selectedForegroundColor: C.brand, side: const BorderSide(color: C.line), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)), minimumSize: const Size(0, 44)),
        segments: [for (var i = 0; i < labels.length; i++) ButtonSegment(value: i, label: FittedBox(child: Text(labels[i])))],
        selected: {value},
        onSelectionChanged: (v) => onChanged(v.first),
      );
}

/// Сарлавҳа ва унинг остидаги кичик изоҳ
class BarTitle extends StatelessWidget {
  final String title;
  final String? sub;
  const BarTitle(this.title, this.sub, {super.key});
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
        Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
        if ((sub ?? '').isNotEmpty) Text(sub!, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, color: C.muted, fontWeight: FontWeight.w400)),
      ]);
}

/// «Номи — қиймати» рўйхати (чорвадор, осеменатор маълумотлари)
class InfoPanel extends StatelessWidget {
  final List<(String, Object?)> rows;
  final String? photo;
  final VoidCallback? onEdit;
  final Object? phone;
  const InfoPanel({super.key, required this.rows, this.photo, this.onEdit, this.phone});
  @override
  Widget build(BuildContext context) {
    final shown = rows.where((r) => '${r.$2 ?? ''}'.trim().isNotEmpty).toList();
    final hasPhone = '${phone ?? ''}'.trim().isNotEmpty;
    return Panel(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (photo != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Align(alignment: Alignment.centerLeft, child: Photo(photo, width: 96, height: 96))),
        for (final (label, value) in shown)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(width: 124, child: Text(label, style: const TextStyle(color: C.muted, fontSize: 13.5))),
              Expanded(child: Text('$value', style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 14.5))),
            ]),
          ),
        if (hasPhone || (onEdit != null && Session.I.canEdit))
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(children: [
              if (hasPhone) Expanded(child: OutlinedButton.icon(onPressed: () => callPhone(phone), icon: const Icon(Icons.call_outlined, size: 19), label: const FittedBox(child: Text('Қўнғироқ')))),
              if (hasPhone && onEdit != null && Session.I.canEdit) const SizedBox(width: 10),
              if (onEdit != null && Session.I.canEdit) Expanded(child: OutlinedButton.icon(onPressed: onEdit, icon: const Icon(Icons.edit_outlined, size: 19), label: const FittedBox(child: Text('Таҳрирлаш')))),
            ]),
          ),
      ]),
    );
  }
}

/// Чорвадор/осеменаторни исм, телефон ёки паспорт бўйича қидириш
class PersonSearchPage extends StatefulWidget {
  final String endpoint, hint;
  final void Function(BuildContext context, Rec person) onPick;
  const PersonSearchPage({super.key, required this.endpoint, required this.hint, required this.onPick});
  @override
  State<PersonSearchPage> createState() => _PersonSearchPageState();
}

class _PersonSearchPageState extends State<PersonSearchPage> {
  String q = '';
  List<Rec>? rows;
  String? error;
  int _seq = 0;

  Future<void> _search(String v) async {
    final n = ++_seq;
    setState(() {
      q = v;
      rows = null;
      error = null;
    });
    if (v.length < 2) return;
    try {
      final r = await apiList(path(widget.endpoint, {'search': v}));
      if (mounted && n == _seq) setState(() => rows = r.take(50).toList());
    } on ApiError catch (e) {
      if (mounted && n == _seq) setState(() => error = e.message);
    }
  }

  @override
  Widget build(BuildContext context) => SectionPage(
        title: 'Қидириш',
        search: SearchField(hint: widget.hint, onChanged: _search, autofocus: true),
        body: SizedBox.expand(
            child: q.length < 2
                ? const SingleChildScrollView(child: Message('Камида 2 та ҳарф ёки рақам ёзинг', icon: Icons.person_search_outlined))
                : error != null
                    ? SingleChildScrollView(child: Message(error!, icon: Icons.cloud_off_outlined, onRetry: () => _search(q)))
                    : rows == null
                        ? const SingleChildScrollView(padding: EdgeInsets.all(12), child: Skeleton(count: 3))
                        : rows!.isEmpty
                            ? const SingleChildScrollView(child: Message('Топилмади'))
                            : ListView.separated(
                                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                                padding: const EdgeInsets.all(12),
                                itemCount: rows!.length,
                                separatorBuilder: (_, _) => const SizedBox(height: 8),
                                itemBuilder: (c, i) {
                                  final p = rows![i];
                                  return Panel(
                                    onTap: () => widget.onPick(context, p),
                                    child: Row(children: [
                                      Expanded(
                                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                                          Text('${p['full_name']}', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15.5)),
                                          const SizedBox(height: 3),
                                          Text(joinText([p['region_name'], p['district_name'], p['mahalla'], p['phone']], ' · '), style: const TextStyle(color: C.muted, fontSize: 13)),
                                        ]),
                                      ),
                                      const Icon(Icons.chevron_right, color: Color(0xFFA9B5BF)),
                                    ]),
                                  );
                                }),
        ),
      );
}
