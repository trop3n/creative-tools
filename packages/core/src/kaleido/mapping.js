// Where the pattern comes from and where it goes. Both renderers (WebGL2 and the CPU
// fallback) take their numbers from frameMap(), so they agree pixel for pixel.
//
//   output pixel (px, py), y down, canvas W × H
//     → p = R(−angle) · ((px, py) − (W/2 + ox·W, H/2 + oy·H)) / cellPx    cellPx = cell · max(W, H)
//     → q = fold(group, p)                                                   cell units
//     → source px = (sx·srcW, sy·srcH) + R(sangle) · (q − domain centroid) · sizePx
//                                                                            sizePx = size · min(srcW, srcH)
// Sampling past the source's edge repeats the edge pixels.
import {groupIndex, latticeShape, latticeB, domain, centroid, foldInto} from './fold.js';

export const DEFAULT_PARAMS = {
  group: 'p6m', // a GROUPS id
  cell: 0.25, // repeat width as a fraction of the output's long side
  angle: 0, // pattern rotation, degrees
  ox: 0, oy: 0, // pattern offset as fractions of the output width / height (drift)
  aspect: 1, // cell height / width (rect, rhombic, oblique)
  skew: 0.25, // lean of the oblique cell (p1, p2)
  sx: 0.5, sy: 0.5, // center of the sampled piece, fractions of the source width / height
  size: 0.5, // sampled cell width as a fraction of the source's short side
  sangle: 0, // rotation of the sampled piece, degrees
};
export const CELL_RANGE = [0.005, 4];
export const SIZE_RANGE = [0.02, 1.5];

const RAD = Math.PI / 180;
const num = (v, d) => {
  if (v === null || v === undefined || v === '') return d;
  const n = +v;
  return Number.isFinite(n) ? n : d;
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// Scratch for frameMap(), so a frame costs no allocations.
const SHAPE = [0, 0], B = [0, 0];

// The domain centroid only changes with the group and lattice shape.
let cI = -1, cA = NaN, cK = NaN, cX = 0, cY = 0;
function domainCenter(i, A, K) {
  if (i !== cI || A !== cA || K !== cK) {
    [cX, cY] = centroid(domain(i, {aspect: A, skew: K}));
    cI = i; cA = A; cK = K;
  }
}

/**
 * Every number a renderer needs for one frame, written into `out` (reused, so animation
 * doesn't allocate). Output: p = [m00 m01; m10 m11] · (pixel − (mx, my)) + (tx, ty), where
 * the offset (tx, ty) is taken modulo the lattice so big drifts stay exact. Source:
 * uv = [s00 s01; s10 s11] · q + (u0, v0), in 0..1 across and down the source; `lod` is
 * log2 of source pixels per output pixel.
 */
export function frameMap(params, W, H, srcW = 1, srcH = 1, out = {}) {
  const P = params || {};
  let i = groupIndex(P.group);
  if (i < 0) i = groupIndex(DEFAULT_PARAMS.group);
  latticeShape(i, P, SHAPE);
  const A = SHAPE[0], K = SHAPE[1];
  const cellPx = clamp(num(P.cell, DEFAULT_PARAMS.cell), CELL_RANGE[0], CELL_RANGE[1]) * Math.max(W, H);
  const angle = num(P.angle, 0) * RAD, ca = Math.cos(angle) / cellPx, sa = Math.sin(angle) / cellPx;
  out.group = i; out.aspect = A; out.skew = K; out.cellPx = cellPx;
  out.m00 = ca; out.m01 = sa; out.m10 = -sa; out.m11 = ca;
  out.mx = W / 2; out.my = H / 2;
  // The offset, in cell units, modulo the lattice.
  const ox = num(P.ox, 0) * W, oy = num(P.oy, 0) * H;
  let tx = -(ca * ox + sa * oy), ty = -(-sa * ox + ca * oy);
  latticeB(i, A, K, B);
  const n = Math.floor(ty / B[1]);
  ty -= n * B[1]; tx -= n * B[0]; tx -= Math.floor(tx);
  out.tx = tx; out.ty = ty;
  // The source window.
  const sizePx = clamp(num(P.size, DEFAULT_PARAMS.size), SIZE_RANGE[0], SIZE_RANGE[1]) * Math.min(srcW, srcH);
  const sang = num(P.sangle, 0) * RAD, cs = Math.cos(sang) * sizePx, ss = Math.sin(sang) * sizePx;
  domainCenter(i, A, K);
  const cx = num(P.sx, 0.5) * srcW - (cs * cX - ss * cY), cy = num(P.sy, 0.5) * srcH - (ss * cX + cs * cY);
  out.sizePx = sizePx;
  out.s00 = cs / srcW; out.s01 = -ss / srcW; out.u0 = cx / srcW;
  out.s10 = ss / srcH; out.s11 = cs / srcH; out.v0 = cy / srcH;
  out.lod = Math.log2(sizePx / cellPx);
  return out;
}

/**
 * Folded points (cell units) → source pixels, as a canvas-style affine {a, b, c, d, e, f}:
 * x' = a·x + c·y + e, y' = b·x + d·y + f.
 */
export function sourceMap(params, srcW, srcH) {
  const f = frameMap(params, 1, 1, srcW, srcH);
  return {a: f.s00 * srcW, b: f.s10 * srcH, c: f.s01 * srcW, d: f.s11 * srcH, e: f.u0 * srcW, f: f.v0 * srcH};
}

/** Output pixels (y down, pixel centers at +0.5) → plane points in cell units, as {a, b, c, d, e, f}. */
export function outputMap(params, W, H) {
  const f = frameMap(params, W, H);
  return {a: f.m00, b: f.m10, c: f.m01, d: f.m11, e: f.tx - f.m00 * f.mx - f.m01 * f.my, f: f.ty - f.m10 * f.mx - f.m11 * f.my};
}

/** The part of the source the pattern is made from, as source-pixel corners [[x, y], …] (for the guide overlay). */
export function sourcePolygon(id, params, srcW, srcH) {
  const P = {...params, group: id ?? params?.group};
  const m = sourceMap(P, srcW, srcH);
  return domain(frameMap(P, 1, 1).group, P).map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
}

/**
 * The CPU renderer: the same mapping as the WebGL2 one, for tests and as a fallback.
 * `src` is ImageData-like {width, height, data (RGBA bytes)}; returns ImageData (or a
 * plain {width, height, data} outside the browser). Output is opaque. opts.filter:
 * 'linear' (default, like the GPU) or 'nearest'.
 */
export function renderKaleidoCPU(src, outW, outH, params, opts = {}) {
  const sw = src.width, sh = src.height, s = src.data;
  const f = frameMap(params, outW, outH, sw, sh);
  const data = new Uint8ClampedArray(outW * outH * 4), q = [0, 0], nearest = opts.filter === 'nearest';
  const {group, aspect, skew} = f;
  let o = 0;
  for (let py = 0; py < outH; py++) {
    const dy = py + 0.5 - f.my;
    for (let px = 0; px < outW; px++, o += 4) {
      const dx = px + 0.5 - f.mx;
      foldInto(group, f.m00 * dx + f.m01 * dy + f.tx, f.m10 * dx + f.m11 * dy + f.ty, aspect, skew, q);
      const tx = (f.s00 * q[0] + f.s01 * q[1] + f.u0) * sw, ty = (f.s10 * q[0] + f.s11 * q[1] + f.v0) * sh;
      if (nearest) {
        const k = (clamp(Math.floor(ty), 0, sh - 1) * sw + clamp(Math.floor(tx), 0, sw - 1)) * 4;
        data[o] = s[k]; data[o + 1] = s[k + 1]; data[o + 2] = s[k + 2];
      } else { // bilinear between texel centers, edges clamped (GL LINEAR + CLAMP_TO_EDGE)
        const x = tx - 0.5, y = ty - 0.5, x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
        const xa = clamp(x0, 0, sw - 1), xb = clamp(x0 + 1, 0, sw - 1), ya = clamp(y0, 0, sh - 1), yb = clamp(y0 + 1, 0, sh - 1);
        const k00 = (ya * sw + xa) * 4, k10 = (ya * sw + xb) * 4, k01 = (yb * sw + xa) * 4, k11 = (yb * sw + xb) * 4;
        for (let c = 0; c < 3; c++) {
          const top = s[k00 + c] + (s[k10 + c] - s[k00 + c]) * fx, bot = s[k01 + c] + (s[k11 + c] - s[k01 + c]) * fx;
          data[o + c] = top + (bot - top) * fy;
        }
      }
      data[o + 3] = 255;
    }
  }
  return typeof ImageData === 'function' ? new ImageData(data, outW, outH) : {width: outW, height: outH, data};
}
