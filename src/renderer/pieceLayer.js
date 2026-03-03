/**
 * Piece layer: draws all 30 checkers + bar checkers + animation.
 */

import { lerp } from '../utils/geometry.js';

// ─── Peace image (loaded once) ────────────────────────────────────────────────

let peaceImage = null;

export function loadPeaceImage() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload  = () => { peaceImage = img; resolve(); };
    img.onerror = () => resolve(); // degrade gracefully if missing
    img.src = './assets/peace.png';
  });
}

const CHECKER_COLORS = [
  { fill: '#f5e8d0', stroke: '#8b6914', highlight: 'rgba(255,255,220,0.6)', isLight: true  }, // player0 (ivory)
  { fill: '#1a1a1a', stroke: '#666',    highlight: 'rgba(255,255,255,0.15)', isLight: false }, // player1 (dark)
];

const SELECTED_RING = '#e8a830';
const VALID_DEST_COLOR = 'rgba(100,200,100,0.55)';

/**
 * Draw all checkers.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} layout - from computeLayout
 * @param {object} gameState - { board, bar, borneOff }
 * @param {object} selection - { selectedIdx, validMoves } or null
 * @param {object|null} animation - { fromPos, toPos, progress } or null
 */
export function drawPieces(ctx, layout, gameState, selection, animation) {
  const { board, bar, borneOff } = gameState;
  const radius = getCheckerRadius(layout);

  // Draw board checkers
  for (let i = 0; i < 24; i++) {
    const count = board[i];
    if (count === 0) continue;
    const player = count > 0 ? 0 : 1;
    const num = Math.abs(count);
    drawStack(ctx, layout, i, player, num, radius, i === selection?.selectedIdx);
  }

  // Draw bar checkers
  for (let p = 0; p < 2; p++) {
    const count = bar[p];
    for (let s = 0; s < count; s++) {
      drawBarChecker(ctx, layout, p, s, radius);
    }
  }

  // Draw valid destination highlights ON TOP of checkers
  if (selection?.validMoves) {
    drawValidDestinations(ctx, layout, selection.validMoves, radius);
  }

  // Animation overlay (moving checker)
  if (animation) {
    const col = CHECKER_COLORS[animation.player];
    const pos = {
      x: lerp(animation.from.x, animation.to.x, animation.progress),
      y: lerp(animation.from.y, animation.to.y, animation.progress),
    };
    drawChecker(ctx, pos.x, pos.y, radius, col, false);
  }
}

function getCheckerRadius(layout) {
  return Math.min(layout.triW * 0.44, layout.h * 0.038);
}

function drawStack(ctx, layout, ptIdx, player, count, radius, isSelected) {
  const tri = layout.triangles[ptIdx];
  const maxVisible = 5;
  const showCount = Math.min(count, maxVisible);
  const compressed = count > maxVisible;

  for (let s = 0; s < showCount; s++) {
    const pos = checkerPosOnPoint(tri, s, radius);
    const selected = isSelected && s === 0; // highlight first for selected point
    drawChecker(ctx, pos.x, pos.y, radius, CHECKER_COLORS[player], selected);
  }

  // If stacked >5, show count badge
  if (compressed) {
    const pos = checkerPosOnPoint(tri, Math.min(showCount - 1, 4), radius);
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${Math.max(8, radius * 0.7)}px Georgia`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(count), pos.x, pos.y);
  }

  // Selection ring on top
  if (isSelected) {
    const pos = checkerPosOnPoint(tri, 0, radius);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radius + 2, 0, Math.PI * 2);
    ctx.strokeStyle = SELECTED_RING;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

function checkerPosOnPoint(tri, stackIndex, radius) {
  const gap = radius * 2.02;
  const offset = gap * stackIndex + radius;
  return {
    x: tri.cx,
    y: tri.stackDir === 1
      ? tri.stackBaseY + offset   // top triangle, stack down
      : tri.stackBaseY - offset,  // bottom triangle, stack up
  };
}

function drawBarChecker(ctx, layout, player, stackIndex, radius) {
  const { barX, barW, h } = layout;
  const cx = barX + barW / 2;
  const gap = radius * 2.1;
  // Player0 bar: bottom half; Player1 bar: top half
  const baseY = player === 0 ? h - radius - gap * 0 : radius + gap * 0;
  const dir = player === 0 ? -1 : 1;
  const y = baseY + dir * gap * stackIndex;
  drawChecker(ctx, cx, y, radius, CHECKER_COLORS[player], false);
}

function drawChecker(ctx, cx, cy, radius, colors, selected) {
  // Shadow
  ctx.shadowColor = 'rgba(0,0,0,0.4)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;

  // Fill
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = colors.fill;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Border
  ctx.strokeStyle = colors.stroke;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Highlight (gloss)
  const grad = ctx.createRadialGradient(cx - radius * 0.3, cy - radius * 0.3, 0, cx, cy, radius);
  grad.addColorStop(0, colors.highlight);
  grad.addColorStop(1, 'transparent');
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner ring detail
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.7, 0, Math.PI * 2);
  ctx.strokeStyle = colors.stroke;
  ctx.lineWidth = 0.8;
  ctx.globalAlpha = 0.35;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Peace symbol
  if (peaceImage) {
    drawPeaceSymbol(ctx, cx, cy, radius, colors.isLight);
  }
}

/**
 * Draw peace symbol centred on a checker.
 * Light checkers: multiply blend → dark symbol on ivory.
 * Dark checkers:  invert filter + screen blend → white symbol on dark.
 */
function drawPeaceSymbol(ctx, cx, cy, radius, isLight) {
  const size = radius * 1.4;
  const x = cx - size / 2;
  const y = cy - size / 2;

  ctx.save();

  // Clip to checker circle so the image stays inside
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.82, 0, Math.PI * 2);
  ctx.clip();

  if (isLight) {
    // Black-on-white image multiplied onto ivory → dark symbol
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.85;
    ctx.drawImage(peaceImage, x, y, size, size);
  } else {
    // Invert the image so symbol becomes white, then screen onto dark checker
    ctx.filter = 'invert(1)';
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.8;
    ctx.drawImage(peaceImage, x, y, size, size);
    ctx.filter = 'none';
  }

  ctx.restore();
}

function drawValidDestinations(ctx, layout, validMoves, radius) {
  const destinations = new Set(validMoves.map(m => m.to));

  for (const to of destinations) {
    if (to === -1) {
      // Bear off zone
      drawBearOffHighlight(ctx, layout, radius);
    } else {
      const tri = layout.triangles[to];
      ctx.beginPath();
      ctx.arc(tri.cx, tri.stackBaseY + (tri.stackDir === 1 ? 1 : -1) * radius, radius * 0.7, 0, Math.PI * 2);
      ctx.fillStyle = VALID_DEST_COLOR;
      ctx.fill();
    }
  }
}

function drawBearOffHighlight(ctx, layout, radius) {
  const { w, h } = layout;
  ctx.fillStyle = VALID_DEST_COLOR;
  ctx.fillRect(w - radius * 2 - 4, 0, radius * 2 + 4, h);
}

/**
 * Get the canvas position of the top checker on a given point (for animation start/end).
 */
export function getTopCheckerPos(layout, ptIdx, count, player) {
  if (ptIdx === -1) {
    // From bar
    const { barX, barW, h } = layout;
    const radius = getCheckerRadius(layout);
    const gap = radius * 2.1;
    const baseY = player === 0 ? h - radius : radius;
    const dir = player === 0 ? -1 : 1;
    const idx = Math.max(0, count - 1);
    return { x: barX + barW / 2, y: baseY + dir * gap * idx };
  }

  const tri = layout.triangles[ptIdx];
  const radius = getCheckerRadius(layout);
  const stackIndex = Math.max(0, Math.min(count - 1, 4));
  return checkerPosOnPoint(tri, stackIndex, radius);
}

/**
 * Get the canvas position for a bear-off destination.
 */
export function getBearOffPos(layout, player) {
  const { w, h } = layout;
  const radius = getCheckerRadius(layout);
  return {
    x: w - radius,
    y: player === 0 ? h * 0.75 : h * 0.25,
  };
}
