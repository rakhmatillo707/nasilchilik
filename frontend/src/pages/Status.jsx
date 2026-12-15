import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { can, useApi, qs, scope, fmtDate, today } from '../api.js';
import { DrillReport, PageLoading, Table, PageHeader, Crumbs, StatusBadge, Tabs, Badge, RowActions, CheckAction, FarmerPicker } from '../components/ui.jsx';
import { ResultForm, InseminationForm } from './Inseminations.jsx';

const ST = { before: ['уруғлантиришгача', 'amber'], inseminated: ['уруғлантирилган', 'green'], overdue: ['муддати ўтган', 'red'], male: ['эркак', 'blue'] };
const StBadge = ({ st }) => (ST[st] ? <Badge tone={ST[st][1]}>{ST[st][0]}</Badge> : null);
const d = fmtDate;
const dash = (v) => v || '-';

function SexTabs() {
  const [sp, setSp] = useSearchParams();
  const sex = sp.get('sex') || 'female';
  return (
    <Tabs
      value={sex}
      onChange={(v) => {
        const n = new URLSearchParams(sp);
        v === 'female' ? n.delete('sex') : n.set('sex', v);
        setSp(n);
      }}
      tabs={[
        { key: 'female', label: 'Урғочи ҳайвонлар' },
        { key: 'male', label: 'Эркак ҳайвонлар' },
      ]}
    />
  );
}

export function StatusPage() {
  const [sp] = useSearchParams();
  const sex = sp.get('sex') || 'female';
  const female = sex === 'female';
  const nav = useNavigate();
  return (
    <div>
      <SexTabs />
      <DrillReport
        endpoint="status"
        byYear={false}
        toolbar={<FarmerPicker onPick={(f) => nav(`/status/farmer/${f.id}${female ? '' : '?sex=male'}`)} />}
        extra={{ sex }}
        title={({ level, regionName, districtName }) =>
          level === 'resp'
            ? 'Республика бўйича чорва ҳайвонларидаги жорий ҳолат бўйича маълумот'
            : level === 'region'
            ? `${regionName} бўйича чорва ҳайвонларининг жорий ҳолати`
            : `${districtName} бўйича чорва ҳайвонларининг жорий ҳолати`
        }
        columns={[
          { key: 'farmers', label: 'чорвадор', short: 'чорвадор', group: 'жами', num: true },
          { key: 'animals', label: 'чорва', short: 'чорва', group: 'жами', num: true },
          ...(female
            ? [
                { key: 'before', label: 'гача', short: 'уруғлантиришгача', group: 'шундан, уруғлантириш', num: true },
                { key: 'overdue', label: 'ўтган', short: 'муддати ўтган', group: 'шундан, уруғлантириш', num: true },
                { key: 'inseminated', label: 'уруғлантирилди', num: true },
              ]
            : []),
        ]}
      >
        {(drill) => <StatusFarmers drill={drill} sex={sex} />}
      </DrillReport>
    </div>
  );
}

function StatusFarmers({ drill, sex }) {
  const nav = useNavigate();
  const { data, loading } = useApi(`/reports/status/farmers${qs({ district_id: drill.district, sex })}`, []);
  const female = sex === 'female';
  return (
    <Table
      loading={loading}
      rows={data}
      totals
      onOpen={(r) => nav(`/status/farmer/${r.id}${female ? '' : '?sex=male'}`)}
      columns={[
        { key: 'mahalla', label: 'МФЙ' },
        { key: 'full_name', label: 'Чорвадор' },
        { key: 'animals', label: 'жами чорва сони', num: true },
        ...(female
          ? [
              { key: 'before', label: 'уруғлантиришгача', num: true },
              { key: 'inseminated', label: 'уруғлантирилган', num: true },
              { key: 'overdue', label: 'уруғлантириш ўтган', num: true },
            ]
          : []),
      ]}
    />
  );
}

/** Уруғлантириш босқичлари устунлари (режа ёки ҳақиқий сана) */
const stageColumns = (src = (r) => r) => [
  { key: 'insem_date', label: 'уруғланти-рилган сана', render: (r) => dash(d(src(r).insem_date)) },
  { key: 'cs', label: 'бошл.', group: 'текшириш саналари', render: (r) => dash(d(src(r).check_start)) },
  { key: 'ce', label: 'якун.', group: 'текшириш саналари', render: (r) => dash(d(src(r).check_end)) },
  { key: 'c1d', label: 'санаси', group: 'текширув', render: (r) => dash(d(src(r).check1_date)) },
  { key: 'c1r', label: 'натижаси', group: 'текширув', render: (r) => <StatusBadge value={src(r).check1_result} /> || '-' },
  { key: 'ud', label: 'санаси', group: 'УЗИ', render: (r) => dash(d(src(r).uzd_date) || (src(r).check1_result === 'бўғоз' ? <i className="muted">{d(src(r).uzd_plan)}</i> : '')) },
  { key: 'ur', label: 'натижаси', group: 'УЗИ', render: (r) => <StatusBadge value={src(r).uzd_result} /> },
  { key: 'rd', label: 'санаси', group: 'ректал текширув', render: (r) => dash(d(src(r).rectal_date) || (src(r).check1_result === 'бўғоз' ? <i className="muted">{d(src(r).rectal_plan)}</i> : '')) },
  { key: 'rr', label: 'натижаси', group: 'ректал текширув', render: (r) => <StatusBadge value={src(r).rectal_result} /> },
  { key: 'bp', label: 'тахм. туғиш санаси', render: (r) => (src(r).check1_result === 'бўғоз' ? `${d(src(r).birth_start)} – ${d(src(r).birth_end)}` : '-') },
  { key: 'bd', label: 'санаси', group: 'туғилган', render: (r) => dash(d(src(r).birth_date)) },
  { key: 'br', label: 'натижаси', group: 'туғилган', render: (r) => dash(src(r).birth_result) },
];

export function StatusFarmer() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const sex = sp.get('sex') || 'female';
  const nav = useNavigate();
  const { data: f } = useApi(`/farmers/${id}`);
  const { data, loading } = useApi(`/reports/status/animals${qs({ farmer_id: id, sex })}`, []);
  if (!f) return <PageLoading />;
  const female = sex === 'female';
  return (
    <div>
      <PageHeader title={`${f.region_name || ''} ${f.district_name || ''}даги чорвадор ${f.full_name}нинг чорва ҳайвонларининг жорий ҳолати`} short={f.full_name} />
      {scope()?.type === 'farmer' ? (
        <SexTabs />
      ) : (
        <Crumbs items={[{ label: 'Жорий ҳолат', to: `/status?region=${f.region_id || ''}&district=${f.district_id || ''}${female ? '' : '&sex=male'}` }, { label: f.full_name }]} />
      )}
      <Table
        loading={loading}
        rows={data}
        onOpen={(r) => nav(`/status/animal/${r.id}`)}
        columns={[
          { key: 'species', label: 'тури' },
          { key: 'breed_name', label: 'зоти' },
          { key: 'nickname', label: 'лақаби' },
          { key: 'sex', label: 'жинси' },
          { key: 'tag_number', label: 'рақами' },
          { key: 'birth_year', label: 'туғилган йили' },
          ...(female
            ? [
                { key: 'st', label: 'ҳолат', render: (r) => <StBadge st={r.st} /> },
                { key: 'last_calving_date', label: 'охирги туққан санаси', render: (r) => dash(d(r.last_calving_date)) },
                { key: 'next_insem_date', label: 'келгуси уруғ-лантириш санаси', render: (r) => dash(d(r.next_insem_date)) },
                ...stageColumns(),
              ]
            : []),
        ]}
      />
    </div>
  );
}

export function StatusAnimal() {
  const { id } = useParams();
  const { data: a, reload: reloadAnimal } = useApi(`/animals/${id}`);
  const { data: f } = useApi(a ? `/farmers/${a.farmer_id}` : null);
  const { data, loading, reload } = useApi(`/inseminations?animal_id=${id}`, []);
  const [check, setCheck] = useState(null);
  const [add, setAdd] = useState(null);
  if (!a || !f) return <PageLoading />;
  const rows = [...(data || [])].reverse();
  const female = a.sex === 'урғочи';
  const refresh = () => (reload(), reloadAnimal()); // туғилган сана чорванинг охирги туққан санасини ўзгартиради
  // шу уруғлантиришдан олдинги охирги туғиш
  const calvedBefore = (r) => [a.last_calving_date, ...rows.map((x) => x.birth_date)].filter((x) => x && x < r.insem_date).sort().pop();
  return (
    <div>
      <PageHeader title={`${a.breed_name || ''} зот ${a.nickname || ''} лақабли ${a.tag_number || ''} рақамли чорванинг жорий ҳолати`} short={[a.species, a.tag_number, a.nickname].filter(Boolean).join(' · ')}>
        {female && can('inseminations.create') && (
          <button className="btn btn-primary" onClick={() => setAdd({ animal_id: a.id, insem_date: today() })}>
            + Уруғлантириш қўшиш
          </button>
        )}
      </PageHeader>
      <Crumbs
        items={[
          { label: 'Жорий ҳолат', to: `/status?region=${f.region_id || ''}&district=${f.district_id || ''}${female ? '' : '&sex=male'}` },
          { label: f.full_name, to: `/status/farmer/${f.id}${female ? '' : '?sex=male'}` },
          { label: a.tag_number || a.nickname || '#' + a.id },
        ]}
      />
      <Table
        loading={loading}
        rows={rows}
        empty="Бу чорва ҳали уруғлантирилмаган"
        columns={[
          { key: 'lc', label: 'охирги туққан санаси', render: (r) => dash(d(calvedBefore(r))) },
          { key: 'inseminator_name', label: 'осеменатор' },
          ...stageColumns(),
          {
            key: 'act',
            label: '',
            render: (r) => (
              <RowActions>
                <CheckAction onClick={() => setCheck(r)} />
              </RowActions>
            ),
          },
        ]}
      />
      {check && <ResultForm initial={check} onClose={(s) => (setCheck(null), s && refresh())} />}
      {add && <InseminationForm farmer={f} initial={add} onClose={(s) => (setAdd(null), s && refresh())} />}
    </div>
  );
}
