import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, can, scope, useApi, today, fmtDate } from '../api.js';
import { Empty, FarmerPicker, toast, telHref } from '../components/ui.jsx';
import { Glyph, Sheet } from '../components/mobile.jsx';
import { InseminationForm, ResultForm } from './Inseminations.jsx';
import { FarmerForm } from './Farmers.jsx';

/* Телефондаги бош экран: бугун қайси чорвага қараш керак */
const KIND = {
  check: ['бўғозлик текшируви', 'amber'],
  uzd: ['УЗИ текшируви', 'blue'],
  rectal: ['ректал текширув', 'blue'],
  birth: ['туғиш вақти', 'green'],
  insem: ['уруғлантириш', 'green'],
};
const TABS = [
  ['now', 'Бугун'],
  ['late', 'Кечиккан'],
  ['soon', '14 кунда'],
];
const when = (t) =>
  t.bucket === 'late' ? `${t.late_days} кун кечикди` : t.bucket === 'soon' ? (t.in_days === 1 ? 'эртага' : `${t.in_days} кундан кейин`) : `${fmtDate(t.due_to)} гача`;
const animal = (t) => [t.species, t.tag_number, t.nickname].filter(Boolean).join(' · ');

export default function TodayPage() {
  const canEdit = can('inseminations.update');
  const canAdd = ['inseminations', 'farmers', 'market'].filter((k) => can(`${k}.create`) && !(k === 'farmers' && scope()));
  const nav = useNavigate();
  const { data, loading, error, reload } = useApi('/reports/tasks', []);
  const [tab, setTab] = useState(null);
  const [task, setTask] = useState(null);
  const [form, setForm] = useState(null); // { type, initial, farmer }
  const [adding, setAdding] = useState(false);
  const rows = (k) => (data || []).filter((t) => t.bucket === k);
  const current = tab || TABS.map(([k]) => k).find((k) => rows(k).length) || 'now';
  const list = rows(current);

  const canStart = (t) => (t.kind === 'insem' ? canAdd.includes('inseminations') : canEdit);
  const start = async (t) => {
    try {
      if (t.kind === 'insem')
        setForm({ type: 'insem', farmer: { ...t, id: t.farmer_id, full_name: t.farmer_name }, initial: { animal_id: t.id, insem_date: today() } });
      else setForm({ type: 'result', initial: await api(`/inseminations/${t.insem_id}`) });
    } catch (e) {
      toast(e.message, 'err');
    }
  };
  const closed = (saved) => (setForm(null), saved && reload());

  return (
    <div className="today">
      {can('farmers.view') && scope()?.type !== 'farmer' && (
        <div className="toolbar">
          <FarmerPicker onPick={(f) => nav(`/farmers/${f.id}`)} />
        </div>
      )}
      <div className="seg" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={current === k} className={current === k ? 'active' : ''} onClick={() => setTab(k)}>
            {label} <b className={k === 'late' && rows(k).length ? 'red' : ''}>{rows(k)[0]?.total || 0}</b>
          </button>
        ))}
      </div>
      {error ? (
        <div className="alert">
          {error} <a onClick={reload}>Қайта уриниш</a>
        </div>
      ) : loading && !data.length ? (
        <div className="peers">
          <Empty>Юкланмоқда…</Empty>
        </div>
      ) : !list.length ? (
        <div className="peers">
          <Empty>{{ now: 'Бугунга иш йўқ', late: 'Кечиккан иш йўқ', soon: 'Яқин 14 кунда иш йўқ' }[current]}</Empty>
        </div>
      ) : (
        <div className="peers">
          {list.map((t) => (
            <div key={t.id} className="peer">
              <button type="button" className="peer-main" onClick={() => setTask(t)}>
                <span className="peer-body">
                  <span className="task-line">
                    <em className={`task-kind ${KIND[t.kind][1]}`}>{KIND[t.kind][0]}</em>
                    <span className={t.bucket === 'late' ? 'task-when red' : 'task-when'}>{when(t)}</span>
                  </span>
                  <b>{t.farmer_name}</b>
                  <small>{[animal(t), t.mahalla || t.district_name].filter(Boolean).join(' · ')}</small>
                </span>
              </button>
              {t.farmer_phone && (
                <a className="peer-call" href={telHref(t.farmer_phone)} aria-label={`${t.farmer_name}: қўнғироқ`}>
                  <Glyph name="call" size={22} />
                </a>
              )}
            </div>
          ))}
          {list[0].total > list.length && <p className="peers-note">Энг яқин {list.length} та кўрсатилди, жами {list[0].total}</p>}
        </div>
      )}
      {canAdd.length > 0 && (
        <div className="page-actions">
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            + Қўшиш
          </button>
        </div>
      )}

      {task && (
        <Sheet label={animal(task)} onClose={() => setTask(null)}>
          {(close) => (
            <>
              <div className="peer-static">
                <span className="peer-body">
                  <b>{animal(task)}</b>
                  <small>
                    {KIND[task.kind][0]} · {when(task)}
                  </small>
                </span>
              </div>
              <dl className="sheet-info">
                {[
                  ['Чорвадор', task.farmer_name],
                  ['Ҳудуд', [task.district_name, task.mahalla].filter(Boolean).join(', ')],
                  ['Телефон', task.farmer_phone],
                  ['Зоти', task.breed_name],
                  ['Муддати', `${fmtDate(task.due_from)} – ${fmtDate(task.due_to)}`],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
              </dl>
              <div className="sheet-acts" onClick={(e) => e.target.closest('button, a') && close()}>
                {task.farmer_phone && (
                  <a className="act act-call" href={telHref(task.farmer_phone)}>
                    <Glyph name="call" size={18} /> Қўнғироқ
                  </a>
                )}
                {can('status.view') && (
                  <button type="button" className="act act-edit" onClick={() => nav(`/status/animal/${task.id}`)}>
                    Тарихи
                  </button>
                )}
                {canStart(task) && (
                  <button type="button" className="act act-check wide" onClick={() => start(task)}>
                    {task.kind === 'insem' ? 'Уруғлантиришни киритиш' : 'Натижани киритиш'}
                  </button>
                )}
              </div>
            </>
          )}
        </Sheet>
      )}

      {adding && (
        <Sheet label="Қўшиш" onClose={() => setAdding(false)}>
          {(close) => (
            <>
              <div className="peer-static">
                <b>Нима қўшасиз?</b>
              </div>
              <div className="menu-list">
                {[
                  ['inseminations', 'Уруғлантириш', 'чорвадорни топиб, ёзув қўшиш', () => nav('/inseminations')],
                  ['farmers', 'Янги чорвадор', 'исми, телефони, ҳудуди', () => setForm({ type: 'farmer', initial: {} })],
                  ['market', 'Сотув эълони', 'бозорга чорва қўйиш', () => nav('/market')],
                ].filter(([k]) => canAdd.includes(k)).map(([icon, label, sub, go]) => (
                  <button key={icon} type="button" className="menu-item" onClick={() => (close(), go())}>
                    <span className="menu-ico">
                      <Glyph name={icon} size={22} />
                    </span>
                    <span className="peer-body">
                      <b>{label}</b>
                      <small>{sub}</small>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </Sheet>
      )}

      {form?.type === 'insem' && <InseminationForm farmer={form.farmer} initial={form.initial} onClose={closed} />}
      {form?.type === 'result' && <ResultForm initial={form.initial} onClose={closed} />}
      {form?.type === 'farmer' && <FarmerForm initial={form.initial} onClose={(saved, row) => (setForm(null), saved && row?.id && nav(`/farmers/${row.id}`))} />}
    </div>
  );
}
