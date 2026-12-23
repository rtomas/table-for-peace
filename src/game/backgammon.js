/**
 * Pure backgammon game logic — zero DOM, zero networking.
 * All functions are pure (no mutation of inputs).
 *
 * Board encoding: board[i] represents point (i+1).
 *   positive = player0 checkers, negative = player1 checkers, 0 = empty.
 *
 * player: 0 or 1
 * die: integer 1-6
 */

import { HOME_RANGE, CHECKERS_PER_PLAYER } from './constants.js';

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Sign of player: +1 for player0, -1 for player1 */
function sign(player) { return player === 0 ? 1 : -1; }

/** Is a point owned by player (≥1 checker)? */
function ownedBy(board, idx, player) {
  return player === 0 ? board[idx] > 0 : board[idx] < 0;
}

/** Is a point a blot (exactly 1 opponent checker)? */
function isBlot(board, idx, player) {
  const opp = 1 - player;
  return opp === 0 ? board[idx] === 1 : board[idx] === -1;
}

/** Is a point blocked (≥2 opponent checkers)? */
function isBlocked(board, idx, player) {
  const opp = 1 - player;
  return opp === 0 ? board[idx] >= 2 : board[idx] <= -2;
}

// ─── bar entry ────────────────────────────────────────────────────────────────

/**
 * Entry points from the bar.
 * Player0 (moves 24→1) enters on opponent's home: points 19-24 (idx 18-23).
 *   die=1 → pt24 (idx 23), die=6 → pt19 (idx 18)  →  24 - die
 * Player1 (moves 1→24) enters on opponent's home: points 1-6 (idx 0-5).
 *   die=1 → pt1 (idx 0),  die=6 → pt6  (idx 5)   →  die - 1
 */
function barEntryIndex(player, die) {
  return player === 0 ? 24 - die : die - 1;
}

// ─── can bear off? ────────────────────────────────────────────────────────────

/**
 * Returns true if all of player's checkers are in their home board (or already borne off).
 */
export function canBearOff(board, bar, player) {
  if (bar[player] > 0) return false;
  const [lo, hi] = HOME_RANGE[player];
  for (let i = 0; i < 24; i++) {
    if (i >= lo && i <= hi) continue;
    if (ownedBy(board, i, player)) return false;
  }
  return true;
}

// ─── legal moves ─────────────────────────────────────────────────────────────

/**
 * Returns array of legal moves for one die value.
 * Each move: { from, to, bearsOff, hitsBlot }
 *   from: -1 = bar, 0-23 = board index, 24 = bear-off source (not used here)
 *   to:   0-23 = board index, -1 = borne off (player0→24 means -1 when borne off)
 */
export function legalMoves(board, bar, player, die) {
  const moves = [];
  const dir = player === 0 ? -1 : 1;

  // ── Bar: must enter first ──
  if (bar[player] > 0) {
    const to = barEntryIndex(player, die);
    if (!isBlocked(board, to, player)) {
      moves.push({
        from: -1,
        to,
        bearsOff: false,
        hitsBlot: isBlot(board, to, player),
      });
    }
    return moves; // can only enter bar checkers
  }

  // ── Normal moves ──
  const bearOff = canBearOff(board, bar, player);
  const [lo, hi] = HOME_RANGE[player];

  for (let i = 0; i < 24; i++) {
    if (!ownedBy(board, i, player)) continue;

    const dest = i + dir * die;

    if (dest >= 0 && dest <= 23) {
      // Normal board move
      if (!isBlocked(board, dest, player)) {
        moves.push({
          from: i,
          to: dest,
          bearsOff: false,
          hitsBlot: isBlot(board, dest, player),
        });
      }
    } else if (bearOff) {
      // Bearing off
      const exact = player === 0 ? dest === -1 : dest === 24;
      if (exact) {
        moves.push({ from: i, to: -1, bearsOff: true, hitsBlot: false });
      } else {
        // Die is higher than point — can bear off only if no checker on higher point
        const higherExists = higherCheckerExists(board, player, i);
        if (!higherExists) {
          moves.push({ from: i, to: -1, bearsOff: true, hitsBlot: false });
        }
      }
    }
  }

  return moves;
}

/**
 * For bearing off with an overshooting die:
 * Does player have a checker FARTHER from the bear-off edge than `fromIdx`?
 * Player0: home=idx 0-5, bear-off edge=idx 0, moves decreasing.
 *   Farther from edge = higher idx. Check idx > fromIdx within home.
 * Player1: home=idx 18-23, bear-off edge=idx 23, moves increasing.
 *   Farther from edge = lower idx. Check idx < fromIdx within home.
 */
function higherCheckerExists(board, player, fromIdx) {
  const [lo, hi] = HOME_RANGE[player];
  if (player === 0) {
    // farther from bear-off = higher index within home
    for (let i = fromIdx + 1; i <= hi; i++) {
      if (board[i] > 0) return true;
    }
  } else {
    // farther from bear-off = lower index within home
    for (let i = lo; i < fromIdx; i++) {
      if (board[i] < 0) return true;
    }
  }
  return false;
}

// ─── all legal moves for a turn ───────────────────────────────────────────────

/**
 * Returns all unique legal moves across all remaining dice values.
 * Returns: Map<die, Move[]>  — one entry per unique die value
 */
export function allLegalMoves(board, bar, player, movesLeft) {
  const result = new Map();
  const uniqueDice = [...new Set(movesLeft)];
  for (const die of uniqueDice) {
    const moves = legalMoves(board, bar, player, die);
    if (moves.length > 0) result.set(die, moves);
  }
  return result;
}

/**
 * Returns true if the player has NO legal moves for any die in movesLeft.
 */
export function isForcedPass(board, bar, player, movesLeft) {
  for (const die of movesLeft) {
    if (legalMoves(board, bar, player, die).length > 0) return false;
  }
  return true;
}

// ─── apply move ──────────────────────────────────────────────────────────────

/**
 * Apply a single checker move. Returns new { board, bar, borneOff, movesLeft }.
 * Immutable — creates new arrays.
 *
 * move: { from, to, bearsOff, hitsBlot }
 * die: the die value being consumed
 */
export function applyMove(board, bar, borneOff, player, move, die, movesLeft) {
  const newBoard = [...board];
  const newBar = [...bar];
  const newBorneOff = [...borneOff];
  const opp = 1 - player;
  const s = sign(player);

  // Remove from source
  if (move.from === -1) {
    // from bar
    newBar[player]--;
  } else {
    newBoard[move.from] -= s;
  }

  // Hit blot: send opponent to bar
  if (move.hitsBlot && !move.bearsOff) {
    newBoard[move.to] = 0;
    newBar[opp]++;
  }

  // Place at destination
  if (move.bearsOff) {
    newBorneOff[player]++;
  } else {
    newBoard[move.to] += s;
  }

  // Consume one instance of this die from movesLeft
  const idx = movesLeft.indexOf(die);
  const newMovesLeft = [...movesLeft];
  newMovesLeft.splice(idx, 1);

  return { board: newBoard, bar: newBar, borneOff: newBorneOff, movesLeft: newMovesLeft };
}

// ─── roll dice ───────────────────────────────────────────────────────────────

export function rollDice() {
  const d1 = Math.ceil(Math.random() * 6);
  const d2 = Math.ceil(Math.random() * 6);
  return [d1, d2];
}

/**
 * Given a raw [d1, d2] roll, return movesLeft array.
 * Doubles → 4 moves; else → 2 moves.
 */
export function movesLeftFromRoll(dice) {
  return dice[0] === dice[1]
    ? [dice[0], dice[0], dice[0], dice[0]]
    : [...dice];
}

// ─── win condition ────────────────────────────────────────────────────────────

/**
 * Returns 0, 1, or null (game ongoing).
 */
export function checkWin(borneOff) {
  if (borneOff[0] >= CHECKERS_PER_PLAYER) return 0;
  if (borneOff[1] >= CHECKERS_PER_PLAYER) return 1;
  return null;
}

// ─── maximum moves optimization ──────────────────────────────────────────────

/**
 * When a player can only use 1 of 2 different dice, they MUST use the larger die if possible.
 * This checks whether a player's movesLeft should be filtered to only allow the highest-value moves.
 *
 * Returns the filtered movesLeft if one die must be preferred, otherwise returns original.
 * Only applies when movesLeft has 2 distinct values and only one die can be played.
 */
export function resolveMaximumMoves(board, bar, player, movesLeft) {
  if (movesLeft.length !== 2) return movesLeft;
  const [d1, d2] = movesLeft;
  if (d1 === d2) return movesLeft;

  const can1 = legalMoves(board, bar, player, d1).length > 0;
  const can2 = legalMoves(board, bar, player, d2).length > 0;

  if (can1 && can2) return movesLeft; // both playable, no restriction
  if (!can1 && !can2) return movesLeft; // forced pass (handled elsewhere)

  // Only one is playable
  const playable = can1 ? d1 : d2;
  const bigger = Math.max(d1, d2);

  // Must play the bigger if it's the playable one; otherwise forced to play smaller
  // Rules: if only one die can be played, play the higher one if possible.
  // If the higher die is not playable but the lower is, play the lower.
  if (playable === bigger) {
    return [bigger];
  } else {
    return [playable];
  }
}
