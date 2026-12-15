import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, useApi, qs, scope, fmtDate, SPECIES, ANIMAL_STATUS, SEX } from '../api.js';
import {
  DrillReport, PageLoading, Phone, InfoCard, DateInput, Select, Trash, Table, FormModal, RowActions, confirmDelete, SearchBox, PageHeader, Crumbs, StatusBadge, Tabs, FormGrid, BreedSelect, useBreeds, opts,
  useDrill, FarmerPicker,
} from '../components/ui.jsx';

// аввал 2 та ҳарф, кейин фақат 7 та рақам
const cleanPassport = (s) => {
  const [, letters, rest] = s.replace(/[^A-Za-zА-Яа-я\d]/g, '').match(/^\d*([A-Za-zА-Яа-я]{0,2})(.*)$/);
  return letters.toUpperCase() + (letters.length === 2 ? rest.replace(/\D/g, '').slice(0, 7) : '');
};
export const PASSPORT = { clean: cleanPassport, pattern: '[A-Za-zА-Яа-я]{2}\\s?\\d{7}', hint: 'масалан: AB1234567' };
export const PINFL = { pattern: '\\d{14}', inputMode: 'numeric', hint: '14 та рақам', clean: (s) => s.replace(/\D/g, '').slice(0, 14) };
export const LOCATION = { placeholder: '40.9, 72.2', clean: (s) => s.replace(/[^\d.,\s-]/g, '') };
export const PHONE = { inputMode: 'tel', clean: (s) => s.replace(/[^\d+\s()-]/g, ''), placeholder: '+998 90 123 45 67' };

export function FarmersPage() {
  const nav = useNavigate();
  const drill = useDrill();
  const [add, setAdd] = useState(null);
  return (
    <>
    <DrillReport
      endpoint="farmers"
      byYear={false}
      actions={
        // ёзув туманга қўшилади — тугма ҳам фақат туман ичида
        drill.district && (
          <button className="btn btn-primary" onClick={() => setAdd({ region_id: drill.region, district_id: drill.district })}>
            + Янги чорвадор қўшиш
          </button>
        )
      }
      toolbar={drill.district ? null : <FarmerPicker onPick={(f) => nav(`/farmers/${f.id}`)} />}
      title={({ level, regionName, districtName }) =>
        level === 'resp'
          ? 'Республика бўйича чорвадорлар маълумотлари'
          : level === 'region'
          ? `${regionName} бўйича чорвадорлар маълумотлари`
          : `${districtName} бўйича чорвадорлар тўғрисида маълумотлар`
      }
      columns={[
        { key: 'count', label: 'сони', short: 'чорвадор', num: true },
        { key: 'cattle', label: 'қорамол сони', short: 'қорамол', num: true },
        { key: 'sheep', label: 'қўй сони', short: 'қўй', num: true },
      ]}
    >
      {(drill) => <FarmerList drill={drill} />}
    </DrillReport>
      {add && <FarmerForm initial={add} onClose={(saved, row) => (setAdd(null), saved && row?.id && nav(`/farmers/${row.id}`))} />}
    </>
  );
}

function FarmerList({ drill }) {
  const nav = useNavigate();
  const [search, setSearch] = useState('');
  const { data, loading, reload } = useApi(`/farmers${qs({ district_id: drill.district, search })}`, []);
  const [edit, setEdit] = useState(null);
  return (
    <>
      <div className="toolbar">
        <SearchBox value={search} onChange={setSearch} />
      </div>
      <Table
        loading={loading}
        rows={data}
        totals
        onOpen={(r) => nav(`/farmers/${r.id}`)}
        columns={[
          { key: 'mahalla', label: 'МФЙ' },
          { key: 'full_name', label: 'ФИШ' },
          { key: 'phone', label: 'тел рақами' },
          { key: 'cattle_count', label: 'қорамол сони', short: 'қорамол', num: true },
          { key: 'sheep_count', label: 'қўй сони', short: 'қўй', num: true },
          { key: 'act', label: '', render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => confirmDelete(`/farmers/${r.id}`, reload)} /> },
        ]}
      />
      {edit && <FarmerForm initial={edit} onClose={(s) => (setEdit(null), s && reload())} />}
    </>
  );
}

export function FarmerForm({ initial, onClose }) {
  const mahallas = useApi(`/mahallas${qs({ district_id: initial.district_id })}`, []).data || [];
  return (
    <FormModal
      title="Янги маълумот қўшиш / таҳрирлаш"
      initial={initial}
      fields={[
        { name: 'full_name', label: 'Ф.И.Ш', required: true, span: 2 },
        { name: 'passport', label: 'паспорт серияси ва рақами', ...PASSPORT },
        { name: 'birth_date', label: 'туғилган санаси', type: 'date' },
        { name: 'pinfl', label: 'ЖШШИР', ...PINFL },
        { name: 'phone', label: 'телефон рақами', ...PHONE },
        { name: 'region_id', label: 'вилоят', type: 'region', required: true },
        { name: 'district_id', label: 'тумани', type: 'district', required: true },
        { name: 'mahalla', label: 'МФЙ', type: 'datalist', options: mahallas },
        { name: 'address', label: 'манзили' },
        { name: 'location', label: 'локацияси', ...LOCATION },
      ]}
      onSave={(s) => (s.id ? api(`/farmers/${s.id}`, { method: 'PUT', body: s }) : api('/farmers', { method: 'POST', body: s }))}
      onClose={onClose}
    />
  );
}

export function FarmerDetail() {
  const { id } = useParams();
  const { data: f, reload: reloadFarmer } = useApi(`/farmers/${id}`);
  const [breed, setBreed] = useState('');
  const { data, loading, reload } = useApi(`/animals${qs({ farmer_id: id, breed_id: breed })}`, []);
  const breeds = useBreeds();
  const [edit, setEdit] = useState(null);
  const [editFarmer, setEditFarmer] = useState(false);
  if (!f) return <PageLoading />;
  return (
    <div>
      <PageHeader title={`Чорвадор ${f.full_name}нинг чорва маълумотлари`} short={f.full_name}>
        {!scope() && <button className="btn" onClick={() => setEditFarmer(true)}>Маълумотни таҳрирлаш</button>}
      </PageHeader>
      {scope()?.type !== 'farmer' && <Crumbs items={[{ label: 'Чорвадорлар', to: `/farmers?region=${f.region_id || ''}&district=${f.district_id || ''}` }, { label: f.full_name }]} />}
      <InfoCard data={f}>
        <dl>
          <dt>Ҳудуд</dt><dd>{[f.region_name, f.district_name, f.mahalla].filter(Boolean).join(', ')}</dd>
          <dt>Манзил</dt><dd>{f.address}</dd>
          <dt>Телефон</dt><dd><Phone value={f.phone} /></dd>
          {scope()?.type !== 'inseminator' && <><dt>Паспорт / ЖШШИР</dt><dd>{[f.passport, f.pinfl].filter(Boolean).join(' / ')}</dd></>}
        </dl>
      </InfoCard>
      <div className="toolbar">
        <Select empty="зоти бўйича: барчаси" options={opts(breeds, (b) => `${b.species} — ${b.name_cyr}`)} value={breed} onChange={setBreed} />
        <button className="btn btn-primary" onClick={() => setEdit({ farmer_id: Number(id), species: 'қорамол', sex: 'урғочи', status: 'боқувда', mother: {}, father: {}, calves: [] })}>
          + Янги маълумот қўшиш
        </button>
      </div>
      <Table
        loading={loading}
        rows={data}
        columns={[
          { key: 'species', label: 'тури' },
          { key: 'breed_name', label: 'зоти' },
          { key: 'nickname', label: 'лақаби' },
          { key: 'sex', label: 'жинси' },
          { key: 'tag_number', label: 'рақами' },
          { key: 'birth_year', label: 'туғилган йили' },
          { key: 'mb', label: 'зоти', group: 'онаси', render: (r) => r.mother_breed || 'номаълум' },
          { key: 'my', label: 'туғ. йили', group: 'онаси', render: (r) => r.mother?.birth_year || '' },
          { key: 'fb', label: 'зоти', group: 'отаси', render: (r) => r.father_breed || 'номаълум' },
          { key: 'fy', label: 'туғ. йили', group: 'отаси', render: (r) => r.father?.birth_year || '' },
          { key: 'calves_count', label: 'бузоқ сони', num: true },
          { key: 'status', label: 'ҳозирда', render: (r) => <StatusBadge value={r.status} /> },
          { key: 'act', label: '', render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => confirmDelete(`/animals/${r.id}`, reload)} /> },
        ]}
      />
      {edit && <AnimalForm initial={edit} farmerId={id} onClose={(s) => (setEdit(null), s && reload())} />}
      {editFarmer && <FarmerForm initial={f} onClose={(s) => (setEditFarmer(false), s && reloadFarmer())} />}
    </div>
  );
}

const PARENT_STATUS = ['боқаябман', 'сотилган', 'сўйилган', 'номаълум'];

export function AnimalForm({ initial, farmerId, onClose }) {
  const [sub, setSub] = useState('mother');
  const own = useApi(`/animals?farmer_id=${farmerId}`, []).data || [];
  return (
    <FormModal
      title="Янги маълумот қўшиш / таҳрирлаш — Чорва"
      width={900}
      cols={3}
      initial={{ mother: {}, father: {}, calves: [], ...initial }}
      fields={(s) => [
        { name: 'species', label: 'тури', type: 'select', options: SPECIES, required: true },
        { name: 'breed_id', label: 'зоти', type: 'breed' },
        { name: 'nickname', label: 'лақаби' },
        { name: 'sex', label: 'жинси', type: 'select', options: SEX, required: true },
        { name: 'tag_number', label: 'рақами' },
        { name: 'birth_year', label: 'туғилган йили', type: 'year' },
        { name: 'color', label: 'ранги' },
        { name: 'status', label: 'ҳозирда', type: 'select', options: ANIMAL_STATUS },
        s.sex === 'урғочи' && { name: 'last_calving_date', label: 'охирги туққан санаси', type: 'date' },
        { name: 'notes', label: 'қўшимча маълумот', type: 'textarea', span: 2 },
        { name: 'photo', label: 'расми', type: 'photo' },
      ]}
      onSave={(s) => (s.id ? api(`/animals/${s.id}`, { method: 'PUT', body: s }) : api('/animals', { method: 'POST', body: s }))}
      onClose={onClose}
    >
      {(s, set) => (
        <div className="sub-block">
          <Tabs
            value={sub}
            onChange={setSub}
            tabs={[
              { key: 'mother', label: 'Онаси' },
              { key: 'father', label: 'Отаси' },
              { key: 'calves', label: `Бузоқлари (${(s.calves || []).length})` },
            ]}
          />
          {sub === 'mother' && (
            <ParentForm
              value={s.mother || {}}
              species={s.species}
              candidates={own.filter((a) => a.sex === 'урғочи' && a.id !== s.id)}
              onChange={(v) => set('mother', v)}
            />
          )}
          {sub === 'father' && (
            <ParentForm
              value={s.father || {}}
              species={s.species}
              candidates={own.filter((a) => a.sex !== 'урғочи' && a.id !== s.id)}
              onChange={(v) => set('father', v)}
            />
          )}
          {sub === 'calves' && <CalvesEditor species={s.species} calves={s.calves || []} onChange={(v) => set('calves', v)} />}
        </div>
      )}
    </FormModal>
  );
}

function ParentForm({ value, onChange, species, candidates }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  const pickOwn = (id) => {
    const a = candidates.find((c) => String(c.id) === String(id));
    if (!a) return set('animal_id', '');
    onChange({ ...value, animal_id: a.id, breed_id: a.breed_id, number: a.tag_number, nickname: a.nickname, birth_year: a.birth_year, color: a.color });
  };
  return (
    <>
      <FormGrid
        cols={3}
        value={value}
        onChange={(k, v) => (k === 'animal_id' ? pickOwn(v) : set(k, v))}
        fields={[
          { name: 'status', label: 'ҳозирда', type: 'select', options: PARENT_STATUS },
          value.status === 'боқаябман' && {
            name: 'animal_id',
            label: 'ўзимдаги чорвадан танлаш',
            type: 'select',
            options: opts(candidates, (c) => `${c.tag_number || '—'} ${c.nickname || ''} (${c.breed_name || c.species})`),
            hint: 'боқаябман танланса ўзида бор чорва рўйхати чиқади',
          },
        ]}
      />
      <div className="form-grid cols-3">
        <div className="field">
          <label>зоти</label>
          <BreedSelect species={species} value={value.breed_id} onChange={(v) => set('breed_id', v)} />
        </div>
      </div>
      <FormGrid
        cols={3}
        value={value}
        onChange={set}
        fields={[
          { name: 'number', label: 'рақами' },
          { name: 'nickname', label: 'лақаби' },
          { name: 'birth_year', label: 'туғилган йили', type: 'year' },
          { name: 'color', label: 'ранги' },
          { name: 'notes', label: 'қўшимча маълумот', span: 2 },
        ]}
      />
    </>
  );
}

function CalvesEditor({ calves, onChange, species }) {
  const upd = (i, patch) => onChange(calves.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div>
      <table className="table compact edit">
        <thead>
          <tr>
            <th>№</th>
            <th>туққан санаси</th>
            <th>отаси зоти</th>
            <th>жинси</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {calves.map((c, i) => (
            <tr key={i}>
              <td className="c-n">{i + 1}</td>
              <td data-label="туққан санаси">
                <DateInput value={c.birth_date} onChange={(v) => upd(i, { birth_date: v })} />
              </td>
              <td data-label="отаси зоти">
                <BreedSelect species={species} value={c.father_breed_id} onChange={(v) => upd(i, { father_breed_id: v })} />
              </td>
              <td data-label="жинси">
                <Select options={['урғочи', 'эркак']} value={c.sex} onChange={(v) => upd(i, { sex: v })} />
              </td>
              <td className="c-del">
                <button type="button" className="icon-del" title="Қаторни ўчириш" aria-label="Қаторни ўчириш" onClick={() => onChange(calves.filter((_, j) => j !== i))}>
                  <Trash />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="btn btn-sm" onClick={() => onChange([...calves, {}])}>
        + бузоқ қўшиш
      </button>
    </div>
  );
}
