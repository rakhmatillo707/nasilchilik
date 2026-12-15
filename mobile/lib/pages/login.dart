import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/theme.dart';
import 'apply.dart';
import 'login_intro.dart';

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});
  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final server = TextEditingController(text: Session.I.server);
  final user = TextEditingController(), pass = TextEditingController();
  late bool editServer = Session.I.server.isEmpty;
  bool busy = false, hidden = true, applying = false;
  String? error = Session.I.notice;

  @override
  void dispose() {
    server.dispose();
    user.dispose();
    pass.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (busy) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      busy = true;
      error = null;
    });
    try {
      final url = normalizeServer(server.text);
      if (user.text.trim().isEmpty || pass.text.isEmpty) throw const ApiError('Логин ва паролни киритинг');
      if (url != Session.I.server) {
        // парол юборишдан олдин бу ростдан ҳам шу дастур сервери эканини текширамиз
        final h = await api('/health', server: url);
        if (h is! Map || h['ok'] != true) throw const ApiError('Бу манзилда «Насилчилик» сервери топилмади');
        await Session.I.setServer(url);
        server.text = url;
      }
      await Session.I.signIn(user.text, pass.text);
    } on ApiError catch (e) {
      if (mounted) setState(() => error = e.message);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void _tab(bool apply) {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() => applying = apply);
  }

  Widget _login() => AutofillGroup(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (editServer) ...[
            TextField(
              controller: server,
              keyboardType: TextInputType.url,
              autocorrect: false,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(labelText: 'Сервер манзили', hintText: 'масалан: 192.168.1.5', prefixIcon: Icon(Icons.dns_outlined)),
            ),
            const SizedBox(height: 14),
          ],
          TextField(
            controller: user,
            autocorrect: false,
            enableSuggestions: false,
            autofillHints: const [AutofillHints.username],
            textInputAction: TextInputAction.next,
            decoration: const InputDecoration(labelText: 'Логин', prefixIcon: Icon(Icons.person_outline)),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: pass,
            obscureText: hidden,
            autofillHints: const [AutofillHints.password],
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => _submit(),
            decoration: InputDecoration(
              labelText: 'Парол',
              prefixIcon: const Icon(Icons.lock_outline),
              suffixIcon: IconButton(tooltip: hidden ? 'Кўрсатиш' : 'Яшириш', icon: Icon(hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined), onPressed: () => setState(() => hidden = !hidden)),
            ),
          ),
          if (error != null) ErrorNote(error!),
          const SizedBox(height: 18),
          BusyButton('Кириш', busy: busy, onPressed: _submit),
          if (!editServer)
            TextButton(
              style: TextButton.styleFrom(foregroundColor: C.muted, textStyle: const TextStyle(fontSize: 13)),
              onPressed: () => setState(() => editServer = true),
              child: Text('Сервер: ${Uri.parse(Session.I.server).host} — ўзгартириш', textAlign: TextAlign.center),
            ),
        ]),
      );

  Widget _card() {
    final canApply = Session.I.server.isNotEmpty; // манзил билинмагунча ариза юборадиган жой йўқ
    return ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 440),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
        Text(applying ? 'Рўйхатдан ўтиш учун ариза' : 'Тизимга кириш', style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w700)),
        const SizedBox(height: 16),
        if (canApply) ...[
          _Tabs(applying, _tab),
          const SizedBox(height: 20),
        ],
        // иккаласи ҳам очиқ туради: бўлим алмашганда ёзилгани йўқолмайди
        Visibility(visible: !applying, maintainState: true, child: _login()),
        if (canApply) Visibility(visible: applying, maintainState: true, child: ApplyForm(key: ValueKey(Session.I.server), onLogin: () => _tab(false))),
      ]),
    );
  }

  /// Кенг экран (планшет): чапда тизим ҳақида, ўнгда форма
  Widget _wide(double height) => Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Expanded(
          flex: 6,
          child: SingleChildScrollView(
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: height),
              child: Column(mainAxisAlignment: MainAxisAlignment.spaceBetween, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                SafeArea(
                  bottom: false,
                  right: false,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(44, 28, 44, 0),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [const IntroHead(wide: true), const SizedBox(height: 24), IntroInfo(compact: height < 920)]),
                  ),
                ),
                const Pasture(),
              ]),
            ),
          ),
        ),
        Expanded(
          flex: 5,
          child: ColoredBox(
            color: Colors.white,
            child: SafeArea(left: false, child: Center(child: SingleChildScrollView(padding: const EdgeInsets.all(36), child: _card()))),
          ),
        ),
      ]);

  /// Телефон: сарлавҳа → форма → тизим ҳақида
  Widget _narrow() => SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const SafeArea(
            bottom: false,
            child: Center(child: SizedBox(width: 488, child: Padding(padding: EdgeInsets.fromLTRB(22, 18, 22, 0), child: IntroHead()))),
          ),
          const Pasture(),
          ColoredBox(
            color: Colors.white,
            child: Center(child: Padding(padding: const EdgeInsets.fromLTRB(22, 24, 22, 20), child: _card())),
          ),
          const SafeArea(
            top: false,
            child: Center(child: SizedBox(width: 488, child: Padding(padding: EdgeInsets.fromLTRB(22, 28, 22, 16), child: IntroInfo()))),
          ),
        ]),
      );

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
        value: SystemUiOverlayStyle.light, // тўқ фонда соат ва батарея оқ кўринсин
        child: Scaffold(
          backgroundColor: C.dark,
          body: LayoutBuilder(builder: (_, box) => box.maxWidth >= 840 ? _wide(box.maxHeight) : _narrow()),
        ),
      );
}

class _Tabs extends StatelessWidget {
  final bool applying;
  final ValueChanged<bool> onChanged;
  const _Tabs(this.applying, this.onChanged);
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(4),
        decoration: BoxDecoration(color: const Color(0xFFEEF2F5), borderRadius: BorderRadius.circular(10)),
        child: Row(children: [
          for (final (value, label) in const [(false, 'Кириш'), (true, 'Ариза ташлаш')])
            Expanded(
              child: Semantics(
                selected: value == applying,
                button: true,
                child: Material(
                  color: value == applying ? Colors.white : Colors.transparent,
                  elevation: value == applying ? 1 : 0,
                  shadowColor: const Color(0x5514233F),
                  borderRadius: BorderRadius.circular(7),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(7),
                    onTap: () => onChanged(value),
                    child: Container(
                      constraints: const BoxConstraints(minHeight: 44),
                      alignment: Alignment.center,
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      child: FittedBox(fit: BoxFit.scaleDown, child: Text(label, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: value == applying ? C.brand : C.muted))),
                    ),
                  ),
                ),
              ),
            ),
        ]),
      );
}
