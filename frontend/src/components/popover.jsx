import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

// телефонда ойнача пастдан чиқади, клавиатура ўзидан-ўзи очилмайди
export const isPhone = () => window.matchMedia('(max-width: 600px)').matches;
// styles.css даги мобил кўриниш шарти билан бир хил
export const MOBILE = '(max-width: 900px), (max-width: 1000px) and (max-height: 500px)';
export const isMobile = () => window.matchMedia(MOBILE).matches;

/**
 * Пастдан чиққан ойнани бармоқ билан пастга суриб ёпиш. Ичидаги рўйхат сурилган бўлса — аввал рўйхат бошига қайтади.
 * on — ойна очиқ ва суриш ишлайдими
 */
export function useSwipeClose(panel, on, close) {
  const done = useRef(close);
  done.current = close;
  useEffect(() => {
    const p = panel.current;
    if (!on || !p) return;
    p.style.transform = p.style.transition = '';
    let s = null; // бошланган суриш
    const scrolled = (el) => {
      for (; el; el = el.parentElement) {
        if (el.scrollTop > 0) return true;
        if (el === p) return false;
      }
    };
    const start = (e) => {
      s = e.touches.length === 1 && !scrolled(e.target) ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp, dy: 0, v: 0, drag: false } : null;
    };
    const move = (e) => {
      if (!s) return;
      const dx = e.touches[0].clientX - s.x;
      const dy = e.touches[0].clientY - s.y;
      if (!s.drag) {
        if (Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
        if (dy <= Math.abs(dx) || !e.cancelable) return void (s = null); // ёнга ёки юқорига — бу ёпиш эмас
        s.drag = true;
        p.style.transition = 'none';
      }
      e.preventDefault();
      const y = Math.max(0, dy);
      s.v = (y - s.dy) / Math.max(1, e.timeStamp - s.t); // px/ms
      s.t = e.timeStamp;
      s.dy = y;
      p.style.transform = `translateY(${y}px)`;
    };
    const end = (e) => {
      const g = s;
      s = null;
      if (!g?.drag) return;
      const flick = g.v > 0.5 && e.timeStamp - g.t < 80;
      // ёпилиш анимацияси ойна турган жойдан давом этади
      if (e.type === 'touchend' && (flick || g.dy > Math.min(110, p.offsetHeight / 3))) return done.current();
      p.style.transition = 'transform .2s ease-out';
      p.style.transform = '';
    };
    p.addEventListener('touchstart', start, { passive: true });
    p.addEventListener('touchmove', move, { passive: false });
    p.addEventListener('touchend', end);
    p.addEventListener('touchcancel', end);
    return () => {
      p.removeEventListener('touchstart', start);
      p.removeEventListener('touchmove', move);
      p.removeEventListener('touchend', end);
      p.removeEventListener('touchcancel', end);
    };
  }, [on]); // eslint-disable-line
}

/**
 * Очиладиган ойнача: компьютерда майдон остида, телефонда пастдан.
 * match — эни майдондан кичик бўлмайди; drop — телефонда ҳам майдон остида қолади (ёзиб туриладиган майдонлар учун)
 */
export function Popover({ anchor, open, onClose, children, match = false, drop = false, className = '' }) {
  const panel = useRef(null);
  const [shown, setShown] = useState(open);
  const [pos, setPos] = useState({});
  if (open && !shown) setShown(true);
  useSwipeClose(panel, open && shown && !drop && isPhone(), onClose);

  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => setShown(false), 150);
    return () => clearTimeout(t);
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    const vv = window.visualViewport;
    const place = () => {
      const a = anchor.current?.getBoundingClientRect();
      const p = panel.current;
      if (!a || !p) return;
      if (match) p.style.minWidth = a.width + 'px';
      if (drop) p.style.width = a.width + 'px';
      const [w, h] = [p.offsetWidth, p.offsetHeight];
      const bottom = window.innerHeight;
      const up = a.bottom + 6 + h > bottom && a.top - 6 - h > 0;
      setPos({
        left: Math.max(8, Math.min(a.left, document.documentElement.clientWidth - w - 8)),
        top: up ? a.top - 6 - h : drop ? a.bottom + 6 : Math.max(8, Math.min(a.bottom + 6, bottom - h - 8)),
        '--kb': (vv ? Math.max(0, bottom - vv.height - vv.offsetTop) : 0) + 'px', // телефон клавиатураси баландлиги
      });
    };
    place();
    // майдон силжиса (саҳифа сурилса, форма анимацияси тугаса, клавиатура чиқса) — ойнача ортидан боради
    let last = '';
    let raf = 0;
    const follow = () => {
      const a = anchor.current?.getBoundingClientRect();
      const p = panel.current;
      const now = a && p ? [a.left, a.top, a.width, a.height, p.offsetWidth, p.offsetHeight, window.innerWidth, window.innerHeight, vv?.height, vv?.offsetTop].join() : '';
      if (now !== last) place();
      last = now;
      raf = requestAnimationFrame(follow);
    };
    raf = requestAnimationFrame(follow);
    const outside = (e) => !panel.current?.contains(e.target) && !anchor.current?.contains(e.target) && onClose();
    // Esc фақат шу ойначани ёпади, орқадаги формани эмас
    const esc = (e) => e.key === 'Escape' && (e.stopImmediatePropagation(), e.preventDefault(), onClose());
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', esc, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', esc, true);
    };
  }, [open, shown]); // eslint-disable-line

  if (!shown) return null;
  return createPortal(
    <div className={'pop ' + className + (drop ? ' drop' : '') + (open ? '' : ' closing')} onClick={(e) => e.stopPropagation()}>
      <div className="pop-shade" onClick={() => onClose()} />
      <div className="pop-panel" ref={panel} style={pos} onMouseDown={(e) => e.target.tagName !== 'INPUT' && e.preventDefault()}>
        {children}
      </div>
    </div>,
    document.body
  );
}
