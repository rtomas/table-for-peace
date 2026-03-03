/**
 * UI layer: draws dice, turn indicator, status text on the canvas.
 */

const DIE_COLOR = '#f5e8d0';
const DIE_DOT   = '#1a0f07';
const DIE_USED  = 'rgba(245,232,208,0.25)';

// Dot positions for each die face (normalized 0..1 in a unit square)
const DIE_DOTS = [
  [],                                                              // 0 (unused)
  [[0.5, 0.5]],                                                   // 1
  [[0.25, 0.25], [0.75, 0.75]],                                   // 2
  [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],                       // 3
  [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]],      // 4
  [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]], // 5
  [[0.25, 0.25], [0.75, 0.25], [0.25, 0.5], [0.75, 0.5], [0.25, 0.75], [0.75, 0.75]], // 6
];

/**
 * Draw dice and turn indicator.
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} layout
 * @param {object} uiState - { dice, movesLeft, currentPlayer, myPlayer, phase }
 */
export function drawUI(ctx, layout, uiState) {
  const { w, h } = layout;
  const { dice, movesLeft, currentPlayer, myPlayer, phase } = uiState;

  if (!dice || phase === 'rolling') {
    // Show "tap to roll" hint
    if (phase === 'rolling' && currentPlayer === myPlayer) {
      drawRollPrompt(ctx, layout);
    }
    return;
  }

  // Draw dice
  const dieSize = Math.min(40, layout.triW * 0.65);
  const spacing = dieSize * 1.3;
  const cx = w / 2;
  const y = h / 2;

  // Determine which dice are "used" (removed from movesLeft)
  const used = getDiceUsedState(dice, movesLeft);

  for (let i = 0; i < dice.length; i++) {
    const x = cx + (i - (dice.length - 1) / 2) * spacing;
    drawDie(ctx, x, y, dieSize, dice[i], used[i]);
  }
}

function getDiceUsedState(dice, movesLeft) {
  // Mark dice as used if they've been consumed from movesLeft
  const remaining = [...(movesLeft || [])];
  return dice.map(d => {
    const idx = remaining.indexOf(d);
    if (idx !== -1) {
      remaining.splice(idx, 1);
      return false; // not yet used
    }
    return true; // used
  });
}

function drawDie(ctx, cx, cy, size, value, used) {
  const r = size * 0.15; // corner radius
  const half = size / 2;

  ctx.save();
  ctx.translate(cx, cy);

  // Shadow
  if (!used) {
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
  }

  // Body
  roundRect(ctx, -half, -half, size, size, r);
  ctx.fillStyle = used ? DIE_USED : DIE_COLOR;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  // Border
  ctx.strokeStyle = used ? 'rgba(139,105,20,0.3)' : '#8b6914';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Dots
  if (!used && value >= 1 && value <= 6) {
    const dots = DIE_DOTS[value];
    ctx.fillStyle = DIE_DOT;
    const dotR = size * 0.09;
    for (const [nx, ny] of dots) {
      ctx.beginPath();
      ctx.arc(
        -half + nx * size,
        -half + ny * size,
        dotR, 0, Math.PI * 2
      );
      ctx.fill();
    }
  }

  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRollPrompt(ctx, layout) {
  const { w, h } = layout;
  ctx.save();
  ctx.font = `${Math.min(18, layout.triW * 0.35)}px Georgia`;
  ctx.fillStyle = 'rgba(232,168,48,0.8)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Tap to roll / اضغط للرمي', w / 2, h / 2);
  ctx.restore();
}
