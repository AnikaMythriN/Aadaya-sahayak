import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { z } from 'zod';
import { config } from './config.js';
import { db, getSeedVersion } from './db.js';
import { requireAuth, signToken, verifyPassword, publicUser, loginRateLimit, recordFailedLogin } from './auth.js';
import { seedIfEmpty, resetAndSeed } from './seed.js';
import {
  HttpError, getDetail, listApplications, performAction, createApplication, saveDocument,
  recordAiRun, getMetrics, getCertificate, verifyCertificate, resetIdSequence,
} from './service.js';
import { runTask, TASK_STAGES, aiEnabled, LANG_NAMES } from './ai.js';
import { canAct } from './workflow.js';

if (config.seedOnBoot) seedIfEmpty();
else if (getSeedVersion() === 0) console.warn('[seed] Database is empty and SEED_ON_BOOT=false - run `npm run seed`.');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY' });
  next();
});
app.use(express.json({ limit: '7mb' }));

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const parse = (schema, data) => {
  const r = schema.safeParse(data);
  if (!r.success) throw new HttpError(400, 'invalid_input');
  return r.data;
};

// ---------- Public ----------
app.get('/api/health', (_req, res) => res.json({ ok: true, ai: aiEnabled() ? 'online' : 'offline', model: aiEnabled() ? config.model : null }));

app.post('/api/login', loginRateLimit, (req, res) => {
  const { username, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').trim().toLowerCase());
  if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
    recordFailedLogin(req.ip);
    return res.status(401).json({ error: 'invalid_credentials' });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
});

app.get('/api/verify/:certNo', (req, res) => res.json(verifyCertificate(String(req.params.certNo).slice(0, 40))));

// ---------- Authenticated ----------
app.use('/api', requireAuth);

app.get('/api/me', (req, res) => res.json({ user: req.user, ai: aiEnabled() ? 'online' : 'offline' }));
app.get('/api/applications', (_req, res) => res.json(listApplications()));
app.get('/api/applications/:id', (req, res) => res.json(getDetail(req.params.id, req.user)));
app.get('/api/metrics', (_req, res) => res.json(getMetrics()));

const money = z.number().int().min(0).max(100_000_000);
const SourceSchema = z.object({ source: z.enum(['salary', 'agriculture', 'daily_wage', 'business', 'livestock', 'pension', 'other']), amount: money });
const DocTypes = z.enum(['application_form', 'aadhaar', 'self_declaration', 'photo', 'ration_card', 'salary_certificate', 'rtc']);

const CreateSchema = z.object({
  name_kn: z.string().trim().min(2).max(80), name_en: z.string().trim().min(2).max(80),
  father_kn: z.string().trim().max(80).optional(), father_en: z.string().trim().max(80).optional(),
  gender: z.enum(['M', 'F', 'O']), age: z.number().int().min(0).max(120),
  phone: z.string().regex(/^[6-9]\d{9}$/), aadhaar_last4: z.string().regex(/^\d{4}$/),
  village_kn: z.string().trim().min(2).max(60), village_en: z.string().trim().min(2).max(60),
  ration_card: z.enum(['none', 'apl', 'bpl', 'aay']),
  occupation: z.enum(['farmer', 'agri_labourer', 'daily_wage', 'govt_employee', 'private_employee', 'self_employed', 'homemaker', 'student', 'other']),
  purpose: z.enum(['scholarship', 'education_admission', 'reservation_job', 'loan', 'govt_scheme', 'other']),
  purpose_deadline: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')),
  declared_income: money, income_sources: z.array(SourceSchema).max(10),
  land_acres: z.number().min(0).max(1000), family_size: z.number().int().min(1).max(30),
  vulnerable: z.enum(['senior', 'disability', 'widow']).optional().or(z.literal('')),
  channel: z.enum(['counter', 'online', 'grama_one']),
  documents: z.partialRecord(DocTypes, z.boolean()).optional(),
  note: z.string().max(1000).optional(),
});

app.post('/api/applications', (req, res) => {
  if (!['operator', 'demo'].includes(req.user.role)) throw new HttpError(403, 'forbidden');
  res.status(201).json(createApplication(req.user, parse(CreateSchema, req.body)));
});

const ActionSchema = z.object({
  action: z.enum(['forward', 'return_to_applicant', 'reject', 'send_back', 'approve', 'send_back_ri', 'send_back_va', 'resubmit']),
  note: z.string().max(3000).optional(),
  recommendation: z.enum(['approve', 'reject']).optional(),
  checklist: z.partialRecord(DocTypes, z.boolean()).optional(),
  report: z.object({
    occupation: z.string().max(40), family_members: z.number().int().min(0).max(30),
    income_sources: z.array(SourceSchema).max(10).optional(), assessed_income: money,
    land_details: z.string().max(500).optional(), neighbours: z.string().max(1000).optional(), remarks: z.string().max(3000).optional(),
  }).optional(),
  geo: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), acc: z.number().min(0).optional() }).optional(),
  certified_income: money.optional(),
  order_text: z.string().max(5000).optional(),
  sms: z.string().max(400).optional(),
  ai_run_id: z.number().int().optional(),
});

app.post('/api/applications/:id/actions', (req, res) => {
  res.json(performAction(req.user, req.params.id, parse(ActionSchema, req.body)));
});

const UploadSchema = z.object({ file_name: z.string().min(1).max(200), mime: z.string(), content_b64: z.string().min(10) });
app.post('/api/applications/:id/documents/:type', (req, res) => {
  const type = parse(DocTypes, req.params.type);
  res.json(saveDocument(req.user, req.params.id, type, parse(UploadSchema, req.body)));
});

app.get('/api/documents/:docId/file', (req, res) => {
  const d = db.prepare('SELECT mime, content_b64, file_name FROM documents WHERE id = ?').get(Number(req.params.docId));
  if (!d?.content_b64) throw new HttpError(404, 'not_found');
  res.set('Content-Type', d.mime).set('Content-Disposition', `inline; filename="${encodeURIComponent(d.file_name || 'document')}"`);
  res.send(Buffer.from(d.content_b64, 'base64'));
});

// Per-user AI rate limit: 20 requests / minute keeps cost bounded.
const aiHits = new Map();
const AiSchema = z.object({
  task: z.enum(Object.keys(TASK_STAGES)),
  lang: z.enum(Object.keys(LANG_NAMES)),
  notes: z.string().max(6000).optional(),
  question: z.string().max(1000).optional(),
  decision: z.enum(['approve', 'reject', 'return']).optional(),
  doc_id: z.number().int().optional(),
});

app.post('/api/applications/:id/ai', wrap(async (req, res) => {
  const input = parse(AiSchema, req.body);
  const now = Date.now();
  const hits = (aiHits.get(req.user.id) || []).filter((t) => now - t < 60_000);
  if (hits.length >= 20) throw new HttpError(429, 'ai_rate_limited');
  aiHits.set(req.user.id, [...hits, now]);

  const detail = getDetail(req.params.id, req.user);
  const stages = TASK_STAGES[input.task];
  if (stages && !stages.includes(detail.app.stage)) throw new HttpError(400, 'task_not_for_stage');
  if (input.task !== 'ask' && !canAct(req.user, detail.app)) throw new HttpError(403, 'not_your_stage');
  if (input.task === 'field_report' && !input.notes?.trim()) throw new HttpError(400, 'notes_required');
  if (input.task === 'ask' && !input.question?.trim()) throw new HttpError(400, 'question_required');

  if (input.task === 'doc_extract') {
    const doc = db.prepare('SELECT id, doc_type, mime, content_b64 FROM documents WHERE id = ? AND app_id = ?').get(input.doc_id ?? -1, detail.app.id);
    if (!doc?.content_b64) throw new HttpError(400, 'no_file');
    input.file = { mime: doc.mime, data: doc.content_b64 };
    input.docRow = doc;
  }

  const started = Date.now();
  const result = await runTask(detail, input);
  const latency = Date.now() - started;

  if (input.task === 'doc_extract' && result.mode === 'llm' && result.output.readable) {
    const { name, id_last4, annual_income, address } = result.output;
    db.prepare('UPDATE documents SET extracted = ? WHERE id = ?').run(JSON.stringify({ name, id_last4, annual_income, address }), input.docRow.id);
  }
  const runId = recordAiRun(detail.app.id, detail.app.stage, input.task, input.lang, result, latency, req.user.id);
  res.json({ run_id: runId, mode: result.mode, model: result.model, fallback_reason: result.fallback_reason, latency_ms: latency, output: result.output, detail: getDetail(detail.app.id, req.user) });
}));

app.get('/api/applications/:id/certificate', wrap(async (req, res) => {
  const a = getCertificate(req.params.id);
  // PUBLIC_URL lets the QR point at the deployed site even when the page is opened elsewhere.
  const origin = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const verifyUrl = `${origin}/verify/${encodeURIComponent(a.certificate_no)}`;
  const qr = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 180 });
  res.json({ app: { ...a, phone: undefined, aadhaar_last4: undefined }, verify_url: verifyUrl, qr });
}));

app.post('/api/admin/reset', (req, res) => {
  if (req.user.role !== 'demo') throw new HttpError(403, 'forbidden');
  resetAndSeed();
  resetIdSequence();
  res.json({ ok: true });
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'not_found' }));

// ---------- Static frontend ----------
const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.join(here, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.code });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'file_too_large' });
  console.error(err);
  res.status(500).json({ error: 'server_error' });
});

app.listen(config.port, () => {
  console.log(`Aadaya Sahayak running on http://localhost:${config.port}  (AI: ${aiEnabled() ? config.model : 'offline rule-based mode'})`);
});
