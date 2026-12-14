import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { addDays, CUR_YEAR, fmtDate, today } from '../api.js';
import { Popover, isPhone } from './popover.jsx';

const MONTHS = ['Январ', 'Феврал', 'Март', 'Апрел', 'Май', 'Июн', 'Июл', 'Август', 'Сентябр', 'Октябр', 'Ноябр', 'Декабр'];
const WEEK = ['Ду', 'Се', 'Чо', 'Па', 'Жу', 'Ша', 'Як'];
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** «13.12.2026» → «2026-12-13»; нотўғри ёки чала бўлса — '' */
const parse = (text) => {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text.trim());
  if (!m) return '';
  const [d, mo, y] = [+m[1], +m[2], +m[3]];
  return y >= 1900 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= daysIn(y, mo) ? iso(y, mo, d) : '';
};
/** Ёзиш давомида нуқталарни ўзи қўяди: 13122026 → 13.12.2026, 1.2. → 01.02. */
const mask = (raw) => {
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return fmtDate(raw);
  const parts = raw.split(/\D+/);
  const n = parts.map((p, i) => (i < parts.length - 1 && p ? p.padStart(2, '0') : p)).join('').slice(0, 8);
  const out = [n.slice(0, 2), n.slice(2, 4), n.slice(4)].filter(Boolean).join('.');
  return /\D$/.test(raw) && (n.length === 2 || n.length === 4) ? out + '.' : out;
};

const CalIcon = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
    <rect x="3" y="4.5" width="14" height="12.5" rx="2.5" />
    <path d="M3 8.5h14M7 2.8v3M13 2.8v3" />
  </svg>
);

function YearGrid({ from, to, value, onPick }) {
  const box = useRef(null);
  const years = [];
  for (let y = to; y >= from; y--) years.push(y);
  useLayoutEffect(() => {
    const el = box.current.querySelector('.on') || box.current.querySelector('.now');
    if (el) box.current.scrollTop = el.offsetTop - box.current.clientHeight / 2 + el.offsetHeight / 2;
  }, []);
  return (
    <div className="cal-years" ref={box}>
      {years.map((y) => (
        <button type="button" key={y} className={(String(y) === String(value) ? 'on' : '') + (y === CUR_YEAR ? ' now' : '')} onClick={() => onPick(y)}>
          {y}
        </button>
      ))}
    </div>
  );
}

function Calendar({ value, cur, setCur, nav, onPick, clearable }) {
  const [view, setView] = useState('days'); // days | years | months
  const [y, m] = cur.split('-').map(Number);
  const jump = (ny, nm, dir = '') => {
    const d = new Date(Date.UTC(ny, nm - 1, 1));
    const [yy, mm] = [d.getUTCFullYear(), d.getUTCMonth() + 1];
    if (yy < 1900 || yy > 2100) return;
    slide.current = dir;
    setCur(iso(yy, mm, Math.min(+cur.slice(8), daysIn(yy, mm))));
  };
  const slide = useRef('');
  const first = iso(y, m, 1);
  const shift = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7; // ҳафта душанбадан
  const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i - shift));
  const now = today();
  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" className="cal-arrow" aria-label="Олдинги" disabled={view === 'years'} onClick={() => (view === 'months' ? jump(y - 1, m) : jump(y, m - 1, 'l'))}>
          ‹
        </button>
        <button type="button" className={'cal-title' + (view !== 'days' ? ' open' : '')} onClick={() => setView(view === 'days' ? 'years' : 'days')}>
          {view === 'months' ? y : `${MONTHS[m - 1]} ${y}`}
          <span className="caret" />
        </button>
        <button type="button" className="cal-arrow" aria-label="Кейинги" disabled={view === 'years'} onClick={() => (view === 'months' ? jump(y + 1, m) : jump(y, m + 1, 'r'))}>
          ›
        </button>
      </div>
      {view === 'years' && <YearGrid from={1930} to={CUR_YEAR + 5} value={y} onPick={(v) => (jump(v, m), setView('months'))} />}
      {view === 'months' && (
        <div className="cal-months">
          {MONTHS.map((n, i) => (
            <button type="button" key={n} className={(i + 1 === m ? 'on' : '') + (first.slice(0, 4) === now.slice(0, 4) && i + 1 === +now.slice(5, 7) ? ' now' : '')} onClick={() => (jump(y, i + 1), setView('days'))}>
              {n}
            </button>
          ))}
        </div>
      )}
      {view === 'days' && (
        <>
          <div className="cal-week">
            {WEEK.map((w) => (
              <span key={w}>{w}</span>
            ))}
          </div>
          <div className={'cal-days ' + slide.current} key={first}>
            {cells.map((d, i) => (
              <button
                type="button"
                key={d}
                aria-label={fmtDate(d)}
                className={[d === value && 'on', d === now && 'now', d.slice(0, 7) !== first.slice(0, 7) && 'out', i % 7 === 6 && 'sun', nav && d === cur && 'cur'].filter(Boolean).join(' ')}
                onClick={() => onPick(d)}
              >
                {+d.slice(8)}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="cal-foot">
        {clearable && value ? (
          <button type="button" className="cal-link muted" onClick={() => onPick('')}>
            Тозалаш
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="cal-link" onClick={() => onPick(now)}>
          Бугун
        </button>
      </div>
    </div>
  );
}

/** Сана майдони: қўлда ёзиш ҳам, календардан танлаш ҳам мумкин. value/onChange — 'YYYY-MM-DD' */
export function DateInput({ value, onChange, required, disabled, placeholder, ...rest }) {
  const val = value ? String(value).slice(0, 10) : '';
  const [text, setText] = useState(fmtDate(val));
  const [open, setOpen] = useState(false);
  const [cur, setCur] = useState(val || today());
  const [nav, setNav] = useState(false); // календарда стрелкалар билан юриляпти
  const box = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    if (val !== parse(text)) setText(fmtDate(val));
  }, [val]); // eslint-disable-line
  useEffect(() => {
    input.current.setCustomValidity(text && !parse(text) ? 'Сана нотўғри' : '');
  }, [text]);

  const show = () => {
    if (disabled || open) return;
    setCur(val || today());
    setNav(false);
    setOpen(true);
  };
  const pick = (d) => {
    setText(fmtDate(d));
    onChange(d);
    setOpen(false);
  };
  const type = (typed) => {
    const raw = typed.replace(/[^\d.,/\s-]/g, ''); // ҳарф ёзилмайди
    const t = raw.length > text.length ? mask(raw) : raw; // ўчирилаётганда аралашмаймиз
    const d = parse(t);
    setText(t);
    if (d) setCur(d);
    if (d !== val) onChange(d);
  };
  const onKey = (e) => {
    if (e.key === 'Tab') return setOpen(false);
    if (!open) return e.key === 'ArrowDown' && (e.preventDefault(), show());
    const step = { ArrowDown: 7, ArrowUp: -7, ...(nav && { ArrowLeft: -1, ArrowRight: 1 }) }[e.key];
    if (step) {
      e.preventDefault();
      setCur(nav ? addDays(cur, step) : cur);
      setNav(true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      nav ? pick(cur) : setOpen(false);
    }
  };
  return (
    <div className={'date-field' + (open ? ' open' : '')} ref={box}>
      <input
        {...rest}
        ref={input}
        type="text"
        inputMode={isPhone() ? 'none' : 'numeric'}
        autoComplete="off"
        required={required}
        disabled={disabled}
        placeholder={placeholder || 'кк.оо.йййй'}
        value={text}
        onClick={show}
        onKeyDown={onKey}
        onChange={(e) => type(e.target.value)}
        onBlur={() => parse(text) && setText(fmtDate(parse(text)))}
      />
      <span className="date-icon">
        <CalIcon />
      </span>
      <Popover anchor={box} open={open} onClose={() => setOpen(false)}>
        <Calendar value={val} cur={cur} setCur={setCur} nav={nav} onPick={pick} clearable={!required} />
      </Popover>
    </div>
  );
}

/** Йил майдони (туғилган йили ва ҳ.к.) */
export function YearInput({ value, onChange, required, disabled, from = 1980, to = CUR_YEAR, ...rest }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  return (
    <div className={'date-field' + (open ? ' open' : '')} ref={box}>
      <input
        {...rest}
        type="text"
        inputMode={isPhone() ? 'none' : 'numeric'}
        autoComplete="off"
        pattern="(19|20)[0-9]{2}"
        maxLength={4}
        required={required}
        disabled={disabled}
        placeholder="йил"
        value={value ?? ''}
        onClick={() => setOpen(true)}
        onKeyDown={(e) => (e.key === 'Tab' ? setOpen(false) : e.key === 'ArrowDown' ? setOpen(true) : open && e.key === 'Enter' && (e.preventDefault(), setOpen(false)))}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      />
      <span className="date-icon">
        <CalIcon />
      </span>
      <Popover anchor={box} open={open} onClose={() => setOpen(false)}>
        <div className="cal">
          <div className="cal-cap">Йилни танланг</div>
          <YearGrid from={from} to={to} value={value} onPick={(y) => (onChange(String(y)), setOpen(false))} />
          {!required && value ? (
            <div className="cal-foot">
              <button type="button" className="cal-link muted" onClick={() => (onChange(''), setOpen(false))}>
                Тозалаш
              </button>
            </div>
          ) : null}
        </div>
      </Popover>
    </div>
  );
}

/** Саҳифа тепасидаги ҳисобот йили */
export function YearSelect({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  return (
    <>
      <button type="button" ref={box} className={'year-select' + (open ? ' open' : '')} aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(!open)}>
        <CalIcon />
        <b key={value}>{value} йил</b>
        <span className="caret" />
      </button>
      <Popover anchor={box} open={open} onClose={() => setOpen(false)}>
        <div className="cal">
          <div className="cal-cap">Ҳисобот йили</div>
          <YearGrid from={CUR_YEAR - 10} to={CUR_YEAR + 1} value={value} onPick={(y) => (setOpen(false), String(y) !== String(value) && onChange(String(y)))} />
        </div>
      </Popover>
    </>
  );
}
