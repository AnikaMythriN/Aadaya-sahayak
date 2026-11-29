import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { LogIn, ShieldCheck, Sparkles, Languages, Timer, Moon, Sun } from 'lucide-react';
import { useAuth, LangSwitch } from '../App.jsx';
import { useI18n } from '../i18n.jsx';
import { useTheme } from '../ui.jsx';

const DEMO = ['operator', 'va', 'ri', 'tahsildar', 'demo'];

export default function Login() {
  const { user, login } = useAuth();
  const { t } = useI18n();
  const { theme, toggle } = useTheme();
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await login(username, password); nav('/'); }
    catch (err) { setError(t(`errors.${err.code}`)); }
    finally { setBusy(false); }
  };

  return (
    <div className="login">
      <section className="login-hero">
        <div className="hero-pattern" aria-hidden="true" />
        <div className="brand big"><div className="logo lg">ಆ</div><div><b>{t('app.name')}</b><small>{t('app.tagline')}</small></div></div>
        <h1 className="hero-title">{t('stages.scrutiny')} → {t('stages.field_verification')} → {t('stages.ri_review')} → {t('stages.tahsildar_decision')}</h1>
        <ul className="hero-points">
          <li><Sparkles size={18} /> {t('ai.disclaimer')}</li>
          <li><Timer size={18} /> {t('metrics.sla')}</li>
          <li><Languages size={18} /> ಕನ್ನಡ · English · हिन्दी · తెలుగు · தமிழ்</li>
          <li><ShieldCheck size={18} /> {t('newApp.privacy')}</li>
        </ul>
      </section>
      <section className="login-panel">
        <div className="row between">
          <LangSwitch />
          <button className="icon-btn" onClick={toggle} aria-label={t('ui.theme')}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
        </div>
        <form className="login-form" onSubmit={submit}>
          <h2>{t('login.title')}</h2>
          <label className="field"><span>{t('login.username')}</span>
            <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required autoFocus />
          </label>
          <label className="field"><span>{t('login.password')}</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          {error && <div className="alert danger">{error}</div>}
          <button className="btn primary lg block" disabled={busy}>{busy ? <span className="spinner sm" /> : <LogIn size={18} />} {t('login.submit')}</button>
          <div className="demo-box">
            <small className="muted">{t('login.demo')} · {t('login.tap')}</small>
            <div className="chips">
              {DEMO.map((u) => (
                <button type="button" key={u} className={`chip role-${u} ${username === u ? 'active' : ''}`} onClick={() => { setUsername(u); setPassword('Demo@123'); }}>
                  {t(`roles.${u}`)} <code>{u}</code>
                </button>
              ))}
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
