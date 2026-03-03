import { getSupabase } from './client.js';

/**
 * Subscribe to opponent's moves via Postgres Changes.
 *
 * @param {string} gameId
 * @param {function} onStateChange - called with new game_state row
 * @returns channel
 */
export function subscribeToGameState(gameId, onStateChange) {
  const supabase = getSupabase();

  return supabase
    .channel(`game-state:${gameId}`)
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'game_state',
      filter: `game_id=eq.${gameId}`,
    }, ({ new: newState }) => onStateChange(newState))
    .subscribe();
}

/**
 * Subscribe to game metadata changes (status, winner).
 */
export function subscribeToGame(gameId, onGameChange) {
  const supabase = getSupabase();

  return supabase
    .channel(`game-meta:${gameId}`)
    .on('postgres_changes', {
      event: 'UPDATE',
      schema: 'public',
      table: 'games',
      filter: `id=eq.${gameId}`,
    }, ({ new: row }) => onGameChange(row))
    .subscribe();
}

/**
 * Commit a move (update game_state).
 * Only the active player's RLS policy allows this.
 */
export async function commitMove(gameId, newState) {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('game_state')
    .update(newState)
    .eq('game_id', gameId);
  if (error) throw error;
}

/**
 * Fetch the current game state.
 */
export async function fetchGameState(gameId) {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('game_state')
    .select('*')
    .eq('game_id', gameId)
    .single();
  if (error) throw error;
  return data;
}

/**
 * Fetch game metadata.
 */
export async function fetchGame(gameId) {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('id', gameId)
    .single();
  if (error) throw error;
  return data;
}

/**
 * Mark game as abandoned.
 */
export async function abandonGame(gameId) {
  const supabase = getSupabase();
  await supabase
    .from('games')
    .update({ status: 'abandoned', ended_at: new Date().toISOString() })
    .eq('id', gameId);
}

/**
 * Mark game as complete with a winner.
 */
export async function completeGame(gameId, winnerIndex) {
  const supabase = getSupabase();
  await supabase
    .from('games')
    .update({ status: 'complete', winner: winnerIndex, ended_at: new Date().toISOString() })
    .eq('id', gameId);
}
