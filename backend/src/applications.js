import { Router } from 'express';
import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { q, one, tx } from './db.js';
import { HttpError } from './crud.js';
import { checkRole, checkTarget, linkFor, need } from './roles.js';
import { createUser, dropEntryCode, hmac, newEntryCode } from './auth.js';
import { CLICK_ON } from './click.js';
import { SMS_TEST, smsOn, approveSms, entryOn, loginText, sendCode, sendEntry, sendLogin } from './sms.js';

/*
 * Ариза: рақам SMS код билан тасдиқланади → администратор кўради → логин ва паролни ўзи ёзиб тасдиқлайди → фойдаланувчи яратилади ва SMS ўзи кетади: логин-парол ёки бир марталик кириш коди (approveSms). Кетмаса — администратор айтади.
 * SMS хизмати уланмаган, ишламай қолган ёки шу рақамга юбора олмаган бўлса ариза кодсиз қабул қилинади: рақамни администратор қўнғироқ қилиб текширади, паролни ҳам ўзи айтади.
 * SMS пуллик, шунинг учун чекловлар бор: битта рақамга дақиқада 1 та ва кунига 5 та, бутун тизимда кунига SMS_DAILY_LIMIT та.
 */
const RESEND_SEC = 60;
const PER_DAY = 5;
const TRIES = 5;
const MAX_OPEN = 300; // SMS'сиз: кўриб чиқилмаган аризалар шундан ошса, янгиси олинмайди
const DAILY_LIMIT = Number(process.env.SMS_DAILY_LIMIT) || 200;

const phoneOf = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  const full = d.length === 9 ? '998' + d : d;
  if (!/^998\d{9}$/.test(full)) throw new HttpError(400, 'Телефон рақамини тўлиқ киритинг, масалан: 90 123 45 67');
  return full;
};
const nameOf = (v) => {
  const name = String(v ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 100) throw new HttpError(400, 'Исм ва фамилиянгизни киритинг');
  return name;
};
// Паспорт ва манзил: илованинг эски версияси (1.0.2) уларни юбормайди — унда бўш қолади, юборилса текширилади
const CYR = 'АВЕКМНОРСТУХ', LAT = 'ABEKMHOPCTYX'; // кўриниши бир хил ҳарфлар
const passportOf = (v) => {
  if (v === undefined) return null;
  const p = String(v ?? '').toUpperCase().replace(/[\s-]/g, '').replace(/[А-Я]/g, (c) => LAT[CYR.indexOf(c)] || c);
  if (!/^[A-Z]{2}\d{7}$/.test(p)) throw new HttpError(400, 'Паспорт серияси ва рақамини тўлиқ киритинг, масалан: AB1234567');
  return p;
};
const addressOf = (v) => {
  if (v === undefined) return null;
  const a = String(v ?? '').trim().replace(/\s+/g, ' ');
  if (a.length < 5 || a.length > 200) throw new HttpError(400, 'Манзилингизни тўлиқ киритинг');
  return a;
};
const codeHash = (phone, code) => hmac(`apply:${phone}:${code}`);
const hasUser = async (phone) => !!(await one(`SELECT id FROM users WHERE username=$1 OR right(regexp_replace(coalesce(phone,''), '\\D', '', 'g'), 9)=right($1, 9) LIMIT 1`, [phone]));

const limiter = (limit) =>
  rateLimit({ windowMs: 60 * 60 * 1000, limit, standardHeaders: 'draft-7', legacyHeaders: false, message: { error: 'Жуда кўп уриниш. Бир соатдан сўнг қайта уриниб кўринг' } });

/* ---------- Ариза берувчига (логинсиз) ---------- */
export const applyPublic = Router();
applyPublic.get('/', (_req, res) => res.json({ enabled: true, sms: smsOn(), login_sms: approveSms() === 'text', approve_sms: approveSms(), click: CLICK_ON }));

/** Рақам тасдиқланмаган ариза: борини ўзгартирмаймиз ва рақам рўйхатда бор-йўқлигини айтмаймиз */
async function saveUnverified({ name, phone, passport, address }) {
  const { n } = await one(`SELECT count(*)::int AS n FROM applications WHERE status='new'`);
  if (n >= MAX_OPEN) throw new HttpError(503, 'Ҳозир аризалар жуда кўп. Кейинроқ уриниб кўринг');
  await q(`INSERT INTO applications(full_name, phone, passport, address) VALUES ($1,$2,$3,$4) ON CONFLICT (phone) WHERE status='new' DO NOTHING`, [name, phone, passport, address]);
}
const personOf = (body) => ({ phone: phoneOf(body?.phone), name: nameOf(body?.full_name), passport: passportOf(body?.passport), address: addressOf(body?.address) });

applyPublic.post('/code', limiter(10), async (req, res) => {
  const phone = phoneOf(req.body?.phone);
  // ариза маълумотлари ҳам келса, SMS кетмаганда у кодсиз қабул қилинади (илованинг 1.0.3 гача версияси фақат рақамни юборади)
  const person = req.body?.full_name === undefined ? null : personOf(req.body);
  const withoutCode = async () => (await saveUnverified(person), res.status(201).json({ ok: true, sent: false }));
  if (!smsOn()) {
    if (person) return withoutCode();
    throw new HttpError(503, 'SMS хизмати ҳозир ишламаяпти. Саҳифани қайта очиб, аризани кодсиз юборинг');
  }
  const { n } = await one(`SELECT coalesce(sum(sent_count),0)::int AS n FROM sms_codes WHERE sent_at > now() - interval '1 day'`);
  if (n >= DAILY_LIMIT) {
    console.error(`SMS кунлик чегараси тугади (${DAILY_LIMIT})`);
    throw new HttpError(503, 'Бугун аризалар жуда кўп. Эртага уриниб кўринг');
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  // чеклов ва ёзув битта сўровда: бир вақтда келган икки сўровдан фақат бири ўтади
  const row = await one(
    `INSERT INTO sms_codes AS s (phone, code_hash, expires_at) VALUES ($1,$2, now() + interval '10 minutes')
     ON CONFLICT (phone) DO UPDATE SET code_hash=excluded.code_hash, expires_at=excluded.expires_at, attempts=0, sent_at=now(),
       sent_count = CASE WHEN s.first_at < now() - interval '1 day' THEN 1 ELSE s.sent_count + 1 END,
       first_at = CASE WHEN s.first_at < now() - interval '1 day' THEN now() ELSE s.first_at END
     WHERE s.sent_at <= now() - make_interval(secs => $3) AND (s.first_at < now() - interval '1 day' OR s.sent_count < $4)
     RETURNING phone`,
    [phone, codeHash(phone, code), RESEND_SEC, PER_DAY]
  );
  if (!row) {
    const { left } = await one('SELECT ceil($2 - extract(epoch FROM now() - sent_at))::int AS left FROM sms_codes WHERE phone=$1', [phone, RESEND_SEC]);
    throw new HttpError(429, left > 0 ? `Код юборилган. Янгисини ${left} сониядан кейин сўранг` : 'Бу рақамга бугун жуда кўп код юборилди. Эртага уриниб кўринг');
  }
  try {
    await sendCode(phone, code);
  } catch (e) {
    // SMS кетмади — кунлик ҳисобга кирмасин ва кутмасдан қайта уриниш мумкин бўлсин
    await q(`UPDATE sms_codes SET code_hash=NULL, sent_count=greatest(sent_count-1, 0), sent_at = now() - make_interval(secs => $2) WHERE phone=$1`, [phone, RESEND_SEC]);
    if (person) return withoutCode();
    throw e;
  }
  res.json({ ok: true, sent: true, ...(SMS_TEST && { test_code: code }) });
});

applyPublic.post('/', limiter(30), async (req, res) => {
  const person = personOf(req.body);
  const { phone, name, passport, address } = person;
  // хизмат код юборилгандан кейин тўхтаган бўлса, келган код барибир текширилади
  if (!smsOn() && !req.body?.code) {
    await saveUnverified(person);
    return res.status(201).json({ ok: true });
  }
  const hash = codeHash(phone, String(req.body?.code ?? '').trim());
  const row = await one('UPDATE sms_codes SET attempts=attempts+1 WHERE phone=$1 AND code_hash IS NOT NULL AND expires_at > now() AND attempts < $2 RETURNING code_hash', [phone, TRIES]);
  if (!row) throw new HttpError(400, 'Код эскирган ёки кўп марта хато киритилди. Янги код сўранг');
  if (!crypto.timingSafeEqual(Buffer.from(row.code_hash), Buffer.from(hash))) throw new HttpError(400, 'Код нотўғри');
  // код бир марта ишлатилади
  if (!(await one('UPDATE sms_codes SET code_hash=NULL WHERE phone=$1 AND code_hash=$2 RETURNING phone', [phone, hash]))) throw new HttpError(400, 'Код ишлатилган. Янги код сўранг');
  // рақам эгаси тасдиқлангандан кейингина айтилади — бегона одам ким рўйхатда борлигини билиб олмасин
  if (await hasUser(phone)) throw new HttpError(409, 'Бу рақам рўйхатдан ўтган. Логин ва паролингиз билан киринг ёки администраторга мурожаат қилинг');
  await q(
    `INSERT INTO applications AS a (full_name, phone, passport, address, verified) VALUES ($1,$2,$3,$4,true)
     ON CONFLICT (phone) WHERE status='new' DO UPDATE SET full_name=excluded.full_name, passport=coalesce(excluded.passport, a.passport), address=coalesce(excluded.address, a.address), verified=true`,
    [name, phone, passport, address]
  );
  res.status(201).json({ ok: true });
});

/* ---------- Администраторга: фойдаланувчи қўша оладиганлар ---------- */
const STATUS = ['new', 'approved', 'rejected'];

export const applicationsRouter = Router();
applicationsRouter.use(need('users.create'));
applicationsRouter.get('/', async (req, res) => {
  const status = STATUS.includes(req.query.status) ? req.query.status : 'new';
  // фойдаланувчиси кейин таҳрирланган бўлса, янги исми ва рақами кўринади
  res.json(
    await q(
      `SELECT a.id, coalesce(nullif(u.full_name, ''), a.full_name) AS full_name, coalesce(nullif(regexp_replace(u.phone, '\\D', '', 'g'), ''), a.phone) AS phone, a.passport, a.address, a.status, a.verified, a.created_at, a.decided_at, a.user_id, u.username, u.must_pay, u.paid_until, coalesce(d.full_name, d.username) AS decided_by
       FROM applications a LEFT JOIN users u ON u.id=a.user_id LEFT JOIN users d ON d.id=a.decided_by
       WHERE a.status=$1 ORDER BY coalesce(a.decided_at, a.created_at) DESC, a.id DESC LIMIT 500`,
      [status]
    )
  );
});
applicationsRouter.get('/count', async (_req, res) => res.json(await one(`SELECT count(*)::int AS count FROM applications WHERE status='new'`)));

/** Битта аризани икки киши бир вақтда кўриб чиқмасин */
async function take(db, id) {
  const a = (await db.query('SELECT * FROM applications WHERE id=$1 FOR UPDATE', [id])).rows[0];
  if (!a) throw new HttpError(404, 'Топилмади');
  if (a.status !== 'new') throw new HttpError(409, 'Бу ариза аллақачон кўриб чиқилган');
  return a;
}
const decide = (db, id, status, by, userId = null) => db.query('UPDATE applications SET status=$2, decided_by=$3, decided_at=now(), user_id=$4 WHERE id=$1', [id, status, by, userId]);

applicationsRouter.post('/:id/approve', async (req, res) => {
  const role = req.body?.role;
  const full_name = nameOf(req.body?.full_name);
  await checkRole(req.user, role);
  const link = await linkFor(role, req.body);
  const { username, password } = req.body || {}; // администратор ёзади; createUser текширади
  const { user, phone } = await tx(async (db) => {
    const a = await take(db, req.params.id);
    if (await hasUser(a.phone)) throw new HttpError(409, 'Бу рақамли фойдаланувчи бор. Аризани рад этинг ёки аввал ўша фойдаланувчини текширинг');
    const u = await createUser(db, { username, password, full_name, position: req.body?.position, role, phone: '+' + a.phone, link });
    // Click уланган бўлса — биринчи киришда тўлайди; администратор «текин» деб белгилаши мумкин
    if (CLICK_ON && req.body?.must_pay !== false) await db.query('UPDATE users SET must_pay=true WHERE id=$1', [u.id]);
    await decide(db, a.id, 'approved', req.user.id, u.id);
    return { user: u, phone: a.phone };
  });
  // фойдаланувчи яратилди; SMS кетмаса ҳам қайтарилмайди — администратор логин ва паролни ўзи айтади
  let kind = approveSms();
  let sms = false;
  let maybe = false; // етиб борган-бормагани номаълум — иккинчи SMS юборилмасин
  if (kind === 'text') {
    sms = await sendLogin(phone, user.username, password).then(() => true, (e) => ((maybe = e.unknown), false));
    if (!sms && !maybe && entryOn()) kind = 'code'; // матн тасдиқланмаган ёки хизмат ўчган — ўрнига кириш коди
  }
  if (kind === 'code' && !sms) sms = await sendEntry(phone, await newEntryCode(user.id)).then(() => true, async (e) => (e.unknown || (await dropEntryCode(user.id)), false));
  res.json({ id: Number(req.params.id), username: user.username, phone, sms, sms_kind: kind, sms_test: SMS_TEST, ...(!sms && { sms_text: loginText(user.username, password) }) }); // sms_text — администратор ўз телефонидан юборади
});

applicationsRouter.post('/:id/reject', async (req, res) => {
  await tx(async (db) => {
    const a = await take(db, req.params.id);
    await decide(db, a.id, 'rejected', req.user.id);
  });
  res.json({ ok: true });
});

/** Кўриб чиқилган аризани ўчириш. Унинг фойдаланувчиси бўлса, у ҳам ўчади — шу рақамдан қайта ариза берса бўлади */
applicationsRouter.delete('/:id', need('users.delete'), async (req, res) => {
  const a = await one('SELECT status, user_id FROM applications WHERE id=$1', [req.params.id]);
  if (!a) throw new HttpError(404, 'Топилмади');
  if (a.status === 'new') throw new HttpError(409, 'Янги аризани аввал тасдиқланг ёки рад этинг');
  if (a.user_id) {
    if (a.user_id === req.user.id) throw new HttpError(400, 'Ўзингизни ўчира олмайсиз');
    await checkTarget(req.user, a.user_id);
  }
  await tx(async (db) => {
    if (a.user_id) await db.query('DELETE FROM users WHERE id=$1', [a.user_id]);
    await db.query('DELETE FROM applications WHERE id=$1', [req.params.id]);
  });
  res.json({ ok: true });
});
