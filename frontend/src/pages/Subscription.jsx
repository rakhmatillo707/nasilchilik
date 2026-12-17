import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ADMIN, api, can, fmtDate, today, useApi } from '../api.js';
import { Badge, confirmDelete, FormModal, PageHeader, RowActions, Table, toast } from '../components/ui.jsx';
import { Plans, refresh } from './Pay.jsx';

/* Обуна бўлими: фойдаланувчи тариф танлаб Click орқали тўлайди, администратор тарифларни белгилайди (backend/src/click.js) */
export default function SubscriptionPage({ user }) {
  return can(ADMIN, user) ? <PlansAdmin /> : <MySubscription user={user} />;
}

function MySubscription({ user }) {
  const { data, error, reload } = useApi('/subscription');
  const active = user.paid_until >= today();
  // Click'дан қайтилганда тасдиқ бир неча сония кеч келиши мумкин — саҳифа ўзи янгиланади
  useEffect(() => {
    const t = setInterval(() => document.hidden || refresh().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, []);
  const was = useRef(user.paid_until);
  useEffect(() => {
    if (was.current === user.paid_until) return;
    was.current = user.paid_until;
    reload();
    if (user.paid_until) toast(`Обуна ${fmtDate(user.paid_until)} гача очилди`);
  }, [user.paid_until, reload]);
  return (
    <div>
      <PageHeader title="Обуна">
        <Badge tone={active ? 'green' : 'gray'}>{active ? `${fmtDate(user.paid_until)} гача фаол` : 'обуна йўқ'}</Badge>
      </PageHeader>
      {error && <div className="alert">{error}</div>}
      {data &&
        (data.enabled ? (
          <>
            <p className="muted small">{active ? 'Ҳозир узайтирсангиз, янги муддат амалдагиси тугагач бошланади — тўланган кунлар йўқолмайди.' : 'Тарифни танланг. Тўлов Click саҳифасида қилинади, обуна ўзи очилади.'}</p>
            <Plans plans={data.plans} />
          </>
        ) : (
          <p className="muted">Ҳозирча онлайн тўлов уланмаган.</p>
        ))}
      {data?.payments.length > 0 && (
        <>
          <h3 className="sub-title">Тўловларим</h3>
          <Table
            rows={data.payments}
            columns={[
              { key: 'paid_at', label: 'тўлов санаси', render: (r) => fmtDate(r.paid_at) },
              { key: 'plan_name', label: 'тариф', render: (r) => r.plan_name || `${r.months} ой` },
              { key: 'amount', label: 'суммаси', num: true },
              { key: 'start_date', label: 'бошланиши', render: (r) => fmtDate(r.start_date) },
              { key: 'end_date', label: 'тугаши', render: (r) => fmtDate(r.end_date) },
            ]}
          />
        </>
      )}
    </div>
  );
}

function PlansAdmin() {
  const { data, loading, error, reload } = useApi('/subscription/plans', []);
  const connected = useApi('/subscription').data?.connected;
  const [edit, setEdit] = useState(null);
  return (
    <div>
      <PageHeader title="Обуна тарифлари">
        <button className="btn btn-primary" onClick={() => setEdit({ months: 12, is_active: 'true' })}>
          + Тариф қўшиш
        </button>
      </PageHeader>
      {connected === false && <div className="alert">Click ҳали уланмаган: тарифларни ҳозир тайёрлаб қўйиш мумкин, лекин ҳеч кимдан тўлов сўралмайди. Click калитлари серверга киритилгач, сотув ўзи очилади.</div>}
      {connected && (
        <p className="muted small">
          Тушган тўловлар: <Link to="/billing?tab=click">Биллинг → Click тўловлари</Link>
        </p>
      )}
      {error && <div className="alert">{error}</div>}
      <Table
        loading={loading}
        rows={data}
        empty="Тариф йўқ. Камида битта тариф қўшилмагунча обуна сотилмайди"
        columns={[
          { key: 'name', label: 'номи' },
          { key: 'months', label: 'муддати', render: (r) => `${r.months} ой` },
          { key: 'price', label: 'нархи, сўм', num: true },
          { key: 'info', label: 'изоҳ' },
          { key: 'is_active', label: 'ҳолати', render: (r) => <Badge tone={r.is_active ? 'green' : 'gray'}>{r.is_active ? 'сотувда' : 'яширилган'}</Badge> },
          { key: 'act', label: '', render: (r) => <RowActions onEdit={() => setEdit({ ...r, is_active: String(r.is_active) })} onDelete={() => confirmDelete(`/subscription/plans/${r.id}`, reload)} /> },
        ]}
      />
      {edit && (
        <FormModal
          title="Тариф қўшиш / таҳрирлаш"
          width={460}
          cols={1}
          initial={edit}
          fields={[
            { name: 'name', label: 'номи', required: true, placeholder: 'масалан: Йиллик' },
            { name: 'months', label: 'муддати, ой', type: 'number', int: true, required: true },
            { name: 'price', label: 'нархи, сўм', type: 'number', required: true },
            { name: 'info', label: 'изоҳ', type: 'textarea' },
            { name: 'is_active', label: 'ҳолати', type: 'select', required: true, options: [{ value: 'true', label: 'сотувда' }, { value: 'false', label: 'яширилган' }] },
          ]}
          onSave={(s) => (s.id ? api(`/subscription/plans/${s.id}`, { method: 'PUT', body: s }) : api('/subscription/plans', { method: 'POST', body: s }))}
          onClose={(s) => (setEdit(null), s && reload())}
        >
          {() => <p className="muted small">Нарх ўзгарса, аввал сотиб олинган обуналар ўзгармайди.</p>}
        </FormModal>
      )}
    </div>
  );
}
