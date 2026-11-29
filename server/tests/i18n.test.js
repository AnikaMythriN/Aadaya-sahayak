import { test } from 'node:test';
import assert from 'node:assert/strict';
import en from '../../client/src/locales/en.js';
import kn from '../../client/src/locales/kn.js';
import hi from '../../client/src/locales/hi.js';
import te from '../../client/src/locales/te.js';
import ta from '../../client/src/locales/ta.js';

const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]));

test('every language has exactly the same translation keys as English', () => {
  const ref = new Set(keys(en));
  for (const [name, dict] of Object.entries({ kn, hi, te, ta })) {
    const got = new Set(keys(dict));
    const missing = [...ref].filter((k) => !got.has(k));
    const extra = [...got].filter((k) => !ref.has(k));
    assert.deepEqual({ name, missing, extra }, { name, missing: [], extra: [] });
  }
});

test('placeholders match across languages', () => {
  const ph = (s) => (typeof s === 'string' ? (s.match(/\{\w+\}/g) || []).sort().join() : '');
  const get = (d, k) => k.split('.').reduce((o, x) => o?.[x], d);
  for (const k of keys(en)) {
    for (const [name, dict] of Object.entries({ kn, hi, te, ta })) {
      assert.equal(ph(get(dict, k)), ph(get(en, k)), `${name}:${k}`);
    }
  }
});
