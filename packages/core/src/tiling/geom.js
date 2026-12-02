// Plane isometries for the tiling engine, as SVG matrices [a, b, c, d, e, f]:
// (x, y) -> (a x + c y + e, b x + d y + f). Coordinates are y-down, like SVG and canvas.

export const IDENTITY = Object.freeze([1, 0, 0, 1, 0, 0]);

/** m ∘ n: apply n first, then m. */
export const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** The point m(x, y). */
export const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export const det = m => m[0] * m[3] - m[1] * m[2];

export function inv(m) {
  const k = det(m), a = m[3] / k, b = -m[1] / k, c = -m[2] / k, d = m[0] / k;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
}

export const translate = (x, y) => [1, 0, 0, 1, x, y];
export const rotate = deg => { const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; };
export const scale = k => [k, 0, 0, k, 0, 0];

/**
 * The isometry taking segment p0→p1 onto q0→q1 (both the same length): a rotation or
 * translation, or with `flip` a reflection or glide reflection.
 */
export function mapSegment(p0, p1, q0, q1, flip) {
  const a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), b = Math.atan2(q1[1] - q0[1], q1[0] - q0[0]);
  let L;
  if (flip) { const t = a + b, c = Math.cos(t), s = Math.sin(t); L = [c, s, s, -c]; }
  else { const t = b - a, c = Math.cos(t), s = Math.sin(t); L = [c, s, -s, c]; }
  return [L[0], L[1], L[2], L[3], q0[0] - (L[0] * p0[0] + L[2] * p0[1]), q0[1] - (L[1] * p0[0] + L[3] * p0[1])];
}

const r = v => (Math.abs(v) < 5e-7 ? 0 : Math.round(v * 1e5) / 1e5);
/** A text key for the linear part (orientation) of m. */
export const linearKey = m => `${r(m[0])},${r(m[1])},${r(m[2])},${r(m[3])}`;
/** A text key for all of m. */
export const matrixKey = m => `${linearKey(m)},${r(m[4])},${r(m[5])}`;

/** Signed area of a polygon [[x, y], ...]; positive when it runs clockwise on screen (y-down). */
export function polygonArea(pts) {
  let a = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

export function centroid(pts) {
  let x = 0, y = 0;
  for (const p of pts) { x += p[0]; y += p[1]; }
  return [x / pts.length, y / pts.length];
}

/** Even-odd point-in-polygon test. */
export function inside(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
