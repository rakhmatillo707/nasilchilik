import { useState } from 'react';
import { api, useApi, fmtDate, session } from '../api.js';
import { PHONE } from './Farmers.jsx';
import { Table, PageHeader, FormModal, RowActions, confirmDelete, Badge, Phone } from '../components/ui.jsx';

export const ROLE_LABEL = { admin: 'администратор', operator: 'оператор', viewer: 'кўрувчи' };
export const ROLE_OPTS = Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }));

export default function UsersPage() {
  const { data, loading, reload } = useApi('/users', []);
  const [edit, setEdit] = useState(null);
  return (
    <div>
      <PageHeader title="Фойдаланувчилар">
        <button className="btn btn-primary" onClick={() => setEdit({ role: 'operator' })}>
          + Фойдаланувчи қўшиш
        </button>
      </PageHeader>
      <p className="muted small">
        Администратор — ҳамма нарса; оператор — маълумот киритади ва таҳрирлайди; кўрувчи — фақат кўради.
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
                onEdit={() => setEdit({ ...r, is_active: r.is_active ? 'true' : 'false' })}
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
            { name: 'password', type: 'password', label: edit.id ? 'янги парол (ўзгартирмаслик учун бўш қолдиринг)' : 'парол (камида 8 белги)', required: !edit.id },
            { name: 'full_name', label: 'Ф.И.Ш' },
            { name: 'phone', label: 'телефон рақами', ...PHONE },
            { name: 'position', label: 'лавозими' },
            { name: 'role', label: 'роли', type: 'select', options: ROLE_OPTS, required: true },
            edit.id && { name: 'is_active', label: 'ҳолати', type: 'select', options: [{ value: 'true', label: 'фаол' }, { value: 'false', label: 'блокланган' }] },
          ]}
          onSave={(s) => {
            const body = { ...s, is_active: s.is_active === undefined ? undefined : s.is_active === 'true' };
            if (!body.password) delete body.password;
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
