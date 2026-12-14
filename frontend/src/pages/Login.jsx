import { useState } from 'react';
import { api, session } from '../api.js';
import { PasswordInput } from '../components/ui.jsx';
import { InstallButton } from '../components/install.jsx';

export default function Login() {
  const [f, setF] = useState({ username: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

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
      <form className="login-card" onSubmit={submit}>
        <div className="brand dark">
          <img className="logo" src="/icons/logo.svg" alt="" />
          <div>
            <b>Насилчилик</b>
            <small>ахборот тизими</small>
          </div>
        </div>
        <h2>Тизимга кириш</h2>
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
        <InstallButton />
      </form>
    </div>
  );
}
