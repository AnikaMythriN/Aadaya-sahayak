import { store } from './i18n.jsx';

export class ApiError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

let token = store.get('token', null);
let onUnauthorized = () => {};
export const setToken = (t) => { token = t; t ? store.set('token', t) : store.del('token'); };
export const hasToken = () => Boolean(token);
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('network', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== '/login') onUnauthorized();
    throw new ApiError(data.error || 'server_error', res.status);
  }
  return data;
}

/** Fetch a protected file (documents) as an object URL. */
export async function fetchFileUrl(path) {
  const res = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new ApiError('not_found', res.status);
  return URL.createObjectURL(await res.blob());
}

export const fileToBase64 = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1]);
  r.onerror = reject;
  r.readAsDataURL(file);
});
