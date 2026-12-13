import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { api, useApi, qs, CUR_YEAR, fmtNum } from '../api.js';

/* ---------- маълумот ҳуклари ---------- */
export const useRegions = () => useApi('/regions', []).data || [];
export const useDistricts = (regionId) => {
  const d = useApi(regionId ? `/districts?region_id=${regionId}` : null, []).data;
  return (regionId && d) || [];
};
export const useBreeds = (species) => useApi(`/breeds${qs({ species })}`, []).data || [];
export const opts = (rows, label = 'name', value = 'id') => rows.map((r) => ({ value: r[value], label: typeof label === 'function' ? label(r) : r[label] }));

/* ---------- Modal ---------- */
export function Modal({ title, onClose, children, width = 720 }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    document.body.classList.add('modal-open');
    return () => {
      window.removeEventListener('keydown', h);
      document.body.classList.remove('modal-open');
    };
  }, [onClose]);
  // Ташқарига тегилганда ёпилмайди — киритилган маълумот йўқолмаслиги учун
  return (
    <div className="modal-back">
      <div className="modal" style={{ maxWidth: width }} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} title="Ёпиш" aria-label="Ёпиш">×</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Расм ---------- */
export function PhotoInput({ value, onChange }) {
  const onFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        const max = 900;
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        onChange(c.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };
  return (
    <div className="photo-input">
      {value ? <img src={value} alt="" /> : <div className="photo-empty">расм йўқ</div>}
      <div className="photo-actions">
        <label className="btn btn-sm">
          Танлаш
          <input type="file" accept="image/*" hidden onChange={onFile} />
        </label>
        {value && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange(null)}>
            Ўчириш
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- Форма майдони ---------- */
function OptionsSelect({ options, value, onChange, ...rest }) {
  return (
    <select {...rest} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">— танланг —</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
export function RegionSelect(p) {
  return <OptionsSelect {...p} options={opts(useRegions())} />;
}
export function DistrictSelect({ regionId, ...p }) {
  return <OptionsSelect {...p} options={opts(useDistricts(regionId))} />;
}
export function BreedSelect({ species, ...p }) {
  return <OptionsSelect {...p} options={opts(useBreeds(species), 'name_cyr')} />;
}

export function Field({ f, value, onChange, all = {} }) {
  if (f.type === 'spacer') return <div className="field" />;
  const set = (v) => onChange(f.name, v);
  const common = { id: f.name, name: f.name, required: f.required, disabled: f.disabled, placeholder: f.placeholder, pattern: f.pattern, inputMode: f.inputMode };
  let input;
  switch (f.type) {
    case 'region':
      input = (
        <RegionSelect
          {...common}
          value={value}
          onChange={(v) => {
            set(v);
            onChange(f.districtKey || 'district_id', '');
          }}
        />
      );
      break;
    case 'district':
      input = <DistrictSelect {...common} regionId={all[f.regionKey || 'region_id']} value={value} onChange={set} />;
      break;
    case 'breed':
      input = <BreedSelect {...common} species={all[f.speciesKey || 'species']} value={value} onChange={set} />;
      break;
    case 'select': {
      const options = (f.options || []).map((o) => (typeof o === 'object' ? o : { value: o, label: o }));
      input = (
        <select {...common} value={value ?? ''} onChange={(e) => set(e.target.value)}>
          <option value="">— танланг —</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
      break;
    }
    case 'textarea':
      input = <textarea {...common} rows={f.rows || 3} value={value ?? ''} onChange={(e) => set(e.target.value)} />;
      break;
    case 'photo':
      input = <PhotoInput value={value} onChange={set} />;
      break;
    case 'number':
      input = <input {...common} type="number" step={f.step || 'any'} min={f.min} value={value ?? ''} onChange={(e) => set(e.target.value)} />;
      break;
    case 'date':
      input = <input {...common} type="date" value={value ? String(value).slice(0, 10) : ''} onChange={(e) => set(e.target.value)} />;
      break;
    case 'datalist':
      input = (
        <>
          <input {...common} list={f.name + '-list'} value={value ?? ''} onChange={(e) => set(e.target.value)} />
          <datalist id={f.name + '-list'}>
            {(f.options || []).map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </>
      );
      break;
    default:
      input = (
        <input {...common} type={f.type === 'password' ? 'password' : 'text'} autoComplete={f.type === 'password' ? 'new-password' : undefined} value={value ?? ''} onChange={(e) => set(e.target.value)} />
      );
  }
  return (
    <div className={'field' + (f.span ? ` span-${f.span}` : '')}>
      <label htmlFor={f.name}>
        {f.label}
        {f.required && <span className="req">*</span>}
      </label>
      {input}
      {f.hint && <small className="hint">{f.hint}</small>}
    </div>
  );
}

export function FormGrid({ fields, value, onChange, cols = 2 }) {
  return (
    <div className={`form-grid cols-${cols}`}>
      {fields.filter(Boolean).map((f) => (
        <Field key={f.name} f={f} value={value[f.name]} onChange={onChange} all={value} />
      ))}
    </div>
  );
}

/**
 * Умумий форма-модал: майдонлар + сақлаш/чиқиш.
 * fields: массив ёки (state) => массив
 * children: (state, set) => қўшимча JSX
 */
export function FormModal({ title, fields, initial = {}, onSave, onClose, children, width, cols = 2 }) {
  const [state, setState] = useState(initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const errRef = useRef(null);
  const set = (name, v) => (setDirty(true), setState((s) => ({ ...s, [name]: v })));
  const setMany = (obj) => (setDirty(true), setState((s) => ({ ...s, ...obj })));
  const list = typeof fields === 'function' ? fields(state, setMany) : fields || [];

  useEffect(() => {
    if (error) errRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  const close = () => {
    if (dirty && !saving && !window.confirm('Киритилган маълумотлар сақланмайди. Чиқасизми?')) return;
    onClose(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await onSave(state);
      toast('Сақланди ✔');
      onClose(true, res);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  // Браузер «мажбурий майдон» хатосини кўрсатганда — ўша майдонга скролл
  const lastInvalid = useRef(0);
  const onInvalid = (e) => {
    // фақат биринчи хато майдонни кўрсатамиз
    if (Date.now() - lastInvalid.current < 300) return;
    lastInvalid.current = Date.now();
    const label = e.target.closest('.field')?.querySelector('label')?.textContent?.replace('*', '') || '';
    const v = e.target.validity;
    setError(v.valueMissing ? `«${label}» майдонини тўлдиринг` : `«${label}» нотўғри киритилган`);
  };

  return (
    <Modal title={title} onClose={close} width={width}>
      <form onSubmit={submit} onInvalidCapture={onInvalid} noValidate={false}>
        {error && (
          <div className="alert" ref={errRef}>
            {error}
          </div>
        )}
        <FormGrid fields={list} value={state} onChange={set} cols={cols} />
        {children && children(state, set, setMany)}
        <div className="form-actions">
          <button className="btn btn-primary" disabled={saving}>
            {saving ? 'Сақланмоқда…' : 'Сақлаш'}
          </button>
          <button type="button" className="btn" onClick={close}>
            Чиқиш
          </button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Хабарнома (toast) ---------- */
export function toast(text, tone = 'ok') {
  window.dispatchEvent(new CustomEvent('toast', { detail: { text, tone, id: Date.now() + Math.random() } }));
}
export function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const h = (e) => {
      const t = e.detail;
      setItems((s) => [...s, t]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), 2600);
    };
    window.addEventListener('toast', h);
    return () => window.removeEventListener('toast', h);
  }, []);
  return (
    <div className="toaster">
      {items.map((t) => (
        <div key={t.id} className={'toast ' + t.tone}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

/* ---------- Жадвал ---------- */
export function Table({ columns, rows, onRowClick, totals, empty = 'Маълумот йўқ', loading, numbered = true, skeleton = 0, activeId }) {
  const cols = numbered ? [{ key: '__n', label: '№', render: (_r, i) => i + 1, align: 'center', width: 40 }, ...columns] : columns;
  const hasGroups = cols.some((c) => c.group);
  const headRow1 = [];
  const headRow2 = [];
  if (hasGroups) {
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c.group) {
        headRow1.push(<th key={c.key} rowSpan={2} style={{ width: c.width }}>{c.label}</th>);
        continue;
      }
      let span = 1;
      while (i + span < cols.length && cols[i + span].group === c.group) span++;
      headRow1.push(<th key={'g' + i} colSpan={span}>{c.group}</th>);
      for (let j = i; j < i + span; j++) headRow2.push(<th key={cols[j].key}>{cols[j].label}</th>);
      i += span - 1;
    }
  }
  const cell = (c, r, i) => (c.render ? c.render(r, i) : r[c.key]);
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          {hasGroups ? (
            <>
              <tr>{headRow1}</tr>
              <tr>{headRow2}</tr>
            </>
          ) : (
            <tr>
              {cols.map((c) => (
                <th key={c.key} style={{ width: c.width }}>{c.label}</th>
              ))}
            </tr>
          )}
        </thead>
        <tbody>
          {loading &&
            Array.from({ length: skeleton }, (_, i) => (
              <tr key={'s' + i} className="skeleton">
                {cols.map((c) => (
                  <td key={c.key}>
                    <span />
                  </td>
                ))}
              </tr>
            ))}
          {loading && !skeleton && (
            <tr>
              <td colSpan={cols.length} className="muted center">Юкланмоқда…</td>
            </tr>
          )}
          {!loading && !rows?.length && (
            <tr>
              <td colSpan={cols.length} className="muted center">{empty}</td>
            </tr>
          )}
          {!loading &&
            rows?.map((r, i) => (
              <tr key={r.id ?? i} style={{ '--i': Math.min(i, 20) }} className={(onRowClick ? 'clickable' : '') + (activeId && activeId === r.id ? ' picked' : '')} onClick={onRowClick ? () => onRowClick(r) : undefined}>
                {cols.map((c) => (
                  <td key={c.key} className={c.align ? 'al-' + c.align : c.num ? 'al-right' : ''}>
                    {cell(c, r, i)}
                  </td>
                ))}
              </tr>
            ))}
        </tbody>
        {totals && !loading && rows?.length > 0 && (
          <tfoot>
            <tr>
              {cols.map((c, idx) => (
                <td key={c.key} className={c.num ? 'al-right' : ''}>
                  {idx === (numbered ? 1 : 0) ? 'Жами' : c.num ? (c.fmt || fmtNum)(rows.reduce((s, r) => s + (Number(r[c.key]) || 0), 0)) : ''}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/* ---------- Табларга ---------- */
export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.key} className={'tab' + (value === t.key ? ' active' : '')} onClick={() => onChange(t.key)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, children }) {
  return (
    <div className="page-head">
      <h2>{title}</h2>
      <div className="page-actions">{children}</div>
    </div>
  );
}

export function YearSelect({ value, onChange }) {
  const years = [];
  for (let y = CUR_YEAR + 1; y >= CUR_YEAR - 5; y--) years.push(y);
  return (
    <select className="year-select" value={value} onChange={(e) => onChange(e.target.value)}>
      {years.map((y) => (
        <option key={y} value={y}>
          {y} йил
        </option>
      ))}
    </select>
  );
}

export function SearchBox({ value, onChange, placeholder = 'қидириш: паспорт рақами, ЖШШИР, Ф.И.Ш' }) {
  const [v, setV] = useState(value || '');
  useEffect(() => {
    const t = setTimeout(() => v !== (value || '') && onChange(v), 350);
    return () => clearTimeout(t);
  }, [v]); // eslint-disable-line
  return <input className="search" value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} />;
}

export function Badge({ children, tone }) {
  return <span className={'badge ' + (tone || '')}>{children}</span>;
}

export const statusTone = (s) =>
  ({ актив: 'green', 'бекор қилинган': 'red', 'бекор қилинди': 'red', етказилди: 'blue', ижобий: 'green', салбий: 'red', жараёнда: 'amber', туғилди: 'blue', боқувда: 'green', сотилган: 'blue', сўйилган: 'gray', бўғоз: 'green', 'қайта уруғлантириш': 'red', тасдиқ: 'green', рад: 'red' }[s] || '');

export const StatusBadge = ({ value }) => (value ? <Badge tone={statusTone(value)}>{value}</Badge> : null);

export async function confirmDelete(path, reload) {
  if (!window.confirm('Ҳақиқатан ҳам ўчирмоқчимисиз?')) return;
  try {
    await api(path, { method: 'DELETE' });
    toast('Ўчирилди');
    reload();
  } catch (e) {
    toast(e.message, 'err');
  }
}

/** Чорвадорни исм/тел/паспорт бўйича қидириб танлаш (ҳар қандай даражадан) */
export function FarmerPicker({ onPick, endpoint = '/farmers', placeholder = 'Чорвадорни қидириш: ФИШ, тел, паспорт…' }) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const { data, loading } = useApi(q.length >= 2 ? `${endpoint}${qs({ search: q })}` : null, []);
  const rows = q.length >= 2 ? (data || []).slice(0, 12) : [];
  return (
    <div className="picker" onBlur={() => setTimeout(() => setOpen(false), 150)}>
      <input
        className="search"
        value={text}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => (setText(e.target.value), setOpen(true))}
      />
      {open && q.length >= 2 && (
        <div className="picker-list">
          {loading && <div className="picker-item muted">Қидирилмоқда…</div>}
          {!loading && !rows.length && <div className="picker-item muted">Топилмади</div>}
          {!loading &&
            rows.map((f) => (
              <button type="button" key={f.id} className="picker-item" onMouseDown={(e) => e.preventDefault()} onClick={() => (setOpen(false), setText(''), onPick(f))}>
                <b>{f.full_name}</b>
                <small>{[f.region_name, f.district_name, f.mahalla, f.phone].filter(Boolean).join(' · ')}</small>
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

export function RowActions({ onEdit, onDelete, children }) {
  return (
    <span className="row-actions" onClick={(e) => e.stopPropagation()}>
      {children}
      {onEdit && (
        <button className="btn btn-xs" onClick={onEdit}>
          таҳрир
        </button>
      )}
      {onDelete && (
        <button className="btn btn-xs btn-danger" onClick={onDelete}>
          ўчир
        </button>
      )}
    </span>
  );
}

/* ---------- Иерархия: Республика → Вилоят → Туман ---------- */
export function useDrill() {
  const [sp, setSp] = useSearchParams();
  const region = sp.get('region') || '';
  const district = sp.get('district') || '';
  const year = sp.get('year') || String(CUR_YEAR);
  const go = (patch) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k);
    setSp(next);
  };
  return { region, district, year, go, sp };
}

export function Crumbs({ items }) {
  return (
    <div className="crumbs">
      {items.map((it, i) => (
        <span key={i}>
          {i > 0 && <span className="sep">›</span>}
          {it.onClick || it.to ? (
            it.to ? <Link to={it.to}>{it.label}</Link> : <a onClick={it.onClick}>{it.label}</a>
          ) : (
            <b>{it.label}</b>
          )}
        </span>
      ))}
    </div>
  );
}

/** Вилоят/туман номлари ва навигация "нон увоқлари" */
const geoNames = new Map(); // босилган қатор номи дарҳол сарлавҳада чиқиши учун
export function useGeoNames(region, district) {
  const r = useApi(region ? `/geo/region/${region}` : null).data;
  const d = useApi(district ? `/geo/district/${district}` : null).data;
  const pick = (kind, id, row) => (!id ? '' : String(row?.id) === String(id) ? row.name : geoNames.get(kind + id) || '');
  return { regionName: pick('r', region, r), districtName: pick('d', district, d) };
}

export function DrillCrumbs({ drill, base = [] }) {
  const { region, district, go } = drill;
  const { regionName, districtName } = useGeoNames(region, district);
  const items = [...base, { label: 'Республика', onClick: region ? () => go({ region: '', district: '' }) : null }];
  if (region) items.push({ label: regionName, onClick: district ? () => go({ district: '' }) : null });
  if (district) items.push({ label: districtName });
  return <Crumbs items={items} />;
}

/**
 * Республика / вилоят жамланма жадвали.
 * Туман танланганда children(drill) кўрсатилади.
 */
export function DrillReport({ endpoint, columns, title, extra = {}, children, actions, toolbar }) {
  const drill = useDrill();
  const { region, district, year, go } = drill;
  const { regionName, districtName } = useGeoNames(region, district);
  const path = district ? null : `/reports/${endpoint}${qs({ region_id: region, year, ...extra })}`;
  const { data, error, loadedPath } = useApi(path, []);
  const ready = loadedPath === path; // эски даража қаторларини янгисида кўрсатмаслик учун
  const level = district ? 'district' : region ? 'region' : 'resp';
  const heading = title({ level, regionName, districtName });

  // Кириш/чиқиш йўналиши: чуқурроқ кирилса — ўнгдан, орқага қайтилса — чапдан
  const depth = district ? 2 : region ? 1 : 0;
  const place = `${region}/${district}`;
  const prev = useRef({ depth, place, dir: '' });
  if (prev.current.place !== place) prev.current = { depth, place, dir: depth < prev.current.depth ? 'back' : 'fwd' };
  const dir = prev.current.dir;

  const [picked, setPicked] = useState(null);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    clearTimeout(timer.current);
    setPicked(null);
    if (prev.current.dir) window.scrollTo(0, 0);
  }, [place]);

  const open = (r) => {
    if (picked) return;
    geoNames.set((region ? 'd' : 'r') + r.id, r.name);
    const next = region ? { district: r.id } : { region: r.id };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return go(next);
    setPicked(r.id);
    timer.current = setTimeout(() => go(next), 220);
  };

  return (
    <div className="drill">
      <PageHeader title={heading}>
        {actions}
        <YearSelect value={year} onChange={(y) => go({ year: y })} />
      </PageHeader>
      <DrillCrumbs drill={drill} />
      {toolbar && <div className="toolbar">{toolbar}</div>}
      {error && <div className="alert">{error}</div>}
      {district ? (
        <div key={place} className={`drill-view ${dir}`}>
          {children(drill)}
        </div>
      ) : (
        <div key={place} className={`drill-view drill-rows ${dir}${picked ? ' leaving' : ''}`}>
        <Table
          loading={!ready}
          skeleton={region ? 12 : 14}
          activeId={picked}
          rows={ready && !error ? data : []}
          totals
          columns={[
            {
              key: 'name',
              label: region ? 'Туман / шаҳар' : 'Ҳудудлар',
              render: (r) => (
                <a className="link drill-link">
                  {r.name}
                  <span className="chev">›</span>
                </a>
              ),
            },
            ...columns,
          ]}
          onRowClick={open}
        />
        </div>
      )}
    </div>
  );
}

export function useOptionsMemo(rows, label, value) {
  return useMemo(() => opts(rows, label, value), [rows]); // eslint-disable-line
}
