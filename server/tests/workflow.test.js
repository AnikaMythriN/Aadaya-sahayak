import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateAction, canAct, computePriority, runRuleChecks, namesMatch, requiredDocs, DAY } from '../workflow.js';
import { parseAmounts } from '../ai.js';

const base = {
  id: 'A1', stage: 'scrutiny', occupation: 'farmer', land_acres: 0, declared_income: 60000, income_sources: [{ source: 'agriculture', amount: 60000 }],
  ration_card: 'apl', name_en: 'Ramesha K', aadhaar_last4: '1111', phone: '9000000000', returned_count: 0,
  submitted_at: new Date().toISOString(), stage_entered_at: new Date().toISOString(), sla_due: new Date(Date.now() + 20 * DAY).toISOString(),
};
const allDocs = (app) => requiredDocs(app).map((t) => ({ doc_type: t, provided: 1 }));

test('only the owning role (or demo) can act on a stage', () => {
  assert.equal(canAct({ role: 'operator' }, base), true);
  assert.equal(canAct({ role: 'va' }, base), false);
  assert.equal(canAct({ role: 'demo' }, base), true);
  assert.equal(canAct({ role: 'tahsildar' }, { ...base, stage: 'approved' }), false);
});

test('transitions are enforced per stage', () => {
  assert.equal(validateAction(base, { action: 'approve' }).ok, false);
  assert.equal(validateAction(base, { action: 'forward' }).to, 'field_verification');
  assert.equal(validateAction(base, { action: 'reject' }).error, 'note_required');
  const va = { ...base, stage: 'field_verification' };
  assert.equal(validateAction(va, { action: 'forward', recommendation: 'approve' }).error, 'assessed_income_required');
  assert.equal(validateAction(va, { action: 'forward', recommendation: 'approve', report: { assessed_income: 50000 } }).to, 'ri_review');
  const th = { ...base, stage: 'tahsildar_decision' };
  assert.equal(validateAction(th, { action: 'approve' }).error, 'certified_income_required');
  assert.equal(validateAction(th, { action: 'approve', certified_income: 50000 }).to, 'approved');
});

test('priority surfaces SLA breaches, deadlines and vulnerable applicants', () => {
  const late = { ...base, sla_due: new Date(Date.now() - 2 * DAY).toISOString() };
  const p = computePriority(late);
  assert.ok(p.reasons.some((r) => r.code === 'sla_breached'));
  const urgent = computePriority({ ...base, vulnerable: 'widow', purpose_deadline: new Date(Date.now() + 3 * DAY).toISOString() });
  assert.ok(urgent.score > computePriority(base).score);
});

test('rule checks catch missing documents, BPL mismatch, duplicates and name mismatch', () => {
  assert.deepEqual(runRuleChecks(base, allDocs(base)).flags, []);
  const emp = { ...base, occupation: 'govt_employee' };
  assert.ok(runRuleChecks(emp, allDocs(base)).missingDocs.includes('salary_certificate'));
  const bpl = { ...base, ration_card: 'bpl', declared_income: 300000, income_sources: [] };
  assert.ok(runRuleChecks(bpl, allDocs(bpl)).flags.some((f) => f.code === 'bpl_income_mismatch'));
  const dup = runRuleChecks(base, allDocs(base), [{ id: 'A2', stage: 'scrutiny', aadhaar_last4: '1111', phone: '9000000000' }]);
  assert.ok(dup.flags.some((f) => f.code === 'duplicate'));
  const docs = [...allDocs(base).filter((d) => d.doc_type !== 'aadhaar'), { doc_type: 'aadhaar', provided: 1, extracted: { name: 'SURESH B' } }];
  assert.ok(runRuleChecks(base, docs).flags.some((f) => f.code === 'name_mismatch'));
});

test('name matching tolerates common spelling variants', () => {
  assert.equal(namesMatch('RAMESH K', 'Ramesha K'), true);
  assert.equal(namesMatch('SURESH B', 'Ramesha K'), false);
});

test('certificate signature detects tampering', async () => {
  const { signCertificate, verifySignature } = await import('../signature.js');
  const cert = { id: 'A1', certificate_no: 'KA-1', name_en: 'Ramesha K', certified_income: 60000, decided_at: '2026-11-01T00:00:00Z', signed_by: 'Dr. Padma N' };
  const signed = { ...cert, signature: signCertificate(cert) };
  assert.equal(verifySignature(signed), true);
  assert.equal(verifySignature({ ...signed, certified_income: 600000 }), false);
  assert.equal(verifySignature({ ...signed, signature: null }), false);
});

test('offline amount parser handles monthly and lakh figures', () => {
  assert.equal(parseAmounts('earns 8000 per month'), 96000);
  assert.equal(parseAmounts('crop income 1.5 lakh, 3 acres, age 45'), 150000);
  assert.equal(parseAmounts('Husband earns 350 per day, works 250 days. Wife earns 2000 per month.'), 87500 + 24000);
});
