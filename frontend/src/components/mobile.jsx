import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { can, ownPage, session, showSubscription } from '../api.js';
import { MOBILE, useSwipeClose } from './popover.jsx';
import { Avatar } from './avatar.jsx';
import { ask } from './dialog.jsx';
import { InstallButton } from './install.jsx';

/* Телефон кўриниши: пастки меню, контактга ўхшаш қаторлар, пастдан чиқадиган ойна — ҳаммаси бош бармоқ етадиган жойда */

const media = window.matchMedia(MOBILE);
const watch = (f) => (media.addEventListener('change', f), () => media.removeEventListener('change', f));
export const useMobile = () => useSyncExternalStore(watch, () => media.matches);

/* ---------- Бўлимлар ---------- */
const ICONS = {
  today: 'M4 6h16v14H4zM4 10.5h16M8 3.5V7M16 3.5V7M8.5 15l2.3 2.3 4.7-4.5',
  farmers: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.4-3.6 3-5.5 6.5-5.5s6.1 1.9 6.5 5.5M16 4.4a3.4 3.4 0 010 6.3M18 14.8c2 .7 3.2 2.5 3.5 5.2',
  inseminations: 'M18 3l3 3M19.5 4.5l-3 3M14 5l5 5M15 6l-9 9v3h3l9-9M6 18l-3 3M11 10l2 2M8.5 12.5l2 2',
  status: 'M3 12h4l2.5-7 5 14 2.5-7h4',
  market: 'M4 11v8.5h16V11M3 9l2-5h14l2 5a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0zM10 19.5v-5h4v5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  inseminators: 'M5 5h14v15H5zM10 3h4v3.5h-4zM12 13a2 2 0 100-4 2 2 0 000 4zM8.5 17.2c.4-1.8 1.7-2.5 3.5-2.5s3.1.7 3.5 2.5',
  semen: 'M9 3h6M10 3v7l-5 8.2A1.8 1.8 0 006.5 21h11a1.8 1.8 0 001.5-2.8L14 10V3M7.5 15h9',
  billing: 'M3 6h18v12H3zM3 10h18M7 14.5h4',
  subscription: 'M12 3l2.6 5.6 6 .7-4.4 4.2 1.1 6L12 16.6l-5.3 2.9 1.1-6-4.4-4.2 6-.7z',
  data: 'M5 4h13a1 1 0 011 1v15H6.5A1.5 1.5 0 015 18.5zM5 18.5A1.5 1.5 0 016.5 17H19M9 8h6',
  users: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4',
  applications: 'M6 3h9l4 4v14H6zM14.5 3v4.5H19M9 12h7M9 16h5',
  key: 'M8 15a4 4 0 110-8 4 4 0 010 8zM12 11h9v3.5M17.5 11v3',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6',
  camera: 'M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 011 1v9.5a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1zM12 16.7a3.4 3.4 0 100-6.8 3.4 3.4 0 000 6.8z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  back: 'M15 5l-7 7 7 7',
  call: 'M6.5 4h3l1.5 4-2 1.5a11 11 0 005.5 5.5l1.5-2 4 1.5v3a2 2 0 01-2.2 2A15.5 15.5 0 014.5 6.2 2 2 0 016.5 4z',
};
export const Glyph = ({ name, size = 24 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

const TABS = [
  { to: '/today', label: 'Бугун', icon: 'today', perm: ['status.view', 'inseminations.view'] },
  { to: '/farmers', label: 'Чорвадорлар', icon: 'farmers', perm: 'farmers.view' },
  { to: '/inseminations', label: 'Уруғлантириш', icon: 'inseminations', perm: 'inseminations.view' },
  { to: '/status', label: 'Ҳолат', icon: 'status', perm: 'status.view' },
];
const MORE = [
  { to: '/market', label: 'Бозор', sub: 'чорва сотув эълонлари', icon: 'market', perm: 'market.view' },
  { to: '/inseminators', label: 'Осеменаторлар', sub: 'ходимлар ва хизматлари', icon: 'inseminators', perm: 'inseminators.view' },
  { to: '/semen', label: 'Уруғ ҳисоби', sub: 'кирим, чиқим, буюртма', icon: 'semen', perm: 'semen.view' },
  { to: '/billing', label: 'Биллинг', sub: 'тўлов ва обуна', icon: 'billing', perm: 'billing.view' },
  { to: '/data', label: 'Маълумотлар', sub: 'зотлар ва биологик даврлар', icon: 'data', perm: 'data.view' },
];
const USERS = { to: '/users', label: 'Фойдаланувчилар', sub: 'логин ва ҳуқуқлар', icon: 'users', perm: 'users.view' };
const APPLIED = { to: '/applications', label: 'Аризалар', sub: 'рўйхатдан ўтиш сўровлари', icon: 'applications', perm: 'users.create' };
const SUBSCRIPTION = { to: '/subscription', label: 'Обуна', sub: 'тарифлар ва тўлов', icon: 'subscription' };
const allowed = (user) => (m) => [m.perm].flat().some((p) => can(p, user));
const labelOf = (m, user) => ownPage(m.to, user)?.label || m.label;

/* ---------- Пастдан чиқадиган ойна ---------- */
/** children: (close) => JSX. rowId — ойна қайси қаторники (ўчиришда ўша қатор топилади) */
export function Sheet({ onClose, children, label, rowId }) {
  const [closing, setClosing] = useState(false);
  const panel = useRef(null);
  const done = useRef(onClose);
  done.current = onClose;
  const close = useCallback(() => setClosing(true), []);
  useSwipeClose(panel, !closing, close);
  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => done.current(), 170);
    return () => clearTimeout(t);
  }, [closing]);
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && close();
    window.addEventListener('keydown', h);
    document.body.classList.add('sheet-open');
    panel.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', h);
      document.body.classList.remove('sheet-open');
    };
  }, [close]);
  return createPortal(
    <div className={'sheet' + (closing ? ' closing' : '')} data-row={rowId}>
      <div className="sheet-shade" onClick={close} />
      <div className="sheet-panel" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} ref={panel}>
        {children(close)}
      </div>
    </div>,
    document.body
  );
}

export const signOut = async () => {
  if (await ask({ tone: 'warn', title: 'Чиқасизми?', text: 'Қайта кириш учун логин ва парол керак бўлади.', ok: 'Чиқиш' })) session.clear();
};

/* ---------- Пастки меню ---------- */
export function TabBar({ user, name, applied }) {
  const [open, setOpen] = useState(false);
  const { pathname, search } = useLocation();
  const nav = useNavigate();
  const more = [...MORE.filter(allowed(user)), ...(showSubscription(user) ? [SUBSCRIPTION] : []), ...[USERS, APPLIED].filter(allowed(user))];
  const deep = pathname.split('/').filter(Boolean).length > 1 || new URLSearchParams(search).has('region');
  // ҳавола орқали тўғридан-тўғри кирилган бўлса — орқада саҳифа йўқ, бўлим бошига қайтамиз
  const back = () => (window.history.state?.idx > 0 ? nav(-1) : nav('/' + pathname.split('/')[1]));

  return (
    <>
      {deep && (
        <button type="button" className="back-btn" onClick={back} aria-label="Орқага">
          <Glyph name="back" />
        </button>
      )}
      <nav className="tabbar" aria-label="Асосий меню">
        {TABS.filter(allowed(user)).map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            className={({ isActive }) => 'tabbar-item' + (isActive && !open ? ' active' : '')}
            onClick={() => pathname === t.to && window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <span className="tabbar-ico">
              <Glyph name={t.icon} />
            </span>
            {labelOf(t, user)}
          </NavLink>
        ))}
        <button type="button" className={'tabbar-item' + (open || pathname.startsWith('/profile') || more.some((m) => pathname.startsWith(m.to)) ? ' active' : '')} aria-expanded={open} onClick={() => setOpen(true)}>
          <span className="tabbar-ico">
            <Glyph name="menu" />
          </span>
          Меню
        </button>
      </nav>
      {open && (
        <Sheet label="Меню" onClose={() => setOpen(false)}>
          {(close) => (
            <>
              <div className="menu-list">
                {more.map((m) => (
                  <NavLink key={m.to} to={m.to} className={({ isActive }) => 'menu-item' + (isActive ? ' active' : '')} onClick={close}>
                    <span className="menu-ico">
                      <Glyph name={m.icon} size={22} />
                    </span>
                    <span className="peer-body">
                      <b>{labelOf(m, user)}</b>
                      <small>{m.sub}</small>
                    </span>
                    {m === APPLIED && applied > 0 && <span className="menu-count">{applied}</span>}
                  </NavLink>
                ))}
              </div>
              <InstallButton className="in-sheet" />
              <NavLink to="/profile" className="menu-profile" onClick={close}>
                <Avatar user={user} className="avatar-md" />
                <span className="peer-body">
                  <b>{name}</b>
                  <small>Профиль, рухсатлар, парол, чиқиш</small>
                </span>
                <i className="peer-go" />
              </NavLink>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
