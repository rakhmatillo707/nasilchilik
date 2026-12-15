import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/theme.dart';

/* Ариза ташлаш: исм ва телефон → SMS код → юборилди (сервери: backend/src/applications.js, сайтда: Apply.jsx).
   SMS хизмати уланмаган бўлса (sms=false), код сўралмайди: администратор рақамга ўзи қўнғироқ қилади */
const _codeLen = 6, _resendSec = 60;

/// '901234567' → '90 123 45 67'
String fmtPhone(String d) {
  String part(int a, int b) => d.length > a ? d.substring(a, d.length < b ? d.length : b) : '';
  return joinText([part(0, 2), part(2, 5), part(5, 7), part(7, 9)], ' ');
}

/// +998 билан қўйилган рақам ҳам қабул қилинади
String cleanPhone(String s) {
  var d = s.replaceAll(RegExp(r'\D'), '');
  if (d.length >= 12 && d.startsWith('998')) d = d.substring(3);
  return d.length > 9 ? d.substring(0, 9) : d;
}

final _phoneInput = TextInputFormatter.withFunction((old, v) {
  final text = fmtPhone(cleanPhone(v.text));
  if (text == v.text) return v;
  // ўртасини тўғрилаётганда курсор охирига сакрамасин
  final end = v.selection.end;
  final at = end < 0 || end >= v.text.length ? text.length : fmtPhone(cleanPhone(v.text.substring(0, end))).length;
  return TextEditingValue(text: text, selection: TextSelection.collapsed(offset: at > text.length ? text.length : at));
});

class ErrorNote extends StatelessWidget {
  final String text;
  const ErrorNote(this.text, {super.key});
  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        child: Container(
          margin: const EdgeInsets.only(top: 14),
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: C.redSoft, borderRadius: BorderRadius.circular(12)),
          child: Text(text, style: const TextStyle(color: Color(0xFF8F2B24), fontWeight: FontWeight.w500)),
        ),
      );
}

class BusyButton extends StatelessWidget {
  final String label;
  final bool busy;
  final VoidCallback onPressed;
  const BusyButton(this.label, {super.key, required this.busy, required this.onPressed});
  @override
  Widget build(BuildContext context) => FilledButton(onPressed: busy ? null : onPressed, child: busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4)) : Text(label));
}

enum _Step { form, code, done }

class ApplyForm extends StatefulWidget {
  final VoidCallback onLogin;
  const ApplyForm({super.key, required this.onLogin});
  @override
  State<ApplyForm> createState() => _ApplyFormState();
}

class _ApplyFormState extends State<ApplyForm> {
  final name = TextEditingController(), phone = TextEditingController(), code = TextEditingController();
  bool? sms; // null — сервердан ҳали билинмаган
  _Step step = _Step.form;
  bool busy = false;
  String? error, testCode;
  String sentTo = '';
  DateTime? sentAt;
  Timer? tick;

  String get digits => cleanPhone(phone.text);
  int get wait => sentAt == null ? 0 : (_resendSec - DateTime.now().difference(sentAt!).inSeconds).clamp(0, _resendSec);

  @override
  void initState() {
    super.initState();
    _info().then<void>((_) {}, onError: (_) {}); // алоқа бўлмаса, юборишда қайта сўралади
  }

  @override
  void dispose() {
    tick?.cancel();
    name.dispose();
    phone.dispose();
    code.dispose();
    super.dispose();
  }

  Future<bool> _info() async {
    final r = await apiRec('/apply');
    if (r['enabled'] != true) throw const ApiError('Ариза қабул қилиш ҳозир ёқилмаган');
    if (mounted) setState(() => sms = r['sms'] == true);
    return r['sms'] == true;
  }

  Future<void> _run(Future<void> Function() action) async {
    if (busy) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      busy = true;
      error = null;
    });
    try {
      await action();
    } on ApiError catch (e) {
      error = e.message;
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _sendCode() async {
    final to = digits;
    final r = await api('/apply/code', method: 'POST', body: {'phone': to}) as Rec;
    if (!mounted) return;
    code.clear();
    testCode = r['test_code'] as String?;
    sentTo = to;
    sentAt = DateTime.now();
    step = _Step.code;
    tick?.cancel();
    tick = Timer.periodic(const Duration(seconds: 1), (t) {
      if (wait == 0) t.cancel();
      if (mounted) setState(() {});
    });
  }

  Future<void> _apply() async {
    await api('/apply', method: 'POST', body: {'phone': digits, 'full_name': name.text.trim(), if (step == _Step.code) 'code': code.text});
    step = _Step.done;
    tick?.cancel();
  }

  void _submit() => _run(() async {
        if (step == _Step.code) {
          if (code.text.length != _codeLen) throw const ApiError('SMS\'даги $_codeLen та рақамни киритинг');
          return _apply();
        }
        if (name.text.trim().length < 3) throw const ApiError('Исм ва фамилиянгизни киритинг');
        if (digits.length != 9) throw const ApiError('Телефон рақамини тўлиқ киритинг, масалан: 90 123 45 67');
        if (!await _info()) return _apply();
        // рақам ўзгармаган ва код яқинда кетган — янгисини сўрамаймиз
        if (sentTo == digits && wait > 0) {
          step = _Step.code;
          return;
        }
        await _sendCode();
      });

  void _again() {
    name.clear();
    phone.clear();
    code.clear();
    setState(() {
      step = _Step.form;
      sentTo = '';
      sentAt = null;
    });
    widget.onLogin();
  }

  static const _muted = TextStyle(color: C.muted, fontSize: 14.5, height: 1.45);
  static const _strong = TextStyle(color: C.text, fontWeight: FontWeight.w600);

  @override
  Widget build(BuildContext context) {
    final number = TextSpan(text: '+998 ${fmtPhone(digits)}'.replaceAll(' ', '\u00A0'), style: _strong); // рақам қаторга бўлинмайди
    if (step == _Step.done) {
      return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const SizedBox(height: 4),
        const Center(child: CircleAvatar(radius: 28, backgroundColor: Color(0xFFEAF6EF), child: Icon(Icons.check_rounded, color: Color(0xFF2F8F5B), size: 34))),
        const SizedBox(height: 14),
        const Text('Аризангиз юборилди', textAlign: TextAlign.center, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Text.rich(
          TextSpan(children: [
            TextSpan(text: sms == true ? 'Администратор кўриб чиққач, ' : 'Администратор '),
            number,
            TextSpan(text: sms == true ? ' рақамига логин ва парол SMS орқали келади.' : ' рақамига қўнғироқ қилиб, логин ва паролингизни айтади.'),
          ]),
          textAlign: TextAlign.center,
          style: _muted,
        ),
        const SizedBox(height: 20),
        FilledButton(onPressed: _again, child: const Text('Кириш ойнасига қайтиш')),
      ]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (step == _Step.form) ...[
        Text(sms == true ? 'Рақамингизга тасдиқлаш коди юборилади.' : 'Администратор сизга шу рақамга қўнғироқ қилади.', style: _muted),
        const SizedBox(height: 16),
        TextField(
          key: const ValueKey('name'),
          controller: name,
          textCapitalization: TextCapitalization.words,
          autofillHints: const [AutofillHints.name],
          textInputAction: TextInputAction.next,
          inputFormatters: [LengthLimitingTextInputFormatter(100)],
          decoration: const InputDecoration(labelText: 'Исм ва фамилия', prefixIcon: Icon(Icons.person_outline)),
        ),
        const SizedBox(height: 14),
        TextField(
          key: const ValueKey('phone'),
          controller: phone,
          keyboardType: TextInputType.phone,
          autofillHints: const [AutofillHints.telephoneNumber],
          textInputAction: TextInputAction.done,
          inputFormatters: [_phoneInput],
          onSubmitted: (_) => _submit(),
          decoration: const InputDecoration(labelText: 'Телефон рақами', floatingLabelBehavior: FloatingLabelBehavior.always, hintText: '90 123 45 67', prefixText: '+998 ', prefixIcon: Icon(Icons.call_outlined)),
        ),
      ] else ...[
        Text.rich(TextSpan(children: [number, const TextSpan(text: ' рақамига SMS код юборилди.')]), style: _muted),
        Align(
          alignment: Alignment.centerLeft,
          child: TextButton(
            style: TextButton.styleFrom(padding: EdgeInsets.zero),
            onPressed: busy
                ? null
                : () => setState(() {
                      error = null;
                      step = _Step.form;
                    }),
            child: const Text('Рақамни ўзгартириш'),
          ),
        ),
        if (testCode != null) Padding(padding: const EdgeInsets.only(bottom: 14), child: Text('Синов режими: SMS кетмайди. Код: $testCode', style: const TextStyle(color: Color(0xFF7A5210)))),
        TextField(
          key: const ValueKey('code'),
          controller: code,
          autofocus: true,
          keyboardType: TextInputType.number,
          autofillHints: const [AutofillHints.oneTimeCode],
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w600, letterSpacing: 8),
          inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(_codeLen)],
          onSubmitted: (_) => _submit(),
          decoration: const InputDecoration(labelText: 'SMS\'даги код'),
        ),
      ],
      if (error != null) ErrorNote(error!),
      const SizedBox(height: 18),
      BusyButton(step == _Step.form && sms == true ? 'SMS код олиш' : 'Аризани юбориш', busy: busy, onPressed: _submit),
      if (step == _Step.code)
        wait > 0
            ? Padding(padding: const EdgeInsets.only(top: 14), child: Text('Код келмадими? $wait сониядан кейин қайта юбориш мумкин', textAlign: TextAlign.center, style: _muted.copyWith(fontSize: 13)))
            : TextButton(onPressed: busy ? null : () => _run(_sendCode), child: const Text('Кодни қайта юбориш')),
    ]);
  }
}
