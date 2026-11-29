import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BadgeCheck, ShieldX } from 'lucide-react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { LangSwitch } from '../App.jsx';

/** Public page opened by scanning the certificate QR code - shows only what is printed on the certificate. */
export default function Verify() {
  const { certNo } = useParams();
  const { t, money, local, date } = useI18n();
  const [r, setR] = useState(null);
  useEffect(() => { api(`/verify/${encodeURIComponent(certNo)}`).then(setR).catch(() => setR({ valid: false })); }, [certNo]);
  return (
    <div className="verify-page">
      <div className="row between"><div className="brand"><div className="logo sm">ಆ</div><b>{t('app.name')}</b></div><LangSwitch /></div>
      <div className={`verify-card ${r?.valid ? 'ok' : r ? 'bad' : ''}`}>
        {!r ? <div className="spinner" /> : r.valid ? (
          <>
            <BadgeCheck size={56} className="verify-icon" />
            <h1>{t('verify.valid')}</h1>
            <p className="mono">{r.certificate_no}</p>
            <dl className="kv">
              <div className="kv-row"><dt>{t('detail.applicant')}</dt><dd>{local(r, 'name')}</dd></div>
              <div className="kv-row"><dt>{t('detail.relation')}</dt><dd>{local(r, 'father')}</dd></div>
              <div className="kv-row"><dt>{t('detail.village')}</dt><dd>{local(r, 'village')}</dd></div>
              <div className="kv-row"><dt>{t('verify.income')}</dt><dd><b>{money(r.certified_income)}</b></dd></div>
              <div className="kv-row"><dt>{t('verify.issued')}</dt><dd>{date(r.decided_at)}</dd></div>
              <div className="kv-row"><dt>{t('extra.signedBy')}</dt><dd>{r.signed_by} · {t('roles.tahsildar')}</dd></div>
              <div className="kv-row"><dt>{t('extra.signatureId')}</dt><dd className="mono">{r.fingerprint || '—'}</dd></div>
            </dl>
            <div className={`dsig ${r.signature_valid ? 'ok' : 'bad'}`}>
              <span className="dsig-icon">{r.signature_valid ? '✔' : '✖'}</span>
              <b>{r.signature_valid ? t('extra.sigValid') : t('extra.sigInvalid')}</b>
            </div>
          </>
        ) : (
          <><ShieldX size={56} className="verify-icon" /><h1>{t('verify.title')}</h1><p>{t('verify.invalid')}</p><p className="mono">{certNo}</p></>
        )}
      </div>
      <small className="muted center">Prototype demo · {t('verify.title')}</small>
    </div>
  );
}
