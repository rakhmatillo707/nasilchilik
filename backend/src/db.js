import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GEO, BREEDS, PERIODS } from './geo.js';

// DATE → 'YYYY-MM-DD' сатр, NUMERIC/BIGINT → сон
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/nasilchilik',
});

export const q = async (text, params) => (await pool.query(text, params)).rows;
export const one = async (text, params) => (await pool.query(text, params)).rows[0] || null;

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await fn(client);
    await client.query('COMMIT');
    return res;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

export async function migrate() {
  const dir = path.dirname(fileURLToPath(import.meta.url));
  await pool.query(fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8'));

  const { c } = await one('SELECT count(*)::int AS c FROM regions');
  if (c === 0) {
    for (const [region, districts] of Object.entries(GEO)) {
      const r = await one('INSERT INTO regions(name) VALUES ($1) RETURNING id', [region]);
      for (const d of districts) await q('INSERT INTO districts(region_id, name) VALUES ($1,$2)', [r.id, d]);
    }
  }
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
