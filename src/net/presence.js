import { getPoller, sendGameReaction } from './gameSync.js';

const DISCONNECT_GRACE_MS = 60_000;
// Opponent counts as present if they polled the game this recently.
const PRESENT_WITHIN_MS = 6_000;
// If the opponent never shows up at all, treat them as gone after this long.
const NEVER_JOINED_MS = 20_000;

/**
 * Presence + reactions for a game, built on the game poller's heartbeats.
 *
 * @param {string} gameId
 * @param {string} userId
 * @param {function} onOpponentDisconnect - called after grace period expires
 * @param {function} onOpponentReconnect  - called when opponent (re)connects
 * @param {function} onCountdown          - called each second with seconds remaining (optional)
 * @returns channel: { unsubscribe(), onReaction(cb), sendReaction(emoji) }
 */
export function setupPresence(gameId, userId, onOpponentDisconnect, onOpponentReconnect, onCountdown) {
  let disconnectTimer = null;
  let countdownInterval = null;
  let oppPresent = false;
  let lastOppReaction = null;
  const reactionListeners = new Set();

  function clearTimers() {
    clearTimeout(disconnectTimer);
    clearInterval(countdownInterval);
    disconnectTimer = null;
    countdownInterval = null;
  }

  function onJoin() {
    clearTimers();
    onOpponentReconnect();
  }

  function onLeave() {
    if (disconnectTimer) return;
    let remaining = Math.ceil(DISCONNECT_GRACE_MS / 1000);

    countdownInterval = setInterval(() => {
      remaining--;
      onCountdown?.(remaining);
      if (remaining <= 0) clearInterval(countdownInterval);
    }, 1000);

    disconnectTimer = setTimeout(() => {
      clearTimers();
      onOpponentDisconnect();
    }, DISCONNECT_GRACE_MS);
  }

  // Opponent never connected to this game at all
  let neverJoinedTimer = setTimeout(() => {
    neverJoinedTimer = null;
    if (!oppPresent) onLeave();
  }, NEVER_JOINED_MS);

  const sub = getPoller(gameId).on('poll', ({ game, opp_seen_ms }) => {
    const present = opp_seen_ms != null && opp_seen_ms < PRESENT_WITHIN_MS;
    if (present && !oppPresent) onJoin();
    if (!present && oppPresent) onLeave();
    oppPresent = present;

    const oppReaction = game.player0_id === userId ? game.reaction1 : game.reaction0;
    if (oppReaction && oppReaction !== lastOppReaction) {
      lastOppReaction = oppReaction;
      reactionListeners.forEach(cb => cb(oppReaction));
    }
  });

  return {
    unsubscribe() {
      clearTimers();
      clearTimeout(neverJoinedTimer);
      reactionListeners.clear();
      sub.unsubscribe();
    },
    /** Register a callback for the opponent's reactions: cb(emoji). */
    onReaction(cb) {
      reactionListeners.add(cb);
    },
    sendReaction(emoji) {
      sendGameReaction(gameId, emoji).catch(err => console.warn('sendReaction failed:', err));
    },
  };
}
