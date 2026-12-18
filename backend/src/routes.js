import { Router } from 'express';
import { pool, q, one, tx } from './db.js';
import { crud, insertRow, updateRow, HttpError } from './crud.js';
import { area, column, inArea, inseminatorInArea, scopeSql, servedFarmer, servesArea } from './scope.js';

const api = Router();

const positive = (v, label) => {
  if (v !== undefined && !(Number(v) > 0)) throw new HttpError(400, `${label} 0 дан катта бўлиши керак`);
};
const notNegative = (v, label) => {
  if (v != null && Number(v) < 0) throw new HttpError(400, `${label} манфий бўлиши мумкин эмас`);
};
const price = (d) => notNegative(d.price, 'Нарх');
/** Туман бошқа вилоятники бўлса, ёзув ҳисоботларда йўқолиб қолади */
const samePlace = async (d) => {
  if (d.region_id && d.district_id && !(await one('SELECT 1 FROM districts WHERE id=$1 AND region_id=$2', [d.district_id, d.region_id]))) throw new HttpError(400, 'Бу туман танланган вилоятга тегишли эмас');
};
const notFuture = async (dates, label) => {
  const { today } = await one('SELECT current_date AS today');
  if (dates.some((v) => v && String(v).slice(0, 10) > today)) throw new HttpError(400, `${label} келажакда бўлиши мумкин эмас`);
};
/** Тарихи бор ёзув ўчирилса, унга боғланган ҳисоб-китоб ҳам йўқолади — шунинг учун тўхтатамиз */
const keepHistory = (sql, message) => async (id, method) => {
  if (method === 'DELETE' && (await one(`SELECT EXISTS (${sql}) AS used`, [id])).used) throw new HttpError(409, message);
};

/* ---------- Ҳудуд менежерлари: ёзув ўз ҳудудидан ташқарига чиқмасин ---------- */
const OUTSIDE = 'Сизнинг ҳудудингизда эмас';
/** region_id, district_id: бошқа ҳудуд танланса — хато, танланмаса — ўзиники қўйилади */
const placeIn = (type) => async (data, id) => {
  if (data[`${type}_id`] != null && Number(data[`${type}_id`]) !== id) throw new HttpError(403, `Танланган ҳудуд: ${OUTSIDE.toLowerCase()}`);
  if (type === 'district') return Object.assign(data, { district_id: id, region_id: (await one('SELECT region_id FROM districts WHERE id=$1', [id])).region_id });
  data.region_id = id;
  if (data.district_id != null && !(await one('SELECT 1 FROM districts WHERE id=$1 AND region_id=$2', [data.district_id, id]))) throw new HttpError(400, 'Бу туман танланган вилоятга тегишли эмас');
};
/** Боғланган ёзув (чорвадор, чорва, осеменатор) ҳам шу ҳудудда бўлиши шарт. sql — FROM … WHERE x.id=$1 AND */
const needs = (col, label, from, rules) => (type) => async (data, id) => {
  if (data[col] != null && !(await one(`SELECT 1 FROM ${from} WHERE x.id=$1 AND ${rules[type](id)}`, [data[col]]))) throw new HttpError(403, `${label}: ${OUTSIDE.toLowerCase()}`);
};
const farmerIn = needs('farmer_id', 'Чорвадор', 'farmers x', inArea('x'));
const inseminatorIn = needs('inseminator_id', 'Осеменатор', 'inseminators x', inArea('x'));
const animalIn = needs('animal_id', 'Чорва', 'animals x JOIN farmers f ON f.id=x.farmer_id', inArea('f'));
const serverIn = needs('inseminator_id', 'Осеменатор', 'inseminators x', servesArea('x'));
/** Хизмат ҳудуди: менежер фақат ўз ҳудудини қўшади; администратор аввал берган бошқа ҳудудлар сақланади */
const areasIn = (type) => async (_data, id, { row, body }) => {
  if (!Array.isArray(body.areas)) return;
  const key = (a) => `${a.region_id || ''}/${a.district_id || ''}`;
  const had = new Set(row ? (await q('SELECT region_id, district_id FROM inseminator_areas WHERE inseminator_id=$1', [row])).map(key) : []);
  for (const a of body.areas) if (a.region_id && !had.has(key(a)) && Number(a[`${type}_id`]) !== id) throw new HttpError(403, `Хизмат кўрсатиш манзили: ${OUTSIDE.toLowerCase()}`);
};
const all = (...checks) => async (...args) => {
  for (const c of checks) await c(...args);
};
/** Осеменаторга тегишли жадваллар (хизмат, уруғ, буюртма) */
const ofInseminator = area((_col, type) => {
  const mine = inseminatorInArea('t.inseminator_id')[type];
  return { see: mine, edit: mine, check: inseminatorIn(type) };
});
/** Чорвадорга тегишли жадваллар (чорва, тўлов) */
const ofFarmer = area((col, type) => {
  const mine = (id) => `EXISTS (SELECT 1 FROM farmers z WHERE z.id=t.farmer_id AND z.${col}=${id})`;
  return { see: mine, edit: mine, check: farmerIn(type) };
});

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
    scope: { farmer: { see: () => 'true' }, inseminator: { see: () => 'true' }, ...area(() => ({ see: () => 'true' })) },
    filters: { species: 't.species', status: 't.status' },
    search: ['t.name_cyr', 't.name_lat', 't.name_ru'],
    order: 't.species, t.name_cyr',
    required: ['species', 'name_cyr'],
  })
);

api.use(
  '/periods',
  crud('bio_periods', ['species', 'first_insem_min', 'first_insem_max', 'check1_min', 'check1_max', 'uzd_days', 'rectal_days', 'birth_min', 'birth_max'], {
    scope: area(() => ({ see: () => 'true' })),
    order: 't.id',
    required: ['species'],
    validate: (d) => {
      for (const [a, b, label] of [['first_insem_min', 'first_insem_max', '1-уруғлантириш'], ['check1_min', 'check1_max', '1-текширув'], ['birth_min', 'birth_max', 'туғилиш']])
        if (d[a] != null && d[b] != null && Number(d[a]) > Number(d[b])) throw new HttpError(400, `${label}: «дан» куни «гача» кунидан катта бўлмаслиги керак`);
    },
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
    scope: {
      inseminator: { see: column('t.id') }, // ўз картасини кўради; ҳудудини ўзи кенгайтириб ололмайди
      ...area((_col, type) => ({ see: servesArea('t')[type], edit: inArea('t')[type], check: all(placeIn(type), areasIn(type)) })),
    },
    // year берилса — шу йилги хизматлар (жамланма ҳисобот билан бир хил чиқиши учун)
    select: (query) => `SELECT t.*, r.name AS region_name, d.name AS district_name,
      (SELECT count(*)::int FROM inseminations i WHERE i.inseminator_id=t.id${Number.isInteger(Number(query.year || NaN)) ? ` AND extract(year from i.insem_date)=${Number(query.year)}` : ''}) AS service_count,
      (SELECT coalesce(json_agg(json_build_object('region_id',a.region_id,'district_id',a.district_id,
          'region_name',ar.name,'district_name',ad.name)),'[]'::json)
         FROM inseminator_areas a LEFT JOIN regions ar ON ar.id=a.region_id LEFT JOIN districts ad ON ad.id=a.district_id
        WHERE a.inseminator_id=t.id) AS areas
      FROM inseminators t LEFT JOIN regions r ON r.id=t.region_id LEFT JOIN districts d ON d.id=t.district_id`,
    filters: { region_id: 't.region_id', district_id: 't.district_id' },
    search: ['t.full_name', 't.passport', 't.pinfl', 't.phone'],
    order: 't.full_name',
    required: ['full_name'],
    validate: async (d, body) => {
      await samePlace(d);
      for (const a of Array.isArray(body.areas) ? body.areas : []) await samePlace(a);
    },
    guard: keepHistory(
      'SELECT 1 FROM inseminations WHERE inseminator_id=$1 UNION ALL SELECT 1 FROM semen_transactions WHERE inseminator_id=$1 UNION ALL SELECT 1 FROM semen_orders WHERE inseminator_id=$1',
      'Бу осеменаторнинг уруғлантириш, уруғ ҳисоби ёки буюртма ёзувлари бор. Ўчирилса, ҳисоботлар бузилади. Аввал ўша ёзувларни ўчиринг'
    ),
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
    scope: { inseminator: { see: column('t.inseminator_id'), own: 'inseminator_id' }, ...ofInseminator },
    select: `SELECT t.*, b.name_cyr AS breed_name, s.cnt AS used_count, s.total AS used_sum
      FROM inseminator_services t LEFT JOIN breeds b ON b.id=t.breed_id
      -- ёзувда нарх кўрсатилган бўлса ўша, бўлмаса хизмат нархи
      LEFT JOIN LATERAL (SELECT count(*)::int AS cnt, coalesce(sum(coalesce(NULLIF(i.price,0), t.price)),0) AS total
        FROM inseminations i JOIN animals a ON a.id=i.animal_id
        WHERE i.inseminator_id=t.inseminator_id AND a.species=t.species AND i.semen_breed_id IS NOT DISTINCT FROM t.breed_id) s ON true`,
    filters: { inseminator_id: 't.inseminator_id', status: 't.status' },
    required: ['inseminator_id', 'species'],
    validate: price,
  })
);

/* ---------- 2. Чорвадорлар ---------- */
api.use(
  '/farmers',
  crud('farmers', ['passport', 'birth_date', 'full_name', 'pinfl', 'region_id', 'district_id', 'mahalla', 'address', 'phone', 'location'], {
    scope: { farmer: { see: column('t.id') }, inseminator: { see: servedFarmer('t'), hide: ['passport', 'pinfl', 'birth_date'] }, ...area((_col, type) => ({ see: inArea('t')[type], edit: inArea('t')[type], check: placeIn(type) })) },
    select: `SELECT t.*, r.name AS region_name, d.name AS district_name,
      (SELECT count(*)::int FROM animals a WHERE a.farmer_id=t.id AND a.status='боқувда' AND a.species='қорамол') AS cattle_count,
      (SELECT count(*)::int FROM animals a WHERE a.farmer_id=t.id AND a.status='боқувда' AND a.species='қўй') AS sheep_count,
      (SELECT count(*)::int FROM animals a WHERE a.farmer_id=t.id AND a.status='боқувда') AS animal_count
      FROM farmers t LEFT JOIN regions r ON r.id=t.region_id LEFT JOIN districts d ON d.id=t.district_id`,
    filters: { region_id: 't.region_id', district_id: 't.district_id', mahalla: 't.mahalla' },
    search: ['t.full_name', 't.passport', 't.pinfl', 't.phone'],
    order: 't.full_name',
    required: ['full_name'],
    validate: samePlace,
    guard: keepHistory(
      'SELECT 1 FROM payments WHERE farmer_id=$1 UNION ALL SELECT 1 FROM inseminations i JOIN animals a ON a.id=i.animal_id WHERE a.farmer_id=$1',
      'Бу чорвадорнинг тўлов ёки уруғлантириш ёзувлари бор. Ўчирилса, улар ҳам йўқолади. Аввал ўша ёзувларни ўчиринг'
    ),
  })
);

async function saveCalves(db, animalId, calves) {
  if (!Array.isArray(calves)) return;
  const old = (await db.query('SELECT max(birth_date) AS d FROM calves WHERE mother_id=$1', [animalId])).rows[0].d;
  await db.query('DELETE FROM calves WHERE mother_id=$1', [animalId]);
  for (const c of calves) {
    if (!c.birth_date && !c.birth_year && !c.sex && !c.father_breed_id) continue;
    await db.query('INSERT INTO calves(mother_id, birth_date, birth_year, sex, father_breed_id) VALUES ($1,$2,$3,$4,$5)', [
      animalId,
      c.birth_date || null,
      c.birth_date ? Number(String(c.birth_date).slice(0, 4)) : c.birth_year || null,
      c.sex || null,
      c.father_breed_id || null,
    ]);
  }
  // бузоғи туғилган сана — онасининг охирги туққан санаси (GREATEST бўш қийматни ҳисобга олмайди).
  // Бузоқ санаси тузатилса ёки қатори ўчирилса, ундан олинган эски сана ҳам қолиб кетмайди
  await db.query(
    `UPDATE animals SET last_calving_date = GREATEST(
       CASE WHEN last_calving_date=$2::date THEN (SELECT max(birth_date) FROM inseminations WHERE animal_id=$1) ELSE last_calving_date END,
       (SELECT max(birth_date) FROM calves WHERE mother_id=$1))
     WHERE id=$1 AND sex='урғочи'`,
    [animalId, old]
  );
}

api.use(
  '/animals',
  crud('animals', ['farmer_id', 'species', 'breed_id', 'nickname', 'sex', 'tag_number', 'birth_year', 'color', 'notes', 'photo', 'status', 'last_calving_date', 'mother', 'father'], {
    scope: { farmer: { see: column('t.farmer_id'), own: 'farmer_id' }, inseminator: { see: servedFarmer('f') }, ...ofFarmer },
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
    // келажакдаги сана сигирни уруғлантириш режасидан тушириб қолдиради
    validate: (d, body) => notFuture([d.last_calving_date, ...(Array.isArray(body.calves) ? body.calves : []).map((c) => c?.birth_date)], 'Туққан сана'),
    guard: keepHistory('SELECT 1 FROM inseminations WHERE animal_id=$1', 'Бу чорванинг уруғлантириш тарихи бор. Ўчириш ўрнига «ҳозирда» майдонида «сотилган» ёки «сўйилган» деб белгиланг'),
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
    CASE WHEN t.birth_date IS NOT NULL THEN 'туғилди'
         WHEN t.check1_result='қайта уруғлантириш' OR t.uzd_result='рад' OR t.rectal_result='рад' THEN 'салбий'
         WHEN t.check1_result='бўғоз' OR t.uzd_result='тасдиқ' OR t.rectal_result='тасдиқ' THEN 'ижобий'
         -- текширув киритилмай, кейинги даврда яна уруғлантирилган — демак олдингиси натижа бермаган
         WHEN EXISTS (SELECT 1 FROM inseminations nx WHERE nx.animal_id=t.animal_id AND nx.insem_date >= t.insem_date + coalesce(p.check1_min, 18)) THEN 'салбий'
         ELSE 'жараёнда' END AS result_status
  FROM inseminations t
  JOIN animals a ON a.id=t.animal_id
  JOIN farmers f ON f.id=a.farmer_id
  LEFT JOIN bio_periods p ON p.species=a.species
  LEFT JOIN breeds ab ON ab.id=a.breed_id
  LEFT JOIN breeds sb ON sb.id=t.semen_breed_id
  LEFT JOIN inseminators i ON i.id=t.inseminator_id`;

/** Саналар кетма-кетлиги ва чорва/уруғ мослиги */
async function checkInsemination(db, ins) {
  const { rows } = await db.query(
    `SELECT current_date AS today, a.sex, a.species, b.species AS breed_species FROM animals a LEFT JOIN breeds b ON b.id=$2 WHERE a.id=$1`,
    [ins.animal_id, ins.semen_breed_id]
  );
  const a = rows[0];
  if (a.sex !== 'урғочи') throw new HttpError(400, 'Фақат урғочи чорва уруғлантирилади');
  if (a.breed_species && a.breed_species !== a.species) throw new HttpError(400, `Уруғ зоти чорва турига мос эмас: чорва — ${a.species}, уруғ — ${a.breed_species}`);
  if (ins.insem_date > a.today) throw new HttpError(400, 'Уруғлантирилган сана келажакда бўлиши мумкин эмас');
  for (const [k, label] of [['check1_date', '1-текширув'], ['uzd_date', 'УЗИ'], ['rectal_date', 'Ректал текширув'], ['birth_date', 'Туғилган']]) {
    if (!ins[k]) continue;
    if (ins[k] <= ins.insem_date) throw new HttpError(400, `${label} санаси уруғлантирилган санадан кейин бўлиши керак`);
    if (ins[k] > a.today) throw new HttpError(400, `${label} санаси келажакда бўлиши мумкин эмас`);
  }
  if (ins.birth_result && !ins.birth_date) throw new HttpError(400, 'Туғилган санасини ҳам киритинг');
}

/** Уруғ чиқими: осеменатор ҳисобидан 1 дона. old — ўзгартиришдан олдинги ёзув */
async function syncSemenUse(db, ins, old) {
  if (!ins.inseminator_id) return db.query('DELETE FROM semen_transactions WHERE insemination_id=$1', [ins.id]);
  const info = (
    await db.query(
      `SELECT f.full_name, a.tag_number, a.species, b.name_cyr AS breed FROM animals a JOIN farmers f ON f.id=a.farmer_id
       LEFT JOIN breeds b ON b.id=$2 WHERE a.id=$1`,
      [ins.animal_id, ins.semen_breed_id]
    )
  ).rows[0];
  const desc = `чорвадор ${info?.full_name || ''}нинг ${info?.tag_number || ''} рақамли ${info?.species || ''}ига ишлатилди${info?.breed ? ' (' + info.breed + ')' : ''}`;
  const ex = (await db.query('SELECT id, price FROM semen_transactions WHERE insemination_id=$1', [ins.id])).rows[0];
  // текширув натижаси киритилганда эски таннарх ўзгармасин
  const same = ex && old && ['inseminator_id', 'insem_date', 'semen_breed_id'].every((k) => old[k] === ins[k]);
  const price = same
    ? ex.price
    : // ўша кунгача олинган, зоти мос охирги кирим нархи
      (
        await db.query(
          `SELECT t.price FROM semen_transactions t LEFT JOIN semen_batches b ON b.id=t.batch_id
           WHERE t.inseminator_id=$1 AND t.tx_type='кирим'
           ORDER BY (t.tx_date <= $2::date) DESC, (b.breed_id = $3::int) DESC NULLS LAST, t.tx_date DESC, t.id DESC LIMIT 1`,
          [ins.inseminator_id, ins.insem_date, ins.semen_breed_id]
        )
      ).rows[0]?.price || 0;
  if (ex) await db.query('UPDATE semen_transactions SET inseminator_id=$2, tx_date=$3, description=$4, price=$5 WHERE id=$1', [ex.id, ins.inseminator_id, ins.insem_date, desc, price]);
  else
    await db.query(
      `INSERT INTO semen_transactions(inseminator_id, tx_date, tx_type, description, qty, price, insemination_id) VALUES ($1,$2,'чиқим',$3,1,$4,$5)`,
      [ins.inseminator_id, ins.insem_date, desc, price, ins.id]
    );
}

/** Сигирнинг охирги туққан санаси. Туғилиш тузатилса ёки ўчирилса, эски сана ҳам қолиб кетмайди */
async function syncCalving(db, ins, old) {
  if (old?.birth_date && (old.birth_date !== ins?.birth_date || old.animal_id !== ins?.animal_id))
    await db.query(
      `UPDATE animals SET last_calving_date = GREATEST(
         (SELECT max(birth_date) FROM inseminations WHERE animal_id=$1), (SELECT max(birth_date) FROM calves WHERE mother_id=$1))
       WHERE id=$1 AND last_calving_date=$2::date`,
      [old.animal_id, old.birth_date]
    );
  if (ins?.birth_date) await db.query(`UPDATE animals SET last_calving_date = GREATEST(last_calving_date, $2::date) WHERE id=$1`, [ins.animal_id, ins.birth_date]);
}

async function syncInsemination(db, ins, old) {
  await checkInsemination(db, ins);
  await syncSemenUse(db, ins, old);
  await syncCalving(db, ins, old);
}

api.use(
  '/inseminations',
  crud('inseminations', INSEM_FIELDS, {
    select: INSEM_SELECT,
    scope: {
      farmer: { see: column('a.farmer_id') },
      inseminator: {
        see: column('t.inseminator_id'),
        own: 'inseminator_id',
        check: async (d, id) => {
          if (d.animal_id !== undefined && !(await one(`SELECT 1 FROM animals a JOIN farmers f ON f.id=a.farmer_id WHERE a.id=$1 AND ${scopeSql({ type: 'inseminator', id }, { inseminator: servedFarmer('f') })}`, [d.animal_id])))
            throw new HttpError(403, 'Бу чорва сизнинг хизмат ҳудудингизда эмас');
        },
      },
      ...area((col, type) => ({
        see: inArea('f')[type],
        edit: (id) => `EXISTS (SELECT 1 FROM animals za JOIN farmers z ON z.id=za.farmer_id WHERE za.id=t.animal_id AND z.${col}=${id})`,
        check: all(animalIn(type), async (d, id, ctx) => {
          // аввал ёзилган осеменатор ҳудуддан кетган бўлса ҳам, текширув натижасини киритиш мумкин
          const old = ctx.row && (await one('SELECT inseminator_id FROM inseminations WHERE id=$1', [ctx.row]));
          if (!old || Number(d.inseminator_id) !== old.inseminator_id) await serverIn(type)(d, id);
        }),
      })),
    },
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
    validate: (d) => {
      price(d);
      notNegative(d.calves_count, 'Бузоқ сони');
    },
    create: (body, data) =>
      tx(async (db) => {
        const row = await insertRow(db, 'inseminations', data);
        await syncInsemination(db, row);
        return row;
      }),
    update: (id, body, data) =>
      tx(async (db) => {
        const old = (await db.query('SELECT * FROM inseminations WHERE id=$1 FOR UPDATE', [id])).rows[0];
        const row = await updateRow(db, 'inseminations', id, data);
        await syncInsemination(db, row, old);
        return row;
      }),
    remove: (id) =>
      tx(async (db) => {
        const old = (await db.query('DELETE FROM inseminations WHERE id=$1 RETURNING *', [id])).rows[0];
        if (old) await syncCalving(db, null, old);
        return old;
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
    scope: { inseminator: { see: column('t.inseminator_id'), own: 'inseminator_id' }, ...ofInseminator },
    select: `SELECT t.*, b.name_cyr AS breed_name FROM semen_batches t LEFT JOIN breeds b ON b.id=t.breed_id`,
    filters: { inseminator_id: 't.inseminator_id' },
    order: 't.batch_date DESC, t.id DESC',
    required: ['inseminator_id', 'batch_date', 'qty'],
    validate: (d) => {
      positive(d.qty, 'Уруғ сони');
      price(d);
    },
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
    scope: { inseminator: { see: column('t.inseminator_id'), own: 'inseminator_id' }, ...ofInseminator },
    select: `SELECT t.*, t.qty * t.price AS amount FROM semen_transactions t`,
    filters: { inseminator_id: 't.inseminator_id', year: 'extract(year from t.tx_date)::int', tx_type: 't.tx_type' },
    order: 't.tx_date, t.id',
    required: ['inseminator_id', 'tx_date', 'tx_type', 'qty'],
    validate: (d) => {
      positive(d.qty, 'Уруғ сони');
      price(d);
      if (d.tx_type !== undefined && !['кирим', 'чиқим'].includes(d.tx_type)) throw new HttpError(400, 'Ҳаракат тури нотўғри');
    },
    // автоматик ёзув фақат ўз манбасидан ўзгаради, акс ҳолда иккаласи бир-бирига мос келмай қолади
    guard: async (id) => {
      const t = await one('SELECT batch_id, insemination_id FROM semen_transactions WHERE id=$1', [id]);
      if (t?.insemination_id) throw new HttpError(409, 'Бу ёзув уруғлантиришдан яратилган. Уни «Уруғлантириш» бўлимидан ўзгартиринг');
      if (t?.batch_id) throw new HttpError(409, 'Бу ёзув уруғ киримидан яратилган. Уни кирим орқали ўзгартиринг');
    },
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
    scope: { inseminator: { see: column('t.inseminator_id'), own: 'inseminator_id' }, ...ofInseminator },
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
    validate: (d, body) => {
      if (Array.isArray(body.items) && !body.items.some((i) => Number(i.qty) > 0)) throw new HttpError(400, 'Буюртма таркибида камида битта қаторнинг сонини киритинг');
      for (const i of Array.isArray(body.items) ? body.items : []) {
        notNegative(i.qty, 'Уруғ сони');
        price(i);
      }
      notNegative(d.delivered_qty, 'Етказилган сон');
      notNegative(d.delivered_sum, 'Етказилган сумма');
      // етказилмаган буюртмада етказилган сон/сумма жамига қўшилиб кетмасин
      if (d.status !== undefined && d.status !== 'етказилди') Object.assign(d, { delivered_date: null, delivered_qty: null, delivered_sum: null });
    },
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
    // бозор ҳаммага очиқ, лекин ёпилган эълонлар фақат эгасига кўринади
    scope: { farmer: { see: (id) => `(t.status='актив' OR t.farmer_id=${id})`, own: 'farmer_id' }, inseminator: { see: () => `t.status='актив'` },
      ...area((col, type) => ({ see: (id) => `(t.status='актив' OR t.${col}=${id})`, edit: inArea('t')[type], check: all(placeIn(type), farmerIn(type)) })) },
    select: `SELECT t.*, b.name_cyr AS breed_name, r.name AS region_name, d.name AS district_name
      FROM market_listings t LEFT JOIN breeds b ON b.id=t.breed_id
      LEFT JOIN regions r ON r.id=t.region_id LEFT JOIN districts d ON d.id=t.district_id`,
    filters: { species: 't.species', breed_id: 't.breed_id', region_id: 't.region_id', district_id: 't.district_id', status: 't.status' },
    search: ['t.full_name', 't.phone', 't.info', 'b.name_cyr'],
    order: "(t.status = 'актив') DESC, t.id DESC", // сотилган/ёпилганлари охирида
    required: ['species'],
    validate: async (d) => {
      price(d);
      await samePlace(d);
    },
  })
);

/* ---------- 7. Биллинг ---------- */
api.use(
  '/payments',
  crud('payments', ['farmer_id', 'pay_date', 'amount'], {
    scope: { farmer: { see: column('t.farmer_id') }, ...ofFarmer },
    select: `SELECT t.*, f.full_name AS farmer_name, f.phone AS farmer_phone, f.region_id, f.district_id,
      s.start_date, s.end_date
      FROM payments t JOIN farmers f ON f.id=t.farmer_id
      LEFT JOIN subscriptions s ON s.payment_id=t.id`,
    filters: { farmer_id: 't.farmer_id', region_id: 'f.region_id', district_id: 'f.district_id', year: 'extract(year from t.pay_date)::int' },
    search: ['f.full_name', 'f.phone'],
    order: 't.pay_date DESC, t.id DESC',
    required: ['farmer_id', 'pay_date', 'amount'],
    // пул Click'да қайтарилса, ёзувни ўчириш мумкин, лекин сумма ва сана ўзгармайди
    guard: async (id, method) => {
      if (method === 'PUT' && (await one('SELECT click_id FROM payments WHERE id=$1', [id]))?.click_id) throw new HttpError(409, 'Бу тўлов Click орқали келган, уни ўзгартириб бўлмайди');
    },
    validate: (d, body) => {
      positive(d.amount, 'Тўлов суммаси');
      const start = body.start_date || d.pay_date;
      if (start && body.end_date && body.end_date < start) throw new HttpError(400, 'Обуна тугаши бошланишидан олдин бўлиши мумкин эмас');
    },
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
    scope: { farmer: { see: column('t.farmer_id') }, ...ofFarmer },
    select: `SELECT t.*, f.full_name AS farmer_name FROM subscriptions t JOIN farmers f ON f.id=t.farmer_id`,
    filters: { farmer_id: 't.farmer_id', year: 'extract(year from t.sub_date)::int' },
    order: 't.sub_date DESC, t.id DESC',
    required: ['farmer_id', 'sub_date', 'amount', 'start_date', 'end_date'],
    validate: (d) => {
      if (d.start_date && d.end_date && d.end_date < d.start_date) throw new HttpError(400, 'Обуна тугаши бошланишидан олдин бўлиши мумкин эмас');
    },
  })
);

export default api;
export { pool };
