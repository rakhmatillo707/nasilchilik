// Компьютерда PostgreSQL ўрнатилмаган бўлса — ичига қурилган PostgreSQL серверини ишга туширади.
// Маълумотлар backend/.pgdata папкасида сақланади.
import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.pgdata');
const port = Number(process.env.PGPORT) || 5432;
const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'postgres', password: 'postgres', port, persistent: true });

const fresh = !fs.existsSync(path.join(dir, 'PG_VERSION'));
if (fresh) await pg.initialise();
await pg.start();
if (fresh) await pg.createDatabase('nasilchilik');
console.log(`PostgreSQL ишлаяпти: postgres://postgres:postgres@localhost:${port}/nasilchilik  (тўхтатиш: Ctrl+C)`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
