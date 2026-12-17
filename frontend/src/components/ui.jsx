import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { api, area, useApi, qs, canDo, CUR_YEAR, fmtNum } from '../api.js';
import { DateInput, YearInput, YearSelect } from './date.jsx';
import { Select, Combo } from './select.jsx';
import { PhotoInput, Trash } from './photo.jsx';
import { ask } from './dialog.jsx';
import { Glyph, Sheet, useMobile } from './mobile.jsx';
export { DateInput, YearSelect, Select, Trash, ask };

/* ---------- маълумот ҳуклари ---------- */
export const useRegions = () => useApi('/regions', []).data || [];
export const useDistricts = (regionId) => {
  const d = useApi(regionId ? `/districts?region_id=${regionId}` : null, []).data;
  return (regionId && d) || [];
};
export const useBreeds = (species) => useApi(`/breeds${qs({ species })}`, []).data || [];
export const activeBreeds = (rows, chosen) => rows.filter((b) => b.status !== 'нофаол' || String(b.id) === String(chosen ?? ''));
export const opts = (rows, label = 'name', value = 'id') => rows.map((r) => ({ value: r[value], label: typeof label === 'function' ? label(r) : r[label] }));

/* ---------- Эффектлар ---------- */
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, calm() ? 0 : ms));

const saved = { at: 0, id: null, created: false }; // охирги сақланган ёзув
let lastClick = null; // ўчириш тугмаси қайси қатор/карточкада босилганини билиш учун
document.addEventListener('click', (e) => (lastClick = e.target), true);

/**
 * Сақлашдан кейин янгиланган рўйхатда қайси қатор янги/ўзгарганини топади.
 * Қайтаради: { [id]: 'row-new' | 'row-upd' }
 * fresh — рўйхат энди очилган бўлса ҳам янги ёзувни белгилаш (масалан, қўшилгандан сўнг очилган саҳифа)
 */
export function useRowFx(rows, ready, fresh = false) {
  const prev = useRef(null);
  const [fx, setFx] = useState({});
  useLayoutEffect(() => {
    if (!ready || !rows) return;
    const old = prev.current;
    prev.current = rows;
    if (Date.now() - saved.at > 4000 || (!old && !fresh)) return;
    const before = new Map((old || []).map((r) => [r.id, r]));
    const added = rows.filter((r) => r.id != null && !before.has(r.id) && (old || r.id === saved.id));
    const next = {};
    const mine = added.filter((r) => r.id === saved.id); // фильтр ўзгарганда чиққан бошқа ёзувлар «янги» эмас
    if (saved.created) for (const r of mine.length ? mine : added) next[r.id] = 'row-new';
    if (!Object.keys(next).length && old) {
      const changed = rows.filter((r) => before.has(r.id) && JSON.stringify(before.get(r.id)) !== JSON.stringify(r));
      const own = changed.filter((r) => r.id === saved.id);
      for (const r of own.length ? own : changed) next[r.id] = 'row-upd';
    }
    if (!Object.keys(next).length) return;
    saved.at = 0;
    setFx(next);
  }, [rows, ready]); // eslint-disable-line
  useEffect(() => {
    if (!Object.keys(fx).length) return;
    // янги ёзув экрандан ташқарида бўлса — унга олиб борамиз
    const el = document.querySelector('.row-new, .row-upd');
    const box = el?.getBoundingClientRect();
    if (box && (box.top < 60 || box.bottom > window.innerHeight - 20)) el.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    const t = setTimeout(() => setFx({}), 2600);
    return () => clearTimeout(t);
  }, [fx]);
  return fx;
}

/** Чорвадор/осеменатор маълумот карточкаси: қўшилганда ва таҳрирланганда ажралиб кўринади */
export function InfoCard({ data, children }) {
  const rows = useMemo(() => [data], [data]);
  const fx = useRowFx(rows, true, true);
  return <div className={'info-card ' + (fx[data.id] || '')}>{children}</div>;
}

/* ---------- Modal ---------- */
export function Modal({ title, onClose, children, width = 720, closing = false }) {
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
    <div className={'modal-back' + (closing ? ' closing' : '')}>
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

/* ---------- Юкланиш ва бўш ҳолат ---------- */
export const PageLoading = () => (
  <div className="page-skel" aria-label="Юкланмоқда">
    <span style={{ width: '46%', height: 22 }} />
    <span style={{ width: '24%' }} />
    <span style={{ height: 96 }} />
    <span style={{ height: 180 }} />
  </div>
);
export const Empty = ({ children }) => (
  <div className="empty">
    <svg viewBox="0 0 48 48" width="46" height="46" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 27l6-15h20l6 15v10a2 2 0 01-2 2H10a2 2 0 01-2-2z" />
      <path d="M8 27h10l2.5 4.5h7L30 27h10" />
    </svg>
    <span>{children}</span>
  </div>
);

/* ---------- Форма майдони ---------- */
export function RegionSelect(p) {
  return <Select {...p} options={opts(useRegions())} />;
}
export function DistrictSelect({ regionId, ...p }) {
  return <Select {...p} options={opts(useDistricts(regionId))} emptyText={regionId ? 'Рўйхат бўш' : 'Аввал вилоятни танланг'} />;
}
export function BreedSelect({ species, ...p }) {
  // нофаол зот янги ёзувга таклиф қилинмайди, лекин аввал танланган бўлса кўринади
  return <Select {...p} options={opts(activeBreeds(useBreeds(species), p.value), 'name_cyr')} />;
}

/** Сон майдони: ҳарф ва бошқа белгилар ёзилмайди. int — фақат бутун сон */
export function NumInput({ value, onChange, int, ...rest }) {
  const clean = (s) => {
    if (int) return s.replace(/\D/g, '');
    const [whole, ...frac] = s.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.');
    return frac.length ? `${whole}.${frac.join('')}` : whole;
  };
  return <input {...rest} type="text" inputMode={int ? 'numeric' : 'decimal'} pattern={int ? '[0-9]+' : '[0-9]+([.][0-9]*)?'} autoComplete="off" value={value ?? ''} onChange={(e) => onChange(clean(e.target.value))} />;
}

export function EyeButton({ shown, onClick }) {
  const label = shown ? 'Паролни яшириш' : 'Паролни кўрсатиш';
  return (
    <button type="button" className="pwd-eye" onMouseDown={(e) => e.preventDefault()} onClick={onClick} title={label} aria-label={label} aria-pressed={shown}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
        <circle cx="12" cy="12" r="3" />
        {shown && <path d="M4 4l16 16" />}
      </svg>
    </button>
  );
}

/** Парол майдони: «кўз» босилса парол кўринади, яна босилса яширилади */
export function PasswordInput(props) {
  const [shown, setShown] = useState(false);
  return (
    <div className="pwd">
      <input autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck={false} {...props} type={shown ? 'text' : 'password'} />
      <EyeButton shown={shown} onClick={() => setShown(!shown)} />
    </div>
  );
}

export function Field({ f, value, onChange, all = {} }) {
  if (f.type === 'spacer') return <div className="field" />;
  const set = (v) => onChange(f.name, v);
  const common = { id: f.name, name: f.name, required: f.required, disabled: f.disabled, placeholder: f.placeholder, pattern: f.pattern, inputMode: f.inputMode };
  const pickProps = { id: f.name, name: f.name, required: f.required, disabled: f.disabled, placeholder: f.placeholder, title: f.label };
  let input;
  switch (f.type) {
    case 'region':
      input = (
        <RegionSelect
          {...pickProps}
          value={value}
          onChange={(v) => {
            set(v);
            onChange(f.districtKey || 'district_id', '');
          }}
        />
      );
      break;
    case 'district':
      input = <DistrictSelect {...pickProps} regionId={all[f.regionKey || 'region_id']} value={value} onChange={set} />;
      break;
    case 'breed':
      input = <BreedSelect {...pickProps} species={all[f.speciesKey || 'species']} value={value} onChange={set} />;
      break;
    case 'select':
      input = (
        <Select
          {...pickProps}
          options={f.options}
          value={value}
          onChange={(v) => {
            set(v);
            // бошқа турдаги чорванинг зоти қолиб кетмасин
            if (f.name === 'species' && all.breed_id) onChange('breed_id', '');
          }}
        />
      );
      break;
    case 'textarea':
      input = <textarea {...common} rows={f.rows || 3} value={value ?? ''} onChange={(e) => set(e.target.value)} />;
      break;
    case 'password':
      input = <PasswordInput {...common} value={value ?? ''} onChange={(e) => set(e.target.value)} />;
      break;
    case 'photo':
      input = <PhotoInput id={f.name} value={value} onChange={set} onError={(m) => toast(m, 'err')} />;
      break;
    case 'number':
      input = <NumInput {...common} int={f.int} value={value} onChange={set} />;
      break;
    case 'date':
      input = <DateInput {...common} pattern={undefined} value={value} onChange={set} />;
      break;
    case 'year':
      input = <YearInput id={f.name} name={f.name} required={f.required} disabled={f.disabled} value={value} onChange={set} />;
      break;
    case 'datalist':
      input = <Combo {...common} value={value} onChange={set} options={f.options} />;
      break;
    default:
      input = (
        <input {...common} type="text" value={value ?? ''} onChange={(e) => set(f.clean ? f.clean(e.target.value) : e.target.value)} />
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
  const [done, setDone] = useState(false); // сақланди — тугмада ✔
  const [closing, setClosing] = useState(false); // ойна ёпилиш анимацияси
  const [error, setError] = useState(null);
  const [tried, setTried] = useState(false); // хато майдонлар қизил кўринади
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  const errRef = useRef(null);
  const set = (name, v) => (setDirty(true), setState((s) => ({ ...s, [name]: v })));
  const setMany = (obj) => (setDirty(true), setState((s) => ({ ...s, ...obj })));
  const list = typeof fields === 'function' ? fields(state, setMany) : fields || [];

  useEffect(() => {
    if (error) errRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [error]);

  const leave = async (...args) => {
    setClosing(true);
    await wait(170);
    if (alive.current) onClose(...args);
  };

  const close = async () => {
    if (closing || saving) return;
    if (dirty && !(await ask({ tone: 'warn', title: 'Сақламай чиқасизми?', text: 'Киритилган маълумотлар сақланмайди.', ok: 'Чиқиш', cancel: 'Давом этиш' }))) return;
    if (alive.current) leave(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await onSave(state);
      Object.assign(saved, { at: Date.now(), id: res?.id ?? state.id ?? null, created: !state.id });
      toast(state.id ? 'Сақланди' : 'Қўшилди');
      setDone(true);
      await wait(380);
      saved.at = Date.now();
      await leave(true, res);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  // Браузер «мажбурий майдон» хатосини кўрсатганда — ўша майдонга скролл
  const lastInvalid = useRef(0);
  const onInvalid = (e) => {
    e.preventDefault(); // браузернинг ўз хабари ўрнига майдон остида ёзамиз
    const field = e.target.closest('.field, td');
    if (field) field.dataset.err = e.target.validity.valueMissing ? 'Тўлдирилиши шарт' : 'Нотўғри киритилган';
    setTried(true);
    setError(null);
    // фақат биринчи хато майдонга олиб борамиз
    if (Date.now() - lastInvalid.current < 300) return;
    lastInvalid.current = Date.now();
    field?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' });
    e.target.focus({ preventScroll: true });
  };
  // тўғриланган майдондан хато ёзувини олиб ташлаймиз
  const formRef = useRef(null);
  useEffect(() => {
    formRef.current?.querySelectorAll('[data-err]').forEach((el) => el.querySelector(':invalid') || delete el.dataset.err);
  });

  return (
    <Modal title={title} onClose={close} width={width} closing={closing}>
      <form ref={formRef} className={tried ? 'tried' : ''} onSubmit={submit} onInvalidCapture={onInvalid} noValidate={false}>
        {error && (
          <div className="alert" ref={errRef} key={error}>
            {error}
          </div>
        )}
        <FormGrid fields={list} value={state} onChange={set} cols={cols} />
        {children && children(state, set, setMany)}
        <div className="form-actions">
          <button className={'btn btn-primary btn-save' + (done ? ' done' : '')} disabled={saving}>
            {saving && !done && <span className="spin" />}
            {done ? (
              <>
                <Check /> {state.id ? 'Сақланди' : 'Қўшилди'}
              </>
            ) : saving ? (
              'Сақланмоқда…'
            ) : (
              'Сақлаш'
            )}
          </button>
          <button type="button" className="btn" onClick={close}>
            Чиқиш
          </button>
        </div>
      </form>
    </Modal>
  );
}

const Check = () => (
  <svg className="check" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
    <path d="M4 10.5l4 4 8-9" pathLength="1" />
  </svg>
);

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
          {t.tone === 'ok' && <Check />}
          {t.text}
        </div>
      ))}
    </div>
  );
}

/* ---------- Жадвал ---------- */
// Телефонда ҳар бир қатор контактга ўхшаб чиқади: номи — шу устунлардан биринчи тўлдирилгани
const TITLE_KEYS = ['full_name', 'farmer_name', 'inseminator_name', 'nickname', 'tag_number', 'name_cyr'];
const titleCol = (cols, r) => {
  const key = TITLE_KEYS.find((k) => r[k] && cols.some((c) => c.key === k));
  return cols.find((c) => (key ? c.key === key : c.key !== '__n'))?.key;
};
const cardLabel = (c) => (c.group ? `${c.group}: ${c.label}` : c.label || '').replace(/([а-яўқғҳ])-([а-яўқғҳ])/g, '$1$2');

/* Телефондаги қатор: аватар, номи, тагида 4 тагача муҳим маълумот. Қолгани ва амаллар — пастдан чиқадиган ойнада */
const SIDE_KEYS = ['st', 'result_status', 'status', 'is_active', 'tx_type']; // номнинг ўнг томонида турадиган ҳолат белгиси
const PHONE_KEYS = ['phone', 'farmer_phone', 'inseminator_phone'];
const isBlank = (v) => v == null || v === '' || v === '-' || v === '—' || (v.props && 'value' in v.props && !v.props.value);
const shortLabel = (c) => c.short || (c.group && c.label === 'сони' ? c.group : cardLabel(c));
export const telHref = (v) => {
  const n = String(v || '').replace(/\D/g, '');
  return `tel:+${n.length === 9 ? '998' + n : n}`; // 9 хонали рақам — мамлакат кодисиз ёзилган
};
export const Phone = ({ value }) => (value ? <a href={telHref(value)}>{value}</a> : null);

const peerLine = (items) =>
  items.map(({ c, v }, k) => (
    <Fragment key={c.key}>
      {k > 0 && ' · '}
      {c.num ? (
        <>
          {shortLabel(c)}{'\u00a0'}<i>{v}</i>
        </>
      ) : (
        v
      )}
    </Fragment>
  ));

function PeerList({ drill, cols, rows, onOpen, totals, empty, loading, refreshing, skeleton, activeId, fx }) {
  const uid = useId();
  const [sheet, setSheet] = useState(null); // қайси қатор ойнаси очиқ
  const act = cols.find((c) => c.key === 'act');
  const show = (c, r, i) => (c.render ? c.render(r, i) : c.num ? fmtNum(r[c.key]) : r[c.key]);
  const fields = (r, i, main) =>
    cols
      .filter((c) => ![main, 'act', '__n'].includes(c.key))
      .map((c) => ({ c, v: show(c, r, i) }))
      .filter(({ c, v }) => !isBlank(v) && !(c.num && !Number(r[c.key])));

  if (loading)
    return (
      <div className="peers" aria-label="Юкланмоқда">
        {Array.from({ length: skeleton || 6 }, (_, i) => (
          <div key={i} className="peer ghost">
            <span className="peer-body">
              <span />
              <span />
            </span>
          </div>
        ))}
      </div>
    );
  if (!rows?.length)
    return (
      <div className="peers">
        <Empty>{empty}</Empty>
      </div>
    );

  const sums = !totals
    ? []
    : cols
        .filter((c) => c.num && !c.minor)
        .map((c) => ({ c, n: rows.reduce((s, r) => s + (Number(r[c.key]) || 0), 0) }))
        .filter((x) => x.n)
        .map(({ c, n }) => ({ c, v: (c.fmt || fmtNum)(n) }));
  const lead = drill === 'lead' && cols.find((c) => c.num); // биринчи сони қатор охирида йирик чиқади
  return (
    <>
      {sums.length > 0 && (
        <div className="peers-sum">
          <b>Жами:</b> {peerLine(sums)}
        </div>
      )}
      <div className={'peers' + (refreshing ? ' refreshing' : '')}>
        {rows.map((r, i) => {
          const main = titleCol(cols, r);
          const name = show(cols.find((c) => c.key === main), r, i) || '—';
          const all = fields(r, i, main);
          const side = SIDE_KEYS.map((k) => all.find((x) => x.c.key === k)).find(Boolean);
          const rest = all.filter((x) => x !== side && x.c !== lead);
          const sub = rest.filter((x) => !x.c.minor).slice(0, 4);
          const openSheet = () => setSheet({ r, i, name, all });
          return (
            <div
              key={r.id ?? i}
              id={uid + (r.id ?? i)}
              className={['peer', activeId && activeId === r.id && 'picked', fx[r.id]].filter(Boolean).join(' ')}
            >
              <button type="button" className="peer-main" onClick={onOpen ? () => onOpen(r) : openSheet}>
                <span className="peer-body">
                  <span className="peer-top">
                    <b className="c-main">{name}</b>
                    {side?.v}
                    {lead && <span className={'peer-count' + (Number(r[lead.key]) ? '' : ' zero')}>{fmtNum(r[lead.key]) || 0}</span>}
                  </span>
                  {sub.length > 0 && <small>{peerLine(sub)}</small>}
                </span>
                {drill && <span className="peer-go" aria-hidden="true" />}
              </button>
              {onOpen && (act || sub.length < rest.length) && (
                <button type="button" className="peer-more" onClick={openSheet} aria-label={`${name}: батафсил`}>
                  ⋮
                </button>
              )}
            </div>
          );
        })}
      </div>
      {sheet && (
        <Sheet label={String(sheet.name)} rowId={uid + (sheet.r.id ?? sheet.i)} onClose={() => setSheet(null)}>
          {(close) => {
            const phone = PHONE_KEYS.map((k) => sheet.r[k]).find(Boolean);
            return (
              <>
                <div className="peer-static">
                  <span className="peer-body">
                    <b className="c-main">{sheet.name}</b>
                  </span>
                </div>
                <dl className="sheet-info">
                  {sheet.all.map(({ c, v }) => (
                    <div key={c.key}>
                      <dt>{cardLabel(c)}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="sheet-acts" onClick={(e) => e.target.closest('button, a') && close()}>
                  {phone && (
                    <a className="act act-call" href={telHref(phone)}>
                      <Glyph name="call" /> қўнғироқ
                    </a>
                  )}
                  {act?.render(sheet.r, sheet.i)}
                </div>
              </>
            );
          }}
        </Sheet>
      )}
    </>
  );
}

/** onOpen — ёзув ичига фақат номи босилганда кирилади (қаторнинг бошқа жойи босилмайди).
    Телефонда жадвал ўрнига контактлар рўйхати (PeerList). Устунда: short — қисқа номи, minor — фақат батафсил ойнада кўринади.
    drill — ҳудудлар рўйхати: ҳаммаси доим кўринади, ичига кирилиши «›» билан билинади; 'lead' — биринчи сон қатор охирида */
export function Table({ columns, rows, onOpen, totals, empty = 'Маълумот йўқ', loading, numbered = true, skeleton = 0, activeId, drill }) {
  // қайта юкланаётганда эски қаторлар жойида туради — жадвал «милтилламайди»
  if (!canDo('update') && !canDo('delete')) columns = columns.filter((c) => c.key !== 'act');
  const mobile = useMobile();
  const refreshing = loading && rows?.length > 0;
  if (refreshing) loading = false;
  const fx = useRowFx(rows, !loading && !refreshing);
  const cols = numbered ? [{ key: '__n', label: '№', render: (_r, i) => i + 1, align: 'center', width: 40 }, ...columns] : [...columns];
  const actAt = cols.findIndex((c) => c.key === 'act');
  if (actAt >= 0) cols[actAt] = { ...cols[actAt], label: 'амаллар', width: 1 }; // устун тугмалар энича
  if (mobile) return <PeerList {...{ drill, cols, rows, onOpen, totals, empty, loading, refreshing, skeleton, activeId, fx }} />;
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
    <div className={'table-wrap' + (refreshing ? ' refreshing' : '')}>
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
            Array.from({ length: skeleton || 4 }, (_, i) => (
              <tr key={'s' + i} className="skeleton">
                {cols.map((c) => (
                  <td key={c.key}>
                    <span />
                  </td>
                ))}
              </tr>
            ))}
          {!loading && !rows?.length && (
            <tr className="msg">
              <td colSpan={cols.length} className="muted center">
                <Empty>{empty}</Empty>
              </td>
            </tr>
          )}
          {!loading &&
            rows?.map((r, i) => {
              const main = titleCol(cols, r);
              return (
              <tr key={r.id ?? i} style={{ '--i': Math.min(i, 20) }} className={(activeId && activeId === r.id ? ' picked' : '') + (fx[r.id] ? ' ' + fx[r.id] : '')}>
                {cols.map((c) => {
                  const v = cell(c, r, i);
                  const opens = onOpen && c.key === main;
                  const cls = [
                    c.align ? 'al-' + c.align : c.num ? 'al-right' : '',
                    c.key === '__n' ? 'c-n' : c.key === 'act' ? 'c-act' : c.key === main ? 'c-main' : '',
                    c.num && !Number(r[c.key]) ? 'zero' : '',
                    opens ? '' : v == null || v === '' || v === '-' || v === '—' ? 'blank' : '',
                  ];
                  return (
                    <td key={c.key} data-label={cardLabel(c)} className={cls.filter(Boolean).join(' ')}>
                      {opens ? (
                        <button type="button" className="link row-link" onClick={() => onOpen(r)}>
                          {v || '—'}
                          <span className="chev" aria-hidden="true">›</span>
                        </button>
                      ) : (
                        v
                      )}
                    </td>
                  );
                })}
              </tr>
              );
            })}
        </tbody>
        {totals && !loading && rows?.length > 0 && (
          <tfoot>
            <tr>
              {cols.map((c, idx) => (
                <td key={c.key} data-label={cardLabel(c)} className={idx === (numbered ? 1 : 0) ? 'c-main' : c.num ? 'al-right' : 'blank'}>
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
        <button type="button" key={t.key} className={'tab' + (value === t.key ? ' active' : '')} onClick={() => onChange(t.key)}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** short — телефондаги қисқа сарлавҳа */
export function PageHeader({ title, short, children }) {
  const mobile = useMobile();
  return (
    <div className="page-head">
      <h2>{(mobile && short) || title}</h2>
      <div className="page-actions">{children}</div>
    </div>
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
  ({ актив: 'green', 'бекор қилинган': 'red', 'бекор қилинди': 'red', етказилди: 'blue', ижобий: 'green', салбий: 'red', жараёнда: 'amber', туғилди: 'blue', боқувда: 'green', сотилган: 'blue', сотилди: 'blue', ёпилган: 'gray', сўйилган: 'gray', бўғоз: 'green', 'қайта уруғлантириш': 'red', тасдиқ: 'green', рад: 'red' }[s] || '');

export const StatusBadge = ({ value }) => (value ? <Badge tone={statusTone(value)}>{value}</Badge> : null);

export async function confirmDelete(path, reload, note = '') {
  const hit = lastClick?.closest?.('tr, .card, .sheet');
  const row = hit?.dataset.row ? document.getElementById(hit.dataset.row) : hit;
  const name = row?.querySelector('.c-main, .card-title')?.textContent.replace('›', '').trim();
  const text = `${name ? `«${name}» ўчирилади. ` : ''}${note}Бу амални қайтариб бўлмайди.`;
  if (!(await ask({ tone: 'danger', title: 'Ўчирилсинми?', text, ok: 'Ўчириш' }))) return;
  try {
    await api(path, { method: 'DELETE' });
    toast('Ўчирилди');
    if (row) {
      row.classList.add('row-out');
      setTimeout(() => row.classList.remove('row-out'), 3000);
      await wait(260);
    }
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

const ICONS = {
  edit: 'M4 16l.8-3.4 8.4-8.4a1.6 1.6 0 012.3 0l.3.3a1.6 1.6 0 010 2.3l-8.4 8.4L4 16zM11.8 5.6l2.6 2.6',
  check: 'M8 4.5H5.5v11.5h9V4.5H12M8 3.2h4v2.6H8zM7.6 11l1.8 1.8 3.2-3.6',
};
const Icon = ({ name }) => (
  <svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name]} />
  </svg>
);

/** Қатордаги «текширув» тугмаси */
export const CheckAction = ({ onClick }) => (
  <button type="button" className="act act-check" onClick={onClick}>
    <Icon name="check" />
    текширув
  </button>
);

/** Қатор/карточка амаллари — ҳамма жойда бир хил кўринишда */
export function RowActions({ onEdit, onDelete, children }) {
  if (!canDo('update')) children = onEdit = null;
  if (!canDo('delete')) onDelete = null;
  if (!children && !onEdit && !onDelete) return null;
  return (
    <span className="row-actions">
      {children}
      {onEdit && (
        <button type="button" className="act act-edit" onClick={onEdit}>
          <Icon name="edit" />
          таҳрир
        </button>
      )}
      {onDelete && (
        <button type="button" className="act act-del" onClick={onDelete}>
          <Trash />
          ўчир
        </button>
      )}
    </span>
  );
}

/* ---------- Иерархия: Республика → Вилоят → Туман ---------- */
export function useDrill() {
  const [sp, setSp] = useSearchParams();
  // ҳудуд менежерида ўз вилояти ёки туманидан юқорига чиқилмайди
  const region = String(area()?.region_id || sp.get('region') || '');
  const district = String(area()?.district_id || sp.get('district') || '');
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

/** Формадаги вилоят ва туман: ҳудуд менежерида ўзиники танланган ва ўзгармайди */
export const placeFields = (region, district) => [
  { name: 'region_id', type: 'region', disabled: !!area(), ...region },
  { name: 'district_id', type: 'district', disabled: !!area()?.district_id, ...district },
];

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
  const items = [...base];
  if (!area()) items.push({ label: 'Республика', onClick: region ? () => go({ region: '', district: '' }) : null });
  if (region) items.push({ label: regionName, onClick: district && !area()?.district_id ? () => go({ district: '' }) : null });
  if (district) items.push({ label: districtName });
  return <Crumbs items={items} />;
}

/**
 * Республика / вилоят жамланма жадвали.
 * Туман танланганда children(drill) кўрсатилади.
 */
export function DrillReport({ endpoint, columns, title, extra = {}, children, actions, toolbar, byYear = true, lead = true }) {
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
    <div className={'drill' + (byYear ? '' : ' no-year')}>
      <PageHeader title={heading} short={districtName || regionName || 'Республика бўйича'}>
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
          drill={lead ? 'lead' : true}
          columns={[
            {
              key: 'name',
              label: region ? 'Туман / шаҳар' : 'Ҳудудлар',
            },
            ...columns,
          ]}
          onOpen={open}
        />
        </div>
      )}
    </div>
  );
}

export function useOptionsMemo(rows, label, value) {
  return useMemo(() => opts(rows, label, value), [rows]); // eslint-disable-line
}
