import { db } from './_lib/db.js';
import { requireUser, handler } from './_lib/auth.js';

// GET  /api/game?id=… → { game, state, opp_seen_ms }
//      Also records the caller's heartbeat (presence). Polled ~1/s by clients.
// POST /api/game { id, action, … }
//      action 'move'     { state }   → { version }   (only the player whose turn it is)
//      action 'complete' { winner }
//      action 'abandon'
//      action 'react'    { emoji }

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHASES = ['rolling', 'moving', 'bearing', 'ended'];

const isIntArray = (a, len) =>
  Array.isArray(a) && (len == null || a.length === len) && a.every(Number.isInteger);

function validState(s) {
  return s && typeof s === 'object' &&
    isIntArray(s.board, 24) &&
    isIntArray(s.bar, 2) &&
    isIntArray(s.borne_off, 2) &&
    (s.turn === 0 || s.turn === 1) &&
    PHASES.includes(s.phase) &&
    (s.dice == null || (isIntArray(s.dice) && s.dice.length <= 2)) &&
    (s.moves_left == null || (isIntArray(s.moves_left) && s.moves_left.length <= 4));
}

export default handler(async (req, res) => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const sql = db();

  if (req.method === 'GET') {
    const gameId = req.query.id;
    if (!UUID_RE.test(gameId || '')) return res.status(400).json({ error: 'invalid_input' });

    const [games, states] = await sql.transaction([
      sql`UPDATE games SET
            seen0 = CASE WHEN player0_id = ${userId}::uuid THEN NOW() ELSE seen0 END,
            seen1 = CASE WHEN player1_id = ${userId}::uuid THEN NOW() ELSE seen1 END
          WHERE id = ${gameId}::uuid
            AND ${userId}::uuid IN (player0_id, player1_id)
          RETURNING id, player0_id, player1_id, country0, country1, name0, name1,
                    status, winner, created_at, ended_at, reaction0, reaction1,
                    (EXTRACT(EPOCH FROM NOW() - CASE WHEN player0_id = ${userId}::uuid
                                                     THEN seen1 ELSE seen0 END) * 1000)::int
                      AS opp_seen_ms`,
      sql`SELECT * FROM game_state WHERE game_id = ${gameId}::uuid`,
    ]);
    if (games.length === 0) return res.status(404).json({ error: 'not_found' });

    const { opp_seen_ms, ...game } = games[0];
    return res.status(200).json({ game, state: states[0] ?? null, opp_seen_ms });
  }

  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });

  const { id: gameId, action } = req.body || {};
  if (!UUID_RE.test(gameId || '')) return res.status(400).json({ error: 'invalid_input' });

  switch (action) {
    case 'move': {
      const s = req.body.state;
      if (!validState(s)) return res.status(400).json({ error: 'invalid_state' });
      // Only the player whose turn it currently is may write (mirrors the old RLS policy).
      // 'complete' is allowed so the winning move can still be saved after completeGame.
      const rows = await sql`
        UPDATE game_state gs SET
          board = ${s.board}, bar = ${s.bar}, borne_off = ${s.borne_off},
          turn = ${s.turn}, phase = ${s.phase}, dice = ${s.dice ?? null},
          moves_left = ${s.moves_left ?? null},
          last_move_at = NOW(), version = gs.version + 1
        FROM games g
        WHERE gs.game_id = g.id
          AND g.id = ${gameId}::uuid
          AND g.status IN ('active', 'complete')
          AND ((gs.turn = 0 AND g.player0_id = ${userId}::uuid) OR
               (gs.turn = 1 AND g.player1_id = ${userId}::uuid))
        RETURNING gs.version`;
      if (rows.length === 0) return res.status(409).json({ error: 'not_your_turn' });
      return res.status(200).json({ version: rows[0].version });
    }

    case 'complete': {
      const { winner } = req.body;
      if (winner !== 0 && winner !== 1) return res.status(400).json({ error: 'invalid_input' });
      await sql`
        UPDATE games SET status = 'complete', winner = ${winner}, ended_at = NOW()
        WHERE id = ${gameId}::uuid AND status = 'active'
          AND ${userId}::uuid IN (player0_id, player1_id)`;
      return res.status(204).end();
    }

    case 'abandon': {
      await sql`
        UPDATE games SET status = 'abandoned', ended_at = NOW()
        WHERE id = ${gameId}::uuid AND status = 'active'
          AND ${userId}::uuid IN (player0_id, player1_id)`;
      return res.status(204).end();
    }

    case 'react': {
      const { emoji } = req.body;
      if (typeof emoji !== 'string' || emoji.length === 0 || emoji.length > 16) {
        return res.status(400).json({ error: 'invalid_input' });
      }
      await sql`
        UPDATE games SET
          reaction0 = CASE WHEN player0_id = ${userId}::uuid THEN ${emoji} ELSE reaction0 END,
          reaction1 = CASE WHEN player1_id = ${userId}::uuid THEN ${emoji} ELSE reaction1 END
        WHERE id = ${gameId}::uuid AND ${userId}::uuid IN (player0_id, player1_id)`;
      return res.status(204).end();
    }

    default:
      return res.status(400).json({ error: 'unknown_action' });
  }
});
