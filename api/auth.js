import { issueToken, handler } from './_lib/auth.js';

// POST /api/auth → { id, token }  (anonymous sign-in)
export default handler(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  res.status(200).json(issueToken());
});
