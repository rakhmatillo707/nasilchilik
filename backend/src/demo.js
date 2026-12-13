// Excel намуналаридаги демо маълумотларни базага киритади: npm run demo
import 'dotenv/config';
import { pool, q, one, migrate } from './db.js';

await migrate();
if ((await one('SELECT count(*)::int AS c FROM farmers')).c > 0) {
  console.log('Базада аллақачон маълумот бор — демо киритилмади.');
  process.exit(0);
}

const d = await one(`SELECT d.id, d.region_id FROM districts d JOIN regions r ON r.id=d.region_id WHERE r.name='Андижон вилояти' AND d.name='Избоскан тумани'`);
const breed = async (n) => (await one('SELECT id FROM breeds WHERE name_cyr=$1', [n])).id;
const holst = await breed('Голштейн');
const angus = await breed('Ангус');

const ins = await one(
  `INSERT INTO inseminators(full_name, phone, education, passport, pinfl, region_id, district_id, address)
   VALUES ('Алиев Вали','998999064897','ўрта','AA1234567','31234567890123',$1,$2,'Избоскан т., Ибрат МФЙ') RETURNING id`,
  [d.region_id, d.id]
);
await q(`INSERT INTO inseminator_areas(inseminator_id, region_id, district_id) VALUES ($1,$2,$3)`, [ins.id, d.region_id, d.id]);
await q(`INSERT INTO inseminator_services(inseminator_id, species, breed_id, price, status, service_date) VALUES
  ($1,'қорамол',$2,250000,'актив','2026-11-27'), ($1,'қорамол',$3,300000,'бекор қилинган','2026-11-27')`, [ins.id, holst, angus]);

const f1 = await one(
  `INSERT INTO farmers(full_name, phone, mahalla, region_id, district_id, passport) VALUES ('Ганиев Вали','998883028484','Ибрат',$1,$2,'AB7654321') RETURNING id`,
  [d.region_id, d.id]
);
const f2 = await one(
  `INSERT INTO farmers(full_name, phone, mahalla, region_id, district_id) VALUES ('Алиев Вали','998883028485','Ибрат',$1,$2) RETURNING id`,
  [d.region_id, d.id]
);

const a1 = await one(
  `INSERT INTO animals(farmer_id, species, breed_id, nickname, sex, tag_number, birth_year, color, status, last_calving_date)
   VALUES ($1,'қорамол',$2,'қашқа','урғочи','3352514',2022,'қизғиш','боқувда','2026-09-01') RETURNING id`,
  [f1.id, holst]
);
const a2 = await one(
  `INSERT INTO animals(farmer_id, species, breed_id, nickname, sex, tag_number, birth_year, status, last_calving_date)
   VALUES ($1,'қорамол',$2,'нимадир','урғочи','222222',2021,'боқувда','2026-09-01') RETURNING id`,
  [f1.id, angus]
);
await q(`INSERT INTO animals(farmer_id, species, breed_id, nickname, sex, tag_number, birth_year, status) VALUES ($1,'қорамол',$2,'бўрибосар','буқа','335252',2025,'боқувда')`, [f1.id, holst]);
await q(`INSERT INTO animals(farmer_id, species, sex, tag_number, birth_year, status) VALUES ($1,'қўй','урғочи','Q-101',2024,'боқувда')`, [f2.id]);

await q(`INSERT INTO semen_batches(inseminator_id,batch_date,qty,price,supplier,species,breed_id,country) VALUES ($1,'2026-11-01',100,25000,'Агро Генетика','қорамол',$2,'Хитой')`, [ins.id, angus]);
await q(`INSERT INTO semen_transactions(inseminator_id,tx_date,tx_type,description,qty,price,batch_id)
  SELECT $1, batch_date, 'кирим', 'Агро Генетикадан сотиб олинди', qty, price, id FROM semen_batches WHERE inseminator_id=$1`, [ins.id]);

for (const [animal, res] of [[a1.id, 'қайта уруғлантириш'], [a2.id, 'бўғоз']]) {
  const i = await one(
    `INSERT INTO inseminations(animal_id, inseminator_id, insem_date, semen_batch, semen_breed_id, price, check1_date, check1_result)
     VALUES ($1,$2,'2026-11-11','01.11.2026 №55',$3,200000,'2026-11-30',$4) RETURNING *`,
    [animal, ins.id, angus, res]
  );
  await q(`INSERT INTO semen_transactions(inseminator_id,tx_date,tx_type,description,qty,price,insemination_id) VALUES ($1,$2,'чиқим','чорвадор Ганиев Валининг сигирига ишлатилди',1,25000,$3)`, [ins.id, i.insem_date, i.id]);
}

const p = await one(`INSERT INTO payments(farmer_id, pay_date, amount) VALUES ($1,'2026-12-02',44000) RETURNING id`, [f2.id]);
await q(`INSERT INTO subscriptions(farmer_id,payment_id,sub_date,amount,start_date,end_date) VALUES ($1,$2,'2026-12-02',44000,'2026-12-02','2027-12-01')`, [f2.id, p.id]);

await q(`INSERT INTO market_listings(farmer_id, species, breed_id, region_id, district_id, full_name, phone, price, info) VALUES ($1,'қорамол',$2,$3,$4,'Ганиев Вали','998883028484',18000000,'3 ёшли, соғлом, 2-туғиш')`, [f1.id, holst, d.region_id, d.id]);

console.log('Демо маълумотлар киритилди.');
await pool.end();
