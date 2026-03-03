/**
 * Hit detection: maps (x,y) canvas coordinates to game zones.
 * Returns: { type: 'point'|'bar'|'bearoff'|'dice'|'none', index?: number, player?: number }
 */

import { pointInTriangle } from '../utils/geometry.js';

/**
 * @param {number} x - canvas x
 * @param {number} y - canvas y
 * @param {object} layout - from computeLayout
 * @returns {object} hit result
 */
export function hitTest(x, y, layout) {
  const { triangles, barTopZone, barBottomZone, bearOff0Zone, bearOff1Zone, w, h } = layout;

  // Bar zones
  if (inRect(x, y, barTopZone)) {
    return { type: 'bar', player: 1 };
  }
  if (inRect(x, y, barBottomZone)) {
    return { type: 'bar', player: 0 };
  }

  // Bear-off zones
  if (inRect(x, y, bearOff0Zone)) {
    return { type: 'bearoff', player: 0 };
  }
  if (inRect(x, y, bearOff1Zone)) {
    return { type: 'bearoff', player: 1 };
  }

  // Triangle points (more forgiving: use bounding box first, then exact test)
  for (let i = 0; i < 24; i++) {
    const tri = triangles[i];
    if (pointInTriBounds(x, y, tri)) {
      if (pointInTriangle({ x, y }, tri.a, tri.b, tri.c)) {
        return { type: 'point', index: i };
      }
      // Fallback: within bounding box even if not exactly in triangle (generous hit)
      if (inTriBBox(x, y, tri)) {
        return { type: 'point', index: i };
      }
    }
  }

  // Dice area (center strip)
  const diceZone = {
    x: layout.barX - layout.triW * 2,
    y: layout.h * 0.35,
    width: layout.barW + layout.triW * 4,
    height: layout.h * 0.3,
  };
  if (inRect(x, y, diceZone)) {
    return { type: 'dice' };
  }

  return { type: 'none' };
}

function inRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.width
      && y >= rect.y && y <= rect.y + rect.height;
}

function pointInTriBounds(x, y, tri) {
  const minX = Math.min(tri.a.x, tri.b.x, tri.c.x) - 4;
  const maxX = Math.max(tri.a.x, tri.b.x, tri.c.x) + 4;
  const minY = Math.min(tri.a.y, tri.b.y, tri.c.y) - 4;
  const maxY = Math.max(tri.a.y, tri.b.y, tri.c.y) + 4;
  return x >= minX && x <= maxX && y >= minY && y <= maxY;
}

function inTriBBox(x, y, tri) {
  const margin = tri.width * 0.15;
  const minX = tri.cx - tri.width / 2 + margin;
  const maxX = tri.cx + tri.width / 2 - margin;
  const minY = Math.min(tri.baseY, tri.tipY);
  const maxY = Math.max(tri.baseY, tri.tipY);
  return x >= minX && x <= maxX && y >= minY && y <= maxY;
}

/**
 * Convert DOM event coordinates to canvas coordinates.
 * @param {MouseEvent|Touch} event
 * @param {HTMLCanvasElement} canvas
 */
export function eventToCanvas(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const clientX = event.clientX ?? event.touches?.[0]?.clientX ?? event.changedTouches?.[0]?.clientX;
  const clientY = event.clientY ?? event.touches?.[0]?.clientY ?? event.changedTouches?.[0]?.clientY;
  return {
    x: (clientX - rect.left) * scaleX,
    y: (clientY - rect.top) * scaleY,
  };
}
