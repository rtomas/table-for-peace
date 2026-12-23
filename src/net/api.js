/**
 * Thin fetch wrapper for the /api Vercel functions.
 * Holds the anonymous identity ({ id, token }) in localStorage.
 */

const STORAGE_KEY = 'tfp_auth';

let _auth = null;

function loadAuth() {
  if (_auth) return _auth;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.id && saved?.token) _auth = saved;
  } catch { /* ignore */ }
  return _auth;
}

export async function ensureAuth() {
  if (loadAuth()) return _auth;
  const res = await fetch('/api/auth', { method: 'POST' });
  if (!res.ok) throw new Error(`auth failed (${res.status})`);
  _auth = await res.json();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(_auth)); } catch { /* private mode */ }
  return _auth;
}

function clearAuth() {
  _auth = null;
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
}

/**
 * Call an API route. Returns parsed JSON (or null for 204).
 * Throws an Error with .status on non-2xx responses.
 */
export async function api(path, { method = 'GET', body, keepalive } = {}) {
  const { token } = await ensureAuth();
  const res = await fetch(path, {
    method,
    keepalive,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Token no longer valid (e.g. AUTH_SECRET rotated): forget it so the next
  // sign-in gets a fresh identity.
  if (res.status === 401) clearAuth();

  if (!res.ok) {
    const err = new Error(`${method} ${path} failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.status === 204 ? null : res.json();
}
