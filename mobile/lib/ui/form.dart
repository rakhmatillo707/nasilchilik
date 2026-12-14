import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';

import '../api.dart';
import 'pickers.dart';
import 'theme.dart';
import 'widgets.dart';

enum T { text, area, integer, decimal, phone, password, date, year, select, region, district, breed, combo, photo }

/// Форма майдони
class F {
  final String name, label;
  final T type;
  final bool required, disabled;
  final List<Opt> options;

  /// Сервердан юкланадиган танлов рўйхати
  final Future<List<Opt>> Function()? load;

  /// Ўзгарса, рўйхат қайта юкланади
  final Object? loadKey;
  final String? hint, placeholder;
  final RegExp? pattern;
  const F(this.name, this.label, {this.type = T.text, this.required = false, this.disabled = false, this.options = const [], this.load, this.loadKey, this.hint, this.placeholder, this.pattern});
}

final passportRe = RegExp(r'^[A-Za-zА-Яа-я]{2}\s?\d{7}$');
/// Паспорт: аввал 2 та ҳарф, кейин фақат 7 та рақам
String cleanPassport(String s) {
  final m = RegExp(r'^\d*([A-Za-zА-Яа-я]{0,2})(.*)$').firstMatch(s.replaceAll(RegExp(r'[^A-Za-zА-Яа-я\d]'), ''))!;
  final digits = m[1]!.length == 2 ? m[2]!.replaceAll(RegExp(r'\D'), '') : '';
  return m[1]!.toUpperCase() + (digits.length > 7 ? digits.substring(0, 7) : digits);
}

final _passportInput = TextInputFormatter.withFunction((old, v) {
  final s = cleanPassport(v.text);
  // ўртасини тўғрилаётганда курсор охирига сакрамасин
  final at = v.selection.end < 0 ? s.length : cleanPassport(v.text.substring(0, v.selection.end)).length;
  return s == v.text ? v : TextEditingValue(text: s, selection: TextSelection.collapsed(offset: at > s.length ? s.length : at));
});

final pinflRe = RegExp(r'^\d{14}$');

typedef SetField = void Function(String name, Object? value);

bool _blank(Object? v) => v == null || '$v'.trim().isEmpty;

/// Майдондаги хато матни ёки null
String? fieldError(F f, Object? v) {
  if (f.disabled) return null;
  if (_blank(v)) return f.required ? 'Тўлдирилиши шарт' : null;
  final s = '$v'.trim();
  if (f.pattern != null && !f.pattern!.hasMatch(s)) return 'Нотўғри киритилган${f.hint == null ? '' : ' — ${f.hint}'}';
  if (f.type == T.integer && int.tryParse(s) == null) return 'Бутун сон киритинг';
  if (f.type == T.decimal && num.tryParse(s.replaceAll(' ', '').replaceAll(',', '.')) == null) return 'Сон киритинг';
  return null;
}

/* ---------- битта майдон ---------- */

class FieldView extends StatelessWidget {
  final F f;
  final Rec all;
  final SetField set;
  final String? error;
  const FieldView({super.key, required this.f, required this.all, required this.set, this.error});

  Object? get value => all[f.name];

  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Padding(
          padding: const EdgeInsets.only(left: 2, bottom: 5),
          child: Text.rich(TextSpan(text: f.label, children: [if (f.required) const TextSpan(text: ' *', style: TextStyle(color: C.red))]), style: const TextStyle(fontSize: 13.5, color: C.muted)),
        ),
        _control(),
      ]);

  Widget _control() {
    switch (f.type) {
      case T.region:
        return SelectBox(
          f: f,
          value: value,
          error: error,
          load: () async => recs(await Refs.regions(), (r) => '${r['name']}'),
          onChanged: (v) {
            set(f.name, v);
            set('district_id', null);
          },
        );
      case T.district:
        final region = all['region_id'];
        return SelectBox(
          key: ValueKey('district$region'),
          f: f,
          value: value,
          error: error,
          load: () async => recs(await Refs.districts(region), (r) => '${r['name']}'),
          noneText: _blank(region) ? 'Аввал вилоятни танланг' : 'Рўйхат бўш',
          onChanged: (v) => set(f.name, v),
        );
      case T.breed:
        final sp = all['species'];
        return SelectBox(
          key: ValueKey('breed$sp'),
          f: f,
          value: value,
          error: error,
          load: () async => recs(activeBreeds(await Refs.breeds(sp), value), (r) => '${r['name_cyr']}'),
          onChanged: (v) => set(f.name, v),
        );
      case T.select:
        return SelectBox(key: ValueKey('${f.name}${f.loadKey}'), f: f, value: value, error: error, load: f.load, onChanged: (v) {
          set(f.name, v);
          // бошқа турдаги чорванинг зоти қолиб кетмасин
          if (f.name == 'species' && v != value && all.containsKey('breed_id')) set('breed_id', null);
        });
      case T.date:
        return Builder(
          builder: (c) => _TapBox(
            text: fmtDate(value),
            placeholder: f.placeholder ?? 'кк.оо.йййй',
            hint: f.hint,
            error: error,
            icon: Icons.calendar_today_outlined,
            onTap: () async {
              final p = await pickDate(c, title: f.label, value: value as String?, clearable: !f.required);
              if (p != null) set(f.name, p.value);
            },
          ),
        );
      case T.year:
        return Builder(
          builder: (c) => _TapBox(
            text: _blank(value) ? '' : '$value',
            placeholder: 'йилни танланг',
            hint: f.hint,
            error: error,
            icon: Icons.calendar_today_outlined,
            onTap: () async {
              final p = await pickYear(c, title: f.label, value: int.tryParse('${value ?? ''}'), clearable: !f.required);
              if (p != null) set(f.name, p.value);
            },
          ),
        );
      case T.photo:
        return PhotoField(value: value as String?, onChanged: (v) => set(f.name, v));
      default:
        return _TextBox(f: f, value: value, error: error, onChanged: (v) => set(f.name, v));
    }
  }
}

class _TapBox extends StatelessWidget {
  final String text, placeholder;
  final String? hint, error;
  final IconData icon;
  final VoidCallback? onTap;
  const _TapBox({required this.text, required this.placeholder, this.hint, this.error, required this.icon, required this.onTap});
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(12),
          child: InputDecorator(
            decoration: InputDecoration(helperText: hint, errorText: error, enabled: onTap != null, suffixIcon: Icon(icon, size: 21, color: C.muted)),
            child: Text(text.isEmpty ? placeholder : text, maxLines: 2, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 16, color: text.isEmpty ? const Color(0xFF8A96A3) : C.text)),
          ),
        ),
      );
}

/// Рўйхатдан танланадиган майдон; рўйхат тайёр ёки сервердан юкланади
class SelectBox extends StatefulWidget {
  final F f;
  final Object? value;
  final String? error;
  final String noneText;
  final Future<List<Opt>> Function()? load;
  final ValueChanged<Object?> onChanged;
  const SelectBox({super.key, required this.f, required this.value, required this.onChanged, this.load, this.error, this.noneText = 'Рўйхат бўш'});
  @override
  State<SelectBox> createState() => _SelectBoxState();
}

class _SelectBoxState extends State<SelectBox> {
  List<Opt>? loaded;

  List<Opt> get options => widget.load == null ? widget.f.options : loaded ?? const [];

  @override
  void initState() {
    super.initState();
    if (widget.load != null) _load().catchError((_) {});
  }

  Future<void> _load() async {
    final r = await widget.load!();
    if (mounted) setState(() => loaded = r);
  }

  Future<void> _open() async {
    if (widget.load != null && loaded == null) {
      try {
        await _load();
      } on ApiError catch (e) {
        return toast(e.message, error: true);
      }
      if (!mounted) return;
    }
    final p = await pickOption(context, title: widget.f.label, options: options, value: widget.value, emptyLabel: widget.f.required ? null : '— танланмаган —', noneText: widget.noneText);
    if (p != null) widget.onChanged(p.value);
  }

  @override
  Widget build(BuildContext context) {
    final v = widget.value;
    final hit = _blank(v) ? null : options.where((o) => '${o.value}' == '$v').firstOrNull;
    final text = _blank(v) ? '' : hit?.label ?? (widget.load == null ? '$v' : (loaded == null ? '…' : '—'));
    return _TapBox(text: text, placeholder: widget.f.placeholder ?? 'танланг…', hint: widget.f.hint, error: widget.error, icon: Icons.expand_more, onTap: widget.f.disabled ? null : _open);
  }
}

class _TextBox extends StatefulWidget {
  final F f;
  final Object? value;
  final String? error;
  final ValueChanged<String> onChanged;
  const _TextBox({required this.f, required this.value, required this.error, required this.onChanged});
  @override
  State<_TextBox> createState() => _TextBoxState();
}

class _TextBoxState extends State<_TextBox> {
  late final _c = TextEditingController(text: _show(widget.value));
  bool hidden = true;

  static String _show(Object? v) => v == null ? '' : (v is double && v == v.roundToDouble() ? v.toStringAsFixed(0) : '$v');

  @override
  void didUpdateWidget(_TextBox old) {
    super.didUpdateWidget(old);
    final v = _show(widget.value);
    if (v != _c.text) _c.text = v; // қиймат ташқаридан ўзгарди (масалан, она чорва рўйхатдан танланди)
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  Future<void> _pickFromList() async {
    try {
      final o = await widget.f.load!();
      if (!mounted) return;
      final p = await pickOption(context, title: widget.f.label, options: o, value: _c.text, noneText: 'Ҳали киритилмаган. Майдонга ёзинг');
      if (p?.value != null) widget.onChanged('${p!.value}');
    } on ApiError catch (e) {
      toast(e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final f = widget.f;
    final password = f.type == T.password;
    final area = f.type == T.area;
    return TextField(
      controller: _c,
      enabled: !f.disabled,
      onChanged: widget.onChanged,
      obscureText: password && hidden,
      autocorrect: !password,
      enableSuggestions: !password,
      minLines: area ? 3 : 1,
      maxLines: area ? 6 : 1,
      textInputAction: area ? TextInputAction.newline : TextInputAction.next,
      textCapitalization: f.name == 'full_name' ? TextCapitalization.words : (f.name == 'passport' ? TextCapitalization.characters : TextCapitalization.none),
      keyboardType: switch (f.type) {
        T.integer => TextInputType.number,
        T.decimal => const TextInputType.numberWithOptions(decimal: true),
        T.phone => TextInputType.phone,
        T.area => TextInputType.multiline,
        _ => TextInputType.text,
      },
      inputFormatters: [
        if (f.type == T.integer) FilteringTextInputFormatter.digitsOnly,
        if (f.name == 'passport') _passportInput,
        if (f.name == 'pinfl') LengthLimitingTextInputFormatter(14),
        if (f.type == T.phone) FilteringTextInputFormatter.allow(RegExp(r'[\d+\s()-]')),
        if (f.name == 'location') FilteringTextInputFormatter.allow(RegExp(r'[\d.,\s-]')),
        if (f.type == T.decimal) FilteringTextInputFormatter.allow(RegExp(r'[\d.,]'))],
      decoration: InputDecoration(
        hintText: f.placeholder,
        helperText: f.hint,
        errorText: widget.error,
        suffixIcon: password
            ? IconButton(tooltip: hidden ? 'Кўрсатиш' : 'Яшириш', icon: Icon(hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined), onPressed: () => setState(() => hidden = !hidden))
            : f.type == T.combo
                ? IconButton(tooltip: 'Рўйхатдан танлаш', icon: const Icon(Icons.expand_more), onPressed: _pickFromList)
                : null,
      ),
    );
  }
}

/// Камера ёки галереядан расм олади: data:image/... сатри ёки null (бекор қилинса)
Future<String?> pickPhoto(BuildContext context, {double max = 900, VoidCallback? onStart}) async {
  final p = await pickOption(context, title: 'Расм', options: const [Opt('camera', 'Камерада суратга олиш'), Opt('gallery', 'Галереядан танлаш')]);
  if (p == null) return null;
  onStart?.call();
  try {
    // катта расм кичрайтириб сақланади
    final x = await ImagePicker().pickImage(source: p.value == 'camera' ? ImageSource.camera : ImageSource.gallery, maxWidth: max, maxHeight: max, imageQuality: 82);
    if (x == null) return null;
    final b = await x.readAsBytes();
    final png = b.length > 3 && b[0] == 0x89 && b[1] == 0x50;
    return 'data:image/${png ? 'png' : 'jpeg'};base64,${base64Encode(b)}';
  } on PlatformException catch (e) {
    toast(e.code.contains('denied') ? 'Камера ёки галереяга рухсат берилмаган. Телефон созламаларидан рухсат беринг' : 'Расмни очиб бўлмади', error: true);
  } catch (_) {
    toast('Расмни очиб бўлмади', error: true);
  }
  return null;
}

class PhotoField extends StatefulWidget {
  final String? value;
  final ValueChanged<String?> onChanged;
  const PhotoField({super.key, required this.value, required this.onChanged});
  @override
  State<PhotoField> createState() => _PhotoFieldState();
}

class _PhotoFieldState extends State<PhotoField> {
  bool busy = false;

  Future<void> _pick() async {
    final x = await pickPhoto(context, onStart: () => setState(() => busy = true));
    if (x != null) widget.onChanged(x);
    if (mounted) setState(() => busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final has = widget.value != null;
    return Panel(
      onTap: busy ? null : _pick,
      padding: const EdgeInsets.all(8),
      child: Row(children: [
        if (has)
          Photo(widget.value, width: 72, height: 56, radius: 9, zoom: false)
        else
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(color: C.brandSoft, borderRadius: BorderRadius.circular(9)),
            child: busy ? const Padding(padding: EdgeInsets.all(17), child: CircularProgressIndicator(strokeWidth: 2.4)) : const Icon(Icons.photo_camera_outlined, color: C.brand),
          ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(has ? 'Бошқасини танлаш' : 'Расм танлаш', style: const TextStyle(fontWeight: FontWeight.w600)),
            Text(has ? 'расм юкланди' : 'камера ёки галереядан', style: const TextStyle(color: C.muted, fontSize: 12.5)),
          ]),
        ),
        if (has) IconButton(tooltip: 'Расмни ўчириш', onPressed: () => widget.onChanged(null), icon: const Icon(Icons.delete_outline, color: C.red)),
      ]),
    );
  }
}

/* ---------- форма ичидаги бўлимлар ---------- */

/// Бир нечта майдон (ичма-ич объектлар учун: онаси, отаси, насл маълумоти)
class FieldGroup extends StatelessWidget {
  final List<F?> fields;
  final Rec value;
  final ValueChanged<Rec> onChanged;
  const FieldGroup({super.key, required this.fields, required this.value, required this.onChanged});
  @override
  Widget build(BuildContext context) {
    var cur = value; // бир босишда икки майдон ўзгарса, иккинчиси биринчисини йўқотмасин
    return Column(children: [
      for (final f in fields.nonNulls)
        Padding(
          key: ValueKey(f.name),
          padding: const EdgeInsets.only(bottom: 12),
          child: FieldView(f: f, all: value, set: (k, v) => onChanged(cur = {...cur, k: v})),
        ),
    ]);
  }
}

class Section extends StatelessWidget {
  final String title;
  final List<Widget> children;
  const Section({super.key, required this.title, required this.children});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 14),
        child: Panel(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
            const SizedBox(height: 10),
            ...children,
          ]),
        ),
      );
}

/// Қатор қўшиб бориладиган рўйхат (бузоқлар, буюртма таркиби, хизмат ҳудудлари)
class RowsEditor extends StatelessWidget {
  final String title, addLabel;
  final List<Rec> rows;
  final List<F> fields;
  final Rec Function() blank;
  final ValueChanged<List<Rec>> onChanged;
  final Widget Function(Rec row)? footer;
  final Widget? total;
  const RowsEditor({super.key, required this.title, required this.addLabel, required this.rows, required this.fields, required this.blank, required this.onChanged, this.footer, this.total});

  @override
  Widget build(BuildContext context) => Section(title: title, children: [
        for (var i = 0; i < rows.length; i++)
          Container(
            // ўчирилганда кейинги қатор майдонлари аралашиб кетмаслиги учун
            key: ObjectKey(rows[i]['_k'] ?? i),
            margin: const EdgeInsets.only(bottom: 10),
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 0),
            decoration: BoxDecoration(color: const Color(0xFFFAFBFC), border: Border.all(color: C.line), borderRadius: BorderRadius.circular(12)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Text('${i + 1}-қатор', style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: C.brand)),
                const Spacer(),
                IconButton(tooltip: 'Қаторни ўчириш', onPressed: () => onChanged([...rows]..removeAt(i)), icon: const Icon(Icons.delete_outline, color: C.red)),
              ]),
              FieldGroup(fields: fields, value: rows[i], onChanged: (r) => onChanged([...rows]..[i] = r)),
              if (footer != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: footer!(rows[i])),
            ]),
          ),
        OutlinedButton.icon(onPressed: () => onChanged([...rows, {...blank(), '_k': UniqueKey()}]), icon: const Icon(Icons.add), label: Text(addLabel)),
        if (total != null) Padding(padding: const EdgeInsets.only(top: 12), child: total),
      ]);

  /// Сервердан келган қаторларга калит беради
  static List<Rec> keyed(Object? rows) => [for (final r in (rows as List? ?? const [])) {...(r as Map).cast<String, dynamic>(), '_k': UniqueKey()}];

  /// Юборишдан олдин калитларни олиб ташлайди
  static List<Rec> clean(Object? rows) => [for (final r in (rows as List? ?? const [])) {...(r as Map).cast<String, dynamic>()}..remove('_k')];
}

/* ---------- форма саҳифаси ---------- */

/// Қўшиш/таҳрирлаш саҳифаси. Сақланса ёзувни қайтаради.
class FormPage extends StatefulWidget {
  final String title;
  final Rec initial;
  final List<F?> Function(Rec s) fields;
  final Future<Object?> Function(Rec s) save;
  final List<Widget> Function(Rec s, SetField set)? extra;
  final List<Widget> top;
  final String? doneText;
  const FormPage({super.key, required this.title, required this.fields, required this.save, this.initial = const {}, this.extra, this.top = const [], this.doneText});
  @override
  State<FormPage> createState() => _FormPageState();
}

class _FormPageState extends State<FormPage> {
  late Rec s = {...widget.initial};
  final _scroll = ScrollController();
  final Map<String, GlobalKey> _keys = {};
  bool dirty = false, saving = false, tried = false;
  String? error;

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  void _set(String k, Object? v) => setState(() {
        dirty = true;
        s = {...s, k: v};
      });

  Iterable<F> get _fields => widget.fields(s).nonNulls;

  Future<void> _save() async {
    if (saving) return;
    FocusManager.instance.primaryFocus?.unfocus();
    final bad = _fields.where((f) => fieldError(f, s[f.name]) != null).firstOrNull;
    if (bad != null) {
      setState(() {
        tried = true;
        error = null;
      });
      HapticFeedback.heavyImpact();
      final c = _keys[bad.name]?.currentContext;
      if (c != null) Scrollable.ensureVisible(c, alignment: .2, duration: const Duration(milliseconds: 300));
      return;
    }
    setState(() {
      saving = true;
      error = null;
    });
    try {
      final body = {...s};
      for (final f in _fields) {
        final v = body[f.name];
        if (v is String && f.type == T.decimal) body[f.name] = v.replaceAll(' ', '').replaceAll(',', '.');
        if (v is String && f.type != T.password && f.type != T.decimal && f.type != T.photo) body[f.name] = v.trim();
      }
      final r = await widget.save(body);
      HapticFeedback.lightImpact();
      toast(widget.doneText ?? (s['id'] == null ? 'Қўшилди' : 'Сақланди'));
      if (mounted) Navigator.pop(context, r ?? true);
    } on ApiError catch (e) {
      if (!mounted) return;
      setState(() {
        saving = false;
        error = e.message;
      });
      _scroll.animateTo(0, duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
    }
  }

  Future<void> _leave() async {
    if (saving) return;
    final yes = await ask(context, title: 'Сақламай чиқасизми?', text: 'Киритилган маълумотлар сақланмайди.', ok: 'Чиқиш', cancel: 'Давом этиш', danger: true, icon: Icons.warning_amber_outlined);
    if (yes && mounted) Navigator.pop(context);
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: !dirty && !saving,
        onPopInvokedWithResult: (did, _) => did ? null : _leave(),
        child: Scaffold(
          appBar: AppBar(leading: IconButton(tooltip: 'Ёпиш', icon: const Icon(Icons.close), onPressed: () => Navigator.maybePop(context)), title: Text(widget.title)),
          body: Column(children: [
            Expanded(
              child: SingleChildScrollView(
                controller: _scroll,
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                padding: const EdgeInsets.all(14),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 640),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      if (error != null)
                        Container(
                          margin: const EdgeInsets.only(bottom: 14),
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(color: C.redSoft, borderRadius: BorderRadius.circular(12)),
                          child: Row(children: [const Icon(Icons.error_outline, color: C.red), const SizedBox(width: 10), Expanded(child: Text(error!, style: const TextStyle(color: Color(0xFF8F2B24), fontWeight: FontWeight.w500)))]),
                        ),
                      ...widget.top,
                      for (final f in _fields)
                        Padding(
                          key: _keys[f.name] ??= GlobalKey(),
                          padding: const EdgeInsets.only(bottom: 14),
                          child: FieldView(f: f, all: s, set: _set, error: tried ? fieldError(f, s[f.name]) : null),
                        ),
                      ...?widget.extra?.call(s, _set),
                    ]),
                  ),
                ),
              ),
            ),
            DecoratedBox(
              decoration: const BoxDecoration(color: Colors.white, border: Border(top: BorderSide(color: C.line))),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(14, 10, 14, 10),
                  child: Row(children: [
                    Expanded(child: OutlinedButton(onPressed: saving ? null : () => Navigator.maybePop(context), child: const Text('Чиқиш'))),
                    const SizedBox(width: 10),
                    Expanded(
                      flex: 2,
                      child: FilledButton(
                        onPressed: saving ? null : _save,
                        child: saving ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4)) : const Text('Сақлаш'),
                      ),
                    ),
                  ]),
                ),
              ),
            ),
          ]),
        ),
      );
}
