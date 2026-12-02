// A tile is a skeleton polygon whose edges are bent by control points. Points live on the
// master edges only, in the edge's own frame: s runs 0→1 along the edge, d is the offset
// across it in edge lengths (positive = into the tile). Partner edges are derived, so every
// edit keeps the tile interlocking:
//   pair (direct):   partner (s, d) = (1 - s, -d), order reversed
//   pair (flipped):  partner (s, d) = (s, -d)
//   self (half-turn): the stored points are the first half; the second half is (1 - s, -d)
//                     reversed, through the fixed midpoint (0.5, 0).
// Curves are uniform Catmull-Rom splines (smooth) or polylines (straight) through the
// control points. Partner curves are built from the mapped control points, which gives the
// exact isometric copy because the spline commutes with reversal and with isometries.
import {symmetry} from './symmetries.js';
import {polygonArea} from './geom.js';

export const MAX_POINTS = 10;          // per master edge (self edges: per half)
const S_RANGE = [-0.35, 1.35], D_RANGE = [-0.8, 0.8];

export const rng = seed => {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const clamp = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));
const mirror = ([s, d]) => [1 - s, -d];

/** The plain skeleton tile (every edge straight). */
export const plainTile = (symId, smooth = true) => ({sym: symmetry(symId).id, smooth, edges: symmetry(symId).edges.map(() => [])});

/** How edge i gets its shape: {role: 'self'|'master'|'derived', master, flip}. */
export function edgeRole(sym, i) {
  const ed = sym.edges[i], role = sym.roles[i];
  return {role, master: role === 'derived' ? ed.p : i, flip: ed.f};
}

/** Edge i's control points in its own frame, from [0, 0] to [1, 0]. */
export function edgeControl(sym, tile, i) {
  const {role, master, flip} = edgeRole(sym, i);
  const pts = tile.edges[master] || [];
  if (role === 'self') return [[0, 0], ...pts, [0.5, 0], ...pts.slice().reverse().map(mirror), [1, 0]];
  const full = [[0, 0], ...pts, [1, 0]];
  if (role === 'master') return full;
  return flip ? full.map(([s, d]) => [s, -d]) : full.slice().reverse().map(mirror);
}

/** Cubic pieces [p0, c1, c2, p1] of a control list (straight pieces have c1 = p0, c2 = p1). */
export function pieces(ctrl, smooth) {
  const out = [], n = ctrl.length;
  for (let k = 0; k < n - 1; k++) {
    const p0 = ctrl[k], p1 = ctrl[k + 1];
    if (!smooth) { out.push([p0, p0, p1, p1]); continue; }
    const pm = ctrl[Math.max(0, k - 1)], p2 = ctrl[Math.min(n - 1, k + 2)];
    out.push([p0, [p0[0] + (p1[0] - pm[0]) / 6, p0[1] + (p1[1] - pm[1]) / 6], [p1[0] - (p2[0] - p0[0]) / 6, p1[1] - (p2[1] - p0[1]) / 6], p1]);
  }
  return out;
}

/** Edge i's frame: a point (s, d) in tile coordinates. */
export function edgeFrame(sym, i) {
  const a = sym.verts[i], b = sym.verts[(i + 1) % sym.n], dx = b[0] - a[0], dy = b[1] - a[1];
  return {
    at: (s, d) => [a[0] + s * dx - d * dy, a[1] + s * dy + d * dx],
    from: (x, y) => { const L2 = dx * dx + dy * dy, px = x - a[0], py = y - a[1]; return [(px * dx + py * dy) / L2, (-px * dy + py * dx) / L2]; },
  };
}

const bez = (p, t) => {
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]];
};

/** Every edge as cubic pieces in tile coordinates: [[p0, c1, c2, p1], ...] per edge. */
export function tileCurves(tile) {
  const sym = symmetry(tile.sym);
  return sym.verts.map((_, i) => {
    const f = edgeFrame(sym, i);
    return pieces(edgeControl(sym, tile, i), tile.smooth).map(p => p.map(q => f.at(q[0], q[1])));
  });
}

const fx = v => (Math.round(v * 1e4) / 1e4).toString();

/** The tile outline as SVG path data in tile units (one subpath, closed). */
export function tilePath(tile) {
  const curves = tileCurves(tile);
  const s = curves[0][0][0];
  let d = `M${fx(s[0])} ${fx(s[1])}`;
  for (const edge of curves) for (const p of edge) {
    d += tile.smooth ? `C${fx(p[1][0])} ${fx(p[1][1])} ${fx(p[2][0])} ${fx(p[2][1])} ${fx(p[3][0])} ${fx(p[3][1])}` : `L${fx(p[3][0])} ${fx(p[3][1])}`;
  }
  return d + 'Z';
}

/** The outline as a polygon (curves flattened, `steps` per piece). */
export function tilePolygon(tile, steps = 8) {
  const out = [];
  for (const edge of tileCurves(tile)) for (const p of edge) {
    if (!tile.smooth) { out.push(p[0]); continue; }
    for (let k = 0; k < steps; k++) out.push(bez(p, k / steps));
  }
  return out;
}

function segHit(a, b, c, d) {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return null;
  const qp = [c[0] - a[0], c[1] - a[1]];
  const t = (qp[0] * s[1] - qp[1] * s[0]) / den, u = (qp[0] * r[1] - qp[1] * r[0]) / den;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
}

/**
 * Whether the tile tiles: its outline must not cross itself and must keep its skeleton's
 * turn. (A simple outline with the right turn always gives a gap-free, overlap-free
 * tiling, since every edge's bulge into a neighbor is matched by its partner's dent.)
 * Returns {ok, crossings: [[x, y], ...] (at most 24), area}.
 */
export function checkTile(tile) {
  const sym = symmetry(tile.sym), poly = tilePolygon(tile, 10), n = poly.length, crossings = [];
  // Bucket the segments on a coarse grid so long outlines stay quick.
  const cell = Math.sqrt(sym.area) / 6, grid = new Map();
  const key = (i, j) => i * 100003 + j;
  for (let k = 0; k < n; k++) {
    const a = poly[k], b = poly[(k + 1) % n];
    const i0 = Math.floor(Math.min(a[0], b[0]) / cell), i1 = Math.floor(Math.max(a[0], b[0]) / cell);
    const j0 = Math.floor(Math.min(a[1], b[1]) / cell), j1 = Math.floor(Math.max(a[1], b[1]) / cell);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const kk = key(i, j);
      if (!grid.has(kk)) grid.set(kk, []);
      grid.get(kk).push(k);
    }
  }
  const seen = new Set();
  for (const list of grid.values()) {
    for (let x = 0; x < list.length; x++) for (let y = x + 1; y < list.length; y++) {
      const p = list[x], q = list[y];
      if (Math.abs(p - q) <= 1 || Math.abs(p - q) === n - 1) continue;
      const id = p < q ? p * n + q : q * n + p;
      if (seen.has(id)) continue;
      seen.add(id);
      const hit = segHit(poly[p], poly[(p + 1) % n], poly[q], poly[(q + 1) % n]);
      if (hit && crossings.length < 24) crossings.push(hit);
    }
  }
  const area = polygonArea(poly);
  return {ok: crossings.length === 0 && area > sym.area * 0.02, crossings, area};
}

/** The draggable points: [{i (edge shown on), m (master edge), k (index), mirror, x, y, own}]. */
export function tileHandles(tile) {
  const sym = symmetry(tile.sym), out = [];
  for (let i = 0; i < sym.n; i++) {
    const {role, master, flip} = edgeRole(sym, i), pts = tile.edges[master] || [], f = edgeFrame(sym, i);
    pts.forEach((p, k) => {
      if (role === 'self') {
        out.push({i, m: master, k, half: 0, own: true, ...xy(f.at(p[0], p[1]))});
        const q = mirror(p);
        out.push({i, m: master, k, half: 1, own: false, ...xy(f.at(q[0], q[1]))});
      } else if (role === 'master') out.push({i, m: master, k, own: true, ...xy(f.at(p[0], p[1]))});
      else { const q = flip ? [p[0], -p[1]] : mirror(p); out.push({i, m: master, k, own: false, ...xy(f.at(q[0], q[1]))}); }
    });
  }
  return out;
}
const xy = ([x, y]) => ({x, y});

/** (s, d) on edge i (as shown) to the master edge's frame. */
function toMaster(sym, i, half, s, d) {
  const {role, flip} = edgeRole(sym, i);
  if (role === 'master') return [s, d];
  if (role === 'self') return half ? mirror([s, d]) : [s, d];
  return flip ? [s, -d] : mirror([s, d]);
}

const withEdge = (tile, m, pts) => ({...tile, edges: tile.edges.map((e, j) => (j === m ? pts : e))});
const cleanPoint = (sym, m, [s, d]) => [clamp(s, sym.roles[m] === 'self' ? [S_RANGE[0], 0.5 - 1e-3] : S_RANGE), clamp(d, D_RANGE)];

/** Move handle h to tile coordinates (x, y). */
export function movePoint(tile, h, x, y) {
  const sym = symmetry(tile.sym), [s, d] = edgeFrame(sym, h.i).from(x, y);
  const p = cleanPoint(sym, h.m, toMaster(sym, h.i, h.half, s, d));
  return withEdge(tile, h.m, tile.edges[h.m].map((q, k) => (k === h.k ? p : q)));
}

/** Remove handle h's point (and its copies). */
export const removePoint = (tile, h) => withEdge(tile, h.m, tile.edges[h.m].filter((_, k) => k !== h.k));

/**
 * Add a point on the outline nearest (x, y), within `reach` tile units. Returns
 * {tile, handle} or null when nothing is close or the edge is full.
 */
export function addPoint(tile, x, y, reach = Infinity) {
  const sym = symmetry(tile.sym);
  let best = null;
  for (let i = 0; i < sym.n; i++) {
    const f = edgeFrame(sym, i), ps = pieces(edgeControl(sym, tile, i), tile.smooth);
    ps.forEach((p, seg) => {
      for (let t = 0; t <= 1.0001; t += 1 / 16) {
        const [s, d] = bez(p, t), [px, py] = f.at(s, d), dist = Math.hypot(px - x, py - y);
        if (!best || dist < best.dist) best = {i, seg, dist, count: ps.length};
      }
    });
  }
  if (!best || best.dist > reach) return null;
  const {i, seg} = best, {role, master, flip} = edgeRole(sym, i), pts = tile.edges[master];
  if (pts.length >= MAX_POINTS) return null;
  const [s, d] = edgeFrame(sym, i).from(x, y);
  let at, half = 0;
  if (role === 'self') {
    const m = pts.length;            // pieces 0..m are the first half, m+1..2m+1 the second
    half = seg > m ? 1 : 0;
    at = half ? 2 * m + 1 - seg : seg;
  } else if (role === 'master' || flip) at = seg;
  else at = pts.length - seg;        // direct partner: the order is reversed
  const p = cleanPoint(sym, master, toMaster(sym, i, half, s, d));
  const next = withEdge(tile, master, [...pts.slice(0, at), p, ...pts.slice(at)]);
  return {tile: next, handle: {i, m: master, k: at, half, own: role !== 'derived' && !half}};
}

/**
 * A random tile for a symmetry. `points` per edge (1–4), `amount` how far edges bend (0–1),
 * `smooth`. Seeded; retries until the tile is valid, bending less each time.
 */
export function generateTile(symId, {seed = 1, points = 2, amount = 0.5, smooth = true} = {}) {
  const sym = symmetry(symId), rand = rng(seed * 7919 + 17);
  let amp = Math.max(0, Math.min(1, amount));
  points = Math.max(1, Math.min(4, Math.round(points)));
  for (let attempt = 0; attempt < 60; attempt++) {
    const edges = sym.roles.map(role => {
      if (role === 'derived') return [];
      const self = role === 'self', n = self ? Math.max(1, Math.ceil(points / 2)) : points, span = self ? 0.5 : 1;
      return Array.from({length: n}, (_, k) => {
        const s = span * (k + 0.5 + (rand() - 0.5) * 0.7) / n;
        // A bump of at least a third of the full size, either way, so shapes read clearly.
        const d = (rand() < 0.5 ? -1 : 1) * (0.35 + 0.65 * rand()) * amp * (self ? 0.32 : 0.36);
        return [Math.round(s * 1e4) / 1e4, Math.round(d * 1e4) / 1e4];
      });
    });
    const tile = {sym: sym.id, smooth, edges};
    if (checkTile(tile).ok) return tile;
    if (attempt >= 24) amp *= 0.9;   // try fresh draws first, then bend less
  }
  return plainTile(sym.id, smooth);
}

/** A small seeded variation of a tile (each point nudged by about `amount` edge lengths). */
export function varyTile(tile, {seed = 1, amount = 0.08} = {}) {
  const sym = symmetry(tile.sym), rand = rng(seed * 104729 + 3);
  let amp = amount;
  for (let attempt = 0; attempt < 40; attempt++) {
    const edges = tile.edges.map((pts, m) => pts.map(([s, d]) => cleanPoint(sym, m, [s + (rand() * 2 - 1) * amp * 0.5, d + (rand() * 2 - 1) * amp])));
    const next = {...tile, edges};
    if (checkTile(next).ok) return next;
    amp *= 0.85;
  }
  return tile;
}

/** The tile with its bends scaled by t (0 = the plain skeleton, 1 = the tile). */
export const revealTile = (tile, t) => ({...tile, edges: tile.edges.map(pts => pts.map(([s, d]) => [s, d * t]))});

// Resampled copies for morphing between tiles with different point counts.
const resampled = new WeakMap();
function resample(tile, n = 14) {
  if (resampled.has(tile)) return resampled.get(tile);
  const sym = symmetry(tile.sym);
  const edges = tile.edges.map((pts, m) => {
    const role = sym.roles[m];
    if (role === 'derived') return [];
    let ctrl = role === 'self' ? edgeControl(sym, tile, m) : [[0, 0], ...pts, [1, 0]];
    let ps = pieces(ctrl, tile.smooth);
    if (role === 'self') ps = ps.slice(0, pts.length + 1);     // up to the midpoint
    const line = [];
    for (const p of ps) for (let k = 0; k < 16; k++) line.push(bez(p, k / 16));
    line.push(ps[ps.length - 1][3]);
    const len = [0];
    for (let k = 1; k < line.length; k++) len.push(len[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]));
    const total = len[len.length - 1] || 1, count = role === 'self' ? Math.ceil(n / 2) : n, out = [];
    let j = 1;
    for (let k = 1; k <= count; k++) {
      const at = total * k / (count + 1);
      while (j < len.length - 1 && len[j] < at) j++;
      const t = (at - len[j - 1]) / ((len[j] - len[j - 1]) || 1);
      out.push([line[j - 1][0] + (line[j][0] - line[j - 1][0]) * t, line[j - 1][1] + (line[j][1] - line[j - 1][1]) * t]);
    }
    return out;
  });
  const r = {sym: tile.sym, smooth: true, edges};
  resampled.set(tile, r);
  return r;
}

const sameShape = (a, b) => a.smooth === b.smooth && a.edges.every((p, m) => p.length === b.edges[m].length);

/**
 * A tile between a and b (same symmetry) at t in 0..1. Tiles with the same point counts
 * blend point by point (exact at both ends); others are resampled along their curves.
 * Every in-between tile still interlocks; it may cross itself where a and b differ a lot.
 */
export function morphTiles(a, b, t) {
  if (a.sym !== b.sym) return t < 0.5 ? a : b;
  const [p, q] = sameShape(a, b) ? [a, b] : [resample(a), resample(b)];
  return {sym: a.sym, smooth: p.smooth, edges: p.edges.map((pts, m) => pts.map(([s, d], k) => [s + (q.edges[m][k][0] - s) * t, d + (q.edges[m][k][1] - d) * t]))};
}

/** A tile from untrusted input (links, files), or null. */
export function cleanTile(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.sym !== 'string') return null;
  const sym = symmetry(raw.sym);
  if (sym.id !== raw.sym || !Array.isArray(raw.edges) || raw.edges.length !== sym.n) return null;
  const edges = [];
  for (let m = 0; m < sym.n; m++) {
    const pts = raw.edges[m];
    if (!Array.isArray(pts)) return null;
    if (sym.roles[m] === 'derived') { edges.push([]); continue; }
    const ok = pts.slice(0, MAX_POINTS).filter(p => Array.isArray(p) && p.length === 2 && p.every(v => typeof v === 'number' && Number.isFinite(v)));
    edges.push(ok.map(p => cleanPoint(sym, m, p)));
  }
  return {sym: sym.id, smooth: raw.smooth !== false, edges};
}
