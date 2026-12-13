import { useState } from 'react';
import { isPhone } from './popover.jsx';

export const Trash = () => (
  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 6h12M8 6V4.2h4V6M5.5 6l.7 10h7.6l.7-10M8.5 9v4.5M11.5 9v4.5" />
  </svg>
);

/** Расм танлаш: босиб ёки судраб ташлаб; катта расм кичрайтириб сақланади */
export function PhotoInput({ id, value, onChange, onError }) {
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = (file) => {
    if (!file) return;
    const img = new Image();
    const url = URL.createObjectURL(file);
    const end = () => (URL.revokeObjectURL(url), setBusy(false));
    setBusy(true);
    img.onload = () => {
      const max = 900;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      onChange(c.toDataURL('image/jpeg', 0.82));
      end();
    };
    img.onerror = () => (end(), onError?.('Бу файл расм эмас ёки очилмади'));
    img.src = url;
  };
  const onFile = (e) => {
    load(e.target.files?.[0]);
    e.target.value = ''; // айни файлни қайта танлаш мумкин бўлсин
  };
  return (
    <div
      className={'photo' + (over ? ' over' : '')}
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => (e.preventDefault(), setOver(false), load(e.dataTransfer.files?.[0]))}
    >
      <label className="photo-drop">
        {value ? (
          <img key={value.length} src={value} alt="" />
        ) : (
          <span className="photo-ico">
            {busy ? (
              <span className="spin dark" />
            ) : (
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 011 1v9.5a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" />
                <circle cx="12" cy="13.3" r="3.4" />
              </svg>
            )}
          </span>
        )}
        <span className="photo-text">
          <b>{value ? 'Бошқасини танлаш' : 'Расм танлаш'}</b>
          <small>{value ? 'расм юкланди' : isPhone() ? 'камера ёки галереядан' : 'ёки шу ерга ташланг'}</small>
        </span>
        <input id={id} type="file" accept="image/*" onChange={onFile} />
      </label>
      {value && (
        <button type="button" className="icon-del" onClick={() => onChange(null)} title="Расмни ўчириш" aria-label="Расмни ўчириш">
          <Trash />
        </button>
      )}
    </div>
  );
}
