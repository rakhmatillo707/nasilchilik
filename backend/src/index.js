import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { migrate, pool } from './db.js';
import { HttpError } from './crud.js';
import api from './routes.js';
import reports from './reports.js';
import { ensureRoles, guard, permissionsRouter, rolesRouter } from './roles.js';
import { authPublic, authPrivate, usersRouter, requireAuth, ensureAdmin } from './auth.js';
import { applicationsRouter, applyPublic } from './applications.js';
import { clickRouter, paidOnly, subscriptionRouter } from './click.js';

const PROD = process.env.NODE_ENV === 'production';
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Caddy/nginx орқасида ишлайди

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        connectSrc: ["'self'"],
        // маҳаллий тармоқда (http://192.168...) сайт https'сиз очилади — акс ҳолда телефонда оқ саҳифа чиқади
        upgradeInsecureRequests: PROD ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);
if (!PROD) app.use(cors());
app.use(express.json({ limit: '15mb' })); // расмлар base64 кўринишида

// body'сиз келган сўров сервер хатосига айланмасин (Express 5'да req.body бўш қолади)
app.use((req, _res, next) => {
  req.body ??= {};
  next();
});

// ҳолатни текшириш (мониторинг учун)
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: 'ok', time: new Date().toISOString() });
  } catch {
    res.status(503).json({ ok: false, db: 'down' });
  }
});

app.use('/api/auth', authPublic);
app.use('/api/apply', applyPublic);
app.use('/api/click', clickRouter); // Click сервери чақиради, имзо билан текширилади
app.use('/api', requireAuth);
app.use('/api/auth', authPrivate);
app.use('/api/subscription', subscriptionRouter);
app.use('/api', paidOnly); // қуйидагилар — фақат обунаси борларга
app.use('/api/users', usersRouter);
app.use('/api/applications', applicationsRouter);
app.use('/api/permissions', permissionsRouter);
app.use('/api/roles', rolesRouter);
app.use('/api', guard); // қолган ҳамма манзил роль рухсатлари бўйича
app.use('/api/reports', reports);
app.use('/api', api);
app.use('/api', (_req, res) => res.status(404).json({ error: 'API топилмади' }));

// React build'ни шу сервер орқали бериш
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '7d', index: false, setHeaders: (res, p) => /(\.html|sw\.js|\.webmanifest|\.apk)$/.test(p) && res.setHeader('Cache-Control', 'no-cache') }));
  // APK сайтга қўйилмаган бўлса — унинг номи билан index.html юкланиб қолмасин
  app.get(/\.apk$/, (_req, res) => res.status(404).type('text').send('Илова файли ҳали қўйилмаган'));
  app.get(/.*/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(dist, 'index.html'));
  });
}

// хатоликлар
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Юборилган маълумот жуда катта (расмни кичрайтиринг)' });
  const status = err.status || (err.code === '23503' ? 409 : err.code === '23505' ? 409 : err.code?.startsWith('22') || err.code === '23502' ? 400 : 500);
  let message = err.message || 'Сервер хатоси';
  if (err.code === '23503') message = 'Бу ёзувга боғланган маълумотлар бор, аввал уларни ўчиринг';
  if (err.code === '23505') message = 'Бундай ёзув аллақачон мавжуд';
  if (err.code === '23502') message = `Мажбурий майдон тўлдирилмаган: ${err.column}`;
  if (err.code?.startsWith('22')) message = 'Киритилган қиймат нотўғри (сана ёки сонни текширинг)';
  // HttpError — атайлаб ёзилган хабар (масалан «SMS юборилмади»), уни яширмаймиз
  if (status >= 500 && !(err instanceof HttpError)) {
    console.error(err);
    if (PROD) message = 'Сервер хатоси';
  }
  res.status(status).json({ error: message });
});

const port = Number(process.env.PORT) || 4000;

async function start(attempt = 1) {
  try {
    await migrate();
    await ensureRoles();
    await ensureAdmin();
  } catch (e) {
    // Docker'да база кечроқ кўтарилиши мумкин — бир неча марта уриниб кўрамиз
    if (attempt < 10) {
      console.warn(`Базага уланиб бўлмади (${e.message}), ${attempt}-уриниш. 3 сониядан сўнг қайта…`);
      await new Promise((r) => setTimeout(r, 3000));
      return start(attempt + 1);
    }
    console.error('Маълумотлар базасига уланиб бўлмади:', e.message);
    process.exit(1);
  }
  const server = app.listen(port, () => console.log(`API: http://localhost:${port} (${PROD ? 'production' : 'development'})`));
  const stop = () => server.close(() => pool.end().then(() => process.exit(0)));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
start();
