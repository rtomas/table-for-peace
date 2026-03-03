/**
 * Board layer: draws the static board onto an offscreen canvas.
 * Redrawn only on init and resize.
 */

import { triangleVertices } from '../utils/geometry.js';

// Colors
const COLOR_TRI_DARK   = '#8b1a1a';  // deep red triangles
const COLOR_TRI_LIGHT  = '#e8d5a3';  // cream triangles
const COLOR_BOARD_BG   = '#2c1a0a';  // dark mahogany
const COLOR_BAR        = '#1a0f07';  // very dark bar
const COLOR_BORDER     = '#8b6914';  // gold border
const COLOR_PATTERN    = 'rgba(200,134,10,0.08)'; // subtle gold pattern on bar

/**
 * Draw the static board to the given canvas context.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} layout - precomputed layout from computeLayout()
 */
export function drawBoard(ctx, layout) {
  const { w, h, barX, barW, triW, triH, padding } = layout;

  // Background
  ctx.fillStyle = COLOR_BOARD_BG;
  ctx.fillRect(0, 0, w, h);

  // Border
  ctx.strokeStyle = COLOR_BORDER;
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, w - 3, h - 3);

  // Bar
  ctx.fillStyle = COLOR_BAR;
  ctx.fillRect(barX, 0, barW, h);

  // Bar decorative pattern (simple geometric lines)
  drawBarPattern(ctx, barX, barW, h);

  // Draw 24 triangles
  for (let i = 0; i < 24; i++) {
    const tri = layout.triangles[i];
    drawTriangle(ctx, tri, i);
  }


  // Center line separator
  const midY = h / 2;
  ctx.strokeStyle = COLOR_BORDER;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.3;
  ctx.beginPath();
  ctx.moveTo(padding, midY);
  ctx.lineTo(barX, midY);
  ctx.moveTo(barX + barW, midY);
  ctx.lineTo(w - padding, midY);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawTriangle(ctx, tri, index) {
  const isDark = index % 2 === 0;
  ctx.beginPath();
  ctx.moveTo(tri.a.x, tri.a.y);
  ctx.lineTo(tri.b.x, tri.b.y);
  ctx.lineTo(tri.c.x, tri.c.y);
  ctx.closePath();
  ctx.fillStyle = isDark ? COLOR_TRI_DARK : COLOR_TRI_LIGHT;
  ctx.fill();

  // Subtle outline
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 0.5;
  ctx.stroke();
}

function drawBarPattern(ctx, barX, barW, h) {
  ctx.strokeStyle = COLOR_PATTERN;
  ctx.lineWidth = 1;
  const cx = barX + barW / 2;
  const segments = 8;
  const segH = h / segments;

  for (let s = 0; s < segments; s++) {
    const y0 = s * segH;
    const yMid = y0 + segH / 2;
    const y1 = y0 + segH;

    // Diamond pattern
    ctx.beginPath();
    ctx.moveTo(cx, y0 + 4);
    ctx.lineTo(barX + barW - 4, yMid);
    ctx.lineTo(cx, y1 - 4);
    ctx.lineTo(barX + 4, yMid);
    ctx.closePath();
    ctx.strokeStyle = COLOR_PATTERN;
    ctx.stroke();
  }
}

function drawPointNumbers(ctx, layout) {
  ctx.fillStyle = 'rgba(245,232,208,0.25)';
  ctx.font = `${Math.max(9, layout.triW * 0.28)}px Georgia`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < 24; i++) {
    const tri = layout.triangles[i];
    const tipY = tri.c.y;
    const baseY = tri.a.y;
    // Skip upper triangles (top half of board)
    if (tipY < baseY) continue;
    const label = String(i + 1);
    ctx.fillText(label, tri.cx, tipY + 10);
  }
}

// ─── Layout computation ───────────────────────────────────────────────────────

/**
 * Compute all layout coordinates for a given canvas size.
 * Returns a layout object used by all drawing and hit-detection code.
 */
export function computeLayout(w, h) {
  const padding = 4;
  const barW = Math.max(28, w * 0.07);
  const barX = (w - barW) / 2;

  // Available width for each half (6 triangles)
  const halfW = (w - barW) / 2 - padding * 2;
  const triW = halfW / 6;
  const triH = (h / 2) * 0.88; // triangles span 88% of half-height

  const triangles = [];

  // Points 13-24 are at the TOP (closer to player1's home)
  // Points 1-12 are at the BOTTOM (closer to player0's home)
  //
  // Visual layout (what player0 sees):
  //   Top row (left→right): points 13, 14, 15, 16, 17, 18 | bar | 19, 20, 21, 22, 23, 24
  //   Bottom row (left→right): points 12, 11, 10, 9, 8, 7 | bar | 6, 5, 4, 3, 2, 1
  //
  // Internally board[] is 0-indexed: board[0]=point1, board[23]=point24

  // Top triangles: indices 12-23 (points 13-24), tip points DOWN (toward center)
  // Bottom triangles: indices 11-0 (points 12-1), tip points UP (toward center)

  // Left half top (points 13-18, board idx 12-17), left to right
  for (let col = 0; col < 6; col++) {
    const ptIdx = 12 + col; // board index 12..17
    const cx = padding + col * triW + triW / 2;
    triangles[ptIdx] = makeTriangle(cx, 0, triH, triW, 'down');
  }

  // Right half top (points 19-24, board idx 18-23), left to right
  for (let col = 0; col < 6; col++) {
    const ptIdx = 18 + col; // board index 18..23
    const cx = barX + barW + padding + col * triW + triW / 2;
    triangles[ptIdx] = makeTriangle(cx, 0, triH, triW, 'down');
  }

  // Left half bottom (points 12-7, board idx 11-6), left to right
  for (let col = 0; col < 6; col++) {
    const ptIdx = 11 - col; // board index 11..6
    const cx = padding + col * triW + triW / 2;
    triangles[ptIdx] = makeTriangle(cx, h, h - triH, triW, 'up');
  }

  // Right half bottom (points 6-1, board idx 5-0), left to right
  for (let col = 0; col < 6; col++) {
    const ptIdx = 5 - col; // board index 5..0
    const cx = barX + barW + padding + col * triW + triW / 2;
    triangles[ptIdx] = makeTriangle(cx, h, h - triH, triW, 'up');
  }

  // Bar zones
  const barTopZone   = { x: barX, y: 0,      width: barW, height: h / 2 };
  const barBottomZone = { x: barX, y: h / 2,  width: barW, height: h / 2 };

  // Bear-off zones (outside the board — we'll draw them conceptually at the right edge)
  const bearOffW = padding + 2;
  const bearOff0Zone = { x: w - bearOffW, y: h / 2, width: bearOffW, height: h / 2 }; // player0
  const bearOff1Zone = { x: w - bearOffW, y: 0,      width: bearOffW, height: h / 2 }; // player1

  return {
    w, h, padding, barX, barW, triW, triH,
    triangles,
    barTopZone,
    barBottomZone,
    bearOff0Zone,
    bearOff1Zone,
  };
}

function makeTriangle(cx, baseY, tipY, width, dir) {
  const half = width / 2;
  const verts = triangleVertices(cx, baseY, tipY, width);
  return {
    cx,
    baseY, tipY,
    dir, // 'up' or 'down'
    ...verts,
    // checker stack direction: for 'down' triangles (top), checkers stack downward from base (top edge)
    // for 'up' triangles (bottom), checkers stack upward from base (bottom edge)
    stackDir: dir === 'down' ? 1 : -1,
    stackBaseY: baseY,
    width,
  };
}
