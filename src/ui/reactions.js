/**
 * Emoji reactions via Supabase Realtime Broadcast.
 * Reactions are ephemeral — never written to the database.
 *
 * Peace mechanic: when both players have sent a reaction, the game ends
 * peacefully. Each player's chosen icon appears large on their side of the
 * screen. When both are committed, onBothPeace(myEmoji, oppEmoji) fires.
 */

const REACTION_COOLDOWN_MS = 800;
let lastSent = 0;

let myPeaceEmoji   = null;
let oppPeaceEmoji  = null;
let onBothPeaceCb  = null;

// ─── Peace icon elements ──────────────────────────────────────────────────────

function setPeaceIcon(emoji, isMine) {
  const el = document.getElementById(isMine ? 'peace-icon-mine' : 'peace-icon-opp');
  if (!el) return;
  el.textContent = emoji;
  el.classList.add('visible');
}

function checkBothPeace() {
  if (myPeaceEmoji && oppPeaceEmoji && onBothPeaceCb) {
    onBothPeaceCb(myPeaceEmoji, oppPeaceEmoji);
  }
}

export function resetPeaceState() {
  myPeaceEmoji  = null;
  oppPeaceEmoji = null;
  onBothPeaceCb = null;
  for (const id of ['peace-icon-mine', 'peace-icon-opp']) {
    const el = document.getElementById(id);
    if (el) { el.textContent = ''; el.classList.remove('visible'); }
  }
  document.querySelectorAll('.reaction-btn').forEach(b => {
    b.classList.remove('committed', 'bot-selected');
  });
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Attach broadcast listener for reactions.
 * @param {object} channel - Supabase Realtime channel
 * @param {number} myPlayerIndex
 * @param {function} onBothPeace - called with (myEmoji, oppEmoji) when both committed
 */
export function setupReactions(channel, myPlayerIndex, onBothPeace) {
  onBothPeaceCb = onBothPeace ?? null;
  if (!channel) return;

  channel.on('broadcast', { event: 'reaction' }, ({ payload }) => {
    if (payload.from !== myPlayerIndex) {
      oppPeaceEmoji = payload.emoji;
      setPeaceIcon(payload.emoji, false);
      checkBothPeace();
    }
  });
}

/**
 * Send a reaction emoji via broadcast.
 */
export function sendReaction(channel, emoji, myPlayerIndex) {
  const now = Date.now();
  if (now - lastSent < REACTION_COOLDOWN_MS) return;
  lastSent = now;

  myPeaceEmoji = emoji;
  setPeaceIcon(emoji, true);

  channel?.send({
    type: 'broadcast',
    event: 'reaction',
    payload: { emoji, from: myPlayerIndex },
  });

  checkBothPeace();
}

/**
 * Simulate the bot selecting an emoji — sets opponent peace icon
 * and highlights the matching button in the reaction bar.
 */
export function triggerBotReaction(emoji) {
  oppPeaceEmoji = emoji;
  setPeaceIcon(emoji, false);

  // Highlight the matching button in the bar as bot-selected
  document.querySelectorAll('.reaction-btn').forEach(b => {
    b.classList.toggle('bot-selected', b.dataset.emoji === emoji);
  });

  checkBothPeace();
}

/**
 * Wire up the reaction bar buttons.
 */
export function initReactionBar(bar, onReaction) {
  bar.addEventListener('click', e => {
    const btn = e.target.closest('.reaction-btn');
    if (btn) {
      // Mark this button as the committed choice (can change, can't unselect)
      bar.querySelectorAll('.reaction-btn').forEach(b => b.classList.remove('committed'));
      btn.classList.add('committed');
      onReaction(btn.dataset.emoji);
      if (navigator.vibrate) navigator.vibrate(30);
    }
  });
}
