import { useEffect, useState } from 'react';
import { ask } from './dialog.jsx';

// Браузер «ўрнатиш мумкин» деган хабарни саҳифа очилиши биланоқ беради — ушлаб қоламиз
let prompt = null;
const changed = () => window.dispatchEvent(new Event('install-change'));
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  prompt = e;
  changed();
});
window.addEventListener('appinstalled', () => {
  prompt = null;
  changed();
});

const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(navigator.userAgent);

const help = () =>
  ask({
    tone: 'info',
    title: 'Иловани ўрнатиш',
    text: isIOS
      ? 'Сайтни Safari’да очинг. «Улашиш» (Поделиться / Share) тугмасини босинг, сўнг «Бош экранга қўшиш» (На экран «Домой» / Add to Home Screen) ни танланг.'
      : 'Сайтни Chrome’да очинг. Юқоридаги ⋮ менюни босинг, сўнг «Иловани ўрнатиш» ёки «Бош экранга қўшиш» (Добавить на гл. экран) ни танланг.',
    ok: 'Тушунарли',
    cancel: null,
  });

/** Телефонга (ёки компьютерга) илова қилиб ўрнатиш. Ўрнатилган бўлса ёки иложи бўлмаса кўринмайди */
export function InstallButton({ className = '' }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const h = () => redraw((n) => n + 1);
    window.addEventListener('install-change', h);
    return () => window.removeEventListener('install-change', h);
  }, []);

  if (installed() || !(prompt || isIOS || isAndroid)) return null;
  const click = async () => {
    if (!prompt) return help();
    const p = prompt;
    prompt = null; // бир хабарни икки марта ишлатиб бўлмайди
    await p.prompt();
    changed();
  };
  return (
    <button type="button" className={'install ' + className} onClick={click}>
      <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 3v9M6.5 8.8L10 12.3l3.5-3.5M4 13.5v2.2c0 .7.6 1.3 1.3 1.3h9.4c.7 0 1.3-.6 1.3-1.3v-2.2" />
      </svg>
      Иловани ўрнатиш
    </button>
  );
}
