// Citizen SMS (simulated outbox). The citizen receives the Kannada text (official language of the state);
// an English copy is stored so officers using other UI languages can read what was sent.
import { db } from './db.js';

const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });

const TEMPLATES = {
  submitted: {
    kn: (a) => `ನಿಮ್ಮ ಆದಾಯ ಪ್ರಮಾಣ ಪತ್ರ ಅರ್ಜಿ ${a.id} ಸ್ವೀಕರಿಸಲಾಗಿದೆ. ಸಕಾಲ ಗಡುವು: ${fmtDate(a.sla_due)}. - ನಾಡಕಚೇರಿ`,
    en: (a) => `Your income certificate application ${a.id} has been received. Sakala due date: ${fmtDate(a.sla_due)}. - Nadakacheri`,
  },
  forward: {
    kn: (a) => `ಅರ್ಜಿ ${a.id}: ದಾಖಲೆ ಪರಿಶೀಲನೆ ಪೂರ್ಣಗೊಂಡಿದೆ. ಗ್ರಾಮ ಆಡಳಿತ ಅಧಿಕಾರಿಯವರು ಸ್ಥಳ ಪರಿಶೀಲನೆಗೆ ಬರಲಿದ್ದಾರೆ. - ನಾಡಕಚೇರಿ`,
    en: (a) => `Application ${a.id}: document check complete. The Village Accountant will visit for field verification. - Nadakacheri`,
  },
  return_to_applicant: {
    kn: (a, note) => `ಅರ್ಜಿ ${a.id}: ದಯವಿಟ್ಟು ಈ ಕೆಳಗಿನವುಗಳನ್ನು ನಾಡಕಚೇರಿಗೆ ಸಲ್ಲಿಸಿ - ${note}`,
    en: (a, note) => `Application ${a.id}: please submit the following at the Nadakacheri - ${note}`,
  },
  resubmit: {
    kn: (a) => `ಅರ್ಜಿ ${a.id}: ನಿಮ್ಮ ದಾಖಲೆಗಳನ್ನು ಸ್ವೀಕರಿಸಲಾಗಿದೆ. ಪ್ರಕ್ರಿಯೆ ಮುಂದುವರಿದಿದೆ. - ನಾಡಕಚೇರಿ`,
    en: (a) => `Application ${a.id}: your documents have been received. Processing has resumed. - Nadakacheri`,
  },
  approve: {
    kn: (a, _n, x) => `ಅಭಿನಂದನೆಗಳು! ಅರ್ಜಿ ${a.id} ಮಂಜೂರಾಗಿದೆ. ಪ್ರಮಾಣ ಪತ್ರ ಸಂಖ್ಯೆ: ${x.certificateNo}. ನಾಡಕಚೇರಿಯಲ್ಲಿ ಅಥವಾ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಪಡೆಯಿರಿ. - ತಹಶೀಲ್ದಾರ್ ಕಚೇರಿ`,
    en: (a, _n, x) => `Congratulations! Application ${a.id} is approved. Certificate no: ${x.certificateNo}. Collect it at the Nadakacheri or online. - Tahsildar office`,
  },
  reject: {
    kn: (a, note) => `ಅರ್ಜಿ ${a.id} ತಿರಸ್ಕೃತವಾಗಿದೆ. ಕಾರಣ: ${note}. ಮೇಲ್ಮನವಿಗೆ ಉಪವಿಭಾಗಾಧಿಕಾರಿಯವರನ್ನು 30 ದಿನಗಳೊಳಗೆ ಸಂಪರ್ಕಿಸಬಹುದು.`,
    en: (a, note) => `Application ${a.id} is rejected. Reason: ${note}. You may appeal to the Assistant Commissioner within 30 days.`,
  },
};

export function smsText(action, app, note = '', extra = {}) {
  const tpl = TEMPLATES[action];
  return tpl ? { kn: tpl.kn(app, note, extra), en: tpl.en(app, note, extra) } : null;
}

/** Queue an SMS for the applicant. Returns { kn, en } or null when this action does not notify. */
export function notifyCitizen(app, action, note = '', extra = {}, at = new Date().toISOString()) {
  if (!TEMPLATES[action]) return null;
  if (action === 'forward' && app.stage !== 'scrutiny') return null; // only the first hand-off is citizen-facing
  const custom = extra.customMessage?.trim();
  const msg = custom ? { kn: custom, en: custom } : smsText(action, app, note, extra);
  db.prepare('INSERT INTO notifications (app_id, phone, message, message_en, at) VALUES (?, ?, ?, ?, ?)').run(app.id, app.phone, msg.kn, msg.en, at);
  return msg;
}
