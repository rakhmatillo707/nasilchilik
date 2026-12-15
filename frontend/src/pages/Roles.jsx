import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { api, can, ADMIN, useApi } from '../api.js';
import { norm } from '../components/select.jsx';
import { Badge, confirmDelete, FormModal, PageHeader, RowActions, Select, Table, toast } from '../components/ui.jsx';
import { Glyph } from '../components/mobile.jsx';

/* Профиль ичидаги бўлимлар: профиль, рухсатлар, роллар */
const MENU = [
  { to: '/profile', label: 'Фойдаланувчи профили', icon: 'user' },
  { to: '/profile/permissions', label: 'Рухсатлар', icon: 'key' },
  { to: '/profile/roles', label: 'Роллар', icon: 'farmers', perm: ADMIN },
];
export function ProfileLayout({ children }) {
  return (
    <div className="prof">
      <nav className="prof-menu" aria-label="Профиль менюси">
        {MENU.filter((m) => !m.perm || can(m.perm)).map((m) => (
          <NavLink key={m.to} to={m.to} end className={({ isActive }) => 'prof-link' + (isActive ? ' active' : '')}>
            <Glyph name={m.icon} size={20} />
            {m.label}
          </NavLink>
        ))}
      </nav>
      {children}
    </div>
  );
}

/** Қайси рухсат нима учун берилади ва у сизда борми */
export function PermissionsPage({ user }) {
  const { data, loading, error } = useApi('/permissions', []);
  return (
    <div className="prof-body">
      <PageHeader title="Рухсатлар" />
      <p className="muted">
        Сизнинг ролингиз: <b>{user.role_name}</b>. Қуйида ҳар бир рухсат нима учун берилиши ва у сизда бор-йўқлиги кўрсатилган.
      </p>
      {error && <div className="alert">{error}</div>}
      <Table
        loading={loading}
        skeleton={10}
        rows={data.map((p) => ({ ...p, id: p.code, name: `${p.section}: ${p.action}` }))}
        columns={[
          { key: 'name', label: 'рухсат' },
          { key: 'code', label: 'коди', minor: true, render: (p) => <code>{p.code}</code> },
          { key: 'description', label: 'нима учун берилади' },
          { key: 'mine', label: 'сизда', render: (p) => (can(p.code) ? <Badge tone="green">бор</Badge> : <Badge tone="gray">йўқ</Badge>) },
        ]}
      />
    </div>
  );
}

/** [{section, perms}] — рухсатлар бўлимлар бўйича */
const bySection = (perms) => {
  const out = [];
  for (const p of perms) {
    const last = out[out.length - 1];
    if (last?.section === p.section) last.perms.push(p);
    else out.push({ section: p.section, perms: [p] });
  }
  return out;
};

export function RolesPage() {
  const { data, loading, error, reload } = useApi('/roles', []);
  const perms = useApi('/permissions', []).data;
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [edit, setEdit] = useState(null);
  const rows = data.filter((r) => norm(r.name).includes(norm(search.trim())) && (!status || String(r.is_active) === status));
  const open = (r) => (r.code === 'admin' ? toast('Администратор роли ўзгартирилмайди: унда ҳамма рухсат бор') : setEdit({ ...r, is_active: String(r.is_active) }));
  return (
    <div className="prof-body">
      <PageHeader title="Роллар" />
      <div className="toolbar">
        <input className="search" value={search} placeholder="Қидириш: роль номи" aria-label="Қидириш" onChange={(e) => setSearch(e.target.value)} />
        <div className="role-status">
          <Select value={status} onChange={setStatus} title="ҳолати" empty="Ҳолати: барчаси" options={[{ value: 'true', label: 'фаол' }, { value: 'false', label: 'фаол эмас' }]} />
        </div>
      </div>
      {error && <div className="alert">{error}</div>}
      <Table
        loading={loading}
        rows={rows}
        onOpen={open}
        columns={[
          { key: 'name', label: 'номи' },
          {
            key: 'permissions',
            label: 'рухсатлари',
            render: (r) => (
              <span className="chips">
                {bySection(perms.filter((p) => r.permissions.includes(p.code)))
                  .filter((g) => r.code !== 'admin' || g.section === 'Тизим') // администраторда ҳаммаси бор
                  .map((g) => (
                    <span key={g.section} title={g.perms.map((p) => p.code).join(', ')}>
                      {g.section}: {g.perms.map((p) => p.action).join(', ')}
                    </span>
                  ))}
              </span>
            ),
          },
          { key: 'users_count', label: 'фойдаланувчилар', minor: true, align: 'center' },
          { key: 'is_active', label: 'ҳолати', render: (r) => <Badge tone={r.is_active ? 'green' : 'gray'}>{r.is_active ? 'фаол' : 'фаол эмас'}</Badge> },
          {
            key: 'act',
            label: '',
            render: (r) => r.code !== 'admin' && <RowActions onEdit={() => open(r)} onDelete={r.is_system ? null : () => confirmDelete(`/roles/${r.id}`, reload)} />,
          },
        ]}
      />
      <button type="button" className="btn btn-primary role-add" onClick={() => setEdit({ is_active: 'true', permissions: [] })}>
        + Роль қўшиш
      </button>
      {edit && (
        <FormModal
          title={edit.id ? 'Ролни таҳрирлаш' : 'Янги роль'}
          width={640}
          initial={edit}
          fields={[
            { name: 'name', label: 'роль номи', required: true, placeholder: 'масалан: ҳисобчи' },
            { name: 'is_active', label: 'ҳолати', type: 'select', required: true, options: [{ value: 'true', label: 'фаол' }, { value: 'false', label: 'фаол эмас' }], hint: 'фаол бўлмаган ролдагилар ҳеч бир бўлимни кўрмайди' },
          ]}
          onSave={({ id, name, permissions, is_active }) =>
            api(id ? `/roles/${id}` : '/roles', { method: id ? 'PUT' : 'POST', body: { id, name, permissions, is_active: is_active === 'true' } })
          }
          onClose={(saved) => (setEdit(null), saved && reload())}
        >
          {(s, set) => <PermissionPicker perms={perms.filter((p) => p.code !== ADMIN)} value={s.permissions} onChange={(v) => set('permissions', v)} />}
        </FormModal>
      )}
    </div>
  );
}

function PermissionPicker({ perms, value, onChange }) {
  const all = perms.every((p) => value.includes(p.code));
  const toggle = (code, on) => {
    const key = code.split('.')[0];
    const next = new Set(value);
    if (on) next.add(code).add(`${key}.view`); // таҳрирлаш учун кўриш ҳам керак
    else {
      next.delete(code);
      if (code.endsWith('.view')) next.delete(`${key}.edit`);
    }
    onChange([...next]);
  };
  return (
    <fieldset className="sub-block perm-pick">
      <legend>рухсатлари</legend>
      <label>
        <input type="checkbox" checked={all} onChange={() => onChange(all ? [] : perms.map((p) => p.code))} />
        <b>Ҳаммаси</b>
      </label>
      {bySection(perms).map((g) => (
        <div key={g.section} className="perm-row">
          <b>{g.section}</b>
          {g.perms.map((p) => (
            <label key={p.code} title={p.description}>
              <input type="checkbox" checked={value.includes(p.code)} onChange={(e) => toggle(p.code, e.target.checked)} />
              {p.action}
            </label>
          ))}
        </div>
      ))}
    </fieldset>
  );
}
