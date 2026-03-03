/**
 * Screen management: show/hide named screens.
 * Screen IDs: 'landing', 'setup', 'matchmaking', 'game', 'result'
 */

const screens = {};

export function initScreens() {
  for (const el of document.querySelectorAll('.screen')) {
    const id = el.id.replace('screen-', '');
    screens[id] = el;
  }
}

export function showScreen(name) {
  for (const [id, el] of Object.entries(screens)) {
    el.classList.toggle('active', id === name);
  }
}

export function getScreen(name) {
  return screens[name];
}
