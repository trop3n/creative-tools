// The 17 wallpaper groups as folds. fold() maps any point of the plane to its copy
// inside one fixed fundamental domain, so reading a picture at fold(p) repeats that
// piece of the picture with the group's symmetry. Points are in cell units: one
// lattice cell is 1 wide along x.
//
// Lattices (a = (1, 0) for all of them):
//   oblique  b = (skew, aspect)                       p1 p2
//   rect     b = (0, aspect)                          pm pg pmm pmg pgg
//   rhombic  b = (0, aspect) plus the centering (1/2, aspect/2)   cm cmm
//   square   b = (0, 1)                               p4 p4m p4g
//   hex      b = (1/2, √3/2)                          p3 p3m1 p31m p6 p6m
//
// Each fold first takes the point modulo the lattice (floor / fract on lattice
// coordinates, so it stays exact far from the origin), then flips or turns it into the
// domain with a few fixed steps. GLSL_FOLD in shader.js runs the same steps.

export const GROUPS = [
  {id: 'p1', iuc: 'p1', name: 'Repeat', lattice: 'oblique', hint: 'Plain copies side by side, with no flips or turns.'},
  {id: 'p2', iuc: 'p2', name: 'Half-turns', lattice: 'oblique', hint: 'Copies alternate with upside-down twins.'},
  {id: 'pm', iuc: 'pm', name: 'Mirror stripes', lattice: 'rect', hint: 'Each stripe is the mirror image of the one beside it.'},
  {id: 'pg', iuc: 'pg', name: 'Footprints', lattice: 'rect', hint: 'Mirrored stripes, each shifted half a step, like footprints.'},
  {id: 'cm', iuc: 'cm', name: 'Staggered mirrors', lattice: 'rhombic', hint: 'Mirror pairs in staggered rows, like bricks.'},
  {id: 'pmm', iuc: 'pmm', name: 'Mirror grid', lattice: 'rect', hint: 'Mirrored across and down, like folded paper.'},
  {id: 'pmg', iuc: 'pmg', name: 'Mirrors and half-turns', lattice: 'rect', hint: 'Mirror pairs whose rows alternate upside down.'},
  {id: 'pgg', iuc: 'pgg', name: 'Turns and flips', lattice: 'rect', hint: 'Flipped and turned copies that interlock, with no mirrors.'},
  {id: 'cmm', iuc: 'cmm', name: 'Diamond mirrors', lattice: 'rhombic', hint: 'Mirrored across and down, with the copies staggered into diamonds.'},
  {id: 'p4', iuc: 'p4', name: 'Quarter-turns', lattice: 'square', hint: 'Copies spin a quarter turn around the corners of a square grid.'},
  {id: 'p4m', iuc: 'p4m', name: 'Mirror squares', lattice: 'square', hint: 'A square kaleidoscope, with mirrors across, down and on the diagonals.'},
  {id: 'p4g', iuc: 'p4g', name: 'Pinwheel mirrors', lattice: 'square', hint: 'Quarter-turn pinwheels framed by diagonal mirrors.'},
  {id: 'p3', iuc: 'p3', name: 'Three-way turns', lattice: 'hex', hint: 'Copies spin in threes, with no mirrors.'},
  {id: 'p3m1', iuc: 'p3m1', name: 'Mirror triangles', lattice: 'hex', hint: 'A triangle kaleidoscope, with mirrors through every turning point.'},
  {id: 'p31m', iuc: 'p31m', name: 'Turned mirror triangles', lattice: 'hex', hint: 'Triangles mirrored edge to edge, with a three-way spin inside each.'},
  {id: 'p6', iuc: 'p6', name: 'Six-way turns', lattice: 'hex', hint: 'Copies spin in sixes, with no mirrors.'},
  {id: 'p6m', iuc: 'p6m', name: 'Snowflake', lattice: 'hex', hint: 'A full six-way kaleidoscope, mirrored like a snowflake.'},
];

/** Group entries by id. */
export const GROUP = Object.fromEntries(GROUPS.map(g => [g.id, g]));

const INDEX = Object.fromEntries(GROUPS.map((g, i) => [g.id, i]));

export const DEFAULT_ASPECT = 1;
/** Oblique lattices lean b by this much (b = (0.25, 1): a 76° parallelogram). */
export const DEFAULT_SKEW = 0.25;
/** Row height of the hex lattice. */
export const HEX_ROW = Math.sqrt(3) / 2;

/** The index of a group in GROUPS (an index passes through); -1 when unknown. */
export const groupIndex = id => (typeof id === 'number' ? (id >= 0 && id < GROUPS.length ? id | 0 : -1) : (INDEX[id] ?? -1));

const indexOf = id => {
  const i = groupIndex(id);
  if (i < 0) throw new Error(`Unknown wallpaper group "${id}"`);
  return i;
};
const fract = x => x - Math.floor(x);
const finite = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** The aspect and skew group `i` really uses ([aspect, skew], written into `out` when given): square and hex ignore both, only oblique uses skew. */
export function latticeShape(i, opts = {}, out = [0, 0]) {
  const lat = GROUPS[i].lattice;
  if (lat === 'square' || lat === 'hex') { out[0] = 1; out[1] = 0; return out; }
  out[0] = Math.min(20, Math.max(0.05, finite(opts.aspect, DEFAULT_ASPECT)));
  out[1] = lat === 'oblique' ? Math.min(20, Math.max(-20, finite(opts.skew, DEFAULT_SKEW))) : 0;
  return out;
}

/** The second lattice vector b of group `i` with that aspect and skew (a is always (1, 0)); into `out` when given. */
export function latticeB(i, A, K, out = [0, 0]) {
  const lat = GROUPS[i].lattice;
  out[0] = lat === 'hex' ? 0.5 : lat === 'oblique' ? K : 0;
  out[1] = lat === 'hex' ? HEX_ROW : A;
  return out;
}

// Turn barycentric weights (one per corner of a triangle) round, which is a third of a
// turn about the triangle's center, until the smallest weight comes last.
const T = [0, 0, 0];
function cycle(t0, t1, t2) {
  if (t0 <= t1 && t0 <= t2) { T[0] = t1; T[1] = t2; T[2] = t0; }
  else if (t1 <= t2) { T[0] = t2; T[1] = t0; T[2] = t1; }
  else { T[0] = t0; T[1] = t1; T[2] = t2; }
}

/**
 * fold() without the lookups: group index `i`, the lattice shape from latticeShape(),
 * and an `out` array to write [x, y] into (so per-pixel loops don't allocate).
 */
export function foldInto(i, x, y, A, K, out) {
  if (i <= 1) { // p1, p2: the oblique cell, then a half-turn about its center
    let v = y / A, u = x - K * v;
    u = fract(u); v = fract(v);
    if (i === 1 && v > 0.5) { u = fract(1 - u); v = 1 - v; }
    out[0] = u + K * v; out[1] = v * A;
    return out;
  }
  if (i <= 8) { // pm … cmm: the 1 × A cell; cm and cmm add the centering (1/2, A/2)
    const h = 0.5 * A;
    x = fract(x); y = fract(y / A) * A;
    if (i === 3) { // pg: glide x → 1 − x, y → y + A/2
      if (x > 0.5) { x = 1 - x; y += h; if (y >= A) y -= A; }
    } else if (i === 7) { // pgg: glide, then the glide across
      if (y > h) { x = fract(0.5 - x); y -= h; }
      if (x > 0.5) { x -= 0.5; y = h - y; }
    } else {
      if (x > 0.5) x = 1 - x; // the mirror at x = 1/2
      if (y > h) {
        if (i === 4) { x = 0.5 - x; y -= h; } // cm: centering + mirror (a glide)
        else if (i === 6) { x = 0.5 - x; y = A - y; } // pmg: half-turn about (1/4, A/2)
        else if (i !== 2) y = A - y; // pmm, cmm: the mirror at y = A/2
      }
      if (i === 8 && 2 * x + y / h > 1) { x = 0.5 - x; y = h - y; } // cmm: half-turn about (1/4, A/4)
    }
    out[0] = x; out[1] = y;
    return out;
  }
  if (i <= 11) { // p4, p4m, p4g: the unit square
    x = fract(x); y = fract(y);
    if (i === 10) { // p4m: mirrors, then the diagonal
      if (x > 0.5) x = 1 - x;
      if (y > 0.5) y = 1 - y;
      if (y > x) { const t = x; x = y; y = t; }
    } else { // quarter-turns about the cell center into the lower-left quarter
      const dx = x - 0.5, dy = y - 0.5;
      if (dx > 0 && dy > 0) { x = 0.5 - dx; y = 0.5 - dy; }
      else if (dx > 0) { x = 0.5 + dy; y = 0.5 - dx; }
      else if (dy > 0) { x = 0.5 - dy; y = 0.5 + dx; }
      if (i === 11 && x + y > 0.5) { const t = x; x = 0.5 - y; y = 0.5 - t; } // p4g: the mirror x + y = 1/2
    }
    out[0] = x; out[1] = y;
    return out;
  }
  // Hex: lattice coordinates (u, v), then the up triangle (0, a, b) or the down triangle
  // (a, a + b, b) of the cell, turned so the point sits in the third that touches the
  // edge 0–a (the down triangle's third moves down by b). That is p3's domain, the
  // rhombus (0, Cb, a, C1); the other groups halve it.
  let v = y / HEX_ROW, u = x - 0.5 * v;
  u = fract(u); v = fract(v);
  const s = u + v;
  if (s <= 1) { cycle(1 - s, u, v); u = T[1]; v = T[2]; }
  else { cycle(s - 1, 1 - u, 1 - v); u = T[2] + T[0]; v = T[0] + T[1] - 1; }
  x = u + 0.5 * v; y = v * HEX_ROW;
  if (i === 13) { if (x > 0.5) x = 1 - x; } // p3m1: the mirror x = 1/2
  else if (i === 14) { if (y < 0) y = -y; } // p31m: the mirror y = 0
  else if (i === 15) { if (y < 0) { x = 1 - x; y = -y; } } // p6: half-turn about (1/2, 0)
  else if (i === 16) { if (y < 0) y = -y; if (x > 0.5) x = 1 - x; } // p6m: both mirrors
  out[0] = x; out[1] = y;
  return out;
}

/**
 * The copy of (x, y) inside group `id`'s fundamental domain (see domain()).
 * opts: {aspect} cell height / width for rect, rhombic and oblique lattices (default 1),
 * {skew} how far the oblique lattice's second vector leans along x (default 0.25).
 */
export function fold(id, x, y, opts) {
  const i = indexOf(id), [A, K] = latticeShape(i, opts);
  return foldInto(i, x, y, A, K, [0, 0]);
}

/** The fundamental domain fold() maps into: its corners [[x, y], …], counterclockwise with y up. */
export function domain(id, opts) {
  const i = indexOf(id), [A, K] = latticeShape(i, opts), h = A / 2, r = Math.sqrt(3) / 6;
  switch (i) {
    case 0: return [[0, 0], [1, 0], [1 + K, A], [K, A]];
    case 1: return [[0, 0], [1, 0], [1 + K / 2, h], [K / 2, h]];
    case 2: case 3: return [[0, 0], [0.5, 0], [0.5, A], [0, A]];
    case 8: return [[0, 0], [0.5, 0], [0, h]];
    case 9: return [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]];
    case 10: return [[0, 0], [0.5, 0], [0.5, 0.5]];
    case 11: return [[0, 0], [0.5, 0], [0, 0.5]];
    case 12: return [[0, 0], [0.5, -r], [1, 0], [0.5, r]];
    case 13: return [[0, 0], [0.5, -r], [0.5, r]];
    case 14: case 15: return [[0, 0], [1, 0], [0.5, r]];
    case 16: return [[0, 0], [0.5, 0], [0.5, r]];
    default: return [[0, 0], [0.5, 0], [0.5, h], [0, h]]; // cm, pmm, pmg, pgg
  }
}

/** The area centroid of a polygon [[x, y], …]. */
export function centroid(poly) {
  let a = 0, cx = 0, cy = 0;
  for (let k = 0; k < poly.length; k++) {
    const [x0, y0] = poly[k], [x1, y1] = poly[(k + 1) % poly.length], c = x0 * y1 - x1 * y0;
    a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
  }
  return [cx / (3 * a), cy / (3 * a)];
}
