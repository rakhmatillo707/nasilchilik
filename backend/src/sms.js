/*
 * SMS юбориш — Eskiz (notify.eskiz.uz). Калитлар .env да: ESKIZ_EMAIL, ESKIZ_PASSWORD, ESKIZ_FROM.
 * Калит берилмаган бўлса: production'да ариза SMS кодсиз қабул қилинади (applications.js), компьютерда эса SMS терминалга ёзилади (синов).
 * Матнлар Eskiz'да тасдиқланган намуна билан бир хил бўлиши шарт — ўзгартирсангиз, қайта тасдиқлатинг.
 */
import { HttpError } from './crud.js';

const PROD = process.env.NODE_ENV === 'production';
const URL_BASE = 'https://notify.eskiz.uz/api';
const { ESKIZ_EMAIL, ESKIZ_PASSWORD, ESKIZ_FROM } = process.env;

const ready = !!(ESKIZ_EMAIL && ESKIZ_PASSWORD);
/** SMS ўрнига терминалга ёзиладиган синов режими */
export const SMS_TEST = !ready && !PROD;
export const SMS_ON = ready || SMS_TEST;

export const codeText = (code) => `Nasilchilik tizimiga kirish kodi: ${code}. Kodni hech kimga bermang.`;
export const loginText = (login, password) => `Nasilchilik tizimiga arizangiz tasdiqlandi. Login: ${login} Parol: ${password}`;

let token = null;
async function post(path, fields, auth) {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  const res = await fetch(URL_BASE + path, { method: 'POST', body, headers: auth ? { Authorization: `Bearer ${auth}` } : {}, signal: AbortSignal.timeout(15000) });
  return { status: res.status, ok: res.ok, data: await res.json().catch(() => null) };
}
async function login() {
  const r = await post('/auth/login', { email: ESKIZ_EMAIL, password: ESKIZ_PASSWORD });
  if (!r.ok || !r.data?.data?.token) throw new Error(`Eskiz'га кириб бўлмади (${r.status})`);
  return (token = r.data.data.token);
}

/** phone: 998901234567. Кетмаса HttpError ташлайди; сабаби фақат серверда ёзилади */
export async function sendSms(phone, message) {
  if (SMS_TEST) return console.warn(`[SMS синов] +${phone}: ${message}`);
  if (!ready) throw new HttpError(503, 'SMS хизмати ҳали уланмаган');
  try {
    const send = (t) => post('/message/sms/send', { mobile_phone: phone, message, from: ESKIZ_FROM || '4546' }, t);
    let r = await send(token || (await login()));
    if (r.status === 401) r = await send(await login()); // токен муддати тугаган
    if (!r.ok || r.data?.status === 'error') throw new Error(`Eskiz рад этди (${r.status}): ${JSON.stringify(r.data?.message ?? null)}`);
  } catch (e) {
    console.error('SMS кетмади:', e.message);
    throw new HttpError(502, 'SMS юборилмади. Бироздан сўнг қайта уриниб кўринг');
  }
}
