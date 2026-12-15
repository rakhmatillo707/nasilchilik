import { Glyph } from '../components/mobile.jsx';

/* Кириш саҳифасининг чап томони: тизим нима қилиши. Кунлар — қорамолнинг биологик даври (backend/src/db.js, PERIODS) */
const STAGES = [
  ['0', 'Уруғлантириш'],
  ['18–21', 'Текширув'],
  ['30', 'УЗИ'],
  ['90', 'Ректал текширув'],
  ['278–285', 'Туғиш'],
];
const PARTS = [
  ['farmers', 'Чорвадор ва чорваси', 'Вилоят, туман ва маҳалла бўйича рўйхат, ҳар бир чорванинг зоти ва насли'],
  ['semen', 'Осеменатор ва уруғ ҳисоби', 'Уруғ кирими, чиқими ва қолдиғи, буюртмалар'],
  ['market', 'Чорва бозори', 'Сотувдаги чорва: тури, зоти ва ҳудуди бўйича қидирув'],
];

export function LoginIntro() {
  return (
    <>
      <header className="intro-head">
        <div className="intro-brand">
          <img className="logo" src="/icons/logo.svg" alt="" />
          <div>
            <b>Насилчилик</b>
            <small>ахборот тизими</small>
          </div>
        </div>
        <h1>Уруғлантиришдан туғишгача, ҳар бир сана назоратда</h1>
        <p>Уруғлантирилган кунни киритасиз. Текширув, УЗИ ва туғиш муддатини тизим ўзи ҳисоблайди ва бугун қайси чорвага қараш кераклигини кўрсатади.</p>
      </header>
      <section className="intro-info" aria-label="Тизим ҳақида">
        <div className="stages">
          <h2>Сигирнинг йўли, кунларда</h2>
          <ol>
            {STAGES.map(([day, name]) => (
              <li key={name}>
                <b>{day}</b>
                <span>{name}</span>
              </li>
            ))}
          </ol>
        </div>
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
      </section>
      <Pasture />
    </>
  );
}

/** Тонг отаётган яйлов: адирлар ортидан логотипдаги сигир қараб турибди */
const Pasture = () => (
  <svg className="pasture" viewBox="0 0 800 260" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <circle cx="250" cy="176" r="62" fill="#ffd27a" />
    <path d="M0 150C120 96 220 118 330 150S560 196 800 112V260H0z" fill="#234a96" />
    <g transform="translate(532 54) scale(3)">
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
