import 'dotenv/config';

const isProd = process.env.NODE_ENV === 'production';

export const config = {
  isProd,
  port: Number(process.env.PORT) || 4000,
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  anthropicKey: process.env.ANTHROPIC_API_KEY || '',
  model: process.env.ANTHROPIC_MODEL || 'claude-opus-5-5',
  aiEffort: process.env.AI_EFFORT || 'low',
  dbPath: process.env.DB_PATH || './data/app.db',
  // Demo data is re-seeded on boot when the DB is empty (free hosting has ephemeral disks).
  seedOnBoot: process.env.SEED_ON_BOOT !== 'false',
};

if (isProd && config.jwtSecret === 'dev-only-secret-change-me') {
  console.warn('[security] JWT_SECRET is not set - set it in production.');
}
