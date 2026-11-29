import { useState } from 'react';
import { Sparkles, Volume2, Copy, Check, AlertTriangle, Info, CircleAlert, Cpu } from 'lucide-react';
import { useI18n } from '../i18n.jsx';
import { speak } from './VoiceButton.jsx';

const SevIcon = { high: CircleAlert, medium: AlertTriangle, low: Info };

export function FlagList({ flags }) {
  const { flagText, t } = useI18n();
  if (!flags?.length) return <p className="muted small">{t('ai.nothing')}</p>;
  return (
    <ul className="flag-list">
      {flags.map((f, i) => {
        const I = SevIcon[f.severity] || Info;
        return <li key={i} className={`sev-${f.severity}`}><I size={15} /> <span>{flagText(f)}</span></li>;
      })}
    </ul>
  );
}

const List = ({ title, items }) => (items?.length ? <div className="ai-sec"><h5>{title}</h5><ul className="dot-list">{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null);

/**
 * Renders one AI result. `onUse` (optional) is called with the output when the officer accepts it into the form.
 * The officer always edits/confirms before anything is submitted.
 */
export default function AiCard({ result, onUse, useLabel }) {
  const { t, money, meta } = useI18n();
  const [used, setUsed] = useState(false);
  if (!result) return null;
  const { task, output: o, mode } = result;
  const off = mode === 'offline';

  const spoken = [];
  const body = (() => {
    switch (task) {
      case 'scrutiny_check': {
        spoken.push(o.summary, o.reason);
        return (
          <>
            {o.summary && <p>{o.summary}</p>}
            <div className="ai-suggest"><span>{t('ai.suggests')}:</span> <b className={`act-${o.suggested_action}`}>{t(`actions.${o.suggested_action === 'forward' ? 'forward_scrutiny' : o.suggested_action}`)}</b></div>
            {o.reason && <p className="small">{o.reason}</p>}
            {o.missing_documents?.length > 0 && <div className="ai-sec"><h5>{t('ai.missingDocs')}</h5><div className="chips">{o.missing_documents.map((d) => <span key={d} className="pill warn">{t(`docs.${d}`)}</span>)}</div></div>}
            <div className="ai-sec"><h5>{t('ai.flags')}</h5><FlagList flags={o.flags} /></div>
            {o.citizen_message && <div className="ai-sec"><h5>{t('detail.sms')}</h5><div className="sms-bubble">{o.citizen_message}</div></div>}
          </>
        );
      }
      case 'doc_extract':
        if (off || !o.readable) return <p className="muted">{t('ai.offlineDoc')}</p>;
        spoken.push(o.name, ...(o.issues || []));
        return (
          <>
            <dl className="kv">
              <dt>{t('ai.name')}</dt><dd>{o.name || '—'}</dd>
              <dt>ID</dt><dd>{o.id_last4 ? `••••${o.id_last4}` : '—'}</dd>
              <dt>{t('ai.income')}</dt><dd>{o.annual_income ? money(o.annual_income) : '—'}</dd>
              <dt>{t('detail.village')}</dt><dd>{o.address || '—'}</dd>
            </dl>
            <List title={t('ai.issues')} items={o.issues} />
          </>
        );
      case 'field_plan': {
        const qs = off ? o.codes.map((c) => t(`plan.${c}`)) : o.questions;
        spoken.push(...qs);
        return (
          <>
            <List title={t('ai.questions')} items={qs} />
            {!off && <List title={t('ai.verify')} items={o.verify_items} />}
            {!off && <List title={t('ai.watch')} items={o.watch_out} />}
          </>
        );
      }
      case 'field_report':
        spoken.push(o.remarks);
        return (
          <>
            {off && <p className={`small ${o.parsed_from_notes ? '' : 'warn-text'}`}>{o.parsed_from_notes ? `${t('ai.parsed')}: ${money(o.assessed_income)}` : t('ai.noAmounts')}</p>}
            <dl className="kv">
              <dt>{t('detail.occupation')}</dt><dd>{t(`occupations.${o.occupation}`)}</dd>
              <dt>{t('va.members')}</dt><dd>{o.family_members}</dd>
              <dt>{t('detail.sources')}</dt><dd>{(o.income_sources || []).map((s) => `${t(`sources.${s.source}`)} ${money(s.amount)}`).join(' · ') || '—'}</dd>
              <dt>{t('detail.assessedIncome')}</dt><dd><b>{money(o.assessed_income)}</b></dd>
              {!off && <><dt>{t('va.land')}</dt><dd>{o.land_details || '—'}</dd><dt>{t('va.neighbours')}</dt><dd>{o.neighbours || '—'}</dd></>}
              <dt>{t('va.recommendation')}</dt><dd><span className={`pill rec-${o.recommendation}`}>{t(`detail.recommend.${o.recommendation}`)}</span></dd>
            </dl>
            {!off && o.remarks && <p className="small">{o.remarks}</p>}
            <List title={t('ai.gaps')} items={o.gaps} />
          </>
        );
      case 'ri_summary':
        spoken.push(o.summary, o.reasoning);
        return (
          <>
            {o.summary && <p>{o.summary}</p>}
            <div className="ai-suggest"><span>{t('ai.suggests')}:</span> <span className={`pill rec-${o.recommendation}`}>{t(`detail.recommend.${o.recommendation}`)}</span></div>
            {o.reasoning && <div className="ai-sec"><h5>{t('ai.reasoning')}</h5><p className="small">{o.reasoning}</p></div>}
            <div className="ai-sec"><h5>{t('ai.flags')}</h5><FlagList flags={o.flags} /></div>
            <List title={t('ai.questionsVa')} items={o.questions_for_va} />
          </>
        );
      case 'decision_draft':
        spoken.push(o.order_text);
        return (
          <>
            <div className="ai-sec"><h5>{t('th.order')}</h5><p className="order-text">{o.order_text}</p></div>
            {o.citizen_message && <div className="ai-sec"><h5>{t('th.smsText')}</h5><div className="sms-bubble">{o.citizen_message}</div></div>}
            <List title={t('ai.checks')} items={o.checks_before_signing} />
          </>
        );
      case 'ask':
        if (off) return <p className="muted">{t('ai.offlineAsk')}</p>;
        spoken.push(o.answer);
        return <p className="pre">{o.answer}</p>;
      default: return null;
    }
  })();

  return (
    <div className={`ai-card ${off ? 'offline' : ''} fade-in`}>
      <div className="ai-head">
        <span className="ai-badge"><Sparkles size={14} /> {t(`tasks.${task}`)}</span>
        <div className="row gap-s">
          {spoken.filter(Boolean).length > 0 && (
            <button className="icon-btn sm" title={t('ai.readAloud')} onClick={() => speak(spoken.filter(Boolean).join('. '), meta.locale)}><Volume2 size={16} /></button>
          )}
        </div>
      </div>
      {off && <div className="ai-offline"><Cpu size={14} /> {result.fallback_reason && result.fallback_reason !== 'no_api_key' ? t('ai.fallback', { reason: result.fallback_reason }) : t('ai.offline')}</div>}
      <div className="ai-body">{body}</div>
      <div className="ai-foot">
        <small className="muted">{t('ai.disclaimer')}{!off && result.model && ` · ${t('ai.model', { model: result.model, s: (result.latency_ms / 1000).toFixed(1) })}`}</small>
        {onUse && (
          <button className={`btn sm ${used ? 'ok' : 'soft'}`} onClick={() => { onUse(o); setUsed(true); }}>
            {used ? <Check size={14} /> : <Copy size={14} />} {used ? t('ai.used') : useLabel || t('ai.use')}
          </button>
        )}
      </div>
    </div>
  );
}
