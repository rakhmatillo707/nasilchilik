import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, useApi, qs, fmtDate, fmtMln, today, addDays } from '../api.js';
import { DrillReport, Table, FormModal, RowActions, confirmDelete, PageHeader, Crumbs, Tabs, Badge, FarmerPicker } from '../components/ui.jsx';

export function BillingPage() {
  const nav = useNavigate();
  return (
    <DrillReport
      endpoint="billing"
      toolbar={<FarmerPicker placeholder="Тўлов қўшиш учун чорвадорни қидиринг: ФИШ, тел…" onPick={(f) => nav(`/billing/farmer/${f.id}`)} />}
      title={({ level, regionName, districtName }) =>
        level === 'resp'
          ? 'Фойдаланувчилар билан ҳисоб-китоблар'
          : level === 'region'
          ? `${regionName} вилояти — фойдаланувчилар билан ҳисоб-китоблар`
          : `${districtName} тумани — фойдаланувчилар билан ҳисоб-китоблар`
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
      onRowClick={(r) => nav(`/billing/farmer/${r.farmer_id}`)}
      columns={[
        { key: 'farmer_name', label: 'Ф.И.Ш', group: 'Чорвадор', render: (r) => <a className="link">{r.farmer_name}</a> },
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
  if (!f) return <div className="muted">Юкланмоқда…</div>;
  const reload = () => (pays.reload(), subs.reload());
  const active = (subs.data || []).some((s) => s.start_date <= today() && s.end_date >= today());
  return (
    <div>
      <PageHeader title={`Чорвадор ${f.full_name}нинг ${tab === 'payments' ? 'тўловлари' : 'обуналари'}`}>
        <Badge tone={active ? 'green' : 'red'}>{active ? 'обуна фаол' : 'обуна йўқ'}</Badge>
        <button className="btn btn-primary" onClick={() => setEdit({ farmer_id: Number(id), pay_date: today(), start_date: today(), end_date: addDays(addDays(today(), 365), -1) })}>
          + Янги тўлов қўшиш
        </button>
      </PageHeader>
      <Crumbs items={[{ label: 'Биллинг', to: `/billing?region=${f.region_id || ''}&district=${f.district_id || ''}` }, { label: f.full_name }]} />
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
            { key: 'start_date', label: 'бошл.', group: 'обуна даври', render: (r) => fmtDate(r.start_date) },
            { key: 'end_date', label: 'тугаши', group: 'обуна даври', render: (r) => fmtDate(r.end_date) },
            { key: 'act', label: '', render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => confirmDelete(`/payments/${r.id}`, reload)} /> },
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
          {() => <p className="muted small">Изоҳ: тўлов тизими (RealPay) уланганда тўлов ойнаси шу ердан очилади. Ҳозирча тўлов қўлда киритилади.</p>}
        </FormModal>
      )}
    </div>
  );
}
