import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileCheck2, FileX2, Upload, Eye, Sparkles, ShieldCheck, Award, Lock, MessageSquareText, Send, History, User, MapPin, CalendarClock } from 'lucide-react';
import { api, fetchFileUrl, fileToBase64 } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { Avatar, SlaRing, Skeleton, useErrorToast, useToast } from '../ui.jsx';
import StageTracker from '../components/StageTracker.jsx';
import Timeline from '../components/Timeline.jsx';
import AiCard, { FlagList } from '../components/AiCard.jsx';
import { ScrutinyPanel, ReturnedPanel, FieldPanel, RiPanel, TahsildarPanel } from '../components/StagePanels.jsx';
import { StageBadge } from './Dashboard.jsx';

const PANELS = { scrutiny: ScrutinyPanel, returned_to_applicant: ReturnedPanel, field_verification: FieldPanel, ri_review: RiPanel, tahsildar_decision: TahsildarPanel };
const STAGE_ROLE = { scrutiny: 'operator', returned_to_applicant: 'operator', field_verification: 'va', ri_review: 'ri', tahsildar_decision: 'tahsildar' };

function Documents({ detail, setDetail, runAi, busy, aiDoc }) {
  const { t } = useI18n();
  const showError = useErrorToast();
  const toast = useToast();
  const fileInput = useRef(null);
  const [target, setTarget] = useState(null);
  const canUpload = detail.can_act && ['scrutiny', 'returned_to_applicant'].includes(detail.app.stage);
  const types = [...detail.required_docs, 'ration_card'];

  const pick = (type) => { setTarget(type); fileInput.current?.click(); };
  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !target) return;
    if (file.size > 4 * 1024 * 1024) return showError({ code: 'file_too_large' });
    try {
      const content_b64 = await fileToBase64(file);
      setDetail(await api(`/applications/${detail.app.id}/documents/${target}`, { method: 'POST', body: { file_name: file.name, mime: file.type, content_b64 } }));
      toast(`${t(`docs.${target}`)} ✓`);
    } catch (err) { showError(err); }
  };
  const view = async (doc) => {
    try { window.open(await fetchFileUrl(`/documents/${doc.id}/file`), '_blank', 'noopener'); } catch (err) { showError(err); }
  };

  return (
    <div className="card">
      <h3 className="card-title"><FileCheck2 size={18} /> {t('detail.documents')}</h3>
      <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" hidden onChange={upload} />
      <ul className="doc-list">
        {types.map((type) => {
          const doc = detail.documents.find((d) => d.doc_type === type);
          const ok = !!doc?.provided;
          const optional = !detail.required_docs.includes(type);
          return (
            <li key={type} className={ok ? 'ok' : optional ? 'opt' : 'miss'}>
              <span className="doc-icon">{ok ? <FileCheck2 size={18} /> : <FileX2 size={18} />}</span>
              <div className="grow min0">
                <b>{t(`docs.${type}`)}</b> {optional && <small className="muted">({t('detail.optional')})</small>}
                <small className="block muted">{ok ? (doc.verified ? `${t('detail.provided')} · ✓` : t('detail.provided')) : t('detail.missing')}{doc?.file_name && ` · ${doc.file_name}`}</small>
                {doc?.extracted && (
                  <small className="block extracted"><Sparkles size={11} /> {t('ai.extracted')}: {doc.extracted.name}{doc.extracted.annual_income ? ` · ₹${Number(doc.extracted.annual_income).toLocaleString('en-IN')}` : ''}</small>
                )}
              </div>
              <div className="row gap-s">
                {doc?.has_file ? <button className="icon-btn" onClick={() => view(doc)} title={t('detail.viewFile')}><Eye size={16} /></button> : null}
                {doc?.has_file && canUpload ? (
                  <button className="btn sm ai-btn" disabled={busy === `doc_extract:${doc.id}`} onClick={() => runAi('doc_extract', { doc_id: doc.id }, `doc_extract:${doc.id}`)}>
                    {busy === `doc_extract:${doc.id}` ? <span className="spinner sm" /> : <Sparkles size={14} />} <span className="hide-sm">{t('detail.readWithAI')}</span>
                  </button>
                ) : null}
                {canUpload && <button className="icon-btn" onClick={() => pick(type)} title={t('detail.upload')}><Upload size={16} /></button>}
              </div>
            </li>
          );
        })}
      </ul>
      {aiDoc && <AiCard result={aiDoc} />}
    </div>
  );
}

function Applicant({ a }) {
  const { t, money, local, date } = useI18n();
  const rows = [
    [t('detail.relation'), local(a, 'father')], [t('detail.age'), `${a.age} · ${t(`gender.${a.gender}`)}`],
    [t('detail.village'), local(a, 'village')], [t('detail.phone'), a.phone ? `${a.phone.slice(0, 2)}••••••${a.phone.slice(-2)}` : '—'],
    [t('detail.aadhaar'), `•••• ${a.aadhaar_last4}`], [t('detail.ration'), t(`ration.${a.ration_card}`)],
    [t('detail.occupation'), t(`occupations.${a.occupation}`)], [t('detail.purpose'), t(`purposes.${a.purpose}`)],
    ...(a.purpose_deadline ? [[t('detail.deadline'), date(a.purpose_deadline)]] : []),
    [t('detail.family'), a.family_size], [t('detail.land'), a.land_acres ? t('detail.acres', { n: a.land_acres }) : '—'],
    [t('detail.channel'), t(`channel.${a.channel}`)], [t('detail.submitted'), date(a.submitted_at)],
  ];
  return (
    <div className="card">
      <h3 className="card-title"><User size={18} /> {t('detail.applicant')}</h3>
      <div className="income-hero"><small>{t('detail.declaredIncome')}</small><b>{money(a.declared_income)}</b>
        <div className="chips">{a.income_sources.map((s, i) => <span key={i} className="pill">{t(`sources.${s.source}`)} {money(s.amount)}</span>)}</div>
      </div>
      <dl className="kv">{rows.map(([k, v]) => <div key={k} className="kv-row"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {a.vulnerable && <span className="pill reason-vulnerable">{t(`vulnerable.${a.vulnerable}`)}</span>}
    </div>
  );
}

function FieldReport({ a }) {
  const { t, money, dateTime, frText } = useI18n();
  const r = a.field_report;
  if (!r) return null;
  return (
    <div className="card accent">
      <h3 className="card-title"><MapPin size={18} /> {t('detail.fieldReport')}</h3>
      <div className="income-hero"><small>{t('detail.assessedIncome')}</small><b>{money(r.assessed_income)}</b>
        {a.declared_income !== r.assessed_income && <small className="muted">{t('detail.declaredIncome')}: {money(a.declared_income)}</small>}
      </div>
      <dl className="kv">
        <div className="kv-row"><dt>{t('detail.occupation')}</dt><dd>{t(`occupations.${r.occupation}`) || r.occupation}</dd></div>
        <div className="kv-row"><dt>{t('va.members')}</dt><dd>{r.family_members}</dd></div>
        <div className="kv-row"><dt>{t('detail.sources')}</dt><dd>{(r.income_sources || []).map((s) => `${t(`sources.${s.source}`)} ${money(s.amount)}`).join(' · ')}</dd></div>
        <div className="kv-row"><dt>{t('va.land')}</dt><dd>{frText(r, 'land_details') || '—'}</dd></div>
        <div className="kv-row"><dt>{t('va.neighbours')}</dt><dd>{frText(r, 'neighbours') || '—'}</dd></div>
        <div className="kv-row"><dt>{t('va.remarks')}</dt><dd>{frText(r, 'remarks') || '—'}</dd></div>
      </dl>
      <div className="chips">
        {a.va_recommendation && <span className={`pill rec-${a.va_recommendation}`}>{t('detail.vaRec')}: {t(`detail.recommend.${a.va_recommendation}`)}</span>}
        {a.ri_recommendation && <span className={`pill rec-${a.ri_recommendation}`}>{t('detail.riRec')}: {t(`detail.recommend.${a.ri_recommendation}`)}</span>}
        {r.geo ? <a className="pill ok link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${r.geo.lat},${r.geo.lng}`}><MapPin size={12} /> {t('detail.geoTagged')}</a> : null}
        {r.visited_at && <span className="pill">{dateTime(r.visited_at)}</span>}
      </div>
      {a.ri_note && <blockquote className="quote">{t('detail.riNote')}: {a.ri_note}</blockquote>}
    </div>
  );
}

function AskAi({ runAi, busy, result }) {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  return (
    <div className="card ai-ask">
      <h3 className="card-title"><Sparkles size={18} /> {t('ai.ask')}</h3>
      <form className="row gap-s" onSubmit={(e) => { e.preventDefault(); if (q.trim()) runAi('ask', { question: q }); }}>
        <input className="grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('ai.askPlaceholder')} maxLength={1000} />
        <button className="btn ai-btn" disabled={busy === 'ask' || !q.trim()}>{busy === 'ask' ? <span className="spinner sm" /> : <Send size={16} />}</button>
      </form>
      <AiCard result={result} />
    </div>
  );
}

export default function CaseDetail() {
  const { id } = useParams();
  const { t, local, date, reasonText, noteText, smsText } = useI18n();
  const showError = useErrorToast();
  const [detail, setDetail] = useState(null);
  const [ai, setAi] = useState({});
  const [busy, setBusy] = useState(null);
  const { lang } = useI18n();

  useEffect(() => { setDetail(null); setAi({}); api(`/applications/${id}`).then(setDetail).catch(showError); }, [id, showError]);

  const runAi = useCallback(async (task, extra = {}, busyKey = task) => {
    setBusy(busyKey);
    try {
      const r = await api(`/applications/${id}/ai`, { method: 'POST', body: { task, lang, ...extra } });
      const result = { ...r, task };
      setAi((s) => ({ ...s, [task]: result }));
      setDetail(r.detail);
      return result;
    } catch (err) { showError(err); return null; }
    finally { setBusy(null); }
  }, [id, lang, showError]);

  if (!detail) return <div className="stack"><Skeleton h={90} r={16} /><Skeleton h={60} r={16} /><div className="detail-grid"><Skeleton h={360} r={16} /><Skeleton h={360} r={16} /></div></div>;

  const a = detail.app;
  const Panel = PANELS[a.stage];
  const closed = ['approved', 'rejected'].includes(a.stage);
  const paused = a.stage === 'returned_to_applicant';

  return (
    <div className="stack-l">
      <Link to="/" className="back-link"><ArrowLeft size={16} /> {t('detail.back')}</Link>

      <section className="case-head card">
        <Avatar name={a.name_en} size={56} />
        <div className="grow min0">
          <div className="row gap-s wrap"><h1 className="case-name">{local(a, 'name')}</h1><StageBadge stage={a.stage} /></div>
          <div className="meta"><span className="mono">{a.id}</span> · {local(a, 'village')} · {t(`purposes.${a.purpose}`)}</div>
          {detail.priority.reasons.length > 0 && (
            <div className="chips" title={t('detail.priorityWhy')}>{detail.priority.reasons.map((r, i) => <span key={i} className={`pill reason-${r.code}`}>{reasonText(r)}</span>)}</div>
          )}
        </div>
        <div className="sla-box">
          <SlaRing daysLeft={closed ? null : detail.priority.daysLeft} paused={paused} size={64} />
          <small><CalendarClock size={12} /> {t('detail.slaDue')}<br /><b>{date(a.sla_due)}</b></small>
        </div>
      </section>

      <div className="card tracker-card"><StageTracker stage={a.stage} /></div>

      {a.stage === 'approved' && (
        <div className="banner ok big">
          <Award size={22} />
          <div className="grow"><b>{t('stages.approved')}</b> · {t('detail.certNo')} <span className="mono">{a.certificate_no}</span></div>
          <a className="btn ghost" href={`/verify/${encodeURIComponent(a.certificate_no)}`} target="_blank" rel="noreferrer"><ShieldCheck size={16} /> {t('extra.verifyLink')}</a>
          <Link className="btn ok" to={`/certificate/${a.id}`}><Award size={16} /> {t('detail.viewCertificate')}</Link>
        </div>
      )}
      {a.stage === 'rejected' && (() => {
        const ev = [...detail.events].reverse().find((e) => e.action === 'reject');
        const reason = (ev && noteText(ev)) || a.decision_order;
        return <div className="banner danger big"><b>{t('stages.rejected')}</b>{reason && <> · {reason}</>}</div>;
      })()}

      <div className="detail-grid">
        <div className="stack">
          {Panel && (
            <section className={`card work-card ${detail.can_act ? '' : 'readonly'}`}>
              <div className="row between wrap gap-s">
                <h2 className="card-title">{detail.can_act ? <Sparkles size={18} /> : <Lock size={18} />} {detail.can_act ? t('detail.yourTurn') : t(`stages.${a.stage}`)}</h2>
                <StageBadge stage={a.stage} />
              </div>
              <p className="muted">{t(`stageHelp.${a.stage}`)}</p>
              {detail.can_act
                ? <Panel key={`${a.stage}-${detail.events.length}`} detail={detail} setDetail={setDetail} ai={ai} runAi={runAi} busy={busy} />
                : <div className="alert info"><Lock size={16} /> {t('detail.notYourStage', { role: t(`roles.${STAGE_ROLE[a.stage]}`) })}</div>}
            </section>
          )}
          {closed && <div className="alert info"><ShieldCheck size={16} /> {t('detail.closed')}</div>}
          <FieldReport a={a} />
          <Documents detail={detail} setDetail={setDetail} runAi={runAi} busy={busy} aiDoc={ai.doc_extract} />
          <Applicant a={a} />
        </div>

        <aside className="stack">
          <div className="card">
            <h3 className="card-title"><ShieldCheck size={18} /> {t('detail.ruleChecks')}</h3>
            {detail.rules.flags.length ? <FlagList flags={detail.rules.flags} /> : <p className="ok-text">✓ {t('detail.noIssues')}</p>}
          </div>
          <AskAi runAi={runAi} busy={busy} result={ai.ask} />
          <div className="card">
            <h3 className="card-title"><History size={18} /> {t('detail.history')}</h3>
            <Timeline events={detail.events} />
          </div>
          {detail.notifications.length > 0 && (
            <div className="card">
              <h3 className="card-title"><MessageSquareText size={18} /> {t('detail.sms')}</h3>
              {lang !== 'kn' && <small className="muted block" style={{ marginBottom: 8 }}>{t('extra.smsKannadaHint')}</small>}
              <div className="stack-s">{detail.notifications.map((n) => <div key={n.id} className="sms-bubble"><small className="muted block">{date(n.at)}</small>{smsText(n.message, n.message_en)}</div>)}</div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
