import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

// Anonymous identity: token = "<uuid>.<hmac(uuid)>". The server is stateless;
// holding a valid token proves you are that user id.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error('AUTH_SECRET must be set (32+ chars)');
  return s;
}

function sign(id) {
  return createHmac('sha256', secret()).update(id).digest('base64url');
}

export function issueToken() {
  const id = randomUUID();
  return { id, token: `${id}.${sign(id)}` };
}

/** Returns the user id for a valid token, else null. */
export function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const [id, sig] = token.split('.');
  if (!id || !sig || !UUID_RE.test(id)) return null;
  const expected = Buffer.from(sign(id));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return id;
}

/** Reads the Bearer token; on failure sends 401 and returns null. */
export function requireUser(req, res) {
  const header = req.headers.authorization || '';
  const userId = verifyToken(header.replace(/^Bearer\s+/i, ''));
  if (!userId) {
    res.status(401).json({ error: 'unauthorized' });
    return null;
  }
  return userId;
}

/** Wraps a handler with JSON error handling. */
export function handler(fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await fn(req, res);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.status(500).json({ error: 'server_error' });
    }
  };
}
