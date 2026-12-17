import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, can, ADMIN, session, useApi, fmtDate } from '../api.js';
import { EyeButton, FormModal, Phone, ask, toast } from '../components/ui.jsx';
import { readPhoto } from '../components/photo.jsx';
import { Glyph, signOut } from '../components/mobile.jsx';
import { Avatar } from '../components/avatar.jsx';
import { PHONE } from './Farmers.jsx';
import { PasswordModal, roleOpts } from './Users.jsx';

const save = async (body) => {
  const user = await api('/auth/profile', { method: 'PUT', body });
  session.set({ user });
  return user;
};

/** Ўз пароли: фақат «кўз» босилганда сервердан олинади */
function OwnPassword() {
  const [text, setText] = useState(null);
  const toggle = async () => {
    if (text) return setText(null);
    try {
      const { password } = await api('/auth/password');
      if (password) setText(password);
      else toast('Паролни кўриш учун бир марта чиқиб, қайта киринг', 'err');
    } catch (e) {
      toast(e.message, 'err');
    }
  };
  return (
    <span className="own-pwd">
      {text || '••••••••'}
      <EyeButton shown={!!text} onClick={toggle} />
    </span>
  );
}

export default function ProfilePage({ user }) {
  const admin = can(ADMIN, user);
  const roles = useApi(admin ? '/roles' : null, []).data;
  const [edit, setEdit] = useState(false);
  const [pwd, setPwd] = useState(false);
  const [busy, setBusy] = useState(false);

  const setPhoto = async (get, done) => {
    setBusy(true);
    try {
      await save({ photo: await get() });
      toast(done);
    } catch (e) {
      toast(e.message, 'err');
    } finally {
      setBusy(false);
    }
  };
  const onFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // айни файлни қайта танлаш мумкин бўлсин
    if (file) setPhoto(() => readPhoto(file, 400, true), 'Расм сақланди');
  };
  const removePhoto = async () => {
    if (await ask({ tone: 'danger', title: 'Расм ўчирилсинми?', text: 'Профилингизда расм ўрнига исмингиз ҳарфлари кўринади.', ok: 'Ўчириш' })) setPhoto(() => null, 'Расм ўчирилди');
  };

  const saveForm = async ({ full_name, username, phone, position, role }) => {
    if (role !== user.role && !(await ask({ tone: 'warn', title: 'Роль ўзгартирилсинми?', text: 'Администратор ҳуқуқингиз йўқолади. Уни фақат бошқа администратор қайтара олади.', ok: 'Ўзгартириш' })))
      throw new Error('Сақланмади: роль ўзгариши бекор қилинди');
    return save({ full_name, username, phone, position, role });
  };
  const info = [
    ['user', 'Ф.И.Ш', user.full_name],
    ['user', 'Логин', user.username],
    ['key', 'Парол', <OwnPassword key={pwd} />],
    ['call', 'Телефон рақами', user.phone && <Phone value={user.phone} />],
    ['inseminators', 'Лавозими', user.position],
    ['users', 'Роли', user.role_name],
    ['today', 'Рўйхатга олинган', fmtDate(user.created_at)],
    ...(user.can_subscribe || user.paid_until ? [['subscription', 'Обуна', <>{user.paid_until ? `${fmtDate(user.paid_until)} гача` : 'йўқ'} <Link to="/subscription">{user.can_subscribe ? 'обуна олиш ёки узайтириш' : 'кўриш'}</Link></>]] : []),
  ];

  return (
    <div className="profile">
      <div className="profile-cover" />
      <div className="profile-top">
        <Avatar user={user} className="avatar-xl" />
        <div className="profile-name">
          <h2>{user.full_name || user.username}</h2>
          <small>{user.position || user.role_name}</small>
        </div>
        <div className="profile-photo">
          <label className={'btn' + (busy ? ' busy' : '')}>
            <Glyph name="camera" size={20} />
            {busy ? 'Сақланмоқда…' : user.photo ? 'Расмни алмаштириш' : 'Расм қўйиш'}
            <input type="file" accept="image/*" disabled={busy} onChange={onFile} />
          </label>
          {user.photo && (
            <button type="button" className="btn danger" disabled={busy} onClick={removePhoto}>
              Расмни ўчириш
            </button>
          )}
        </div>
      </div>
      <dl className="profile-info">
        {info.map(([icon, label, value]) => (
          <div key={label}>
            <span className="menu-ico">
              <Glyph name={icon} size={24} />
            </span>
            <dt>{label}</dt>
            <dd>{value || <span className="muted">киритилмаган</span>}</dd>
          </div>
        ))}
      </dl>
      <div className="profile-acts">
        <button type="button" className="btn btn-primary" onClick={() => setEdit(true)}>
          <Glyph name="edit" size={20} /> Таҳрирлаш
        </button>
        <button type="button" className="btn" onClick={() => setPwd(true)}>
          <Glyph name="key" size={20} /> Паролни алмаштириш
        </button>
        <button type="button" className="btn danger out" onClick={signOut}>
          <Glyph name="out" size={20} /> Чиқиш
        </button>
      </div>
      {edit && (
        <FormModal
          title="Профилни таҳрирлаш"
          width={460}
          cols={1}
          initial={{ id: user.id, full_name: user.full_name || '', username: user.username, phone: user.phone || '', position: user.position || '', role: user.role }}
          fields={[
            { name: 'full_name', label: 'Ф.И.Ш' },
            { name: 'username', label: 'логин (тизимга шу ном билан кирасиз)', required: true },
            { name: 'phone', label: 'телефон рақами', ...PHONE },
            { name: 'position', label: 'лавозими' },
            // «фақат ўзиники» роли картага боғланади — уни бошқа администратор «Фойдаланувчилар»да беради
            admin && { name: 'role', label: 'роли', type: 'select', options: roleOpts(roles.filter((r) => !r.scope), user.role), required: true },
          ]}
          onSave={saveForm}
          onClose={() => setEdit(false)}
        />
      )}
      {pwd && <PasswordModal onClose={() => setPwd(false)} />}
    </div>
  );
}
