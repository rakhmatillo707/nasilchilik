/*
 * SMS юбориш. Калитлар фақат .env да; бир нечтаси берилса, шу тартибда ишлатилади; бири ишламаса (пул, калит, матн) — кейингиси:
 *   TextUp (textup.uz) — TEXTUP_EMAIL, TEXTUP_KEY. Матнлар кабинетда тасдиқланади; тасдиқланмагани рад этилади ва ўрнига
 *     рўйхатдаги кейинги хизмат ишлайди, тасдиқлангач эса ўзи TextUp'га ўтади (NoText).
 *   Ўз телефонимиз (sms-gate.app иловаси ўрнатилган Android) — SMS_GATE_USER, SMS_GATE_PASSWORD. Матн тасдиқлаш шарт эмас, SMS телефондаги SIM'дан кетади.
 *   DevSMS (devsms.uz) — DEVSMS_TOKEN. Код уларнинг тайёр шаблонида кетади.
 *   SMSFLY (smsfly.uz) — SMSFLY_KEY. Демо калит: жами 10 та SMS, ҳар рақамга бир марта, матни фақат SMSFLY_DEMO. Шунинг учун демода
 *     ариза кодсиз олинади, ягона SMS ариза тасдиқланганда кетади.
 *   Eskiz (notify.eskiz.uz) — ESKIZ_EMAIL, ESKIZ_PASSWORD, ESKIZ_FROM.
 * Тартибни SMS_ORDER белгилайди (масалан: smsfly,devsms) — рўйхатда йўқ хизмат ишлатилмайди, калити турса ҳам.
 * Матнлар (codeText, loginText) хизматда тасдиқланган намуна билан сўзма-сўз бир хил бўлиши шарт. DevSMS ва SMSFLY'да
 * тасдиқлангач SMS_TEXTS_OK=1 қилинади. Унгача ариза тасдиқланганда логин-парол ўрнига 6 хонали кириш коди кетади:
 * одам телефон рақами ва шу код билан кириб, ўзига парол қўяди (auth.js).
 * Калит бўлмаса ёки хизмат ишламай қолса (пул ё демо тугади) — ариза SMS кодсиз қабул қилинади (applications.js).
 * Калитсиз компьютерда SMS терминалга ёзилади (синов).
 */
import { HttpError } from './crud.js';

const PROD = process.env.NODE_ENV === 'production';
const { TEXTUP_EMAIL, TEXTUP_KEY, SMS_GATE_USER, SMS_GATE_PASSWORD, DEVSMS_TOKEN, SMSFLY_KEY, ESKIZ_EMAIL, ESKIZ_PASSWORD, ESKIZ_FROM } = process.env;
const TEXTS_OK = process.env.SMS_TEXTS_OK === '1';

const codeText = (code) => `Nasilchilik tizimiga kirish kodi: ${code}. Kodni hech kimga bermang.`;
export const loginText = (login, password) => `Nasilchilik tizimiga arizangiz tasdiqlandi. Login: ${login} Parol: ${password}`;
const SMSFLY_DEMO = (code) => `SMSFLY tizimiga kirish uchun tasdiqlash kodi: ${code}`;

/** Кетган-кетмагани номаълум (жавоб келмади ёки пул ечилган) — SMS етиб борган бўлиши мумкин */
class Unknown extends Error {}
/** Хизматнинг ўзи ишламаяпти (калит, баланс, демо) — бошқа рақамга ҳам кетмайди */
class Down extends Error {}
/** Шу матн хизматда ҳали тасдиқланмаган — бошқа матнлар кетаверади */
class NoText extends Error {}
/** Шу SMS бу хизматдан етиб бормади (оператор рад этди) — хизмат ўчирилмайди, SMS кейингисидан юборилади */
class Next extends Error {}

async function post(url, body, headers) {
  const res = await fetch(url, { method: 'POST', body, headers, signal: AbortSignal.timeout(15000) });
  return { status: res.status, ok: res.ok, data: await res.json().catch(() => null) };
}
const json = (url, fields, headers) =>
  post(url, JSON.stringify(fields), { ...headers, 'Content-Type': 'application/json' }).catch((e) => {
    throw e.name === 'TimeoutError' ? new Unknown('хизмат жавоб бермади') : e;
  });

/* ---------- TextUp ---------- */
async function textup(phone, message) {
  const r = await json('https://sms-api.textup.uz/v1/send', { message, name: 'Nasilchilik', recipients: ['+' + phone] }, { 'X-Email': TEXTUP_EMAIL, 'X-Password': TEXTUP_KEY });
  if (r.ok && r.data?.smsId) return;
  const reason = r.data?.error_message ?? r.data?.error ?? '';
  const why = `TextUp рад этди (${r.status}): ${reason}`;
  throw new (/template not found/i.test(reason) ? NoText : [401, 402, 403].includes(r.status) ? Down : Error)(why);
}

/* ---------- Ўз телефонимиз: сервер буюртмани олади, телефон уни юборади. Кетганини ҳолатидан биламиз ---------- */
const GATE_URL = 'https://api.sms-gate.app/3rdparty/v1/messages';
const GATE_WAIT = 12000;
async function gate(phone, text) {
  const headers = { Authorization: 'Basic ' + Buffer.from(`${SMS_GATE_USER}:${SMS_GATE_PASSWORD}`).toString('base64') };
  // ttl: телефон ўчиқ бўлса, SMS соатлаб кейин эмас, умуман кетмасин
  const r = await json(GATE_URL, { textMessage: { text }, phoneNumbers: ['+' + phone], ttl: 60, priority: 100 }, headers);
  const id = r.data?.id;
  if (!r.ok || !id) throw new ([401, 403].includes(r.status) ? Down : Error)(`Телефон орқали юбориш рад этилди (${r.status}): ${r.data?.message ?? ''}`);
  let state = r.data.state;
  for (const end = Date.now() + GATE_WAIT; Date.now() < end; ) {
    await new Promise((ok) => setTimeout(ok, 1000));
    const s = await fetch(`${GATE_URL}/${id}`, { headers, signal: AbortSignal.timeout(5000) }).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    if (s) state = s.state;
    if (state === 'Sent' || state === 'Delivered') return;
    if (state === 'Failed') throw new Error(`Телефон SMS'ни юбора олмади: ${s?.recipients?.[0]?.error ?? ''}`);
  }
  // телефон ҳали олмаган — бекор қиламиз; олиб улгурган бўлса, кетган-кетмагани номаълум
  const cancelled = state === 'Pending' && (await fetch(`${GATE_URL}/${id}`, { method: 'DELETE', headers, signal: AbortSignal.timeout(5000) }).then((x) => x.ok).catch(() => false));
  throw cancelled ? new Error('SMS юборадиган телефон алоқада эмас') : new Unknown(`Телефон SMS ҳолатини айтмади (${state})`);
}

/* ---------- DevSMS ---------- */
async function devsms(fields) {
  const r = await json('https://devsms.uz/api/sms/send', fields, { Authorization: `Bearer ${DEVSMS_TOKEN}` });
  if (r.ok && r.data?.success === true) return;
  const why = `DevSMS рад этди (${r.status}): ${r.data?.error ?? ''}${r.data?.hint ? ' | ' + JSON.stringify(r.data.hint) : ''}`;
  if (r.data?.charged === true) throw new Unknown(why);
  throw [401, 402].includes(r.status) || /balans/i.test(r.data?.error ?? '') ? new Down(why) : new Error(why);
}

/* ---------- SMSFLY (REST API v1.4): рад этса ҳам 200 қайтаради, сабаби reason да ---------- */
const FLY = 'https://api.smsfly.uz';
const FLY_WAIT = 10000;
const FLY_FAILED = ['UNDELIV', 'EXPIRED', 'REJECTD', 'FAILED'];
async function smsfly(phone, message) {
  const r = await json(FLY + '/send', { phone, message }, { 'X-API-Key': SMSFLY_KEY });
  if (r.data?.success !== true) {
    const reason = r.data?.reason ?? r.status;
    const why = `SMSFLY рад этди: ${reason}`;
    // калит, демо лимити ёки шаблон — хизмат ҳаммага ишламайди; ERROR_API_KEY нотўғри рақамга ҳам келади — у сабаб ўчирилмайди
    if (['TRIAL_SPENT', 'TEMPLATE_MISMATCH', 'SMS_LIMIT_EXCEEDED'].includes(reason)) throw new Down(why);
    if (reason === 'ALREADY_PROCESSED') throw new Unknown(why); // такрор сўров: аввалгиси кетган бўлиши мумкин — иккинчи SMS юборилмасин
    if (['NUMBER_ALREADY_USED', 'SEND_FAILED'].includes(reason)) throw new Next(why);
    throw new Error(why);
  }
  // Оператор жавобини бир оз кутамиз: рад этса, SMS кейинги хизматдан кетади. Жавоб келмаса — кетган деб ҳисоблаймиз
  const id = r.data.smsLogId;
  if (!id) return;
  for (const end = Date.now() + FLY_WAIT; Date.now() < end; ) {
    await new Promise((ok) => setTimeout(ok, 1500));
    const s = await fetch(`${FLY}/sms-status/${id}`, { headers: { 'X-API-Key': SMSFLY_KEY }, signal: AbortSignal.timeout(5000) })
      .then((x) => (x.ok ? x.json() : null))
      .catch(() => null);
    const st = s?.fallbackDeliveryStatus ?? s?.deliveryStatus;
    if (st === 'DELIVRD') return;
    if (FLY_FAILED.includes(st) || s?.status === 'FAILED') throw new Next(`SMSFLY: SMS етиб бормади (${st ?? s?.status})`);
  }
}

/* ---------- Eskiz ---------- */
const ESKIZ_URL = 'https://notify.eskiz.uz/api';
const form = (path, fields, token) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  return post(ESKIZ_URL + path, body, token ? { Authorization: `Bearer ${token}` } : {});
};
let token = null;
async function eskizLogin() {
  const r = await form('/auth/login', { email: ESKIZ_EMAIL, password: ESKIZ_PASSWORD });
  if (!r.ok || !r.data?.data?.token) throw new Down(`Eskiz'га кириб бўлмади (${r.status})`);
  return (token = r.data.data.token);
}
async function eskiz(phone, message) {
  const send = (t) => form('/message/sms/send', { mobile_phone: phone, message, from: ESKIZ_FROM || '4546' }, t);
  let r = await send(token || (await eskizLogin()));
  if (r.status === 401) r = await send(await eskizLogin()); // токен муддати тугаган
  if (!r.ok || r.data?.status === 'error') throw new Error(`Eskiz рад этди (${r.status}): ${JSON.stringify(r.data?.message ?? null)}`);
}

/* ---------- Қайси хизмат ---------- */
const print = async (phone, message) => console.warn(`[SMS синов] +${phone}: ${message}`);
const providers = [
  TEXTUP_EMAIL && TEXTUP_KEY && { name: 'textup', code: (phone, code) => textup(phone, codeText(code)), login: textup },
  SMS_GATE_USER && SMS_GATE_PASSWORD && { name: 'gate', code: (phone, code) => gate(phone, codeText(code)), login: gate },
  DEVSMS_TOKEN && {
    name: 'devsms',
    code: (phone, code) => devsms({ phone, type: 'universal_otp', template_type: 3, service_name: 'Nasilchilik', otp_code: code }),
    login: TEXTS_OK && ((phone, message) => devsms({ phone, type: 'sms', message })),
    entry: (phone, code) => devsms({ phone, type: 'universal_otp', template_type: 4, service_name: 'Nasilchilik', otp_code: code }),
  },
  SMSFLY_KEY && (TEXTS_OK ? { name: 'smsfly', code: (phone, code) => smsfly(phone, codeText(code)), login: smsfly } : { name: 'smsfly', entry: (phone, code) => smsfly(phone, SMSFLY_DEMO(code)) }),
  ESKIZ_EMAIL && ESKIZ_PASSWORD && { name: 'eskiz', code: (phone, code) => eskiz(phone, codeText(code)), login: eskiz },
].filter(Boolean);
// SMS_ORDER=smsfly,devsms — фақат шу хизматлар, шу тартибда (бўлмаса — юқоридаги тартиб, калити борларнинг ҳаммаси)
const ORDER = (process.env.SMS_ORDER ?? '').split(',').map((x) => x.trim()).filter(Boolean);
if (ORDER.length) {
  const all = providers.splice(0);
  for (const n of ORDER) all.filter((p) => p.name === n).forEach((p) => providers.push(p));
}
if (!providers.length && !PROD) providers.push({ code: (phone, code) => print(phone, codeText(code)), login: print, test: true });

const RETRY = 10 * 60 * 1000; // ишламаган хизмат ёки тасдиқланмаган матн 10 дақиқадан кейин қайта синаб кўрилади
const until = new Map(); // хизмат ёки унинг битта функцияси → қачонгача ўчиқ
const on = (x) => Date.now() >= (until.get(x) ?? 0);
const pick = (kind, tried = []) => providers.find((p) => p[kind] && on(p) && on(p[kind]) && !tried.includes(p));

/** SMS ўрнига терминалга ёзиладиган синов режими */
export const SMS_TEST = !!providers[0]?.test;
/** Аризада рақамни код билан тасдиқлатиб бўладими; бўлмаса ариза кодсиз олинади */
export const smsOn = () => !!pick('code');
/** Ариза тасдиқлангач нима кетади: 'text' — логин ва парол, 'code' — бир марталик кириш коди, null — ҳеч нарса */
export const approveSms = () => (pick('login') ? 'text' : pick('entry') ? 'code' : null);

/** Логин-парол SMS'и кетмаса, ўрнига кириш коди юбориб бўладими */
export const entryOn = () => !!pick('entry');

/** Кетмаса HttpError ташлайди; сабаби фақат серверда ёзилади */
async function attempt(kind, args, tried = []) {
  const p = pick(kind, tried);
  if (!p) throw new HttpError(503, 'SMS хизмати ҳозир ишламаяпти');
  try {
    await p[kind](...args);
  } catch (e) {
    console.error('SMS кетмади:', e.message);
    if (e instanceof Down) until.set(p, Date.now() + RETRY);
    if (e instanceof NoText) until.set(p[kind], Date.now() + RETRY);
    const next = [...tried, p];
    if ((e instanceof Down || e instanceof NoText || e instanceof Next) && pick(kind, next)) return attempt(kind, args, next);
    throw Object.assign(new HttpError(502, 'SMS юборилмади. Бироздан сўнг қайта уриниб кўринг'), { unknown: e instanceof Unknown });
  }
}

/** phone: 998901234567 */
export const sendCode = (phone, code) =>
  attempt('code', [phone, code]).catch((e) => {
    // SMS етиб борган бўлиши мумкин: код кучида қолсин, келмаса бир дақиқадан кейин янгиси сўралади
    if (!e.unknown) throw e;
  });

/** Бир марталик кириш коди; етиб борган-бормагани номаълум бўлса хатосида unknown бўлади */
export const sendEntry = (phone, code) => attempt('entry', [phone, code]);

export const sendLogin = (phone, login, password) => attempt('login', [phone, loginText(login, password)]);
