import { PHASE } from './constants.js';

/**
 * Valid transitions: Map<phase, Set<event>>
 * Returns next phase or null if invalid transition.
 */
const TRANSITIONS = {
  [PHASE.ROLLING]: {
    roll: PHASE.MOVING,
    no_moves: PHASE.ROLLING, // forced pass advances turn, stays in rolling for next player
  },
  [PHASE.MOVING]: {
    move: PHASE.MOVING,     // still moves remaining
    turn_end: PHASE.ROLLING, // moves exhausted, next player rolls
    no_moves: PHASE.ROLLING, // forced pass mid-turn
    win: PHASE.ENDED,
  },
  [PHASE.BEARING]: {
    move: PHASE.BEARING,
    turn_end: PHASE.ROLLING,
    win: PHASE.ENDED,
  },
  [PHASE.ENDED]: {
    restart: PHASE.ROLLING,
  },
};

/**
 * transition(currentPhase, event) → nextPhase | null
 */
export function transition(currentPhase, event) {
  const t = TRANSITIONS[currentPhase];
  if (!t) return null;
  return t[event] ?? null;
}

/**
 * Returns the appropriate phase for a given game state.
 * Useful after loading state from DB.
 */
export function phaseFromState(state) {
  return state.phase;
}
