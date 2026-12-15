import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../ui/form.dart';
import '../ui/list.dart';
import '../ui/pickers.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// Бериш мумкин бўлган фаол роллар; ҳозиргиси фаол бўлмаса ҳам рўйхатда туради
Future<List<Rec>> givableRoles(Object? current) async =>
    (await apiList('/roles')).where((r) => (r['is_active'] == true && r['allowed'] == true) || r['code'] == current).toList();
List<Opt> roleOpts(List<Rec> roles) => [for (final r in roles) Opt(r['code'] as Object, '${r['name']}')];

/// «Фақат ўзиники» роли танланса — логин қайси картага тегишли: (устуни, ёзуви, қидириладиган рўйхат)
const _links = {
  'farmer': ('farmer_id', 'қайси чорвадор', '/farmers'),
  'inseminator': ('inseminator_id', 'қайси осеменатор', '/inseminators'),
};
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
    final info = fresh || can('users.update'); // акс ҳолда фақат паролини алмаштиради
    final secret = fresh || can('users.password');
    String? known; // ҳозирги пароли
    var roles = const <Rec>[];
    try {
      if (!fresh && secret) known = (await apiRec('/users/${r['id']}/password'))['password'] as String?;
      if (info) roles = await givableRoles(r['role']);
    } on ApiError catch (e) {
      return toast(e.message, error: true);
    }
    if (!mounted) return;
    Object? scopeOf(Rec s) => roles.where((x) => x['code'] == s['role']).firstOrNull?['scope'];
    final x = await go<Object>(
      context,
      FormPage(
        title: fresh ? 'Янги фойдаланувчи' : 'Фойдаланувчини таҳрирлаш',
        initial: {...r, 'password': ?known},
        fields: (s) => [
          F('username', 'логин', required: fresh, disabled: !fresh),
          if (secret) F('password', 'парол', type: T.password, required: fresh, pattern: _password, hint: fresh || known != null ? 'камида 8 белги' : 'эски парол номаълум: бир марта тизимга кирса кўринади'),
          if (info) ...[
            const F('full_name', 'Ф.И.Ш'),
            const F('phone', 'телефон рақами', type: T.phone, placeholder: '+998 90 123 45 67'),
            const F('position', 'лавозими'),
            F('role', 'роли', type: T.select, required: true, options: roleOpts(roles)),
            if (const ['region', 'district'].contains(scopeOf(s))) const F('region_id', 'қайси вилоят', type: T.region, required: true),
            if (scopeOf(s) == 'district') const F('district_id', 'қайси туман', type: T.district, required: true),
          ],
          if (info && !fresh) const F('is_active', 'ҳолати', type: T.select, required: true, options: [Opt(true, 'фаол'), Opt(false, 'блокланган')]),
        ],
        extra: (s, set) => [
          if (_links[scopeOf(s)] case (final col, final label, final endpoint)) _LinkPicker(col: col, label: label, endpoint: endpoint, value: s, set: set),
        ],
        save: (s) async {
          final u = await saveRec('/users', {
            for (final e in s.entries)
              if (e.key == 'password' ? '${e.value ?? ''}'.isNotEmpty && e.value != known : info || e.key == 'id') e.key: e.value,
          });
          await Session.I.setToken(u.remove('token')); // ўз пароли алмашса
          return u;
        },
      ),
    );
    if (x != null) list.currentState?.reload(x);
  }

  @override
  Widget build(BuildContext context) => SectionPage(
        title: 'Фойдаланувчилар',
        add: !can('users.create') ? null : AddButton('Қўшиш', () => _edit({})),
        body: DataList(
          key: list,
          path: '/users',
          title: (r) => '${r['full_name'] ?? r['username']}',
          header: const [Text('Фойдаланувчи нимани кўриши ва ўзгартириши унинг ролига боғлиқ. Роллар сайтда созланади: Профиль → Роллар.', style: TextStyle(color: C.muted, fontSize: 13))],
          cols: [
            const Col('username', 'логин'),
            Col('role_name', 'роли', text: (r) => joinText([r['role_name'], r['link_name']], ': ')),
            const Col('phone', 'тел'),
            const Col('position', 'лавозими'),
            Col('is_active', 'ҳолати', badge: true, text: (r) => r['is_active'] == true ? 'фаол' : 'блокланган'),
            Col('last_login', 'охирги кириш', text: (r) => fmtDate(r['last_login'])),
          ],
          actions: (r) => [
            if (can('users.update') || can('users.password')) ActButton.edit(() => _edit(r)),
            if (can('users.delete') && r['id'] != Session.I.user?['id'])
              ActButton.delete(() async {
                if (await deleteRec(context, '/users/${r['id']}', r['username'] as String?)) list.currentState?.reload();
              }),
          ],
        ),
      );
}

/// Чорвадор ёки осеменатор логини боғланадиган карта
class _LinkPicker extends StatelessWidget {
  final String col, label, endpoint;
  final Rec value;
  final SetField set;
  const _LinkPicker({required this.col, required this.label, required this.endpoint, required this.value, required this.set});

  @override
  Widget build(BuildContext context) {
    final id = value[col];
    return Section(title: '${label[0].toUpperCase()}${label.substring(1)} *', children: [
      if (id != null) Padding(padding: const EdgeInsets.only(bottom: 10), child: Text('${value['link_name'] ?? '№ $id'}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: C.brand))),
      OutlinedButton.icon(
        onPressed: () => go<void>(
          context,
          PersonSearchPage(
            endpoint: endpoint,
            hint: 'ФИШ, телефон ёки паспорт',
            onPick: (c, p) {
              for (final (c, _, _) in _links.values) {
                set(c, c == col ? p['id'] : null); // роль алмаштирилганда аввалги картаси қолиб кетмасин
              }
              set('link_name', joinText([p['full_name'], p['district_name']], ' · '));
              Navigator.pop(c);
            },
          ),
        ),
        icon: const Icon(Icons.search),
        label: Text(id == null ? 'Рўйхатдан танлаш' : 'Алмаштириш'),
      ),
      const SizedBox(height: 8),
      const Text('Бу логин фақат шу картанинг маълумотларини кўради. Рўйхатда бўлмаса, аввал картасини қўшинг.', style: TextStyle(color: C.muted, fontSize: 13)),
    ]);
  }
}

Widget passwordForm() => FormPage(
      title: 'Паролни алмаштириш',
      doneText: 'Парол алмаштирилди',
      fields: (_) => [
        const F('old_password', 'жорий парол', type: T.password, required: true),
        F('new_password', 'янги парол', type: T.password, required: true, pattern: _password, hint: 'камида 8 белги'),
      ],
      save: (s) async {
        final r = await api('/auth/password', method: 'POST', body: s) as Rec;
        await Session.I.setToken(r['token']);
        return r;
      },
    );
