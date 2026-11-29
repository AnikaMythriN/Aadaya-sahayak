import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Printer, ArrowLeft, ShieldCheck } from 'lucide-react';
import { api } from '../api.js';
import { translate, useI18n } from '../i18n.jsx';

const fmt = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

/** Bilingual (Kannada + English) printable certificate with a QR code for public verification. */
export default function Certificate() {
  const { id } = useParams();
  const { t } = useI18n();
  const [c, setC] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { api(`/applications/${id}/certificate`).then(setC).catch((e) => setErr(e.code)); }, [id]);
  if (err) return <div className="center-screen"><p>{t(`errors.${err}`)}</p><Link to="/" className="btn ghost">{t('detail.back')}</Link></div>;
  if (!c) return <div className="center-screen"><div className="spinner" /></div>;
  const a = c.app;
  const issued = new Date(a.decided_at);

  return (
    <div className="cert-page">
      <div className="cert-toolbar no-print">
        <Link to={`/applications/${a.id}`} className="btn ghost"><ArrowLeft size={16} /> {t('detail.back')}</Link>
        <div className="row gap-s">
          <a className="btn ghost" href={c.verify_url} target="_blank" rel="noreferrer"><ShieldCheck size={16} /> {t('extra.verifyLink')}</a>
          <button className="btn primary" onClick={() => window.print()}><Printer size={16} /> {t('cert.print')}</button>
        </div>
      </div>
      <article className="certificate">
        <div className="cert-watermark" aria-hidden="true">DEMO</div>
        <header className="cert-head">
          <div className="cert-seal">ಆ</div>
          <div>
            <h2>ಕಂದಾಯ ಇಲಾಖೆ · Revenue Department</h2>
            <p>ತಹಶೀಲ್ದಾರ್ ಕಚೇರಿ, ಕುಣಿಗಲ್ ತಾಲ್ಲೂಕು, ತುಮಕೂರು ಜಿಲ್ಲೆ</p>
            <p>Office of the Tahsildar, Kunigal Taluk, Tumakuru District</p>
          </div>
        </header>
        <h1 className="cert-title">ಆದಾಯ ಪ್ರಮಾಣ ಪತ್ರ <span>Income Certificate</span></h1>
        <div className="cert-meta">
          <span>{translate('kn', 'cert.number')} / Certificate No: <b className="mono">{a.certificate_no}</b></span>
          <span>{translate('kn', 'cert.date')} / Date: <b>{issued.toLocaleDateString('en-IN')}</b></span>
        </div>
        <p className="cert-body" lang="kn">
          {translate('kn', 'tpl.approveOrder', { name: a.name_kn, relation: a.father_kn || '', village: a.village_kn, income: fmt(a.certified_income) })}
        </p>
        <p className="cert-body en">
          {translate('en', 'tpl.approveOrder', { name: a.name_en, relation: a.father_en || '', village: a.village_en, income: fmt(a.certified_income) })}
        </p>
        <div className="cert-income">{fmt(a.certified_income)} <small>/ ವರ್ಷ · per annum</small></div>
        <footer className="cert-foot">
          <div className="cert-qr">
            <img src={c.qr} alt="QR" width="120" height="120" />
            <small>{translate('kn', 'cert.scan')} · Scan to verify</small>
            <a className="cert-link" href={c.verify_url} target="_blank" rel="noreferrer">{c.verify_url}</a>
          </div>
          <div className="cert-sign">
            <div className="sign-script">{a.signed_by || 'Tahsildar'}</div>
            <div className="sign-line" />
            <b>ತಹಶೀಲ್ದಾರ್ · Tahsildar, Kunigal</b>
            <div className={`dsig ${a.signature_valid ? 'ok' : 'bad'}`}>
              <span className="dsig-icon">{a.signature_valid ? '✔' : '✖'}</span>
              <div>
                <b>{a.signature_valid ? 'ಡಿಜಿಟಲ್ ಸಹಿ ಮಾಡಲಾಗಿದೆ · Digitally signed' : 'Signature not valid'}</b>
                <small>{a.signed_by} · {issued.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small>
                <small className="mono">Signature ID: {a.fingerprint}</small>
              </div>
            </div>
            <small className="mono">Ref: {a.id}</small>
          </div>
        </footer>
        <p className="cert-disclaimer">Prototype demo output for evaluation only – not a legally valid government document.</p>
      </article>
    </div>
  );
}
