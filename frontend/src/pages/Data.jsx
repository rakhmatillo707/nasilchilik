import { useState } from 'react';
import { api, useApi, fmtDate, SPECIES, qs } from '../api.js';
import { Table, Tabs, PageHeader, FormModal, RowActions, confirmDelete, StatusBadge } from '../components/ui.jsx';

export default function DataPage() {
  const [tab, setTab] = useState('breeds');
  return (
    <div>
      <PageHeader title={tab === 'breeds' ? 'Чорва зоти бўйича маълумотлар' : 'Биологик даври бўйича маълумотлар'} />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'breeds', label: 'Зоти бўйича' },
          { key: 'periods', label: 'Даври бўйича' },
        ]}
      />
      {tab === 'breeds' ? <Breeds /> : <Periods />}
    </div>
  );
}

function Breeds() {
  const [species, setSpecies] = useState('');
  const { data, loading, reload } = useApi(`/breeds${qs({ species })}`, []);
  const [edit, setEdit] = useState(null);

  return (
    <>
      <div className="toolbar">
        <select value={species} onChange={(e) => setSpecies(e.target.value)}>
          <option value="">Барча турлар</option>
          {SPECIES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <button className="btn btn-primary" onClick={() => setEdit({ species: 'қорамол', status: 'актив' })}>
          + Янги маълумот қўшиш
        </button>
      </div>
      <Table
        loading={loading}
        rows={data}
        columns={[
          { key: 'species', label: 'тури' },
          { key: 'name_cyr', label: 'зоти, кирилл' },
          { key: 'name_lat', label: 'зоти, лотин' },
          { key: 'name_ru', label: 'зоти, рус тили' },
          { key: 'status', label: 'ҳолати', render: (r) => <StatusBadge value={r.status} /> },
          { key: 'created_at', label: 'киритилган вақти', render: (r) => fmtDate(r.created_at) },
          {
            key: 'act',
            label: '',
            render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => confirmDelete(`/breeds/${r.id}`, reload)} />,
          },
        ]}
      />
      {edit && (
        <FormModal
          title="Янги маълумот қўшиш / таҳрирлаш"
          initial={edit}
          fields={[
            { name: 'species', label: 'тури', type: 'select', options: SPECIES, required: true },
            { name: 'name_cyr', label: 'зот номи, кирилл', required: true },
            { name: 'name_ru', label: 'зот номи, рус тилида' },
            { name: 'name_lat', label: 'зот номи, лотин' },
            { name: 'status', label: 'ҳолати', type: 'select', options: ['актив', 'нофаол'] },
          ]}
          onSave={(s) => (s.id ? api(`/breeds/${s.id}`, { method: 'PUT', body: s }) : api('/breeds', { method: 'POST', body: s }))}
          onClose={(saved) => {
            setEdit(null);
            if (saved) reload();
          }}
        />
      )}
    </>
  );
}

const PERIOD_NOTES = [
  'биринчи уруғлантириш куни — сигир туққан санадан кейин 40-60 кун ичида уруғлантирилади',
  'бўғозлигини 1-текшируви — сигирни уруғлантирган санасига 18-21 кун қўшиб аниқланади',
  'УЗД — 1-текширувда бўғоз деб аниқланса, уруғ қўйилган санадан 30 кун қўшиб аниқланади',
  'Ректал текшириш — уруғ қўйилган санадан 90 кун қўшиб аниқланади',
  'тахминий туғиш санаси — уруғ қўйилган санадан 278-285 кун қўшиб аниқланади',
];

function Periods() {
  const { data, loading, reload } = useApi('/periods', []);
  const [edit, setEdit] = useState(null);
  const range = (a, b) => `${a ?? ''} – ${b ?? ''} кун`;
  return (
    <>
      <div className="toolbar">
        <button className="btn btn-primary" onClick={() => setEdit({ species: '', first_insem_min: 40, first_insem_max: 60, check1_min: 18, check1_max: 21, uzd_days: 30, rectal_days: 90, birth_min: 278, birth_max: 285 })}>
          + Қўшиш
        </button>
      </div>
      <Table
        loading={loading}
        rows={data}
        columns={[
          { key: 'species', label: 'тури' },
          { key: 'first', label: '1-уруғлантириш', render: (r) => range(r.first_insem_min, r.first_insem_max) },
          { key: 'check', label: '1-текширув', render: (r) => range(r.check1_min, r.check1_max) },
          { key: 'uzd_days', label: 'УЗД', render: (r) => `${r.uzd_days} кун` },
          { key: 'rectal_days', label: 'ректал', render: (r) => `${r.rectal_days} кун` },
          { key: 'birth', label: 'туғилиш', render: (r) => range(r.birth_min, r.birth_max) },
          { key: 'created_at', label: 'киритилган вақти', render: (r) => fmtDate(r.created_at) },
          { key: 'act', label: '', render: (r) => <RowActions onEdit={() => setEdit(r)} onDelete={() => confirmDelete(`/periods/${r.id}`, reload)} /> },
        ]}
      />
      {edit && (
        <FormModal
          title="Янги маълумот қўшиш / таҳрирлаш"
          initial={edit}
          cols={2}
          fields={[
            { name: 'species', label: 'тури', type: 'select', options: SPECIES, required: true, span: 2 },
            { name: 'first_insem_min', label: 'биринчи уруғлантириш куни (дан)', type: 'number', required: true },
            { name: 'first_insem_max', label: '(гача)', type: 'number', required: true },
            { name: 'check1_min', label: 'бўғозлигини 1-текшируви, кун (дан)', type: 'number', required: true },
            { name: 'check1_max', label: '(гача)', type: 'number', required: true },
            { name: 'uzd_days', label: 'УЗД текшируви, кун', type: 'number', required: true },
            { name: 'rectal_days', label: 'Ректал текшириш, кун', type: 'number', required: true },
            { name: 'birth_min', label: 'тахминий туғиш санаси, кун (дан)', type: 'number', required: true },
            { name: 'birth_max', label: '(гача)', type: 'number', required: true },
          ]}
          onSave={(s) => (s.id ? api(`/periods/${s.id}`, { method: 'PUT', body: s }) : api('/periods', { method: 'POST', body: s }))}
          onClose={(saved) => {
            setEdit(null);
            if (saved) reload();
          }}
        >
          {() => (
            <ul className="notes">
              {PERIOD_NOTES.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </FormModal>
      )}
    </>
  );
}
