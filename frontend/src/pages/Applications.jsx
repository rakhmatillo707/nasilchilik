import { lazy, Suspense, useState } from 'react';
import { api, can, fmtDate, session, today, useApi } from '../api.js';
import { ask, Badge, confirmDelete, FormModal, Modal, PageHeader, Phone, RowActions, Table, Tabs, toast } from '../components/ui.jsx';
import { LinkField, loadUserForm, PAY_FIELD, roleOpts, UserForm } from './Users.jsx';

/* Сайтдан келган аризалар: администратор логин ва парол ёзиб тасдиқлайди, фойдаланувчи яратилади. Логин ва парол SMS орқали кетади (кетмаса — шу ерда кўрсатилади, администратор тайёр матнни ўз телефонидан юборади) */
const TABS = [
  { key: 'new', label: 'Янги' },
  { key: 'approved', label: 'Тасдиқланган' },
  { key: 'rejected', label: 'Рад этилган' },
];
const EMPTY = { new: 'Янги ариза йўқ', approved: 'Тасдиқланган ариза йўқ', rejected: 'Рад этилган ариза йўқ' };
const SmsQr = lazy(() => import('../components/SmsQr.jsx'));

/** Тайёр SMS: телефонда SMS иловаси очилади, компьютерда телефон билан сканерланадиган QR чиқади */
function SendSms({ phone, text }) {
  const [qr, setQr] = useState(false);
  const copy = () => navigator.clipboard.writeText(text).then(() => toast('Матн нусхаланди'), () => toast('Нусха олинмади. Матнни белгилаб олинг', 'error'));
  return (
    <div className="apply-send">
      {matchMedia('(pointer: coarse)').matches ? (
        // «?&body=» ни iPhone ҳам, Android ҳам тушунади
        <a className="btn btn-primary" href={`sms:+${phone}?&body=${encodeURIComponent(text)}`}>
          SMS қилиб юбориш
        </a>
      ) : qr ? (
        <Suspense fallback={<p className="muted small">Юкланмоқда…</p>}>
          <SmsQr phone={phone} text={text} />
          <p className="muted small">Телефонингиз камерасини QR кодга тутинг: SMS тайёр ҳолда очилади, юборишни босинг.</p>
        </Suspense>
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => setQr(true)}>
          SMS қилиб юбориш
        </button>
      )}
      <button type="button" className="btn" onClick={copy}>
        Матндан нусха олиш
      </button>
    </div>
  );
}

/** Менюдаги янги аризалар сони янгилансин */
const changed = () => window.dispatchEvent(new Event('applications'));

const payState = (r) => {
  if (!r.username) return '';
  if (!r.must_pay) return <Badge tone="gray">текин</Badge>;
  return r.paid_until >= today() ? <Badge tone="green">{fmtDate(r.paid_until)} гача</Badge> : <Badge tone="amber">{r.paid_until ? 'муддати тугаган' : 'тўланмаган'}</Badge>;
};

export default function ApplicationsPage() {
  const [tab, setTab] = useState('new');
  const { data, loading, error, reload } = useApi(`/applications?status=${tab}`, []);
  const roles = useApi('/roles', []).data;
  const { approve_sms, click } = useApi('/apply').data || {};
  const [edit, setEdit] = useState(null);
  const [made, setMade] = useState(null); // SMS кетмаса: логин ва парол
  const [user, setUser] = useState(null); // тасдиқланган аризанинг фойдаланувчисини таҳрирлаш
  const rows = data.filter((r) => r.status === tab); // бўлим алмашганда эскилари кўриниб турмасин
  const refresh = () => (reload(), changed());

  const approve = async ({ id, full_name, username, password, position, role, must_pay, farmer_id, inseminator_id, region_id, district_id }) => {
    const r = await api(`/applications/${id}/approve`, { method: 'POST', body: { full_name, username, password, position, role, farmer_id, inseminator_id, region_id, district_id, must_pay: must_pay === 'true' } });
    if (r.sms_test) toast(`Синов режими: SMS ҳақиқатда кетмади. Логин: ${r.username}`);
    else if (r.sms) toast(r.sms_kind === 'code' ? 'Кириш коди SMS орқали юборилди' : 'Логин ва парол SMS орқали юборилди');
    else setMade({ full_name, phone: r.phone, username: r.username, password, text: r.sms_text });
    return { id: r.id };
  };
  const canEdit = can('users.view') && (can('users.update') || can('users.password'));
  const editUser = async (r) => {
    try {
      const u = (await api('/users')).find((x) => x.id === r.user_id);
      if (!u) return toast('Фойдаланувчи ўчирилган', 'err'), reload();
      setUser(await loadUserForm(u));
    } catch (e) {
      toast(e.message, 'err');
    }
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
          { key: 'passport', label: 'паспорти' },
          { key: 'phone', label: 'телефон рақами', render: (r) => <Phone value={'+' + r.phone} /> },
          { key: 'address', label: 'манзили' },
          ...(tab === 'new' ? [{ key: 'verified', label: 'рақами', render: (r) => <Badge tone={r.verified ? 'green' : 'amber'}>{r.verified ? 'тасдиқланган' : 'текширилмаган'}</Badge> }] : []),
          { key: 'created_at', label: 'келган санаси', render: (r) => fmtDate(r.created_at) },
          ...(tab === 'new'
            ? [
                {
                  key: 'act',
                  label: '',
                  render: (r) => (
                    <RowActions>
                      <button type="button" className="act act-check" onClick={() => setEdit({ id: r.id, full_name: r.full_name, passport: r.passport, address: r.address, username: '', password: '', position: '', role: '', must_pay: 'true' })}>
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
                ...(tab === 'approved' ? [{ key: 'username', label: 'логин', render: (r) => r.username || 'ўчирилган' }, ...(click ? [{ key: 'paid_until', label: 'обунаси', render: payState }] : [])] : []),
                { key: 'decided_at', label: 'кўрилган санаси', render: (r) => fmtDate(r.decided_at) },
                { key: 'decided_by', label: 'ким кўрган' },
                {
                  key: 'act',
                  label: '',
                  render: (r) => (
                    <RowActions
                      onEdit={r.user_id && canEdit ? () => editUser(r) : null}
                      onDelete={can('users.delete') && r.user_id !== session.user?.id ? () => confirmDelete(`/applications/${r.id}`, refresh, r.user_id ? `Логини (${r.username}) ҳам ўчади, у тизимга кира олмайди. ` : '') : null}
                    />
                  ),
                },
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
            { name: 'username', label: 'логин', required: true, pattern: '\\S{3,}', clean: (v) => v.replace(/\s/g, ''), placeholder: 'масалан: alisher.karimov', hint: 'камида 3 белги, бўш жойсиз' },
            { name: 'password', type: 'password', label: 'парол', required: true, pattern: '.{8,}', hint: 'камида 8 белги' },
            { name: 'position', label: 'лавозими' },
            { name: 'role', label: 'роли', type: 'select', options: roleOpts(roles, ''), required: true },
            click && PAY_FIELD,
          ]}
          onSave={approve}
          onClose={() => (setEdit(null), refresh())}
        >
          {(s, set) => (
            <>
              <LinkField roles={roles} state={s} set={set} />
              {(edit.passport || edit.address) && (
                <p className="apply-made">
                  <span>Паспорт</span> <b>{edit.passport}</b>
                  <span>Манзил</span> <b>{edit.address}</b>
                </p>
              )}
              <p className="muted small">{approve_sms === 'text' ? 'Сақлангач, сиз ёзган логин ва парол SMS орқали ўзи юборилади.' : approve_sms === 'code' ? 'Сақлангач, SMS\'да 6 хонали кириш коди ўзи юборилади. Одам телефон рақами ва шу код билан кириб, ўзига парол қўяди.' : edit.verified ? 'Рақам SMS код билан тасдиқланган. Сақлангач, логин ва парол билан тайёр SMS чиқади, уни ўз телефонингиздан юборасиз.' : 'Аввал қўнғироқ қилиб, рақам ҳақиқатан шу одамники эканини текширинг. Сақлангач, логин ва парол билан тайёр SMS чиқади, уни ўз телефонингиздан юборасиз.'}</p>
            </>
          )}
        </FormModal>
      )}
      {user && <UserForm edit={user} roles={roles} click={click} onClose={(saved) => (setUser(null), saved && reload())} />}
      {made && (
        <Modal title="Фойдаланувчи яратилди" width={420} onClose={() => setMade(null)}>
          <p className="muted small">SMS ўзи кетмади. Телефонингиздан SMS қилиб юборинг ёки ўзингиз айтинг:</p>
          <p className="apply-made">
            <span>Ф.И.Ш</span> <b>{made.full_name}</b>
            <span>Телефон</span> <Phone value={'+' + made.phone} />
            <span>Логин</span> <b>{made.username}</b>
            <span>Парол</span> <b>{made.password}</b>
          </p>
          <SendSms phone={made.phone} text={made.text} />
        </Modal>
      )}
    </div>
  );
}
