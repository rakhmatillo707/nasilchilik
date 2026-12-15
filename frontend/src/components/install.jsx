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

const APK = '/Nasilchilik.apk'; // frontend/public ичида, янгилаш: mobile/README.md

const iosHelp = () =>
  ask({
    tone: 'info',
    title: 'Иловани ўрнатиш',
    text: 'Сайтни Safari’да очинг. «Улашиш» (Поделиться / Share) тугмасини босинг, сўнг «Бош экранга қўшиш» (На экран «Домой» / Add to Home Screen) ни танланг.',
    ok: 'Тушунарли',
    cancel: null,
  });

const apkHelp = () =>
  ask({
    tone: 'info',
    title: 'Илова юкланмоқда',
    text: 'Юклаб бўлгач, «Nasilchilik.apk» файлини очинг ва «Ўрнатиш» (Установить) ни босинг. Телефон «номаълум манба» деб сўраса — рухсат беринг.',
    ok: 'Тушунарли',
    cancel: null,
  });

const Icon = () => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 3v9M6.5 8.8L10 12.3l3.5-3.5M4 13.5v2.2c0 .7.6 1.3 1.3 1.3h9.4c.7 0 1.3-.6 1.3-1.3v-2.2" />
  </svg>
);

/** Android — APK юкланади, iPhone — йўриқнома, компьютер — браузер орқали ўрнатиш. Ўрнатилган бўлса ёки иложи бўлмаса кўринмайди */
export function InstallButton({ className = '' }) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const h = () => redraw((n) => n + 1);
    window.addEventListener('install-change', h);
    return () => window.removeEventListener('install-change', h);
  }, []);

  if (installed() || !(prompt || isIOS || isAndroid)) return null;
  if (isAndroid)
    return (
      <a className={'install ' + className} href={APK} download="Nasilchilik.apk" onClick={apkHelp}>
        <Icon />
        Иловани юклаб олиш
      </a>
    );
  const click = async () => {
    if (!prompt) return iosHelp();
    const p = prompt;
    prompt = null; // бир хабарни икки марта ишлатиб бўлмайди
    await p.prompt();
    changed();
  };
  return (
    <button type="button" className={'install ' + className} onClick={click}>
      <Icon />
      Иловани ўрнатиш
    </button>
  );
}
