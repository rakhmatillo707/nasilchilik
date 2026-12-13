// Ҳаммасини бирга ишга туширади: PostgreSQL + API + сайт.   node dev.mjs  (ёки start.bat)
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const isUp = (port) =>
  new Promise((res) => {
    const s = net.connect(port, 'localhost', () => (s.destroy(), res(true)));
    s.on('error', () => res(false));
  });
const waitFor = async (port, name) => {
  for (let i = 0; i < 120; i++) {
    if (await isUp(port)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${name} ишга тушмади (порт ${port})`);
};

async function run(name, port, dir, args) {
  if (await isUp(port)) return console.log(`✔ ${name} аллақачон ишлаяпти (порт ${port})`);
  // кутилмаганда тўхтаса — 2 сониядан сўнг қайта ишга тушади
  const launch = () => {
    const p = spawn(process.execPath, args, { cwd: path.join(root, dir), stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('exit', (code) => {
      console.log(`! ${name} тўхтади (код ${code}), қайта ишга туширилмоқда…`);
      setTimeout(launch, 2000);
    });
  };
  launch();
  await waitFor(port, name);
  console.log(`✔ ${name} тайёр (порт ${port})`);
}

await run('PostgreSQL', 5432, 'backend', ['src/embedded-db.js']);
await run('API', 4000, 'backend', ['src/index.js']);
await run('Сайт', 5173, 'frontend', ['node_modules/vite/bin/vite.js']);
console.log('\nОчинг: http://localhost:5173   (тўхтатиш: Ctrl+C)');
if (process.argv.includes('--open') && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', 'http://localhost:5173'], { stdio: 'ignore' });
setInterval(() => {}, 1 << 30);
