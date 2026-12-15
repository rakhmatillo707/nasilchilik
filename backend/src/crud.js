import { Router } from 'express';
import { pool, q, one } from './db.js';
import { scopeSql } from './scope.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Танланган майдонларни олади; бўш сатр → NULL */
export function pick(body, fields) {
  const out = {};
  for (const f of fields) {
    if (body[f] === undefined) continue;
    let v = body[f];
    if (v === '') v = null;
    if (v !== null && typeof v === 'object') v = JSON.stringify(v);
    out[f] = v;
  }
  return out;
}

// Бўш қолдирилган майдон → устуннинг DEFAULT қиймати (нарх → 0, қолганлари → NULL)
export async function insertRow(db, table, input) {
  const data = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== null));
  const cols = Object.keys(data);
  if (!cols.length) throw new HttpError(400, 'Маълумот бўш');
  const sql = `INSERT INTO ${table} (${cols.join(',')}) VALUES (${cols.map((_, i) => '$' + (i + 1)).join(',')}) RETURNING *`;
  return (await db.query(sql, Object.values(data))).rows[0];
}

export async function updateRow(db, table, id, data) {
  const cols = Object.keys(data);
  if (!cols.length) {
    const same = (await db.query(`SELECT * FROM ${table} WHERE id=$1`, [id])).rows[0];
    if (!same) throw new HttpError(404, 'Топилмади');
    return same;
  }
  const params = [];
  const set = cols.map((c) => `${c}=${data[c] === null ? 'DEFAULT' : '$' + params.push(data[c])}`);
  const sql = `UPDATE ${table} SET ${set.join(',')} WHERE id=$${params.push(id)} RETURNING *`;
  const row = (await db.query(sql, params)).rows[0];
  if (!row) throw new HttpError(404, 'Топилмади');
  return row;
}

/** WHERE шартларини query параметрлардан қуради */
export function buildWhere(query, filters = {}, search = []) {
  const where = [];
  const params = [];
  for (const [key, col] of Object.entries(filters)) {
    const v = query[key];
    if (v === undefined || v === '') continue;
    params.push(v);
    where.push(`${col} = $${params.length}`);
  }
  if (query.search && search.length) {
    params.push(`%${query.search}%`);
    where.push(`(${search.map((c) => `${c}::text ILIKE $${params.length}`).join(' OR ')})`);
  }
  return { where: where.length ? 'WHERE ' + where.join(' AND ') : '', params };
}

/**
 * Стандарт CRUD роутер.
 * select — "SELECT ... FROM table t ..." (WHERE-сиз) ёки (query) => шундай сатр
 * validate(data, body) — сақлашдан олдинги текширув (async бўлиши мумкин); data'ни тўғрилаши ҳам мумкин
 * guard(id, method) — ўзгартириш/ўчириш мумкин бўлмаса HttpError ташлайди
 * remove(id) — ўчириш билан бирга бошқа жадваллар ҳам янгиланса
 * scope — «фақат ўзиники» роллари ва ҳудуд менежерлари учун: { farmer: { see: (id) => sql, own, edit, hide, check }, region: … }
 *   see — қайси қаторлар кўринади; own — эгаси ёзиладиган устун; edit: (id) => sql — own ўрнига, қайси қаторлар ўзгаради (фақат t жадвали);
 *   own ҳам, edit ҳам бўлмаса фақат кўради; hide — кўрсатилмайдиган устунлар;
 *   check(data, id, { row, body }) — сақлашдан олдинги қўшимча текширув; row — ўзгартирилаётган ёзув id'си
 */
export function crud(table, fields, opts = {}) {
  const { select = `SELECT t.* FROM ${table} t`, filters = {}, search = [], order = 't.id DESC', required = [] } = opts;
  const sel = typeof select === 'function' ? select : () => select;
  const r = Router();

  const ruleOf = (req) => (req.user.scope ? opts.scope?.[req.user.scope.type] || { see: () => 'false' } : null);
  const seen = (req) => scopeSql(req.user.scope, { [req.user.scope?.type]: ruleOf(req)?.see });
  const strip = (req, row) => (ruleOf(req)?.hide ? Object.fromEntries(Object.entries(row).filter(([k]) => !ruleOf(req).hide.includes(k))) : row);
  /** Чекланган фойдаланувчи фақат ўз ёзувини ўзгартиради; эгасини сервер ўзи қўяди */
  const mine = async (req, id) => {
    const rule = ruleOf(req);
    if (!rule) return;
    if (!rule.own && !rule.edit) throw new HttpError(403, 'Сизда бу амал учун рухсат йўқ');
    const cond = rule.edit || ((v) => `t.${rule.own}=${v}`);
    if (id !== undefined && !(await one(`SELECT 1 FROM ${table} t WHERE t.id=$1 AND ${scopeSql(req.user.scope, { [req.user.scope.type]: cond })}`, [id]))) throw new HttpError(404, 'Топилмади');
  };
  const stamp = async (req, data) => {
    const rule = ruleOf(req);
    if (!rule) return;
    if (rule.own) data[rule.own] = req.user.scope.id;
    await rule.check?.(data, req.user.scope.id, { row: req.params.id, body: req.body });
  };

  r.get('/', async (req, res) => {
    const hide = ruleOf(req)?.hide || [];
    const { where, params } = buildWhere(req.query, filters, search.filter((c) => !hide.includes(c.split('.')[1])));
    const rows = await q(`${sel(req.query)} ${where ? `${where} AND` : 'WHERE'} ${seen(req)} ORDER BY ${order}`, params);
    res.json(rows.map((row) => strip(req, row)));
  });

  r.get('/:id', async (req, res) => {
    const row = await one(`${sel(req.query)} WHERE t.id = $1 AND ${seen(req)}`, [req.params.id]);
    if (!row) throw new HttpError(404, 'Топилмади');
    res.json(strip(req, row));
  });

  r.post('/', async (req, res) => {
    await mine(req);
    if (ruleOf(req)?.own) req.body = { ...req.body, [ruleOf(req).own]: req.user.scope.id };
    for (const f of required) if (req.body[f] === undefined || req.body[f] === '' || req.body[f] === null) throw new HttpError(400, `Мажбурий майдон: ${f}`);
    const data = pick(req.body, fields);
    await opts.validate?.(data, req.body);
    await stamp(req, data);
    const row = opts.create ? await opts.create(req.body, data) : await insertRow(pool, table, data);
    res.status(201).json(row);
  });

  r.put('/:id', async (req, res) => {
    await mine(req, req.params.id);
    const data = pick(req.body, fields);
    await opts.validate?.(data, req.body);
    await stamp(req, data);
    await opts.guard?.(req.params.id, 'PUT');
    const row = opts.update ? await opts.update(req.params.id, req.body, data) : await updateRow(pool, table, req.params.id, data);
    res.json(row);
  });

  r.delete('/:id', async (req, res) => {
    await mine(req, req.params.id);
    await opts.guard?.(req.params.id, 'DELETE');
    const row = opts.remove ? await opts.remove(req.params.id) : await one(`DELETE FROM ${table} WHERE id=$1 RETURNING id`, [req.params.id]);
    if (!row) throw new HttpError(404, 'Топилмади');
    res.json({ ok: true });
  });

  return r;
}
