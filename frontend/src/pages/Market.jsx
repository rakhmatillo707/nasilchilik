import { useState } from 'react';
import { api, area, useApi, qs, scope, session, fmtNum, fmtDate, SPECIES } from '../api.js';
import { Select, StatusBadge, PageLoading, Empty, PageHeader, FormModal, SearchBox, RegionSelect, DistrictSelect, placeFields, BreedSelect, confirmDelete, RowActions, useRowFx } from '../components/ui.jsx';
import { PHONE } from './Farmers.jsx';
import { isMobile } from '../components/popover.jsx';

const STATUS = ['актив', 'сотилди', 'ёпилган'];

/** Сақланган эълонни яшириб қўядиган фильтрларни бўшатади — янги ёзув доим кўриниб туради */
const showing = (f, row) => {
  const hides = (k, v) =>
    k === 'search' ? ![row.full_name, row.phone, row.info].some((t) => String(t || '').toLowerCase().includes(v.toLowerCase())) : String(row[k] ?? '') !== String(v);
  return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v && hides(k, v) ? '' : v]));
};

export default function MarketPage() {
  const [f, setF] = useState({ species: '', breed_id: '', region_id: '', district_id: '', status: '', search: '' });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const { data, loading, error, reload } = useApi(`/market${qs(f)}`, []);
  const [edit, setEdit] = useState(null);
  const fx = useRowFx(data, !loading);
  const me = scope();
  // бозор ҳаммага кўринади, ҳудуд менежери эса фақат ўз ҳудудидаги эълонни ўзгартиради
  const inMyArea = (m) => Object.entries(area() || {}).every(([k, v]) => m[k] === v);
  // чорвадор эълонни ўз номидан беради
  const owner = me ? { full_name: session.user?.full_name, phone: session.user?.phone } : {};

  return (
    <div>
      <PageHeader title="Маркетплейс — чорва савдоси">
        <button className="btn btn-primary" onClick={() => setEdit({ species: 'қорамол', status: 'актив', ...owner, region_id: f.region_id, district_id: f.district_id, ...area() })}>
          + Эълон қўшиш
        </button>
      </PageHeader>
      <div className="market">
        <details className="filters" open={!isMobile()}>
          <summary>Фильтр{Object.values(f).some(Boolean) ? ' •' : ''}</summary>
          <div className="filters-body">
          <label>тури</label>
          <Select empty="барчаси" options={SPECIES} value={f.species} onChange={(v) => setF((s) => ({ ...s, species: v, breed_id: '' }))} />
          <label>зоти</label>
          <BreedSelect empty="барчаси" species={f.species} value={f.breed_id} onChange={(v) => set('breed_id', v)} />
          <label>вилояти</label>
          <RegionSelect empty="барчаси" value={f.region_id} onChange={(v) => setF((s) => ({ ...s, region_id: v, district_id: '' }))} />
          <label>тумани</label>
          <DistrictSelect empty="барчаси" regionId={f.region_id} value={f.district_id} onChange={(v) => set('district_id', v)} />
          <label>ҳолати</label>
          <Select empty="барчаси" options={STATUS} value={f.status} onChange={(v) => set('status', v)} />
          <label>қидириш</label>
          <SearchBox value={f.search} onChange={(v) => set('search', v)} placeholder="ФИШ, тел, маълумот…" />
          </div>
        </details>
        <section className="cards">
          {loading && !data?.length && <PageLoading />}
          {error && <div className="alert">{error}</div>}
          {!loading && !error && !data?.length && <Empty>Эълонлар топилмади</Empty>}
          {data?.map((m, i) => (
            <div className={'card ' + (m.status === 'актив' ? '' : 'off ') + (fx[m.id] || '')} style={{ '--i': Math.min(i, 12) }} key={m.id}>
              <div className="card-img">
                {m.photo ? <img src={m.photo} alt="" /> : <span>расм йўқ</span>}
                <StatusBadge value={m.status} />
              </div>
              <div className="card-body">
                <div className="card-price">{m.price == null ? 'Келишилган нархда' : `${fmtNum(m.price)} сўм`}</div>
                <div className="card-title">
                  {m.species}
                  {m.breed_name ? ` — ${m.breed_name}` : ''}
                </div>
                <div className="muted small">{[m.region_name, m.district_name].filter(Boolean).join(', ')}</div>
                <div className="small">{m.info}</div>
                <div className="card-contact">
                  <b>{m.full_name}</b>
                  <a href={`tel:+${String(m.phone || '').replace(/\D/g, '')}`}>{m.phone}</a>
                </div>
                <div className="card-foot">
                  <span className="muted small">{fmtDate(m.created_at)}</span>
                  {(me ? m.farmer_id === me.id : inMyArea(m)) && <RowActions onEdit={() => setEdit(m)} onDelete={() => confirmDelete(`/market/${m.id}`, reload)} />}
                </div>
              </div>
            </div>
          ))}
        </section>
      </div>
      {edit && (
        <FormModal
          title="Эълон қўшиш / таҳрирлаш"
          initial={edit}
          fields={[
            { name: 'species', label: 'тури', type: 'select', options: SPECIES, required: true },
            { name: 'breed_id', label: 'зоти', type: 'breed' },
            ...placeFields({ label: 'вилояти' }, { label: 'тумани' }),
            { name: 'full_name', label: 'ФИШ', required: true },
            { name: 'phone', label: 'тел', required: true, ...PHONE },
            { name: 'price', label: 'баҳоси, сўм', type: 'number' },
            { name: 'status', label: 'ҳолати', type: 'select', options: STATUS, required: true },
            { name: 'info', label: 'қўшимча маълумот', type: 'textarea', span: 2 },
            { name: 'photo', label: 'расм', type: 'photo' },
          ]}
          onSave={(s) => (s.id ? api(`/market/${s.id}`, { method: 'PUT', body: s }) : api('/market', { method: 'POST', body: s }))}
          onClose={(s, row) => (setEdit(null), s && (row && setF((x) => showing(x, row)), reload()))}
        />
      )}
    </div>
  );
}
