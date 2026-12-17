import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api, area, can, canDo, ownPage, session, showSubscription, useApi } from './api.js';
import { PageLoading, Toaster } from './components/ui.jsx';
import { ConfirmHost } from './components/dialog.jsx';
import { InstallButton } from './components/install.jsx';
import { Avatar } from './components/avatar.jsx';
import { Glyph, TabBar, useMobile } from './components/mobile.jsx';
import Login from './pages/Login.jsx';
import UsersPage from './pages/Users.jsx';
import ApplicationsPage from './pages/Applications.jsx';
import PayPage from './pages/Pay.jsx';
import SubscriptionPage from './pages/Subscription.jsx';
import ProfilePage from './pages/Profile.jsx';
import { PermissionsPage, ProfileLayout, RolesPage } from './pages/Roles.jsx';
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
  { to: '/data', label: 'Маълумотлар', icon: 'data', perm: 'data.view' },
  { to: '/inseminators', label: 'Осеменатор', icon: 'inseminators', perm: 'inseminators.view' },
  { to: '/farmers', label: 'Чорвадорлар', icon: 'farmers', perm: 'farmers.view' },
  { to: '/inseminations', label: 'Уруғлантириш', icon: 'inseminations', perm: 'inseminations.view' },
  { to: '/semen', label: 'Уруғ ҳисоби', icon: 'semen', perm: 'semen.view' },
  { to: '/status', label: 'Жорий ҳолат', icon: 'status', perm: 'status.view' },
  { to: '/market', label: 'Маркетплейс', icon: 'market', perm: 'market.view' },
  { to: '/billing', label: 'Биллинг', icon: 'billing', perm: 'billing.view' },
];

const TODAY = new Date().toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

export default function App() {
  const [user, setUser] = useState(session.token ? session.user : null);
  const mobile = useMobile();
  const location = useLocation();

  useEffect(() => {
    const sync = () => setUser(session.token ? session.user : null);
    window.addEventListener('session', sync);
    // токен ҳали ҳам амалдами — текширамиз
    if (session.token) api('/auth/me').then((u) => session.set({ user: u })).catch(() => {});
    return () => window.removeEventListener('session', sync);
  }, []);

  // янги аризалар сони: бўлим алмашганда ва ариза кўрилганда янгиланади
  const applied = useApi(can('users.create', user) && !user.needs_payment ? '/applications/count' : null);
  useEffect(() => {
    window.addEventListener('applications', applied.reload);
    return () => window.removeEventListener('applications', applied.reload);
  }, [applied.reload]);

  useEffect(() => {
    window.scrollTo(0, 0);
    applied.reload();
  }, [location.pathname]);

  if (!user)
    return (
      <>
        <Login />
        <ConfirmHost />
        <Toaster />
      </>
    );

  // сессия янгиланмагунча (эски кириш) рухсатлар номаълум — /auth/me жавобини кутамиз
  if (!user.permissions) return <PageLoading />;

  if (user.needs_payment)
    return (
      <>
        <PayPage user={user} />
        <ConfirmHost />
        <Toaster />
      </>
    );

  const menu = MENU.filter((m) => can(m.perm, user)).map((m) => ({ ...m, label: ownPage(m.to, user)?.label || m.label }));
  const unlinked = user.scope && !user.scope.id; // логин ҳали картага ёки ҳудудга боғланмаган
  const page = (perm, el) => (unlinked ? <div className="empty-page">Логинингиз ҳали {area(user) ? 'ҳудудга' : 'картангизга'} боғланмаган. Администраторга мурожаат қилинг.</div> : can(perm, user) ? el : <div className="empty-page">Бу бўлимга рухсатингиз йўқ. Керак бўлса, администраторга мурожаат қилинг.</div>);
  /** Бўлим бош саҳифаси; «фақат ўзиники» ролида — тўғри ўз саҳифаси */
  const section = (path, perm, el) => page(perm, ownPage(path, user) ? <Navigate to={ownPage(path, user).to + location.search} replace /> : el);
  const today = can('status.view', user) || can('inseminations.view', user);
  const name = user.full_name || user.username;
  const current = [...menu, { to: '/today', label: 'Бугун' }, { to: '/users', label: 'Фойдаланувчилар' }, { to: '/applications', label: 'Аризалар' }, { to: '/subscription', label: 'Обуна' }, { to: '/profile', label: 'Профиль' }].find((m) => location.pathname.startsWith(m.to));
  return (
    <div className={'layout' + (canDo('create') ? '' : ' no-create') + (canDo('update') ? '' : ' no-update')}>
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
          {menu.map((m) => (
            <NavLink key={m.to} to={m.to} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <span className="nav-ico">
                <Glyph name={m.icon} size={19} />
              </span>
              {m.label}
            </NavLink>
          ))}
          {showSubscription(user) && (
            <NavLink to="/subscription" className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <span className="nav-ico">
                <Glyph name="subscription" size={19} />
              </span>
              Обуна
            </NavLink>
          )}
          {can('users.view', user) && (
            <NavLink to="/users" className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <span className="nav-ico">
                <Glyph name="users" size={19} />
              </span>
              Фойдаланувчилар
            </NavLink>
          )}
          {can('users.create', user) && (
            <NavLink to="/applications" className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
              <span className="nav-ico">
                <Glyph name="applications" size={19} />
              </span>
              Аризалар
              {applied.data?.count > 0 && <span className="menu-count">{applied.data.count}</span>}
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
              <small>{user.position || user.role_name}</small>
            </span>
            <svg className="user-go" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </NavLink>
        </div>
      </aside>
      <main className="content">
        <div key={location.pathname} className="page-in">
          <Routes>
            <Route path="/" element={<Navigate to={mobile && today ? '/today' : menu[0]?.to || '/profile'} replace />} />
            <Route path="/today" element={mobile && today ? page(can('status.view', user) ? 'status.view' : 'inseminations.view', <TodayPage />) : <Navigate to="/" replace />} />
            <Route path="/data" element={page('data.view', <DataPage />)} />
            <Route path="/inseminators" element={section('/inseminators', 'inseminators.view', <InseminatorsPage />)} />
            <Route path="/inseminators/:id" element={page('inseminators.view', <InseminatorDetail />)} />
            <Route path="/farmers" element={section('/farmers', 'farmers.view', <FarmersPage />)} />
            <Route path="/farmers/:id" element={page('farmers.view', <FarmerDetail />)} />
            <Route path="/inseminations" element={section('/inseminations', 'inseminations.view', <InseminationsPage />)} />
            <Route path="/inseminations/farmer/:id" element={page('inseminations.view', <FarmerInseminations />)} />
            <Route path="/semen" element={section('/semen', 'semen.view', <SemenPage />)} />
            <Route path="/semen/inseminator/:id" element={page('semen.view', <SemenInseminator />)} />
            <Route path="/status" element={section('/status', 'status.view', <StatusPage />)} />
            <Route path="/status/farmer/:id" element={page('status.view', <StatusFarmer />)} />
            <Route path="/status/animal/:id" element={page('status.view', <StatusAnimal />)} />
            <Route path="/market" element={page('market.view', <MarketPage />)} />
            <Route path="/billing" element={section('/billing', 'billing.view', <BillingPage />)} />
            <Route path="/billing/farmer/:id" element={page('billing.view', <BillingFarmer />)} />
            <Route path="/subscription" element={<SubscriptionPage user={user} />} />
            <Route path="/profile" element={<ProfileLayout><ProfilePage user={user} /></ProfileLayout>} />
            <Route path="/profile/permissions" element={<ProfileLayout><PermissionsPage /></ProfileLayout>} />
            <Route path="/profile/roles" element={page('roles.manage', <ProfileLayout><RolesPage /></ProfileLayout>)} />
            <Route path="/users" element={page('users.view', <UsersPage />)} />
            <Route path="/applications" element={page('users.create', <ApplicationsPage />)} />
            <Route path="*" element={<div className="empty-page">Саҳифа топилмади</div>} />
          </Routes>
        </div>
      </main>
      {mobile && <TabBar user={user} name={name} applied={applied.data?.count || 0} />}
      <ConfirmHost />
      <Toaster />
    </div>
  );
}
