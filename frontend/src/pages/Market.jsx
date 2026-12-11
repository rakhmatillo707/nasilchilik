import { useState } from 'react';
import { api, useApi, qs, fmtNum, fmtDate, SPECIES } from '../api.js';
import { PageHeader, FormModal, SearchBox, RegionSelect, DistrictSelect, BreedSelect, confirmDelete } from '../components/ui.jsx';

export default function MarketPage() {
  const [f, setF] = useState({ species: '', breed_id: '', region_id: '', district_id: '', search: '' });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const { data, loading, reload } = useApi(`/market${qs({ ...f, status: 'актив' })}`, []);
  const [edit, setEdit] = useState(null);

  return (
    <div>
      <PageHeader title="Маркетплейс — чорва савдоси">
        <button className="btn btn-primary" onClick={() => setEdit({ species: 'қорамол', status: 'актив', region_id: f.region_id, district_id: f.district_id })}>
          + Эълон қўшиш
        </button>
      </PageHeader>
      <div className="market">
        <details className="filters" open={window.innerWidth > 900}>
          <summary>Фильтр{[f.species, f.region_id, f.search].filter(Boolean).length ? ' •' : ''}</summary>
          <div className="filters-body">
          <label>тури</label>
          <select value={f.species} onChange={(e) => setF((s) => ({ ...s, species: e.target.value, breed_id: '' }))}>
            <option value="">барчаси</option>
            {SPECIES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <label>зоти</label>
          <BreedSelect species={f.species} value={f.breed_id} onChange={(v) => set('breed_id', v)} />
          <label>вилояти</label>
          <RegionSelect value={f.region_id} onChange={(v) => setF((s) => ({ ...s, region_id: v, district_id: '' }))} />
          <label>тумани</label>
          <DistrictSelect regionId={f.region_id} value={f.district_id} onChange={(v) => set('district_id', v)} />
          <label>қидириш</label>
          <SearchBox value={f.search} onChange={(v) => set('search', v)} placeholder="ФИШ, тел, маълумот…" />
          </div>
        </details>
        <section className="cards">
          {loading && <div className="muted">Юкланмоқда…</div>}
          {!loading && !data?.length && <div className="muted">Эълонлар топилмади</div>}
          {data?.map((m) => (
            <div className="card" key={m.id}>
              <div className="card-img">{m.photo ? <img src={m.photo} alt="" /> : <span>расм йўқ</span>}</div>
              <div className="card-body">
                <div className="card-price">{fmtNum(m.price)} сўм</div>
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
                  <span>
                    <button className="btn btn-xs" onClick={() => setEdit(m)}>таҳрир</button>
                    <button className="btn btn-xs btn-danger" onClick={() => confirmDelete(`/market/${m.id}`, reload)}>ўчир</button>
                  </span>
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
            { name: 'region_id', label: 'вилояти', type: 'region' },
            { name: 'district_id', label: 'тумани', type: 'district' },
            { name: 'full_name', label: 'ФИШ', required: true },
            { name: 'phone', label: 'тел', required: true },
            { name: 'price', label: 'баҳоси, сўм', type: 'number' },
            { name: 'status', label: 'ҳолати', type: 'select', options: ['актив', 'сотилди', 'ёпилган'] },
            { name: 'info', label: 'қўшимча маълумот', type: 'textarea', span: 2 },
            { name: 'photo', label: 'расм', type: 'photo' },
          ]}
          onSave={(s) => (s.id ? api(`/market/${s.id}`, { method: 'PUT', body: s }) : api('/market', { method: 'POST', body: s }))}
          onClose={(s) => (setEdit(null), s && reload())}
        />
      )}
    </div>
  );
}
