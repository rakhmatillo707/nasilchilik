import { Router } from 'express';
import crypto from 'node:crypto';
import { q, one } from './db.js';
import { HttpError } from './crud.js';

/*
 * Рухсатлар рўйхати кодда туради: ҳар бири серверда текширилади (guard), шунинг учун сайтдан янгисини қўшиб бўлмайди.
 * Роллар эса базада: администратор рухсатларни танлаб, янги роль яратади.
 */
export const ADMIN_PERM = 'system.admin';
const SECTIONS = [
  ['data', 'Маълумотлар', 'Чорва зотлари ва биологик даврлар бўлимини кўриш', 'Зот ва биологик даврларни қўшиш, таҳрирлаш ва ўчириш'],
  ['inseminators', 'Осеменатор', 'Осеменаторлар рўйхати, уларнинг маълумоти ва хизматларини кўриш', 'Осеменатор ва унинг хизматларини қўшиш, таҳрирлаш ва ўчириш'],
  ['farmers', 'Чорвадорлар', 'Чорвадорлар рўйхати ва уларнинг чорвасини кўриш', 'Чорвадор ва чорвани қўшиш, таҳрирлаш ва ўчириш'],
  ['inseminations', 'Уруғлантириш', 'Уруғлантириш ёзувлари ва ҳисоботини кўриш', 'Уруғлантириш ва текширув натижаларини киритиш, таҳрирлаш ва ўчириш'],
  ['semen', 'Уруғ ҳисоби', 'Уруғ қолдиғи, кирим-чиқим ва буюртмаларни кўриш', 'Уруғ кирими, чиқими ва буюртмаларини киритиш, таҳрирлаш ва ўчириш'],
  ['status', 'Жорий ҳолат', 'Чорванинг жорий ҳолати ва яқин кунлардаги ишларни кўриш'],
  ['market', 'Маркетплейс', 'Сотув эълонларини кўриш', 'Сотув эълонларини қўшиш, таҳрирлаш ва ўчириш'],
  ['billing', 'Биллинг', 'Тўлов ва обуналарни кўриш', 'Тўлов ва обуналарни киритиш, таҳрирлаш ва ўчириш'],
];
export const PERMISSIONS = [
  ...SECTIONS.flatMap(([key, section, view, edit]) => [
    { code: `${key}.view`, section, action: 'кўриш', description: view },
    ...(edit ? [{ code: `${key}.edit`, section, action: 'таҳрирлаш', description: edit }] : []),
  ]),
  { code: ADMIN_PERM, section: 'Тизим', action: 'тўлиқ бошқарув', description: 'Фойдаланувчилар, уларнинг пароллари ва ролларни бошқариш. Фақат администратор ролига берилади' },
];
const ALL = PERMISSIONS.map((p) => p.code);
const GRANTABLE = ALL.filter((c) => c !== ADMIN_PERM);

/** Роль рухсатлари: администраторда ҳаммаси, фаол бўлмаган ролда — ҳеч бири */
const effective = (role, stored, active) => (role === 'admin' ? ALL : active ? (stored || []).filter((c) => GRANTABLE.includes(c)) : []);

/** Фойдаланувчи роли номи ва рухсатлари билан */
export async function loadUser(id) {
  const u = await one('SELECT u.*, r.name AS role_name, r.permissions AS role_perms, r.is_active AS role_active FROM users u LEFT JOIN roles r ON r.code=u.role WHERE u.id=$1', [id]);
  if (u) u.permissions = effective(u.role, u.role_perms, u.role_active);
  return u;
}

/** Фойдаланувчига фақат мавжуд ва фаол роль берилади */
export async function checkRole(code) {
  if (!(await one('SELECT id FROM roles WHERE code=$1 AND is_active', [String(code ?? '')]))) throw new HttpError(400, 'Бундай фаол роль йўқ');
}

/** Учта асосий роль; администратор уларни ўзгартирган бўлса — тегилмайди */
export async function ensureRoles() {
  for (const [code, name, perms] of [
    ['admin', 'администратор', []],
    ['operator', 'фойдаланувчи', GRANTABLE],
    ['viewer', 'кўрувчи', GRANTABLE.filter((c) => c.endsWith('.view'))],
  ])
    await q('INSERT INTO roles(code, name, permissions, is_system) VALUES ($1,$2,$3,true) ON CONFLICT DO NOTHING', [code, name, perms]);
}

/* ---------- API рухсатлари ---------- */
// read: рухсатлардан бири етарли — масалан уруғлантириш формасига чорвадор ва осеменатор рўйхати керак. null — ҳаммага очиқ маълумотнома
const RULES = {
  regions: { read: null },
  districts: { read: null },
  mahallas: { read: null },
  geo: { read: null },
  breeds: { read: null, write: 'data.edit' },
  periods: { read: ['data.view'], write: 'data.edit' },
  inseminators: { read: ['inseminators.view', 'inseminations.view', 'status.view', 'semen.view'], write: 'inseminators.edit' },
  services: { read: ['inseminators.view'], write: 'inseminators.edit' },
  farmers: { read: ['farmers.view', 'inseminations.view', 'status.view', 'billing.view'], write: 'farmers.edit' },
  animals: { read: ['farmers.view', 'inseminations.view', 'status.view'], write: 'farmers.edit' },
  inseminations: { read: ['inseminations.view', 'inseminators.view', 'status.view'], write: 'inseminations.edit' },
  'semen-batches': { read: ['semen.view'], write: 'semen.edit' },
  'semen-transactions': { read: ['semen.view'], write: 'semen.edit' },
  orders: { read: ['semen.view'], write: 'semen.edit' },
  market: { read: ['market.view'], write: 'market.edit' },
  payments: { read: ['billing.view'], write: 'billing.edit' },
  subscriptions: { read: ['billing.view'], write: 'billing.edit' },
  'reports/inseminators': { read: ['inseminators.view'] },
  'reports/farmers': { read: ['farmers.view'] },
  'reports/inseminations': { read: ['inseminations.view'] },
  'reports/semen': { read: ['semen.view'] },
  'reports/status': { read: ['status.view'] },
  'reports/tasks': { read: ['status.view', 'inseminations.view'] },
  'reports/billing': { read: ['billing.view'] },
};

/** Рўйхатда йўқ манзил фақат администраторга очиқ: янги API қўшилса, рухсати ҳам шу ерга ёзилади */
export function guard(req, _res, next) {
  const perms = req.user.permissions;
  if (perms.includes(ADMIN_PERM)) return next();
  const [a, b] = req.path.toLowerCase().split('/').slice(1);
  const rule = RULES[a === 'reports' ? `reports/${b}` : a];
  if (rule && ['GET', 'HEAD'].includes(req.method)) {
    if (!rule.read || rule.read.some((p) => perms.includes(p))) return next();
  } else if (rule?.write && perms.includes(rule.write)) return next();
  next(new HttpError(403, req.method === 'GET' ? 'Сизда бу бўлимни кўриш рухсати йўқ' : 'Сизда ўзгартириш ҳуқуқи йўқ'));
}

export const requireAdmin = (req, _res, next) => (req.user.permissions.includes(ADMIN_PERM) ? next() : next(new HttpError(403, 'Фақат администратор учун')));

/* ---------- Рухсатлар рўйхати ва ролларни бошқариш ---------- */
export const permissionsRouter = Router();
permissionsRouter.get('/', (_req, res) => res.json(PERMISSIONS));

const publicRole = (r) => ({ id: r.id, code: r.code, name: r.name, is_active: r.is_active, is_system: r.is_system, users_count: r.users_count, permissions: effective(r.code, r.permissions, true) });

function clean(body) {
  const name = String(body?.name ?? '').trim();
  if (name.length < 2 || name.length > 60) throw new HttpError(400, 'Роль номи 2–60 белгидан иборат бўлиши керак');
  if (!Array.isArray(body.permissions)) throw new HttpError(400, 'Рухсатлар нотўғри юборилди');
  const set = new Set(body.permissions);
  for (const p of set) if (!GRANTABLE.includes(p)) throw new HttpError(400, `Бу рухсатни бериб бўлмайди: ${p}`);
  for (const p of [...set]) if (p.endsWith('.edit')) set.add(p.replace('.edit', '.view')); // кўрмасдан таҳрирлаб бўлмайди
  if (!set.size) throw new HttpError(400, 'Камида битта рухсат танланг');
  return { name, permissions: GRANTABLE.filter((p) => set.has(p)), is_active: body.is_active !== false };
}

async function checkName(name, id = 0) {
  if (await one('SELECT id FROM roles WHERE lower(name)=lower($1) AND id<>$2', [name, id])) throw new HttpError(409, 'Бундай номли роль бор');
}

export const rolesRouter = Router();
rolesRouter.use(requireAdmin);
rolesRouter.get('/', async (_req, res) =>
  res.json((await q('SELECT r.*, (SELECT count(*)::int FROM users u WHERE u.role=r.code) AS users_count FROM roles r ORDER BY r.id')).map(publicRole))
);
rolesRouter.post('/', async (req, res) => {
  const d = clean(req.body);
  await checkName(d.name);
  const code = 'r' + crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  res.status(201).json(publicRole(await one('INSERT INTO roles(code, name, permissions, is_active) VALUES ($1,$2,$3,$4) RETURNING *', [code, d.name, d.permissions, d.is_active])));
});
rolesRouter.put('/:id', async (req, res) => {
  const old = await one('SELECT * FROM roles WHERE id=$1', [req.params.id]);
  if (!old) throw new HttpError(404, 'Топилмади');
  if (old.code === 'admin') throw new HttpError(400, 'Администратор роли ўзгартирилмайди');
  const d = clean(req.body);
  await checkName(d.name, old.id);
  res.json(publicRole(await one('UPDATE roles SET name=$2, permissions=$3, is_active=$4 WHERE id=$1 RETURNING *', [old.id, d.name, d.permissions, d.is_active])));
});
rolesRouter.delete('/:id', async (req, res) => {
  const old = await one('SELECT * FROM roles WHERE id=$1', [req.params.id]);
  if (!old) throw new HttpError(404, 'Топилмади');
  if (old.is_system) throw new HttpError(400, 'Асосий ролни ўчириб бўлмайди');
  if (!(await one('DELETE FROM roles r WHERE r.id=$1 AND NOT EXISTS (SELECT 1 FROM users u WHERE u.role=r.code) RETURNING id', [old.id])))
    throw new HttpError(409, 'Бу роль фойдаланувчиларга берилган. Аввал уларга бошқа роль беринг');
  res.json({ ok: true });
});
