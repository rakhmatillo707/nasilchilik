import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { api, can, ADMIN, useApi } from '../api.js';
import { norm } from '../components/select.jsx';
import { confirmDelete, FormModal, PageHeader, Select, Table, toast } from '../components/ui.jsx';
import { Glyph, useMobile } from '../components/mobile.jsx';

/* Профиль ичидаги бўлимлар: профиль, рухсатлар, роллар */
const MENU = [
  { to: '/profile', label: 'Фойдаланувчи профили', icon: 'user' },
  { to: '/profile/permissions', label: 'Рухсатлар', icon: 'key' },
  { to: '/profile/roles', label: 'Роллар', icon: 'farmers', perm: 'roles.manage' },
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

const STATUS = [{ value: 'true', label: 'фаол' }, { value: 'false', label: 'фаол эмас' }];
const statusField = { name: 'is_active', label: 'ҳолати', type: 'select', required: true, options: STATUS };
const statusCol = { key: 'is_active', label: 'ҳолати', width: 190, render: (r) => <span className={'state' + (r.is_active ? '' : ' off')}>{r.is_active ? 'Фаол' : 'Фаол эмас'}</span> };

/** Иккала рўйхат учун бир хил кўриниш: қидирув, ҳолат, жадвал ва тагида «Қўшиш» */
function ListPage({ title, hint, list, match, columns, onOpen, onAdd, children }) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const text = norm(search.trim());
  const rows = list.data.filter((r) => match(r).some((v) => norm(v).includes(text)) && (!status || String(r.is_active) === status));
  return (
    <div className="prof-body">
      <PageHeader title={title} />
      <div className="toolbar">
        <input className="search" value={search} placeholder={hint} aria-label="Қидириш" onChange={(e) => setSearch(e.target.value)} />
        <div className="role-status">
          <Select value={status} onChange={setStatus} title="ҳолати" empty="Ҳолати: барчаси" options={STATUS} />
        </div>
      </div>
      {list.error && <div className="alert">{list.error}</div>}
      <div className="sys-table">
        <Table loading={list.loading} skeleton={8} rows={rows} onOpen={onOpen} columns={[...columns, statusCol]} />
      </div>
      {onAdd && (
        <button type="button" className="btn btn-primary role-add" onClick={onAdd}>
          Қўшиш
        </button>
      )}
      {children}
    </div>
  );
}

const DeleteRow = ({ show, path, done, children }) =>
  show ? (
    <button type="button" className="link-del" onClick={() => confirmDelete(path, done)}>
      {children}
    </button>
  ) : null;

export function PermissionsPage() {
  const list = useApi('/permissions', []);
  const [edit, setEdit] = useState(null);
  const admin = can(ADMIN);
  const open = (p) => (p.code === ADMIN ? toast('Администратор рухсати ўзгартирилмайди') : setEdit({ ...p, is_active: String(p.is_active) }));
  const closed = (saved) => (setEdit(null), saved && list.reload());
  return (
    <ListPage
      title="Рухсатлар"
      hint="Қидириш: номи ёки коди"
      list={list}
      match={(p) => [p.name, p.code]}
      onOpen={admin ? open : undefined}
      onAdd={admin ? () => setEdit({ is_active: 'true', grants: [] }) : undefined}
      columns={[
        { key: 'name', label: 'номи' },
        { key: 'code', label: 'коди' },
      ]}
    >
      {edit && (
        <FormModal
          title={edit.id ? 'Рухсатни таҳрирлаш' : 'Янги рухсат'}
          width={edit.is_system ? 460 : 780}
          cols={edit.is_system ? 1 : 3}
          initial={edit}
          fields={[
            { name: 'name', label: 'номи', required: true, placeholder: 'масалан: Кассир' },
            { name: 'code', label: 'коди', required: true, disabled: !!edit.id, placeholder: 'billing.kassir', clean: (s) => s.toLowerCase().replace(/[^a-z0-9._-]/g, '') },
            statusField,
          ]}
          onSave={({ id, name, code, is_active, grants }) => api(id ? `/permissions/${id}` : '/permissions', { method: id ? 'PUT' : 'POST', body: { name, code, grants, is_active: is_active === 'true' } })}
          onClose={closed}
        >
          {(s, set) => (
            <>
              {!edit.is_system && <Picker title="қайси амалларни очади" perms={list.data.filter((p) => p.is_system && p.code !== ADMIN)} value={s.grants} onChange={(v) => set('grants', v)} />}
              <DeleteRow show={edit.id && !edit.is_system} path={`/permissions/${edit.id}`} done={() => closed(true)}>
                Рухсатни ўчириш
              </DeleteRow>
            </>
          )}
        </FormModal>
      )}
    </ListPage>
  );
}

const SHORT = 3; // узун рўйхат жадвални чўзиб юбормасин
function PermissionLines({ perms }) {
  const mobile = useMobile();
  const [all, setAll] = useState(false);
  const more = perms.length - SHORT;
  return (
    <span className="perm-lines">
      {(all ? perms : perms.slice(0, SHORT)).map((p) => (
        <span key={p.code} className={p.is_active ? '' : 'muted'}>
          {p.name} ({p.code})
        </span>
      ))}
      {more > 0 &&
        (mobile ? (
          <span className="muted">яна {more} та</span>
        ) : (
          <button type="button" className="link" onClick={() => setAll(!all)}>
            {all ? 'йиғиш' : `яна ${more} та`}
          </button>
        ))}
    </span>
  );
}

export function RolesPage() {
  const list = useApi('/roles', []);
  const perms = useApi('/permissions', []).data;
  const [edit, setEdit] = useState(null);
  const open = (r) =>
    r.code === 'admin' ? toast('Администратор роли ўзгартирилмайди') : r.allowed ? setEdit({ ...r, is_active: String(r.is_active) }) : toast('Бу ролда ўзингизда йўқ рухсатлар бор', 'err');
  const closed = (saved) => (setEdit(null), saved && list.reload());
  return (
    <ListPage
      title="Роллар"
      hint="Қидириш: роль номи"
      list={list}
      match={(r) => [r.name]}
      onOpen={open}
      onAdd={() => setEdit({ is_active: 'true', permissions: [] })}
      columns={[
        { key: 'name', label: 'номи' },
        { key: 'permissions', label: 'рухсатлари', render: (r) => <PermissionLines perms={perms.filter((p) => r.permissions.includes(p.code))} /> },
      ]}
    >
      {edit && (
        <FormModal
          title={edit.id ? 'Ролни таҳрирлаш' : 'Янги роль'}
          width={780}
          initial={edit}
          fields={[{ name: 'name', label: 'роль номи', required: true, placeholder: 'масалан: ҳисобчи' }, statusField]}
          onSave={({ id, name, permissions, is_active }) => api(id ? `/roles/${id}` : '/roles', { method: id ? 'PUT' : 'POST', body: { name, permissions, is_active: is_active === 'true' } })}
          onClose={closed}
        >
          {(s, set) => (
            <>
              <Picker title="рухсатлари" perms={perms.filter((p) => p.code !== ADMIN)} value={s.permissions} onChange={(v) => set('permissions', v)} />
              <DeleteRow show={edit.id && !edit.is_system} path={`/roles/${edit.id}`} done={() => closed(true)}>
                Ролни ўчириш
              </DeleteRow>
            </>
          )}
        </FormModal>
      )}
    </ListPage>
  );
}

/** Рухсатларни бўлимлар бўйича белгилаш */
function Picker({ title, perms, value, onChange }) {
  const sections = [...new Set(perms.map((p) => p.section))];
  const all = perms.length > 0 && perms.every((p) => value.includes(p.code));
  const toggle = (code, on) => {
    const view = code.replace(/\.[^.]+$/, '.view');
    const next = new Set(value);
    if (on) {
      next.add(code);
      if (perms.some((p) => p.code === view && p.is_system)) next.add(view); // бўлимни кўрмасдан унда ишлаб бўлмайди
    } else next.delete(code);
    onChange([...next]);
  };
  return (
    <fieldset className="sub-block perm-pick">
      <legend>{title}</legend>
      <label>
        <input type="checkbox" checked={all} onChange={() => onChange(all ? [] : perms.map((p) => p.code))} />
        <b>Ҳаммаси</b>
      </label>
      {sections.map((section) => (
        <div key={section} className="perm-row">
          <b>{section}</b>
          <div>
            {perms
              .filter((p) => p.section === section)
              .map((p) => (
                <label key={p.code} title={`${p.name} (${p.code})`} className={p.is_active ? '' : 'muted'}>
                  <input type="checkbox" checked={value.includes(p.code)} onChange={(e) => toggle(p.code, e.target.checked)} />
                  {p.action}
                </label>
              ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}
