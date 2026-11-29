import { useEffect, useMemo, useState } from 'react';
import { Send, Undo2, XCircle, CheckCircle2, Sparkles, MapPin, LocateFixed, Plus, Trash2, Wand2, ClipboardList, Save } from 'lucide-react';
import { api } from '../api.js';
import { store, useI18n } from '../i18n.jsx';
import { Modal, useToast, useErrorToast } from '../ui.jsx';
import AiCard from './AiCard.jsx';
import VoiceButton from './VoiceButton.jsx';

const OCCUPATIONS = ['farmer', 'agri_labourer', 'daily_wage', 'govt_employee', 'private_employee', 'self_employed', 'homemaker', 'student', 'other'];
const SOURCES = ['salary', 'agriculture', 'daily_wage', 'business', 'livestock', 'pension', 'other'];
const NOTE_REQUIRED = ['return_to_applicant', 'reject', 'send_back', 'send_back_ri', 'send_back_va'];

/** Buttons + confirmation dialog. The officer always confirms the final action explicitly. */
function ActionBar({ detail, setDetail, buttons, buildBody, note }) {
  const { t } = useI18n();
  const toast = useToast();
  const showError = useErrorToast();
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      const body = { action: pending.action, note: note || undefined, ...buildBody(pending.action) };
      const next = await api(`/applications/${detail.app.id}/actions`, { method: 'POST', body });
      setDetail(next);
      toast(next.app.certificate_no && pending.action === 'approve'
        ? `${t('extra.certIssued')}: ${next.app.certificate_no}`
        : `${pending.label} ✓`);
      setPending(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { showError(err); }
    finally { setBusy(false); }
  };
  const open = (b) => {
    if (NOTE_REQUIRED.includes(b.action) && !note?.trim()) { toast(t('form.noteRequired'), 'error'); return; }
    setPending(b);
  };
  return (
    <>
      <div className="action-bar">
        {buttons.map((b) => (
          <button key={b.action + b.label} className={`btn ${b.tone || 'primary'}`} onClick={() => open(b)} disabled={b.disabled}>
            {b.icon && <b.icon size={16} />} {b.label}
          </button>
        ))}
      </div>
      <Modal open={!!pending} onClose={() => setPending(null)} title={t('form.confirmAction', { action: pending?.label })}
        footer={<><button className="btn ghost" onClick={() => setPending(null)}>{t('form.cancel')}</button>
          <button className={`btn ${pending?.tone || 'primary'}`} onClick={confirm} disabled={busy}>{busy && <span className="spinner sm" />} {t('form.confirm')}</button></>}>
        {pending?.summary}
        {note && <blockquote className="quote">{note}</blockquote>}
      </Modal>
    </>
  );
}

function NoteBox({ value, onChange, required }) {
  const { t } = useI18n();
  return (
    <label className="field">
      <span className="row between">{t('form.note')}{required && <small className="muted">{t('form.noteRequired')}</small>}
        <VoiceButton onText={(txt) => onChange((v) => `${v ? `${v} ` : ''}${txt}`)} />
      </span>
      <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function AiButton({ label, task, busy, onClick, icon: I = Sparkles }) {
  const { t } = useI18n();
  return (
    <button className="btn ai-btn" onClick={onClick} disabled={busy === task}>
      {busy === task ? <span className="spinner sm" /> : <I size={16} />} {busy === task ? t('ai.running') : label}
    </button>
  );
}

function Checklist({ detail, value, onChange }) {
  const { t } = useI18n();
  const types = [...detail.required_docs, 'ration_card'];
  return (
    <div className="field">
      <span>{t('form.checklist')}</span>
      <div className="check-grid">
        {types.map((d) => (
          <label key={d} className={`check ${value[d] ? 'on' : ''}`}>
            <input type="checkbox" checked={!!value[d]} onChange={(e) => onChange({ ...value, [d]: e.target.checked })} />
            <span>{t(`docs.${d}`)}{!detail.required_docs.includes(d) && <small className="muted"> ({t('detail.optional')})</small>}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

const initialChecklist = (detail) => {
  const c = {};
  for (const d of [...detail.required_docs, 'ration_card']) c[d] = !!detail.documents.find((x) => x.doc_type === d)?.provided;
  return c;
};

// ---------- Step 1: Document scrutiny ----------
export function ScrutinyPanel({ detail, setDetail, ai, runAi, busy }) {
  const { t } = useI18n();
  const [checklist, setChecklist] = useState(() => initialChecklist(detail));
  const [note, setNote] = useState('');
  const missing = detail.required_docs.filter((d) => !checklist[d]);
  // Re-sync only when documents really change (e.g. an upload), not on every AI refresh.
  const docSig = detail.documents.map((d) => `${d.doc_type}:${d.provided}`).join();
  useEffect(() => { setChecklist(initialChecklist(detail)); }, [docSig]); // eslint-disable-line react-hooks/exhaustive-deps

  const applySuggestion = (o) => {
    if (o.citizen_message) setNote(o.citizen_message);
    else if (o.missing_documents?.length) setNote(t('tpl.returnSms', { id: detail.app.id, docs: o.missing_documents.map((d) => t(`docs.${d}`)).join(', ') }));
  };
  return (
    <div className="stack">
      <Checklist detail={detail} value={checklist} onChange={setChecklist} />
      <AiButton label={t('ai.checkScrutiny')} task="scrutiny_check" busy={busy} onClick={() => runAi('scrutiny_check')} />
      <AiCard result={ai.scrutiny_check} onUse={applySuggestion} />
      <NoteBox value={note} onChange={setNote} />
      <ActionBar detail={detail} setDetail={setDetail} note={note}
        buildBody={() => ({ checklist, ai_run_id: ai.scrutiny_check?.run_id })}
        buttons={[
          { action: 'forward', label: t('actions.forward_scrutiny'), icon: Send, disabled: missing.length > 0 },
          { action: 'return_to_applicant', label: t('actions.return_to_applicant'), icon: Undo2, tone: 'warn' },
          { action: 'reject', label: t('actions.reject'), icon: XCircle, tone: 'danger' },
        ]} />
      {missing.length > 0 && <small className="muted">{t('flags.missing_docs', { docs: missing.map((d) => t(`docs.${d}`)).join(', ') })}</small>}
    </div>
  );
}

// ---------- Waiting on citizen ----------
export function ReturnedPanel({ detail, setDetail }) {
  const { t } = useI18n();
  const [checklist, setChecklist] = useState(() => initialChecklist(detail));
  const [note, setNote] = useState('');
  return (
    <div className="stack">
      <Checklist detail={detail} value={checklist} onChange={setChecklist} />
      <NoteBox value={note} onChange={setNote} />
      <ActionBar detail={detail} setDetail={setDetail} note={note} buildBody={() => ({ checklist })}
        buttons={[
          { action: 'resubmit', label: t('actions.resubmit'), icon: Send },
          { action: 'reject', label: t('actions.reject'), icon: XCircle, tone: 'danger' },
        ]} />
    </div>
  );
}

// ---------- Step 2: Field verification (Village Accountant) ----------
export function FieldPanel({ detail, setDetail, ai, runAi, busy }) {
  const { t, money } = useI18n();
  const a = detail.app;
  const draftKey = `draft:${a.id}:va`;
  const saved = useMemo(() => { try { return JSON.parse(store.get(draftKey, 'null')); } catch { return null; } }, [draftKey]);
  const [notes, setNotes] = useState(saved?.notes || '');
  const [report, setReport] = useState(saved?.report || {
    occupation: a.occupation, family_members: a.family_size || 1, income_sources: a.income_sources.length ? a.income_sources : [{ source: 'other', amount: 0 }],
    assessed_income: a.declared_income, land_details: a.land_acres ? t('detail.acres', { n: a.land_acres }) : '', neighbours: '', remarks: '',
  });
  const [rec, setRec] = useState(saved?.rec || '');
  const [geo, setGeo] = useState(saved?.geo || null);
  const [geoErr, setGeoErr] = useState(false);
  const [note, setNote] = useState('');
  const [draftAt, setDraftAt] = useState(null);

  // Autosave the field draft on the device - field connectivity is unreliable.
  useEffect(() => {
    const id = setTimeout(() => { store.set(draftKey, JSON.stringify({ notes, report, rec, geo })); setDraftAt(new Date()); }, 600);
    return () => clearTimeout(id);
  }, [notes, report, rec, geo, draftKey]);

  const set = (k, v) => setReport((r) => ({ ...r, [k]: v }));
  const setSource = (i, k, v) => setReport((r) => ({ ...r, income_sources: r.income_sources.map((s, j) => (j === i ? { ...s, [k]: k === 'amount' ? Number(v) || 0 : v } : s)) }));
  const sum = report.income_sources.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const capture = () => {
    setGeoErr(false);
    navigator.geolocation?.getCurrentPosition(
      (p) => setGeo({ lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6), acc: Math.round(p.coords.accuracy) }),
      () => setGeoErr(true), { enableHighAccuracy: true, timeout: 15000 },
    );
  };
  const applyAi = (o) => {
    setReport({
      occupation: o.occupation, family_members: o.family_members, income_sources: o.income_sources?.length ? o.income_sources : report.income_sources,
      assessed_income: o.assessed_income, land_details: o.land_details || report.land_details, neighbours: o.neighbours || report.neighbours, remarks: o.remarks || notes,
    });
    setRec(o.recommendation);
  };

  return (
    <div className="stack">
      <AiButton label={t('va.plan')} task="field_plan" busy={busy} icon={ClipboardList} onClick={() => runAi('field_plan')} />
      <AiCard result={ai.field_plan} />

      <label className="field">
        <span className="row between">{t('va.notes')} <VoiceButton onText={(txt) => setNotes((v) => `${v ? `${v} ` : ''}${txt}`)} /></span>
        <textarea rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('va.notesHint')} />
      </label>
      <AiButton label={t('va.structure')} task="field_report" busy={busy} icon={Wand2} onClick={() => runAi('field_report', { notes })} />
      <AiCard result={ai.field_report} onUse={applyAi} />

      <div className="form-grid">
        <label className="field"><span>{t('detail.occupation')}</span>
          <select value={report.occupation} onChange={(e) => set('occupation', e.target.value)}>{OCCUPATIONS.map((o) => <option key={o} value={o}>{t(`occupations.${o}`)}</option>)}</select>
        </label>
        <label className="field"><span>{t('va.members')}</span>
          <input type="number" min="1" value={report.family_members} onChange={(e) => set('family_members', Number(e.target.value))} />
        </label>
      </div>
      <div className="field">
        <span>{t('detail.sources')}</span>
        {report.income_sources.map((s, i) => (
          <div key={i} className="source-row">
            <select value={s.source} onChange={(e) => setSource(i, 'source', e.target.value)}>{SOURCES.map((o) => <option key={o} value={o}>{t(`sources.${o}`)}</option>)}</select>
            <input type="number" min="0" value={s.amount} onChange={(e) => setSource(i, 'amount', e.target.value)} aria-label={t('newApp.amount')} />
            <button className="icon-btn" onClick={() => setReport((r) => ({ ...r, income_sources: r.income_sources.filter((_, j) => j !== i) }))} aria-label={t('newApp.remove')}><Trash2 size={16} /></button>
          </div>
        ))}
        <div className="row between">
          <button className="btn ghost sm" onClick={() => setReport((r) => ({ ...r, income_sources: [...r.income_sources, { source: 'other', amount: 0 }] }))}><Plus size={14} /> {t('newApp.addSource')}</button>
          <button className="btn ghost sm" onClick={() => set('assessed_income', sum)}>{t('newApp.sum', { sum: money(sum) })} →</button>
        </div>
      </div>
      <label className="field"><span>{t('detail.assessedIncome')} (₹)</span>
        <input className="big-input" type="number" min="0" value={report.assessed_income} onChange={(e) => set('assessed_income', Number(e.target.value))} />
      </label>
      <label className="field"><span>{t('va.land')}</span><input value={report.land_details} onChange={(e) => set('land_details', e.target.value)} /></label>
      <label className="field"><span>{t('va.neighbours')}</span><input value={report.neighbours} onChange={(e) => set('neighbours', e.target.value)} /></label>
      <label className="field"><span>{t('va.remarks')}</span><textarea rows={2} value={report.remarks} onChange={(e) => set('remarks', e.target.value)} /></label>

      <div className="geo-box">
        <button className="btn soft" onClick={capture}><LocateFixed size={16} /> {t('va.gps')}</button>
        {geo && <a className="pill ok link" href={`https://www.google.com/maps?q=${geo.lat},${geo.lng}`} target="_blank" rel="noreferrer"><MapPin size={12} /> {t('va.gpsOk', { acc: geo.acc })}</a>}
        {geoErr && <span className="pill warn">{t('va.gpsFail')}</span>}
      </div>

      <RecToggle value={rec} onChange={setRec} label={t('va.recommendation')} />
      <NoteBox value={note} onChange={setNote} />
      {draftAt && <small className="muted"><Save size={12} /> {t('va.draftSaved')}</small>}
      <ActionBar detail={detail} setDetail={(d) => { store.del(draftKey); setDetail(d); }} note={note}
        buildBody={(action) => (action === 'forward'
          ? { report, recommendation: rec || undefined, geo: geo || undefined, ai_run_id: ai.field_report?.run_id }
          : {})}
        buttons={[
          { action: 'forward', label: t('actions.forward_field_verification'), icon: Send, disabled: !rec },
          { action: 'send_back', label: t('actions.send_back_field_verification'), icon: Undo2, tone: 'warn' },
        ]} />
    </div>
  );
}

function RecToggle({ value, onChange, label }) {
  const { t } = useI18n();
  return (
    <div className="field">
      <span>{label}</span>
      <div className="segmented big">
        <button className={value === 'approve' ? 'active ok' : ''} onClick={() => onChange('approve')}><CheckCircle2 size={16} /> {t('detail.recommend.approve')}</button>
        <button className={value === 'reject' ? 'active bad' : ''} onClick={() => onChange('reject')}><XCircle size={16} /> {t('detail.recommend.reject')}</button>
      </div>
    </div>
  );
}

// ---------- Step 3: Revenue Inspector review ----------
export function RiPanel({ detail, setDetail, ai, runAi, busy }) {
  const { t } = useI18n();
  const [rec, setRec] = useState('');
  const [note, setNote] = useState('');
  const applyAiDraft = (o) => {
    setRec(o.recommendation);
    const qs = o.questions_for_va?.length ? `\n${o.questions_for_va.map((q) => `• ${q}`).join('\n')}` : '';
    setNote(`${o.reasoning || ''}${qs}`.trim());
  };
  return (
    <div className="stack">
      <AiButton label={t('ri.summarise')} task="ri_summary" busy={busy} onClick={() => runAi('ri_summary')} />
      <AiCard result={ai.ri_summary} onUse={ai.ri_summary?.mode === 'llm' ? applyAiDraft : (o) => setRec(o.recommendation)} />
      <RecToggle value={rec} onChange={setRec} label={t('ri.recommendation')} />
      <NoteBox value={note} onChange={setNote} />
      <ActionBar detail={detail} setDetail={setDetail} note={note}
        buildBody={(action) => (action === 'forward' ? { recommendation: rec || undefined, ai_run_id: ai.ri_summary?.run_id } : {})}
        buttons={[
          { action: 'forward', label: t('actions.forward_ri_review'), icon: Send, disabled: !rec },
          { action: 'send_back', label: t('actions.send_back_ri_review'), icon: Undo2, tone: 'warn' },
        ]} />
    </div>
  );
}

// ---------- Step 4: Tahsildar decision ----------
export function TahsildarPanel({ detail, setDetail, ai, runAi, busy }) {
  const { t, money, local } = useI18n();
  const a = detail.app;
  const [decision, setDecision] = useState(a.ri_recommendation === 'reject' ? 'reject' : 'approve');
  const [income, setIncome] = useState(a.field_report?.assessed_income ?? a.declared_income);
  const [order, setOrder] = useState('');
  const [sms, setSms] = useState('');
  const [note, setNote] = useState('');
  const [returnTo, setReturnTo] = useState('send_back_ri');

  // Offline drafts come from localized templates so the flow works without AI.
  const templateDraft = () => {
    const p = { name: local(a, 'name'), relation: local(a, 'father'), village: local(a, 'village'), income: money(income), id: a.id, reason: note || '…' };
    if (decision === 'approve') { setOrder(t('tpl.approveOrder', p)); setSms(t('tpl.approveSms', p)); }
    else if (decision === 'reject') { setOrder(t('tpl.rejectOrder', p)); setSms(t('tpl.rejectSms', p)); }
    else setOrder(t('tpl.returnOrder', p));
  };
  const toast = useToast();
  const draft = async () => {
    const r = await runAi('decision_draft', { decision });
    if (r?.mode === 'offline') { templateDraft(); toast(t('extra.templateFilled'), 'info'); }
  };
  const incomeOk = Number.isFinite(income) && income >= 0 && String(income) !== '';
  const applyAiDraft = (o) => { setOrder(o.order_text); setSms(o.citizen_message); if (decision !== 'approve' && !note) setNote(o.order_text.slice(0, 500)); };

  const buttons = decision === 'approve'
    ? [{ action: 'approve', label: t('actions.approve'), icon: CheckCircle2, tone: 'ok', disabled: !incomeOk, summary: <p className="big-num">{money(income)}</p> }]
    : decision === 'reject'
      ? [{ action: 'reject', label: t('actions.reject'), icon: XCircle, tone: 'danger' }]
      : [{ action: returnTo, label: t(`actions.${returnTo}`), icon: Undo2, tone: 'warn' }];

  return (
    <div className="stack">
      <div className="field">
        <span>{t('th.decision')}</span>
        <div className="segmented big three">
          <button className={decision === 'approve' ? 'active ok' : ''} onClick={() => setDecision('approve')}><CheckCircle2 size={16} /> {t('th.approve')}</button>
          <button className={decision === 'reject' ? 'active bad' : ''} onClick={() => setDecision('reject')}><XCircle size={16} /> {t('th.reject')}</button>
          <button className={decision === 'return' ? 'active warn' : ''} onClick={() => setDecision('return')}><Undo2 size={16} /> {t('th.return')}</button>
        </div>
      </div>
      {decision === 'approve' && (
        <label className="field"><span>{t('detail.certifiedIncome')} (₹)</span>
          <input className="big-input" type="number" min="0" step="1" value={income} onChange={(e) => setIncome(e.target.value === '' ? '' : Math.round(Number(e.target.value)))} />
        </label>
      )}
      {decision === 'return' && (
        <label className="field"><span>{t('th.returnTo')}</span>
          <select value={returnTo} onChange={(e) => setReturnTo(e.target.value)}>
            <option value="send_back_ri">{t('roles.ri')}</option><option value="send_back_va">{t('roles.va')}</option>
          </select>
        </label>
      )}
      {decision !== 'approve' && <NoteBox value={note} onChange={setNote} required />}
      <AiButton label={t('th.draft')} task="decision_draft" busy={busy} icon={Wand2} onClick={draft} />
      <AiCard result={ai.decision_draft?.mode === 'llm' ? ai.decision_draft : null} onUse={applyAiDraft} />
      <label className="field"><span>{t('th.order')}</span><textarea rows={5} value={order} onChange={(e) => setOrder(e.target.value)} /></label>
      {decision !== 'return' && <label className="field"><span>{t('th.smsText')}</span><textarea rows={2} maxLength={400} value={sms} onChange={(e) => setSms(e.target.value)} /></label>}
      <ActionBar detail={detail} setDetail={setDetail} note={decision === 'approve' ? note || order.slice(0, 300) : note}
        buildBody={() => ({ certified_income: decision === 'approve' ? income : undefined, order_text: order || undefined, sms: sms || undefined, ai_run_id: ai.decision_draft?.run_id })}
        buttons={buttons} />
    </div>
  );
}
