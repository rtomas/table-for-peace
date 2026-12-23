import { db } from './_lib/db.js';
import { requireUser, handler } from './_lib/auth.js';

// POST   /api/lobby { country, name, anyCountry } → { match: {...} | null }
//        Call repeatedly while waiting (acts as the lobby heartbeat).
// DELETE /api/lobby → leave the lobby
export default handler(async (req, res) => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const sql = db();

  if (req.method === 'POST') {
    const { country, name, anyCountry } = req.body || {};
    if (typeof country !== 'string' || !/^[A-Z]{2}$/.test(country) ||
        typeof name !== 'string' || name.length === 0 || name.length > 20) {
      return res.status(400).json({ error: 'invalid_input' });
    }
    const rows = await sql`
      SELECT * FROM claim_lobby_match(${userId}::uuid, ${country}, ${name}, ${!!anyCountry})`;
    return res.status(200).json({ match: rows[0] ?? null });
  }

  if (req.method === 'DELETE') {
    // If someone matched us just before we left, end that game so they aren't stuck waiting
    await sql.transaction([
      sql`UPDATE games SET status = 'abandoned', ended_at = NOW()
          WHERE status = 'active'
            AND id = (SELECT matched_game FROM lobby WHERE user_id = ${userId}::uuid)`,
      sql`DELETE FROM lobby WHERE user_id = ${userId}::uuid`,
    ]);
    return res.status(204).end();
  }

  res.status(405).json({ error: 'method_not_allowed' });
});
