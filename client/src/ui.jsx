// Shared UI primitives: theme, toasts, modal, skeletons, avatar, SLA ring, empty state.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { store, useI18n } from './i18n.jsx';

// ---------- Theme ----------
const ThemeCtx = createContext(null);
export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => store.get('theme', window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const [scale, setScale] = useState(() => Number(store.get('scale', '1')) || 1);
  useEffect(() => { document.documentElement.dataset.theme = theme; store.set('theme', theme); }, [theme]);
  useEffect(() => { document.documentElement.style.setProperty('--scale', String(scale)); store.set('scale', String(scale)); }, [scale]);
  const toggle = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  const bump = (d) => setScale((s) => Math.min(1.3, Math.max(0.9, Math.round((s + d) * 10) / 10)));
  return <ThemeCtx.Provider value={{ theme, toggle, scale, bump }}>{children}</ThemeCtx.Provider>;
}
export const useTheme = () => useContext(ThemeCtx);

// ---------- Toasts ----------
const ToastCtx = createContext(() => {});
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((message, kind = 'success') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((ts) => [...ts, { id, message, kind }]);
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 4200);
  }, []);
  const icons = { success: CheckCircle2, error: AlertTriangle, info: Info };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => {
          const I = icons[t.kind] || Info;
          return (
            <div key={t.id} className={`toast toast-${t.kind}`}>
              <I size={18} /> <span>{t.message}</span>
              <button className="icon-btn" aria-label="close" onClick={() => setToasts((ts) => ts.filter((x) => x.id !== t.id))}><X size={14} /></button>
            </div>
          );
        })}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/** Toast an API error in the current language. */
export function useErrorToast() {
  const toast = useToast();
  const { t } = useI18n();
  return useCallback((err) => toast(t(`errors.${err?.code || 'server_error'}`), 'error'), [toast, t]);
}

// ---------- Modal ----------
export function Modal({ open, onClose, title, children, footer, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    ref.current?.querySelector('input,textarea,button')?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="close"><X size={18} /></button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- Small pieces ----------
export const Skeleton = ({ h = 16, w = '100%', r = 8, style }) => <div className="skeleton" style={{ height: h, width: w, borderRadius: r, ...style }} />;

export function SkeletonList({ n = 5 }) {
  return <div className="stack">{Array.from({ length: n }, (_, i) => <div key={i} className="card"><Skeleton h={18} w="40%" /><Skeleton h={12} w="70%" style={{ marginTop: 10 }} /><Skeleton h={12} w="55%" style={{ marginTop: 8 }} /></div>)}</div>;
}

const HUES = [12, 32, 145, 190, 215, 260, 290, 330];
export function Avatar({ name = '', size = 40 }) {
  const initials = name.replace(/[^\p{L}\s]/gu, '').trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('');
  let h = 0; for (const ch of name) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const hue = HUES[h % HUES.length];
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(135deg, hsl(${hue} 70% 55%), hsl(${(hue + 40) % 360} 70% 45%))` }}>{initials || '?'}</span>;
}

/** Circular SLA indicator: how much of the 21-day guarantee is left. */
export function SlaRing({ daysLeft, total = 21, size = 46, paused }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const frac = daysLeft == null ? 1 : Math.max(0, Math.min(1, daysLeft / total));
  const tone = paused ? 'var(--muted)' : daysLeft == null ? 'var(--ok)' : daysLeft < 0 ? 'var(--danger)' : daysLeft <= 3 ? 'var(--warn)' : 'var(--ok)';
  return (
    <svg width={size} height={size} className="sla-ring" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--line)" strokeWidth="5" fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} stroke={tone} strokeWidth="5" fill="none" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - (daysLeft < 0 ? 1 : frac))} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" fontSize={size * 0.3} fontWeight="700" fill={tone}>
        {daysLeft == null ? '✓' : paused ? '❚❚' : daysLeft < 0 ? `-${-daysLeft}` : daysLeft}
      </text>
    </svg>
  );
}

export function Empty({ icon: I = CheckCircle2, text }) {
  return <div className="empty"><div className="empty-icon"><I size={34} /></div><p>{text}</p></div>;
}

export function Kbd({ children }) { return <kbd className="kbd">{children}</kbd>; }
