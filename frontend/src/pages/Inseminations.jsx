import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, useApi, qs, scope, fmtDate, fmtMln, today } from '../api.js';
import { DrillReport, PageLoading, Table, FormModal, RowActions, CheckAction, confirmDelete, PageHeader, Crumbs, StatusBadge, useBreeds, activeBreeds, opts, FarmerPicker, Modal, Select, Empty, useDrill } from '../components/ui.jsx';

export function InseminationsPage() {
  const nav = useNavigate();
  const drill = useDrill();
  const [add, setAdd] = useState(false);
  return (
    <>
    <DrillReport
      endpoint="inseminations"
      actions={
        // чорвадор туман рўйхатидан танланади — тугма ҳам фақат туман ичида
        drill.district && (
          <button className="btn btn-primary" onClick={() => setAdd(true)}>
            + Янги маълумот қўшиш
          </button>
        )
      }
      toolbar={<FarmerPicker placeholder="Уруғлантириш қўшиш учун чорвадорни қидиринг: ФИШ, тел…" onPick={(f) => nav(`/inseminations/farmer/${f.id}`)} />}
      title={({ level, regionName, districtName }) =>
        level === 'resp'
          ? 'Республика бўйича уруғлантириш бўйича маълумотлар'
          : level === 'region'
          ? `${regionName} бўйича уруғлантириш бўйича маълумотлар`
          : `${districtName} бўйича уруғлантириш бўйича маълумотлар`
      }
      columns={[
        { key: 'total', label: 'сони', group: 'уруғлантирилди', num: true },
        { key: 'total_sum', minor: true, label: 'млн. сўм', group: 'уруғлантирилди', num: true, fmt: fmtMln, render: (r) => fmtMln(r.total_sum) },
        { key: 'progress', label: 'сони', group: 'жараёнда', num: true },
        { key: 'progress_sum', minor: true, label: 'млн. сўм', group: 'жараёнда', num: true, fmt: fmtMln, render: (r) => fmtMln(r.progress_sum) },
        { key: 'positive', label: 'сони', short: 'ижобий', group: 'натижаси ижобий', num: true },
        { key: 'positive_sum', minor: true, label: 'млн. сўм', group: 'натижаси ижобий', num: true, fmt: fmtMln, render: (r) => fmtMln(r.positive_sum) },
        { key: 'negative', label: 'сони', short: 'қайта', group: 'қайта уруғлантиришга', num: true },
        { key: 'negative_sum', minor: true, label: 'млн. сўм', group: 'қайта уруғлантиришга', num: true, fmt: fmtMln, render: (r) => fmtMln(r.negative_sum) },
      ]}
    >
      {(drill) => <DistrictFarmers drill={drill} />}
    </DrillReport>
    {add && <AddInsemination drill={drill} onClose={() => setAdd(false)} />}
    </>
  );
}

/** Туман саҳифасидан қўшиш: аввал чорвадор танланади, кейин уруғлантириш формаси очилади */
function AddInsemination({ drill, onClose }) {
  const nav = useNavigate();
  const { data, loading, error } = useApi(`/farmers${qs({ district_id: drill.district })}`, []);
  const [farmer, setFarmer] = useState(null);
  if (farmer)
    return <InseminationForm farmer={farmer} initial={{ insem_date: today() }} onClose={(saved) => (onClose(), saved && nav(`/inseminations/farmer/${farmer.id}`))} />;
  return (
    <Modal title="Янги маълумот қўшиш — чорвадорни танланг" width={520} onClose={onClose}>
      {error ? (
        <div className="alert">{error}</div>
      ) : !loading && !data.length ? (
        <>
          <Empty>Бу туманда чорвадор йўқ. Аввал чорвадорни қўшинг.</Empty>
          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={() => nav(`/farmers${qs({ region: drill.region, district: drill.district })}`)}>
              Чорвадорларга ўтиш
            </button>
          </div>
        </>
      ) : (
        <div className="field">
          <label htmlFor="pick_farmer">чорвадор</label>
          <Select
            id="pick_farmer"
            title="чорвадор"
            required
            disabled={loading}
            placeholder={loading ? 'Юкланмоқда…' : 'танланг…'}
            options={opts(data, (f) => [f.full_name, f.mahalla, f.phone].filter(Boolean).join(' · '))}
            value=""
            onChange={(id) => setFarmer(data.find((f) => String(f.id) === id))}
          />
        </div>
      )}
    </Modal>
  );
}

function DistrictFarmers({ drill }) {
  const nav = useNavigate();
  const { data, loading } = useApi(`/reports/inseminations/farmers${qs({ district_id: drill.district, year: drill.year })}`, []);
  return (
    <Table
      loading={loading}
      rows={data}
      totals
      onOpen={(r) => nav(`/inseminations/farmer/${r.id}`)}
      columns={[
        { key: 'mahalla', label: 'МФЙ', group: 'чорвадор' },
        { key: 'full_name', label: 'ФИШ', group: 'чорвадор' },
        { key: 'phone', label: 'тел рақами', group: 'чорвадор' },
        { key: 'animals', label: 'жами', short: 'чорва', group: 'чорва сони', num: true },
        { key: 'inseminated', label: 'уруғлан-ди', short: 'уруғланди', group: 'чорва сони', num: true },
        { key: 'positive', label: 'ижобий', short: 'ижобий', group: 'натижаси', num: true },
        { key: 'negative', label: 'салбий', short: 'салбий', group: 'натижаси', num: true },
        { key: 'progress', label: 'жараёнда', num: true },
      ]}
    />
  );
}

export function FarmerInseminations() {
  const { id } = useParams();
  const { data: f } = useApi(`/farmers/${id}`);
  const { data, loading, reload } = useApi(`/inseminations?farmer_id=${id}`, []);
  const [edit, setEdit] = useState(null);
  const [result, setResult] = useState(null);
  if (!f) return <PageLoading />;
  return (
    <div>
      <PageHeader title={`${f.district_name || ''}даги чорвадор ${f.full_name}нинг чорваси бўйича уруғлантириш маълумотлари`} short={f.full_name}>
        <button className="btn btn-primary" onClick={() => setEdit({ insem_date: today() })}>
          + Янги маълумот қўшиш
        </button>
      </PageHeader>
      {scope()?.type !== 'farmer' && <Crumbs items={[{ label: 'Уруғлантириш', to: `/inseminations?region=${f.region_id || ''}&district=${f.district_id || ''}` }, { label: f.full_name }]} />}
      <Table
        loading={loading}
        rows={data}
        columns={[
          { key: 'inseminator_name', label: 'ФИШ', group: 'осеменатор' },
          { key: 'inseminator_phone', label: 'тел рақами', minor: true, group: 'осеменатор' },
          { key: 'species', label: 'тури', group: 'чорва' },
          { key: 'animal_breed', label: 'зоти', group: 'чорва' },
          { key: 'tag_number', label: 'рақами', group: 'чорва' },
          { key: 'insem_date', label: 'сана', group: 'уруғлантирилган', render: (r) => fmtDate(r.insem_date) },
          { key: 'semen_breed', label: 'зот', group: 'уруғлантирилган' },
          { key: 'check', label: 'аниқлаш санаси', render: (r) => fmtDate(r.check1_date || r.check_end) },
          { key: 'result_status', label: 'натижаси', render: (r) => <StatusBadge value={r.check1_result === 'қайта уруғлантириш' ? 'қайта уруғлантириш' : r.result_status} /> },
          { key: 'bs', label: 'бошл', group: 'туғиш даври', render: (r) => (r.result_status === 'салбий' ? '' : fmtDate(r.birth_start)) },
          { key: 'be', label: 'якун', group: 'туғиш даври', render: (r) => (r.result_status === 'салбий' ? '' : fmtDate(r.birth_end)) },
          { key: 'birth_date', label: 'санаси', group: 'туғилди', render: (r) => fmtDate(r.birth_date) },
          { key: 'calves_count', label: 'сони', group: 'туғилди' },
          {
            key: 'act',
            label: '',
            render: (r) => (
              <RowActions onEdit={() => setEdit(r)} onDelete={() => confirmDelete(`/inseminations/${r.id}`, reload)}>
                <CheckAction onClick={() => setResult(r)} />
              </RowActions>
            ),
          },
        ]}
      />
      {edit && <InseminationForm farmer={f} initial={edit} onClose={(s) => (setEdit(null), s && reload())} />}
      {result && <ResultForm initial={result} onClose={(s) => (setResult(null), s && reload())} />}
    </div>
  );
}

export function InseminationForm({ farmer, initial, onClose }) {
  // боқувдагилар; эски ёзув таҳрирланса — унинг чорваси сотилган бўлса ҳам рўйхатда туради
  const herd = useApi(`/animals?farmer_id=${farmer.id}&sex=урғочи`, []);
  const animals = (herd.data || []).filter((a) => a.status === 'боқувда' || a.id === initial.animal_id);
  const local = useApi(`/inseminators?district_id=${farmer.district_id || ''}`, []).data || [];
  const all = useApi(`/inseminators`, []).data || [];
  const inseminators = local.length ? [...local, ...all.filter((a) => !local.some((l) => l.id === a.id))] : all;
  const breeds = useBreeds();
  const me = scope()?.type === 'inseminator' ? scope().id : null; // осеменатор фақат ўз номидан ёзади
  return (
    <FormModal
      title="Янги маълумот қўшиш / таҳрирлаш — уруғлантириш"
      width={820}
      initial={me ? { ...initial, inseminator_id: me } : initial}
      fields={(s) => {
        const animal = animals.find((a) => String(a.id) === String(s.animal_id));
        return [
          { name: 'region', label: 'вилояти', disabled: true, placeholder: farmer.region_name },
          { name: 'district', label: 'тумани', disabled: true, placeholder: farmer.district_name },
          { name: 'mahalla', label: 'МФЙ', disabled: true, placeholder: farmer.mahalla || '' },
          { name: 'farmer', label: 'Ф.И.Ш', disabled: true, placeholder: farmer.full_name },
          {
            name: 'animal_id',
            label: 'чорваси',
            type: 'select',
            required: true,
            hint: !herd.loading && !herd.error && !animals.length ? 'Бу чорвадорда урғочи чорва йўқ — аввал «Чорвадорлар» бўлимида чорва қўшинг' : '',
            options: opts(animals, (a) => `${a.species} — ${a.breed_name || ''} ${a.tag_number || ''} ${a.nickname || ''}`),
          },
          {
            name: 'inseminator_id',
            label: 'осеменатор',
            type: 'select',
            disabled: !!me,
            options: opts(inseminators, (i) => `${i.full_name} (${i.district_name || ''})`),
          },
          { name: 'insem_date', label: 'уруғлантирилган сана', type: 'date', required: true },
          { name: 'semen_batch', label: 'уруғ партияси', placeholder: '01.11.2026 №55' },
          {
            name: 'semen_breed_id',
            label: 'уруғ маълумоти (зоти)',
            type: 'select',
            options: opts(activeBreeds(breeds, s.semen_breed_id).filter((b) => !animal || b.species === animal.species), (b) => b.name_cyr),
          },
          { name: 'price', label: 'хизмат нархи, сўм', type: 'number' },
          { name: 'semen_info', label: 'уруғ ҳақида қўшимча', type: 'textarea' },
          { name: 'note', label: 'изоҳ', type: 'textarea' },
          { name: 'photo', label: 'расми', type: 'photo' },
        ];
      }}
      onSave={(s) => {
        // бошқа турдаги чорва танлангач, аввалги уруғ зоти рўйхатда кўринмайди — бирга юборилмасин
        const animal = animals.find((a) => String(a.id) === String(s.animal_id));
        const breed = breeds.find((b) => String(b.id) === String(s.semen_breed_id));
        const body = animal && breed && breed.species !== animal.species ? { ...s, semen_breed_id: null } : s;
        return s.id ? api(`/inseminations/${s.id}`, { method: 'PUT', body }) : api('/inseminations', { method: 'POST', body });
      }}
      onClose={onClose}
    />
  );
}

export function ResultForm({ initial, onClose }) {
  const plan = (d) => (d ? `режа: ${fmtDate(d)}` : '');
  return (
    <FormModal
      title={`Текширув натижалари — ${initial.tag_number || ''} ${initial.nickname || ''}`}
      width={760}
      initial={initial}
      cols={3}
      fields={(s) => [
        { name: 'check1_date', label: 'бўғозлик 1-текшируви санаси', type: 'date', hint: `режа: ${fmtDate(initial.check_start)} – ${fmtDate(initial.check_end)}` },
        { name: 'check1_result', label: 'натижаси', type: 'select', options: ['бўғоз', 'қайта уруғлантириш'] },
        { name: '_s1', type: 'spacer' },
        s.check1_result === 'бўғоз' && { name: 'uzd_date', label: 'УЗИ санаси', type: 'date', hint: plan(initial.uzd_plan) },
        s.check1_result === 'бўғоз' && { name: 'uzd_result', label: 'натижаси', type: 'select', options: ['тасдиқ', 'рад'] },
        s.check1_result === 'бўғоз' && { name: '_s2', type: 'spacer' },
        s.check1_result === 'бўғоз' && { name: 'rectal_date', label: 'ректал текширув санаси', type: 'date', hint: plan(initial.rectal_plan) },
        s.check1_result === 'бўғоз' && { name: 'rectal_result', label: 'натижаси', type: 'select', options: ['тасдиқ', 'рад'] },
        s.check1_result === 'бўғоз' && { name: '_s3', type: 'spacer' },
        s.check1_result === 'бўғоз' && { name: 'birth_date', label: 'туғилган санаси', type: 'date', hint: `тахм.: ${fmtDate(initial.birth_start)} – ${fmtDate(initial.birth_end)}` },
        s.check1_result === 'бўғоз' && { name: 'birth_result', label: 'натижаси', type: 'select', options: ['ғуножин', 'буқача', 'эгизак', 'ўлик туғилди'] },
        s.check1_result === 'бўғоз' && { name: 'calves_count', label: 'сони', type: 'number', int: true, min: 0 },
      ]}
      onSave={(s) => {
        const body = { ...s };
        if (body.check1_result !== 'бўғоз') Object.assign(body, { uzd_date: null, uzd_result: null, rectal_date: null, rectal_result: null, birth_date: null, birth_result: null, calves_count: null });
        return api(`/inseminations/${s.id}`, { method: 'PUT', body });
      }}
      onClose={onClose}
    />
  );
}

