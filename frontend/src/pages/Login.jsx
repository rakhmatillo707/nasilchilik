import { useRef, useState } from 'react';
import { api, session, useApi } from '../api.js';
import { PasswordInput } from '../components/ui.jsx';
import { InstallButton } from '../components/install.jsx';
import { Apply, NEW_APPLY } from './Apply.jsx';
import { LoginIntro } from './LoginIntro.jsx';
import './login.css';

export default function Login() {
  const [f, setF] = useState({ username: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(null); // SMS коди тўғри: { username, password } — энди ўзига парол қўяди
  const info = useApi('/apply').data; // { enabled, sms, approve_sms }
  const [tab, setTab] = useState('login');
  const [section, setSection] = useState('login'); // 'login' — форма кўринади; бўлим танланса, форма ўрнида фақат ўша бўлим
  const card = useRef(null);
  const [apply, setApply] = useState(NEW_APPLY);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      session.set(await api('/auth/login', { method: 'POST', body: fresh ? { ...f, new_password: fresh.password } : f }));
    } catch (err) {
      if (err.data?.set_password) setFresh({ username: err.data.username, password: '' });
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  // ёзилган логин ва ариза йўқолмаслиги учун форма ўчирилмайди, фақат яширилади
  const openLogin = () => {
    setTab('login');
    setSection('login');
    requestAnimationFrame(() => card.current?.querySelector('input')?.focus());
  };

  return (
    <div className="login-page" data-tab={section}>
      <LoginIntro tab={section} setTab={setSection} onLogin={openLogin} />
      <main className="login-side" hidden={section !== 'login'}>
        <div className="login-card" ref={card}>
          <h2>{tab === 'apply' ? 'Рўйхатдан ўтиш учун ариза' : fresh ? 'Ўзингизга парол қўйинг' : 'Тизимга кириш'}</h2>
          {tab === 'apply' ? (
            <Apply sms={info?.sms} approveSms={info?.approve_sms} state={apply} setState={setApply} onLogin={() => setTab('login')} />
          ) : fresh ? (
            <form className="login-form" onSubmit={submit}>
              <p className="login-lead">
                Код тўғри. Логинингиз: <b>{fresh.username}</b>. Кейинги сафар логин ёки телефон рақамингиз ва шу парол билан кирасиз.
              </p>
              <input type="hidden" autoComplete="username" value={fresh.username} readOnly />
              <div className="field">
                <label htmlFor="new-password">Янги парол (камида 8 белги)</label>
                <PasswordInput key="new" id="new-password" autoFocus autoComplete="new-password" minLength={8} value={fresh.password} onChange={(e) => setFresh({ ...fresh, password: e.target.value })} required />
              </div>
              {error && <div className="alert">{error}</div>}
              <button className="btn btn-primary btn-block" disabled={busy}>
                {busy ? 'Сақланмоқда…' : 'Сақлаш ва кириш'}
              </button>
              <button type="button" className="login-link center" onClick={() => (setFresh(null), setError(null))}>
                Орқага
              </button>
            </form>
          ) : (
            <form className="login-form" onSubmit={submit}>
              <div className="field">
                <label htmlFor="username">Логин</label>
                <input id="username" autoFocus autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required />
              </div>
              <div className="field">
                <label htmlFor="password">Парол</label>
                <PasswordInput id="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
              </div>
              {info?.approve_sms === 'code' && <p className="muted small">SMS'да код келган бўлса: логин — телефон рақамингиз, парол — шу код.</p>}
              {error && <div className="alert">{error}</div>}
              <button className="btn btn-primary btn-block" disabled={busy}>
                {busy ? 'Текширилмоқда…' : 'Кириш'}
              </button>
            </form>
          )}
          {info?.enabled && tab === 'login' && !fresh && (
            <div className="login-ask">
              <span>Логинингиз йўқми?</span>
              <button type="button" className="btn btn-block" onClick={() => setTab('apply')}>
                Ариза ташлаш
              </button>
            </div>
          )}
          {tab === 'apply' && apply.step !== 'done' && (
            <button type="button" className="login-link center" onClick={() => setTab('login')}>
              Логиним бор, кириш
            </button>
          )}
          <InstallButton />
        </div>
      </main>
    </div>
  );
}
