import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, useApi, qs, scope, fmtDate, fmtNum, SPECIES, EDUCATION } from '../api.js';
import {
  DrillReport, PageLoading, Phone, Trash, InfoCard, Table, FormModal, RowActions, confirmDelete, SearchBox, Tabs, PageHeader, Crumbs, StatusBadge, RegionSelect, DistrictSelect, useDrill,
} from '../components/ui.jsx';
import { PASSPORT, PINFL, PHONE, LOCATION } from './Farmers.jsx';

export function InseminatorsPage() {
  const nav = useNavigate();
  const drill = useDrill();
  const [add, setAdd] = useState(null);
  return (
    <>
    {add && <InseminatorForm initial={add} onClose={(saved, row) => (setAdd(null), saved && row?.id && nav(`/inseminators/${row.id}`))} />}
    <DrillReport
      endpoint="inseminators"
      actions={
        // ёзув туманга қўшилади — тугма ҳам фақат туман ичида
        drill.district && (
          <button
            className="btn btn-primary"
            onClick={() => setAdd({ region_id: drill.region, district_id: drill.district, areas: [{ region_id: drill.region, district_id: drill.district }] })}
          >
            + Янги осеменатор қўшиш
          </button>
        )
      }
      title={({ level, regionName, districtName }) =>
        level === 'resp'
          ? 'Республика бўйича осеменатор ходимлари тўғрисида маълумотлар'
          : level === 'region'
          ? `${regionName} бўйича осеменатор ходимлари тўғрисида маълумотлар`
          : `${districtName} бўйича осеменатор ходимлари`
      }
      columns={[
        { key: 'count', label: 'сони', short: 'осеменатор', num: true },
        { key: 'service_count', label: 'хизмат сони', num: true },
        { key: 'svc_cattle', label: 'қорамол', short: 'қорамол', group: 'шундан', num: true },
        { key: 'svc_sheep', label: 'қўй', short: 'қўй', group: 'шундан', num: true },
        { key: 'svc_other', label: 'бошқа', short: 'бошқа', group: 'шундан', num: true },
      ]}
    >
      {(drill) => <InseminatorList drill={drill} />}
    </DrillReport>
    </>
  );
}

function InseminatorList({ drill }) {
  const nav = useNavigate();
  const [search, setSearch] = useState('');
  const { data, loading, reload } = useApi(`/inseminators${qs({ district_id: drill.district, year: drill.year, search })}`, []);
  const [edit, setEdit] = useState(null);
  return (
    <>
      <div className="toolbar">
        <SearchBox value={search} onChange={setSearch} />
      </div>
      <Table
        loading={loading}
        rows={data}
        onOpen={(r) => nav(`/inseminators/${r.id}`)}
        columns={[
          { key: 'district_name', label: 'Туман номи' },
          { key: 'full_name', label: 'ФИШ' },
          { key: 'phone', label: 'тел рақами' },
          { key: 'education', label: 'маълумоти' },
          { key: 'service_count', label: 'хизмат сони', num: true },
          { key: 'act', label: '', render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => confirmDelete(`/inseminators/${r.id}`, reload)} /> },
        ]}
      />
      {edit && <InseminatorForm initial={edit} onClose={(s) => (setEdit(null), s && reload())} />}
    </>
  );
}

export function InseminatorForm({ initial, onClose }) {
  return (
    <FormModal
      title="Янги маълумот қўшиш / таҳрирлаш"
      width={820}
      initial={{ areas: [], ...initial }}
      fields={[
        { name: 'full_name', label: 'Ф.И.Ш', required: true, span: 2 },
        { name: 'passport', label: 'паспорт серияси ва рақами', ...PASSPORT },
        { name: 'birth_date', label: 'туғилган санаси', type: 'date' },
        { name: 'pinfl', label: 'ЖШШИР', ...PINFL },
        { name: 'phone', label: 'телефон рақами', ...PHONE },
        { name: 'education', label: 'маълумоти', type: 'select', options: EDUCATION },
        { type: 'spacer', name: '_sp' },
        { name: 'region_id', label: 'савдо нуқтаси вилояти', type: 'region', required: true },
        { name: 'district_id', label: 'тумани', type: 'district', required: true },
        { name: 'address', label: 'савдо нуқтаси манзили' },
        { name: 'location', label: 'локацияси', ...LOCATION },
        { name: 'certificate', label: 'сертификат санаси ва рақами' },
        { name: 'photo', label: 'расми', type: 'photo' },
      ]}
      onSave={(s) => (s.id ? api(`/inseminators/${s.id}`, { method: 'PUT', body: s }) : api('/inseminators', { method: 'POST', body: s }))}
      onClose={onClose}
    >
      {(s, set) => <AreasEditor areas={s.areas || []} onChange={(a) => set('areas', a)} />}
    </FormModal>
  );
}

function AreasEditor({ areas, onChange }) {
  const upd = (i, patch) => onChange(areas.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  return (
    <fieldset className="sub-block">
      <legend>хизмат кўрсатиш манзиллари</legend>
      {areas.map((a, i) => (
        <div className="inline-row" key={i}>
          <RegionSelect value={a.region_id} onChange={(v) => upd(i, { region_id: v, district_id: '' })} />
          <DistrictSelect regionId={a.region_id} value={a.district_id} onChange={(v) => upd(i, { district_id: v })} />
          <button type="button" className="icon-del" title="Қаторни ўчириш" aria-label="Қаторни ўчириш" onClick={() => onChange(areas.filter((_, j) => j !== i))}>
            <Trash />
          </button>
        </div>
      ))}
      <button type="button" className="btn btn-sm" onClick={() => onChange([...areas, { region_id: '', district_id: '' }])}>
        + қўшиш
      </button>
    </fieldset>
  );
}

export function InseminatorDetail() {
  const { id } = useParams();
  const { data: ins, reload } = useApi(`/inseminators/${id}`);
  const [tab, setTab] = useState('services');
  const [edit, setEdit] = useState(false);
  if (!ins) return <PageLoading />;
  const back = `/inseminators?region=${ins.region_id || ''}&district=${ins.district_id || ''}`;
  return (
    <div>
      <PageHeader title={`${ins.region_name || ''} ${ins.district_name || ''}да фаолият кўрсатувчи осеменатор ${ins.full_name}`} short={ins.full_name}>
        {!scope() && <button className="btn" onClick={() => setEdit(true)}>Маълумотни таҳрирлаш</button>}
      </PageHeader>
      {!scope() && <Crumbs items={[{ label: 'Осеменаторлар', to: back }, { label: ins.full_name }]} />}
      <InfoCard data={ins}>
        {ins.photo && <img src={ins.photo} alt="" className="avatar-lg" />}
        <dl>
          <dt>Паспорт</dt><dd>{ins.passport}</dd>
          <dt>ЖШШИР</dt><dd>{ins.pinfl}</dd>
          <dt>Туғилган сана</dt><dd>{fmtDate(ins.birth_date)}</dd>
          <dt>Телефон</dt><dd><Phone value={ins.phone} /></dd>
          <dt>Маълумоти</dt><dd>{ins.education}</dd>
          <dt>Манзил</dt><dd>{ins.address}</dd>
          <dt>Сертификат</dt><dd>{ins.certificate}</dd>
          <dt>Хизмат ҳудудлари</dt>
          <dd>{(ins.areas || []).map((a) => [a.region_name, a.district_name].filter(Boolean).join(', ')).join('; ')}</dd>
        </dl>
      </InfoCard>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'services', label: 'Хизматлари' },
          { key: 'insem', label: 'Уруғлантириш бўйича хизматлар' },
        ]}
      />
      {tab === 'services' ? <Services insId={id} /> : <InsemServices insId={id} />}
      {edit && <InseminatorForm initial={ins} onClose={(s) => (setEdit(false), s && reload())} />}
    </div>
  );
}

function Services({ insId }) {
  const { data, loading, reload } = useApi(`/services?inseminator_id=${insId}`, []);
  const [edit, setEdit] = useState(null);
  return (
    <>
      <div className="toolbar">
        <button className="btn btn-primary" onClick={() => setEdit({ inseminator_id: insId, species: 'қорамол', status: 'актив' })}>
          + Янги хизмат қўшиш
        </button>
      </div>
      <Table
        loading={loading}
        rows={data}
        totals
        columns={[
          { key: 'species', label: 'тури', group: 'Чорва' },
          { key: 'breed_name', label: 'зоти', group: 'Чорва' },
          { key: 'price', label: 'баҳоси, сўм', render: (r) => fmtNum(r.price), align: 'right' },
          { key: 'service_date', label: 'санаси', group: 'маълумот', render: (r) => fmtDate(r.service_date) },
          { key: 'status', label: 'ҳолати', group: 'маълумот', render: (r) => <StatusBadge value={r.status} /> },
          { key: 'used_count', label: 'сони', group: 'хизмат', num: true },
          { key: 'used_sum', label: 'суммаси', group: 'хизмат', num: true },
          { key: 'act', label: '', render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => confirmDelete(`/services/${r.id}`, reload)} /> },
        ]}
      />
      {edit && (
        <FormModal
          title="Янги хизмат қўшиш / таҳрирлаш"
          initial={edit}
          fields={[
            { name: 'species', label: 'тури', type: 'select', options: SPECIES, required: true },
            { name: 'breed_id', label: 'зоти', type: 'breed' },
            { name: 'price', label: 'баҳоси, сўм', type: 'number', required: true },
            { name: 'status', label: 'ҳолати', type: 'select', options: ['актив', 'бекор қилинган'] },
            { name: 'service_date', label: 'санаси', type: 'date' },
            { name: 'info', label: 'қўшимча маълумот', type: 'textarea', span: 2 },
            { name: 'photo', label: 'чорва расми', type: 'photo' },
          ]}
          onSave={(s) => (s.id ? api(`/services/${s.id}`, { method: 'PUT', body: s }) : api('/services', { method: 'POST', body: s }))}
          onClose={(s) => (setEdit(null), s && reload())}
        />
      )}
    </>
  );
}

function InsemServices({ insId }) {
  const { data, loading } = useApi(`/inseminations?inseminator_id=${insId}`, []);
  return (
    <Table
      loading={loading}
      rows={data}
      totals
      columns={[
        { key: 'species', label: 'тури' },
        { key: 'semen_breed', label: 'зоти' },
        { key: 'tag_number', label: 'рақами' },
        { key: 'insem_date', label: 'санаси', render: (r) => fmtDate(r.insem_date) },
        { key: 'price', label: 'баҳоси, сўм', num: true },
        { key: 'result_status', label: 'натижаси', render: (r) => <StatusBadge value={r.result_status} /> },
        { key: 'farmer_name', label: 'чорвадор' },
      ]}
    />
  );
}
