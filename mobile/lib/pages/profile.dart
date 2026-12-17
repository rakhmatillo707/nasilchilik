import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/form.dart';
import '../ui/pickers.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'pay.dart';
import 'users.dart';

String _name(Rec u) => joinText([u['full_name']]).isEmpty ? '${u['username'] ?? ''}' : '${u['full_name']}';

/// Фойдаланувчи расми; расм бўлмаса — исмининг бош ҳарфлари
class Avatar extends StatelessWidget {
  final Rec user;
  final double size;
  final bool zoom;
  const Avatar(this.user, {super.key, this.size = 48, this.zoom = false});
  @override
  Widget build(BuildContext context) {
    final photo = user['photo'] as String?;
    if (photo != null) return Photo(photo, width: size, height: size, radius: size / 2, zoom: zoom);
    final letters = _name(user).split(RegExp(r'\s+')).where((w) => w.isNotEmpty).take(2).map((w) => w.characters.first.toUpperCase()).join();
    return CircleAvatar(radius: size / 2, backgroundColor: C.brand, foregroundColor: Colors.white, child: Text(letters, style: TextStyle(fontSize: size * .36, fontWeight: FontWeight.w600)));
  }
}

/// «Меню» охиридаги қатор
class ProfileRow extends StatelessWidget {
  final VoidCallback onTap;
  const ProfileRow(this.onTap, {super.key});
  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: Session.I,
        builder: (_, _) {
          final u = Session.I.user ?? const {};
          return ListTile(
            contentPadding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
            leading: Avatar(u),
            title: Text(_name(u), maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
            subtitle: const Text('Профиль, парол, чиқиш', style: TextStyle(color: C.muted, fontSize: 13.5)),
            trailing: const Icon(Icons.chevron_right, color: C.muted),
            onTap: onTap,
          );
        },
      );
}

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key});
  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  bool busy = false;
  String? password; // «кўз» босилганда сервердан олинади

  @override
  void initState() {
    super.initState();
    Session.I.refresh();
  }

  Future<Rec> _save(Rec body) async {
    final u = await api('/auth/profile', method: 'PUT', body: body) as Rec;
    await Session.I.setUser(u);
    return u;
  }

  Future<void> _savePhoto(String? photo) async {
    setState(() => busy = true);
    try {
      await _save({'photo': photo});
      toast(photo == null ? 'Расм ўчирилди' : 'Расм сақланди');
    } on ApiError catch (e) {
      toast(e.message, error: true);
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _pick() async {
    final x = await pickPhoto(context, max: 500);
    if (x != null && mounted) await _savePhoto(x);
  }

  Future<void> _remove() async {
    if (await ask(context, title: 'Расм ўчирилсинми?', text: 'Профилингизда расм ўрнига исмингиз ҳарфлари кўринади.', ok: 'Ўчириш', danger: true, icon: Icons.delete_outline) && mounted) await _savePhoto(null);
  }

  Future<void> _signOut() async {
    if (await ask(context, title: 'Чиқасизми?', text: 'Қайта кириш учун логин ва парол керак бўлади.', ok: 'Чиқиш', icon: Icons.logout)) Session.I.signOut();
  }

  Future<void> _togglePassword() async {
    if (password != null) return setState(() => password = null);
    try {
      final p = (await apiRec('/auth/password'))['password'] as String?;
      if (p == null) return toast('Паролни кўриш учун бир марта чиқиб, қайта киринг', error: true);
      if (mounted) setState(() => password = p);
    } on ApiError catch (e) {
      toast(e.message, error: true);
    }
  }

  Future<void> _changePassword() async {
    await go<void>(context, passwordForm());
    if (mounted) setState(() => password = null); // эскиси кўриниб қолмасин
  }

  Future<void> _edit(Rec u) async {
    var roles = const <Opt>[];
    try {
      // «фақат ўзиники» роли картага боғланади — уни бошқа администратор «Фойдаланувчилар»да беради
      if (Session.I.isAdmin) roles = roleOpts((await givableRoles(u['role'])).where((r) => r['scope'] == null).toList());
    } on ApiError catch (e) {
      return toast(e.message, error: true);
    }
    if (!mounted) return;
    await go<void>(
        context,
        FormPage(
          title: 'Профилни таҳрирлаш',
          initial: {'id': u['id'], 'full_name': u['full_name'], 'username': u['username'], 'phone': u['phone'], 'position': u['position'], 'role': u['role']},
          fields: (_) => [
            const F('full_name', 'Ф.И.Ш'),
            F('username', 'логин', required: true, hint: 'тизимга шу ном билан кирасиз'),
            const F('phone', 'телефон рақами', type: T.phone, placeholder: '+998 90 123 45 67'),
            const F('position', 'лавозими'),
            // бошқалар ўзини администратор қилиб олмасин — сервер ҳам рад этади
            if (Session.I.isAdmin) F('role', 'роли', type: T.select, required: true, options: roles),
          ],
          save: (s) async {
            if (s['role'] != u['role'] && !await ask(context, title: 'Роль ўзгартирилсинми?', text: 'Администратор ҳуқуқингиз йўқолади. Уни фақат бошқа администратор қайтара олади.', ok: 'Ўзгартириш', danger: true, icon: Icons.warning_amber_outlined)) {
              throw const ApiError('Сақланмади: роль ўзгариши бекор қилинди');
            }
            return _save({for (final k in ['full_name', 'username', 'phone', 'position', 'role']) k: s[k]});
          },
        ),
      );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Профиль')),
        body: ListenableBuilder(
          listenable: Session.I,
          builder: (_, _) {
            final u = Session.I.user ?? const {};
            final has = u['photo'] != null;
            return ListView(padding: const EdgeInsets.all(14), children: [
              const SizedBox(height: 6),
              Center(child: Avatar(u, size: 112, zoom: true)),
              const SizedBox(height: 12),
              Text(_name(u), textAlign: TextAlign.center, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w600)),
              const SizedBox(height: 12),
              Wrap(alignment: WrapAlignment.center, spacing: 10, runSpacing: 8, children: [
                OutlinedButton.icon(onPressed: busy ? null : _pick, icon: const Icon(Icons.photo_camera_outlined, size: 19), label: Text(busy ? 'Сақланмоқда…' : has ? 'Алмаштириш' : 'Расм қўйиш')),
                if (has)
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(foregroundColor: C.red),
                    onPressed: busy ? null : _remove,
                    icon: const Icon(Icons.delete_outline, size: 19),
                    label: const Text('Ўчириш'),
                  ),
              ]),
              const SizedBox(height: 16),
              InfoPanel(rows: [
                ('Ф.И.Ш', u['full_name']),
                ('Логин', u['username']),
                ('Телефон рақами', joinText([u['phone']]).isEmpty ? '—' : u['phone']),
                ('Лавозими', u['position']),
                ('Роли', u['role_name']),
                if (u['paid_until'] != null) ('Обуна', '${fmtDate(u['paid_until'])} гача'),
              ]),
              const SizedBox(height: 10),
              Panel(
                child: Row(children: [
                  const SizedBox(width: 124, child: Text('Парол', style: TextStyle(color: C.muted, fontSize: 13.5))),
                  Expanded(child: Text(password ?? '••••••••', style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 14.5))),
                  IconButton(tooltip: password == null ? 'Кўрсатиш' : 'Яшириш', icon: Icon(password == null ? Icons.visibility_outlined : Icons.visibility_off_outlined), onPressed: _togglePassword),
                ]),
              ),
              const SizedBox(height: 14),
              if (u['can_subscribe'] == true) ...[
                OutlinedButton.icon(onPressed: () => go<void>(context, const PayPage()), icon: const Icon(Icons.payments_outlined, size: 19), label: const Text('Обуна олиш ёки узайтириш')),
                const SizedBox(height: 10),
              ],
              FilledButton.icon(onPressed: () => _edit(u), icon: const Icon(Icons.edit_outlined, size: 19), label: const Text('Таҳрирлаш')),
              const SizedBox(height: 10),
              OutlinedButton.icon(onPressed: _changePassword, icon: const Icon(Icons.key_outlined, size: 19), label: const Text('Паролни алмаштириш')),
              const SizedBox(height: 10),
              OutlinedButton.icon(style: OutlinedButton.styleFrom(foregroundColor: C.red), onPressed: _signOut, icon: const Icon(Icons.logout, size: 19), label: const Text('Чиқиш')),
            ]);
          },
        ),
      );
}
