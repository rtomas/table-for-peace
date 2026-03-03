import { getSupabase } from './client.js';

const MATCH_TIMEOUT_MS = 60_000;

/**
 * Attempt to claim a match via the RPC function.
 *
 * @param {string} userId
 * @param {string} country - ISO 3166-1 alpha-2
 * @param {string} name
 * @param {boolean} anyCountry - if true, ignores country constraint
 * @returns {object|null} - match info if found, null if waiting
 */
export async function claimMatch(userId, country, name, anyCountry = false) {
  const supabase = getSupabase();
  const rpcName = anyCountry ? 'claim_lobby_match_any' : 'claim_lobby_match';

  const { data, error } = await supabase.rpc(rpcName, {
    p_user_id: userId,
    p_country: country,
    p_name: name,
  });

  if (error) throw error;
  if (!data || data.length === 0) return null;

  return data[0]; // { game_id, player_role, opp_country, opp_name }
}

/**
 * Subscribe to game creation for this user (as player1).
 * Calls onMatch when a game row appears with player1_id = userId.
 *
 * @param {string} userId
 * @param {function} onMatch - called with game row
 * @returns channel (call .unsubscribe() to cancel)
 */
export function subscribeToLobbyMatch(userId, onMatch) {
  const supabase = getSupabase();

  return supabase
    .channel(`lobby-match:${userId}`)
    .on('postgres_changes', {
      event: 'INSERT',
      schema: 'public',
      table: 'games',
      filter: `player1_id=eq.${userId}`,
    }, ({ new: row }) => {
      onMatch({
        game_id:     row.id,
        player_role: 1,
        opp_country: row.country0,
        opp_name:    row.name0,
      });
    })
    .subscribe();
}

/**
 * Remove self from lobby.
 */
export async function leaveLobby(userId) {
  const supabase = getSupabase();
  await supabase.from('lobby').delete().eq('user_id', userId);
}

/**
 * Full matchmaking flow with timeout.
 *
 * @param {object} params - { userId, country, name, onWaiting, onPlayAnyone, onMatch }
 * @returns {function} cancel function
 */
export function startMatchmaking({ userId, country, name, onWaiting, onPlayAnyone, onMatch }) {
  let cancelled = false;
  let lobbyChannel = null;
  let timeoutId = null;
  let playAnyoneTimeoutId = null;

  async function attempt(anyCountry) {
    if (cancelled) return;

    try {
      const match = await claimMatch(userId, country, name, anyCountry);

      if (match) {
        onMatch(match);
        return;
      }

      // Waiting — subscribe for opponent to find us
      if (lobbyChannel) lobbyChannel.unsubscribe();
      lobbyChannel = subscribeToLobbyMatch(userId, (match) => {
        if (cancelled) return;
        cleanup();
        onMatch(match);
      });

      onWaiting?.();

      // After 60s, offer "play anyone"
      if (!anyCountry) {
        playAnyoneTimeoutId = setTimeout(() => {
          if (!cancelled) onPlayAnyone?.();
        }, MATCH_TIMEOUT_MS);
      }

    } catch (err) {
      console.error('Matchmaking error:', err);
    }
  }

  function cleanup() {
    cancelled = true;
    clearTimeout(timeoutId);
    clearTimeout(playAnyoneTimeoutId);
    if (lobbyChannel) {
      lobbyChannel.unsubscribe();
      lobbyChannel = null;
    }
  }

  attempt(false);

  return {
    cancel: cleanup,
    playAnyone: () => {
      if (lobbyChannel) { lobbyChannel.unsubscribe(); lobbyChannel = null; }
      attempt(true);
    },
  };
}
