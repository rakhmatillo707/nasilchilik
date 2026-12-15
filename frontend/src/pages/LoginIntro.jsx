import { useRef } from 'react';
import { Glyph } from '../components/mobile.jsx';

/*
 * Кириш саҳифасининг чап томони: тепада 4 та бўлим, босилганда остидаги маълумот алмашади.
 * Кунлар — қорамолнинг биологик даври (backend/src/db.js, PERIODS)
 */
const PARTS = [
  ['farmers', 'Чорвадор ва чорваси', 'Вилоят, туман ва маҳалла бўйича рўйхат, ҳар бир чорванинг зоти ва насли'],
  ['status', 'Жорий ҳолат', 'Ҳар бир сигир ҳозир қайси босқичда ва кейинги муддати қачон'],
  ['inseminators', 'Осеменаторлар', 'Хизмат ҳудуди ва бажарган ишлари'],
];
const STAGES = [
  ['0', 'Уруғлантириш'],
  ['18–21', 'Текширув'],
  ['30', 'УЗИ'],
  ['90', 'Ректал текширув'],
  ['278–285', 'Туғиш'],
];
const LEDGER = [
  ['', 'Йил бошига', '40'],
  ['+', 'Кирим', '120'],
  ['−', 'Чиқим', '95'],
  ['=', 'Қолдиқ', '65'],
];
const FILTERS = ['Тури', 'Зоти', 'Вилояти', 'Тумани', 'Ҳолати'];

export const SECTIONS = [
  {
    key: 'about',
    label: 'Тизим ҳақида',
    title: 'Уруғлантиришдан туғишгача, ҳар бир сана назоратда',
    text: 'Уруғлантирилган кунни киритасиз. Қолган муддатларни тизим ўзи ҳисоблайди ва бугун қайси чорвага қараш кераклигини кўрсатади.',
    body: (
      <ul className="parts">
        {PARTS.map(([icon, name, text]) => (
          <li key={icon}>
            <Glyph name={icon} />
            <div>
              <b>{name}</b>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ul>
    ),
  },
  {
    key: 'stages',
    label: 'Уруғлантириш',
    title: 'Сигирнинг йўли: 5 босқич, 285 кунгача',
    text: 'Ҳар бир босқич уруғлантирилган кундан саналади. Қорамол учун кунлар қуйидагича:',
    body: (
      <ol className="stages">
        {STAGES.map(([day, name]) => (
          <li key={name}>
            <b>{day}</b>
            <span>{name}</span>
          </li>
        ))}
      </ol>
    ),
  },
  {
    key: 'semen',
    label: 'Уруғ ҳисоби',
    title: 'Қолдиқ доим маълум',
    text: 'Уруғлантириш ёзилганда осеменаторнинг ҳисобидан 1 дона уруғ ўзи чиқим бўлади. Буюртмалар ҳам шу ерда юритилади.',
    body: (
      <div className="ledger">
        <small>Мисол, дона</small>
        <dl>
          {LEDGER.map(([sign, name, n]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {sign && <i>{sign}</i>}
                {n}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    ),
  },
  {
    key: 'market',
    label: 'Чорва бозори',
    title: 'Сотувдаги чорва бир жойда',
    text: 'Эълонда чорванинг расми, баҳоси ва эгасининг телефони туради. Керагини қуйидагилар бўйича топасиз:',
    body: (
      <ul className="filters-list">
        {FILTERS.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
    ),
  },
];

export function LoginIntro({ tab, setTab }) {
  const tabs = useRef(null);
  const cur = SECTIONS.find((x) => x.key === tab);
  // клавиатурада: ← → Home End
  const onKeyDown = (e) => {
    const i = SECTIONS.indexOf(cur);
    const n = SECTIONS.length;
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i + n - 1) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setTab(SECTIONS[to].key);
    tabs.current.children[to].focus();
  };
  return (
    <>
      <header className="intro-brand">
        <img className="logo" src="/icons/logo.svg" alt="" />
        <div>
          <b>Насилчилик</b>
          <small>ахборот тизими</small>
        </div>
      </header>
      <div className="intro-tabs" role="tablist" aria-label="Тизим ҳақида" ref={tabs} onKeyDown={onKeyDown}>
        {SECTIONS.map((x) => (
          <button key={x.key} id={'intro-tab-' + x.key} type="button" role="tab" aria-selected={x === cur} aria-controls="intro-panel" tabIndex={x === cur ? 0 : -1} onClick={() => setTab(x.key)}>
            {x.label}
          </button>
        ))}
      </div>
      <section className="intro-panel" id="intro-panel" role="tabpanel" aria-labelledby={'intro-tab-' + cur.key}>
        {/* key — бўлим алмашганда матн қайта чиқиб келади */}
        <div key={cur.key} className="intro-body">
          <h1>{cur.title}</h1>
          <p className="intro-text">{cur.text}</p>
          {cur.body}
        </div>
      </section>
      <Pasture />
    </>
  );
}

/** Яйлов: адирлар ортидан логотипдаги сигир қараб турибди. Қуёш бўлимга қараб силжийди (login.css, [data-tab]) */
const Pasture = () => (
  <svg className="pasture" viewBox="0 0 800 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <circle className="sun" cx="170" cy="176" r="62" fill="#ffd27a" />
    <path d="M0 150C120 96 220 118 330 150S560 196 800 112V260H0z" fill="#234a96" />
    <g transform="translate(360 86) scale(2.4)">
      <path d="M22 22C14 21 11 15 13 8c3 5 7 7 14 8zM42 22c8-1 11-7 9-14-3 5-7 7-14 8z" fill="#ffd27a" />
      <g className="ears" fill="#c9dafc">
        <path d="M20 24C13 21 7 23 5 29c5 4 11 4 16 1z" />
        <path d="M44 24c7-3 13-1 15 5-5 4-11 4-16 1z" />
      </g>
      <path d="M32 15c8 0 13 4 13 12 0 6-1 10-3 14H22c-2-4-3-8-3-14 0-8 5-12 13-12z" fill="#fff" />
      <path d="M32 15c-2 4-2 9 0 14 2-5 2-10 0-14z" fill="#c9dafc" />
      <rect x="17" y="38" width="30" height="18" rx="9" fill="#c9dafc" />
      <g fill="#173a86">
        <circle cx="25.5" cy="29.5" r="2.4" />
        <circle cx="38.5" cy="29.5" r="2.4" />
        <ellipse cx="26.5" cy="46.5" rx="2.2" ry="2.8" />
        <ellipse cx="37.5" cy="46.5" rx="2.2" ry="2.8" />
      </g>
    </g>
    <path d="M0 206C160 150 330 176 470 206S700 214 800 184V260H0z" fill="#1c3d7d" />
    <path d="M0 236C200 196 420 214 560 234S740 240 800 228V260H0z" fill="#17336a" />
  </svg>
);
