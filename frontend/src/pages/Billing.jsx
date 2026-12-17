import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, area, useApi, qs, scope, session, fmtDate, fmtMln, today, nextPeriod } from '../api.js';
import { DrillReport, PageLoading, Table, FormModal, RowActions, confirmDelete, PageHeader, Crumbs, Tabs, Badge, FarmerPicker } from '../components/ui.jsx';

export function BillingPage() {
  const [sp, setSp] = useSearchParams();
  const click = useApi('/apply').data?.click;
  if (!click || area()) return <BillingDrill />; // ҳудуд менежери умумий рўйхатни кўрмайди
  const tab = sp.get('tab') === 'click' ? 'click' : 'all';
  return (
    <div>
      <Tabs
        value={tab}
        onChange={(t) => setSp(t === 'click' ? { tab: t } : {})}
        tabs={[
          { key: 'all', label: 'Чорвадорлар' },
          { key: 'click', label: 'Click тўловлари' },
        ]}
      />
      {tab === 'click' ? <ClickPayments /> : <BillingDrill />}
    </div>
  );
}

function ClickPayments() {
  const { data, loading } = useApi('/reports/click', []);
  return (
    <>
      <PageHeader title="Click орқали тушган тўловлар" />
      <Table
        loading={loading}
        rows={data}
        totals
        empty="Click орқали тўлов ҳали йўқ"
        columns={[
          { key: 'full_name', label: 'Ф.И.Ш', render: (r) => r.full_name || r.username },
          { key: 'role_name', label: 'роли' },
          { key: 'phone', label: 'телефон рақами' },
          { key: 'paid_at', label: 'тўлов санаси', render: (r) => fmtDate(r.paid_at) },
          { key: 'plan_name', label: 'тариф' },
          { key: 'amount', label: 'суммаси', num: true },
          { key: 'end_date', label: 'обуна тугаши', render: (r) => fmtDate(r.end_date) },
          { key: 'click_trans_id', label: 'Click рақами', render: (r) => String(r.click_trans_id ?? '') },
        ]}
      />
    </>
  );
}

function BillingDrill() {
  const nav = useNavigate();
  return (
    <DrillReport
      endpoint="billing"
      toolbar={<FarmerPicker placeholder="Тўлов қўшиш учун чорвадорни қидиринг: ФИШ, тел…" onPick={(f) => nav(`/billing/farmer/${f.id}`)} />}
      title={({ level, regionName, districtName }) =>
        level === 'resp'
          ? 'Фойдаланувчилар билан ҳисоб-китоблар'
          : level === 'region'
          ? `${regionName} — фойдаланувчилар билан ҳисоб-китоблар`
          : `${districtName} — фойдаланувчилар билан ҳисоб-китоблар`
      }
      columns={[
        { key: 'users', label: 'фойд. сони', num: true },
        { key: 'amount', label: 'тўлов, млн. сўм', num: true, fmt: fmtMln, render: (r) => fmtMln(r.amount) },
      ]}
    >
      {(drill) => <DistrictPayments drill={drill} />}
    </DrillReport>
  );
}

function DistrictPayments({ drill }) {
  const nav = useNavigate();
  const { data, loading } = useApi(`/payments${qs({ district_id: drill.district, year: drill.year })}`, []);
  return (
    <Table
      loading={loading}
      rows={data}
      totals
      onOpen={(r) => nav(`/billing/farmer/${r.farmer_id}`)}
      columns={[
        { key: 'farmer_name', label: 'Ф.И.Ш', group: 'Чорвадор' },
        { key: 'farmer_id', label: 'айди', group: 'Чорвадор' },
        { key: 'farmer_phone', label: 'телефон рақами', group: 'Чорвадор' },
        { key: 'pay_date', label: 'санаси', group: 'тўлов', render: (r) => fmtDate(r.pay_date) },
        { key: 'amount', label: 'суммаси', group: 'тўлов', num: true },
      ]}
    />
  );
}

export function BillingFarmer() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'payments';
  const { data: f } = useApi(`/farmers/${id}`);
  const pays = useApi(`/payments?farmer_id=${id}`, []);
  const subs = useApi(`/subscriptions?farmer_id=${id}`, []);
  const [edit, setEdit] = useState(null);
  if (!f) return <PageLoading />;
  const reload = () => (pays.reload(), subs.reload());
  const active = (subs.data || []).some((s) => s.start_date <= today() && s.end_date >= today());
  return (
    <div>
      <PageHeader title={`Чорвадор ${f.full_name}нинг ${tab === 'payments' ? 'тўловлари' : 'обуналари'}`} short={f.full_name}>
        <Badge tone={active ? 'green' : 'red'}>{active ? 'обуна фаол' : 'обуна йўқ'}</Badge>
        {/* span: «қўшиш» ҳуқуқи йўқ ролда .btn-primary яширилади (styles.css), бу тугма эса керак */}
        {scope()?.type === 'farmer' && session.user?.can_subscribe && <span><Link className="btn btn-primary" to="/subscription">Обуна сотиб олиш</Link></span>}
        <button className="btn btn-primary" onClick={() => setEdit({ farmer_id: Number(id), pay_date: today(), ...nextPeriod(subs.data) })}>
          + Янги тўлов қўшиш
        </button>
      </PageHeader>
      {!scope() && <Crumbs items={[{ label: 'Биллинг', to: `/billing?region=${f.region_id || ''}&district=${f.district_id || ''}` }, { label: f.full_name }]} />}
      <Tabs
        value={tab}
        onChange={(t) => setSp({ tab: t })}
        tabs={[
          { key: 'payments', label: 'Тўловлар' },
          { key: 'subs', label: 'Обуна' },
        ]}
      />
      {tab === 'payments' ? (
        <Table
          loading={pays.loading}
          rows={pays.data}
          totals
          columns={[
            { key: 'pay_date', label: 'санаси', group: 'тўлов', render: (r) => fmtDate(r.pay_date) },
            { key: 'amount', label: 'суммаси', group: 'тўлов', num: true },
            { key: 'click_id', label: 'усули', group: 'тўлов', render: (r) => (r.click_id ? 'Click' : 'қўлда') },
            { key: 'start_date', label: 'бошл.', group: 'обуна даври', render: (r) => fmtDate(r.start_date) },
            { key: 'end_date', label: 'тугаши', group: 'обуна даври', render: (r) => fmtDate(r.end_date) },
            { key: 'act', label: '', render: (r) => <RowActions onEdit={r.click_id ? null : () => setEdit(r)} onDelete={() => confirmDelete(`/payments/${r.id}`, reload)} /> },
          ]}
        />
      ) : (
        <Table
          loading={subs.loading}
          rows={subs.data}
          totals
          columns={[
            { key: 'sub_date', label: 'санаси', group: 'обуна', render: (r) => fmtDate(r.sub_date) },
            { key: 'amount', label: 'суммаси', group: 'обуна', num: true },
            { key: 'start_date', label: 'бошл.', group: 'обуна даври', render: (r) => fmtDate(r.start_date) },
            { key: 'end_date', label: 'тугаши', group: 'обуна даври', render: (r) => fmtDate(r.end_date) },
          ]}
        />
      )}
      {edit && (
        <FormModal
          title="Янги тўлов қўшиш"
          initial={edit}
          fields={[
            { name: 'pay_date', label: 'тўлов санаси', type: 'date', required: true },
            { name: 'amount', label: 'суммаси, сўм', type: 'number', required: true },
            { name: 'start_date', label: 'обуна бошланиши', type: 'date' },
            { name: 'end_date', label: 'обуна тугаши', type: 'date' },
          ]}
          onSave={(s) => (s.id ? api(`/payments/${s.id}`, { method: 'PUT', body: s }) : api('/payments', { method: 'POST', body: s }))}
          onClose={(s) => (setEdit(null), s && reload())}
        >
          {() => <p className="muted small">Изоҳ: бу ерда пул ечилмайди, қўлда олинган тўлов ҳисобга ёзилади. Click орқали тўланганлари ўзи қўшилади.</p>}
        </FormModal>
      )}
    </div>
  );
}
