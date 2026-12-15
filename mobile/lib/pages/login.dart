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
  final scroll = ScrollController();
  bool busy = false, hidden = true, applying = false;
  Section? section; // null — форма очиқ; бўлим танланса, форма яширилади ва тепада «Кириш» чиқади
  final _cardKey = GlobalKey(); // телефон ётқизилса ҳам ёзилгани йўқолмайди
  String? error = Session.I.notice;

  @override
  void dispose() {
    server.dispose();
    user.dispose();
    pass.dispose();
    scroll.dispose();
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

  void _open(Section? s) {
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      section = s;
      if (s == null) applying = false;
    });
    if (scroll.hasClients) scroll.jumpTo(0);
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
    return Container(
      key: _cardKey,
      constraints: const BoxConstraints(maxWidth: 488),
      padding: const EdgeInsets.fromLTRB(20, 22, 20, 20),
      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(18), boxShadow: const [BoxShadow(color: Color(0x660A142B), blurRadius: 40, offset: Offset(0, 16))]),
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

  Widget _loginButton() => FilledButton(
        style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: C.dark, padding: const EdgeInsets.symmetric(horizontal: 22)),
        onPressed: () => _open(null),
        child: const Text('Кириш'),
      );

  /// Форма бўлим очилганда ҳам ўчирилмайди, фақат яширилади: ёзилгани йўқолмайди
  Widget _form() => Visibility(visible: section == null, maintainState: true, child: _card());

  /// Кенг экран (планшет): тепада ўртада бўлимлар; чапда маълумот, ўнгда форма, бўлим очилганда маълумот ўртада
  Widget _wide(double width) => Padding(
        padding: const EdgeInsets.fromLTRB(36, 20, 36, 48),
        child: Column(children: [
          Row(children: [
            const Expanded(child: IntroBrand()),
            ConstrainedBox(
              constraints: BoxConstraints(maxWidth: width * .56),
              child: FittedBox(fit: BoxFit.scaleDown, child: IntroTabs(selected: section, onChanged: _open, wide: true)),
            ),
            Expanded(child: Align(alignment: Alignment.centerRight, child: section == null ? null : _loginButton())),
          ]),
          const SizedBox(height: 40),
          Row(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.start, children: [
            Flexible(flex: 6, child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 640), child: IntroInfo(section ?? Section.about, wide: true))),
            if (section == null) const SizedBox(width: 44),
            Flexible(flex: section == null ? 5 : 0, child: _form()),
          ]),
        ]),
      );

  /// Телефон: номи → форма → бўлимлар → танланган бўлим маълумоти
  Widget _narrow() => Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 524),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 14, 18, 28),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 48), // тугма чиққанда қатор сакрамасин
                child: Row(children: [const Expanded(child: IntroBrand()), if (section != null) ...[const SizedBox(width: 12), _loginButton()]]),
              ),
              const SizedBox(height: 16),
              _form(),
              if (section == null) const SizedBox(height: 20),
              IntroTabs(selected: section, onChanged: _open),
              const SizedBox(height: 22),
              IntroInfo(section ?? Section.about),
            ]),
          ),
        ),
      );

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: section == null,
        onPopInvokedWithResult: (popped, _) {
          if (!popped) _open(null); // телефоннинг «орқага» тугмаси ҳам формани қайтаради
        },
        child: AnnotatedRegion<SystemUiOverlayStyle>(
          value: SystemUiOverlayStyle.light, // тўқ фонда соат ва батарея оқ кўринсин
          child: TweenAnimationBuilder(
            tween: ColorTween(end: (section ?? Section.about).sky),
            duration: const Duration(milliseconds: 500),
            builder: (_, sky, child) => Scaffold(backgroundColor: sky, body: child),
            child: LayoutBuilder(builder: (_, box) {
              final wide = box.maxWidth >= 840;
              final pasture = Pasture(sun: (section ?? Section.about).sun);
              final content = SafeArea(bottom: false, child: wide ? _wide(box.maxWidth) : _narrow());
              return SingleChildScrollView(
                controller: scroll,
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: box.maxHeight),
                  // планшетда адирлар форма ортида, телефонда энг пастда
                  child: wide
                      ? Stack(children: [Positioned(left: 0, right: 0, bottom: 0, child: pasture), content])
                      : Column(mainAxisAlignment: MainAxisAlignment.spaceBetween, crossAxisAlignment: CrossAxisAlignment.stretch, children: [content, pasture]),
                ),
              );
            }),
          ),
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
