import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const dbFile = path.resolve(config.dbPath);
fs.mkdirSync(path.dirname(dbFile), { recursive: true });

export const db = new DatabaseSync(dbFile);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name_kn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('operator','va','ri','tahsildar','demo')),
  office TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  name_kn TEXT NOT NULL,
  name_en TEXT NOT NULL,
  father_kn TEXT,
  father_en TEXT,
  gender TEXT,
  age INTEGER,
  phone TEXT,
  aadhaar_last4 TEXT,
  village_kn TEXT,
  village_en TEXT,
  ration_card TEXT,          -- none | apl | bpl | aay
  occupation TEXT,
  purpose TEXT,
  purpose_deadline TEXT,     -- ISO date or NULL
  declared_income INTEGER NOT NULL,
  income_sources TEXT NOT NULL DEFAULT '[]', -- JSON [{source, amount}]
  land_acres REAL NOT NULL DEFAULT 0,
  family_size INTEGER,
  vulnerable TEXT,           -- senior | disability | widow | NULL
  channel TEXT,              -- counter | online | grama_one
  stage TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  stage_entered_at TEXT NOT NULL,
  sla_due TEXT NOT NULL,
  returned_count INTEGER NOT NULL DEFAULT 0,
  field_report TEXT,         -- JSON from Village Accountant
  va_recommendation TEXT,
  ri_recommendation TEXT,
  ri_note TEXT,
  certified_income INTEGER,
  decision_order TEXT,
  certificate_no TEXT UNIQUE,
  decided_at TEXT,
  created_by INTEGER REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY,
  app_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  provided INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 0,
  file_name TEXT,
  mime TEXT,
  content_b64 TEXT,
  extracted TEXT,            -- JSON fields read from the document
  uploaded_at TEXT,
  UNIQUE(app_id, doc_type)
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY,
  app_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  actor_id INTEGER,
  actor_name TEXT NOT NULL,
  role TEXT NOT NULL,
  action TEXT NOT NULL,
  stage_from TEXT,
  stage_to TEXT,
  note TEXT,
  data TEXT                  -- JSON: geo, ai info, checklist, report...
);

CREATE TABLE IF NOT EXISTS ai_runs (
  id INTEGER PRIMARY KEY,
  app_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  task TEXT NOT NULL,
  lang TEXT NOT NULL,
  mode TEXT NOT NULL,        -- llm | offline
  model TEXT,
  output TEXT NOT NULL,      -- JSON
  latency_ms INTEGER,
  user_id INTEGER,
  at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY,
  app_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  phone TEXT,
  message TEXT NOT NULL,
  at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_app ON events(app_id, at);
CREATE INDEX IF NOT EXISTS idx_apps_stage ON applications(stage);
`);

// Lightweight migrations for databases created by earlier versions.
for (const sql of [
  'ALTER TABLE applications ADD COLUMN signature TEXT',
  'ALTER TABLE applications ADD COLUMN signed_by TEXT',
  'ALTER TABLE notifications ADD COLUMN message_en TEXT',
]) {
  try { db.exec(sql); } catch { /* column already exists */ }
}

/** Bump when demo seed data changes shape; older demo databases are re-seeded on boot. */
export const SEED_VERSION = 2;
export const getSeedVersion = () => db.prepare('PRAGMA user_version').get().user_version;
export const setSeedVersion = () => db.exec(`PRAGMA user_version = ${SEED_VERSION}`);

/** Run fn inside a transaction; rolls back on error. */
export function tx(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export const parseJSON = (s, fallback = null) => {
  if (s == null) return fallback;
  try { return JSON.parse(s); } catch { return fallback; }
};
