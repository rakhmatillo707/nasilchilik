import { Router } from 'express';
import { q } from './db.js';
import { INSEM_SELECT } from './routes.js';
import { column, inArea, scopeSql, servedFarmer } from './scope.js';

const r = Router();

/** «Фақат ўзиники» роллари учун қўшимча шарт; қоидаси йўқ рол ҳеч нарса кўрмайди */
const only = (req, rules) => scopeSql(req.user.scope, rules);
const FARMERS = { farmer: column('f.id'), inseminator: servedFarmer('f'), ...inArea('f') };
const INSEMINATORS = { inseminator: column('ins.id'), ...inArea('ins') };
// ҳудуд менежерига жамланмада фақат ўз вилояти ёки тумани қатори чиқади
const EVERY = { farmer: () => 'true', inseminator: () => 'true' };
const REGIONS = { ...EVERY, region: column('id'), district: (id) => `id = (SELECT region_id FROM districts WHERE id=${id})` };
const DISTRICTS = { ...EVERY, region: column('region_id'), district: column('id') };
const INSEMS = { farmer: column('x.farmer_id'), inseminator: column('x.inseminator_id'), ...inArea('x') };
const ANIMALS = { farmer: column('a.farmer_id'), inseminator: column('li.inseminator_id'), ...inArea('f') }; // осеменаторга — охирги марта ўзи уруғлантирганлари

const yearOf = (req) => Number(req.query.year) || new Date().getFullYear();

/**
 * Республика (вилоятлар бўйича) ёки вилоят (туманлар бўйича) жамловчи сўров.
 * base(ph) — ҳар бир қаторида region_id, district_id бўлган SQL
 * aggs — "SUM(b.x) AS x" кўринишидаги ифодалар
 */
async function aggregate(req, base, aggs) {
  const params = [];
  const ph = (v) => {
    params.push(v);
    return '$' + params.length;
  };
  const baseSql = base(ph);
  let groupSql, key;
  if (req.query.region_id) {
    groupSql = `SELECT id, name, sort_order AS sort FROM districts WHERE region_id = ${ph(req.query.region_id)} AND ${only(req, DISTRICTS)}`;
    key = 'district_id';
  } else {
    groupSql = `SELECT id, name, id AS sort FROM regions WHERE ${only(req, REGIONS)}`;
    key = 'region_id';
  }
  return q(
    `WITH g AS (${groupSql}), b AS (${baseSql})
     SELECT g.id, g.name, ${aggs.join(', ')}
     FROM g LEFT JOIN b ON b.${key} = g.id
     GROUP BY g.id, g.name, g.sort ORDER BY g.sort`,
    params
  );
}

/* ---------- 1. Осеменатор ---------- */
r.get('/inseminators', async (req, res) => {
  const rows = await aggregate(
    req,
    (ph) => {
      const y = ph(yearOf(req));
      return `SELECT ins.id, ins.region_id, ins.district_id,
        count(i.id) AS svc,
        count(i.id) FILTER (WHERE a.species='қорамол') AS svc_cattle,
        count(i.id) FILTER (WHERE a.species='қўй') AS svc_sheep,
        count(i.id) FILTER (WHERE a.species NOT IN ('қорамол','қўй')) AS svc_other
       FROM inseminators ins
       LEFT JOIN inseminations i ON i.inseminator_id=ins.id AND extract(year from i.insem_date)=${y}
       LEFT JOIN animals a ON a.id=i.animal_id
       WHERE ${only(req, INSEMINATORS)}
       GROUP BY ins.id`;
    },
    [
      'count(b.id)::int AS count',
      'coalesce(sum(b.svc),0)::int AS service_count',
      'coalesce(sum(b.svc_cattle),0)::int AS svc_cattle',
      'coalesce(sum(b.svc_sheep),0)::int AS svc_sheep',
      'coalesce(sum(b.svc_other),0)::int AS svc_other',
    ]
  );
  res.json(rows);
});

/* ---------- 2. Чорвадорлар ---------- */
r.get('/farmers', async (req, res) => {
  res.json(
    await aggregate(
      req,
      () => `SELECT f.id, f.region_id, f.district_id,
        count(a.id) FILTER (WHERE a.species='қорамол') AS cattle,
        count(a.id) FILTER (WHERE a.species='қўй') AS sheep,
        count(a.id) AS animals
       FROM farmers f LEFT JOIN animals a ON a.farmer_id=f.id AND a.status='боқувда'
       WHERE ${only(req, FARMERS)}
       GROUP BY f.id`,
      [
        'count(b.id)::int AS count',
        'coalesce(sum(b.cattle),0)::int AS cattle',
        'coalesce(sum(b.sheep),0)::int AS sheep',
        'coalesce(sum(b.animals),0)::int AS animals',
      ]
    )
  );
});

/* ---------- 3. Уруғлантириш ---------- */
const insemBase = (req) => (ph) => {
  const y = ph(yearOf(req));
  return `SELECT x.* FROM (${INSEM_SELECT}) x WHERE extract(year from x.insem_date)=${y} AND ${only(req, INSEMS)}`;
};

r.get('/inseminations', async (req, res) => {
  res.json(
    await aggregate(req, insemBase(req), [
      'count(b.id)::int AS total',
      'coalesce(sum(b.price),0)/1e6 AS total_sum',
      `count(b.id) FILTER (WHERE b.result_status='жараёнда')::int AS progress`,
      `coalesce(sum(b.price) FILTER (WHERE b.result_status='жараёнда'),0)/1e6 AS progress_sum`,
      `count(b.id) FILTER (WHERE b.result_status IN ('ижобий','туғилди'))::int AS positive`,
      `coalesce(sum(b.price) FILTER (WHERE b.result_status IN ('ижобий','туғилди')),0)/1e6 AS positive_sum`,
      `count(b.id) FILTER (WHERE b.result_status='салбий')::int AS negative`,
      `coalesce(sum(b.price) FILTER (WHERE b.result_status='салбий'),0)/1e6 AS negative_sum`,
    ])
  );
});

// туман бўйича чорвадорлар кесимида
r.get('/inseminations/farmers', async (req, res) => {
  const y = yearOf(req);
  res.json(
    await q(
      `SELECT f.id, f.mahalla, f.full_name, f.phone,
        (SELECT count(*)::int FROM animals a WHERE a.farmer_id=f.id AND a.status='боқувда') AS animals,
        count(DISTINCT x.animal_id)::int AS inseminated,
        count(x.id) FILTER (WHERE x.result_status IN ('ижобий','туғилди'))::int AS positive,
        count(x.id) FILTER (WHERE x.result_status='салбий')::int AS negative,
        count(x.id) FILTER (WHERE x.result_status='жараёнда')::int AS progress
       FROM farmers f
       LEFT JOIN (${INSEM_SELECT}) x ON x.farmer_id=f.id AND extract(year from x.insem_date)=$2 AND ${only(req, INSEMS)}
       WHERE f.district_id=$1 AND ${only(req, FARMERS)}
       GROUP BY f.id ORDER BY f.mahalla NULLS LAST, f.full_name`,
      [req.query.district_id, y]
    )
  );
});

/* ---------- 4. Уруғ ҳисоби ---------- */
const semenBase = (req) => (ph) => {
  const y = ph(yearOf(req));
  return `SELECT ins.id, ins.region_id, ins.district_id, ins.full_name, ins.phone,
      coalesce(sum(CASE WHEN extract(year from t.tx_date) < ${y} THEN CASE WHEN t.tx_type='кирим' THEN t.qty ELSE -t.qty END END),0) AS start_qty,
      coalesce(sum(t.qty) FILTER (WHERE extract(year from t.tx_date)=${y} AND t.tx_type='кирим'),0) AS bought,
      coalesce(sum(t.qty) FILTER (WHERE extract(year from t.tx_date)=${y} AND t.tx_type='чиқим'),0) AS used
    FROM inseminators ins LEFT JOIN semen_transactions t ON t.inseminator_id=ins.id
    WHERE ${only(req, INSEMINATORS)}
    GROUP BY ins.id`;
};

r.get('/semen', async (req, res) => {
  res.json(
    await aggregate(req, semenBase(req), [
      'count(b.id) FILTER (WHERE b.start_qty>0)::int AS start_staff',
      'coalesce(sum(b.start_qty),0)::int AS start_qty',
      'count(b.id) FILTER (WHERE b.bought>0)::int AS bought_staff',
      'coalesce(sum(b.bought),0)::int AS bought',
      'count(b.id) FILTER (WHERE b.used>0)::int AS used_staff',
      'coalesce(sum(b.used),0)::int AS used',
      'count(b.id) FILTER (WHERE b.start_qty+b.bought-b.used>0)::int AS end_staff',
      'coalesce(sum(b.start_qty+b.bought-b.used),0)::int AS end_qty',
    ])
  );
});

r.get('/semen/inseminators', async (req, res) => {
  const params = [];
  const base = semenBase(req)((v) => (params.push(v), '$' + params.length));
  params.push(req.query.district_id);
  res.json(
    await q(
      `SELECT b.*, (b.start_qty + b.bought - b.used)::int AS balance, d.name AS district_name
       FROM (${base}) b LEFT JOIN districts d ON d.id=b.district_id
       WHERE b.district_id = $${params.length} ORDER BY b.full_name`,
      params
    )
  );
});

/* ---------- 5. Жорий ҳолат ---------- */
const STATUS_ANIMALS = `
  SELECT a.id, a.farmer_id, a.species, a.nickname, a.sex, a.tag_number, a.birth_year, a.last_calving_date,
    b.name_cyr AS breed_name, f.region_id, f.district_id,
    li.id AS insem_id, li.insem_date, li.check1_date, li.check1_result, li.uzd_date, li.uzd_result,
    li.rectal_date, li.rectal_result, li.birth_date, li.birth_result,
    li.insem_date + p.check1_min AS check_start, li.insem_date + p.check1_max AS check_end,
    li.insem_date + p.uzd_days AS uzd_plan, li.insem_date + p.rectal_days AS rectal_plan,
    li.insem_date + p.birth_min AS birth_start, li.insem_date + p.birth_max AS birth_end,
    -- бўғоз ёки натижаси кутилаётган сигирга келгуси уруғлантириш санаси қўйилмайди
    CASE WHEN o.failed THEN o.failed_on WHEN o.open THEN NULL ELSE a.last_calving_date + coalesce(p.first_insem_min, 40) END AS next_insem_date,
    CASE WHEN o.failed THEN o.failed_on + 21 WHEN o.open THEN NULL ELSE a.last_calving_date + coalesce(p.first_insem_max, 60) END AS insem_deadline,
    CASE
      WHEN a.sex <> 'урғочи' THEN 'male'
      WHEN o.open AND NOT o.failed THEN 'inseminated'
      WHEN current_date > (CASE WHEN o.failed THEN o.failed_on + 21 ELSE a.last_calving_date + coalesce(p.first_insem_max, 60) END) THEN 'overdue'
      ELSE 'before'
    END AS st
  FROM animals a
  JOIN farmers f ON f.id=a.farmer_id
  LEFT JOIN breeds b ON b.id=a.breed_id
  LEFT JOIN bio_periods p ON p.species=a.species
  LEFT JOIN LATERAL (SELECT * FROM inseminations i WHERE i.animal_id=a.id ORDER BY i.insem_date DESC, i.id DESC LIMIT 1) li ON true
  -- open: охирги уруғлантириш ҳали туғиш билан якунланмаган (туққан санаси чорва картасида киритилган бўлса ҳам якунланган)
  CROSS JOIN LATERAL (SELECT li.id IS NOT NULL AND li.birth_date IS NULL AND (a.last_calving_date IS NULL OR li.insem_date > a.last_calving_date) AS open) o1
  -- failed: натижа салбий; failed_on — айнан қайси текширувда аниқланган сана
  CROSS JOIN LATERAL (SELECT o1.open,
      o1.open AND (coalesce(li.check1_result,'')='қайта уруғлантириш' OR coalesce(li.uzd_result,'')='рад' OR coalesce(li.rectal_result,'')='рад') AS failed,
      CASE WHEN li.check1_result='қайта уруғлантириш' THEN coalesce(li.check1_date, li.insem_date + coalesce(p.check1_max, 21))
           WHEN li.uzd_result='рад' THEN coalesce(li.uzd_date, li.insem_date + coalesce(p.uzd_days, 30))
           ELSE coalesce(li.rectal_date, li.insem_date + coalesce(p.rectal_days, 90)) END AS failed_on) o
  WHERE a.status='боқувда'`;
const statusAnimals = (req) => `${STATUS_ANIMALS} AND ${only(req, ANIMALS)}`;

const sexCond = (req) => (req.query.sex === 'male' ? `a.sex <> 'урғочи'` : `a.sex = 'урғочи'`);

r.get('/status', async (req, res) => {
  res.json(
    await aggregate(req, () => `${statusAnimals(req)} AND ${sexCond(req)}`, [
      'count(DISTINCT b.farmer_id)::int AS farmers',
      'count(b.id)::int AS animals',
      `count(b.id) FILTER (WHERE b.st='before')::int AS before`,
      `count(b.id) FILTER (WHERE b.st='inseminated')::int AS inseminated`,
      `count(b.id) FILTER (WHERE b.st='overdue')::int AS overdue`,
    ])
  );
});

r.get('/status/farmers', async (req, res) => {
  res.json(
    await q(
      `SELECT f.id, f.mahalla, f.full_name, f.phone,
        count(s.id)::int AS animals,
        count(s.id) FILTER (WHERE s.st='before')::int AS before,
        count(s.id) FILTER (WHERE s.st='inseminated')::int AS inseminated,
        count(s.id) FILTER (WHERE s.st='overdue')::int AS overdue
       FROM farmers f
       LEFT JOIN (${statusAnimals(req)} AND ${sexCond(req)}) s ON s.farmer_id=f.id
       WHERE f.district_id=$1 AND ${only(req, FARMERS)}
       GROUP BY f.id ORDER BY f.mahalla NULLS LAST, f.full_name`,
      [req.query.district_id]
    )
  );
});

r.get('/status/animals', async (req, res) => {
  res.json(await q(`SELECT * FROM (${statusAnimals(req)} AND ${sexCond(req)}) s WHERE s.farmer_id=$1 ORDER BY s.id`, [req.query.farmer_id]));
});

/* ---------- Бугунги ишлар (телефондаги бош экран) ---------- */
// Ҳар бир сигирнинг навбатдаги иши: текширув, УЗИ, ректал, туғиш ёки уруғлантириш.
// bucket: now — муддати келган, late — муддати ўтган, soon — 14 кун ичида
r.get('/tasks', async (req, res) => {
  res.json(
    await q(
      `WITH s AS (${statusAnimals(req)} AND a.sex = 'урғочи'),
       k AS (
         SELECT s.*, CASE
           WHEN s.st <> 'inseminated' THEN 'insem'
           WHEN s.check1_result IS NULL AND s.uzd_result IS NULL AND s.rectal_result IS NULL THEN 'check'
           WHEN s.rectal_result IS NOT NULL OR current_date >= s.birth_start THEN 'birth'
           WHEN s.uzd_result IS NOT NULL OR current_date >= s.rectal_plan THEN 'rectal'
           ELSE 'uzd' END AS kind
         FROM s
       ),
       t AS (
         SELECT k.*,
           CASE kind WHEN 'insem' THEN next_insem_date WHEN 'check' THEN check_start WHEN 'uzd' THEN uzd_plan WHEN 'rectal' THEN rectal_plan ELSE birth_start END AS due_from,
           CASE kind WHEN 'insem' THEN insem_deadline WHEN 'check' THEN check_end WHEN 'uzd' THEN uzd_plan + 7 WHEN 'rectal' THEN rectal_plan + 7 ELSE birth_end END AS due_to
         FROM k
       ),
       b AS (
         SELECT t.*, CASE WHEN current_date > due_to THEN 'late' WHEN current_date >= due_from THEN 'now' ELSE 'soon' END AS bucket
         FROM t WHERE due_from <= current_date + 14
       ),
       n AS (
         SELECT b.*, count(*) OVER (PARTITION BY bucket)::int AS total,
           row_number() OVER (PARTITION BY bucket ORDER BY CASE WHEN bucket='late' THEN current_date - due_to ELSE due_to - current_date END, id) AS rn
         FROM b
       )
       SELECT n.id, n.kind, n.bucket, n.total, n.due_from, n.due_to, (current_date - n.due_to) AS late_days, (n.due_from - current_date) AS in_days,
         n.insem_id, n.species, n.breed_name, n.tag_number, n.nickname, n.farmer_id,
         f.full_name AS farmer_name, f.phone AS farmer_phone, f.mahalla, f.region_id, f.district_id, d.name AS district_name, rg.name AS region_name
       FROM n JOIN farmers f ON f.id=n.farmer_id
       LEFT JOIN districts d ON d.id=f.district_id LEFT JOIN regions rg ON rg.id=f.region_id
       WHERE n.rn <= 100 ORDER BY n.bucket, n.rn`
    )
  );
});

/* ---------- 7. Биллинг ---------- */
r.get('/billing', async (req, res) => {
  res.json(
    await aggregate(
      req,
      (ph) => `SELECT p.id, p.farmer_id, p.amount, f.region_id, f.district_id
        FROM payments p JOIN farmers f ON f.id=p.farmer_id WHERE extract(year from p.pay_date)=${ph(yearOf(req))} AND ${only(req, { farmer: column('f.id'), ...inArea('f') })}`,
      ['count(DISTINCT b.farmer_id)::int AS users', 'coalesce(sum(b.amount),0)/1e6 AS amount']
    )
  );
});

/** Click орқали тушган ҳамма пул: чорвадордан ташқари (осеменатор, менежер) тўлаганлари ҳам */
r.get('/click', async (_req, res) => {
  res.json(
    await q(
      `SELECT c.id, c.paid_at, c.plan_name, c.amount, c.start_date, c.end_date, c.click_trans_id, c.username, u.full_name, u.phone, rl.name AS role_name
       FROM click_payments c LEFT JOIN users u ON u.id=c.user_id LEFT JOIN roles rl ON rl.code=u.role
       WHERE c.status='paid' ORDER BY c.paid_at DESC, c.id DESC LIMIT 1000`
    )
  );
});

export default r;
