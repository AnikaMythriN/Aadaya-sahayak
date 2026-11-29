import { useState } from 'react';
import { Sparkles, MapPin, MessageSquareText, ArrowRight, Upload, CheckCircle2, XCircle, Undo2, Send, Inbox, PauseCircle } from 'lucide-react';
import { useI18n } from '../i18n.jsx';
import { Avatar } from '../ui.jsx';

const ICONS = { submitted: Inbox, forward: Send, approve: CheckCircle2, reject: XCircle, return_to_applicant: Undo2, send_back: Undo2, send_back_ri: Undo2, send_back_va: Undo2, resubmit: Send, document_uploaded: Upload };
const TONES = { approve: 'ok', reject: 'danger', return_to_applicant: 'warn', send_back: 'warn', send_back_ri: 'warn', send_back_va: 'warn', document_uploaded: 'muted' };

export default function Timeline({ events }) {
  const { t, dateTime, money, lang, noteText, smsText } = useI18n();
  const [openSms, setOpenSms] = useState(null);
  return (
    <ol className="timeline">
      {[...events].reverse().map((e) => {
        const Icon = ICONS[e.action] || ArrowRight;
        const d = e.data || {};
        const actor = lang === 'kn' ? e.actor_name : e.actor_name_en || e.actor_name;
        const note = noteText(e);
        return (
          <li key={e.id} className={`tl-item tone-${TONES[e.action] || 'brand'}`}>
            <span className="tl-icon"><Icon size={14} /></span>
            <div className="tl-body">
              <div className="row between gap-s wrap">
                <b>{t(`history.${e.action}`)}</b>
                <small className="muted">{dateTime(e.at)}</small>
              </div>
              <div className="tl-actor"><Avatar name={e.actor_name_en || e.actor_name} size={20} /> {actor} · <span className="muted">{t(`roles.${e.role}`)}</span></div>
              {e.stage_from && e.stage_to && e.stage_from !== e.stage_to && (
                <div className="tl-move"><span>{t(`stages.${e.stage_from}`)}</span> <ArrowRight size={12} /> <span>{t(`stages.${e.stage_to}`)}</span></div>
              )}
              {note && <p className="tl-note">{note}</p>}
              <div className="chips">
                {d.ai_used && (
                  <span className={`pill ai ${d.ai_agreed === false ? 'override' : ''}`}><Sparkles size={12} /> {t('detail.aiTag')}
                    {d.ai_agreed === true && ` · ${t('detail.agreed')}`}{d.ai_agreed === false && ` · ${t('detail.overrode')}`}</span>
                )}
                {d.recommendation && <span className={`pill rec-${d.recommendation}`}>{t(`detail.recommend.${d.recommendation}`)}</span>}
                {d.assessed_income != null && <span className="pill">{t('detail.assessedIncome')}: {money(d.assessed_income)}</span>}
                {d.certified_income != null && <span className="pill ok">{t('detail.certifiedIncome')}: {money(d.certified_income)}</span>}
                {d.doc_type && <span className="pill">{t(`docs.${d.doc_type}`)}</span>}
                {d.paused_days != null && <span className="pill"><PauseCircle size={12} /> {t('detail.paused', { days: d.paused_days })}</span>}
                {d.geo && (
                  <a className="pill link" href={`https://www.google.com/maps?q=${d.geo.lat},${d.geo.lng}`} target="_blank" rel="noreferrer">
                    <MapPin size={12} /> {t('detail.geoTagged')}
                  </a>
                )}
                {d.sms && <button className="pill link" onClick={() => setOpenSms(openSms === e.id ? null : e.id)}><MessageSquareText size={12} /> {t('detail.sms')}</button>}
              </div>
              {openSms === e.id && (
                <div className="sms-bubble">{smsText(d.sms, d.sms_en)}{lang !== 'kn' && <small className="block muted">{t('extra.smsKannadaHint')}</small>}</div>
              )}
              {d.signature && <span className="pill ok mono">✍ {d.signature}</span>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
