import { useEffect, useRef, useState } from 'react';

/**
 * Браузернинг confirm()/alert() ойналари ўрнига.
 * await ask({ title, text, ok, cancel, tone }) → true | false.   cancel: null — фақат битта тугма
 */
let show = null;
export const ask = (opts) => new Promise((resolve) => (show ? show({ ...opts, resolve }) : resolve(false)));

const ICONS = {
  danger: 'M4 6h12M8 6V4.2h4V6M5.5 6l.7 10h7.6l.7-10M8.5 9v4.5M11.5 9v4.5',
  warn: 'M10 3.5L17.5 16.5h-15zM10 8.5v3.5M10 14.3v.1',
  info: 'M10 2.8a7.2 7.2 0 100 14.4 7.2 7.2 0 000-14.4zM10 9.2v4.3M10 6.4v.1',
};

export function ConfirmHost() {
  const [d, setD] = useState(null);
  const [closing, setClosing] = useState(false);
  const box = useRef(null);
  const back = useRef(null);

  useEffect(() => {
    show = (opts) => {
      back.current = document.activeElement;
      setClosing(false);
      setD(opts);
    };
    return () => void (show = null);
  }, []);

  const done = (yes) => {
    if (!d || closing) return;
    setClosing(true);
    back.current?.focus?.({ preventScroll: true });
    d.resolve(yes);
    setTimeout(() => setD((cur) => (cur === d ? null : cur)), 160);
  };
  const doneRef = useRef(done);
  doneRef.current = done;

  useEffect(() => {
    if (!d) return;
    box.current.querySelector('button').focus({ preventScroll: true }); // аввал хавфсиз тугма
    const h = (e) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        e.preventDefault();
        doneRef.current(false);
      } else if (e.key === 'Tab') {
        // фокус ойнадан чиқиб кетмасин
        const b = [...box.current.querySelectorAll('button')];
        e.preventDefault();
        b[(b.indexOf(document.activeElement) + 1) % b.length].focus();
      }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [d]);

  if (!d) return null;
  const tone = d.tone || 'info';
  return (
    <div className={'ask' + (closing ? ' closing' : '')} onClick={(e) => e.target === e.currentTarget && done(false)}>
      <div className={'ask-box ' + tone} role="alertdialog" aria-modal="true" aria-labelledby="ask-title" ref={box}>
        <span className="ask-icon">
          <svg viewBox="0 0 20 20" width="28" height="28" aria-hidden="true">
            <path d={ICONS[tone]} />
          </svg>
        </span>
        <h3 id="ask-title">{d.title}</h3>
        {d.text && <p>{d.text}</p>}
        <div className="ask-actions">
          {d.cancel !== null && (
            <button type="button" className="btn" onClick={() => done(false)}>
              {d.cancel || 'Бекор қилиш'}
            </button>
          )}
          <button type="button" className={'btn ' + (tone === 'danger' ? 'btn-red' : 'btn-primary')} onClick={() => done(true)}>
            {d.ok || 'Тушунарли'}
          </button>
        </div>
      </div>
    </div>
  );
}
