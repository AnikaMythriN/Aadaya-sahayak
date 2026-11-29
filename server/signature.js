// Tamper-evident digital signature for issued certificates.
// HMAC-SHA256 over the certified fields with a server-held key: any change to the name, income,
// number or date makes verification fail. (Production would use a DSC / Aadhaar eSign instead.)
import crypto from 'node:crypto';
import { config } from './config.js';

const key = () => process.env.CERT_SIGNING_SECRET || config.jwtSecret;

const payload = (a) => [a.certificate_no, a.id, a.name_en, a.certified_income, a.decided_at, a.signed_by].join('|');

export function signCertificate(a) {
  return crypto.createHmac('sha256', key()).update(payload(a)).digest('hex');
}

export function verifySignature(a) {
  if (!a?.signature) return false;
  const expected = Buffer.from(signCertificate(a), 'hex');
  const given = Buffer.from(a.signature, 'hex');
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/** Short human-readable fingerprint, e.g. "3F9A-12C4-88B0-7D21". */
export const fingerprint = (sig) => (sig ? sig.slice(0, 16).toUpperCase().match(/.{4}/g).join('-') : null);
