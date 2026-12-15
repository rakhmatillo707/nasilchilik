import { useState } from 'react';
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
  const info = useApi('/apply').data; // { enabled, sms }
  const [tab, setTab] = useState('login');
  const [apply, setApply] = useState(NEW_APPLY);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      session.set(await api('/auth/login', { method: 'POST', body: f }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <LoginIntro />
      <main className="login-side">
        <div className="login-card">
          <h2>{tab === 'apply' ? 'Рўйхатдан ўтиш учун ариза' : 'Тизимга кириш'}</h2>
          {info?.enabled && (
            <div className="login-tabs" role="group" aria-label="Кириш ёки ариза">
              {[['login', 'Кириш'], ['apply', 'Ариза ташлаш']].map(([k, label]) => (
                <button key={k} type="button" className={tab === k ? 'active' : ''} aria-pressed={tab === k} onClick={() => setTab(k)}>
                  {label}
                </button>
              ))}
            </div>
          )}
          {tab === 'apply' ? (
            <Apply sms={info?.sms} state={apply} setState={setApply} onLogin={() => setTab('login')} />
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
              {error && <div className="alert">{error}</div>}
              <button className="btn btn-primary btn-block" disabled={busy}>
                {busy ? 'Текширилмоқда…' : 'Кириш'}
              </button>
            </form>
          )}
          {info?.enabled && tab === 'login' && (
            <p className="login-ask">
              Логинингиз йўқми?{' '}
              <button type="button" className="login-link" onClick={() => setTab('apply')}>
                Ариза ташланг
              </button>
            </p>
          )}
          <InstallButton />
        </div>
      </main>
    </div>
  );
}
