import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/form.dart';
import '../ui/list.dart';
import '../ui/pickers.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

const roleNames = {'admin': 'администратор', 'operator': 'оператор', 'viewer': 'кўрувчи'};
final _password = RegExp(r'^.{8,}$', dotAll: true);

class UsersPage extends StatefulWidget {
  const UsersPage({super.key});
  @override
  State<UsersPage> createState() => _UsersPageState();
}

class _UsersPageState extends State<UsersPage> {
  final list = GlobalKey<DataListState>();

  Future<void> _edit(Rec r) async {
    final fresh = r['id'] == null;
    final x = await go<Object>(
      context,
      FormPage(
        title: fresh ? 'Янги фойдаланувчи' : 'Фойдаланувчини таҳрирлаш',
        initial: r,
        fields: (_) => [
          F('username', 'логин', required: fresh, disabled: !fresh),
          F('password', fresh ? 'парол' : 'янги парол', type: T.password, required: fresh, pattern: _password, hint: fresh ? 'камида 8 белги' : 'камида 8 белги; ўзгартирмаслик учун бўш қолдиринг'),
          const F('full_name', 'Ф.И.Ш'),
          const F('phone', 'телефон рақами', type: T.phone, placeholder: '+998 90 123 45 67'),
          const F('position', 'лавозими'),
          F('role', 'роли', type: T.select, required: true, options: [for (final e in roleNames.entries) Opt(e.key, e.value)]),
          if (!fresh) const F('is_active', 'ҳолати', type: T.select, required: true, options: [Opt(true, 'фаол'), Opt(false, 'блокланган')]),
        ],
        save: (s) => saveRec('/users', {
          for (final e in s.entries)
            if (e.key != 'password' || '${e.value ?? ''}'.isNotEmpty) e.key: e.value,
        }),
      ),
    );
    if (x != null) list.currentState?.reload(x);
  }

  @override
  Widget build(BuildContext context) => SectionPage(
        title: 'Фойдаланувчилар',
        add: AddButton('Қўшиш', () => _edit({'role': 'operator'})),
        body: DataList(
          key: list,
          path: '/users',
          title: (r) => '${r['full_name'] ?? r['username']}',
          header: const [Text('Администратор — ҳамма нарса; оператор — маълумот киритади ва таҳрирлайди; кўрувчи — фақат кўради.', style: TextStyle(color: C.muted, fontSize: 13))],
          cols: [
            const Col('username', 'логин'),
            Col('role', 'роли', text: (r) => roleNames[r['role']] ?? ''),
            const Col('phone', 'тел'),
            const Col('position', 'лавозими'),
            Col('is_active', 'ҳолати', badge: true, text: (r) => r['is_active'] == true ? 'фаол' : 'блокланган'),
            Col('last_login', 'охирги кириш', text: (r) => fmtDate(r['last_login'])),
          ],
          actions: (r) => [
            ActButton.edit(() => _edit(r)),
            if (r['id'] != Session.I.user?['id'])
              ActButton.delete(() async {
                if (await deleteRec(context, '/users/${r['id']}', r['username'] as String?)) list.currentState?.reload();
              }),
          ],
        ),
      );
}

Widget passwordForm() => FormPage(
      title: 'Паролни алмаштириш',
      doneText: 'Парол алмаштирилди',
      fields: (_) => [
        const F('old_password', 'жорий парол', type: T.password, required: true),
        F('new_password', 'янги парол', type: T.password, required: true, pattern: _password, hint: 'камида 8 белги'),
      ],
      save: (s) => api('/auth/password', method: 'POST', body: s),
    );
