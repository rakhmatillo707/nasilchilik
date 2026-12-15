import { useEffect, useState } from 'react';
import { api } from '../api.js';

/*
 * Ариза ташлаш: исм ва телефон → SMS код → юборилди (сервери: backend/src/applications.js).
 * SMS хизмати уланмаган бўлса (sms=false), код сўралмайди: администратор рақамга ўзи қўнғироқ қилади.
 */
const CODE = 6;
const RESEND = 60;

/** '901234567' → '90 123 45 67' */
const fmtPhone = (d) => [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
/** +998 билан қўйилган рақам ҳам қабул қилинади */
const cleanPhone = (v) => {
  const d = v.replace(/\D/g, '');
  return (d.length >= 12 && d.startsWith('998') ? d.slice(3) : d).slice(0, 9);
};

export const NEW_APPLY = { step: 'form', name: '', phone: '', code: '', sentAt: 0, sentTo: '', test: '' };

/** Ҳолат Login'да туради: «Кириш»га ўтиб қайтганда ёзилгани йўқолмайди */
export function Apply({ sms, state: s, setState, onLogin }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (patch) => setState((old) => ({ ...old, ...patch }));
  const number = `+998 ${fmtPhone(s.phone)}`;

  const run = async (action, patch) => {
    setBusy(true);
    setError(null);
    try {
      set(patch(await action()));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const post = (path, body) => api(path, { method: 'POST', body });
  const send = () => run(() => post('/apply/code', { phone: s.phone }), (r) => ({ step: 'code', code: '', sentAt: Date.now(), sentTo: s.phone, test: r.test_code || '' }));
  const submit = (e) => {
    e.preventDefault();
    if (s.step === 'code') return s.code.length === CODE ? run(() => post('/apply', { phone: s.phone, code: s.code, full_name: s.name }), () => ({ step: 'done' })) : setError(`SMS'даги ${CODE} та рақамни киритинг`);
    if (s.name.trim().length < 3) return setError('Исм ва фамилиянгизни киритинг');
    if (s.phone.length !== 9) return setError('Телефон рақамини тўлиқ киритинг, масалан: 90 123 45 67');
    if (!sms) return run(() => post('/apply', { phone: s.phone, full_name: s.name }), () => ({ step: 'done' }));
    // рақам ўзгармаган ва код яқинда кетган — янгисини сўрамаймиз
    if (s.sentTo === s.phone && Date.now() - s.sentAt < RESEND * 1000) return setError(null), set({ step: 'code' });
    send();
  };

  if (s.step === 'done')
    return (
      <div className="apply-done" role="status">
        <svg viewBox="0 0 48 48" width="56" height="56" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="24" cy="24" r="22" />
          <path d="M15 24.5l6.2 6.2L33.5 18" />
        </svg>
        <h2>Аризангиз юборилди</h2>
        <p>
          {sms ? (
            <>Администратор кўриб чиққач, <b>{number}</b> рақамига логин ва парол SMS орқали келади.</>
          ) : (
            <>Администратор <b>{number}</b> рақамига қўнғироқ қилиб, логин ва паролингизни айтади.</>
          )}
        </p>
        <button type="button" className="btn btn-primary btn-block" onClick={() => (setState(NEW_APPLY), onLogin())}>
          Кириш ойнасига қайтиш
        </button>
      </div>
    );

  return (
    <form className="login-form" onSubmit={submit} noValidate>
      {s.step === 'form' ? (
        <>
          <p className="login-lead">{sms ? 'Рақамингизга тасдиқлаш коди юборилади.' : 'Администратор сизга шу рақамга қўнғироқ қилади.'}</p>
          <div className="field">
            <label htmlFor="apply-name">Исм ва фамилия</label>
            <input key="name" id="apply-name" autoFocus autoComplete="name" autoCapitalize="words" maxLength={100} value={s.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div className="field">
            <label htmlFor="apply-phone">Телефон рақами</label>
            <div className="phone-box">
              <span aria-hidden="true">+998</span>
              <input id="apply-phone" type="tel" inputMode="numeric" autoComplete="tel" placeholder="90 123 45 67" value={fmtPhone(s.phone)} onChange={(e) => set({ phone: cleanPhone(e.target.value) })} />
            </div>
          </div>
        </>
      ) : (
        <>
          <p className="login-lead">
            <b>{number}</b> рақамига SMS код юборилди.{' '}
            <button type="button" className="login-link" disabled={busy} onClick={() => (setError(null), set({ step: 'form' }))}>
              Рақамни ўзгартириш
            </button>
          </p>
          {s.test && <p className="login-test">Синов режими: SMS кетмайди. Код: <b>{s.test}</b></p>}
          <div className="field">
            <label htmlFor="apply-code">SMS'даги код</label>
            <input key="code" id="apply-code" className="code-input" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={CODE} placeholder={'•'.repeat(CODE)} value={s.code} onChange={(e) => set({ code: e.target.value.replace(/\D/g, '').slice(0, CODE) })} />
          </div>
        </>
      )}
      {error && <div className="alert" role="alert">{error}</div>}
      <button className="btn btn-primary btn-block" disabled={busy}>
        {s.step === 'form' ? (busy ? 'Юборилмоқда…' : sms ? 'SMS код олиш' : 'Аризани юбориш') : busy ? 'Текширилмоқда…' : 'Аризани юбориш'}
      </button>
      {s.step === 'code' && <Resend key={s.sentAt} since={s.sentAt} busy={busy} onClick={send} />}
    </form>
  );
}

/** Код келмаса қайта юбориш; бир дақиқада бир марта */
function Resend({ since, busy, onClick }) {
  const left = () => Math.max(0, RESEND - Math.floor((Date.now() - since) / 1000));
  const [sec, setSec] = useState(left);
  useEffect(() => {
    const t = setInterval(() => setSec(left()), 500);
    return () => clearInterval(t);
  }, []);
  return sec > 0 ? (
    <p className="login-note">Код келмадими? {sec} сониядан кейин қайта юбориш мумкин</p>
  ) : (
    <button type="button" className="login-link center" disabled={busy} onClick={onClick}>
      Кодни қайта юбориш
    </button>
  );
}
