/**
 * Geometry utilities for backgammon board rendering and hit detection.
 */

/**
 * Point-in-triangle test (barycentric coordinates).
 * p: {x, y}, a/b/c: triangle vertices {x, y}
 */
export function pointInTriangle(p, a, b, c) {
  const d1 = sign(p, a, b);
  const d2 = sign(p, b, c);
  const d3 = sign(p, c, a);
  const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
  const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
  return !(hasNeg && hasPos);
}

function sign(p1, p2, p3) {
  return (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);
}

/**
 * Calculate vertices of a backgammon triangle (point/pip).
 *
 * @param {number} cx - center x of the triangle base
 * @param {number} baseY - y coordinate of the triangle base
 * @param {number} tipY  - y coordinate of the triangle tip
 * @param {number} width - width of the triangle base
 * @returns {{a, b, c}} three vertices
 */
export function triangleVertices(cx, baseY, tipY, width) {
  const half = width / 2;
  return {
    a: { x: cx - half, y: baseY },
    b: { x: cx + half, y: baseY },
    c: { x: cx, y: tipY },
  };
}

/**
 * Checker position on a point (stacked).
 * Returns {x, y} center of checker at given stack index.
 *
 * @param {number} cx - center x of the point
 * @param {number} baseY - base y of the triangle
 * @param {number} dir - +1 for top half (pointing down), -1 for bottom (pointing up)
 * @param {number} stackIndex - 0-based index (0 = first checker closest to edge)
 * @param {number} radius - checker radius
 */
export function checkerPosition(cx, baseY, dir, stackIndex, radius) {
  const offset = radius * 2 * stackIndex + radius;
  return {
    x: cx,
    y: baseY + dir * offset,
  };
}

/**
 * Clamp a value between min and max.
 */
export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Linear interpolation.
 */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
