// Board encoding:
// board[i] = point (i+1) in backgammon notation (0-indexed internally)
// Positive = player0 checkers (moves 0→23, bearing off at idx 24+)
// Negative = player1 checkers (moves 23→0, bearing off at idx -1-)

// Standard backgammon opening position
// Index 0 = point 1 (player0's ace point)
export const INITIAL_BOARD = Object.freeze([
  -2,  0,  0,  0,  0,  5,   // points 1-6
   0,  3,  0,  0,  0, -5,   // points 7-12
   5,  0,  0,  0, -3,  0,   // points 13-18
  -5,  0,  0,  0,  0,  2,   // points 19-24
]);

export const INITIAL_BAR = Object.freeze([0, 0]);
export const INITIAL_BORNE_OFF = Object.freeze([0, 0]);

// Player directions
// Player 0 moves from high index to low index (point 24→1), home = points 1-6  (idx 0-5)
// Player 1 moves from low index to high index (point 1→24), home = points 19-24 (idx 18-23)
export const PLAYER_DIRECTION = Object.freeze([-1, 1]);

// Home board index ranges (inclusive)
export const HOME_RANGE = Object.freeze([
  [0,   5],  // player0 home: points 1-6
  [18, 23],  // player1 home: points 19-24
]);

// For bearing off: player0 bears off below idx 0, player1 bears off beyond idx 23
export const BEAR_OFF_DIRECTION = Object.freeze([-1, 1]);

// Total checkers per player
export const CHECKERS_PER_PLAYER = 15;

// Phases
export const PHASE = Object.freeze({
  ROLLING:  'rolling',
  MOVING:   'moving',
  BEARING:  'bearing',
  ENDED:    'ended',
});
