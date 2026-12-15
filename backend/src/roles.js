import { Router } from 'express';
import crypto from 'node:crypto';
import { q, one } from './db.js';
import { HttpError } from './crud.js';

/*
 * Асосий рухсатлар: ҳар бири битта вазифани очади ва серверда текширилади (guard, need).
 * Базада ҳам туради (permissions): администратор номи ва ҳолатини ўзгартиради ёки улардан янги рухсат тузади.
 */
export const ADMIN_PERM = 'system.admin';
const SECTIONS = [
  ['data', 'Маълумотлар', { view: 'Зот ва даврларни кўриш', create: 'Зот ва давр қўшиш', update: 'Зот ва даврни таҳрирлаш', delete: 'Зот ва даврни ўчириш' }],
  ['inseminators', 'Осеменатор', { view: 'Осеменаторларни кўриш', create: 'Осеменатор қўшиш', update: 'Осеменаторни таҳрирлаш', delete: 'Осеменаторни ўчириш' }],
  ['farmers', 'Чорвадорлар', { view: 'Чорвадорларни кўриш', create: 'Чорвадор ва чорва қўшиш', update: 'Чорвадор ва чорвани таҳрирлаш', delete: 'Чорвадор ва чорвани ўчириш' }],
  ['inseminations', 'Уруғлантириш', { view: 'Уруғлантиришни кўриш', create: 'Уруғлантириш қўшиш', update: 'Уруғлантириш натижасини киритиш', delete: 'Уруғлантиришни ўчириш' }],
  ['semen', 'Уруғ ҳисоби', { view: 'Уруғ ҳисобини кўриш', create: 'Уруғ кирим-чиқимини қўшиш', update: 'Уруғ ҳисобини таҳрирлаш', delete: 'Уруғ ҳисобини ўчириш' }],
  ['status', 'Жорий ҳолат', { view: 'Жорий ҳолатни кўриш' }],
  ['market', 'Маркетплейс', { view: 'Эълонларни кўриш', create: 'Эълон қўшиш', update: 'Эълонни таҳрирлаш', delete: 'Эълонни ўчириш' }],
  ['billing', 'Биллинг', { view: 'Тўловларни кўриш', create: 'Тўлов қўшиш', update: 'Тўловни таҳрирлаш', delete: 'Тўловни ўчириш' }],
  ['users', 'Фойдаланувчилар', { view: 'Фойдаланувчиларни кўриш', create: 'Фойдаланувчи қўшиш', update: 'Фойдаланувчини таҳрирлаш', password: 'Паролни кўриш ва алмаштириш', delete: 'Фойдаланувчини ўчириш' }],
  ['roles', 'Роллар', { manage: 'Ролларни бошқариш' }],
];
const ACTION = { view: 'кўриш', create: 'қўшиш', update: 'таҳрирлаш', password: 'парол', delete: 'ўчириш', manage: 'бошқариш' };
const BASE = new Map([
  [ADMIN_PERM, { section: 'Тизим', action: 'тўлиқ бошқарув', name: 'Администратор' }],
  ...SECTIONS.flatMap(([key, section, names]) => Object.entries(names).map(([a, name]) => [`${key}.${a}`, { section, action: ACTION[a], name }])),
]);
const ALL = [...BASE.keys()];
const GRANTABLE = ALL.filter((c) => c !== ADMIN_PERM);
const WORK = GRANTABLE.filter((c) => !/^(users|roles)\./.test(c)); // тизим бошқарувидан ташқари ҳаммаси
const LEGACY = new Map(SECTIONS.filter(([, , n]) => n.update).map(([k]) => [`${k}.edit`, ['create', 'update', 'delete'].map((a) => `${k}.${a}`)]));

const catalog = async () => new Map((await q('SELECT * FROM permissions ORDER BY id')).map((p) => [p.code, p]));

/** Рухсатлар очадиган асосий рухсатлар (қўшимча рухсат бир нечтасини очиши мумкин) */
const expand = (codes, cat) => new Set((codes || []).flatMap((c) => (BASE.has(c) ? [c] : cat.get(c)?.grants || [])).filter((c) => GRANTABLE.includes(c)));

/** Роль амалда нималарга ҳуқуқ беради: администраторда ҳаммаси, фаол бўлмаган роль ва рухсатда — ҳеч нарса */
function effective(role, codes, active, cat) {
  if (role === 'admin') return ALL;
  if (!active) return [];
  const on = (c) => cat.get(c)?.is_active;
  const set = new Set([...expand((codes || []).filter(on), cat)].filter(on));
  for (const [key, , names] of SECTIONS) {
    const own = Object.keys(names).map((a) => `${key}.${a}`).filter((c) => set.has(c));
    if (!own.length || !names.view) continue;
    // бўлимни кўрмасдан унда ишлаб бўлмайди
    if (on(`${key}.view`)) set.add(`${key}.view`);
    else own.forEach((c) => set.delete(c));
  }
  return ALL.filter((c) => set.has(c));
}

/** Фойдаланувчи роли номи ва рухсатлари билан */
export async function loadUser(id) {
  const [u, cat] = await Promise.all([
    one('SELECT u.*, r.name AS role_name, r.permissions AS role_perms, r.is_active AS role_active FROM users u LEFT JOIN roles r ON r.code=u.role WHERE u.id=$1', [id]),
    catalog(),
  ]);
  if (u) u.permissions = effective(u.role, u.role_perms, u.role_active, cat);
  return u;
}

/** Роль рухсатлари me'никидан ошмайдими: ҳеч ким ўзидан кучлироқ ролни бера олмайди ва бошқара олмайди */
const within = (me, role, codes, cat) => me.permissions.includes(ADMIN_PERM) || (role !== 'admin' && [...expand(codes, cat)].every((c) => me.permissions.includes(c)));

/** Фойдаланувчига фақат мавжуд, фаол ва ўзиникидан кучли бўлмаган роль берилади */
export async function checkRole(me, code) {
  const r = await one('SELECT * FROM roles WHERE code=$1 AND is_active', [String(code ?? '')]);
  if (!r) throw new HttpError(400, 'Бундай фаол роль йўқ');
  if (!within(me, r.code, r.permissions, await catalog())) throw new HttpError(403, 'Ўзингизда йўқ рухсатлари бор ролни бера олмайсиз');
}
/** Рухсатлари ўзиникидан кўп фойдаланувчига тегиб бўлмайди (масалан администратор пароли) */
export async function checkTarget(me, id) {
  const u = await one('SELECT u.id, u.role, r.permissions FROM users u LEFT JOIN roles r ON r.code=u.role WHERE u.id=$1', [id]);
  if (!u) throw new HttpError(404, 'Топилмади');
  if (u.id !== me.id && !within(me, u.role, u.permissions, await catalog())) throw new HttpError(403, 'Бу фойдаланувчининг рухсатлари сизникидан кўп');
  return u;
}

/** Асосий рухсат ва роллар; администратор уларни ўзгартирган бўлса — тегилмайди */
export async function ensureRoles() {
  const cat = await catalog();
  for (const [code, { name }] of BASE) if (!cat.has(code)) await q('INSERT INTO permissions(code, name, is_system) VALUES ($1,$2,true) ON CONFLICT DO NOTHING', [code, name]);
  const roles = await q('SELECT id, code, permissions FROM roles');
  for (const [code, name, perms] of [
    ['admin', 'администратор', []],
    ['operator', 'фойдаланувчи', WORK],
    ['viewer', 'кўрувчи', WORK.filter((c) => c.endsWith('.view'))],
  ])
    if (!roles.some((r) => r.code === code)) await q('INSERT INTO roles(code, name, permissions, is_system) VALUES ($1,$2,$3,true) ON CONFLICT DO NOTHING', [code, name, perms]);
  // аввалги умумий «.edit» рухсати қўшиш, таҳрирлаш ва ўчиришга ажратилди
  for (const r of roles)
    if (r.permissions.some((c) => LEGACY.has(c))) await q('UPDATE roles SET permissions=$2 WHERE id=$1', [r.id, [...new Set(r.permissions.flatMap((c) => LEGACY.get(c) || [c]))]]);
}

/* ---------- API рухсатлари ---------- */
// read: рухсатлардан бири етарли — масалан уруғлантириш формасига чорвадор ва осеменатор рўйхати керак. null — ҳаммага очиқ маълумотнома.
// write: бўлим; усулга қараб POST → .create, PUT → .update, DELETE → .delete талаб қилинади
const RULES = {
  regions: { read: null },
  districts: { read: null },
  mahallas: { read: null },
  geo: { read: null },
  breeds: { read: null, write: 'data' },
  periods: { read: ['data.view'], write: 'data' },
  inseminators: { read: ['inseminators.view', 'inseminations.view', 'status.view', 'semen.view'], write: 'inseminators' },
  services: { read: ['inseminators.view'], write: 'inseminators' },
  farmers: { read: ['farmers.view', 'inseminations.view', 'status.view', 'billing.view'], write: 'farmers' },
  animals: { read: ['farmers.view', 'inseminations.view', 'status.view'], write: 'farmers' },
  inseminations: { read: ['inseminations.view', 'inseminators.view', 'status.view'], write: 'inseminations' },
  'semen-batches': { read: ['semen.view'], write: 'semen' },
  'semen-transactions': { read: ['semen.view'], write: 'semen' },
  orders: { read: ['semen.view'], write: 'semen' },
  market: { read: ['market.view'], write: 'market' },
  payments: { read: ['billing.view'], write: 'billing' },
  subscriptions: { read: ['billing.view'], write: 'billing' },
  'reports/inseminators': { read: ['inseminators.view'] },
  'reports/farmers': { read: ['farmers.view'] },
  'reports/inseminations': { read: ['inseminations.view'] },
  'reports/semen': { read: ['semen.view'] },
  'reports/status': { read: ['status.view'] },
  'reports/tasks': { read: ['status.view', 'inseminations.view'] },
  'reports/billing': { read: ['billing.view'] },
};

const METHOD = { POST: 'create', PUT: 'update', PATCH: 'update', DELETE: 'delete' };
/** Рўйхатда йўқ манзил фақат администраторга очиқ: янги API қўшилса, рухсати ҳам шу ерга ёзилади */
export function guard(req, _res, next) {
  const perms = req.user.permissions;
  if (perms.includes(ADMIN_PERM)) return next();
  const [a, b] = req.path.toLowerCase().split('/').slice(1);
  const rule = RULES[a === 'reports' ? `reports/${b}` : a];
  const read = ['GET', 'HEAD'].includes(req.method);
  if (rule && read) {
    if (!rule.read || rule.read.some((p) => perms.includes(p))) return next();
  } else if (rule?.write && perms.includes(`${rule.write}.${METHOD[req.method]}`)) return next();
  next(new HttpError(403, read ? 'Сизда бу бўлимни кўриш рухсати йўқ' : 'Сизда бу амал учун рухсат йўқ'));
}

/** Рухсатлардан бири бўлиши шарт */
export const need = (...perms) => (req, _res, next) => (perms.some((p) => req.user.permissions.includes(p)) ? next() : next(new HttpError(403, 'Сизда бу амал учун рухсат йўқ')));

const cleanName = (v, label) => {
  const name = String(v ?? '').trim();
  if (name.length < 2 || name.length > 60) throw new HttpError(400, `${label} номи 2–60 белгидан иборат бўлиши керак`);
  return name;
};

/* ---------- Рухсатлар ---------- */
const publicPerm = (p) => ({ id: p.id, code: p.code, name: p.name, is_active: p.is_active, is_system: p.is_system, grants: p.grants, section: BASE.get(p.code)?.section || 'Қўшимча', action: BASE.get(p.code)?.action || p.name });
const cleanGrants = (v) => {
  const list = Array.isArray(v) ? GRANTABLE.filter((c) => v.includes(c)) : [];
  if (!list.length) throw new HttpError(400, 'Рухсат нимани очишини белгиланг');
  return list;
};
export const permissionsRouter = Router();
/** Роль бошқарувчига — ҳаммаси, қолганларга — ўз ролидагилари */
permissionsRouter.get('/', async (req, res) => {
  const rows = [...(await catalog()).values()];
  const all = req.user.permissions.includes('roles.manage');
  res.json(rows.filter((p) => all || req.user.role_perms?.includes(p.code)).map(publicPerm));
});
permissionsRouter.use(need(ADMIN_PERM));
permissionsRouter.post('/', async (req, res) => {
  const name = cleanName(req.body?.name, 'Рухсат');
  const code = String(req.body?.code ?? '').trim().toLowerCase();
  if (!/^[a-z][a-z0-9]*([._-][a-z0-9]+)*$/.test(code) || code.length < 3 || code.length > 60) throw new HttpError(400, 'Код лотин ҳарфларида бўлсин, масалан: billing.kassir');
  if (LEGACY.has(code) || (await one('SELECT id FROM permissions WHERE code=$1', [code]))) throw new HttpError(409, 'Бу код банд');
  const grants = cleanGrants(req.body.grants);
  res.status(201).json(publicPerm(await one('INSERT INTO permissions(code, name, grants, is_active) VALUES ($1,$2,$3,$4) RETURNING *', [code, name, grants, req.body.is_active !== false])));
});
/** Коди ўзгармайди: роллар шу код орқали боғланган */
permissionsRouter.put('/:id', async (req, res) => {
  const old = await one('SELECT * FROM permissions WHERE id=$1', [req.params.id]);
  if (!old) throw new HttpError(404, 'Топилмади');
  if (old.code === ADMIN_PERM) throw new HttpError(400, 'Администратор рухсати ўзгартирилмайди');
  const grants = old.is_system ? old.grants : cleanGrants(req.body?.grants);
  res.json(publicPerm(await one('UPDATE permissions SET name=$2, is_active=$3, grants=$4 WHERE id=$1 RETURNING *', [old.id, cleanName(req.body?.name, 'Рухсат'), req.body.is_active !== false, grants])));
});
permissionsRouter.delete('/:id', async (req, res) => {
  const old = await one('SELECT * FROM permissions WHERE id=$1', [req.params.id]);
  if (!old) throw new HttpError(404, 'Топилмади');
  if (old.is_system) throw new HttpError(400, 'Асосий рухсатни ўчириб бўлмайди. Керак бўлмаса, «фаол эмас» қилинг');
  if (!(await one('DELETE FROM permissions p WHERE p.id=$1 AND NOT EXISTS (SELECT 1 FROM roles r WHERE p.code = ANY(r.permissions)) RETURNING id', [old.id])))
    throw new HttpError(409, 'Бу рухсат ролларга берилган. Аввал уни роллардан олиб ташланг');
  res.json({ ok: true });
});

/* ---------- Роллар ---------- */
const publicRole = (r, me, cat) => ({
  id: r.id, code: r.code, name: r.name, is_active: r.is_active, is_system: r.is_system, users_count: r.users_count,
  permissions: r.code === 'admin' ? [ADMIN_PERM] : r.permissions.filter((c) => cat.has(c)),
  allowed: within(me, r.code, r.permissions, cat), // бу ролни бериш ва ўзгартириш мумкинми
});
async function cleanRole(req, cat, id = 0) {
  const name = cleanName(req.body?.name, 'Роль');
  if (!Array.isArray(req.body.permissions)) throw new HttpError(400, 'Рухсатлар нотўғри юборилди');
  const list = [...new Set(req.body.permissions)];
  for (const c of list) if (c === ADMIN_PERM || !cat.has(c)) throw new HttpError(400, `Бу рухсатни бериб бўлмайди: ${c}`);
  if (!within(req.user, '', list, cat)) throw new HttpError(403, 'Ўзингизда йўқ рухсатни бера олмайсиз');
  if (await one('SELECT id FROM roles WHERE lower(name)=lower($1) AND id<>$2', [name, id])) throw new HttpError(409, 'Бундай номли роль бор');
  return { name, permissions: [...cat.keys()].filter((c) => list.includes(c)), is_active: req.body.is_active !== false };
}
async function roleFor(req, cat) {
  const r = await one('SELECT * FROM roles WHERE id=$1', [req.params.id]);
  if (!r) throw new HttpError(404, 'Топилмади');
  if (!within(req.user, r.code, r.permissions, cat)) throw new HttpError(403, 'Бу ролда ўзингизда йўқ рухсатлар бор');
  return r;
}

export const rolesRouter = Router();
rolesRouter.get('/', need('roles.manage', 'users.create', 'users.update'), async (req, res) => {
  const cat = await catalog();
  res.json((await q('SELECT r.*, (SELECT count(*)::int FROM users u WHERE u.role=r.code) AS users_count FROM roles r ORDER BY r.id')).map((r) => publicRole(r, req.user, cat)));
});
rolesRouter.use(need('roles.manage'));
rolesRouter.post('/', async (req, res) => {
  const cat = await catalog();
  const d = await cleanRole(req, cat);
  const code = 'r' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  res.status(201).json(publicRole(await one('INSERT INTO roles(code, name, permissions, is_active) VALUES ($1,$2,$3,$4) RETURNING *', [code, d.name, d.permissions, d.is_active]), req.user, cat));
});
rolesRouter.put('/:id', async (req, res) => {
  const cat = await catalog();
  const old = await roleFor(req, cat);
  if (old.code === 'admin') throw new HttpError(400, 'Администратор роли ўзгартирилмайди');
  const d = await cleanRole(req, cat, old.id);
  res.json(publicRole(await one('UPDATE roles SET name=$2, permissions=$3, is_active=$4 WHERE id=$1 RETURNING *', [old.id, d.name, d.permissions, d.is_active]), req.user, cat));
});
rolesRouter.delete('/:id', async (req, res) => {
  const old = await roleFor(req, await catalog());
  if (old.is_system) throw new HttpError(400, 'Асосий ролни ўчириб бўлмайди');
  if (!(await one('DELETE FROM roles r WHERE r.id=$1 AND NOT EXISTS (SELECT 1 FROM users u WHERE u.role=r.code) RETURNING id', [old.id])))
    throw new HttpError(409, 'Бу роль фойдаланувчиларга берилган. Аввал уларга бошқа роль беринг');
  res.json({ ok: true });
});
