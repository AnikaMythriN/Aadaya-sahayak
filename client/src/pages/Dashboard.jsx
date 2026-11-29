import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Inbox, AlarmClock, AlertOctagon, CheckCheck, Search, LayoutList, Columns3, AlertTriangle, MapPin, Sparkles, ChevronRight } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../App.jsx';
import { store, useI18n } from '../i18n.jsx';
import { Avatar, Empty, SkeletonList, SlaRing, Kbd, useErrorToast } from '../ui.jsx';

export const ROLE_STAGES = {
  operator: ['scrutiny', 'returned_to_applicant'], va: ['field_verification'], ri: ['ri_review'], tahsildar: ['tahsildar_decision'],
  demo: ['scrutiny', 'returned_to_applicant', 'field_verification', 'ri_review', 'tahsildar_decision'],
};
const BOARD = ['scrutiny', 'returned_to_applicant', 'field_verification', 'ri_review', 'tahsildar_decision', 'approved', 'rejected'];
const TERMINAL = ['approved', 'rejected'];

export function StageBadge({ stage }) {
  const { t } = useI18n();
  return <span className={`badge stage-${stage}`}>{t(`stages.${stage}`)}</span>;
}

function AppCard({ a, compact }) {
  const { t, local, money, reasonText } = useI18n();
  const paused = a.stage === 'returned_to_applicant';
  const closed = TERMINAL.includes(a.stage);
  return (
    <Link to={`/applications/${a.id}`} className={`app-card ${a.priority.score >= 40 ? 'hot' : ''} ${compact ? 'compact' : ''}`}>
      <div className="app-card-main">
        <Avatar name={a.name_en} size={compact ? 34 : 44} />
        <div className="grow min0">
          <div className="row between gap-s">
            <b className="ellipsis">{local(a, 'name')}</b>
            {!compact && <StageBadge stage={a.stage} />}
          </div>
          <div className="meta"><span className="mono">{a.id}</span> · <MapPin size={12} /> {local(a, 'village')}</div>
          {!compact && <div className="meta">{t(`purposes.${a.purpose}`)} · {t('dash.income')} {money(a.declared_income)}</div>}
        </div>
        <SlaRing daysLeft={closed ? null : a.priority.daysLeft} paused={paused} size={compact ? 38 : 48} />
      </div>
      {(a.priority.reasons.length > 0 || a.flag_codes.length > 0) && (
        <div className="reason-row">
          {a.priority.reasons.filter((r) => r.code !== 'flags').slice(0, compact ? 2 : 4).map((r, i) => (
            <span key={i} className={`pill reason-${r.code}`}>{reasonText(r)}</span>
          ))}
          {a.flag_codes.length > 0 && <span className="pill reason-flags"><AlertTriangle size={12} /> {t('reasons.flags', { n: a.flag_codes.length })}</span>}
        </div>
      )}
      {!compact && <ChevronRight className="card-chevron" size={18} />}
    </Link>
  );
}

export default function Dashboard() {
  const { user, ai } = useAuth();
  const { t, local, date } = useI18n();
  const showError = useErrorToast();
  const [apps, setApps] = useState(null);
  const [scope, setScope] = useState(user.role === 'demo' ? 'all' : 'mine');
  const [stage, setStage] = useState('');
  const [quick, setQuick] = useState('');
  const [q, setQ] = useState('');
  const [view, setView] = useState(() => store.get('view', 'list'));
  const searchRef = useRef(null);

  useEffect(() => { api('/applications').then(setApps).catch(showError); }, [showError]);
  useEffect(() => { store.set('view', view); }, [view]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) { e.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const mineStages = ROLE_STAGES[user.role] || [];
  const stats = useMemo(() => {
    if (!apps) return null;
    const mine = apps.filter((a) => mineStages.includes(a.stage));
    const active = apps.filter((a) => !TERMINAL.includes(a.stage) && a.stage !== 'returned_to_applicant');
    const month = new Date(); month.setDate(1);
    return {
      mine: mine.length,
      soon: active.filter((a) => a.priority.daysLeft >= 0 && a.priority.daysLeft <= 3).length,
      breached: active.filter((a) => a.priority.daysLeft < 0).length,
      decided: apps.filter((a) => a.decided_at && new Date(a.decided_at) >= month).length,
      deadlines: active.filter((a) => a.priority.reasons.some((r) => r.code === 'deadline')).length,
    };
  }, [apps, mineStages]);

  const filtered = useMemo(() => {
    if (!apps) return [];
    const needle = q.trim().toLowerCase();
    return apps.filter((a) => {
      if (quick === 'mine' && !mineStages.includes(a.stage)) return false;
      if (quick === 'soon' && !(a.priority.daysLeft >= 0 && a.priority.daysLeft <= 3 && !TERMINAL.includes(a.stage) && a.stage !== 'returned_to_applicant')) return false;
      if (quick === 'breached' && !(a.priority.daysLeft < 0 && !TERMINAL.includes(a.stage) && a.stage !== 'returned_to_applicant')) return false;
      if (quick === 'decided' && !a.decided_at) return false;
      if (!quick && scope === 'mine' && !mineStages.includes(a.stage)) return false;
      if (!quick && scope === 'all' && view === 'list' && !stage && TERMINAL.includes(a.stage)) return false;
      if (stage && a.stage !== stage) return false;
      if (needle && ![a.id, a.name_en, a.name_kn, a.village_en, a.village_kn].some((s) => s?.toLowerCase().includes(needle))) return false;
      return true;
    });
  }, [apps, q, scope, stage, quick, mineStages, view]);

  const hour = new Date().getHours();
  const greet = t(`ui.${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}`);
  const tiles = [
    { key: 'mine', icon: Inbox, label: t('dash.myQueue'), value: stats?.mine, tone: 'brand' },
    { key: 'soon', icon: AlarmClock, label: t('dash.dueSoon'), value: stats?.soon, tone: 'warn' },
    { key: 'breached', icon: AlertOctagon, label: t('dash.breached'), value: stats?.breached, tone: 'danger' },
    { key: 'decided', icon: CheckCheck, label: t('dash.decided'), value: stats?.decided, tone: 'ok' },
  ];
  const stageCounts = useMemo(() => Object.fromEntries(BOARD.map((s) => [s, apps?.filter((a) => a.stage === s).length || 0])), [apps]);

  return (
    <div className="stack-l">
      <section className="hero-card">
        <div className="grow">
          <small className="hero-date">{date(new Date().toISOString(), { weekday: 'long', day: 'numeric', month: 'long' })}</small>
          <h1>{greet}, {local(user, 'name')}</h1>
          <p className="hero-sub">{t(`roles.${user.role}`)} · {user.office}</p>
          {stats && <p className="hero-brief"><Sparkles size={16} /> {t('dash.brief', { breached: stats.breached, soon: stats.soon, deadlines: stats.deadlines })}</p>}
        </div>
        <div className={`ai-pill big ${ai === 'online' ? 'on' : ''}`}><Sparkles size={16} /> {ai === 'online' ? t('ui.aiOn') : t('ui.aiOff')}</div>
      </section>

      <section className="kpis">
        {tiles.map((k) => (
          <button key={k.key} className={`kpi tone-${k.tone} ${quick === k.key ? 'active' : ''}`} onClick={() => { setQuick(quick === k.key ? '' : k.key); setStage(''); }}>
            <span className="kpi-icon"><k.icon size={20} /></span>
            <span className="kpi-value">{k.value ?? '–'}</span>
            <span className="kpi-label">{k.label}</span>
          </button>
        ))}
      </section>

      <section className="toolbar">
        <div className="segmented">
          <button className={scope === 'mine' && !quick ? 'active' : ''} onClick={() => { setScope('mine'); setQuick(''); }}>{t('dash.mine')}</button>
          <button className={scope === 'all' && !quick ? 'active' : ''} onClick={() => { setScope('all'); setQuick(''); }}>{t('dash.all')}</button>
        </div>
        <label className="search-box">
          <Search size={16} />
          <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('dash.search')} />
          <Kbd>/</Kbd>
        </label>
        <div className="segmented icons">
          <button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} title={t('ui.list')}><LayoutList size={16} /> <span>{t('ui.list')}</span></button>
          <button className={view === 'board' ? 'active' : ''} onClick={() => setView('board')} title={t('ui.board')}><Columns3 size={16} /> <span>{t('ui.board')}</span></button>
        </div>
      </section>

      {view === 'list' && (
        <div className="chips scroll-x">
          <button className={`chip ${!stage ? 'active' : ''}`} onClick={() => setStage('')}>{t('dash.allStages')}</button>
          {BOARD.map((s) => (
            <button key={s} className={`chip ${stage === s ? 'active' : ''}`} onClick={() => { setStage(stage === s ? '' : s); setQuick(''); setScope('all'); }}>
              <span className={`dot stage-${s}`} /> {t(`stages.${s}`)} <span className="count">{stageCounts[s]}</span>
            </button>
          ))}
        </div>
      )}

      {!apps ? <SkeletonList /> : view === 'list' ? (
        <section className="stack">
          <small className="muted">{t('dash.sorted')} · {filtered.length}</small>
          {filtered.length === 0 ? <Empty text={t('dash.empty')} /> : filtered.map((a, i) => <div key={a.id} className="stagger" style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}><AppCard a={a} /></div>)}
        </section>
      ) : (
        <section className="board">
          {BOARD.map((s) => {
            const col = filtered.filter((a) => a.stage === s);
            return (
              <div key={s} className={`board-col ${mineStages.includes(s) ? 'mine' : ''}`}>
                <div className="board-head"><span className={`dot stage-${s}`} /> {t(`stages.${s}`)} <span className="count">{col.length}</span></div>
                <div className="board-body">{col.map((a) => <AppCard key={a.id} a={a} compact />)}</div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
