// Realistic demo data for Kunigal taluk (Tumakuru district, Karnataka).
// Run `npm run seed` to reset. On boot the server seeds automatically when the DB is empty.
import { db, tx, getSeedVersion, setSeedVersion, SEED_VERSION } from './db.js';
import { signCertificate } from './signature.js';
import { hashPassword } from './auth.js';
import { DAY, TOTAL_SLA_DAYS, certificateNumber } from './workflow.js';
import { pathToFileURL } from 'node:url';

export const DEMO_PASSWORD = 'Demo@123';

const USERS = [
  ['operator', 'ಶ್ರುತಿ ಎಸ್.', 'Shruthi S', 'operator', 'Nadakacheri, Huliyurdurga'],
  ['va', 'ಮಂಜೇಗೌಡ ಕೆ.', 'Manjegowda K', 'va', 'Village Accountant, Huliyurdurga circle'],
  ['ri', 'ಸುರೇಶ್ ಬಾಬು ಆರ್.', 'Suresh Babu R', 'ri', 'Revenue Inspector, Huliyurdurga hobli'],
  ['tahsildar', 'ಡಾ. ಪದ್ಮಾ ಎನ್.', 'Dr. Padma N', 'tahsildar', 'Taluk Office, Kunigal'],
  ['demo', 'ಪರೀಕ್ಷಾ ಅಧಿಕಾರಿ', 'Demo Officer (all roles)', 'demo', 'Kunigal (demo)'],
];

const VILLAGES = [
  ['ಹುಲಿಯೂರುದುರ್ಗ', 'Huliyurdurga', 12.873, 77.031],
  ['ಅಮೃತೂರು', 'Amruthur', 12.951, 76.929],
  ['ಎಡೆಯೂರು', 'Yediyur', 12.995, 76.927],
  ['ಕೊತ್ತಗೆರೆ', 'Kothagere', 13.018, 77.087],
  ['ನಿಡಸಾಲೆ', 'Nidasale', 12.912, 77.002],
];

// stage, daysAgo submitted, and the case facts that drive the rule checks.
const CASES = [
  { kn: 'ಕಾವ್ಯ ಎಸ್.', en: 'Kavya S', fkn: 'ಸಿದ್ದಪ್ಪ', fen: 'Siddappa', g: 'F', age: 19, v: 0, rc: 'bpl', occ: 'student', pur: 'scholarship', dl: 6, inc: 72000, src: [['agriculture', 48000], ['daily_wage', 24000]], land: 1.5, fam: 4, stage: 'scrutiny', ago: 1 },
  { kn: 'ಲಕ್ಷ್ಮಮ್ಮ', en: 'Lakshmamma', fkn: 'ದಿ. ಹನುಮಯ್ಯ (ಪತಿ)', fen: 'Late Hanumaiah (husband)', g: 'F', age: 67, v: 1, rc: 'aay', occ: 'agri_labourer', pur: 'govt_scheme', inc: 36000, src: [['daily_wage', 36000]], land: 0, fam: 1, vul: 'widow', stage: 'scrutiny', ago: 4 },
  { kn: 'ಸುಮಾ ಆರ್.', en: 'Suma R', fkn: 'ರಾಮಣ್ಣ', fen: 'Ramanna', g: 'F', age: 31, v: 3, rc: 'apl', occ: 'private_employee', pur: 'loan', inc: 180000, src: [['salary', 180000]], land: 0, fam: 3, stage: 'scrutiny', ago: 2, salary: 264000 },
  { kn: 'ರಮೇಶ ಕೆ.', en: 'Ramesha K', fkn: 'ಕೃಷ್ಣಪ್ಪ', fen: 'Krishnappa', g: 'M', age: 42, v: 0, rc: 'bpl', occ: 'farmer', pur: 'education_admission', dl: 9, inc: 96000, src: [['agriculture', 96000]], land: 2, fam: 5, stage: 'scrutiny', ago: 3, aadhaarName: 'RAMESH K' },
  { kn: 'ಕಿರಣ್ ಕುಮಾರ್ ಎಸ್.', en: 'Kiran Kumar S', fkn: 'ಶಂಕರಪ್ಪ', fen: 'Shankarappa', g: 'M', age: 24, v: 4, rc: 'apl', occ: 'self_employed', pur: 'reservation_job', inc: 150000, src: [['business', 150000]], land: 0, fam: 4, stage: 'scrutiny', ago: 0, dupOf: 'Kiran Kumar S' },
  { kn: 'ಗೀತಾ ಎನ್.', en: 'Geetha N', fkn: 'ನರಸಿಂಹಯ್ಯ', fen: 'Narasimhaiah', g: 'F', age: 38, v: 2, rc: 'bpl', occ: 'homemaker', pur: 'govt_scheme', inc: 60000, src: [['daily_wage', 40000], ['livestock', 15000]], land: 0, fam: 4, stage: 'scrutiny', ago: 1, missing: ['self_declaration'] },
  { kn: 'ನಾಗರಾಜು ಟಿ.', en: 'Nagaraju T', fkn: 'ತಿಮ್ಮಣ್ಣ', fen: 'Thimmanna', g: 'M', age: 45, v: 1, rc: 'bpl', occ: 'daily_wage', pur: 'scholarship', inc: 84000, src: [['daily_wage', 84000]], land: 0, fam: 5, stage: 'returned_to_applicant', ago: 6, missing: ['photo'] },
  { kn: 'ರೇಖಾ ಬಿ. ಎನ್.', en: 'Rekha B N', fkn: 'ನಂಜುಂಡಯ್ಯ', fen: 'Nanjundaiah', g: 'F', age: 29, v: 4, rc: 'apl', occ: 'govt_employee', pur: 'loan', inc: 420000, src: [['salary', 420000]], land: 0, fam: 3, stage: 'returned_to_applicant', ago: 5, missing: ['salary_certificate'] },
  { kn: 'ಶಿವಕುಮಾರ ಬಿ.', en: 'Shivakumara B', fkn: 'ಬಸಪ್ಪ', fen: 'Basappa', g: 'M', age: 50, v: 2, rc: 'bpl', occ: 'farmer', pur: 'govt_scheme', inc: 45000, src: [['agriculture', 45000]], land: 6, fam: 6, stage: 'field_verification', ago: 9 },
  { kn: 'ಚಂದ್ರಮ್ಮ', en: 'Chandramma', fkn: 'ಚನ್ನಪ್ಪ', fen: 'Channappa', g: 'F', age: 54, v: 0, rc: 'aay', occ: 'agri_labourer', pur: 'govt_scheme', inc: 30000, src: [['daily_wage', 30000]], land: 0, fam: 2, vul: 'disability', stage: 'field_verification', ago: 7 },
  { kn: 'ಹರೀಶ್ ಕೆ. ಎಂ.', en: 'Harish K M', fkn: 'ಮುನಿಯಪ್ಪ', fen: 'Muniyappa', g: 'M', age: 33, v: 3, rc: 'apl', occ: 'self_employed', pur: 'loan', inc: 210000, src: [['business', 210000]], land: 0.5, fam: 4, stage: 'field_verification', ago: 15 },
  { kn: 'ಅನಿತಾ ಡಿ.', en: 'Anitha D', fkn: 'ದೊಡ್ಡಯ್ಯ', fen: 'Doddaiah', g: 'F', age: 18, v: 1, rc: 'bpl', occ: 'student', pur: 'education_admission', dl: 4, inc: 66000, src: [['agriculture', 36000], ['daily_wage', 30000]], land: 1, fam: 5, stage: 'field_verification', ago: 5 },
  { kn: 'ಪವಿತ್ರಾ ಜಿ.', en: 'Pavithra G', fkn: 'ಗಂಗಣ್ಣ', fen: 'Ganganna', g: 'F', age: 27, v: 0, rc: 'bpl', occ: 'daily_wage', pur: 'scholarship', inc: 78000, src: [['daily_wage', 78000]], land: 0, fam: 3, stage: 'field_verification', ago: 3 },
  { kn: 'ಕಿರಣ್ ಕುಮಾರ್ ಎಸ್.', en: 'Kiran Kumar S', fkn: 'ಶಂಕರಪ್ಪ', fen: 'Shankarappa', g: 'M', age: 24, v: 4, rc: 'apl', occ: 'self_employed', pur: 'reservation_job', inc: 150000, src: [['business', 150000]], land: 0, fam: 4, stage: 'field_verification', ago: 6, dupOf: 'Kiran Kumar S' },
  { kn: 'ರಂಗಸ್ವಾಮಿ', en: 'Rangaswamy', fkn: 'ರಂಗಯ್ಯ', fen: 'Rangaiah', g: 'M', age: 71, v: 3, rc: 'bpl', occ: 'farmer', pur: 'govt_scheme', inc: 54000, src: [['agriculture', 54000]], land: 2.5, fam: 2, vul: 'senior', stage: 'ri_review', ago: 12, assessed: 56000, vaRec: 'approve' },
  { kn: 'ಮಹೇಶ ವಿ.', en: 'Mahesha V', fkn: 'ವೆಂಕಟಪ್ಪ', fen: 'Venkatappa', g: 'M', age: 39, v: 2, rc: 'bpl', occ: 'self_employed', pur: 'reservation_job', inc: 90000, src: [['business', 90000]], land: 0, fam: 4, stage: 'ri_review', ago: 18, assessed: 168000, vaRec: 'approve' },
  { kn: 'ಯಶೋದಾ ಪಿ.', en: 'Yashoda P', fkn: 'ಪುಟ್ಟಸ್ವಾಮಿ', fen: 'Puttaswamy', g: 'F', age: 44, v: 4, rc: 'apl', occ: 'homemaker', pur: 'scholarship', dl: 8, inc: 110000, src: [['agriculture', 70000], ['livestock', 40000]], land: 2, fam: 4, stage: 'ri_review', ago: 11, assessed: 115000, vaRec: 'approve' },
  { kn: 'ವೆಂಕಟೇಶ್ ಎಲ್.', en: 'Venkatesh L', fkn: 'ಲಕ್ಕಪ್ಪ', fen: 'Lakkappa', g: 'M', age: 47, v: 0, rc: 'apl', occ: 'govt_employee', pur: 'loan', inc: 380000, src: [['salary', 380000]], land: 0, fam: 4, stage: 'tahsildar_decision', ago: 17, assessed: 380000, vaRec: 'approve', riRec: 'approve', salary: 380000 },
  { kn: 'ಶಾರದಮ್ಮ', en: 'Sharadamma', fkn: 'ದಿ. ಬೋರಯ್ಯ (ಪತಿ)', fen: 'Late Boraiah (husband)', g: 'F', age: 63, v: 1, rc: 'aay', occ: 'agri_labourer', pur: 'govt_scheme', inc: 28000, src: [['daily_wage', 28000]], land: 0, fam: 1, vul: 'widow', stage: 'tahsildar_decision', ago: 22, assessed: 30000, vaRec: 'approve', riRec: 'approve' },
  { kn: 'ಬಸವರಾಜು ಜಿ.', en: 'Basavaraju G', fkn: 'ಗುರುಸಿದ್ದಪ್ಪ', fen: 'Gurusiddappa', g: 'M', age: 52, v: 3, rc: 'bpl', occ: 'farmer', pur: 'reservation_job', inc: 70000, src: [['agriculture', 70000]], land: 8, fam: 6, stage: 'tahsildar_decision', ago: 16, assessed: 310000, vaRec: 'reject', riRec: 'reject' },
  { kn: 'ಪ್ರಕಾಶ್ ಎಂ.', en: 'Prakash M', fkn: 'ಮರಿಯಪ್ಪ', fen: 'Mariyappa', g: 'M', age: 36, v: 2, rc: 'apl', occ: 'govt_employee', pur: 'loan', inc: 360000, src: [['salary', 360000]], land: 0, fam: 4, stage: 'approved', ago: 25, assessed: 360000, vaRec: 'approve', riRec: 'approve', salary: 360000 },
  { kn: 'ತಿಮ್ಮಯ್ಯ', en: 'Thimmaiah', fkn: 'ಕರಿಯಪ್ಪ', fen: 'Kariyappa', g: 'M', age: 58, v: 4, rc: 'bpl', occ: 'farmer', pur: 'govt_scheme', inc: 62000, src: [['agriculture', 62000]], land: 2, fam: 3, stage: 'approved', ago: 30, assessed: 60000, vaRec: 'approve', riRec: 'approve' },
  { kn: 'ಸೌಮ್ಯ ಕೆ.', en: 'Soumya K', fkn: 'ಕೆಂಪಯ್ಯ', fen: 'Kempaiah', g: 'F', age: 20, v: 0, rc: 'bpl', occ: 'student', pur: 'scholarship', inc: 58000, src: [['daily_wage', 58000]], land: 0, fam: 4, stage: 'approved', ago: 20, assessed: 58000, vaRec: 'approve', riRec: 'approve' },
  { kn: 'ಮಂಜುನಾಥ ಎಚ್. ಆರ್.', en: 'Manjunatha H R', fkn: 'ರಾಮಯ್ಯ', fen: 'Ramaiah', g: 'M', age: 41, v: 1, rc: 'apl', occ: 'self_employed', pur: 'loan', inc: 240000, src: [['business', 240000]], land: 0, fam: 5, stage: 'approved', ago: 35, assessed: 250000, vaRec: 'approve', riRec: 'approve' },
  { kn: 'ಗಂಗಾಧರ ಎಸ್.', en: 'Gangadhara S', fkn: 'ಸಿದ್ದಲಿಂಗಯ್ಯ', fen: 'Siddalingaiah', g: 'M', age: 46, v: 2, rc: 'bpl', occ: 'farmer', pur: 'reservation_job', inc: 50000, src: [['agriculture', 50000]], land: 10, fam: 5, stage: 'rejected', ago: 28, assessed: 420000, vaRec: 'reject', riRec: 'reject' },
];

const ORDER = ['scrutiny', 'field_verification', 'ri_review', 'tahsildar_decision'];
const STEP_DAYS = [1.5, 5, 3, 2]; // typical time spent in each stage for history

const DOC_TYPES = ['application_form', 'aadhaar', 'self_declaration', 'photo', 'ration_card', 'salary_certificate', 'rtc'];

export function resetAndSeed() {
  tx(() => {
    for (const t of ['notifications', 'ai_runs', 'events', 'documents', 'applications', 'users']) db.exec(`DELETE FROM ${t}`);
    const insUser = db.prepare('INSERT INTO users (username, password_hash, name_kn, name_en, role, office) VALUES (?, ?, ?, ?, ?, ?)');
    const hash = hashPassword(DEMO_PASSWORD); // one hash reused - demo accounts share a password
    const ids = {};
    for (const [u, kn, en, role, office] of USERS) ids[role] = Number(insUser.run(u, hash, kn, en, role, office).lastInsertRowid);
    const names = Object.fromEntries(USERS.map(([, kn, , role]) => [role, kn]));

    const insApp = db.prepare(`INSERT INTO applications (id, name_kn, name_en, father_kn, father_en, gender, age, phone, aadhaar_last4,
      village_kn, village_en, ration_card, occupation, purpose, purpose_deadline, declared_income, income_sources, land_acres,
      family_size, vulnerable, channel, stage, submitted_at, stage_entered_at, sla_due, returned_count, field_report,
      va_recommendation, ri_recommendation, ri_note, certified_income, decision_order, certificate_no, decided_at, created_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    const insDoc = db.prepare('INSERT INTO documents (app_id, doc_type, provided, verified, extracted, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)');
    const insEv = db.prepare('INSERT INTO events (app_id, at, actor_id, actor_name, role, action, stage_from, stage_to, note, data) VALUES (?,?,?,?,?,?,?,?,?,?)');
    const insSms = db.prepare('INSERT INTO notifications (app_id, phone, message, message_en, at) VALUES (?, ?, ?, ?, ?)');

    const now = Date.now();
    let certSeq = 100;
    CASES.forEach((c, i) => {
      const id = `IC-KUN-2026-${String(1040 + i).padStart(5, '0')}`;
      const [vkn, ven, lat, lng] = VILLAGES[c.v];
      const submitted = now - c.ago * DAY - (i % 5) * 3600 * 1000;
      const iso = (t) => new Date(t).toISOString();
      const phone = c.dupOf ? '9845012399' : `98450${String(12000 + i * 37).slice(-5)}`;
      const aadhaar = c.dupOf ? '4471' : String(1000 + ((i * 7919) % 9000));
      const terminal = ['approved', 'rejected'].includes(c.stage);
      const returned = c.stage === 'returned_to_applicant';
      const stageIdx = terminal ? 4 : returned ? 0 : ORDER.indexOf(c.stage);

      // Build the event trail and compute when the current stage began.
      const events = [];
      let t = submitted;
      // Seed notes carry an i18n key so they display in whichever language the officer selects.
      events.push([iso(t), ids.operator, names.operator, 'operator', 'submitted', null, 'scrutiny', 'ಕೌಂಟರ್‌ನಲ್ಲಿ ಅರ್ಜಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ', JSON.stringify({ note_key: 'seed.received' })]);
      const passNotes = [
        ['ಎಲ್ಲಾ ದಾಖಲೆಗಳು ಸರಿಯಾಗಿವೆ. ಸ್ಥಳ ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸಲಾಗಿದೆ.', 'seed.docsOk'],
        ['ಸ್ಥಳ ಪರಿಶೀಲನೆ ಮಾಡಲಾಗಿದೆ, ನೆರೆಹೊರೆಯವರ ಹೇಳಿಕೆ ಪಡೆಯಲಾಗಿದೆ.', 'seed.fieldDone'],
        ['ಗ್ರಾಮ ಆಡಳಿತ ಅಧಿಕಾರಿಯವರ ವರದಿ ಪರಿಶೀಲಿಸಲಾಗಿದೆ.', 'seed.riChecked'],
      ];
      const roles = ['operator', 'va', 'ri', 'tahsildar'];
      for (let s = 0; s < Math.min(stageIdx, 3); s++) {
        t += STEP_DAYS[s] * DAY * (0.7 + ((i * 13) % 7) / 10);
        const data = { note_key: passNotes[s][1], ...(s === 1 ? { geo: { lat, lng, acc: 18 }, recommendation: c.vaRec, assessed_income: c.assessed } : s === 2 ? { recommendation: c.riRec } : {}) };
        events.push([iso(t), ids[roles[s]], names[roles[s]], roles[s], 'forward', ORDER[s], ORDER[s + 1], passNotes[s][0], JSON.stringify(data)]);
      }
      let decidedAt = null;
      if (terminal) {
        t += STEP_DAYS[3] * DAY;
        decidedAt = iso(Math.min(t, now - 3600 * 1000));
        const note = c.stage === 'approved'
          ? `ವಾರ್ಷಿಕ ಕುಟುಂಬ ಆದಾಯ ₹${c.assessed.toLocaleString('en-IN')} ಎಂದು ದೃಢೀಕರಿಸಿ ಪ್ರಮಾಣ ಪತ್ರ ನೀಡಲಾಗಿದೆ.`
          : `ಸ್ಥಳ ಪರಿಶೀಲನೆಯಲ್ಲಿ ${c.land} ಎಕರೆ ನೀರಾವರಿ ಜಮೀನು ಕಂಡುಬಂದಿದೆ; ಘೋಷಿತ ಆದಾಯ ವಾಸ್ತವಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ.`;
        const data = c.stage === 'approved'
          ? { ai_used: true, note_key: 'seed.approved', note_params: { income: c.assessed }, certified_income: c.assessed }
          : { ai_used: true, note_key: 'seed.rejected', note_params: { acres: c.land } };
        events.push([decidedAt, ids.tahsildar, names.tahsildar, 'tahsildar', c.stage === 'approved' ? 'approve' : 'reject', 'tahsildar_decision', c.stage, note, JSON.stringify(data)]);
      }
      if (returned) {
        t += 1 * DAY;
        const photo = c.missing[0] === 'photo';
        events.push([iso(t), ids.operator, names.operator, 'operator', 'return_to_applicant', 'scrutiny', 'returned_to_applicant',
          photo ? 'ಇತ್ತೀಚಿನ ಭಾವಚಿತ್ರ ಸಲ್ಲಿಸಿ' : 'ಉದ್ಯೋಗದಾತರಿಂದ ವೇತನ ಪ್ರಮಾಣ ಪತ್ರ ಸಲ್ಲಿಸಿ', JSON.stringify({ note_key: photo ? 'seed.returnPhoto' : 'seed.returnSalary' })]);
      }
      const stageEntered = events[events.length - 1][0];

      const fieldReport = stageIdx >= 2 ? {
        occupation: c.occ, family_members: c.fam,
        income_sources: c.assessed !== c.inc ? [{ source: c.src[0][0], amount: c.assessed }] : c.src.map(([source, amount]) => ({ source, amount })),
        assessed_income: c.assessed,
        land_details: c.land ? `${c.land} ಎಕರೆ${c.land >= 8 ? ' (ಬೋರ್‌ವೆಲ್ ನೀರಾವರಿ, ಅಡಿಕೆ ತೋಟ)' : ' ಒಣಭೂಮಿ'}` : 'ಜಮೀನು ಇಲ್ಲ',
        neighbours: 'ಇಬ್ಬರು ನೆರೆಹೊರೆಯವರ ಹೇಳಿಕೆ ಪಡೆಯಲಾಗಿದೆ',
        remarks: c.assessed > c.inc * 1.25 ? 'ಘೋಷಿತ ಆದಾಯಕ್ಕಿಂತ ಹೆಚ್ಚಿನ ಆದಾಯ ಕಂಡುಬಂದಿದೆ' : 'ಘೋಷಿತ ಆದಾಯ ವಾಸ್ತವಕ್ಕೆ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ',
        geo: { lat, lng, acc: 18 }, visited_at: events[2]?.[0],
        // Translatable versions of the free-text fields above (demo data only).
        i18n: {
          land_details: c.land ? [c.land >= 8 ? 'seed.frLandIrrigated' : 'seed.frLandDry', { acres: c.land }] : ['seed.frNoLand'],
          neighbours: ['seed.frNeighbours'],
          remarks: [c.assessed > c.inc * 1.25 ? 'seed.frRemarksHigh' : 'seed.frRemarksOk'],
        },
      } : null;

      const certNo = c.stage === 'approved' ? certificateNumber(++certSeq) : null;
      insApp.run(id, c.kn, c.en, c.fkn, c.fen, c.g, c.age, phone, aadhaar, vkn, ven, c.rc, c.occ, c.pur,
        c.dl ? iso(now + c.dl * DAY).slice(0, 10) : null, c.inc, JSON.stringify(c.src.map(([source, amount]) => ({ source, amount }))),
        c.land, c.fam, c.vul ?? null, ['counter', 'online', 'grama_one'][i % 3], c.stage, iso(submitted), stageEntered,
        iso(submitted + TOTAL_SLA_DAYS * DAY), returned ? 1 : 0, fieldReport ? JSON.stringify(fieldReport) : null,
        c.vaRec ?? null, c.riRec ?? null, null,
        c.stage === 'approved' ? c.assessed : null, null, certNo, decidedAt, ids.operator);

      for (const type of DOC_TYPES) {
        const needed = type === 'salary_certificate' ? ['govt_employee', 'private_employee'].includes(c.occ)
          : type === 'rtc' ? c.land > 0 : type === 'ration_card' ? c.rc !== 'none' : true;
        if (!needed) continue;
        const provided = !(c.missing || []).includes(type);
        let extracted = null;
        if (type === 'aadhaar' && provided) extracted = { name: c.aadhaarName || c.en.toUpperCase(), id_last4: aadhaar };
        if (type === 'salary_certificate' && provided && c.salary) extracted = { name: c.en.toUpperCase(), annual_income: c.salary };
        insDoc.run(id, type, provided ? 1 : 0, stageIdx > 0 && provided ? 1 : 0, extracted ? JSON.stringify(extracted) : null, provided ? iso(submitted) : null);
      }
      for (const e of events) insEv.run(id, ...e);
      insSms.run(id, phone, `ನಿಮ್ಮ ಆದಾಯ ಪ್ರಮಾಣ ಪತ್ರ ಅರ್ಜಿ ${id} ಸ್ವೀಕರಿಸಲಾಗಿದೆ. - ನಾಡಕಚೇರಿ`,
        `Your income certificate application ${id} has been received. - Nadakacheri`, iso(submitted));
      if (certNo) {
        const signed = { id, certificate_no: certNo, name_en: c.en, certified_income: c.assessed, decided_at: decidedAt, signed_by: 'Dr. Padma N' };
        db.prepare('UPDATE applications SET signed_by = ?, signature = ? WHERE id = ?').run(signed.signed_by, signCertificate(signed), id);
      }
    });
    setSeedVersion();
  });
  console.log(`[seed] Demo data loaded: ${CASES.length} applications, ${USERS.length} users (password ${DEMO_PASSWORD}).`);
}

export function seedIfEmpty() {
  const { n } = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  if (n === 0 || getSeedVersion() < SEED_VERSION) resetAndSeed();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--reset')) resetAndSeed();
