import { Router } from 'express';
import { pool, q, one, tx } from './db.js';
import { crud, insertRow, updateRow, HttpError } from './crud.js';

const api = Router();

/* ---------- Ҳудудлар ---------- */
api.get('/regions', async (_req, res) => res.json(await q('SELECT * FROM regions ORDER BY id')));
api.get('/districts', async (req, res) => {
  if (req.query.region_id) return res.json(await q('SELECT * FROM districts WHERE region_id=$1 ORDER BY sort_order, name', [req.query.region_id]));
  res.json(await q('SELECT * FROM districts ORDER BY region_id, sort_order, name'));
});
api.get('/mahallas', async (req, res) => {
  res.json(
    (await q('SELECT DISTINCT mahalla FROM farmers WHERE mahalla IS NOT NULL AND ($1::int IS NULL OR district_id=$1) ORDER BY 1', [req.query.district_id || null])).map(
      (r) => r.mahalla
    )
  );
});
api.get('/geo/:level/:id', async (req, res) => {
  const t = req.params.level === 'region' ? 'regions' : 'districts';
  const row = await one(
    t === 'regions' ? 'SELECT id, name FROM regions WHERE id=$1' : 'SELECT d.id, d.name, d.region_id, r.name AS region_name FROM districts d JOIN regions r ON r.id=d.region_id WHERE d.id=$1',
    [req.params.id]
  );
  if (!row) throw new HttpError(404, 'Топилмади');
  res.json(row);
});

/* ---------- 0. Маълумотлар ---------- */
api.use(
  '/breeds',
  crud('breeds', ['species', 'name_cyr', 'name_lat', 'name_ru', 'status'], {
    filters: { species: 't.species', status: 't.status' },
    search: ['t.name_cyr', 't.name_lat', 't.name_ru'],
    order: 't.species, t.name_cyr',
    required: ['species', 'name_cyr'],
  })
);

api.use(
  '/periods',
  crud('bio_periods', ['species', 'first_insem_min', 'first_insem_max', 'check1_min', 'check1_max', 'uzd_days', 'rectal_days', 'birth_min', 'birth_max'], {
    order: 't.id',
    required: ['species'],
  })
);

/* ---------- 1. Осеменатор ---------- */
const INS_FIELDS = ['passport', 'birth_date', 'full_name', 'pinfl', 'education', 'phone', 'region_id', 'district_id', 'address', 'location', 'certificate', 'photo'];

async function saveAreas(db, id, areas) {
  if (!Array.isArray(areas)) return;
  await db.query('DELETE FROM inseminator_areas WHERE inseminator_id=$1', [id]);
  for (const a of areas) {
    if (!a.region_id) continue;
    await db.query('INSERT INTO inseminator_areas(inseminator_id, region_id, district_id) VALUES ($1,$2,$3)', [id, a.region_id, a.district_id || null]);
  }
}

api.use(
  '/inseminators',
  crud('inseminators', INS_FIELDS, {
    select: `SELECT t.*, r.name AS region_name, d.name AS district_name,
      (SELECT count(*)::int FROM inseminations i WHERE i.inseminator_id=t.id) AS service_count,
      (SELECT coalesce(json_agg(json_build_object('region_id',a.region_id,'district_id',a.district_id,
          'region_name',ar.name,'district_name',ad.name)),'[]'::json)
         FROM inseminator_areas a LEFT JOIN regions ar ON ar.id=a.region_id LEFT JOIN districts ad ON ad.id=a.district_id
        WHERE a.inseminator_id=t.id) AS areas
      FROM inseminators t LEFT JOIN regions r ON r.id=t.region_id LEFT JOIN districts d ON d.id=t.district_id`,
    filters: { region_id: 't.region_id', district_id: 't.district_id' },
    search: ['t.full_name', 't.passport', 't.pinfl', 't.phone'],
    order: 't.full_name',
    required: ['full_name'],
    create: (body, data) =>
      tx(async (db) => {
        const row = await insertRow(db, 'inseminators', data);
        await saveAreas(db, row.id, body.areas);
        return row;
      }),
    update: (id, body, data) =>
      tx(async (db) => {
        const row = await updateRow(db, 'inseminators', id, data);
        await saveAreas(db, id, body.areas);
        return row;
      }),
  })
);

api.use(
  '/services',
  crud('inseminator_services', ['inseminator_id', 'species', 'breed_id', 'price', 'info', 'photo', 'status', 'service_date'], {
    select: `SELECT t.*, b.name_cyr AS breed_name, s.cnt AS used_count, s.cnt * t.price AS used_sum
      FROM inseminator_services t LEFT JOIN breeds b ON b.id=t.breed_id
      LEFT JOIN LATERAL (SELECT count(*)::int AS cnt FROM inseminations i
        WHERE i.inseminator_id=t.inseminator_id AND i.semen_breed_id=t.breed_id) s ON true`,
    filters: { inseminator_id: 't.inseminator_id', status: 't.status' },
    required: ['inseminator_id', 'species'],
  })
);

/* ---------- 2. Чорвадорлар ---------- */
api.use(
  '/farmers',
  crud('farmers', ['passport', 'birth_date', 'full_name', 'pinfl', 'region_id', 'district_id', 'mahalla', 'address', 'phone', 'location'], {
    select: `SELECT t.*, r.name AS region_name, d.name AS district_name,
      (SELECT count(*)::int FROM animals a WHERE a.farmer_id=t.id AND a.status='боқувда' AND a.species='қорамол') AS cattle_count,
      (SELECT count(*)::int FROM animals a WHERE a.farmer_id=t.id AND a.status='боқувда' AND a.species='қўй') AS sheep_count,
      (SELECT count(*)::int FROM animals a WHERE a.farmer_id=t.id AND a.status='боқувда') AS animal_count
      FROM farmers t LEFT JOIN regions r ON r.id=t.region_id LEFT JOIN districts d ON d.id=t.district_id`,
    filters: { region_id: 't.region_id', district_id: 't.district_id', mahalla: 't.mahalla' },
    search: ['t.full_name', 't.passport', 't.pinfl', 't.phone'],
    order: 't.full_name',
    required: ['full_name'],
  })
);

async function saveCalves(db, animalId, calves) {
  if (!Array.isArray(calves)) return;
  await db.query('DELETE FROM calves WHERE mother_id=$1', [animalId]);
  for (const c of calves) {
    if (!c.birth_date && !c.birth_year && !c.sex && !c.father_breed_id) continue;
    await db.query('INSERT INTO calves(mother_id, birth_date, birth_year, sex, father_breed_id) VALUES ($1,$2,$3,$4,$5)', [
      animalId,
      c.birth_date || null,
      c.birth_year || (c.birth_date ? Number(String(c.birth_date).slice(0, 4)) : null),
      c.sex || null,
      c.father_breed_id || null,
    ]);
  }
}

api.use(
  '/animals',
  crud('animals', ['farmer_id', 'species', 'breed_id', 'nickname', 'sex', 'tag_number', 'birth_year', 'color', 'notes', 'photo', 'status', 'last_calving_date', 'mother', 'father'], {
    select: `SELECT t.*, b.name_cyr AS breed_name, f.full_name AS farmer_name,
      mb.name_cyr AS mother_breed, fb.name_cyr AS father_breed,
      (SELECT count(*)::int FROM calves c WHERE c.mother_id=t.id) AS calves_count,
      (SELECT coalesce(json_agg(json_build_object('birth_date',c.birth_date,'birth_year',c.birth_year,'sex',c.sex,'father_breed_id',c.father_breed_id) ORDER BY c.id),'[]'::json)
         FROM calves c WHERE c.mother_id=t.id) AS calves
      FROM animals t JOIN farmers f ON f.id=t.farmer_id
      LEFT JOIN breeds b ON b.id=t.breed_id
      LEFT JOIN breeds mb ON mb.id = NULLIF(t.mother->>'breed_id','')::int
      LEFT JOIN breeds fb ON fb.id = NULLIF(t.father->>'breed_id','')::int`,
    filters: { farmer_id: 't.farmer_id', species: 't.species', sex: 't.sex', status: 't.status', breed_id: 't.breed_id' },
    search: ['t.nickname', 't.tag_number'],
    required: ['farmer_id', 'species'],
    create: (body, data) =>
      tx(async (db) => {
        const row = await insertRow(db, 'animals', data);
        await saveCalves(db, row.id, body.calves);
        return row;
      }),
    update: (id, body, data) =>
      tx(async (db) => {
        const row = await updateRow(db, 'animals', id, data);
        await saveCalves(db, id, body.calves);
        return row;
      }),
  })
);

/* ---------- 3. Уруғлантириш ---------- */
const INSEM_FIELDS = [
  'animal_id', 'inseminator_id', 'insem_date', 'semen_batch', 'semen_breed_id', 'semen_info', 'note', 'photo', 'price',
  'check1_date', 'check1_result', 'uzd_date', 'uzd_result', 'rectal_date', 'rectal_result', 'birth_date', 'birth_result', 'calves_count',
];

export const INSEM_SELECT = `SELECT t.*, a.farmer_id, a.species, a.tag_number, a.nickname, a.sex,
    ab.name_cyr AS animal_breed, sb.name_cyr AS semen_breed,
    f.full_name AS farmer_name, f.phone AS farmer_phone, f.mahalla, f.region_id, f.district_id,
    i.full_name AS inseminator_name, i.phone AS inseminator_phone,
    t.insem_date + p.check1_min AS check_start, t.insem_date + p.check1_max AS check_end,
    t.insem_date + p.uzd_days AS uzd_plan, t.insem_date + p.rectal_days AS rectal_plan,
    t.insem_date + p.birth_min AS birth_start, t.insem_date + p.birth_max AS birth_end,
    CASE WHEN t.check1_result='қайта уруғлантириш' OR t.uzd_result='рад' OR t.rectal_result='рад' THEN 'салбий'
         WHEN t.birth_date IS NOT NULL THEN 'туғилди'
         WHEN t.check1_result='бўғоз' THEN 'ижобий' ELSE 'жараёнда' END AS result_status
  FROM inseminations t
  JOIN animals a ON a.id=t.animal_id
  JOIN farmers f ON f.id=a.farmer_id
  LEFT JOIN bio_periods p ON p.species=a.species
  LEFT JOIN breeds ab ON ab.id=a.breed_id
  LEFT JOIN breeds sb ON sb.id=t.semen_breed_id
  LEFT JOIN inseminators i ON i.id=t.inseminator_id`;

async function syncInsemination(db, ins) {
  // уруғ чиқими (осеменатор ҳисобидан 1 дона)
  await db.query('DELETE FROM semen_transactions WHERE insemination_id=$1', [ins.id]);
  if (ins.inseminator_id) {
    const info = (
      await db.query(
        `SELECT f.full_name, a.tag_number, a.species, b.name_cyr AS breed FROM animals a JOIN farmers f ON f.id=a.farmer_id
         LEFT JOIN breeds b ON b.id=$2 WHERE a.id=$1`,
        [ins.animal_id, ins.semen_breed_id]
      )
    ).rows[0];
    const last = (
      await db.query(`SELECT price FROM semen_transactions WHERE inseminator_id=$1 AND tx_type='кирим' ORDER BY tx_date DESC, id DESC LIMIT 1`, [ins.inseminator_id])
    ).rows[0];
    await db.query(
      `INSERT INTO semen_transactions(inseminator_id, tx_date, tx_type, description, qty, price, insemination_id)
       VALUES ($1,$2,'чиқим',$3,1,$4,$5)`,
      [
        ins.inseminator_id,
        ins.insem_date,
        `чорвадор ${info?.full_name || ''}нинг ${info?.tag_number || ''} рақамли ${info?.species || ''}ига ишлатилди${info?.breed ? ' (' + info.breed + ')' : ''}`,
        last?.price || 0,
        ins.id,
      ]
    );
  }
  // туғилган бўлса — сигирнинг охирги туққан санаси
  if (ins.birth_date) {
    await db.query(`UPDATE animals SET last_calving_date = GREATEST(coalesce(last_calving_date, $2::date), $2::date) WHERE id=$1`, [ins.animal_id, ins.birth_date]);
  }
}

api.use(
  '/inseminations',
  crud('inseminations', INSEM_FIELDS, {
    select: INSEM_SELECT,
    filters: {
      farmer_id: 'a.farmer_id',
      animal_id: 't.animal_id',
      inseminator_id: 't.inseminator_id',
      region_id: 'f.region_id',
      district_id: 'f.district_id',
    },
    search: ['f.full_name', 'a.tag_number', 'i.full_name'],
    order: 't.insem_date DESC, t.id DESC',
    required: ['animal_id', 'insem_date'],
    create: (body, data) =>
      tx(async (db) => {
        const row = await insertRow(db, 'inseminations', data);
        await syncInsemination(db, row);
        return row;
      }),
    update: (id, body, data) =>
      tx(async (db) => {
        const row = await updateRow(db, 'inseminations', id, data);
        await syncInsemination(db, row);
        return row;
      }),
  })
);

/* ---------- 4. Уруғ ҳисоби ---------- */
const BATCH_FIELDS = ['inseminator_id', 'batch_date', 'qty', 'price', 'supplier', 'species', 'breed_id', 'bull_nickname', 'bull_number', 'bull_birth_year', 'country', 'pedigree'];

async function syncBatchTx(db, b) {
  const breed = b.breed_id ? (await db.query('SELECT name_cyr FROM breeds WHERE id=$1', [b.breed_id])).rows[0]?.name_cyr : '';
  const desc = `${b.supplier || 'номаълум'}дан сотиб олинди${breed ? ' — ' + breed : ''}${b.bull_number ? ', № ' + b.bull_number : ''}`;
  const ex = (await db.query('SELECT id FROM semen_transactions WHERE batch_id=$1', [b.id])).rows[0];
  if (ex)
    await db.query(`UPDATE semen_transactions SET inseminator_id=$1, tx_date=$2, qty=$3, price=$4, description=$5 WHERE id=$6`, [
      b.inseminator_id, b.batch_date, b.qty, b.price, desc, ex.id,
    ]);
  else
    await db.query(`INSERT INTO semen_transactions(inseminator_id, tx_date, tx_type, description, qty, price, batch_id) VALUES ($1,$2,'кирим',$3,$4,$5,$6)`, [
      b.inseminator_id, b.batch_date, desc, b.qty, b.price, b.id,
    ]);
}

api.use(
  '/semen-batches',
  crud('semen_batches', BATCH_FIELDS, {
    select: `SELECT t.*, b.name_cyr AS breed_name FROM semen_batches t LEFT JOIN breeds b ON b.id=t.breed_id`,
    filters: { inseminator_id: 't.inseminator_id' },
    order: 't.batch_date DESC, t.id DESC',
    required: ['inseminator_id', 'batch_date', 'qty'],
    create: (body, data) =>
      tx(async (db) => {
        const row = await insertRow(db, 'semen_batches', data);
        await syncBatchTx(db, row);
        return row;
      }),
    update: (id, body, data) =>
      tx(async (db) => {
        const row = await updateRow(db, 'semen_batches', id, data);
        await syncBatchTx(db, row);
        return row;
      }),
  })
);

api.use(
  '/semen-transactions',
  crud('semen_transactions', ['inseminator_id', 'tx_date', 'tx_type', 'description', 'qty', 'price'], {
    select: `SELECT t.*, t.qty * t.price AS amount FROM semen_transactions t`,
    filters: { inseminator_id: 't.inseminator_id', year: 'extract(year from t.tx_date)::int', tx_type: 't.tx_type' },
    order: 't.tx_date, t.id',
    required: ['inseminator_id', 'tx_date', 'tx_type', 'qty'],
  })
);

async function saveOrderItems(db, orderId, items) {
  if (!Array.isArray(items)) return;
  await db.query('DELETE FROM semen_order_items WHERE order_id=$1', [orderId]);
  for (const it of items) {
    if (!it.qty) continue;
    await db.query('INSERT INTO semen_order_items(order_id, species, breed_id, qty, price) VALUES ($1,$2,$3,$4,$5)', [
      orderId, it.species || null, it.breed_id || null, it.qty, it.price || 0,
    ]);
  }
}

api.use(
  '/orders',
  crud('semen_orders', ['inseminator_id', 'order_date', 'status', 'delivered_date', 'delivered_qty', 'delivered_sum'], {
    select: `SELECT t.*, ins.full_name AS inseminator_name, ins.phone AS inseminator_phone,
      ins.region_id, ins.district_id, r.name AS region_name, d.name AS district_name,
      coalesce(it.qty,0) AS qty, coalesce(it.total,0) AS total, coalesce(it.items,'[]'::json) AS items
      FROM semen_orders t JOIN inseminators ins ON ins.id=t.inseminator_id
      LEFT JOIN regions r ON r.id=ins.region_id LEFT JOIN districts d ON d.id=ins.district_id
      LEFT JOIN LATERAL (SELECT sum(x.qty)::int AS qty, sum(x.qty*x.price) AS total,
          json_agg(json_build_object('species',x.species,'breed_id',x.breed_id,'breed_name',b.name_cyr,'qty',x.qty,'price',x.price) ORDER BY x.id) AS items
        FROM semen_order_items x LEFT JOIN breeds b ON b.id=x.breed_id WHERE x.order_id=t.id) it ON true`,
    filters: { inseminator_id: 't.inseminator_id', region_id: 'ins.region_id', district_id: 'ins.district_id', status: 't.status', year: 'extract(year from t.order_date)::int' },
    search: ['ins.full_name', 'ins.phone'],
    order: 't.order_date DESC, t.id DESC',
    required: ['inseminator_id', 'order_date'],
    create: (body, data) =>
      tx(async (db) => {
        const row = await insertRow(db, 'semen_orders', data);
        await saveOrderItems(db, row.id, body.items);
        return row;
      }),
    update: (id, body, data) =>
      tx(async (db) => {
        const row = await updateRow(db, 'semen_orders', id, data);
        await saveOrderItems(db, id, body.items);
        return row;
      }),
  })
);

/* ---------- 6. Маркетплейс ---------- */
api.use(
  '/market',
  crud('market_listings', ['farmer_id', 'species', 'breed_id', 'region_id', 'district_id', 'full_name', 'phone', 'price', 'info', 'photo', 'status'], {
    select: `SELECT t.*, b.name_cyr AS breed_name, r.name AS region_name, d.name AS district_name
      FROM market_listings t LEFT JOIN breeds b ON b.id=t.breed_id
      LEFT JOIN regions r ON r.id=t.region_id LEFT JOIN districts d ON d.id=t.district_id`,
    filters: { species: 't.species', breed_id: 't.breed_id', region_id: 't.region_id', district_id: 't.district_id', status: 't.status' },
    search: ['t.full_name', 't.phone', 't.info', 'b.name_cyr'],
    order: "(t.status = 'актив') DESC, t.id DESC", // сотилган/ёпилганлари охирида
    required: ['species'],
  })
);

/* ---------- 7. Биллинг ---------- */
api.use(
  '/payments',
  crud('payments', ['farmer_id', 'pay_date', 'amount'], {
    select: `SELECT t.*, f.full_name AS farmer_name, f.phone AS farmer_phone, f.region_id, f.district_id,
      s.start_date, s.end_date
      FROM payments t JOIN farmers f ON f.id=t.farmer_id
      LEFT JOIN subscriptions s ON s.payment_id=t.id`,
    filters: { farmer_id: 't.farmer_id', region_id: 'f.region_id', district_id: 'f.district_id', year: 'extract(year from t.pay_date)::int' },
    search: ['f.full_name', 'f.phone'],
    order: 't.pay_date DESC, t.id DESC',
    required: ['farmer_id', 'pay_date', 'amount'],
    create: (body, data) =>
      tx(async (db) => {
        const row = await insertRow(db, 'payments', data);
        const start = body.start_date || row.pay_date;
        await db.query(
          `INSERT INTO subscriptions(farmer_id, payment_id, sub_date, amount, start_date, end_date)
           VALUES ($1,$2,$3,$4,$5::date, coalesce($6::date, ($5::date + interval '1 year' - interval '1 day')::date))`,
          [row.farmer_id, row.id, row.pay_date, row.amount, start, body.end_date || null]
        );
        return row;
      }),
    update: (id, body, data) =>
      tx(async (db) => {
        const row = await updateRow(db, 'payments', id, data);
        await db.query(
          `UPDATE subscriptions SET sub_date=$2, amount=$3, start_date=coalesce($4::date,start_date), end_date=coalesce($5::date,end_date), farmer_id=$6 WHERE payment_id=$1`,
          [id, row.pay_date, row.amount, body.start_date || null, body.end_date || null, row.farmer_id]
        );
        return row;
      }),
  })
);

api.use(
  '/subscriptions',
  crud('subscriptions', ['farmer_id', 'sub_date', 'amount', 'start_date', 'end_date'], {
    select: `SELECT t.*, f.full_name AS farmer_name FROM subscriptions t JOIN farmers f ON f.id=t.farmer_id`,
    filters: { farmer_id: 't.farmer_id', year: 'extract(year from t.sub_date)::int' },
    order: 't.sub_date DESC, t.id DESC',
    required: ['farmer_id', 'sub_date', 'amount', 'start_date', 'end_date'],
  })
);

export default api;
export { pool };
