import express, { Router } from 'express';
import crypto from 'node:crypto';
import { tx } from './db.js';
import { HttpError } from './crud.js';

/*
 * Click орқали йиллик обуна (SHOP API: https://docs.click.uz/en/shop-api/requests).
 * Ариза тасдиқланади → фойдаланувчи киради → тўлов саҳифаси → Click бизга Prepare ва Complete юборади → обуна очилади.
 * Обуна фақат Click'нинг имзоланган Complete сўрови билан очилади; фойдаланувчининг сайтга қайтиши ҳеч нарсани англатмайди.
 * Калитлар .env да. Улар тўлиқ киритилмагунча тўлов сўралмайди ва ҳеч ким тўсилмайди.
 */
const { CLICK_SERVICE_ID, CLICK_MERCHANT_ID, CLICK_SECRET_KEY } = process.env;
const PRICE = Number(process.env.CLICK_PRICE) || 0;
export const CLICK_ON = !!(CLICK_SERVICE_ID && CLICK_MERCHANT_ID && CLICK_SECRET_KEY && PRICE > 0);

/** Обунаси йўқ фойдаланувчига фақат профиль ва тўлов очиқ. 402 ни сайт ва илова танийди */
export const paidOnly = (req, _res, next) => next(req.user.needs_payment ? new HttpError(402, 'Обуна тўланмаган. Сайтга кириб, Click орқали тўланг') : undefined);

/* ---------- Фойдаланувчига ---------- */
export const subscriptionRouter = Router();
subscriptionRouter.get('/', (req, res) => {
  const { must_pay, paid_until, needs_payment } = req.user;
  res.json({ enabled: CLICK_ON && must_pay, price: PRICE, paid_until, needs_payment });
});

/** Буюртма очиб, Click саҳифаси манзилини беради. Нарх серверда белгиланади */
subscriptionRouter.post('/pay', async (req, res) => {
  if (!CLICK_ON || !req.user.must_pay) throw new HttpError(400, 'Сиздан тўлов талаб қилинмайди');
  const user = req.user;
  const order = await tx(async (db) => {
    await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [user.id]); // тугма икки марта босилса ҳам битта буюртма
    const open = await db.query(`SELECT id FROM click_payments WHERE user_id=$1 AND status='new' AND amount=$2 ORDER BY id DESC LIMIT 1`, [user.id, PRICE]);
    return open.rows[0] || (await db.query('INSERT INTO click_payments(user_id, username, amount) VALUES ($1,$2,$3) RETURNING id', [user.id, user.username, PRICE])).rows[0];
  });
  const url = new URL('https://my.click.uz/services/pay');
  url.search = new URLSearchParams({
    service_id: CLICK_SERVICE_ID,
    merchant_id: CLICK_MERCHANT_ID,
    amount: PRICE.toFixed(2),
    transaction_param: order.id,
    return_url: `${req.protocol}://${req.get('host')}/`,
  });
  res.json({ url: url.href });
});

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
      await db.query(`UPDATE click_payments SET status='prepared', click_trans_id=$2 WHERE id=$1`, [o.id, b.click_trans_id]);
      return reply(0, 'Success', { ...ids, merchant_prepare_id: o.id });
    }

    if (o.status !== 'prepared') return E.trans;
    if (Number(b.error) < 0) {
      // эски уринишнинг бекор бўлиши ҳозиргисини бекор қилмасин
      if (o.trans === b.click_trans_id) await db.query(`UPDATE click_payments SET status='cancelled' WHERE id=$1`, [o.id]);
      return E.cancelled;
    }
    // Пул ечилган. Обуна: амалдагиси тугагач бошланади, йўқ бўлса — бугундан, бир йилга
    const u = o.user_id && (await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [o.user_id])).rows[0];
    if (!u) console.error(`Click: ${o.id}-буюртма тўланди, лекин фойдаланувчи (${o.username}) ўчирилган`);
    const p = (
      await db.query(
        `WITH s AS (SELECT greatest(current_date, coalesce((SELECT paid_until + 1 FROM users WHERE id=$3), current_date)) AS d)
         UPDATE click_payments SET status='paid', click_trans_id=$2, paid_at=now(), start_date=s.d, end_date=(s.d + interval '1 year' - interval '1 day')::date
         FROM s WHERE id=$1 RETURNING end_date`,
        [o.id, b.click_trans_id, o.user_id]
      )
    ).rows[0];
    if (u) await db.query('UPDATE users SET paid_until=$2 WHERE id=$1', [u.id, p.end_date]);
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
