import { api } from './api.js';

/**
 * Game sync over HTTP polling (Neon has no realtime).
 *
 * One GamePoller per game polls GET /api/game about once a second and fans
 * the result out to listeners:
 *   - 'state' — game_state row, when its version changes (opponent moved)
 *   - 'game'  — games row, when its status changes (complete / abandoned)
 *   - 'poll'  — every poll result (used by presence + reactions)
 * The poll also acts as our presence heartbeat on the server.
 */

const POLL_MS = 1000;
const pollers = new Map();

class GamePoller {
  constructor(gameId) {
    this.gameId = gameId;
    this.listeners = { state: new Set(), game: new Set(), poll: new Set() };
    this.version = -1;          // last game_state version we've applied/emitted
    this.status = null;         // last games.status we've seen
    this.pendingCommits = 0;    // our own writes in flight
    this.commitChain = Promise.resolve();
    this.timer = null;
    this.running = false;
  }

  on(kind, cb) {
    this.listeners[kind].add(cb);
    this.start();
    return {
      unsubscribe: () => {
        this.listeners[kind].delete(cb);
        if (Object.values(this.listeners).every(s => s.size === 0)) this.stop();
      },
    };
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.timer = setTimeout(() => this.tick(), 0);
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
    pollers.delete(this.gameId);
  }

  async tick() {
    try {
      const snapshot = await api(`/api/game?id=${encodeURIComponent(this.gameId)}`);
      if (this.running) this.handle(snapshot);
    } catch (err) {
      console.warn('Game poll failed:', err);
    }
    if (this.running) this.timer = setTimeout(() => this.tick(), POLL_MS);
  }

  /** Record a snapshot without emitting (initial fetch). */
  seed({ game, state }) {
    if (state && state.version > this.version) this.version = state.version;
    if (game && this.status === null) this.status = game.status;
  }

  handle(snapshot) {
    const { game, state } = snapshot;

    // Skip state while our own commit is in flight: the poll may echo our
    // write (or predate it) and would clobber local moves.
    if (state && this.pendingCommits === 0 && state.version > this.version) {
      this.version = state.version;
      this.listeners.state.forEach(cb => cb(state));
    }

    if (game && game.status !== this.status) {
      this.status = game.status;
      this.listeners.game.forEach(cb => cb(game));
    }

    this.listeners.poll.forEach(cb => cb(snapshot));
  }

  commit(state) {
    this.pendingCommits++;
    // Serialize writes so they reach the server in order.
    const p = this.commitChain.then(async () => {
      const { version } = await api('/api/game', {
        method: 'POST',
        body: { id: this.gameId, action: 'move', state },
      });
      if (version > this.version) this.version = version;
    });
    this.commitChain = p.catch(() => {});
    return p.finally(() => { this.pendingCommits--; });
  }
}

export function getPoller(gameId) {
  let p = pollers.get(gameId);
  if (!p) {
    p = new GamePoller(gameId);
    pollers.set(gameId, p);
  }
  return p;
}

// Dedupe the parallel fetchGame + fetchGameState calls into one request.
const inflightSnapshots = new Map();

function fetchSnapshot(gameId) {
  let p = inflightSnapshots.get(gameId);
  if (!p) {
    p = api(`/api/game?id=${encodeURIComponent(gameId)}`)
      .then(snapshot => {
        getPoller(gameId).seed(snapshot);
        return snapshot;
      })
      .finally(() => inflightSnapshots.delete(gameId));
    inflightSnapshots.set(gameId, p);
  }
  return p;
}

/**
 * Subscribe to opponent's moves.
 * @returns {{ unsubscribe: function }}
 */
export function subscribeToGameState(gameId, onStateChange) {
  return getPoller(gameId).on('state', onStateChange);
}

/**
 * Subscribe to game metadata changes (status, winner).
 * @returns {{ unsubscribe: function }}
 */
export function subscribeToGame(gameId, onGameChange) {
  return getPoller(gameId).on('game', onGameChange);
}

/**
 * Commit a move (update game_state).
 * The server only accepts it from the player whose turn it is.
 */
export async function commitMove(gameId, newState) {
  await getPoller(gameId).commit(newState);
}

/**
 * Fetch the current game state.
 */
export async function fetchGameState(gameId) {
  const { state } = await fetchSnapshot(gameId);
  return state;
}

/**
 * Fetch game metadata.
 */
export async function fetchGame(gameId) {
  const { game } = await fetchSnapshot(gameId);
  return game;
}

/**
 * Mark game as abandoned.
 */
export async function abandonGame(gameId) {
  const poller = pollers.get(gameId);
  if (poller) poller.status = 'abandoned'; // we already know; don't echo it back
  await api('/api/game', { method: 'POST', body: { id: gameId, action: 'abandon' } })
    .catch(err => console.error('abandonGame failed:', err));
}

/**
 * Mark game as complete with a winner.
 */
export async function completeGame(gameId, winnerIndex) {
  const poller = pollers.get(gameId);
  if (poller) poller.status = 'complete';
  await api('/api/game', { method: 'POST', body: { id: gameId, action: 'complete', winner: winnerIndex } })
    .catch(err => console.error('completeGame failed:', err));
}

/**
 * Send this player's peace reaction.
 */
export async function sendGameReaction(gameId, emoji) {
  await api('/api/game', { method: 'POST', body: { id: gameId, action: 'react', emoji } });
}
