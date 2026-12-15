import { Router } from 'express';
import crypto from 'node:crypto';
import { pool, q, one, tx } from './db.js';
import { HttpError } from './crud.js';
import { CLICK_ON } from './click.js';
import { LINK, SCOPE_ACCESS, scopeType } from './scope.js';

/*
 * Амаллар (farmers.view, billing.create …) — серверда текшириладиган энг майда ҳуқуқлар (guard, need). Улар сайтда кўринмайди.
 * Рухсат (permissions жадвали) шу амаллардан бир нечтасини очади, роль эса рухсатлардан тузилади.
 */
export const ADMIN_PERM = 'system.admin';
const FULL = ['view', 'create', 'update', 'delete'];
const ACTIONS = {
  data: FULL, inseminators: FULL, farmers: FULL, inseminations: FULL, semen: FULL, status: ['view'], market: FULL, billing: FULL,
  users: [...FULL, 'password'], roles: ['manage'],
};
const of = (keys, list) => keys.flatMap((k) => ACTIONS[k].filter((a) => !list || list.includes(a)).map((a) => `${k}.${a}`));
const WORK_KEYS = Object.keys(ACTIONS).filter((k) => !['users', 'roles'].includes(k));
const GRANTABLE = of(Object.keys(ACTIONS));
const ALL = [ADMIN_PERM, ...GRANTABLE];
const WORK = of(WORK_KEYS);
const VIEW = of(WORK_KEYS, ['view']);
const AREA = [...of(WORK_KEYS.filter((k) => k !== 'data'), ['view', 'create', 'update']), 'data.view'];

/** Асосий рухсатлар: [коди, номи, очадиган амаллари] */
const PERMISSIONS = [
  [ADMIN_PERM, 'Администратор', []],
  ['product.owner', 'Раҳбар', [...WORK, 'users.view']],
  ['users.view', 'Фойдаланувчилар рўйхати', ['users.view']],
  ['user.work', 'Фойдаланувчи', WORK],
  ['users.create', 'Фойдаланувчи қўшиш', ['users.create']],
  ['users.update', 'Фойдаланувчини таҳрирлаш', ['users.update']],
  ['users.password', 'Паролни алмаштириш', ['users.password']],
  ['users.delete', 'Фойдаланувчини ўчириш', ['users.delete']],
  ['roles.manage', 'Роль қўшиш', ['roles.manage']],
  ['user.guest', 'Кўрувчи', VIEW],
  ['org.admin', 'Ташкилот администратори', [...WORK, ...of(['users'])]],
  // «фақат ўзиники» (scope.js): ролга ёлғиз ўзи берилади, ўчириш ҳуқуқи йўқ
  ['inseminator.own', 'Осеменатор: фақат ўз иши', [...of(['inseminators', 'inseminations', 'semen'], ['view', 'create', 'update']), ...of(['farmers', 'status', 'market'], ['view'])]],
  ['farmer.own', 'Чорвадор: фақат ўз чорваси', [...of(['farmers', 'market'], ['view', 'create', 'update']), ...of(['inseminations', 'status', 'billing'], ['view'])]],
  // ҳудуд менежерлари (scope.js): ҳамма бўлимда ишлайди, лекин фақат ўз ҳудудида; маълумотномани фақат кўради, ўчириш ҳуқуқи йўқ
  ['region.own', 'Вилоят менежери: фақат ўз вилояти', AREA],
  ['district.own', 'Туман менежери: фақат ўз тумани', AREA],
  ['billing.work', 'Бухгалтер: тўлов ва обуналар', of(['billing'], ['view', 'create', 'update'])],
  ['semen.work', 'Уруғ омбори: уруғ ҳисоби ва буюртмалар', of(['semen'], ['view', 'create', 'update'])],
];
/** Асосий роллар (ўчирилмайди) ва биринчи марта қўшиладиган тайёр роллар: [коди, номи, рухсати] */
const SYSTEM_ROLES = [
  ['admin', 'Администратор', []],
  ['operator', 'Фойдаланувчи', ['user.work']],
  ['viewer', 'Кўрувчи', ['user.guest']],
];
const READY_ROLES = [
  ['owner', 'Раҳбар', ['product.owner']],
];
/** Аввалги тайёр роллар: лавозим эмас, битта амал эди. Рухсати рўйхатда қолади, роль эса ишлатилмаган бўлса олиб ташланади */
const OLD_ROLES = [['users_list', 'users.view'], ['users_create', 'users.create'], ['users_update', 'users.update'], ['users_password', 'users.password'], ['users_delete', 'users.delete'], ['roles_add', 'roles.manage']];
/** Excel'даги роллар. Менежер аризаларни ҳам кўради ва осеменатор, чорвадорга логин очади */
const EXCEL_ROLES = [
  ['manager', 'Менежер', ['user.work', 'users.view', 'users.create']],
  ['inseminator', 'Осеменатор', ['inseminator.own']],
  ['farmer', 'Чорвадор', ['farmer.own']],
];
const STAFF_ROLES = [
  ['region_manager', 'Вилоят менежери', ['region.own']],
  ['district_manager', 'Туман менежери', ['district.own']],
  ['accountant', 'Бухгалтер', ['billing.work']],
  ['storekeeper', 'Уруғ омбори ходими', ['semen.work']],
];
/** Кейин қўшилган тўпламлар: аввал ўрнатилган базага бир марта қўшилади. Белгиси — биринчи рухсат базада борми */
const ADDED = [
  [['farmer.own', 'inseminator.own'], EXCEL_ROLES],
  [['region.own', 'district.own', 'billing.work', 'semen.work'], STAFF_ROLES],
];

const catalog = async (db = pool) => new Map((await db.query('SELECT * FROM permissions ORDER BY is_system DESC, id')).rows.map((p) => [p.code, p]));

/** Рухсатлар очадиган амаллар */
const expand = (codes, cat) => new Set((codes || []).flatMap((c) => cat.get(c)?.grants || []).filter((c) => GRANTABLE.includes(c)));

/** Роль амалда нималарга ҳуқуқ беради: администраторда ҳаммаси, фаол бўлмаган роль ва рухсатда — ҳеч нарса */
function effective(role, codes, active, cat) {
  if (role === 'admin') return ALL;
  if (!active) return [];
  const set = expand((codes || []).filter((c) => cat.get(c)?.is_active), cat);
  // бўлимни кўрмасдан унда ишлаб бўлмайди
  for (const c of [...set]) if (ACTIONS[c.split('.')[0]].includes('view')) set.add(c.split('.')[0] + '.view');
  return ALL.filter((c) => set.has(c));
}

/** Фойдаланувчи роли номи ва рухсатлари билан */
export async function loadUser(id) {
  const [u, cat] = await Promise.all([
    one('SELECT u.*, (u.must_pay AND (u.paid_until IS NULL OR u.paid_until < current_date)) AS unpaid, r.name AS role_name, r.permissions AS role_perms, r.is_active AS role_active FROM users u LEFT JOIN roles r ON r.code=u.role WHERE u.id=$1', [id]),
    catalog(),
  ]);
  if (u) {
    u.permissions = effective(u.role, u.role_perms, u.role_active, cat);
    const type = scopeType(u.role_perms);
    u.scope = u.role !== 'admin' && type ? { type, id: u[LINK[type]], ...(type === 'district' && { region_id: u.region_id }) } : null;
    u.needs_payment = CLICK_ON && u.unpaid && u.role !== 'admin'; // администратор ўзини тўсиб қўймасин
  }
  return u;
}

const LINK_TEXT = {
  farmer: ['Бу логин қайси чорвадорники эканини танланг', 'Бундай чорвадор топилмади'],
  inseminator: ['Бу логин қайси осеменаторники эканини танланг', 'Бундай осеменатор топилмади'],
  region: ['Менежер қайси вилоятга масъул эканини танланг', 'Бундай вилоят топилмади'],
  district: ['Менежер қайси туманга масъул эканини танланг', 'Бундай туман топилмади'],
};

/** Роль рухсатлари me'никидан ошмайдими: ҳеч ким ўзидан кучлироқ ролни бера олмайди ва бошқара олмайди */
const within = (me, role, codes, cat) => me.permissions.includes(ADMIN_PERM) || (role !== 'admin' && [...expand(codes, cat)].every((c) => me.permissions.includes(c)));

/**
 * Логинни картага боғлаш: «фақат ўзиники» ролида қайси чорвадор ёки осеменатор экани кўрсатилиши шарт, бошқа ролда боғланиш олиб ташланади.
 * old — аввалги ҳолати; body'да юборилмаса ўшаниси қолади
 */
export async function linkFor(role, body = {}, old = {}) {
  const type = role === 'admin' ? null : scopeType((await one('SELECT permissions FROM roles WHERE code=$1', [role]))?.permissions);
  const link = Object.fromEntries(Object.values(LINK).map((c) => [c, null]));
  if (!type) return link;
  const col = LINK[type];
  const id = Number(body[col] === undefined ? old[col] : body[col]);
  if (!Number.isInteger(id) || id <= 0) {
    // картаси ўчирилган одамни ҳам таҳрирлаш (масалан блоклаш) мумкин бўлсин
    if (body[col] === undefined && old.role === role) return link;
    throw new HttpError(400, LINK_TEXT[type][0]);
  }
  const row = await one(`SELECT * FROM ${type}s WHERE id=$1`, [id]);
  if (!row) throw new HttpError(400, LINK_TEXT[type][1]);
  return { ...link, [col]: id, ...(type === 'district' && { region_id: row.region_id }) };
}

/** Фойдаланувчига фақат мавжуд, фаол ва ўзиникидан кучли бўлмаган роль берилади */
export async function checkRole(me, code) {
  const r = await one('SELECT * FROM roles WHERE code=$1 AND is_active', [String(code ?? '')]);
  if (!r) throw new HttpError(400, 'Бундай фаол роль йўқ');
  if (!within(me, r.code, r.permissions, await catalog())) throw new HttpError(403, 'Ўзингизда йўқ рухсатлари бор ролни бера олмайсиз');
}
/** Рухсатлари ўзиникидан кўп фойдаланувчига тегиб бўлмайди (масалан администратор пароли) */
export async function checkTarget(me, id) {
  const u = await one('SELECT u.id, u.role, u.farmer_id, u.inseminator_id, u.region_id, u.district_id, r.permissions FROM users u LEFT JOIN roles r ON r.code=u.role WHERE u.id=$1', [id]);
  if (!u) throw new HttpError(404, 'Топилмади');
  if (u.id !== me.id && !within(me, u.role, u.permissions, await catalog())) throw new HttpError(403, 'Бу фойдаланувчининг рухсатлари сизникидан кўп');
  return u;
}

/** Асосий рухсат ва роллар. Номи ва ҳолатини администратор ўзгартирган бўлса — тегилмайди */
export async function ensureRoles() {
  await tx(async (db) => {
    const cat = await catalog(db);
    if (!cat.has('user.work')) await firstSetup(db, cat);
    else {
      if (!cat.has('region.own')) for (const [code, perm] of OLD_ROLES) await db.query('DELETE FROM roles r WHERE r.code=$1 AND r.permissions=$2 AND NOT EXISTS (SELECT 1 FROM users u WHERE u.role=r.code)', [code, [perm]]);
      for (const [codes, roles] of ADDED) {
        if (cat.has(codes[0])) continue; // роль кейин ўчирилса, қайтиб чиқмайди
        for (const [code, name, grants] of PERMISSIONS.filter(([c]) => codes.includes(c)))
          await db.query('INSERT INTO permissions(code, name, grants, is_system) VALUES ($1,$2,$3,true) ON CONFLICT DO NOTHING', [code, name, grants]);
        for (const [code, name, perms] of roles) await db.query('INSERT INTO roles(code, name, permissions) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [code, name, perms]);
      }
    }
    // очадиган амаллари кодда белгиланади — янги бўлим қўшилса, ўзи янгиланади
    for (const [code, name, grants] of PERMISSIONS)
      await db.query('UPDATE permissions SET grants=$2 WHERE code=$1 AND is_system AND grants IS DISTINCT FROM $2', [code, grants]);
  });
}

/** Биринчи ишга тушиш ёки аввалги узун рўйхатдан (ҳар амал алоҳида рухсат эди) қисқасига ўтиш: ҳеч бир роль ҳуқуқини йўқотмайди */
async function firstSetup(db, old) {
  const LEGACY = new Map(WORK_KEYS.map((k) => [`${k}.edit`, of([k], ['create', 'update', 'delete'])]));
  await db.query('DELETE FROM permissions WHERE is_system');
  for (const [code, name, grants] of PERMISSIONS)
    await db.query('INSERT INTO permissions(code, name, grants, is_active, is_system) VALUES ($1,$2,$3,$4,true)', [code, name, grants, old.get(code)?.is_active ?? true]);
  const cat = await catalog(db);

  const roles = (await db.query('SELECT * FROM roles')).rows;
  for (const [code, name, perms] of [...SYSTEM_ROLES, ...READY_ROLES, ...EXCEL_ROLES, ...STAFF_ROLES]) {
    const system = SYSTEM_ROLES.some((r) => r[0] === code);
    if (!roles.some((r) => r.code === code)) await db.query('INSERT INTO roles(code, name, permissions, is_system) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [code, name, perms, system]);
    else if (system) await db.query('UPDATE roles SET name=$2 WHERE code=$1 AND lower(name)=lower($2)', [code, name]); // номи бош ҳарфдан
  }
  for (const r of roles) {
    if (r.code === 'admin') continue;
    const codes = [...new Set(r.permissions.flatMap((c) => LEGACY.get(c) || [c]))];
    const keep = codes.filter((c) => cat.has(c));
    const rest = codes.filter((c) => !cat.has(c) && GRANTABLE.includes(c));
    const same = (list) => list.length === rest.length && list.every((c) => rest.includes(c));
    if (same(WORK)) keep.push('user.work');
    else if (same(VIEW)) keep.push('user.guest');
    else if (rest.length) {
      // бошқача тузилган роль — ўз рухсати билан қолади
      const code = `role.${r.id}`;
      await db.query('INSERT INTO permissions(code, name, grants) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [code, r.name, rest]);
      keep.push(code);
    }
    await db.query('UPDATE roles SET permissions=$2 WHERE id=$1', [r.id, keep]);
  }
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
  const key = a === 'reports' ? `reports/${b}` : a;
  const rule = RULES[key];
  const read = ['GET', 'HEAD'].includes(req.method);
  const { scope } = req.user;
  if (scope && !(read && rule && !rule.read)) {
    if (!scope.id) return next(new HttpError(403, 'Логинингиз ҳали картангизга боғланмаган. Администраторга мурожаат қилинг'));
    if (!SCOPE_ACCESS[scope.type][read ? 'read' : 'write'].includes(key)) return next(new HttpError(403, 'Сизда бу амал учун рухсат йўқ'));
  }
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
const publicPerm = (p) => ({ id: p.id, code: p.code, name: p.name, is_active: p.is_active, is_system: p.is_system, grants: p.grants });
const cleanGrants = (v) => {
  const list = Array.isArray(v) ? WORK.filter((c) => v.includes(c)) : [];
  if (!list.length) throw new HttpError(400, 'Камида битта бўлимни белгиланг');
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
  if (await one('SELECT id FROM permissions WHERE code=$1', [code])) throw new HttpError(409, 'Бу код банд');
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
  scope: r.code === 'admin' ? null : scopeType(r.permissions), // логин картага боғланадими
  permissions: r.code === 'admin' ? [ADMIN_PERM] : r.permissions.filter((c) => cat.has(c)),
  allowed: within(me, r.code, r.permissions, cat), // бу ролни бериш ва ўзгартириш мумкинми
});
async function cleanRole(req, cat, id = 0) {
  const name = cleanName(req.body?.name, 'Роль');
  if (!Array.isArray(req.body.permissions)) throw new HttpError(400, 'Рухсатлар нотўғри юборилди');
  const list = [...new Set(req.body.permissions)];
  for (const c of list) if (c === ADMIN_PERM || !cat.has(c)) throw new HttpError(400, `Бу рухсатни бериб бўлмайди: ${c}`);
  if (list.length > 1 && scopeType(list)) throw new HttpError(400, 'Фақат ўзиникини кўрсатадиган рухсат ролга ёлғиз ўзи берилади');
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
