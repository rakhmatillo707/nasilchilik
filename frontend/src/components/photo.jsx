import { useState } from 'react';
import { isPhone } from './popover.jsx';

export const Trash = () => (
  <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 6h12M8 6V4.2h4V6M5.5 6l.7 10h7.6l.7-10M8.5 9v4.5M11.5 9v4.5" />
  </svg>
);

/** Расм файлини кичрайтириб JPEG data-URL қилади; square — ўртасидан квадрат қирқилади (профиль расми) */
export function readPhoto(file, max = 900, square = false) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const side = Math.min(img.width, img.height);
      const w = square ? side : img.width;
      const h = square ? side : img.height;
      const k = Math.min(1, max / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.round(w * k);
      c.height = Math.round(h * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; // шаффоф PNG қора бўлиб қолмасин
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, (img.width - w) / 2, (img.height - h) / 2, w, h, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Бу файл расм эмас ёки очилмади'));
    };
    img.src = url;
  });
}

/** Расм танлаш: босиб ёки судраб ташлаб; катта расм кичрайтириб сақланади */
export function PhotoInput({ id, value, onChange, onError }) {
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = (file) => {
    if (!file) return;
    setBusy(true);
    readPhoto(file)
      .then(onChange, (e) => onError?.(e.message))
      .finally(() => setBusy(false));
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
