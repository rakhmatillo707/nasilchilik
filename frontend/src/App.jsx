import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api, session } from './api.js';
import { Toaster } from './components/ui.jsx';
import { ConfirmHost } from './components/dialog.jsx';
import { InstallButton } from './components/install.jsx';
import { TabBar, useMobile } from './components/mobile.jsx';
import Login from './pages/Login.jsx';
import UsersPage, { PasswordModal } from './pages/Users.jsx';
import TodayPage from './pages/Today.jsx';
import DataPage from './pages/Data.jsx';
import { InseminatorsPage, InseminatorDetail } from './pages/Inseminators.jsx';
import { FarmersPage, FarmerDetail } from './pages/Farmers.jsx';
import { InseminationsPage, FarmerInseminations } from './pages/Inseminations.jsx';
import { SemenPage, SemenInseminator } from './pages/Semen.jsx';
import { StatusPage, StatusFarmer, StatusAnimal } from './pages/Status.jsx';
import MarketPage from './pages/Market.jsx';
import { BillingPage, BillingFarmer } from './pages/Billing.jsx';

const MENU = [
  { to: '/data', label: 'Маълумотлар', n: 0 },
  { to: '/inseminators', label: 'Осеменатор', n: 1 },
  { to: '/farmers', label: 'Чорвадорлар', n: 2 },
  { to: '/inseminations', label: 'Уруғлантириш', n: 3 },
  { to: '/semen', label: 'Уруғ ҳисоби', n: 4 },
  { to: '/status', label: 'Жорий ҳолат', n: 5 },
  { to: '/market', label: 'Маркетплейс', n: 6 },
  { to: '/billing', label: 'Биллинг', n: 7 },
];

const TODAY = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

const initials = (s = '') =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

export default function App() {
  const [user, setUser] = useState(session.token ? session.user : null);
  const [pwd, setPwd] = useState(false);
  const mobile = useMobile();
  const location = useLocation();

  useEffect(() => {
    const sync = () => setUser(session.token ? session.user : null);
    window.addEventListener('session', sync);
    // токен ҳали ҳам амалдами — текширамиз
    if (session.token) api('/auth/me').then((u) => session.set({ user: u })).catch(() => {});
    return () => window.removeEventListener('session', sync);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  if (!user)
    return (
      <>
        <Login />
        <ConfirmHost />
        <Toaster />
      </>
    );

  const name = user.full_name || user.username;
  const current = [...MENU, { to: '/today', label: 'Бугун' }, { to: '/users', label: 'Фойдаланувчилар' }].find((m) => location.pathname.startsWith(m.to));
  return (
    <div className="layout">
      <header className="topbar">
        <b>{current?.label || 'Насилчилик'}</b>
        {current?.to === '/today' && <span>{TODAY}</span>}
      </header>
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">Н</div>
          <div>
            <b>Насилчилик</b>
            <small>ахборот тизими</small>
          </div>
        </div>
        <div className="user">
          <div className="avatar">{initials(name)}</div>
          <div className="user-info">
            <b>{name}</b>
            <small>{user.position || user.role}</small>
            <div className="user-links">
              <a onClick={() => setPwd(true)}>парол</a>
              <a onClick={() => session.clear()}>чиқиш</a>
            </div>
          </div>
        </div>
        <nav>
          {MENU.map((m) => (
            <NavLink key={m.to} to={m.to} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <span className="nav-n">{m.n}</span>
              {m.label}
            </NavLink>
          ))}
          {user.role === 'admin' && (
            <NavLink to="/users" className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <span className="nav-n">⚙</span>
              Фойдаланувчилар
            </NavLink>
          )}
        </nav>
        <InstallButton className="in-menu" />
        <div className="side-note">Дастурий маҳсулотни ишлаб чиқиш жараёнида зарурат юзасидан шаклларга ўзгариш ва қўшимчалар киритилиши мумкин.</div>
      </aside>
      <main className="content">
        <div key={location.pathname} className="page-in">
          <Routes>
            <Route path="/" element={<Navigate to={mobile ? '/today' : '/data'} replace />} />
            <Route path="/today" element={mobile ? <TodayPage canEdit={user.role !== 'viewer'} /> : <Navigate to="/data" replace />} />
            <Route path="/data" element={<DataPage />} />
            <Route path="/inseminators" element={<InseminatorsPage />} />
            <Route path="/inseminators/:id" element={<InseminatorDetail />} />
            <Route path="/farmers" element={<FarmersPage />} />
            <Route path="/farmers/:id" element={<FarmerDetail />} />
            <Route path="/inseminations" element={<InseminationsPage />} />
            <Route path="/inseminations/farmer/:id" element={<FarmerInseminations />} />
            <Route path="/semen" element={<SemenPage />} />
            <Route path="/semen/inseminator/:id" element={<SemenInseminator />} />
            <Route path="/status" element={<StatusPage />} />
            <Route path="/status/farmer/:id" element={<StatusFarmer />} />
            <Route path="/status/animal/:id" element={<StatusAnimal />} />
            <Route path="/market" element={<MarketPage />} />
            <Route path="/billing" element={<BillingPage />} />
            <Route path="/billing/farmer/:id" element={<BillingFarmer />} />
            {user.role === 'admin' && <Route path="/users" element={<UsersPage />} />}
            <Route path="*" element={<div className="empty-page">Саҳифа топилмади</div>} />
          </Routes>
        </div>
      </main>
      {mobile && <TabBar user={user} name={name} onPassword={() => setPwd(true)} />}
      {pwd && <PasswordModal onClose={() => setPwd(false)} />}
      <ConfirmHost />
      <Toaster />
    </div>
  );
}
