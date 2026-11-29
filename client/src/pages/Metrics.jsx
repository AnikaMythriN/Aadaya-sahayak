import { useEffect, useState } from 'react';
import { Timer, ShieldCheck, AlertOctagon, Undo2, Sparkles, Handshake, MapPin, Target } from 'lucide-react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { Skeleton, useErrorToast } from '../ui.jsx';

const STAGES = ['scrutiny', 'field_verification', 'ri_review', 'tahsildar_decision'];
const STAGE_TARGET = { scrutiny: 3, field_verification: 8, ri_review: 5, tahsildar_decision: 5 };
const PIPE = ['scrutiny', 'returned_to_applicant', 'field_verification', 'ri_review', 'tahsildar_decision', 'approved', 'rejected'];

function Stat({ icon: I, label, value, unit, sub, tone = 'brand', pct }) {
  return (
    <div className={`stat tone-${tone}`}>
      <div className="row between"><span className="kpi-icon"><I size={18} /></span>{pct != null && <Meter pct={pct} />}</div>
      <div className="stat-value">{value ?? '–'}{value != null && unit && <small> {unit}</small>}</div>
      <div className="stat-label">{label}</div>
      {sub && <small className="muted">{sub}</small>}
    </div>
  );
}

function Meter({ pct }) {
  const r = 16, c = 2 * Math.PI * r;
  return (
    <svg width="40" height="40" aria-hidden="true">
      <circle cx="20" cy="20" r={r} stroke="var(--line)" strokeWidth="4" fill="none" />
      <circle cx="20" cy="20" r={r} stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} transform="rotate(-90 20 20)" />
    </svg>
  );
}

/** Horizontal single-series bars with an optional target tick and hover tooltip. */
function Bars({ rows, max, unit, targetLabel }) {
  return (
    <div className="bars">
      {rows.map((r) => {
        const w = max ? Math.max(2, (r.value / max) * 100) : 0;
        const over = r.target != null && r.value > r.target;
        return (
          <div key={r.key} className="bar-row" data-tip={`${r.label}: ${r.value ?? '–'} ${unit}${r.target != null ? ` · ${targetLabel(r.target)}` : ''}`}>
            <span className="bar-label">{r.label}</span>
            <div className="bar-track">
              <div className={`bar-fill ${over ? 'over' : ''}`} style={{ width: `${w}%` }} />
              {r.target != null && <span className="bar-target" style={{ left: `${(r.target / max) * 100}%` }} />}
            </div>
            <span className="bar-value">{r.value ?? '–'}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function Metrics() {
  const { t } = useI18n();
  const showError = useErrorToast();
  const [m, setM] = useState(null);
  useEffect(() => { api('/metrics').then(setM).catch(showError); }, [showError]);

  if (!m) return <div className="stack"><Skeleton h={40} w="40%" /><div className="stats">{[1, 2, 3, 4].map((i) => <Skeleton key={i} h={130} r={16} />)}</div><Skeleton h={260} r={16} /></div>;

  const stageRows = STAGES.map((s) => ({ key: s, label: t(`stages.${s}`), value: m.avg_stage_days[s], target: STAGE_TARGET[s] }));
  const stageMax = Math.max(...stageRows.map((r) => Math.max(r.value || 0, r.target)));
  const pipeRows = PIPE.map((s) => ({ key: s, label: t(`stages.${s}`), value: m.by_stage[s] }));

  return (
    <div className="stack-l">
      <div>
        <h1 className="page-title">{t('metrics.title')}</h1>
        <p className="muted">{t('metrics.intro')}</p>
      </div>

      <section className="stats">
        <Stat icon={Timer} label={t('metrics.turnaround')} value={m.avg_turnaround_days} unit={t('metrics.days')} sub={t('metrics.target', { n: m.sla_target_days })} />
        <Stat icon={ShieldCheck} label={t('metrics.sla')} value={m.sla_compliance_pct != null ? `${m.sla_compliance_pct}%` : null} pct={m.sla_compliance_pct} tone="ok" />
        <Stat icon={AlertOctagon} label={t('metrics.breached')} value={m.sla_breached_pending} sub={`${m.pending} ${t('dash.title').toLowerCase()}`} tone="danger" />
        <Stat icon={Undo2} label={t('metrics.returnRate')} value={m.return_rate_pct != null ? `${m.return_rate_pct}%` : null} pct={m.return_rate_pct} tone="warn" />
      </section>

      <section className="stats">
        <Stat icon={Sparkles} label={t('metrics.aiAssisted')} value={m.ai_assisted_actions_pct != null ? `${m.ai_assisted_actions_pct}%` : null} pct={m.ai_assisted_actions_pct} tone="ai" />
        <Stat icon={Handshake} label={t('metrics.agreement')} value={m.ai_agreement_pct != null ? `${m.ai_agreement_pct}%` : '–'} pct={m.ai_agreement_pct} sub={t('metrics.overrides', { n: m.ai_overrides })} tone="ai" />
        <Stat icon={MapPin} label={t('metrics.geo')} value={m.geo_tagged_pct != null ? `${m.geo_tagged_pct}%` : null} pct={m.geo_tagged_pct} tone="ok" />
        <Stat icon={Target} label={t('dash.decided')} value={m.decided} sub={`${t('stages.approved')} ${m.approved} · ${t('stages.rejected')} ${m.rejected}`} />
      </section>

      <div className="detail-grid even">
        <section className="card">
          <h3 className="card-title">{t('metrics.stageTime')}</h3>
          <Bars rows={stageRows} max={stageMax} unit={t('metrics.days')} targetLabel={(n) => t('metrics.target', { n })} />
          <small className="muted legend-note"><span className="bar-target inline" /> {t('metrics.target', { n: STAGES.map((s) => STAGE_TARGET[s]).join(' / ') })}</small>
        </section>
        <section className="card">
          <h3 className="card-title">{t('metrics.pipeline')}</h3>
          <Bars rows={pipeRows} max={Math.max(...pipeRows.map((r) => r.value), 1)} unit="" targetLabel={() => ''} />
        </section>
      </div>

      <section className="card">
        <h3 className="card-title"><Sparkles size={18} /> {t('metrics.aiRuns')}</h3>
        {m.ai_runs.length === 0 ? <p className="muted">—</p> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{t('metrics.task')}</th><th>{t('metrics.mode')}</th><th className="num">{t('metrics.count')}</th><th className="num">{t('metrics.latency')}</th></tr></thead>
              <tbody>{m.ai_runs.map((r) => (
                <tr key={r.task + r.mode}><td>{t(`tasks.${r.task}`)}</td><td><span className={`pill ${r.mode === 'llm' ? 'ai' : ''}`}>{r.mode}</span></td><td className="num">{r.n}</td><td className="num">{(r.ms / 1000).toFixed(1)}s</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card how">
        <h3 className="card-title">{t('metrics.how')}</h3>
        <ol>{t('metrics.howList').map((x, i) => <li key={i}>{x}</li>)}</ol>
      </section>
    </div>
  );
}
