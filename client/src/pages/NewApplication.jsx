import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Save, ShieldCheck, User, Wallet, FileCheck2 } from 'lucide-react';
import { api } from '../api.js';
import { useI18n } from '../i18n.jsx';
import { useErrorToast, useToast } from '../ui.jsx';

const VILLAGES = [['ಹುಲಿಯೂರುದುರ್ಗ', 'Huliyurdurga'], ['ಅಮೃತೂರು', 'Amruthur'], ['ಎಡೆಯೂರು', 'Yediyur'], ['ಕೊತ್ತಗೆರೆ', 'Kothagere'], ['ನಿಡಸಾಲೆ', 'Nidasale']];
const OCC = ['farmer', 'agri_labourer', 'daily_wage', 'govt_employee', 'private_employee', 'self_employed', 'homemaker', 'student', 'other'];
const PUR = ['scholarship', 'education_admission', 'reservation_job', 'loan', 'govt_scheme', 'other'];
const SRC = ['salary', 'agriculture', 'daily_wage', 'business', 'livestock', 'pension', 'other'];

export default function NewApplication() {
  const { t, money } = useI18n();
  const nav = useNavigate();
  const toast = useToast();
  const showError = useErrorToast();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({
    name_kn: '', name_en: '', father_kn: '', father_en: '', gender: 'F', age: '', phone: '', aadhaar_last4: '',
    village_kn: '', village_en: '', ration_card: 'bpl', occupation: 'farmer', purpose: 'scholarship', purpose_deadline: '',
    vulnerable: '', channel: 'counter', family_size: 4, land_acres: 0, declared_income: '', note: '',
  });
  const [sources, setSources] = useState([{ source: 'agriculture', amount: '' }]);
  const [docs, setDocs] = useState({ application_form: true, aadhaar: true, self_declaration: true, photo: true, ration_card: true });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const required = useMemo(() => {
    const r = ['application_form', 'aadhaar', 'self_declaration', 'photo'];
    if (['govt_employee', 'private_employee'].includes(f.occupation)) r.push('salary_certificate');
    if (Number(f.land_acres) > 0) r.push('rtc');
    return [...r, 'ration_card'];
  }, [f.occupation, f.land_acres]);
  const sum = sources.reduce((s, x) => s + (Number(x.amount) || 0), 0);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = {
        ...f, age: Number(f.age), family_size: Number(f.family_size), land_acres: Number(f.land_acres),
        declared_income: Number(f.declared_income || sum), income_sources: sources.filter((s) => Number(s.amount) > 0).map((s) => ({ ...s, amount: Number(s.amount) })),
        documents: Object.fromEntries(required.map((d) => [d, !!docs[d]])),
        father_kn: f.father_kn || undefined, father_en: f.father_en || undefined, note: f.note || undefined,
      };
      const d = await api('/applications', { method: 'POST', body });
      toast(t('newApp.created', { id: d.app.id }));
      nav(`/applications/${d.app.id}`);
    } catch (err) { showError(err); }
    finally { setBusy(false); }
  };

  const sel = (k, opts, ns) => <select value={f[k]} onChange={set(k)}>{opts.map((o) => <option key={o} value={o}>{t(`${ns}.${o}`)}</option>)}</select>;

  return (
    <form className="stack-l narrow" onSubmit={submit}>
      <h1 className="page-title">{t('newApp.title')}</h1>

      <section className="card">
        <h3 className="card-title"><User size={18} /> {t('newApp.applicant')}</h3>
        <div className="form-grid">
          <label className="field"><span>{t('newApp.nameKn')}</span><input lang="kn" required minLength={2} value={f.name_kn} onChange={set('name_kn')} placeholder="ಉದಾ: ರಮೇಶ ಕೆ." /></label>
          <label className="field"><span>{t('newApp.nameEn')}</span><input required minLength={2} value={f.name_en} onChange={set('name_en')} placeholder="Ramesha K" /></label>
          <label className="field"><span>{t('newApp.fatherKn')}</span><input lang="kn" value={f.father_kn} onChange={set('father_kn')} /></label>
          <label className="field"><span>{t('newApp.fatherEn')}</span><input value={f.father_en} onChange={set('father_en')} /></label>
          <label className="field"><span>{t('detail.gender')}</span>{sel('gender', ['F', 'M', 'O'], 'gender')}</label>
          <label className="field"><span>{t('detail.age')}</span><input type="number" min="0" max="120" required value={f.age} onChange={set('age')} /></label>
          <label className="field"><span>{t('detail.phone')}</span><input inputMode="numeric" pattern="[6-9][0-9]{9}" required value={f.phone} onChange={set('phone')} placeholder="98450xxxxx" /></label>
          <label className="field"><span>{t('newApp.aadhaar4')}</span><input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required value={f.aadhaar_last4} onChange={set('aadhaar_last4')} /></label>
        </div>
        <div className="field"><span>{t('detail.village')}</span>
          <div className="chips">{VILLAGES.map(([kn, en]) => (
            <button type="button" key={en} className={`chip ${f.village_en === en ? 'active' : ''}`} onClick={() => setF({ ...f, village_kn: kn, village_en: en })}>{kn} · {en}</button>
          ))}</div>
        </div>
        <div className="form-grid">
          <label className="field"><span>{t('newApp.villageKn')}</span><input lang="kn" required value={f.village_kn} onChange={set('village_kn')} /></label>
          <label className="field"><span>{t('newApp.villageEn')}</span><input required value={f.village_en} onChange={set('village_en')} /></label>
        </div>
        <small className="muted"><ShieldCheck size={12} /> {t('newApp.privacy')}</small>
      </section>

      <section className="card">
        <h3 className="card-title"><Wallet size={18} /> {t('newApp.income')}</h3>
        <div className="form-grid">
          <label className="field"><span>{t('detail.occupation')}</span>{sel('occupation', OCC, 'occupations')}</label>
          <label className="field"><span>{t('detail.purpose')}</span>{sel('purpose', PUR, 'purposes')}</label>
          <label className="field"><span>{t('detail.deadline')}</span><input type="date" value={f.purpose_deadline} onChange={set('purpose_deadline')} /></label>
          <label className="field"><span>{t('detail.ration')}</span>{sel('ration_card', ['none', 'apl', 'bpl', 'aay'], 'ration')}</label>
          <label className="field"><span>{t('detail.family')}</span><input type="number" min="1" max="30" value={f.family_size} onChange={set('family_size')} /></label>
          <label className="field"><span>{t('detail.land')} ({t('detail.acres', { n: '' }).trim()})</span><input type="number" min="0" step="0.1" value={f.land_acres} onChange={set('land_acres')} /></label>
          <label className="field"><span>{t('detail.channel')}</span>{sel('channel', ['counter', 'online', 'grama_one'], 'channel')}</label>
          <label className="field"><span>{t('vulnerable.senior')} / {t('vulnerable.disability')} / {t('vulnerable.widow')}</span>
            <select value={f.vulnerable} onChange={set('vulnerable')}><option value="">{t('newApp.none')}</option>{['senior', 'disability', 'widow'].map((v) => <option key={v} value={v}>{t(`vulnerable.${v}`)}</option>)}</select>
          </label>
        </div>
        <div className="field"><span>{t('detail.sources')}</span>
          {sources.map((s, i) => (
            <div key={i} className="source-row">
              <select value={s.source} onChange={(e) => setSources(sources.map((x, j) => (j === i ? { ...x, source: e.target.value } : x)))}>{SRC.map((o) => <option key={o} value={o}>{t(`sources.${o}`)}</option>)}</select>
              <input type="number" min="0" placeholder={t('newApp.amount')} value={s.amount} onChange={(e) => setSources(sources.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
              <button type="button" className="icon-btn" onClick={() => setSources(sources.filter((_, j) => j !== i))} aria-label={t('newApp.remove')}><Trash2 size={16} /></button>
            </div>
          ))}
          <button type="button" className="btn ghost sm" onClick={() => setSources([...sources, { source: 'other', amount: '' }])}><Plus size={14} /> {t('newApp.addSource')}</button>
        </div>
        <label className="field"><span>{t('detail.declaredIncome')} (₹)</span>
          <input className="big-input" type="number" min="0" value={f.declared_income} onChange={set('declared_income')} placeholder={String(sum || '')} />
          <small className="muted">{t('newApp.sum', { sum: money(sum) })}</small>
        </label>
      </section>

      <section className="card">
        <h3 className="card-title"><FileCheck2 size={18} /> {t('newApp.docs')}</h3>
        <div className="check-grid">
          {required.map((d) => (
            <label key={d} className={`check ${docs[d] ? 'on' : ''}`}>
              <input type="checkbox" checked={!!docs[d]} onChange={(e) => setDocs({ ...docs, [d]: e.target.checked })} /> <span>{t(`docs.${d}`)}{d === 'ration_card' && <small className="muted"> ({t('detail.optional')})</small>}</span>
            </label>
          ))}
        </div>
        <label className="field"><span>{t('form.note')}</span><textarea rows={2} value={f.note} onChange={set('note')} /></label>
      </section>

      <div className="sticky-actions"><button className="btn primary lg" disabled={busy}>{busy ? <span className="spinner sm" /> : <Save size={18} />} {t('newApp.submit')}</button></div>
    </form>
  );
}
