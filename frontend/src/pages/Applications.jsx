import { useState } from 'react';
import { api, fmtDate, useApi } from '../api.js';
import { ask, FormModal, PageHeader, Phone, RowActions, Table, Tabs, toast } from '../components/ui.jsx';
import { roleOpts } from './Users.jsx';

/* Сайтдан келган аризалар: тасдиқланса фойдаланувчи яратилади, логин ва пароли SMS орқали кетади */
const TABS = [
  { key: 'new', label: 'Янги' },
  { key: 'approved', label: 'Тасдиқланган' },
  { key: 'rejected', label: 'Рад этилган' },
];
const EMPTY = { new: 'Янги ариза йўқ', approved: 'Тасдиқланган ариза йўқ', rejected: 'Рад этилган ариза йўқ' };
/** Менюдаги янги аризалар сони янгилансин */
const changed = () => window.dispatchEvent(new Event('applications'));

export default function ApplicationsPage() {
  const [tab, setTab] = useState('new');
  const { data, loading, error, reload } = useApi(`/applications?status=${tab}`, []);
  const roles = useApi('/roles', []).data;
  const [edit, setEdit] = useState(null);
  const rows = data.filter((r) => r.status === tab); // бўлим алмашганда эскилари кўриниб турмасин
  const refresh = () => (reload(), changed());

  const approve = async ({ id, full_name, position, role }) => {
    const r = await api(`/applications/${id}/approve`, { method: 'POST', body: { full_name, position, role } });
    if (r.sms_test) toast(`Синов режими: SMS ҳақиқатда кетмади. Логин: ${r.username}`);
    else if (r.sms) toast('Логин ва парол SMS орқали юборилди');
    else toast(`SMS кетмади. Логин: ${r.username}, паролини «Фойдаланувчилар» бўлимидан кўриб, ўзингиз айтинг`, 'err');
    return r;
  };
  const reject = async (r) => {
    if (!(await ask({ tone: 'danger', title: 'Ариза рад этилсинми?', text: `«${r.full_name}» тизимга кира олмайди. Унга SMS юборилмайди.`, ok: 'Рад этиш' }))) return;
    try {
      await api(`/applications/${r.id}/reject`, { method: 'POST' });
      toast('Ариза рад этилди');
    } catch (e) {
      toast(e.message, 'err');
    }
    refresh();
  };

  return (
    <div>
      <PageHeader title="Аризалар" />
      <Tabs tabs={TABS} value={tab} onChange={setTab} />
      {error && <div className="alert">{error}</div>}
      <Table
        loading={loading || (data.length > 0 && !rows.length)}
        rows={rows}
        empty={EMPTY[tab]}
        columns={[
          { key: 'full_name', label: 'Ф.И.Ш' },
          { key: 'phone', label: 'телефон рақами', render: (r) => <Phone value={'+' + r.phone} /> },
          { key: 'created_at', label: 'келган санаси', render: (r) => fmtDate(r.created_at) },
          ...(tab === 'new'
            ? [
                {
                  key: 'act',
                  label: '',
                  render: (r) => (
                    <RowActions>
                      <button type="button" className="act act-check" onClick={() => setEdit({ id: r.id, full_name: r.full_name, position: '', role: 'operator' })}>
                        тасдиқлаш
                      </button>
                      <button type="button" className="act act-del" onClick={() => reject(r)}>
                        рад этиш
                      </button>
                    </RowActions>
                  ),
                },
              ]
            : [
                ...(tab === 'approved' ? [{ key: 'username', label: 'логин', render: (r) => r.username || 'ўчирилган' }] : []),
                { key: 'decided_at', label: 'кўрилган санаси', render: (r) => fmtDate(r.decided_at) },
                { key: 'decided_by', label: 'ким кўрган' },
              ]),
        ]}
      />
      {edit && (
        <FormModal
          title="Аризани тасдиқлаш"
          width={460}
          cols={1}
          initial={edit}
          fields={[
            { name: 'full_name', label: 'Ф.И.Ш', required: true },
            { name: 'position', label: 'лавозими' },
            { name: 'role', label: 'роли', type: 'select', options: roleOpts(roles, ''), required: true },
          ]}
          onSave={approve}
          onClose={() => (setEdit(null), refresh())}
        >
          {() => <p className="muted small">Сақлангач, фойдаланувчи яратилади. Логини ва пароли SMS орқали юборилади.</p>}
        </FormModal>
      )}
    </div>
  );
}
