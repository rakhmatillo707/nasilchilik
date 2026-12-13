import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/theme.dart';

class Logo extends StatelessWidget {
  final double size;
  const Logo({super.key, this.size = 46});
  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          gradient: const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFF2A935F), Color(0xFF175C3A)]),
          borderRadius: BorderRadius.circular(size * .24),
        ),
        child: Text('Н', textScaler: TextScaler.noScaling, style: TextStyle(color: Colors.white, fontSize: size * .55, fontWeight: FontWeight.w700, height: 1)),
      );
}

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});
  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final server = TextEditingController(text: Session.I.server);
  final user = TextEditingController(), pass = TextEditingController();
  late bool editServer = Session.I.server.isEmpty;
  bool busy = false, hidden = true;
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

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Container(
          decoration: const BoxDecoration(gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [C.dark, C.brand])),
          alignment: Alignment.center,
          child: SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: Container(
                constraints: const BoxConstraints(maxWidth: 400),
                padding: const EdgeInsets.all(24),
                decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(22)),
                child: AutofillGroup(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    const Row(children: [
                      Logo(),
                      SizedBox(width: 12),
                      Expanded(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Text('Насилчилик', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
                          Text('ахборот тизими', style: TextStyle(color: C.muted)),
                        ]),
                      ),
                    ]),
                    const SizedBox(height: 22),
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
                    if (error != null)
                      Container(
                        margin: const EdgeInsets.only(top: 14),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: C.redSoft, borderRadius: BorderRadius.circular(12)),
                        child: Text(error!, style: const TextStyle(color: Color(0xFF8F2B24), fontWeight: FontWeight.w500)),
                      ),
                    const SizedBox(height: 18),
                    FilledButton(onPressed: busy ? null : _submit, child: busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2.4)) : const Text('Кириш')),
                    if (!editServer)
                      TextButton(
                        style: TextButton.styleFrom(foregroundColor: C.muted, textStyle: const TextStyle(fontSize: 13)),
                        onPressed: () => setState(() => editServer = true),
                        child: Text('Сервер: ${Uri.parse(Session.I.server).host} — ўзгартириш', textAlign: TextAlign.center),
                      ),
                  ]),
                ),
              ),
            ),
          ),
        ),
      );
}
