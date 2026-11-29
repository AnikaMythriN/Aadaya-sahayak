import { db, tx, parseJSON } from './db.js';
import {
  DAY, STAGES, TERMINAL, TOTAL_SLA_DAYS, canAct, allowedActions, validateAction,
  computePriority, runRuleChecks, requiredDocs, certificateNumber,
} from './workflow.js';
import { notifyCitizen } from './notify.js';
import { signCertificate, verifySignature, fingerprint } from './signature.js';

export class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

const hydrate = (row) => row && ({
  ...row,
  income_sources: parseJSON(row.income_sources, []),
  field_report: parseJSON(row.field_report),
});

const docsFor = (appId) => db.prepare(
  'SELECT id, doc_type, provided, verified, file_name, mime, extracted, uploaded_at, (content_b64 IS NOT NULL) AS has_file FROM documents WHERE app_id = ? ORDER BY id',
).all(appId).map((d) => ({ ...d, extracted: parseJSON(d.extracted) }));

const allAppsLite = () => db.prepare('SELECT id, stage, aadhaar_last4, phone FROM applications').all();

export function getDetail(id, user) {
  const app = hydrate(db.prepare('SELECT * FROM applications WHERE id = ?').get(id));
  if (!app) throw new HttpError(404, 'not_found');
  const documents = docsFor(id);
  const events = db.prepare('SELECT e.*, u.name_en AS actor_name_en FROM events e LEFT JOIN users u ON u.id = e.actor_id WHERE e.app_id = ? ORDER BY e.at, e.id')
    .all(id).map((e) => ({ ...e, data: parseJSON(e.data) }));
  const rules = runRuleChecks(app, documents, allAppsLite());
  return {
    app,
    documents,
    events,
    rules,
    required_docs: requiredDocs(app),
    priority: computePriority(app, new Date(), rules.flags.filter((f) => f.severity !== 'low').length),
    notifications: db.prepare('SELECT * FROM notifications WHERE app_id = ? ORDER BY at DESC').all(id),
    ai_runs: db.prepare('SELECT id, stage, task, lang, mode, model, output, latency_ms, at FROM ai_runs WHERE app_id = ? ORDER BY id DESC LIMIT 20')
      .all(id).map((r) => ({ ...r, output: parseJSON(r.output) })),
    can_act: canAct(user, app),
    actions: canAct(user, app) ? allowedActions(app) : [],
  };
}

export function listApplications() {
  const apps = db.prepare('SELECT * FROM applications').all().map(hydrate);
  const allDocs = db.prepare('SELECT app_id, doc_type, provided, extracted FROM documents').all();
  const docsByApp = {};
  for (const d of allDocs) (docsByApp[d.app_id] ||= []).push({ ...d, extracted: parseJSON(d.extracted) });
  const lite = apps.map(({ id, stage, aadhaar_last4, phone }) => ({ id, stage, aadhaar_last4, phone }));
  const now = new Date();
  return apps.map((a) => {
    const { flags } = runRuleChecks(a, docsByApp[a.id] || [], lite);
    const serious = flags.filter((f) => f.severity !== 'low');
    return {
      id: a.id, name_kn: a.name_kn, name_en: a.name_en, village_kn: a.village_kn, village_en: a.village_en,
      stage: a.stage, purpose: a.purpose, declared_income: a.declared_income, submitted_at: a.submitted_at,
      stage_entered_at: a.stage_entered_at, sla_due: a.sla_due, decided_at: a.decided_at, vulnerable: a.vulnerable,
      flag_codes: serious.map((f) => f.code),
      priority: computePriority(a, now, serious.length),
    };
  }).sort((x, y) => y.priority.score - x.priority.score || new Date(x.sla_due) - new Date(y.sla_due));
}

function insertEvent(appId, user, action, from, to, note, data, at = new Date().toISOString()) {
  db.prepare('INSERT INTO events (app_id, at, actor_id, actor_name, role, action, stage_from, stage_to, note, data) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(appId, at, user.id, user.name_kn, user.role, action, from, to, note || null, data ? JSON.stringify(data) : null);
}

function applyChecklist(appId, checklist) {
  if (!checklist || typeof checklist !== 'object') return;
  const upsert = db.prepare(`INSERT INTO documents (app_id, doc_type, provided, verified) VALUES (?, ?, ?, ?)
    ON CONFLICT(app_id, doc_type) DO UPDATE SET provided = excluded.provided, verified = excluded.verified`);
  for (const [type, ok] of Object.entries(checklist)) upsert.run(appId, type, ok ? 1 : 0, ok ? 1 : 0);
}

/** Did the officer's choice match what the AI suggested? Stored for the impact metrics. */
function aiAgreement(runId, appId, body) {
  if (!runId) return {};
  const run = db.prepare('SELECT task, output FROM ai_runs WHERE id = ? AND app_id = ?').get(runId, appId);
  if (!run) return {};
  const out = parseJSON(run.output, {});
  let agreed;
  if (run.task === 'scrutiny_check' && out.suggested_action) agreed = out.suggested_action === body.action;
  if (['field_report', 'ri_summary'].includes(run.task) && out.recommendation && body.recommendation) agreed = out.recommendation === body.recommendation;
  return { ai_run_id: runId, ai_task: run.task, ...(agreed === undefined ? {} : { ai_agreed: agreed }) };
}

export function performAction(user, id, body) {
  const app = hydrate(db.prepare('SELECT * FROM applications WHERE id = ?').get(id));
  if (!app) throw new HttpError(404, 'not_found');
  if (!canAct(user, app)) throw new HttpError(403, 'not_your_stage');
  const v = validateAction(app, body);
  if (!v.ok) throw new HttpError(400, v.error);

  const now = new Date();
  const nowIso = now.toISOString();
  const note = body.note?.trim() || null;
  const sets = { stage: v.to, stage_entered_at: nowIso };
  const data = { ...aiAgreement(body.ai_run_id, id, body), ai_used: Boolean(body.ai_run_id) };
  let certificateNo = null;

  if (['scrutiny', 'returned_to_applicant'].includes(app.stage)) { applyChecklist(id, body.checklist); if (body.checklist) data.checklist = body.checklist; }

  switch (`${app.stage}:${body.action}`) {
    case 'scrutiny:return_to_applicant':
      sets.returned_count = app.returned_count + 1; break;
    case 'returned_to_applicant:resubmit': {
      // Sakala clock pauses while the file is with the citizen: extend the due date by the waiting time.
      const paused = now - new Date(app.stage_entered_at);
      sets.sla_due = new Date(new Date(app.sla_due).getTime() + paused).toISOString();
      data.paused_days = Math.round(paused / DAY * 10) / 10;
      break;
    }
    case 'field_verification:forward': {
      const r = body.report;
      const report = {
        occupation: r.occupation, family_members: r.family_members, income_sources: r.income_sources || [],
        assessed_income: Math.round(r.assessed_income), land_details: r.land_details || '', neighbours: r.neighbours || '',
        remarks: r.remarks || '', geo: body.geo || null, visited_at: nowIso,
      };
      sets.field_report = JSON.stringify(report);
      sets.va_recommendation = body.recommendation;
      data.recommendation = body.recommendation;
      data.assessed_income = report.assessed_income;
      if (body.geo) data.geo = body.geo;
      break;
    }
    case 'ri_review:forward':
      sets.ri_recommendation = body.recommendation; sets.ri_note = note; data.recommendation = body.recommendation; break;
    case 'tahsildar_decision:approve': {
      const { n } = db.prepare('SELECT COUNT(*) AS n FROM applications WHERE certificate_no IS NOT NULL').get();
      certificateNo = certificateNumber(101 + n);
      while (db.prepare('SELECT 1 FROM applications WHERE certificate_no = ?').get(certificateNo)) {
        certificateNo = certificateNumber(Number(certificateNo.slice(-6)) + 1);
      }
      Object.assign(sets, { certified_income: Math.round(body.certified_income), certificate_no: certificateNo, decided_at: nowIso, decision_order: body.order_text || null, signed_by: user.name_en });
      sets.signature = signCertificate({ ...app, ...sets });
      data.certified_income = sets.certified_income; data.certificate_no = certificateNo; data.signature = fingerprint(sets.signature);
      break;
    }
    case 'tahsildar_decision:reject':
    case 'scrutiny:reject':
    case 'returned_to_applicant:reject':
      Object.assign(sets, { decided_at: nowIso, decision_order: body.order_text || note }); break;
    default: break;
  }

  tx(() => {
    const cols = Object.keys(sets);
    db.prepare(`UPDATE applications SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map((c) => sets[c]), id);
    const sms = notifyCitizen({ ...app, ...sets, stage: app.stage }, body.action, note, { certificateNo, customMessage: body.sms }, nowIso);
    if (sms) { data.sms = sms.kn; data.sms_en = sms.en; }
    insertEvent(id, user, body.action, app.stage, v.to, note, data, nowIso);
  });
  return getDetail(id, user);
}

let idSeq = null;
function nextAppId() {
  if (idSeq == null) {
    const row = db.prepare("SELECT id FROM applications ORDER BY CAST(substr(id, -5) AS INTEGER) DESC LIMIT 1").get();
    idSeq = row ? Number(row.id.slice(-5)) : 1000;
  }
  idSeq += 1;
  return `IC-KUN-${new Date().getFullYear()}-${String(idSeq).padStart(5, '0')}`;
}
export const resetIdSequence = () => { idSeq = null; };

export function createApplication(user, input) {
  const now = new Date();
  const nowIso = now.toISOString();
  const id = nextAppId();
  const sla = new Date(now.getTime() + TOTAL_SLA_DAYS * DAY).toISOString();
  tx(() => {
    db.prepare(`INSERT INTO applications (id, name_kn, name_en, father_kn, father_en, gender, age, phone, aadhaar_last4, village_kn, village_en,
      ration_card, occupation, purpose, purpose_deadline, declared_income, income_sources, land_acres, family_size, vulnerable, channel,
      stage, submitted_at, stage_entered_at, sla_due, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, input.name_kn, input.name_en, input.father_kn || null, input.father_en || null, input.gender, input.age, input.phone,
        input.aadhaar_last4, input.village_kn, input.village_en, input.ration_card, input.occupation, input.purpose,
        input.purpose_deadline || null, input.declared_income, JSON.stringify(input.income_sources), input.land_acres,
        input.family_size, input.vulnerable || null, input.channel, 'scrutiny', nowIso, nowIso, sla, user.id);
    applyChecklist(id, input.documents);
    db.prepare('UPDATE documents SET verified = 0 WHERE app_id = ?').run(id); // received, not yet scrutinised
    const app = { id, sla_due: sla, phone: input.phone, stage: 'scrutiny' };
    const sms = notifyCitizen(app, 'submitted', '', {}, nowIso);
    insertEvent(id, user, 'submitted', null, 'scrutiny', input.note || null, { channel: input.channel, sms: sms?.kn, sms_en: sms?.en }, nowIso);
  });
  return getDetail(id, user);
}

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

export function saveDocument(user, appId, docType, { file_name, mime, content_b64 }) {
  const detail = getDetail(appId, user);
  if (!detail.can_act || !['scrutiny', 'returned_to_applicant'].includes(detail.app.stage)) throw new HttpError(403, 'not_your_stage');
  if (!ALLOWED_MIME.has(mime)) throw new HttpError(400, 'bad_file_type');
  if (Buffer.byteLength(content_b64, 'base64') > MAX_FILE_BYTES) throw new HttpError(400, 'file_too_large');
  db.prepare(`INSERT INTO documents (app_id, doc_type, provided, verified, file_name, mime, content_b64, uploaded_at) VALUES (?, ?, 1, 0, ?, ?, ?, ?)
    ON CONFLICT(app_id, doc_type) DO UPDATE SET provided = 1, file_name = excluded.file_name, mime = excluded.mime,
    content_b64 = excluded.content_b64, uploaded_at = excluded.uploaded_at, extracted = NULL`)
    .run(appId, docType, String(file_name).slice(0, 120), mime, content_b64, new Date().toISOString());
  insertEvent(appId, user, 'document_uploaded', detail.app.stage, detail.app.stage, null, { doc_type: docType });
  return getDetail(appId, user);
}

export function recordAiRun(appId, stage, task, lang, result, latency, userId) {
  const info = db.prepare('INSERT INTO ai_runs (app_id, stage, task, lang, mode, model, output, latency_ms, user_id, at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(appId, stage, task, lang, result.mode, result.model, JSON.stringify(result.output), latency, userId, new Date().toISOString());
  return Number(info.lastInsertRowid);
}

export function getMetrics() {
  const apps = db.prepare('SELECT * FROM applications').all();
  const events = db.prepare('SELECT app_id, at, action, stage_from, stage_to, data FROM events ORDER BY app_id, at, id').all();
  const now = new Date();
  const byStage = Object.fromEntries([...STAGES, 'returned_to_applicant', ...TERMINAL].map((s) => [s, 0]));
  for (const a of apps) byStage[a.stage]++;

  const decided = apps.filter((a) => a.decided_at);
  const turnaround = decided.map((a) => (new Date(a.decided_at) - new Date(a.submitted_at)) / DAY);
  const withinSla = decided.filter((a) => new Date(a.decided_at) <= new Date(a.sla_due)).length;
  const pending = apps.filter((a) => !TERMINAL.includes(a.stage) && a.stage !== 'returned_to_applicant');
  const breached = pending.filter((a) => new Date(a.sla_due) < now).length;

  // Time spent in each stage, from the audit trail.
  const stageDur = Object.fromEntries(STAGES.map((s) => [s, []]));
  let cur = null, entry = {};
  let returns = 0, aiActions = 0, decisionActions = 0, agreeN = 0, agreeYes = 0, fieldVisits = 0, geoTagged = 0;
  for (const e of events) {
    if (e.app_id !== cur) { cur = e.app_id; entry = {}; }
    const data = parseJSON(e.data, {}) || {};
    if (e.stage_from && entry[e.stage_from] && stageDur[e.stage_from] && e.stage_from !== e.stage_to) {
      stageDur[e.stage_from].push((new Date(e.at) - new Date(entry[e.stage_from])) / DAY);
    }
    if (e.stage_to && e.stage_to !== e.stage_from) entry[e.stage_to] = e.at;
    if (['return_to_applicant', 'send_back', 'send_back_ri', 'send_back_va'].includes(e.action)) returns++;
    if (!['submitted', 'document_uploaded'].includes(e.action)) {
      decisionActions++;
      if (data.ai_used) aiActions++;
      if (typeof data.ai_agreed === 'boolean') { agreeN++; if (data.ai_agreed) agreeYes++; }
    }
    if (e.stage_from === 'field_verification' && e.action === 'forward') { fieldVisits++; if (data.geo) geoTagged++; }
  }
  const avg = (xs) => (xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null);
  const aiRuns = db.prepare('SELECT task, mode, COUNT(*) AS n, AVG(latency_ms) AS ms FROM ai_runs GROUP BY task, mode').all();
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);

  return {
    total: apps.length,
    by_stage: byStage,
    pending: pending.length,
    sla_breached_pending: breached,
    decided: decided.length,
    approved: byStage.approved,
    rejected: byStage.rejected,
    avg_turnaround_days: avg(turnaround),
    sla_compliance_pct: pct(withinSla, decided.length),
    avg_stage_days: Object.fromEntries(STAGES.map((s) => [s, avg(stageDur[s])])),
    returns,
    return_rate_pct: pct(apps.filter((a) => a.returned_count > 0).length, apps.length),
    ai_assisted_actions_pct: pct(aiActions, decisionActions),
    ai_agreement_pct: pct(agreeYes, agreeN),
    ai_agreement_n: agreeN,
    ai_overrides: agreeN - agreeYes,
    geo_tagged_pct: pct(geoTagged, fieldVisits),
    ai_runs: aiRuns,
    sla_target_days: TOTAL_SLA_DAYS,
  };
}

export function getCertificate(id) {
  const a = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
  if (!a || a.stage !== 'approved') throw new HttpError(404, 'not_found');
  return { ...a, signature_valid: verifySignature(a), fingerprint: fingerprint(a.signature) };
}

/** Public verification: only what is printed on the certificate, plus the signature check. */
export function verifyCertificate(certNo) {
  const a = db.prepare('SELECT * FROM applications WHERE certificate_no = ? AND stage = ?').get(certNo, 'approved');
  if (!a) return { valid: false };
  const { id, name_kn, name_en, father_kn, father_en, village_kn, village_en, certified_income, certificate_no, decided_at, signed_by } = a;
  return {
    valid: true, id, name_kn, name_en, father_kn, father_en, village_kn, village_en, certified_income, certificate_no, decided_at, signed_by,
    signature_valid: verifySignature(a), fingerprint: fingerprint(a.signature),
  };
}
