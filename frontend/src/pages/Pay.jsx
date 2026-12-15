import { useEffect, useState } from 'react';
import { api, fmtDate, fmtNum, session, useApi } from '../api.js';
import { toast } from '../components/ui.jsx';
import { signOut } from '../components/mobile.jsx';

/* Click орқали йиллик обуна (backend/src/click.js) */
const refresh = () => api('/auth/me').then((user) => (session.set({ user }), user));

/** Click саҳифасига олиб ўтади; тўлагач, Click фойдаланувчини сайтга қайтаради */
export function PayButton({ label = 'Click орқали тўлаш', className = 'btn btn-primary' }) {
  const [busy, setBusy] = useState(false);
  const pay = async () => {
    setBusy(true);
    try {
      window.location.href = (await api('/subscription/pay', { method: 'POST' })).url;
    } catch (e) {
      toast(e.message, 'err');
      setBusy(false);
    }
  };
  // Click'дан «орқага» қайтилса, тугма яна ишласин
  useEffect(() => {
    const back = () => setBusy(false);
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);
  return (
    <button type="button" className={className} disabled={busy} onClick={pay}>
      {busy ? 'Click очилмоқда…' : label}
    </button>
  );
}

/** Обуна тўланмагунча бошқа бўлимлар ўрнида шу саҳифа туради */
export default function PayPage({ user }) {
  const { data, error } = useApi('/subscription');
  const [busy, setBusy] = useState(false);
  // тўлов тасдиғи Click'дан бир неча сония кейин келиши мумкин — ўзи очилади
  useEffect(() => {
    const t = setInterval(() => document.hidden || refresh().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, []);
  const check = async () => {
    setBusy(true);
    try {
      if ((await refresh()).needs_payment) toast('Тўлов ҳали келмади. Бир дақиқадан сўнг қайта текширинг', 'err');
    } catch (e) {
      toast(e.message, 'err');
    }
    setBusy(false);
  };
  return (
    <main className="pay-page">
      <div className="pay-card">
        <img src="/icons/logo.svg" alt="" width="56" height="56" />
        <h2>{user.paid_until ? 'Обуна муддати тугади' : 'Обунани тўланг'}</h2>
        <p className="muted">
          {user.paid_until ? `Обунангиз ${fmtDate(user.paid_until)} куни тугаган. Давом этиш учун янги йилга тўланг.` : 'Аризангиз тасдиқланган. Тизимдан фойдаланиш учун бир йиллик обунани тўланг.'}
        </p>
        {error && <div className="alert">{error}</div>}
        <p className="pay-price">
          <b>{data ? fmtNum(data.price) : '…'} сўм</b> <span className="muted">/ 1 йил</span>
        </p>
        <PayButton />
        <button type="button" className="btn" disabled={busy} onClick={check}>
          {busy ? 'Текширилмоқда…' : 'Тўладим, текшириш'}
        </button>
        <button type="button" className="pay-out" onClick={signOut}>
          {user.full_name || user.username} — чиқиш
        </button>
      </div>
    </main>
  );
}
