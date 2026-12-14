import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { pool, q, one } from './db.js';
import { HttpError, updateRow } from './crud.js';

const PROD = process.env.NODE_ENV === 'production';
const SECRET = process.env.JWT_SECRET || (PROD ? null : 'dev-secret-change-me');
if (!SECRET) throw new Error('JWT_SECRET муҳит ўзгарувчиси берилмаган');
const TTL = process.env.JWT_TTL || '12h';
export const ROLES = ['admin', 'operator', 'viewer'];

const publicUser = (u) => ({ id: u.id, username: u.username, full_name: u.full_name, phone: u.phone, position: u.position, role: u.role, is_active: u.is_active, last_login: u.last_login, created_at: u.created_at });
/** Фойдаланувчининг ўзига — расми билан (рўйхатда расм юборилмайди, оғирлашиб кетмасин) */
const ownUser = (u) => ({ ...publicUser(u), photo: u.photo });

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

function checkPassword(p) {
  if (!p || String(p).length < 8) throw new HttpError(400, 'Парол камида 8 белгидан иборат бўлиши керак');
}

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
  await q(`INSERT INTO users(username, password_hash, full_name, position, role) VALUES ($1,$2,$3,$4,'admin')`, [
    username, await bcrypt.hash(password, 10), process.env.ADMIN_NAME || 'Администратор', 'менежер',
  ]);
}

/** Токенни текширади; viewer роли фақат ўқий олади */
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
  const u = await one('SELECT * FROM users WHERE id=$1', [payload.sub]);
  if (!u || !u.is_active) return next(new HttpError(401, 'Фойдаланувчи фаол эмас'));
  req.user = u;
  const own = ['/api/auth/password', '/api/auth/profile'].includes(req.originalUrl.split('?')[0]); // ўз пароли ва профилини ҳамма ўзгартира олади
  if (u.role === 'viewer' && req.method !== 'GET' && !own) return next(new HttpError(403, 'Сизда ўзгартириш ҳуқуқи йўқ'));
  next();
}

const requireAdmin = (req, _res, next) => (req.user?.role === 'admin' ? next() : next(new HttpError(403, 'Фақат администратор учун')));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: 'Кўп марта нотўғри уриниш. 15 дақиқадан сўнг қайта уриниб кўринг' },
});

export const authPublic = Router();
authPublic.post('/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  const u = await one('SELECT * FROM users WHERE lower(username)=lower($1)', [String(username || '').trim()]);
  if (!u || !u.is_active || !(await bcrypt.compare(String(password || ''), u.password_hash))) throw new HttpError(401, 'Логин ёки парол нотўғри');
  await q('UPDATE users SET last_login=now() WHERE id=$1', [u.id]);
  const token = jwt.sign({ sub: u.id, role: u.role }, SECRET, { expiresIn: TTL });
  res.json({ token, user: ownUser(u) });
});

export const authPrivate = Router();
authPrivate.get('/me', (req, res) => res.json(ownUser(req.user)));
/** Ўз профили: фақат юборилган майдонлар ўзгаради; photo: null — расмни ўчиради */
authPrivate.put('/profile', async (req, res) => {
  const b = req.body || {};
  const data = {};
  if (b.username !== undefined) {
    const username = String(b.username ?? '').trim();
    if (username !== req.user.username) {
      if (username.length < 3 || /\s/.test(username)) throw new HttpError(400, 'Логин камида 3 белгидан иборат ва бўш жойсиз бўлиши керак');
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
    if (!ROLES.includes(b.role)) throw new HttpError(400, 'Нотўғри роль');
    if (!(await one(`SELECT id FROM users WHERE role='admin' AND is_active AND id<>$1 LIMIT 1`, [req.user.id])))
      throw new HttpError(400, 'Сиз ягона администраторсиз. Аввал бошқа фойдаланувчини администратор қилинг');
    data.role = b.role;
  }
  if (b.photo !== undefined) data.photo = cleanPhoto(b.photo);
  res.json(ownUser(await updateRow(pool, 'users', req.user.id, data)));
});
authPrivate.post('/password', async (req, res) => {
  const { old_password, new_password } = req.body || {};
  if (!(await bcrypt.compare(String(old_password || ''), req.user.password_hash))) throw new HttpError(400, 'Жорий парол нотўғри');
  checkPassword(new_password);
  await q('UPDATE users SET password_hash=$2 WHERE id=$1', [req.user.id, await bcrypt.hash(new_password, 10)]);
  res.json({ ok: true });
});

/* ---------- фойдаланувчиларни бошқариш (admin) ---------- */
export const usersRouter = Router();
usersRouter.use(requireAdmin);
usersRouter.get('/', async (_req, res) => res.json((await q('SELECT * FROM users ORDER BY id')).map(publicUser)));
usersRouter.post('/', async (req, res) => {
  const { password, full_name, phone, position, role = 'operator' } = req.body || {};
  const username = String(req.body?.username ?? '').trim();
  if (!username) throw new HttpError(400, 'Логин киритинг');
  if (!ROLES.includes(role)) throw new HttpError(400, 'Нотўғри роль');
  checkPassword(password);
  const ex = await one('SELECT id FROM users WHERE lower(username)=lower($1)', [username]);
  if (ex) throw new HttpError(409, 'Бу логин банд');
  const u = await one(
    `INSERT INTO users(username, password_hash, full_name, position, role, phone) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [username, await bcrypt.hash(password, 10), full_name || null, position || null, role, cleanPhone(phone) || null]
  );
  res.status(201).json(publicUser(u));
});
usersRouter.put('/:id', async (req, res) => {
  const { full_name, phone, position, role, is_active, password } = req.body || {};
  if (role && !ROLES.includes(role)) throw new HttpError(400, 'Нотўғри роль');
  if (String(req.params.id) === String(req.user.id) && (role && role !== 'admin' || is_active === false))
    throw new HttpError(400, 'Ўзингизнинг администратор ҳуқуқингизни ўчира олмайсиз');
  const u = await one(
    `UPDATE users SET full_name=coalesce($2,full_name), position=coalesce($3,position), role=coalesce($4,role), is_active=coalesce($5,is_active), phone=coalesce($6,phone) WHERE id=$1 RETURNING *`,
    [req.params.id, full_name ?? null, position ?? null, role ?? null, is_active ?? null, phone == null ? null : cleanPhone(phone)]
  );
  if (!u) throw new HttpError(404, 'Топилмади');
  if (password) {
    checkPassword(password);
    await q('UPDATE users SET password_hash=$2 WHERE id=$1', [u.id, await bcrypt.hash(password, 10)]);
  }
  res.json(publicUser(u));
});
usersRouter.delete('/:id', async (req, res) => {
  if (String(req.params.id) === String(req.user.id)) throw new HttpError(400, 'Ўзингизни ўчира олмайсиз');
  await q('DELETE FROM users WHERE id=$1', [req.params.id]);
  res.json({ ok: true });
});
