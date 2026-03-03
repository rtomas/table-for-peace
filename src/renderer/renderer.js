/**
 * Canvas orchestration: manages the 3-layer draw loop.
 *
 * Layers:
 *  1. Board (offscreen, redrawn on resize only)
 *  2. Pieces (per frame)
 *  3. UI (per frame)
 */

import { computeLayout, drawBoard } from './boardLayer.js';
import { drawPieces, getTopCheckerPos, getBearOffPos, loadPeaceImage } from './pieceLayer.js';
import { drawUI } from './uiLayer.js';
import { hitTest, eventToCanvas } from './hitDetection.js';

export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {function} onInput - called with hit result when user taps/clicks
   */
  constructor(canvas, onInput) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onInput = onInput;

    // Offscreen board canvas
    this.boardCanvas = document.createElement('canvas');
    this.boardCtx = this.boardCanvas.getContext('2d');

    this.layout = null;
    this.gameState = null;
    this.uiState = null;
    this.selection = null;
    this.animation = null;

    this._rafId = null;
    this._bound_resize = this._onResize.bind(this);
    this._bound_click = this._onClick.bind(this);
    this._bound_touch = this._onTouch.bind(this);

    window.addEventListener('resize', this._bound_resize);
    canvas.addEventListener('click', this._bound_click);
    canvas.addEventListener('touchend', this._bound_touch, { passive: false });

    this._onResize();
    loadPeaceImage(); // non-blocking; symbol appears once loaded
    this._startLoop();
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  setState(gameState, uiState, selection = null) {
    this.gameState = gameState;
    this.uiState = uiState;
    this.selection = selection;
  }

  /**
   * Animate a checker moving from one position to another.
   * @param {number} fromPtIdx  - source point index (-1 = bar)
   * @param {number} toPtIdx    - dest point index (-1 = bear off)
   * @param {number} player
   * @param {number} fromCount  - stack count at source before move
   * @param {number} toCount    - stack count at dest before move
   * @returns {Promise} resolves when animation completes
   */
  animateMove(fromPtIdx, toPtIdx, player, fromCount, toCount) {
    return new Promise(resolve => {
      const from = fromPtIdx === -1
        ? { x: this.layout.barX + this.layout.barW / 2, y: this.layout.h / 2 }
        : getTopCheckerPos(this.layout, fromPtIdx, fromCount, player);

      const to = toPtIdx === -1
        ? getBearOffPos(this.layout, player)
        : getTopCheckerPos(this.layout, toPtIdx, toCount + 1, player);

      const start = performance.now();
      const duration = 250; // ms

      const anim = () => {
        const elapsed = performance.now() - start;
        this.animation = { from, to, player, progress: Math.min(elapsed / duration, 1) };
        if (elapsed < duration) {
          requestAnimationFrame(anim);
        } else {
          this.animation = null;
          resolve();
        }
      };
      requestAnimationFrame(anim);
    });
  }

  destroy() {
    if (this._rafId) cancelAnimationFrame(this._rafId);
    window.removeEventListener('resize', this._bound_resize);
    this.canvas.removeEventListener('click', this._bound_click);
    this.canvas.removeEventListener('touchend', this._bound_touch);
  }

  // ── Private ─────────────────────────────────────────────────────────────────

  _onResize() {
    const wrapper = this.canvas.parentElement;
    const w = wrapper.clientWidth;
    const h = wrapper.clientHeight;

    this.canvas.width  = w;
    this.canvas.height = h;
    this.boardCanvas.width  = w;
    this.boardCanvas.height = h;

    this.layout = computeLayout(w, h);
    drawBoard(this.boardCtx, this.layout);
  }

  _startLoop() {
    const frame = () => {
      this._draw();
      this._rafId = requestAnimationFrame(frame);
    };
    this._rafId = requestAnimationFrame(frame);
  }

  _draw() {
    if (!this.layout || !this.gameState) return;
    const { ctx, canvas, layout } = this;

    // Layer 1: board (blit from offscreen)
    ctx.drawImage(this.boardCanvas, 0, 0);

    // Layer 2: pieces
    drawPieces(ctx, layout, this.gameState, this.selection, this.animation);

    // Layer 3: UI
    if (this.uiState) {
      drawUI(ctx, layout, this.uiState);
    }
  }

  _onClick(e) {
    if (!this.layout) return;
    const pos = eventToCanvas(e, this.canvas);
    const hit = hitTest(pos.x, pos.y, this.layout);
    this.onInput(hit);
  }

  _onTouch(e) {
    if (!this.layout) return;
    e.preventDefault();
    const touch = e.changedTouches[0];
    const pos = eventToCanvas(touch, this.canvas);
    const hit = hitTest(pos.x, pos.y, this.layout);
    this.onInput(hit);
  }
}
