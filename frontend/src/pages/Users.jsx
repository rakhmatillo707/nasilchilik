import { useState } from 'react';
import { api, useApi, fmtDate, session } from '../api.js';
import { PHONE } from './Farmers.jsx';
import { toast, Table, PageHeader, FormModal, RowActions, confirmDelete, Badge, Phone } from '../components/ui.jsx';

export const ROLE_LABEL = { admin: 'администратор', operator: 'фойдаланувчи', viewer: 'кўрувчи' };
export const ROLE_OPTS = Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }));

const NO_PASSWORD = 'эски парол номаълум: фойдаланувчи бир марта тизимга кирса кўринади. Ёки янгисини ёзинг';

export default function UsersPage() {
  const { data, loading, reload } = useApi('/users', []);
  const [edit, setEdit] = useState(null);
  const openEdit = async (r) => {
    try {
      const { password } = await api(`/users/${r.id}/password`);
      setEdit({ ...r, is_active: r.is_active ? 'true' : 'false', password: password || '', known: password });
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
        Администратор — ҳамма нарса, шу жумладан логин ва роллар; фойдаланувчи — маълумот киритади ва таҳрирлайди, бу бўлимни кўрмайди; кўрувчи — фақат кўради.
      </p>
      <Table
        loading={loading}
        rows={data}
        columns={[
          { key: 'username', label: 'логин' },
          { key: 'full_name', label: 'Ф.И.Ш' },
          { key: 'phone', label: 'тел рақами', render: (r) => <Phone value={r.phone} /> },
          { key: 'position', label: 'лавозими' },
          { key: 'role', label: 'роли', render: (r) => ROLE_LABEL[r.role] },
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
            { name: 'password', type: 'password', label: 'парол (камида 8 белги)', required: !edit.id, hint: edit.id && !edit.known ? NO_PASSWORD : undefined },
            { name: 'full_name', label: 'Ф.И.Ш' },
            { name: 'phone', label: 'телефон рақами', ...PHONE },
            { name: 'position', label: 'лавозими' },
            { name: 'role', label: 'роли', type: 'select', options: ROLE_OPTS, required: true },
            edit.id && { name: 'is_active', label: 'ҳолати', type: 'select', options: [{ value: 'true', label: 'фаол' }, { value: 'false', label: 'блокланган' }] },
          ]}
          onSave={({ known, ...s }) => {
            const body = { ...s, is_active: s.is_active === undefined ? undefined : s.is_active === 'true' };
            if (!body.password || body.password === known) delete body.password;
            return s.id ? api(`/users/${s.id}`, { method: 'PUT', body }) : api('/users', { method: 'POST', body });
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
      onSave={(s) => api('/auth/password', { method: 'POST', body: s })}
      onClose={onClose}
    />
  );
}
