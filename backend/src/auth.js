import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { pool, q, one } from './db.js';
import { HttpError, updateRow } from './crud.js';
import { checkRole, checkTarget, linkFor, loadUser, need } from './roles.js';

const PROD = process.env.NODE_ENV === 'production';
const SECRET = process.env.JWT_SECRET || (PROD ? null : 'dev-secret-change-me');
if (!SECRET) throw new Error('JWT_SECRET муҳит ўзгарувчиси берилмаган');
const TTL = process.env.JWT_TTL || '12h';

const publicUser = (u) => ({ id: u.id, username: u.username, full_name: u.full_name, phone: u.phone, position: u.position, role: u.role, role_name: u.role_name, is_active: u.is_active, last_login: u.last_login, created_at: u.created_at, must_pay: u.must_pay, paid_until: u.paid_until, farmer_id: u.farmer_id, inseminator_id: u.inseminator_id, region_id: u.region_id, district_id: u.district_id, link_name: u.link_name });
/** Фойдаланувчининг ўзига — расми билан (рўйхатда расм юборилмайди, оғирлашиб кетмасин) */
const ownUser = (u) => ({ ...publicUser(u), permissions: u.permissions, scope: u.scope, photo: u.photo, needs_payment: u.needs_payment, can_subscribe: u.can_subscribe });

function cleanPhone(v) {
  const s = String(v ?? '').trim();
  if (s && (!/^\+?[\d\s()-]+$/.test(s) || !/^\d{9,15}$/.test(s.replace(/\D/g, '')))) throw new HttpError(400, 'Телефон рақами нотўғри');
  return s;
}

function cleanPhoto(v) {
  if (!v) return null;
  if (typeof v !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(v)) throw new HttpError(400, 'Расм нотўғри форматда');
  if (v.length > 1_500_000) throw new HttpError(413, 'Расм жуда катта, кичикроғини танланг');
  return v;
}

function cleanUsername(v) {
  const s = String(v ?? '').trim();
  if (s.length < 3 || /\s/.test(s)) throw new HttpError(400, 'Логин камида 3 белгидан иборат ва бўш жойсиз бўлиши керак');
  return s;
}

function checkPassword(p) {
  if (!p || String(p).length < 8) throw new HttpError(400, 'Парол камида 8 белгидан иборат бўлиши керак');
}

/*
 * Паролни администраторга ва эгасига кўрсатиш учун у AES-256-GCM билан шифрлаб ҳам сақланади.
 * Калит JWT_SECRET дан олинади ва базада турмайди: фақат база нусхаси қўлга тушса, пароллар очилмайди.
 * Киришни текшириш аввалгидек password_hash (bcrypt) орқали.
 */
const ENC_KEY = Buffer.from(crypto.hkdfSync('sha256', SECRET, '', 'nasilchilik-password', 32));
function encryptPassword(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', ENC_KEY, iv);
  const body = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
/** null — парол ҳали сақланмаган (эски фойдаланувчи) ёки JWT_SECRET алмашган */
function decryptPassword(enc) {
  if (!enc) return null;
  try {
    const b = Buffer.from(enc, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', ENC_KEY, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}
/** Базада очиқ турмайдиган қисқа кодлар учун (applications.js) */
export const hmac = (text) => crypto.createHmac('sha256', SECRET).update(text).digest('hex');
/** Паролни алмаштиради ва ҳамма қурилмадаги эски киришларни бекор қилади */
const setPassword = async (id, password) =>
  one('UPDATE users SET password_hash=$2, password_enc=$3, token_version=token_version+1, entry_code=NULL WHERE id=$1 RETURNING *', [id, await bcrypt.hash(String(password), 10), encryptPassword(password)]);
const newToken = (u) => jwt.sign({ sub: u.id, role: u.role, v: u.token_version }, SECRET, { expiresIn: TTL });
const sendPassword = (res, u) => res.set('Cache-Control', 'no-store').json({ password: decryptPassword(u.password_enc) });

/** Биринчи ишга тушишда администраторни яратади */
export async function ensureAdmin() {
  const { c } = await one('SELECT count(*)::int AS c FROM users');
  if (c > 0) return;
  const username = process.env.ADMIN_USER || 'admin';
  let password = process.env.ADMIN_PASSWORD;
  if (!password) {
    password = PROD ? crypto.randomBytes(9).toString('base64url') : 'admin12345';
    console.warn(`!!! Администратор яратилди: ${username} / ${password}  — киргандан сўнг паролни алмаштиринг`);
  }
  await q(`INSERT INTO users(username, password_hash, full_name, position, role, password_enc) VALUES ($1,$2,$3,$4,'admin',$5)`, [
    username, await bcrypt.hash(password, 10), process.env.ADMIN_NAME || 'Администратор', 'менежер', encryptPassword(password),
  ]);
}

/** Токенни текширади; нимага рухсат борлиги — roles.js даги guard'да */
export async function requireAuth(req, _res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Тизимга киринг'));
  let payload;
  try {
    payload = jwt.verify(token, SECRET);
  } catch {
    return next(new HttpError(401, 'Сессия муддати тугади, қайта киринг'));
  }
  const u = await loadUser(payload.sub);
  if (!u || !u.is_active) return next(new HttpError(401, 'Фойдаланувчи фаол эмас'));
  if ((payload.v ?? 0) !== u.token_version) return next(new HttpError(401, 'Парол алмаштирилган, қайта киринг'));
  req.user = u;
  next();
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Кўп марта нотўғри уриниш. 15 дақиқадан сўнг қайта уриниб кўринг' },
});

/*
 * Бир марталик кириш коди: ариза тасдиқланганда SMS'да кетади (applications.js). Одам телефон рақами (ёки логини) ва шу код билан
 * киради ва дарров ўзига парол қўяди — код шунда ўчади. Уч кун кучда, 5 та хато уринишдан кейин ишламайди.
 */
const ENTRY_TRIES = 5;
const entryHash = (id, code) => hmac(`entry:${id}:${code}`);
export async function newEntryCode(id) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await q(`UPDATE users SET entry_code=$2, entry_until=now() + interval '3 days', entry_tries=0 WHERE id=$1`, [id, entryHash(id, code)]);
  return code;
}
export const dropEntryCode = (id) => q('UPDATE users SET entry_code=NULL WHERE id=$1', [id]);

/** Логин ёки телефон рақами бўйича (рақам битта фойдаланувчиники бўлса) */
async function findLogin(v) {
  const login = String(v ?? '').trim();
  const byName = await one('SELECT * FROM users WHERE lower(username)=lower($1)', [login]);
  const digits = login.replace(/\D/g, '');
  if (byName || !/^\+?[\d\s()-]+$/.test(login) || !/^(998)?\d{9}$/.test(digits)) return byName;
  const rows = await q(`SELECT * FROM users WHERE right(regexp_replace(coalesce(phone,''), '\\D', '', 'g'), 9)=$1 LIMIT 2`, [digits.slice(-9)]);
  return rows.length === 1 ? rows[0] : null;
}
async function checkEntryCode(u, code) {
  if (!/^\d{6}$/.test(code)) return false;
  const row = await one('UPDATE users SET entry_tries=entry_tries+1 WHERE id=$1 AND entry_code IS NOT NULL AND entry_until > now() AND entry_tries < $2 RETURNING entry_code', [u.id, ENTRY_TRIES]);
  if (!row || !crypto.timingSafeEqual(Buffer.from(row.entry_code), Buffer.from(entryHash(u.id, code)))) return false;
  await q('UPDATE users SET entry_tries=entry_tries-1 WHERE id=$1 AND entry_tries > 0', [u.id]); // тўғри код уриниш ҳисобланмайди
  return true;
}

export const authPublic = Router();
authPublic.post('/login', loginLimiter, async (req, res) => {
  const { username, password, new_password } = req.body || {};
  const u = await findLogin(username);
  if (!u || !u.is_active) throw new HttpError(401, 'Логин ёки парол нотўғри');
  if (!(await bcrypt.compare(String(password || ''), u.password_hash))) {
    if (!(await checkEntryCode(u, String(password || '').trim()))) throw new HttpError(401, 'Логин ёки парол нотўғри');
    // сайт бу жавобда «янги парол» ойнасини очади, илованинг эски версияси эса матнини кўрсатади
    if (new_password === undefined) return res.status(409).json({ error: 'Код тўғри. Энди сайтга кириб, ўзингизга парол қўйинг', set_password: true, username: u.username });
    checkPassword(new_password);
    // код бир марта ишлатилади: бир вақтда келган икки сўровдан фақат бири ўтади
    if (!(await one('UPDATE users SET entry_code=NULL, last_login=now() WHERE id=$1 AND entry_code=$2 RETURNING id', [u.id, u.entry_code]))) throw new HttpError(401, 'Код ишлатилган. Паролингиз билан киринг');
    const fresh = await setPassword(u.id, new_password);
    return res.json({ token: newToken(fresh), user: ownUser(await loadUser(u.id)) });
  }
  // эски фойдаланувчиларнинг пароли фақат кириш пайтида маълум бўлади — шунда сақлаб қоламиз
  const enc = decryptPassword(u.password_enc) === String(password) ? u.password_enc : encryptPassword(password);
  await q('UPDATE users SET last_login=now(), password_enc=$2, entry_code=NULL WHERE id=$1 AND password_hash=$3', [u.id, enc, u.password_hash]);
  res.json({ token: newToken(u), user: ownUser(await loadUser(u.id)) });
});

export const authPrivate = Router();
authPrivate.get('/me', (req, res) => res.json(ownUser(req.user)));
/** Ўз профили: фақат юборилган майдонлар ўзгаради; photo: null — расмни ўчиради */
authPrivate.put('/profile', async (req, res) => {
  const b = req.body || {};
  const data = {};
  if (b.username !== undefined) {
    // эски қисқа логин ўзгартирилмаса, профилни сақлашга халақит бермайди
    if (String(b.username ?? '').trim() !== req.user.username) {
      const username = cleanUsername(b.username);
      if (await one('SELECT id FROM users WHERE lower(username)=lower($1) AND id<>$2', [username, req.user.id])) throw new HttpError(409, 'Бу логин банд');
      data.username = username;
    }
  }
  if (b.full_name !== undefined) data.full_name = String(b.full_name ?? '').trim() || null;
  if (b.phone !== undefined) data.phone = cleanPhone(b.phone) || null;
  if (b.position !== undefined) data.position = String(b.position ?? '').trim() || null;
  if (b.role !== undefined && b.role !== req.user.role) {
    // акс ҳолда оператор ёки кўрувчи ўзини администратор қилиб олади
    if (req.user.role !== 'admin') throw new HttpError(403, 'Ролни фақат администратор ўзгартира олади');
    await checkRole(req.user, b.role);
    if (!(await one(`SELECT id FROM users WHERE role='admin' AND is_active AND id<>$1 LIMIT 1`, [req.user.id])))
      throw new HttpError(400, 'Сиз ягона администраторсиз. Аввал бошқа фойдаланувчини администратор қилинг');
    Object.assign(data, { role: b.role }, await linkFor(b.role, b));
  }
  if (b.photo !== undefined) data.photo = cleanPhoto(b.photo);
  await updateRow(pool, 'users', req.user.id, data);
  res.json(ownUser(await loadUser(req.user.id)));
});
authPrivate.get('/password', (req, res) => sendPassword(res, req.user));
authPrivate.post('/password', async (req, res) => {
  const { old_password, new_password } = req.body || {};
  if (!(await bcrypt.compare(String(old_password || ''), req.user.password_hash))) throw new HttpError(400, 'Жорий парол нотўғри');
  checkPassword(new_password);
  // бошқа қурилмалар чиқиб кетади, шу қурилма янги токен билан қолади
  res.json({ ok: true, token: newToken(await setPassword(req.user.id, new_password)) });
});

/** Роль олдиндан checkRole билан текширилган бўлиши керак */
export async function createUser(db, { username: login, password, full_name, phone, position, role, link = {} }) {
  const username = cleanUsername(login);
  checkPassword(password);
  if ((await db.query('SELECT id FROM users WHERE lower(username)=lower($1)', [username])).rows.length) throw new HttpError(409, 'Бу логин банд');
  return (
    await db.query(
      `INSERT INTO users(username, password_hash, full_name, position, role, phone, password_enc, farmer_id, inseminator_id, region_id, district_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [username, await bcrypt.hash(String(password), 10), full_name || null, position || null, role, cleanPhone(phone) || null, encryptPassword(password), link.farmer_id ?? null, link.inseminator_id ?? null, link.region_id ?? null, link.district_id ?? null]
    )
  ).rows[0];
}

/* ---------- фойдаланувчиларни бошқариш (ҳар амалга алоҳида рухсат) ---------- */
export const usersRouter = Router();
usersRouter.get('/', need('users.view'), async (_req, res) => res.json((await q('SELECT u.*, r.name AS role_name, coalesce(f.full_name, i.full_name, d.name, g.name) AS link_name FROM users u LEFT JOIN roles r ON r.code=u.role LEFT JOIN farmers f ON f.id=u.farmer_id LEFT JOIN inseminators i ON i.id=u.inseminator_id LEFT JOIN districts d ON d.id=u.district_id LEFT JOIN regions g ON g.id=u.region_id ORDER BY u.id')).map(publicUser)));
usersRouter.get('/:id/password', need('users.password'), async (req, res) => {
  await checkTarget(req.user, req.params.id);
  const u = await one('SELECT password_enc FROM users WHERE id=$1', [req.params.id]);
  if (!u) throw new HttpError(404, 'Топилмади');
  sendPassword(res, u);
});
usersRouter.post('/', need('users.create'), async (req, res) => {
  const role = req.body?.role;
  await checkRole(req.user, role);
  const u = await createUser(pool, { ...req.body, role, link: await linkFor(role, req.body) });
  res.status(201).json(publicUser(await loadUser(u.id)));
});
usersRouter.put('/:id', need('users.update', 'users.password'), async (req, res) => {
  const { full_name, phone, position, role, is_active, must_pay, password, farmer_id, inseminator_id, region_id, district_id } = req.body || {};
  // роли ўзгармаса текширилмайди: фаолсизлантирилган ролдаги одамни ҳам таҳрирлаш мумкин
  const old = await checkTarget(req.user, req.params.id);
  const can = (p) => req.user.permissions.includes(p);
  if (password && !can('users.password')) throw new HttpError(403, 'Паролни алмаштириш рухсати йўқ');
  if ([full_name, phone, position, role, is_active, must_pay, farmer_id, inseminator_id, region_id, district_id].some((v) => v !== undefined) && !can('users.update')) throw new HttpError(403, 'Фойдаланувчини таҳрирлаш рухсати йўқ');
  if (password) checkPassword(password); // ҳеч нарса сақланмасдан олдин
  const newRole = role && role !== old.role;
  if (old.id === req.user.id && (newRole || is_active === false)) throw new HttpError(400, 'Ўз ролингизни ўзгартира ёки ўзингизни блоклай олмайсиз');
  if (old.id === req.user.id && must_pay === false && req.user.must_pay && req.user.role !== 'admin') throw new HttpError(400, 'Ўзингизни тўловдан озод қила олмайсиз');
  if (newRole) await checkRole(req.user, role);
  const link = await linkFor(role || old.role, req.body, old);
  const u = await one(
    `UPDATE users SET full_name=coalesce($2,full_name), position=coalesce($3,position), role=coalesce($4,role), is_active=coalesce($5,is_active), phone=coalesce($6,phone), must_pay=coalesce($7,must_pay), farmer_id=$8, inseminator_id=$9, region_id=$10, district_id=$11 WHERE id=$1 RETURNING *`,
    [req.params.id, full_name ?? null, position ?? null, role ?? null, is_active ?? null, phone == null ? null : cleanPhone(phone), must_pay ?? null, link.farmer_id, link.inseminator_id, link.region_id, link.district_id]
  );
  if (!u) throw new HttpError(404, 'Топилмади');
  const changed = password && (await setPassword(u.id, password));
  res.json({ ...publicUser(await loadUser(u.id)), ...(changed && u.id === req.user.id && { token: newToken(changed) }) });
});
usersRouter.delete('/:id', need('users.delete'), async (req, res) => {
  await checkTarget(req.user, req.params.id);
  if (String(req.params.id) === String(req.user.id)) throw new HttpError(400, 'Ўзингизни ўчира олмайсиз');
  await q('DELETE FROM users WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
});
