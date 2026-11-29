import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { useI18n } from '../i18n.jsx';

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

/** Speech-to-text in the officer's language (Chrome / Edge / Android). Appends final phrases via onText. */
export default function VoiceButton({ onText }) {
  const { t, meta } = useI18n();
  const [on, setOn] = useState(false);
  const rec = useRef(null);
  useEffect(() => () => rec.current?.stop(), []);
  if (!Recognition) return <span className="muted tiny" title={t('va.noSpeech')}><Mic size={14} /> ✕</span>;

  const start = () => {
    const r = new Recognition();
    r.lang = meta.locale;
    r.continuous = true;
    r.interimResults = false;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript.trim());
    };
    r.onend = () => setOn(false);
    r.onerror = () => setOn(false);
    r.start();
    rec.current = r;
    setOn(true);
  };
  return (
    <button type="button" className={`btn sm ${on ? 'danger pulse' : 'ghost'}`} onClick={() => (on ? rec.current?.stop() : start())}>
      {on ? <Square size={14} /> : <Mic size={14} />} {on ? t('va.stop') : t('va.speak')}
    </button>
  );
}

/** Read text aloud with the browser's voice for the current language, when available. */
export function speak(text, locale) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang === locale || v.lang.startsWith(locale.slice(0, 2)));
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
}
