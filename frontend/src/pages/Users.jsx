import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, can, useApi, fmtDate, session } from '../api.js';
import { PHONE } from './Farmers.jsx';
import { toast, Table, PageHeader, FormModal, RowActions, confirmDelete, Badge, Phone } from '../components/ui.jsx';

/** Танлаш учун фаол роллар; ҳозиргиси фаол бўлмаса ҳам рўйхатда туради */
export const roleOpts = (roles, current) => roles.filter((r) => (r.is_active && r.allowed) || r.code === current).map((r) => ({ value: r.code, label: r.name }));

const NO_PASSWORD = 'эски парол номаълум: фойдаланувчи бир марта тизимга кирса кўринади. Ёки янгисини ёзинг';

/** Обуна тўлови: ариза тасдиқлашда ва фойдаланувчини таҳрирлашда (Click уланган бўлса) */
export const PAY_FIELD = { name: 'must_pay', label: 'тўлов', type: 'select', required: true, options: [{ value: 'true', label: 'Click орқали тўлайди' }, { value: 'false', label: 'текин (тўлов сўралмайди)' }] };

export default function UsersPage() {
  const { data, loading, reload } = useApi('/users', []);
  const canUpdate = can('users.update');
  const canPassword = can('users.password');
  const roles = useApi(canUpdate || can('users.create') ? '/roles' : null, []).data;
  const click = useApi('/apply').data?.click;
  const [edit, setEdit] = useState(null);
  const openEdit = async (r) => {
    try {
      const { password } = !canPassword ? {} : await api(`/users/${r.id}/password`);
      setEdit({ ...r, is_active: r.is_active ? 'true' : 'false', must_pay: String(r.must_pay), password: password || '', known: password });
    } catch (e) {
      toast(e.message, 'err');
    }
  };
  return (
    <div>
      <PageHeader title="Фойдаланувчилар">
        <button className="btn btn-primary" onClick={() => setEdit({ role: 'operator' })}>
          + Фойдаланувчи қўшиш
        </button>
      </PageHeader>
      <p className="muted small">
        Фойдаланувчи нимани кўриши ва ўзгартириши унинг ролига боғлиқ.{can('roles.manage') && <> Ролларни <Link to="/profile/roles">Профиль → Роллар</Link> бўлимида қўшиш ва ўзгартириш мумкин.</>}
      </p>
      <Table
        loading={loading}
        rows={data}
        columns={[
          { key: 'username', label: 'логин' },
          { key: 'full_name', label: 'Ф.И.Ш' },
          { key: 'phone', label: 'тел рақами', render: (r) => <Phone value={r.phone} /> },
          { key: 'position', label: 'лавозими' },
          { key: 'role', label: 'роли', render: (r) => r.role_name },
          { key: 'is_active', label: 'ҳолати', render: (r) => <Badge tone={r.is_active ? 'green' : 'gray'}>{r.is_active ? 'фаол' : 'блокланган'}</Badge> },
          { key: 'last_login', label: 'охирги кириш', render: (r) => fmtDate(r.last_login) },
          {
            key: 'act',
            label: '',
            render: (r) => (
              <RowActions
                onEdit={() => openEdit(r)}
                onDelete={r.id === session.user?.id ? null : () => confirmDelete(`/users/${r.id}`, reload)}
              />
            ),
          },
        ]}
      />
      {edit && (
        <FormModal
          title={edit.id ? 'Фойдаланувчини таҳрирлаш' : 'Янги фойдаланувчи'}
          initial={edit}
          fields={[
            { name: 'username', label: 'логин', required: !edit.id, disabled: !!edit.id },
            (!edit.id || canPassword) && { name: 'password', type: 'password', label: 'парол (камида 8 белги)', required: !edit.id, hint: edit.id && !edit.known ? NO_PASSWORD : undefined },
            ...(edit.id && !canUpdate
              ? []
              : [
                  { name: 'full_name', label: 'Ф.И.Ш' },
                  { name: 'phone', label: 'телефон рақами', ...PHONE },
                  { name: 'position', label: 'лавозими' },
                  { name: 'role', label: 'роли', type: 'select', options: roleOpts(roles, edit.role), required: true },
                ]),
            edit.id && canUpdate && { name: 'is_active', label: 'ҳолати', type: 'select', options: [{ value: 'true', label: 'фаол' }, { value: 'false', label: 'блокланган' }] },
            edit.id && canUpdate && click && PAY_FIELD,
          ]}
          onSave={({ known, ...s }) => {
            const body = s.id && !canUpdate ? { password: s.password } : { ...s, is_active: s.is_active === undefined ? undefined : s.is_active === 'true', must_pay: s.must_pay === undefined || !click ? undefined : s.must_pay === 'true' };
            if (!body.password || body.password === known) delete body.password;
            if (!s.id) return api('/users', { method: 'POST', body });
            return api(`/users/${s.id}`, { method: 'PUT', body }).then(({ token, ...u }) => (token && session.set({ token }), u)); // ўз пароли алмашса — янги токен
          }}
          onClose={(saved) => (setEdit(null), saved && reload())}
        />
      )}
    </div>
  );
}

export function PasswordModal({ onClose }) {
  return (
    <FormModal
      title="Паролни алмаштириш"
      width={460}
      cols={1}
      initial={{}}
      fields={[
        { name: 'old_password', type: 'password', label: 'жорий парол', required: true },
        { name: 'new_password', type: 'password', label: 'янги парол (камида 8 белги)', required: true },
      ]}
      onSave={(s) => api('/auth/password', { method: 'POST', body: s }).then(({ token }) => session.set({ token }))}
      onClose={onClose}
    />
  );
}
