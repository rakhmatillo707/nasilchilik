import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api, session } from './api.js';
import { Toaster } from './components/ui.jsx';
import { ConfirmHost } from './components/dialog.jsx';
import { InstallButton } from './components/install.jsx';
import { Avatar } from './components/avatar.jsx';
import { Glyph, TabBar, signOut, useMobile } from './components/mobile.jsx';
import Login from './pages/Login.jsx';
import UsersPage, { PasswordModal, ROLE_LABEL } from './pages/Users.jsx';
import ProfilePage from './pages/Profile.jsx';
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
  { to: '/data', label: 'Маълумотлар', icon: 'data' },
  { to: '/inseminators', label: 'Осеменатор', icon: 'inseminators' },
  { to: '/farmers', label: 'Чорвадорлар', icon: 'farmers' },
  { to: '/inseminations', label: 'Уруғлантириш', icon: 'inseminations' },
  { to: '/semen', label: 'Уруғ ҳисоби', icon: 'semen' },
  { to: '/status', label: 'Жорий ҳолат', icon: 'status' },
  { to: '/market', label: 'Маркетплейс', icon: 'market' },
  { to: '/billing', label: 'Биллинг', icon: 'billing' },
];

const TODAY = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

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
  const current = [...MENU, { to: '/today', label: 'Бугун' }, { to: '/users', label: 'Фойдаланувчилар' }, { to: '/profile', label: 'Профиль' }].find((m) => location.pathname.startsWith(m.to));
  return (
    <div className="layout">
      <header className="topbar">
        <b>{current?.label || 'Насилчилик'}</b>
        {current?.to === '/today' && <span>{TODAY}</span>}
        <Link to="/profile" aria-label="Профиль">
          <Avatar user={user} />
        </Link>
      </header>
      <aside className="sidebar">
        <div className="brand">
          <img className="logo" src="/icons/logo.svg" alt="" />
          <div>
            <b>Насилчилик</b>
            <small>ахборот тизими</small>
          </div>
        </div>
        <nav>
          {MENU.map((m) => (
            <NavLink key={m.to} to={m.to} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <span className="nav-ico">
                <Glyph name={m.icon} size={19} />
              </span>
              {m.label}
            </NavLink>
          ))}
          {user.role === 'admin' && (
            <NavLink to="/users" className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <span className="nav-ico">
                <Glyph name="users" size={19} />
              </span>
              Фойдаланувчилар
            </NavLink>
          )}
        </nav>
        <InstallButton className="in-menu" />
        <div className="side-note">Дастурий маҳсулотни ишлаб чиқиш жараёнида зарурат юзасидан шаклларга ўзгариш ва қўшимчалар киритилиши мумкин.</div>
        <div className="user">
          <NavLink to="/profile" className="user-card" title={`${name} — профилни очиш`}>
            <Avatar user={user} />
            <span className="user-info">
              <b>{name}</b>
              <small>{user.position || ROLE_LABEL[user.role]}</small>
            </span>
            <svg className="user-go" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </NavLink>
          <div className="user-acts">
            <button type="button" onClick={() => setPwd(true)}>
              <Glyph name="key" size={16} />
              Парол
            </button>
            <button type="button" className="out" onClick={signOut}>
              <Glyph name="out" size={16} />
              Чиқиш
            </button>
          </div>
        </div>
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
            <Route path="/profile" element={<ProfilePage user={user} />} />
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
