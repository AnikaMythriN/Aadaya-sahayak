// Income Certificate workflow (Karnataka Revenue Dept. / Nadakacheri, Sakala-timed).
// Pure functions only - no DB access - so the rules are unit-testable.

export const DAY = 24 * 60 * 60 * 1000;

export const STAGES = ['scrutiny', 'field_verification', 'ri_review', 'tahsildar_decision'];
export const TERMINAL = ['approved', 'rejected'];
export const ALL_STAGES = [...STAGES, 'returned_to_applicant', ...TERMINAL];

/** Which role owns each stage. 'demo' can act on every stage (for evaluators). */
export const STAGE_ROLE = {
  scrutiny: 'operator',
  returned_to_applicant: 'operator',
  field_verification: 'va',
  ri_review: 'ri',
  tahsildar_decision: 'tahsildar',
};

/** Internal per-stage targets that add up to the 21-day Sakala guarantee. */
export const STAGE_SLA_DAYS = { scrutiny: 3, field_verification: 8, ri_review: 5, tahsildar_decision: 5 };
export const TOTAL_SLA_DAYS = 21;

/** stage -> action -> target stage */
export const TRANSITIONS = {
  scrutiny: { forward: 'field_verification', return_to_applicant: 'returned_to_applicant', reject: 'rejected' },
  field_verification: { forward: 'ri_review', send_back: 'scrutiny' },
  ri_review: { forward: 'tahsildar_decision', send_back: 'field_verification' },
  tahsildar_decision: { approve: 'approved', reject: 'rejected', send_back_ri: 'ri_review', send_back_va: 'field_verification' },
  returned_to_applicant: { resubmit: 'scrutiny', reject: 'rejected' },
};

/** Actions where the officer must write a reason (shown in history and sent to the citizen). */
export const NOTE_REQUIRED = new Set(['return_to_applicant', 'reject', 'send_back', 'send_back_ri', 'send_back_va']);

export function canAct(user, app) {
  if (!user || !app || TERMINAL.includes(app.stage)) return false;
  return user.role === 'demo' || STAGE_ROLE[app.stage] === user.role;
}

export function allowedActions(app) {
  return Object.keys(TRANSITIONS[app.stage] || {});
}

/**
 * Validate an action request against the current stage. Returns { ok, error?, to? }.
 * Stage-specific required fields are enforced here so the server is the source of truth.
 */
export function validateAction(app, body) {
  const to = TRANSITIONS[app.stage]?.[body.action];
  if (!to) return { ok: false, error: 'action_not_allowed' };
  if (NOTE_REQUIRED.has(body.action) && !body.note?.trim()) return { ok: false, error: 'note_required' };
  if (app.stage === 'field_verification' && body.action === 'forward') {
    if (!Number.isFinite(body.report?.assessed_income) || body.report.assessed_income < 0) return { ok: false, error: 'assessed_income_required' };
    if (!['approve', 'reject'].includes(body.recommendation)) return { ok: false, error: 'recommendation_required' };
  }
  if (app.stage === 'ri_review' && body.action === 'forward' && !['approve', 'reject'].includes(body.recommendation)) {
    return { ok: false, error: 'recommendation_required' };
  }
  if (body.action === 'approve' && (!Number.isFinite(body.certified_income) || body.certified_income < 0)) {
    return { ok: false, error: 'certified_income_required' };
  }
  return { ok: true, to };
}

/** Documents required for this applicant (conditional on occupation and land). */
export function requiredDocs(app) {
  const docs = ['application_form', 'aadhaar', 'self_declaration', 'photo'];
  if (['govt_employee', 'private_employee'].includes(app.occupation)) docs.push('salary_certificate');
  if (Number(app.land_acres) > 0) docs.push('rtc');
  return docs;
}
export const OPTIONAL_DOCS = ['ration_card'];

const daysBetween = (a, b) => Math.floor((new Date(b) - new Date(a)) / DAY);

/**
 * Explainable priority: a score plus the reasons behind it, so the worker sees
 * *why* an application is at the top of the queue (no black box).
 */
export function computePriority(app, now = new Date(), flagCount = 0) {
  if (TERMINAL.includes(app.stage)) return { score: 0, reasons: [], daysLeft: null };
  const reasons = [];
  let score = 0;
  const daysLeft = Math.ceil((new Date(app.sla_due) - now) / DAY);

  if (app.stage === 'returned_to_applicant') {
    // Sakala clock is paused while waiting on the citizen.
    return { score: 1, reasons: [{ code: 'waiting_citizen', days: daysBetween(app.stage_entered_at, now) }], daysLeft };
  }
  if (daysLeft < 0) { score += 50; reasons.push({ code: 'sla_breached', days: -daysLeft }); }
  else if (daysLeft <= 3) { score += 30; reasons.push({ code: 'sla_near', days: daysLeft }); }
  else if (daysLeft <= 7) score += 10;

  const inStage = daysBetween(app.stage_entered_at, now);
  if (inStage > (STAGE_SLA_DAYS[app.stage] ?? 99)) { score += 15; reasons.push({ code: 'stage_overdue', days: inStage }); }

  if (app.purpose_deadline) {
    const d = Math.ceil((new Date(app.purpose_deadline) - now) / DAY);
    if (d >= 0 && d <= 10) { score += 20; reasons.push({ code: 'deadline', days: d, purpose: app.purpose }); }
  }
  if (app.vulnerable) { score += 10; reasons.push({ code: 'vulnerable', kind: app.vulnerable }); }
  if (app.returned_count > 0 && app.stage === 'scrutiny') { score += 5; reasons.push({ code: 'resubmitted' }); }
  if (flagCount > 0) { score += 5 * Math.min(flagCount, 3); reasons.push({ code: 'flags', n: flagCount }); }
  return { score, reasons, daysLeft };
}

// ---------- Deterministic rule checks (always run; AI adds on top) ----------

const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '');

/** Loose name match: tolerates initials and the common "-a" suffix (RAMESH vs RAMESHA). */
export function namesMatch(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return true;
  if (x === y || x.includes(y) || y.includes(x)) return true;
  // Compare word by word, ignoring a trailing "A" on each word (Kannada transliteration variants).
  const words = (s) => String(s).toUpperCase().split(/[^A-Z]+/).filter(Boolean).map((w) => w.replace(/A$/, '')).join('');
  return words(a) === words(b);
}

export const BPL_INCOME_LIMIT = 120000; // Karnataka BPL annual family income ceiling

/**
 * @returns {{flags: Array<{code:string, severity:'high'|'medium'|'low', [k:string]:any}>, missingDocs: string[]}}
 */
export function runRuleChecks(app, docs, others = []) {
  const flags = [];
  const byType = Object.fromEntries(docs.map((d) => [d.doc_type, d]));
  const missingDocs = requiredDocs(app).filter((t) => !byType[t]?.provided);
  if (missingDocs.length) flags.push({ code: 'missing_docs', severity: 'high', docs: missingDocs });

  const sources = Array.isArray(app.income_sources) ? app.income_sources : [];
  const sum = sources.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  if (sources.length && Math.abs(sum - app.declared_income) > 0.1 * Math.max(app.declared_income, 1)) {
    flags.push({ code: 'sources_mismatch', severity: 'medium', sum, declared: app.declared_income });
  }
  if (['bpl', 'aay'].includes(app.ration_card) && app.declared_income > BPL_INCOME_LIMIT) {
    flags.push({ code: 'bpl_income_mismatch', severity: 'medium', declared: app.declared_income });
  }
  if (app.land_acres >= 4 && app.declared_income < app.land_acres * 15000) {
    flags.push({ code: 'land_low_income', severity: 'medium', acres: app.land_acres, declared: app.declared_income });
  }
  for (const d of docs) {
    const ex = d.extracted;
    if (!ex) continue;
    if (ex.name && !namesMatch(ex.name, app.name_en)) {
      flags.push({ code: 'name_mismatch', severity: 'high', doc: d.doc_type, docName: ex.name, appName: app.name_en });
    }
    if (d.doc_type === 'salary_certificate' && Number(ex.annual_income) > 0) {
      const diff = Math.abs(ex.annual_income - app.declared_income) / Math.max(app.declared_income, 1);
      if (diff > 0.15) flags.push({ code: 'income_doc_mismatch', severity: 'high', docIncome: ex.annual_income, declared: app.declared_income });
    }
  }
  const dup = others.find((o) => o.id !== app.id && o.stage !== 'rejected' && o.aadhaar_last4 === app.aadhaar_last4 && o.phone === app.phone);
  if (dup) flags.push({ code: 'duplicate', severity: 'high', otherId: dup.id });

  const fr = app.field_report;
  if (fr && Number.isFinite(fr.assessed_income)) {
    const gap = Math.abs(fr.assessed_income - app.declared_income) / Math.max(app.declared_income, 1);
    if (gap > 0.25) flags.push({ code: 'va_income_gap', severity: 'medium', assessed: fr.assessed_income, declared: app.declared_income });
    if (!fr.geo) flags.push({ code: 'geo_missing', severity: 'low' });
  }
  return { flags, missingDocs };
}

/** Next unique certificate number, e.g. KA-KUN-IC-2026-000101 */
export function certificateNumber(seq, year = new Date().getFullYear()) {
  return `KA-KUN-IC-${year}-${String(seq).padStart(6, '0')}`;
}
