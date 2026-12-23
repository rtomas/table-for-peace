import { api } from './api.js';

const LOBBY_POLL_MS = 1500;

/**
 * Attempt to claim a match. Re-calling this while waiting keeps us alive in
 * the lobby and picks up a match made by another player.
 *
 * @returns {object|null} { game_id, player_role, opp_country, opp_name } or null if waiting
 */
export async function claimMatch(userId, country, name, anyCountry = false) {
  const { match } = await api('/api/lobby', {
    method: 'POST',
    body: { country, name, anyCountry },
  });
  return match;
}

/**
 * Remove self from lobby.
 */
export async function leaveLobby(userId) {
  await api('/api/lobby', { method: 'DELETE', keepalive: true }).catch(err => {
    console.warn('leaveLobby failed:', err);
  });
}

/**
 * Full matchmaking flow: poll the lobby until matched or cancelled.
 *
 * @param {object} params - { userId, country, name, onWaiting, onMatch }
 * @returns {{ cancel: function }}
 */
export function startMatchmaking({ userId, country, name, onWaiting, onMatch }) {
  let cancelled = false;
  let timer = null;
  let notifiedWaiting = false;

  async function attempt() {
    if (cancelled) return;

    try {
      const match = await claimMatch(userId, country, name, true);

      if (match) {
        if (cancelled) {
          // We claimed someone after the user cancelled — release them.
          api('/api/game', { method: 'POST', body: { id: match.game_id, action: 'abandon' } })
            .catch(() => {});
          return;
        }
        cancelled = true;
        onMatch(match);
        return;
      }

      if (!notifiedWaiting) {
        notifiedWaiting = true;
        onWaiting?.();
      }
    } catch (err) {
      console.error('Matchmaking error:', err);
    }

    if (!cancelled) timer = setTimeout(attempt, LOBBY_POLL_MS);
  }

  attempt();

  return {
    cancel() {
      if (cancelled) return;
      cancelled = true;
      clearTimeout(timer);
      leaveLobby(userId);
    },
  };
}
