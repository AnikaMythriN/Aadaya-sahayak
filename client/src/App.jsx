import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FilePlus2, BarChart3, LogOut, Moon, Sun, Search, Languages, Sparkles, WifiOff, RotateCcw, CornerDownLeft } from 'lucide-react';
import { I18nProvider, LANGS, useI18n } from './i18n.jsx';
import { ThemeProvider, ToastProvider, useTheme, useToast, Avatar, Kbd, Modal } from './ui.jsx';
import { api, hasToken, setToken, setUnauthorizedHandler } from './api.js';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CaseDetail from './pages/CaseDetail.jsx';
import NewApplication from './pages/NewApplication.jsx';
import Metrics from './pages/Metrics.jsx';
import Certificate from './pages/Certificate.jsx';
import Verify from './pages/Verify.jsx';

const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);

function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, ai: 'offline', ready: !hasToken() });
  useEffect(() => {
    setUnauthorizedHandler(() => { setToken(null); setState({ user: null, ai: 'offline', ready: true }); });
    if (hasToken()) api('/me').then((r) => setState({ user: r.user, ai: r.ai, ready: true })).catch(() => setState({ user: null, ai: 'offline', ready: true }));
  }, []);
  const value = useMemo(() => ({
    ...state,
    login: async (username, password) => {
      const r = await api('/login', { method: 'POST', body: { username, password } });
      setToken(r.token);
      const me = await api('/me');
      setState({ user: me.user, ai: me.ai, ready: true });
    },
    logout: () => { setToken(null); setState({ user: null, ai: 'offline', ready: true }); },
  }), [state]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

function CommandPalette({ open, onClose }) {
  const { t, local } = useI18n();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [apps, setApps] = useState([]);
  const [idx, setIdx] = useState(0);
  useEffect(() => { if (open) { setQ(''); setIdx(0); api('/applications').then(setApps).catch(() => {}); } }, [open]);
  const pages = [
    { label: t('nav.dashboard'), to: '/', icon: LayoutDashboard },
    { label: t('nav.new'), to: '/new', icon: FilePlus2 },
    { label: t('nav.metrics'), to: '/metrics', icon: BarChart3 },
  ];
  const needle = q.trim().toLowerCase();
  const items = [
    ...pages.filter((p) => !needle || p.label.toLowerCase().includes(needle)).map((p) => ({ ...p, group: 'pages' })),
    ...apps.filter((a) => !needle || [a.id, a.name_en, a.name_kn, a.village_en, a.village_kn].some((s) => s?.toLowerCase().includes(needle)))
      .slice(0, 8).map((a) => ({ label: local(a, 'name'), sub: `${a.id} · ${local(a, 'village')} · ${t(`stages.${a.stage}`)}`, to: `/applications/${a.id}`, group: 'applications' })),
  ];
  const go = (it) => { if (it) { nav(it.to); onClose(); } };
  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    if (e.key === 'Enter') go(items[idx]);
  };
  if (!open) return null;
  return (
    <div className="modal-backdrop palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-label={t('ui.palette')}>
        <div className="palette-input"><Search size={18} />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }} onKeyDown={onKey} placeholder={t('ui.paletteHint')} />
          <Kbd>Esc</Kbd>
        </div>
        <div className="palette-list">
          {items.length === 0 && <div className="palette-empty">{t('ui.noResults')}</div>}
          {items.map((it, i) => (
            <div key={it.to}>
              {(i === 0 || items[i - 1].group !== it.group) && <div className="palette-group">{t(`ui.${it.group}`)}</div>}
              <button className={`palette-item ${i === idx ? 'active' : ''}`} onMouseEnter={() => setIdx(i)} onClick={() => go(it)}>
                {it.icon ? <it.icon size={16} /> : <Avatar name={it.label} size={26} />}
                <span className="grow"><b>{it.label}</b>{it.sub && <small>{it.sub}</small>}</span>
                {i === idx && <CornerDownLeft size={14} className="muted" />}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LangSwitch({ compact }) {
  const { lang, setLang, t } = useI18n();
  return (
    <label className={`lang-switch ${compact ? 'compact' : ''}`} title={t('nav.language')}>
      <Languages size={16} />
      <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t('nav.language')}>
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
    </label>
  );
}

function Shell({ children }) {
  const { user, ai, logout } = useAuth();
  const { t, local } = useI18n();
  const { theme, toggle, bump } = useTheme();
  const toast = useToast();
  const online = useOnline();
  const [palette, setPalette] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const loc = useLocation();
  const main = useRef(null);

  useEffect(() => {
    const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => { main.current?.scrollTo?.(0, 0); window.scrollTo(0, 0); }, [loc.pathname]);

  const links = [
    { to: '/', icon: LayoutDashboard, label: t('nav.dashboard'), end: true },
    ...(['operator', 'demo'].includes(user.role) ? [{ to: '/new', icon: FilePlus2, label: t('nav.new') }] : []),
    { to: '/metrics', icon: BarChart3, label: t('nav.metrics') },
  ];
  const doReset = async () => {
    await api('/admin/reset', { method: 'POST' });
    setConfirmReset(false);
    toast(t('form.saved'));
    window.location.assign('/');
  };

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="logo">ಆ</div><div><b>{t('app.name')}</b><small>{t('app.tagline')}</small></div></div>
        <button className="search-trigger" onClick={() => setPalette(true)}><Search size={16} /><span>{t('ui.palette')}</span><Kbd>Ctrl K</Kbd></button>
        <nav className="side-nav">
          {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className="side-link"><l.icon size={18} /> {l.label}</NavLink>)}
        </nav>
        <div className="side-foot">
          <div className={`ai-pill ${ai === 'online' ? 'on' : ''}`}><Sparkles size={14} /> {ai === 'online' ? t('ui.aiOn') : t('ui.aiOff')}</div>
          <div className="row gap-s">
            <LangSwitch />
            <button className="icon-btn" onClick={toggle} title={t('ui.theme')} aria-label={t('ui.theme')}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button className="icon-btn txt" onClick={() => bump(-0.1)} title={t('nav.textSize')}>A-</button>
            <button className="icon-btn txt" onClick={() => bump(0.1)} title={t('nav.textSize')}>A+</button>
          </div>
          <div className="user-card">
            <Avatar name={user.name_en} size={38} />
            <div className="grow"><b>{local(user, 'name')}</b><small>{t(`roles.${user.role}`)}</small></div>
            <button className="icon-btn" onClick={logout} title={t('nav.logout')} aria-label={t('nav.logout')}><LogOut size={18} /></button>
          </div>
          {user.role === 'demo' && <button className="btn ghost sm" onClick={() => setConfirmReset(true)}><RotateCcw size={14} /> {t('nav.reset')}</button>}
        </div>
      </aside>

      <header className="topbar">
        <div className="brand"><div className="logo sm">ಆ</div><b>{t('app.name')}</b></div>
        <div className="row gap-s">
          <button className="icon-btn" onClick={() => setPalette(true)} aria-label={t('ui.palette')}><Search size={18} /></button>
          <LangSwitch compact />
          <button className="icon-btn" onClick={toggle} aria-label={t('ui.theme')}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
          <button className="icon-btn" onClick={logout} aria-label={t('nav.logout')}><LogOut size={18} /></button>
        </div>
      </header>

      <main className="main" ref={main}>
        {!online && <div className="banner warn"><WifiOff size={16} /> {t('ui.offline')}</div>}
        <div className="page-enter" key={loc.pathname}>{children}</div>
      </main>

      <nav className="bottom-nav">
        {links.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className="bottom-link"><l.icon size={20} /><span>{l.label}</span></NavLink>)}
      </nav>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title={t('nav.reset')}
        footer={<><button className="btn ghost" onClick={() => setConfirmReset(false)}>{t('form.cancel')}</button><button className="btn danger" onClick={doReset}>{t('form.confirm')}</button></>}>
        <p>{t('nav.resetConfirm')}</p>
      </Modal>
    </div>
  );
}

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="center-screen"><div className="spinner" /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Shell>{children}</Shell>;
}

export default function App() {
  return (
    <ThemeProvider><I18nProvider><ToastProvider><AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/verify/:certNo" element={<Verify />} />
          <Route path="/certificate/:id" element={<Certificate />} />
          <Route path="/" element={<Protected><Dashboard /></Protected>} />
          <Route path="/applications/:id" element={<Protected><CaseDetail /></Protected>} />
          <Route path="/new" element={<Protected><NewApplication /></Protected>} />
          <Route path="/metrics" element={<Protected><Metrics /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider></ToastProvider></I18nProvider></ThemeProvider>
  );
}

export { LangSwitch };
