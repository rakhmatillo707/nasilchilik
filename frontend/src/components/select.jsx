import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Popover, isPhone } from './popover.jsx';

/* Қидирувда кирилл ва лотин фарқланмайди: «andijon» ҳам, «андижон» ҳам топади */
const LAT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p',
  р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 's', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya',
  ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};
export const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[‘’ʻʼ'`]/g, '')
    .replace(/[а-яёўқғҳ]/g, (c) => LAT[c] ?? c);

const Tick = () => (
  <svg className="check" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
    <path d="M4 10.5l4 4 8-9" pathLength="1" />
  </svg>
);
const Lens = () => (
  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <circle cx="9" cy="9" r="5.5" />
    <path d="M13.2 13.2L17 17" />
  </svg>
);

function reveal(box, el, center) {
  if (!box || !el) return;
  if (center) box.scrollTop = el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2;
  else if (el.offsetTop < box.scrollTop) box.scrollTop = el.offsetTop - 4;
  else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = el.offsetTop + el.offsetHeight - box.clientHeight + 4;
}

/**
 * Рўйхатдан танлаш. options: [{value,label}] ёки ['...']
 * empty — «барчаси» каби бўш қиймат матни (фильтрлар учун); required бўлмаса танловни бекор қилиш мумкин
 */
export function Select({ id, name, options = [], value, onChange, required, disabled, placeholder, empty, title, emptyText = 'Рўйхат бўш' }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const box = useRef(null);
  const btn = useRef(null);
  const list = useRef(null);
  const search = useRef(null);

  const items = options.map((o) => (typeof o === 'object' ? o : { value: o, label: o }));
  const val = value === null || value === undefined ? '' : String(value);
  const chosen = items.find((o) => String(o.value) === val);
  const hint = empty || placeholder || 'танланг…';
  const searchable = items.length > 8;
  const full = [...(empty || !required ? [{ value: '', label: empty || '— танланмаган —', clear: true }] : []), ...items];
  const rows = q.trim() ? items.filter((o) => norm(o.label).includes(norm(q.trim()))) : full;

  const show = () => {
    if (disabled) return;
    setQ('');
    setActive(Math.max(0, full.findIndex((o) => String(o.value) === val)));
    setOpen(true);
  };
  const hide = (focus = true) => {
    setOpen(false);
    if (focus) btn.current?.focus({ preventScroll: true });
  };
  const pick = (o) => {
    if (!o) return;
    hide();
    if (String(o.value) !== val) onChange(String(o.value));
  };

  useLayoutEffect(() => {
    if (!open) return;
    reveal(list.current, list.current?.querySelector('.on'), true);
    (searchable && !isPhone() ? search : btn).current?.focus({ preventScroll: true });
  }, [open]); // eslint-disable-line
  useEffect(() => {
    if (open) reveal(list.current, list.current?.children[active]);
  }, [active]); // eslint-disable-line

  const onKey = (e) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        show();
      }
      return;
    }
    const onButton = e.target === btn.current;
    const last = rows.length - 1;
    const to = { ArrowDown: active >= last ? 0 : active + 1, ArrowUp: active <= 0 ? last : active - 1 }[e.key];
    if (to !== undefined) {
      e.preventDefault();
      setActive(to);
    } else if (e.key === 'Enter' || (e.key === ' ' && onButton)) {
      e.preventDefault();
      pick(rows[active]);
    } else if (e.key === 'Tab') {
      hide(false);
    } else if (onButton && e.key.length === 1) {
      const i = rows.findIndex((o) => !o.clear && norm(o.label).startsWith(norm(e.key)));
      if (i >= 0) setActive(i);
    }
  };

  return (
    <div className={'select' + (open ? ' open' : '')} ref={box}>
      {/* «мажбурий майдон» текшируви учун кўринмас майдон */}
      {required && (
        <input className="sel-req" tabIndex={-1} aria-hidden="true" name={name} required disabled={disabled} value={chosen ? val : ''} onChange={() => {}} onFocus={() => btn.current?.focus()} />
      )}
      <button
        type="button"
        id={id}
        ref={btn}
        className="sel-btn"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? hide() : show())}
        onKeyDown={onKey}
      >
        <span key={val} className={'sel-val' + (chosen || empty ? '' : ' ph')}>
          {chosen ? chosen.label : val && !items.length ? '…' : hint}
        </span>
        <span className="caret" />
      </button>
      <Popover anchor={box} open={open} onClose={hide} match className="sel-pop">
        {title && <div className="sel-cap">{title}</div>}
        {searchable && (
          <label className="sel-search">
            <Lens />
            <input ref={search} value={q} placeholder="Қидириш…" autoComplete="off" onChange={(e) => (setQ(e.target.value), setActive(0))} onKeyDown={onKey} />
          </label>
        )}
        <div className="sel-list" role="listbox" ref={list}>
          {rows.map((o, i) => {
            const on = String(o.value) === val;
            return (
              <button
                type="button"
                tabIndex={-1}
                role="option"
                aria-selected={on}
                key={o.value}
                style={{ '--i': Math.min(i, 10) }}
                className={'sel-opt' + (on ? ' on' : '') + (i === active ? ' act' : '') + (o.clear ? ' clear' : '')}
                onMouseMove={() => active !== i && setActive(i)}
                onClick={() => pick(o)}
              >
                <span>{o.label}</span>
                {on && <Tick />}
              </button>
            );
          })}
          {q.trim() && !rows.length && <div className="sel-none">«{q}» топилмади</div>}
          {!q.trim() && !items.length && <div className="sel-none">{emptyText}</div>}
        </div>
      </Popover>
    </div>
  );
}

/** Ёзиш ҳам, таклиф этилган рўйхатдан танлаш ҳам мумкин бўлган майдон */
export function Combo({ value, onChange, options = [], ...rest }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef(null);
  const v = value ?? '';
  const rows = (v && !options.includes(v) ? options.filter((o) => norm(o).includes(norm(v))) : options).slice(0, 30);
  const on = open && rows.length > 0;
  const pick = (o) => {
    onChange(o);
    setOpen(false);
  };
  const onKey = (e) => {
    if (e.key === 'Tab') setOpen(false);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (on) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length);
      else setOpen(true);
    } else if (e.key === 'Enter' && on && active >= 0) {
      e.preventDefault();
      pick(rows[active]);
    }
  };
  return (
    <div className={'select' + (on ? ' open' : '')} ref={box}>
      <input
        {...rest}
        autoComplete="off"
        value={v}
        onClick={() => (setActive(-1), setOpen(true))}
        onKeyDown={onKey}
        onChange={(e) => (onChange(e.target.value), setActive(-1), setOpen(true))}
      />
      {options.length > 0 && <span className="caret combo" />}
      <Popover anchor={box} open={on} onClose={() => setOpen(false)} drop className="sel-pop">
        <div className="sel-list">
          {rows.map((o, i) => (
            <button type="button" tabIndex={-1} key={o} style={{ '--i': Math.min(i, 10) }} className={'sel-opt' + (o === v ? ' on' : '') + (i === active ? ' act' : '')} onClick={() => pick(o)}>
              <span>{o}</span>
              {o === v && <Tick />}
            </button>
          ))}
        </div>
      </Popover>
    </div>
  );
}
