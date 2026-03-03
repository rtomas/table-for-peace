/**
 * Main entry point.
 * Wires together: screens, auth, matchmaking, game logic, renderer, reactions, presence.
 */

import { initScreens, showScreen } from './ui/screens.js';
import { mountCountryPicker, codeToFlag } from './ui/countryPicker.js';
import { initReactionBar, setupReactions, sendReaction, setPeaceIcon, resetPeaceState } from './ui/reactions.js';
import { signInAnonymously } from './supabase/auth.js';
import { startMatchmaking } from './supabase/matchmaking.js';
import { subscribeToGameState, subscribeToGame, commitMove, fetchGameState, fetchGame, abandonGame, completeGame } from './supabase/gameSync.js';
import { setupPresence } from './supabase/presence.js';
import { Renderer } from './renderer/renderer.js';
import {
  INITIAL_BOARD, INITIAL_BAR, INITIAL_BORNE_OFF, PHASE,
} from './game/constants.js';
import {
  legalMoves, allLegalMoves, isForcedPass, applyMove,
  rollDice, movesLeftFromRoll, checkWin, canBearOff, resolveMaximumMoves,
} from './game/backgammon.js';

// ─── App state ────────────────────────────────────────────────────────────────

const app = {
  user: null,
  country: null,
  name: null,

  // Game session
  gameId: null,
  myPlayer: null,      // 0 or 1
  oppName: null,
  oppCountry: null,
  isLocal: false,

  // Live game state (mirrors DB)
  board: null,
  bar: null,
  borneOff: null,
  turn: null,
  phase: null,
  dice: null,
  movesLeft: null,

  // UI
  selectedPtIdx: null,
  validMovesForSelected: [],

  // Channels / subscriptions
  presenceChannel: null,
  gameStateChannel: null,
  gameMetaChannel: null,
  matchmakingHandle: null,

  // Renderer
  renderer: null,

  // Disconnect banner
  disconnectTimer: null,
};

// ─── DOM refs ─────────────────────────────────────────────────────────────────

const $ = id => document.getElementById(id);

// ─── Init ─────────────────────────────────────────────────────────────────────

async function init() {
  initScreens();
  showScreen('landing');
  wireLanding();
}

function wireLanding() {
  $('btn-play').addEventListener('click', () => { showScreen('setup'); wireSetup(); });
  $('btn-local').addEventListener('click', startLocalGame);
}

// ─── Setup Screen ─────────────────────────────────────────────────────────────

let countryPicker = null;

let _setupWired = false;

function wireSetup() {
  const nameInput = $('input-name');
  const findBtn = $('btn-find-match');

  // Rebuild country picker (needed each time since DOM is recreated)
  countryPicker = mountCountryPicker($('country-picker'), () => checkSetupReady());
  findBtn.disabled = true;

  // Only add these listeners once
  if (!_setupWired) {
    _setupWired = true;
    nameInput.addEventListener('input', checkSetupReady);
    $('btn-back-landing').addEventListener('click', () => showScreen('landing'));
    findBtn.addEventListener('click', onFindMatch);
  }

  function checkSetupReady() {
    const hasName = nameInput.value.trim().length > 0;
    const hasCountry = !!countryPicker.getValue();
    findBtn.disabled = !(hasName && hasCountry);
  }
}

async function onFindMatch() {
  const nameVal = $('input-name').value.trim().slice(0, 20);
  const countryVal = countryPicker.getValue();
  if (!nameVal || !countryVal) return;

  app.name    = nameVal;
  app.country = countryVal.code;
  app.isLocal = false;

  showScreen('matchmaking');
  wireMatchmaking();

  // Auth
  try {
    app.user = await signInAnonymously();
  } catch (e) {
    console.error('Auth failed:', e);
    alert('Connection failed. Please refresh.');
    showScreen('landing');
    return;
  }

  startMatchmakingFlow();
}

// ─── Matchmaking Screen ───────────────────────────────────────────────────────

let _matchmakingWired = false;

function wireMatchmaking() {
  // Reset play-anyone button state
  $('btn-play-anyone').style.display = 'none';
  $('matchmaking-timer').textContent = '0s';

  if (!_matchmakingWired) {
    _matchmakingWired = true;
    $('btn-cancel-match').addEventListener('click', cancelMatchmaking);
    $('btn-play-anyone').addEventListener('click', () => {
      $('btn-play-anyone').style.display = 'none';
      app.matchmakingHandle?.playAnyone();
    });
  }

  // Timer display (reset each time)
  clearInterval(app._matchmakingTimerInterval);
  let seconds = 0;
  app._matchmakingTimerInterval = setInterval(() => {
    seconds++;
    $('matchmaking-timer').textContent = `${seconds}s`;
  }, 1000);
}

function startMatchmakingFlow() {
  app.matchmakingHandle = startMatchmaking({
    userId:    app.user.id,
    country:   app.country,
    name:      app.name,
    onWaiting: () => {/* already showing spinner */},
    onPlayAnyone: () => {
      $('btn-play-anyone').style.display = '';
    },
    onMatch: (matchInfo) => {
      clearInterval(app._matchmakingTimerInterval);
      app.gameId    = matchInfo.game_id;
      app.myPlayer  = matchInfo.player_role;
      app.oppName   = matchInfo.opp_name;
      app.oppCountry = matchInfo.opp_country;
      enterGame();
    },
  });
}

function cancelMatchmaking() {
  app.matchmakingHandle?.cancel();
  clearInterval(app._matchmakingTimerInterval);
  showScreen('landing');
}

// ─── Local Game ───────────────────────────────────────────────────────────────

function startLocalGame() {
  app.isLocal  = true;
  app.myPlayer = 0;
  app.name     = 'Player 1';
  app.oppName  = 'Player 2';
  app.country  = 'US';
  app.oppCountry = 'FR';
  initGameState({
    board:      [...INITIAL_BOARD],
    bar:        [...INITIAL_BAR],
    borne_off:  [...INITIAL_BORNE_OFF],
    turn:       0,
    phase:      PHASE.ROLLING,
    dice:       null,
    moves_left: [],
  });
  enterGame();
}

// ─── Game Screen ──────────────────────────────────────────────────────────────

async function enterGame() {
  showScreen('game');

  // Update player bar UI
  updatePlayerBars();

  // Init renderer
  const canvas = $('game-canvas');
  app.renderer = new Renderer(canvas, onCanvasInput);

  // Wire reaction bar
  initReactionBar($('reaction-bar'), (emoji) => {
    if (app.presenceChannel) {
      sendReaction(app.presenceChannel, emoji, app.myPlayer);
    } else {
      setPeaceIcon(emoji, true);
    }
  });

  if (!app.isLocal) {
    await loadOnlineGame();
  }

  renderFrame();
}

async function loadOnlineGame() {
  const [gameRow, stateRow] = await Promise.all([
    fetchGame(app.gameId),
    fetchGameState(app.gameId),
  ]);

  initGameState(stateRow);

  // Subscribe to changes
  app.gameStateChannel = subscribeToGameState(app.gameId, onRemoteStateChange);
  app.gameMetaChannel  = subscribeToGame(app.gameId, onGameMetaChange);

  // Set up presence + reactions on same channel
  app.presenceChannel = setupPresence(
    app.gameId,
    app.user.id,
    onOpponentDisconnect,
    onOpponentReconnect,
    onDisconnectCountdown,
  );
  setupReactions(app.presenceChannel, app.myPlayer, showPeaceEnding);
}

function initGameState(stateRow) {
  app.board     = stateRow.board || [...INITIAL_BOARD];
  app.bar       = stateRow.bar || [...INITIAL_BAR];
  app.borneOff  = stateRow.borne_off || [...INITIAL_BORNE_OFF];
  app.turn      = stateRow.turn ?? 0;
  app.phase     = stateRow.phase || PHASE.ROLLING;
  app.dice      = stateRow.dice || null;
  app.movesLeft = stateRow.moves_left || [];
  app.selectedPtIdx = null;
  app.validMovesForSelected = [];
}

function updatePlayerBars() {
  const myFlag  = codeToFlag(app.country);
  const oppFlag = codeToFlag(app.oppCountry);

  // Player0 is always at the bottom of the board
  const isMyPlayerBottom = app.myPlayer === 0 || app.isLocal;

  const myLabel  = `You are playing for Peace from`;
  const oppLabel = `Playing for Peace from`;

  if (isMyPlayerBottom) {
    $('label-bottom').textContent = myLabel;
    $('flag-bottom').textContent  = myFlag;
    $('label-top').textContent    = oppLabel;
    $('flag-top').textContent     = oppFlag;
  } else {
    $('label-bottom').textContent = oppLabel;
    $('flag-bottom').textContent  = oppFlag;
    $('label-top').textContent    = myLabel;
    $('flag-top').textContent     = myFlag;
  }
}

// ─── Canvas Input Handler ─────────────────────────────────────────────────────

function onCanvasInput(hit) {
  // Only act on our turn
  if (!isMyTurn()) return;

  if (hit.type === 'dice' && app.phase === PHASE.ROLLING) {
    doRoll();
    return;
  }

  if (app.phase === PHASE.ROLLING) {
    doRoll(); // tap anywhere to roll
    return;
  }

  if (app.phase === PHASE.MOVING || app.phase === PHASE.BEARING) {
    handleCheckerInput(hit);
  }
}

function isMyTurn() {
  if (app.isLocal) return true; // local: always active
  return app.turn === app.myPlayer;
}

function doRoll() {
  const dice = rollDice();
  let ml = movesLeftFromRoll(dice);

  // Apply maximum-moves rule
  ml = resolveMaximumMoves(app.board, app.bar, app.turn, ml);

  app.dice = dice;
  app.movesLeft = ml;

  if (isForcedPass(app.board, app.bar, app.turn, ml)) {
    // No legal moves
    showNoMovesToast();
    setTimeout(() => advanceTurn(), 1200);
    return;
  }

  const phase = canBearOff(app.board, app.bar, app.turn) ? PHASE.BEARING : PHASE.MOVING;
  app.phase = phase;

  commitState();
  renderFrame();
}

function handleCheckerInput(hit) {
  // If a checker is selected, try to move it
  if (app.selectedPtIdx !== null) {
    const move = findMoveForDestination(hit);
    if (move) {
      executeMove(move);
      return;
    }
    // Deselect if tapping elsewhere
    app.selectedPtIdx = null;
    app.validMovesForSelected = [];
  }

  // Try to select a checker
  const ptIdx = hitToBoardIndex(hit);
  if (ptIdx === null) return;

  // Determine which die values can move this checker
  const validMoves = getMovesFromPoint(ptIdx);
  if (validMoves.length === 0) return;

  app.selectedPtIdx = ptIdx;
  app.validMovesForSelected = validMoves;
  renderFrame();
}

function hitToBoardIndex(hit) {
  if (hit.type === 'bar') {
    // Bar checker for current turn player
    if (app.bar[app.turn] > 0) return -1; // -1 = bar
    return null;
  }
  if (hit.type === 'point') return hit.index;
  return null;
}

function getMovesFromPoint(ptIdx) {
  const allMoves = allLegalMoves(app.board, app.bar, app.turn, app.movesLeft);
  const result = [];
  for (const [die, moves] of allMoves) {
    for (const m of moves) {
      if (m.from === ptIdx) result.push({ ...m, die });
    }
  }
  return result;
}

function findMoveForDestination(hit) {
  if (!app.validMovesForSelected.length) return null;

  let destIdx;
  if (hit.type === 'point') destIdx = hit.index;
  else if (hit.type === 'bearoff') destIdx = -1;
  else return null;

  // Find a matching move
  // Prefer exact die match; if multiple, use largest die (max rule)
  const candidates = app.validMovesForSelected.filter(m => m.to === destIdx);
  if (!candidates.length) return null;

  // Use the move with the largest die (backgammon rules)
  candidates.sort((a, b) => b.die - a.die);
  return candidates[0];
}

async function executeMove(move) {
  const { board, bar, borneOff, movesLeft } = applyMove(
    app.board, app.bar, app.borneOff,
    app.turn, move, move.die, app.movesLeft
  );

  // Animate
  const fromCount = move.from === -1
    ? app.bar[app.turn]
    : Math.abs(app.board[move.from]);
  const toCount = move.to === -1
    ? 0
    : Math.abs(app.board[move.to]);

  await app.renderer.animateMove(move.from, move.to, app.turn, fromCount, toCount);

  app.board     = board;
  app.bar       = bar;
  app.borneOff  = borneOff;
  app.movesLeft = movesLeft;
  app.selectedPtIdx = null;
  app.validMovesForSelected = [];

  // Check win
  const winner = checkWin(app.borneOff);
  if (winner !== null) {
    app.phase = PHASE.ENDED;
    if (!app.isLocal) await completeGame(app.gameId, winner);
    commitState();
    showResult(winner);
    return;
  }

  // Re-apply max moves rule after each partial move
  if (app.movesLeft.length > 0) {
    const resolved = resolveMaximumMoves(app.board, app.bar, app.turn, app.movesLeft);
    app.movesLeft = resolved;
  }

  // Check forced pass mid-turn
  if (app.movesLeft.length > 0 && isForcedPass(app.board, app.bar, app.turn, app.movesLeft)) {
    showNoMovesToast();
    setTimeout(() => advanceTurn(), 1200);
    return;
  }

  // All dice used → advance turn
  if (app.movesLeft.length === 0) {
    advanceTurn();
    return;
  }

  // Update phase (might transition to bearing if all checkers now home)
  app.phase = canBearOff(app.board, app.bar, app.turn) ? PHASE.BEARING : PHASE.MOVING;

  commitState();
  renderFrame();
}

function advanceTurn() {
  app.turn = 1 - app.turn;
  app.phase = PHASE.ROLLING;
  app.dice = null;
  app.movesLeft = [];
  app.selectedPtIdx = null;
  app.validMovesForSelected = [];

  commitState();
  renderFrame();
}

// ─── Remote State Sync ────────────────────────────────────────────────────────

function onRemoteStateChange(newState) {
  // Only apply if it's now our turn (opponent committed their move)
  if (newState.turn !== app.myPlayer) return; // not our turn yet

  initGameState(newState);
  renderFrame();
}

function onGameMetaChange(row) {
  if (row.status === 'complete') {
    showResult(row.winner);
  } else if (row.status === 'abandoned') {
    showAbandoned();
  }
}

// ─── Commit State ─────────────────────────────────────────────────────────────

function commitState() {
  if (app.isLocal) return; // local: no DB

  const stateToCommit = {
    board:       app.board,
    bar:         app.bar,
    borne_off:   app.borneOff,
    turn:        app.turn,
    phase:       app.phase,
    dice:        app.dice,
    moves_left:  app.movesLeft,
    last_move_at: new Date().toISOString(),
  };

  commitMove(app.gameId, stateToCommit).catch(err => {
    console.error('Failed to commit move:', err);
  });
}

// ─── Render ───────────────────────────────────────────────────────────────────

function renderFrame() {
  if (!app.renderer) return;

  const gameState = {
    board:    app.board,
    bar:      app.bar,
    borneOff: app.borneOff,
  };

  const uiState = {
    dice:          app.dice,
    movesLeft:     app.movesLeft,
    currentPlayer: app.turn,
    myPlayer:      app.myPlayer,
    phase:         app.phase,
  };

  const selection = app.selectedPtIdx !== null ? {
    selectedIdx: app.selectedPtIdx,
    validMoves:  app.validMovesForSelected,
  } : null;

  app.renderer.setState(gameState, uiState, selection);

  // Update borne-off counts in DOM
  $('borne-off-bottom').textContent = `Borne off: ${app.borneOff[app.myPlayer] ?? 0}`;
  $('borne-off-top').textContent    = `Borne off: ${app.borneOff[1 - app.myPlayer] ?? 0}`;

  // Active turn indicator
  const isMyTurnNow = isMyTurn();
  const bottomBar = $('player-bottom');
  const topBar    = $('player-top');
  bottomBar.classList.toggle('active-turn', app.turn === app.myPlayer);
  topBar.classList.toggle('active-turn',    app.turn !== app.myPlayer);
}

// ─── Presence / Disconnect ───────────────────────────────────────────────────

function onOpponentDisconnect() {
  if (!app.isLocal) {
    abandonGame(app.gameId);
    showAbandoned();
  }
}

function onOpponentReconnect() {
  $('disconnect-banner').classList.add('hidden');
}

function onDisconnectCountdown(seconds) {
  const banner = $('disconnect-banner');
  banner.classList.remove('hidden');
  $('disconnect-countdown').textContent = seconds;
  if (seconds <= 0) banner.classList.add('hidden');
}

// ─── Toast / Notifications ───────────────────────────────────────────────────

function showNoMovesToast() {
  let toast = document.querySelector('.no-moves-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'no-moves-toast';
    document.querySelector('.canvas-wrapper').appendChild(toast);
  }
  toast.textContent = 'No moves available / لا تحركات متاحة';
  toast.classList.add('visible');
  setTimeout(() => toast.classList.remove('visible'), 1100);
}

// ─── Result Screen ───────────────────────────────────────────────────────────

function showResult(winner) {
  const iWon = winner === app.myPlayer;
  $('result-emoji').textContent   = iWon ? '🏆' : '🤝';
  $('result-title-en').textContent = iWon ? 'You won!' : 'You lost.';
  $('result-title-ar').textContent = iWon ? 'لقد فزت!' : 'لقد خسرت.';
  $('result-detail').textContent   = `Game over`;

  $('btn-rematch').addEventListener('click', () => {
    cleanupGame();
    if (app.isLocal) startLocalGame();
    else { showScreen('setup'); wireSetup(); }
  }, { once: true });

  $('btn-home').addEventListener('click', () => {
    cleanupGame();
    showScreen('landing');
  }, { once: true });

  showScreen('result');
}

function showAbandoned() {
  $('result-emoji').textContent   = '🕊️';
  $('result-title-en').textContent = 'Opponent left';
  $('result-title-ar').textContent = 'غادر الخصم';
  $('result-detail').textContent   = 'The game has ended.';

  $('btn-rematch').addEventListener('click', () => {
    cleanupGame();
    showScreen('setup');
    wireSetup();
  }, { once: true });

  $('btn-home').addEventListener('click', () => {
    cleanupGame();
    showScreen('landing');
  }, { once: true });

  showScreen('result');
}

function showPeaceEnding(myEmoji, oppEmoji) {
  $('peace-emoji-left').textContent  = myEmoji;
  $('peace-emoji-right').textContent = oppEmoji;
  $('screen-game').querySelector('.game-layout').style.display = 'none';
  $('peace-ending').classList.remove('hidden');
}

function cleanupGame() {
  resetPeaceState();
  const layout = $('screen-game')?.querySelector('.game-layout');
  if (layout) layout.style.display = '';
  $('peace-ending')?.classList.add('hidden');
  app.presenceChannel?.unsubscribe();
  app.gameStateChannel?.unsubscribe();
  app.gameMetaChannel?.unsubscribe();
  app.renderer?.destroy();

  app.presenceChannel  = null;
  app.gameStateChannel = null;
  app.gameMetaChannel  = null;
  app.renderer         = null;
  app.gameId           = null;
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

init();
