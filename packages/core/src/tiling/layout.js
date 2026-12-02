// Filling a frame with copies of a tile, and coloring them.
// analyze(sym) works out, once per symmetry, the tile's orientations (one per way it faces),
// the translation lattice t1, t2, and each tile's neighbors as (orientation, du, dv), so any
// tile can be named (k, u, v): the base tile of orientation k moved by u·t1 + v·t2.
import {IDENTITY, mul, inv, apply, det, linearKey, matrixKey, translate, rotate, scale} from './geom.js';
import {symmetry} from './symmetries.js';
import {tilePolygon} from './tile.js';

const cache = new Map();

/** Orientations, lattice, neighbor table and neighbor-safe colorings for a symmetry (cached). */
export function analyze(symId) {
  const sym = symmetry(symId);
  if (cache.has(sym.id)) return cache.get(sym.id);
  const [cx, cy] = sym.center, R = sym.circumradius * 7;
  const seen = new Map([[matrixKey(IDENTITY), IDENTITY]]), queue = [IDENTITY];
  while (queue.length) {
    const m = queue.shift();
    for (const g of sym.gens) {
      const t = mul(m, g), [x, y] = apply(t, cx, cy);
      if (Math.hypot(x - cx, y - cy) > R) continue;
      const k = matrixKey(t);
      if (!seen.has(k)) { seen.set(k, t); queue.push(t); }
    }
  }
  const orients = [], base = [], index = new Map();
  for (const t of seen.values()) {
    const k = linearKey(t);
    if (!index.has(k)) { index.set(k, orients.length); orients.push(k); base.push(t); }
  }
  // The lattice: translations that map the tile onto a copy facing the same way.
  const vecs = [...seen.values()].filter(t => linearKey(t) === orients[0] && Math.hypot(t[4], t[5]) > 1e-6).map(t => [t[4], t[5]]);
  vecs.sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || a[1] - b[1] || a[0] - b[0]);
  const t1 = vecs[0];
  const t2 = vecs.find(v => Math.abs(t1[0] * v[1] - t1[1] * v[0]) > 1e-6);
  const an = {sym, orients, base, index, t1, t2, flips: base.some(t => det(t) < 0)};
  an.cross = t1[0] * t2[1] - t1[1] * t2[0];
  an.neighbors = base.map(b => sym.gens.map(g => locate(an, mul(b, g))));
  an.colorings = {};
  for (let K = 2; K <= 6; K++) an.colorings[K] = findColoring(an, K);
  cache.set(sym.id, an);
  return an;
}

/** Name a tile transform as {k, u, v}. */
export function locate(an, m) {
  const k = an.index.get(linearKey(m));
  if (k === undefined) return null;
  const b = an.base[k], wx = m[4] - b[4], wy = m[5] - b[5];
  return {k, u: Math.round((wx * an.t2[1] - wy * an.t2[0]) / an.cross), v: Math.round((an.t1[0] * wy - an.t1[1] * wx) / an.cross)};
}

/**
 * A coloring with K colors where no two tiles that share an edge match:
 * color = (c[k] + a·u + b·v) mod K. Prefers ones that use every color. null if none.
 */
function findColoring(an, K) {
  const m = an.orients.length;
  let fallback = null;
  for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) {
    const c = new Array(m).fill(-1);
    const ok = k => {
      for (let i = 0; i < an.neighbors[k].length; i++) {
        const nb = an.neighbors[k][i];
        if (c[nb.k] < 0) continue;
        if ((((c[k] - c[nb.k] - a * nb.u - b * nb.v) % K) + K) % K === 0) return false;
      }
      // Constraints seen from the other side.
      for (let j = 0; j < m; j++) {
        if (c[j] < 0) continue;
        for (const nb of an.neighbors[j]) if (nb.k === k && (((c[j] - c[k] - a * nb.u - b * nb.v) % K) + K) % K === 0) return false;
      }
      return true;
    };
    const solve = k => {
      if (k === m) return true;
      for (let v = 0; v < K; v++) { c[k] = v; if (ok(k) && solve(k + 1)) return true; }
      c[k] = -1;
      return false;
    };
    if (!solve(0)) continue;
    const used = new Set();
    for (let k = 0; k < m; k++) for (let u = 0; u < K; u++) for (let v = 0; v < K; v++) used.add((c[k] + a * u + b * v) % K);
    const found = {K, a, b, c: c.slice()};
    if (used.size === K) return found;
    if (!fallback) fallback = found;
  }
  return fallback;
}

/** Color counts (2–6) for which neighbors can always differ. */
export const neighborColorCounts = symId => Object.entries(analyze(symId).colorings).filter(([, c]) => c).map(([K]) => Number(K));

const RANDOM_PERIOD = 6;

/** 'By facing' on a 1-way symmetry would be one color, so it colors neighbors apart instead. */
export function effectiveColoring(symId, {mode = 'orient', count = 3, seed = 1} = {}) {
  if (mode === 'orient' && analyze(symId).orients.length === 1) return {mode: 'neighbors', count, seed};
  return {mode, count, seed};
}
const hash = (u, v, k, seed) => {
  let h = Math.imul(u * 374761393 + v * 668265263 + k * 2147483647 + seed * 144665, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return (h ^ (h >>> 16)) >>> 0;
};
const mod = (a, n) => ((a % n) + n) % n;

/**
 * Coloring modes: 'orient' (each way a tile faces gets its own color), 'neighbors' (no two
 * tiles that share an edge match, `count` colors), 'random' (seeded, repeats every six tiles
 * so drifting loops stay seamless), 'single'. Returns a palette index for tile (k, u, v).
 */
export function colorer(symId, coloring = {}, paletteSize = 4) {
  const {mode, count = 3, seed = 1} = effectiveColoring(symId, coloring), an = analyze(symId), n = Math.max(1, paletteSize);
  if (mode === 'single') return () => 0;
  if (mode === 'random') return t => hash(mod(t.u, RANDOM_PERIOD), mod(t.v, RANDOM_PERIOD), t.k, seed) % n;
  if (mode === 'neighbors') {
    const counts = neighborColorCounts(symId), K = counts.find(c => c >= Math.min(count, n)) || counts[0] || 2;
    const col = an.colorings[K];
    if (!col) return t => t.k % n;
    return t => mod(col.c[t.k] + col.a * t.u + col.b * t.v, col.K) % n;
  }
  return t => t.k % n;
}

/** Lattice steps after which a coloring repeats (so a drift by that many steps loops cleanly). */
export function colorPeriod(symId, coloring = {}, paletteSize = 4) {
  const {mode, count = 3} = effectiveColoring(symId, coloring);
  if (mode === 'random') return RANDOM_PERIOD;
  if (mode !== 'neighbors') return 1;
  const counts = neighborColorCounts(symId), K = counts.find(c => c >= Math.min(count, paletteSize)) || counts[0] || 2;
  const col = analyze(symId).colorings[K];
  if (!col) return 1;
  for (let p = 1; p <= K; p++) if ((col.a * p) % K === 0 && (col.b * p) % K === 0) return p;
  return K;
}

/**
 * The plane-to-pixel matrix for a w × h frame: the tile's center at the frame's center,
 * `across` tiles (of equal area) along the long side, turned by `angle` degrees, and the
 * plane moved by `shift` (tile units, before turning).
 */
export function viewMatrix(symId, w, h, {across = 6, angle = 0, shift = [0, 0]} = {}) {
  const sym = symmetry(symId), unit = Math.max(w, h) / (Math.max(0.5, across) * sym.size);
  const [cx, cy] = sym.center;
  return mul(translate(w / 2, h / 2), mul(rotate(angle), mul(scale(unit), translate(-cx + shift[0], -cy + shift[1]))));
}

/** How far the tile's outline reaches from the skeleton's center (tile units). */
export function tileReach(tile) {
  const sym = symmetry(tile.sym), [cx, cy] = sym.center;
  let r = sym.circumradius;
  for (const [x, y] of tilePolygon(tile, 6)) r = Math.max(r, Math.hypot(x - cx, y - cy));
  return r;
}

/**
 * Every copy of the tile that shows in a w × h frame under `view` (from viewMatrix):
 * [{m (tile → pixels), k, u, v}], at most `max` copies (`clipped` is true when it stopped).
 */
export function fillFrame(tile, w, h, view, {max = 40000, reach} = {}) {
  const sym = symmetry(tile.sym), an = analyze(sym.id), back = inv(view);
  const corners = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => apply(back, x, y));
  const r = reach ?? tileReach(tile), pad = r, walk = r + 2 * sym.circumradius;
  const x0 = Math.min(...corners.map(c => c[0])), x1 = Math.max(...corners.map(c => c[0]));
  const y0 = Math.min(...corners.map(c => c[1])), y1 = Math.max(...corners.map(c => c[1]));
  const [cx, cy] = sym.center;
  // Start from the lattice copy nearest the middle of the frame.
  const mx = (x0 + x1) / 2 - cx, my = (y0 + y1) / 2 - cy;
  const u0 = Math.round((mx * an.t2[1] - my * an.t2[0]) / an.cross), v0 = Math.round((an.t1[0] * my - an.t1[1] * mx) / an.cross);
  const start = translate(u0 * an.t1[0] + v0 * an.t2[0], u0 * an.t1[1] + v0 * an.t2[1]);
  const seen = new Set([matrixKey(start)]), queue = [start], out = [];
  let clipped = false;
  for (let qi = 0; qi < queue.length; qi++) {
    const m = queue[qi], [x, y] = apply(m, cx, cy);
    if (x >= x0 - pad && x <= x1 + pad && y >= y0 - pad && y <= y1 + pad) {
      const at = locate(an, m);
      out.push({m: mul(view, m), k: at.k, u: at.u, v: at.v});
      if (out.length >= max) { clipped = true; break; }
    }
    for (const g of sym.gens) {
      const t = mul(m, g), [tx, ty] = apply(t, cx, cy);
      if (tx < x0 - walk || tx > x1 + walk || ty < y0 - walk || ty > y1 + walk) continue;
      const key = matrixKey(t);
      if (!seen.has(key)) { seen.add(key); queue.push(t); }
    }
  }
  return {tiles: out, clipped};
}

/**
 * The plane shift for a drifting loop at `phase` (0..1): `steps` lattice steps along
 * 'first', 'second' or 'both' repeat directions per loop.
 */
export function driftShift(symId, phase, steps = 1, along = 'first') {
  const an = analyze(symId), p = phase * steps;
  const v = along === 'second' ? an.t2 : along === 'both' ? [an.t1[0] + an.t2[0], an.t1[1] + an.t2[1]] : an.t1;
  return [-v[0] * p, -v[1] * p];
}

/** Family facts worked out from the symmetry itself (for tests and labels). */
export const facing = symId => { const an = analyze(symId); return {ways: an.orients.length, flips: an.flips}; };
