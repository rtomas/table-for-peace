/**
 * Bot AI — picks moves for the computer player.
 * Priority: bear off > hit blot > advance closest checker to home > random.
 */

import { allLegalMoves } from './backgammon.js';

/**
 * Pick one move for the bot.
 * Returns { from, to, bearsOff, hitsBlot, die } or null if no moves.
 */
export function pickBotMove(board, bar, player, movesLeft) {
  const allMoves = allLegalMoves(board, bar, player, movesLeft);
  if (allMoves.size === 0) return null;

  const candidates = [];
  for (const [die, moves] of allMoves) {
    for (const m of moves) candidates.push({ ...m, die });
  }

  // 1. Bear off
  const bearOffs = candidates.filter(m => m.bearsOff);
  if (bearOffs.length) return bearOffs[Math.floor(Math.random() * bearOffs.length)];

  // 2. Hit a blot
  const hits = candidates.filter(m => m.hitsBlot);
  if (hits.length) return hits[Math.floor(Math.random() * hits.length)];

  // 3. Advance the checker closest to bearing off (smallest distance to home edge)
  // Player0 moves toward idx 0, player1 toward idx 23
  let best = null;
  let bestDist = Infinity;
  for (const m of candidates) {
    const from = m.from === -1 ? (player === 0 ? 23 : 0) : m.from;
    const dist = player === 0 ? from : (23 - from);
    if (dist < bestDist) { bestDist = dist; best = m; }
  }
  return best ?? candidates[0];
}
