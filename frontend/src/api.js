import { useCallback, useEffect, useState } from 'react';

/* ---------- сессия ---------- */
const TOKEN_KEY = 'nasl_token';
const USER_KEY = 'nasl_user';
export const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY);
  },
  get user() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY));
    } catch {
      return null;
    }
  },
  set({ token, user }) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    window.dispatchEvent(new Event('session'));
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.dispatchEvent(new Event('session'));
  },
};

/* ---------- рухсатлар (рўйхати: backend/src/roles.js; сервер ҳам текширади) ---------- */
export const ADMIN = 'system.admin';
export const can = (perm, user = session.user) => !!user?.permissions?.includes(perm);
/** «Обуна» бўлими: администраторга доим, бошқаларга — Click уланган ёки обунаси бор бўлса */
export const showSubscription = (user) => can(ADMIN, user) || !!user?.can_subscribe || !!user?.paid_until;
const isArea = (s) => ['region', 'district'].includes(s?.type);
/** «Фақат ўзиники» роли: { type: 'farmer' | 'inseminator', id } ёки null (backend/src/scope.js) */
export const scope = (user = session.user) => (isArea(user?.scope) ? null : user?.scope || null);
/** Ҳудуд менежери: { region_id, district_id } (вилоят менежерида district_id йўқ) ёки null */
export const area = (user = session.user) => {
  const s = user?.scope;
  return !isArea(s) ? null : s.type === 'region' ? { region_id: s.id } : { region_id: s.region_id, district_id: s.id };
};
/** Бу рольда рўйхат ўрнига тўғри ўз саҳифаси очиладиган бўлимлар ва уларнинг номи */
const OWN_PAGES = {
  farmer: {
    '/farmers': ['Чорваларим', (id) => `/farmers/${id}`],
    '/inseminations': ['Уруғлантириш', (id) => `/inseminations/farmer/${id}`],
    '/status': ['Жорий ҳолат', (id) => `/status/farmer/${id}`],
    '/billing': ['Тўловларим', (id) => `/billing/farmer/${id}`],
  },
  inseminator: {
    '/inseminators': ['Хизматларим', (id) => `/inseminators/${id}`],
    '/semen': ['Уруғ ҳисобим', (id) => `/semen/inseminator/${id}`],
  },
};
export const ownPage = (path, user) => {
  const s = scope(user);
  const p = s && OWN_PAGES[s.type][path];
  return p ? { label: p[0], to: p[1](s.id) } : null;
};
const SECTION = { status: 'inseminations', today: 'inseminations' }; // бу саҳифаларда уруғлантириш ёзувлари ўзгартирилади
/** Очиқ турган бўлимда амал мумкинми: create, update, delete — мумкин бўлмаса тугмаси кўрсатилмайди */
export const canDo = (action) => {
  const page = window.location.pathname.split('/')[1];
  if (page === 'subscription') return can(ADMIN); // тарифлар
  if (page === 'applications') return can('users.create'); // аризани тасдиқлаш — фойдаланувчи қўшиш
  return can(`${SECTION[page] || page}.${action}`) || (page === 'users' && action === 'update' && can('users.password'));
};

export async function api(path, { method = 'GET', body } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (session.token) headers.Authorization = 'Bearer ' + session.token;
  let res;
  try {
    res = await fetch('/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Сервер билан алоқа йўқ. Интернетни текширинг');
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && !path.startsWith('/auth/login')) session.clear();
  // обуна муддати иш пайтида тугади — тўлов саҳифаси очилади
  if (res.status === 402 && session.user && !session.user.needs_payment) session.set({ user: { ...session.user, needs_payment: true } });
  if (!res.ok) throw Object.assign(new Error(data?.error || `Хато: ${res.status}`), { data });
  return data;
}

export const qs = (obj) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? '?' + s : '';
};

/** GET сўровни юклайди; path=null бўлса юкламайди */
export function useApi(path, initial = null) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(!!path);
  const [error, setError] = useState(null);
  const [tick, setTick] = useState(0);
  const [loadedPath, setLoadedPath] = useState(null);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    setLoading(true);
    api(path)
      .then((d) => alive && (setData(d), setError(null), setLoadedPath(path)))
      .catch((e) => alive && (setError(e.message), setLoadedPath(path)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, loading, error, reload, loadedPath };
}

/* ---------- форматлаш ---------- */
export const fmtDate = (d) => {
  if (!d) return '';
  // вақтли қиймат UTC'да келади — маҳаллий кунга ўгирилади, акс ҳолда тунда киритилган ёзув кечаги сана билан чиқади
  const s = /^\d{4}-\d\d-\d\dT/.test(d) ? isoDay(new Date(d)) : String(d).slice(0, 10);
  const [y, m, day] = s.split('-');
  return day ? `${day}.${m}.${y}` : s;
};
export const fmtNum = (n, digits = 0) =>
  n === null || n === undefined || n === '' ? '' : Number(n).toLocaleString('ru-RU', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const fmtMln = (n) => fmtNum(n, 2);
// маҳаллий вақт бўйича (UTC'да тунги 5 соат кечаги сана чиқарди)
const isoDay = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
export const today = () => isoDay(new Date());
export const addDays = (d, n) => {
  if (!d) return '';
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCDate(x.getUTCDate() + Number(n));
  return x.toISOString().slice(0, 10);
};
/** Бир йиллик даврнинг охирги куни (кабиса йилида ҳам бир кун йўқолмайди) */
const yearEnd = (d) => {
  const x = new Date(d + 'T00:00:00Z');
  x.setUTCFullYear(x.getUTCFullYear() + 1);
  return addDays(x.toISOString().slice(0, 10), -1);
};
/** Янги обуна даври: амалдаги обуна бўлса, у тугаган куннинг эртасидан бошланади (тўланган кунлар куймайди) */
export const nextPeriod = (subs) => {
  const now = today();
  let start = now;
  for (const s of [...(subs || [])].sort((a, b) => a.start_date.localeCompare(b.start_date))) if (s.start_date <= start && s.end_date >= start) start = addDays(s.end_date, 1);
  return { start_date: start, end_date: yearEnd(start) };
};
export const CUR_YEAR = new Date().getFullYear();

export const SPECIES = ['қорамол', 'қўй', 'эчки', 'от'];
export const ANIMAL_STATUS = ['боқувда', 'сотилган', 'сўйилган'];
export const SEX = ['урғочи', 'буқа', 'эркак'];
export const EDUCATION = ['олий', 'ўрта махсус', 'ўрта'];
