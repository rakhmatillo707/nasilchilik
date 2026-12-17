import express, { Router } from 'express';
import crypto from 'node:crypto';
import { q, tx } from './db.js';
import { HttpError, crud } from './crud.js';

/*
 * Click орқали обуна (SHOP API: https://docs.click.uz/en/shop-api/requests).
 * Ариза тасдиқланади → фойдаланувчи киради → тўлов саҳифаси → Click бизга Prepare ва Complete юборади → обуна очилади.
 * Обуна фақат Click'нинг имзоланган Complete сўрови билан очилади; фойдаланувчининг сайтга қайтиши ҳеч нарсани англатмайди.
 * Калитлар .env да, тарифлар (муддат ва нарх) базада — plans. Калит ёки фаол тариф бўлмаса, тўлов сўралмайди ва ҳеч ким тўсилмайди.
 */
const { CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY } = process.env;
export const CLICK_ON = !!(CLICK_SERVICE_ID && CLICK_MERCHANT_ID && CLICK_SECRET_KEY);

/** Обунаси йўқ фойдаланувчига фақат профиль ва тўлов очиқ. 402 ни сайт ва илова танийди */
export const paidOnly = (req, _res, next) => next(req.user.needs_payment ? new HttpError(402, 'Обуна тўланмаган. Сайтга кириб, Click орқали тўланг') : undefined);

/* ---------- Фойдаланувчига ---------- */
export const subscriptionRouter = Router();
const activePlans = () => q('SELECT id, name, months, price, info FROM plans WHERE is_active ORDER BY months, price');
subscriptionRouter.get('/', async (req, res) => {
  const { id, paid_until, needs_payment, can_subscribe } = req.user;
  const plans = await activePlans();
  const payments = await q(`SELECT id, paid_at, plan_name, months, amount, start_date, end_date FROM click_payments WHERE user_id=$1 AND status='paid' ORDER BY paid_at DESC, id DESC`, [id]);
  // price — илованинг эски версияси учун: у фақат йиллик нархни кўрсатади
  res.json({ connected: CLICK_ON, enabled: can_subscribe, plans, price: plans.find((p) => p.months === 12)?.price ?? null, paid_until, needs_payment, payments });
});

/** Танланган тарифга буюртма очиб, Click саҳифаси манзилини беради. Нарх серверда белгиланади */
subscriptionRouter.post('/pay', async (req, res) => {
  const user = req.user;
  if (!user.can_subscribe) throw new HttpError(400, CLICK_ON ? 'Сиздан тўлов талаб қилинмайди' : 'Click ҳали уланмаган. Кейинроқ уриниб кўринг');
  const plans = await activePlans();
  const plan = req.body.plan_id == null ? plans.find((p) => p.months === 12) : plans.find((p) => p.id === Number(req.body.plan_id));
  if (!plan) throw new HttpError(400, 'Бу тариф энди йўқ. Саҳифани янгилаб, бошқасини танланг');
  const order = await tx(async (db) => {
    await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [user.id]); // тугма икки марта босилса ҳам битта буюртма
    const open = await db.query(`SELECT id FROM click_payments WHERE user_id=$1 AND status='new' AND plan_id=$2 AND amount=$3 AND months=$4 ORDER BY id DESC LIMIT 1`, [user.id, plan.id, plan.price, plan.months]);
    return (
      open.rows[0] ||
      (await db.query('INSERT INTO click_payments(user_id, username, amount, plan_id, plan_name, months) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [user.id, user.username, plan.price, plan.id, plan.name, plan.months])).rows[0]
    );
  });
  const url = new URL('https://my.click.uz/services/pay');
  url.search = new URLSearchParams({
    service_id: CLICK_SERVICE_ID,
    merchant_id: CLICK_MERCHANT_ID,
    amount: plan.price.toFixed(2),
    transaction_param: order.id,
    return_url: `${req.protocol}://${req.get('host')}/subscription`,
  });
  res.json({ url: url.href });
});

/** Тарифлар: фақат администратор */
subscriptionRouter.use(
  '/plans',
  (req, _res, next) => next(req.user.role === 'admin' ? undefined : new HttpError(403, 'Сизда бу амал учун рухсат йўқ')),
  crud('plans', ['name', 'months', 'price', 'info', 'is_active'], {
    order: 't.is_active DESC, t.months, t.price',
    required: ['name', 'months', 'price'],
    validate: (d) => {
      if (d.name === null) throw new HttpError(400, 'Тариф номини киритинг');
      if (d.months !== undefined && !(Number.isInteger(Number(d.months)) && d.months >= 1 && d.months <= 60)) throw new HttpError(400, 'Муддат 1 ойдан 60 ойгача бўлиши керак');
      if (d.price !== undefined && !(Number(d.price) > 0)) throw new HttpError(400, 'Нарх 0 дан катта бўлиши керак');
    },
  })
);

/* ---------- Click серверига ---------- */
const reply = (error, error_note, extra) => ({ error, error_note, ...extra });
const E = {
  sign: reply(-1, 'SIGN CHECK FAILED!'),
  amount: reply(-2, 'Incorrect parameter amount'),
  action: reply(-3, 'Action not found'),
  paid: reply(-4, 'Already paid'),
  order: reply(-5, 'User does not exist'),
  trans: reply(-6, 'Transaction does not exist'),
  failed: reply(-7, 'Failed to update user'),
  request: reply(-8, 'Error in request from click'),
  cancelled: reply(-9, 'Transaction cancelled'),
};

/** Сатрлар Click юборган кўринишда қўшилади (масалан "44000.00"), акс ҳолда имзо тўғри келмайди */
function signed(b, action) {
  const text = [b.click_trans_id, b.service_id, CLICK_SECRET_KEY, b.merchant_trans_id, ...(action ? [b.merchant_prepare_id] : []), b.amount, b.action, b.sign_time].join('');
  const want = Buffer.from(crypto.createHash('md5').update(text).digest('hex'));
  const got = Buffer.from(b.sign_string.toLowerCase());
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

const FIELDS = ['click_trans_id', 'service_id', 'merchant_trans_id', 'amount', 'action', 'error', 'sign_time', 'sign_string'];
async function handle(body, action) {
  const b = body || {};
  if ([...FIELDS, ...(action ? ['merchant_prepare_id'] : [])].some((f) => typeof b[f] !== 'string')) return E.request;
  if (!signed(b, action)) return E.sign;
  if (b.action !== String(action)) return E.action;
  if (b.service_id !== CLICK_SERVICE_ID || !/^\d{1,18}$/.test(b.click_trans_id) || !/^-?\d{1,9}$/.test(b.error)) return E.request;
  if (!/^\d{1,9}$/.test(b.merchant_trans_id)) return E.order;

  return tx(async (db) => {
    const o = (await db.query('SELECT *, click_trans_id::text AS trans FROM click_payments WHERE id=$1 FOR UPDATE', [b.merchant_trans_id])).rows[0];
    if (!o) return E.order;
    const ids = { click_trans_id: Number(b.click_trans_id), merchant_trans_id: b.merchant_trans_id };
    if (action && b.merchant_prepare_id !== String(o.id)) return E.trans;
    if (o.status === 'paid') {
      if (o.trans !== b.click_trans_id) console.error(`Click: ${o.id}-буюртма аввал тўланган, янги уриниш: ${b.click_trans_id}`);
      return E.paid;
    }
    if (o.status === 'cancelled') return E.cancelled;
    if (Math.abs(Number(b.amount) - o.amount) > 0.01 || !Number(b.amount)) return E.amount;

    if (!action) {
      if (Number(b.error) < 0) return E.request;
      if (!o.user_id) return E.order; // фойдаланувчи ўчирилган — пул ечилмасин
      await db.query(`UPDATE click_payments SET status='prepared', click_trans_id=$2, click_paydoc_id=$3 WHERE id=$1`, [o.id, b.click_trans_id, /^\d{1,18}$/.test(b.click_paydoc_id) ? b.click_paydoc_id : null]);
      return reply(0, 'Success', { ...ids, merchant_prepare_id: o.id });
    }

    if (o.status !== 'prepared') return E.trans;
    if (Number(b.error) < 0) {
      // эски уринишнинг бекор бўлиши ҳозиргисини бекор қилмасин
      if (o.trans === b.click_trans_id) await db.query(`UPDATE click_payments SET status='cancelled' WHERE id=$1`, [o.id]);
      return E.cancelled;
    }
    // Пул ечилган. Обуна: амалдагиси тугагач бошланади, йўқ бўлса — бугундан, тариф муддатига
    const u = o.user_id && (await db.query('SELECT id, farmer_id FROM users WHERE id=$1 FOR UPDATE', [o.user_id])).rows[0];
    const farmer = u?.farmer_id ?? null;
    if (!u) console.error(`Click: ${o.id}-буюртма тўланди, лекин фойдаланувчи (${o.username}) ўчирилган`);
    const p = (
      await db.query(
        `WITH s AS (SELECT greatest(current_date, (SELECT paid_until + 1 FROM users WHERE id=$3), (SELECT max(end_date) + 1 FROM subscriptions WHERE farmer_id=$4)) AS d)
         UPDATE click_payments SET status='paid', click_trans_id=$2, paid_at=now(), start_date=s.d, end_date=(s.d + make_interval(months => months) - interval '1 day')::date
         FROM s WHERE id=$1 RETURNING start_date, end_date`,
        [o.id, b.click_trans_id, o.user_id, farmer]
      )
    ).rows[0];
    if (u) await db.query('UPDATE users SET paid_until=$2 WHERE id=$1', [u.id, p.end_date]);
    if (farmer)
      await db.query(
        `WITH pay AS (INSERT INTO payments(farmer_id, pay_date, amount, click_id) VALUES ($1, current_date, $2, $3) RETURNING id)
         INSERT INTO subscriptions(farmer_id, payment_id, sub_date, amount, start_date, end_date) SELECT $1, id, current_date, $2, $4::date, $5::date FROM pay`,
        [farmer, o.amount, o.id, p.start_date, p.end_date]
      );
    return reply(0, 'Success', { ...ids, merchant_confirm_id: o.id });
  });
}

/** Click доим 200 ва JSON кутади; хато кодда айтилади. Вақтинчалик хатода у сўровни такрорлайди */
const route = (action) => async (req, res) => {
  if (!CLICK_ON) throw new HttpError(404, 'API топилмади');
  let r;
  try {
    r = await handle(req.body, action);
  } catch (e) {
    console.error('Click сўрови бажарилмади:', e);
    r = E.failed;
  }
  if (r.error && r !== E.cancelled) console.warn(`Click ${action ? 'complete' : 'prepare'}: ${r.error} ${r.error_note}`);
  res.json(r);
};
export const clickRouter = Router();
clickRouter.use(express.urlencoded({ extended: false, limit: '20kb' }));
clickRouter.post('/prepare', route(0));
clickRouter.post('/complete', route(1));
