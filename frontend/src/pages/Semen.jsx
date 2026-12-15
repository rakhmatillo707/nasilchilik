import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, area, useApi, qs, scope, fmtDate, fmtNum, today, CUR_YEAR, SPECIES } from '../api.js';
import {
  NumInput,
  DrillReport, PageLoading, Select, Trash, ask, Table, FormModal, RowActions, confirmDelete, PageHeader, Crumbs, StatusBadge, Tabs, YearSelect, FormGrid, RegionSelect, BreedSelect, FarmerPicker,
} from '../components/ui.jsx';

export function SemenPage() {
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'ledger';
  return (
    <div>
      <Tabs
        value={tab}
        onChange={(t) => setSp(t === 'ledger' ? {} : { tab: t })}
        tabs={[
          { key: 'ledger', label: 'Уруғ ҳисоби' },
          { key: 'orders', label: 'Буюртма' },
        ]}
      />
      {tab === 'ledger' ? <SemenDrill /> : <AllOrders />}
    </div>
  );
}

function SemenDrill() {
  const nav = useNavigate();
  return (
    <DrillReport
      endpoint="semen"
      lead={false}
      toolbar={<FarmerPicker endpoint="/inseminators" placeholder="Осеменаторни қидириш: ФИШ, тел, паспорт…" onPick={(i) => nav(`/semen/inseminator/${i.id}`)} />}
      title={({ level, regionName, districtName }) =>
        level === 'resp' ? 'Республика бўйича уруғ ҳисоби' : level === 'region' ? `${regionName} бўйича уруғ ҳисоби` : `${districtName} бўйича уруғ ҳисоби`
      }
      columns={[
        { key: 'start_staff', minor: true, label: 'ходим сони', group: 'йил бошида', num: true },
        { key: 'start_qty', label: 'уруғ сони', short: 'йил бошида', group: 'йил бошида', num: true },
        { key: 'bought_staff', minor: true, label: 'ходим сони', group: 'сотиб олинди', num: true },
        { key: 'bought', label: 'уруғ сони', short: 'сотиб олинди', group: 'сотиб олинди', num: true },
        { key: 'used_staff', minor: true, label: 'ходим сони', group: 'уруғлантирилди', num: true },
        { key: 'used', label: 'уруғ сони', short: 'уруғлантирилди', group: 'уруғлантирилди', num: true },
        { key: 'end_staff', minor: true, label: 'ходим сони', group: 'йил охирига', num: true },
        { key: 'end_qty', label: 'уруғ сони', short: 'йил охирига', group: 'йил охирига', num: true },
      ]}
    >
      {(drill) => <DistrictInseminators drill={drill} />}
    </DrillReport>
  );
}

function DistrictInseminators({ drill }) {
  const nav = useNavigate();
  const { data, loading } = useApi(`/reports/semen/inseminators${qs({ district_id: drill.district, year: drill.year })}`, []);
  return (
    <Table
      loading={loading}
      rows={data}
      totals
      onOpen={(r) => nav(`/semen/inseminator/${r.id}?year=${drill.year}`)}
      columns={[
        { key: 'district_name', label: 'Туман номи' },
        { key: 'full_name', label: 'осеменатор' },
        { key: 'phone', label: 'тел рақами' },
        { key: 'start_qty', label: 'йил бошига', num: true },
        { key: 'bought', label: 'сотиб олди', num: true },
        { key: 'used', label: 'уруғлашга', num: true },
        { key: 'balance', label: 'қолдиқ', num: true },
      ]}
    />
  );
}

const orderColumns = (withIns) => [
  ...(withIns
    ? [
        { key: 'region_name', label: 'вилояти', group: 'Осеменатор' },
        { key: 'district_name', label: 'тумани', group: 'Осеменатор' },
        { key: 'inseminator_name', label: 'Ф.И.Ш', group: 'Осеменатор' },
        { key: 'inseminator_phone', label: 'тел. рақами', group: 'Осеменатор' },
      ]
    : []),
  { key: 'order_date', label: 'санаси', group: 'буюртма', render: (r) => fmtDate(r.order_date) },
  { key: 'qty', label: 'сони', group: 'буюртма', num: true },
  { key: 'total', label: 'суммаси', group: 'буюртма', num: true },
  { key: 'status', label: 'ҳолати', group: 'буюртма', render: (r) => <StatusBadge value={r.status} /> },
  { key: 'delivered_date', label: 'санаси', group: 'етказилган', render: (r) => fmtDate(r.delivered_date) },
  { key: 'delivered_qty', label: 'сони', group: 'етказилган', num: true },
  { key: 'delivered_sum', label: 'суммаси', group: 'етказилган', num: true },
];

function AllOrders() {
  const nav = useNavigate();
  const [region, setRegion] = useState('');
  const [status, setStatus] = useState('');
  const [year, setYear] = useState(String(CUR_YEAR));
  const { data, loading } = useApi(`/orders${qs({ region_id: region, status, year })}`, []);
  return (
    <div>
      <PageHeader title={area() ? 'Уруғ учун буюртмалар' : 'Республика бўйича уруғ учун буюртмалар'}>
        <YearSelect value={year} onChange={setYear} />
      </PageHeader>
      <div className="toolbar">
        {!area() && <RegionSelect empty="барча вилоятлар" value={region} onChange={setRegion} />}
        <Select empty="барча ҳолатлар" options={['актив', 'етказилди', 'бекор қилинди']} value={status} onChange={setStatus} />
      </div>
      <Table loading={loading} rows={data} totals columns={orderColumns(true)} onOpen={(r) => nav(`/semen/inseminator/${r.inseminator_id}?tab=orders`)} />
    </div>
  );
}

export function SemenInseminator() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') || 'ledger';
  const year = sp.get('year') || String(CUR_YEAR);
  const { data: ins } = useApi(`/inseminators/${id}`);
  if (!ins) return <PageLoading />;
  return (
    <div>
      <PageHeader title={`${ins.region_name || ''} ${ins.district_name || ''}да фаолият кўрсатувчи осеменатор ${ins.full_name} бўйича ${tab === 'ledger' ? 'уруғ ҳисоби' : 'уруғ буюртмалари'}`} short={ins.full_name}>
        {tab === 'ledger' && <YearSelect value={year} onChange={(y) => setSp({ tab, year: y })} />}
      </PageHeader>
      {!scope() && <Crumbs items={[{ label: 'Уруғ ҳисоби', to: `/semen?region=${ins.region_id || ''}&district=${ins.district_id || ''}&year=${year}` }, { label: ins.full_name }]} />}
      <Tabs
        value={tab}
        onChange={(t) => setSp({ tab: t, year })}
        tabs={[
          { key: 'ledger', label: 'Уруғ ҳисоби' },
          { key: 'orders', label: 'Буюртма' },
        ]}
      />
      {tab === 'ledger' ? <Ledger insId={id} year={year} /> : <Orders insId={id} />}
    </div>
  );
}

function Ledger({ insId, year }) {
  const { data, loading, reload } = useApi(`/semen-transactions?inseminator_id=${insId}`, []);
  const [batch, setBatch] = useState(null);
  const [manual, setManual] = useState(null);
  const all = data || [];
  const opening = all.filter((t) => Number(t.tx_date.slice(0, 4)) < Number(year)).reduce((s, t) => s + (t.tx_type === 'кирим' ? t.qty : -t.qty), 0);
  const rows = all.filter((t) => t.tx_date.slice(0, 4) === String(year));
  let bal = opening;
  const withBal = rows.map((t) => ({ ...t, balance: (bal += t.tx_type === 'кирим' ? t.qty : -t.qty) }));
  const editRow = async (t) => {
    if (t.batch_id) setBatch(await api(`/semen-batches/${t.batch_id}`));
    else if (t.insemination_id) ask({ title: 'Автоматик ёзув', text: 'Бу ёзув уруғлантириш маълумотидан яратилган. Уни «Уруғлантириш» бўлимидан ўзгартиринг.', cancel: null });
    else setManual(t);
  };
  return (
    <>
      <div className="toolbar">
        <span className="pill">йил бошига қолдиқ: <b>{fmtNum(opening)}</b></span>
        <span className="pill">йил охирига қолдиқ: <b>{fmtNum(bal)}</b></span>
        <span className="grow" />
        <button className="btn btn-primary" onClick={() => setBatch({ inseminator_id: Number(insId), batch_date: today(), species: 'қорамол', pedigree: {} })}>
          + Уруғ кирими (сотиб олиш)
        </button>
        <button className="btn add" onClick={() => setManual({ inseminator_id: Number(insId), tx_date: today(), tx_type: 'чиқим', qty: 1 })}>
          + Чиқим
        </button>
      </div>
      <Table
        loading={loading}
        rows={withBal}
        columns={[
          { key: 'tx_date', label: 'сана', render: (r) => fmtDate(r.tx_date) },
          { key: 'tx_type', label: 'тури', render: (r) => <span className={r.tx_type === 'кирим' ? 'txt-green' : 'txt-red'}>{r.tx_type}</span> },
          { key: 'description', label: 'мазмуни' },
          { key: 'qty', label: 'сони', num: true },
          { key: 'price', label: 'нархи', num: true },
          { key: 'amount', label: 'сумма', num: true },
          { key: 'balance', label: 'қолдиқ', num: true },
          {
            key: 'act',
            label: '',
            render: (r) => (
              <RowActions
                onEdit={() => editRow(r)}
                onDelete={r.insemination_id ? null : () => confirmDelete(r.batch_id ? `/semen-batches/${r.batch_id}` : `/semen-transactions/${r.id}`, reload)}
              />
            ),
          },
        ]}
      />
      {batch && <BatchForm initial={batch} onClose={(s) => (setBatch(null), s && reload())} />}
      {manual && (
        <FormModal
          title="Уруғ ҳаракати"
          initial={manual}
          fields={[
            { name: 'tx_date', label: 'санаси', type: 'date', required: true },
            { name: 'tx_type', label: 'тури', type: 'select', options: ['кирим', 'чиқим'], required: true },
            { name: 'qty', label: 'сони', type: 'number', int: true, required: true },
            { name: 'price', label: 'нархи', type: 'number' },
            { name: 'description', label: 'мазмуни', type: 'textarea', span: 2 },
          ]}
          onSave={(s) => (s.id ? api(`/semen-transactions/${s.id}`, { method: 'PUT', body: s }) : api('/semen-transactions', { method: 'POST', body: s }))}
          onClose={(s) => (setManual(null), s && reload())}
        />
      )}
    </>
  );
}

function PedigreeBlock({ title, value = {}, onChange }) {
  return (
    <fieldset className="sub-block">
      <legend>{title}</legend>
      <FormGrid
        cols={5}
        value={value}
        onChange={(k, v) => onChange({ ...value, [k]: v })}
        fields={[
          { name: 'nickname', label: 'лақаби' },
          { name: 'number', label: 'рақами' },
          { name: 'milk', label: 'сут, л', type: 'number' },
          { name: 'fat', label: 'ёғ, %', type: 'number' },
          { name: 'protein', label: 'оқсил, %', type: 'number' },
        ]}
      />
    </fieldset>
  );
}

function BatchForm({ initial, onClose }) {
  return (
    <FormModal
      title="Янги маълумот қўшиш / таҳрирлаш — уруғ кирими"
      width={960}
      cols={3}
      initial={{ pedigree: {}, ...initial }}
      fields={[
        { name: 'batch_date', label: 'санаси', type: 'date', required: true },
        { name: 'qty', label: 'уруғ сони', type: 'number', int: true, required: true },
        { name: 'supplier', label: 'кимдан сотиб олинди' },
        { name: 'price', label: 'бир дона нархи, сўм', type: 'number' },
        { name: 'species', label: 'тури', type: 'select', options: SPECIES },
        { name: 'breed_id', label: 'зоти', type: 'breed' },
        { name: 'bull_nickname', label: 'лақаби' },
        { name: 'bull_number', label: 'рақами' },
        { name: 'bull_birth_year', label: 'туғилган йили', type: 'year' },
        { name: 'country', label: 'давлати' },
      ]}
      onSave={(s) => (s.id ? api(`/semen-batches/${s.id}`, { method: 'PUT', body: s }) : api('/semen-batches', { method: 'POST', body: s }))}
      onClose={onClose}
    >
      {(s, set) => {
        const p = s.pedigree || {};
        const setP = (k, v) => set('pedigree', { ...p, [k]: v });
        return (
          <>
            <PedigreeBlock title="Онаси ҳақида маълумот" value={p.mother} onChange={(v) => setP('mother', v)} />
            <PedigreeBlock title="Отасининг онаси ҳақида маълумот" value={p.father_mother} onChange={(v) => setP('father_mother', v)} />
            <PedigreeBlock title="Онасининг онаси ҳақида маълумот" value={p.mother_mother} onChange={(v) => setP('mother_mother', v)} />
          </>
        );
      }}
    </FormModal>
  );
}

function Orders({ insId }) {
  const { data, loading, reload } = useApi(`/orders?inseminator_id=${insId}`, []);
  const [edit, setEdit] = useState(null);
  return (
    <>
      <div className="toolbar">
        <button className="btn btn-primary" onClick={() => setEdit({ inseminator_id: Number(insId), order_date: today(), status: 'актив', items: [{ species: 'қорамол', qty: '', price: '' }] })}>
          + Янги буюртма қўшиш
        </button>
      </div>
      <Table
        loading={loading}
        rows={data}
        totals
        columns={[
          ...orderColumns(false),
          { key: 'act', label: '', render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => confirmDelete(`/orders/${r.id}`, reload)} /> },
        ]}
      />
      {edit && (
        <FormModal
          title="Янги маълумот қўшиш / таҳрирлаш — буюртма"
          width={860}
          cols={3}
          initial={edit}
          fields={(s) => [
            { name: 'order_date', label: 'санаси', type: 'date', required: true },
            { name: 'status', label: 'ҳолати', type: 'select', options: ['актив', 'етказилди', 'бекор қилинди'] },
            { type: 'spacer', name: '_sp' },
            s.status === 'етказилди' && { name: 'delivered_date', label: 'етказилган санаси', type: 'date' },
            s.status === 'етказилди' && { name: 'delivered_qty', label: 'етказилган сони', type: 'number', int: true },
            s.status === 'етказилди' && { name: 'delivered_sum', label: 'етказилган суммаси', type: 'number' },
          ]}
          onSave={(s) => (s.id ? api(`/orders/${s.id}`, { method: 'PUT', body: s }) : api('/orders', { method: 'POST', body: s }))}
          onClose={(s) => (setEdit(null), s && reload())}
        >
          {(s, set) => <OrderItems items={s.items || []} onChange={(v) => set('items', v)} />}
        </FormModal>
      )}
    </>
  );
}

function OrderItems({ items, onChange }) {
  const upd = (i, patch) => onChange(items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const total = items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
  return (
    <fieldset className="sub-block">
      <legend>буюртма таркиби</legend>
      <table className="table compact edit">
        <thead>
          <tr>
            <th>тури</th>
            <th>зоти</th>
            <th>сони</th>
            <th>баҳоси</th>
            <th>суммаси</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((it, i) => (
            <tr key={i}>
              <td data-label="тури">
                <Select required options={SPECIES} value={it.species} onChange={(v) => upd(i, { species: v, breed_id: '' })} />
              </td>
              <td data-label="зоти">
                <BreedSelect species={it.species} value={it.breed_id} onChange={(v) => upd(i, { breed_id: v })} />
              </td>
              <td data-label="сони">
                <NumInput int value={it.qty} onChange={(v) => upd(i, { qty: v })} />
              </td>
              <td data-label="баҳоси">
                <NumInput value={it.price} onChange={(v) => upd(i, { price: v })} />
              </td>
              <td data-label="суммаси" className="al-right">{fmtNum((Number(it.qty) || 0) * (Number(it.price) || 0))}</td>
              <td className="c-del">
                <button type="button" className="icon-del" title="Қаторни ўчириш" aria-label="Қаторни ўчириш" onClick={() => onChange(items.filter((_, j) => j !== i))}>
                  <Trash />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={4}>
              <button type="button" className="btn btn-xs" onClick={() => onChange([...items, { species: 'қорамол' }])}>
                + қатор қўшиш
              </button>
            </td>
            <td className="al-right">
              <b>{fmtNum(total)}</b>
            </td>
            <td></td>
          </tr>
        </tfoot>
      </table>
    </fieldset>
  );
}
