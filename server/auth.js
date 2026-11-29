import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { db } from './db.js';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(password, salt, 64);
  const known = Buffer.from(hash, 'hex');
  return known.length === test.length && crypto.timingSafeEqual(known, test);
}

export const publicUser = (u) => ({ id: u.id, username: u.username, name_kn: u.name_kn, name_en: u.name_en, role: u.role, office: u.office });

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: '12h' });
}

/** Express middleware: requires a valid Bearer token; attaches req.user. */
export function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    if (!user) return res.status(401).json({ error: 'unauthorized' });
    req.user = publicUser(user);
    next();
  } catch {
    res.status(401).json({ error: 'unauthorized' });
  }
}

// Simple in-memory brute-force guard: 10 failed attempts per IP per 15 minutes.
const attempts = new Map();
export function loginRateLimit(req, res, next) {
  const key = req.ip;
  const now = Date.now();
  const rec = attempts.get(key);
  if (rec && now - rec.start < 15 * 60 * 1000 && rec.count >= 10) {
    return res.status(429).json({ error: 'too_many_attempts' });
  }
  next();
}
export function recordFailedLogin(ip) {
  const now = Date.now();
  const rec = attempts.get(ip);
  if (!rec || now - rec.start > 15 * 60 * 1000) attempts.set(ip, { start: now, count: 1 });
  else rec.count++;
}
