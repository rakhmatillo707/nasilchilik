/*
 * «Фақат ўзиники» чеклови: осеменатор ва чорвадор ролидаги фойдаланувчи фақат ўз ёзувларини кўради.
 * Чеклов ролдаги рухсатдан келиб чиқади (farmer.own, inseminator.own), кимлиги эса users.farmer_id / users.inseminator_id да.
 * req.user.scope: null — чекловсиз, акс ҳолда { type: 'farmer' | 'inseminator', id } (id null — карта ҳали боғланмаган).
 */
export const OWN = { 'farmer.own': 'farmer', 'inseminator.own': 'inseminator' };
export const LINK = { farmer: 'farmer_id', inseminator: 'inseminator_id' };
export const scopeType = (codes) => OWN[(codes || []).find((c) => OWN[c])] || null;

/** Чекланган фойдаланувчига очиқ манзиллар. Рўйхатда йўғи — ёпиқ: янги API қўшилса, бошқаларнинг маълумоти очилиб қолмайди */
export const SCOPE_ACCESS = {
  farmer: {
    read: ['farmers', 'animals', 'inseminations', 'market', 'payments', 'subscriptions', 'reports/farmers', 'reports/inseminations', 'reports/status', 'reports/tasks', 'reports/billing'],
    write: ['animals', 'market'],
  },
  inseminator: {
    read: [
      'inseminators', 'services', 'farmers', 'animals', 'inseminations', 'semen-batches', 'semen-transactions', 'orders', 'market',
      'reports/inseminators', 'reports/farmers', 'reports/inseminations', 'reports/semen', 'reports/status', 'reports/tasks',
    ],
    write: ['services', 'inseminations', 'semen-batches', 'semen-transactions', 'orders'],
  },
};

/** Осеменаторга кўринадиган чорвадорлар: хизмат ҳудудидагилар ва аввал ўзи хизмат кўрсатганлари. f — farmers жадвали номи */
export const servedFarmer = (f) => (id) => `(
  EXISTS (SELECT 1 FROM inseminators z WHERE z.id=${id} AND z.district_id=${f}.district_id)
  OR EXISTS (SELECT 1 FROM inseminator_areas z WHERE z.inseminator_id=${id} AND (z.district_id=${f}.district_id OR (z.district_id IS NULL AND z.region_id=${f}.region_id)))
  OR EXISTS (SELECT 1 FROM inseminations z JOIN animals za ON za.id=z.animal_id WHERE z.inseminator_id=${id} AND za.farmer_id=${f}.id))`;
export const column = (col) => (id) => `${col} = ${id}`;

/** Чеклов шарти (SQL). rules: { farmer: (id) => sql, inseminator: … }; қоидаси йўқ бўлса — ҳеч нарса кўринмайди */
export function scopeSql(scope, rules) {
  if (!scope) return 'true';
  const id = Number(scope.id);
  return Number.isInteger(id) && id > 0 && rules?.[scope.type] ? rules[scope.type](id) : 'false';
}
