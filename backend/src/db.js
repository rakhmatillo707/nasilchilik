import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GEO, DISTRICT_FIXES, BREEDS, PERIODS } from './geo.js';

// DATE → 'YYYY-MM-DD' сатр, NUMERIC/BIGINT → сон
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/nasilchilik',
  // сервер UTC'да бўлса ҳам current_date Тошкент санаси бўлсин
  options: '-c timezone=Asia/Tashkent',
});
// бўш турган уланиш узилса (база қайта ишга тушса) сервер йиқилмасин — pool ўзи қайта уланади
pool.on('error', (e) => console.error('База уланиши узилди:', e.message));

export const q = async (text, params) => (await pool.query(text, params)).rows;
export const one = async (text, params) => (await pool.query(text, params)).rows[0] || null;

export async function tx(fn) {
  const client = await pool.connect();
  let broken;
  try {
    await client.query('BEGIN');
    const res = await fn(client);
    await client.query('COMMIT');
    return res;
  } catch (e) {
    // уланиш узилган бўлса, ROLLBACK хатоси асл сабабни яшириб қўймасин
    await client.query('ROLLBACK').catch((err) => (broken = err));
    throw e;
  } finally {
    client.release(broken); // бузилган уланиш pool'га қайтмайди
  }
}

/**
 * Вилоят/туман номларини geo.js билан мослаштиради.
 * Мавжуд қаторлар id'си сақланган ҳолда қайта номланади, етишмаганлари қўшилади.
 */
async function syncGeo(db) {
  const regions = (await db.query('SELECT id, name FROM regions')).rows;
  const districts = (await db.query('SELECT id, region_id, name, sort_order FROM districts')).rows;

  for (const [name, { t, s }] of Object.entries(GEO)) {
    const short = name.replace(/ вилояти$/, '');
    let region = regions.find((r) => r.name === name) || regions.find((r) => r.name === short);
    if (!region) region = (await db.query('INSERT INTO regions(name) VALUES ($1) RETURNING id, name', [name])).rows[0];
    else if (region.name !== name) await db.query('UPDATE regions SET name=$2 WHERE id=$1', [region.id, name]);

    const own = districts.filter((d) => d.region_id === region.id);
    const wanted = [...t.map((n) => ({ full: `${n} тумани`, old: n })), ...s.map((n) => ({ full: `${n} шаҳри` }))];
    for (const [i, w] of wanted.entries()) {
      const row = own.find((d) => d.name === w.full) || (w.old && own.find((d) => (DISTRICT_FIXES[d.name] || d.name) === w.old));
      if (!row) await db.query('INSERT INTO districts(region_id, name, sort_order) VALUES ($1,$2,$3)', [region.id, w.full, i]);
      else if (row.name !== w.full || row.sort_order !== i) await db.query('UPDATE districts SET name=$2, sort_order=$3 WHERE id=$1', [row.id, w.full, i]);
    }
  }

  // Наманган шаҳри ичидаги туман — алоҳида вилоят тумани эмас; ишлатилмаган бўлсагина олиб ташлаймиз
  await db.query(`DELETE FROM districts d WHERE d.name='Давлатобод'
    AND NOT EXISTS (SELECT 1 FROM farmers x WHERE x.district_id=d.id)
    AND NOT EXISTS (SELECT 1 FROM inseminators x WHERE x.district_id=d.id)
    AND NOT EXISTS (SELECT 1 FROM inseminator_areas x WHERE x.district_id=d.id)
    AND NOT EXISTS (SELECT 1 FROM market_listings x WHERE x.district_id=d.id)`);
}

export async function migrate() {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  await pool.query(fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8'));

  await tx(syncGeo);
  if ((await one('SELECT count(*)::int AS c FROM breeds')).c === 0) {
    for (const b of BREEDS) await q('INSERT INTO breeds(species,name_cyr,name_lat,name_ru) VALUES ($1,$2,$3,$4)', b);
  }
  if ((await one('SELECT count(*)::int AS c FROM bio_periods')).c === 0) {
    for (const p of PERIODS)
      await q(
        `INSERT INTO bio_periods(species,first_insem_min,first_insem_max,check1_min,check1_max,uzd_days,rectal_days,birth_min,birth_max)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        p
      );
  }
}
