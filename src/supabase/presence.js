import { getSupabase } from './client.js';

const DISCONNECT_GRACE_MS = 60_000;

/**
 * Set up Realtime Presence for a game.
 *
 * @param {string} gameId
 * @param {string} userId
 * @param {function} onOpponentDisconnect - called after grace period expires
 * @param {function} onOpponentReconnect  - called when opponent reconnects
 * @param {function} onCountdown          - called each second with seconds remaining (optional)
 * @returns channel (call channel.unsubscribe() on game end)
 */
export function setupPresence(gameId, userId, onOpponentDisconnect, onOpponentReconnect, onCountdown) {
  const supabase = getSupabase();

  const channel = supabase.channel(`game-presence:${gameId}`, {
    config: { presence: { key: userId } },
  });

  let disconnectTimer = null;
  let countdownInterval = null;

  function clearTimers() {
    clearTimeout(disconnectTimer);
    clearInterval(countdownInterval);
    disconnectTimer = null;
    countdownInterval = null;
  }

  channel
    .on('presence', { event: 'join' }, ({ key }) => {
      if (key !== userId) {
        clearTimers();
        onOpponentReconnect();
      }
    })
    .on('presence', { event: 'leave' }, ({ key }) => {
      if (key !== userId && !disconnectTimer) {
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
    })
    .subscribe(async (status) => {
      if (status === 'SUBSCRIBED') {
        await channel.track({ userId, connected: true, ts: Date.now() });
      }
    });

  return channel;
}
