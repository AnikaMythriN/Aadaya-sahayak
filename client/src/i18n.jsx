import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import kn from './locales/kn.js';
import en from './locales/en.js';
import hi from './locales/hi.js';
import te from './locales/te.js';
import ta from './locales/ta.js';

export const LANGS = [
  { code: 'kn', label: 'ಕನ್ನಡ', short: 'ಕ', locale: 'kn-IN' },
  { code: 'en', label: 'English', short: 'En', locale: 'en-IN' },
  { code: 'hi', label: 'हिन्दी', short: 'हि', locale: 'hi-IN' },
  { code: 'te', label: 'తెలుగు', short: 'తె', locale: 'te-IN' },
  { code: 'ta', label: 'தமிழ்', short: 'த', locale: 'ta-IN' },
];
const DICTS = { kn, en, hi, te, ta };

const lookup = (dict, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), dict);

/** Translate with English fallback and {param} interpolation. */
export function translate(lang, key, params) {
  let s = lookup(DICTS[lang], key) ?? lookup(DICTS.en, key) ?? key;
  if (typeof s === 'string' && params) s = s.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ''));
  return s;
}

export const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* storage blocked */ } },
};

const I18nCtx = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    const saved = store.get('lang', 'kn');
    return DICTS[saved] ? saved : 'kn';
  });
  const setLang = (l) => { setLangState(l); store.set('lang', l); };
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const value = useMemo(() => {
    const meta = LANGS.find((l) => l.code === lang);
    const t = (key, params) => translate(lang, key, params);
    const money = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : `₹${Math.round(Number(n)).toLocaleString('en-IN')}`);
    const date = (iso, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => (iso ? new Intl.DateTimeFormat(meta.locale, opts).format(new Date(iso)) : '—');
    const dateTime = (iso) => date(iso, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    /** Names and villages are stored in Kannada and English; non-Kannada UIs show the English form. */
    const local = (obj, field) => (lang === 'kn' ? obj?.[`${field}_kn`] : obj?.[`${field}_en`]) || obj?.[`${field}_en`] || obj?.[`${field}_kn`] || '';
    const flagText = (f) => {
      if (f.message) return f.message;
      const p = { ...f };
      for (const k of ['sum', 'declared', 'docIncome', 'assessed']) if (k in p) p[k] = money(p[k]);
      if (p.docs) p.docs = p.docs.map((d) => t(`docs.${d}`)).join(', ');
      if (p.doc) p.doc = t(`docs.${p.doc}`);
      return t(`flags.${f.code}`, p);
    };
    const reasonText = (r) => t(`reasons.${r.code}`, { ...r, purpose: r.purpose ? t(`purposes.${r.purpose}`) : '', kind: r.kind ? t(`vulnerable.${r.kind}`) : '' });
    /** History notes: system/demo notes carry an i18n key; officer-written notes are shown as written. */
    const noteText = (e) => {
      const d = e?.data;
      if (!d?.note_key) return e?.note;
      const p = { ...(d.note_params || {}) };
      if (p.income != null) p.income = money(p.income);
      return t(d.note_key, p);
    };
    /** Field-report text: use the translatable version when present. */
    const frText = (fr, field) => {
      const k = fr?.i18n?.[field];
      return k ? t(k[0], k[1] || {}) : fr?.[field];
    };
    /** Citizen SMS: the citizen gets Kannada; other UI languages show the English copy. */
    const smsText = (kn, en) => (lang === 'kn' ? kn : en || kn);
    return { lang, setLang, meta, t, money, date, dateTime, local, flagText, reasonText, noteText, frText, smsText };
  }, [lang]);

  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export const useI18n = () => useContext(I18nCtx);
