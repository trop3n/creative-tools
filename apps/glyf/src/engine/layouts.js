// GLYF Patterns: whole compositions made by laying out glyphs. A layout places marks (a
// glyph at a position, size and turn, some with a skew) from a few settings, noise fields
// and a seed; the result is drawn as SVG, one copy of each glyph and a <use> per mark,
// or, for pasting into Figma, a plain group per mark with its colors written out.
// Framework-free: scripts/layouts-check.mjs runs every layout in Node.
import {shapeInner} from './shapes.js';

/** Seeded random numbers in 0..1 (mulberry32). */
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A number in 0..1 fixed by (i, seed). */
export function hash1(i, seed) {
  let h = Math.imul(i + 1, 374761393) ^ Math.imul(seed + 7, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Seeded 2D gradient noise, about -1..1. */
export function makeNoise(seed) {
  const r = rng(seed * 7919 + 13), p = Array.from({length: 256}, (_, i) => i), perm = new Uint8Array(512);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const gx = new Float64Array(256), gy = new Float64Array(256);
  for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y), xf = x - X, yf = y - Y, xi = X & 255, yi = Y & 255;
    const g = (ix, iy, dx, dy) => { const h = perm[perm[ix] + iy]; return gx[h] * dx + gy[h] * dy; };
    const n00 = g(xi, yi, xf, yf), n10 = g(xi + 1, yi, xf - 1, yf), n01 = g(xi, yi + 1, xf, yf - 1), n11 = g(xi + 1, yi + 1, xf - 1, yf - 1);
    const u = fade(xf), v = fade(yf), a = n00 + u * (n10 - n00), b = n01 + u * (n11 - n01);
    return (a + v * (b - a)) * 1.5;
  };
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const c01 = v => clamp(v, 0, 1);
const lerp = (a, b, t) => a + (b - a) * t;
const DEG = 180 / Math.PI;
const TAU = Math.PI * 2;
export const MAX_MARKS = 30000;

/* ---------- settings ---------- */
const num = (key, label, min, max, step, def) => ({key, label, min, max, step, def});
const opt = (key, label, options, def) => ({key, label, options, def});
const SEED = num('seed', 'Seed', 1, 999, 1, 1);
const TURNS = def => opt('spin', 'Turns', [{v: 'none', l: 'Upright'}, {v: 'quarter', l: 'Quarters'}], def);
/** How each mark picks its glyph, and (in Palette colors) its color. */
export const PICKS = [{v: 'field', l: 'By field'}, {v: 'random', l: 'Random'}, {v: 'turn', l: 'In turn'}];

/** A square grid of `cols` columns in the inner box, centered. */
function gridIn(c, cols) {
  const cell = Math.min(c.w / cols, c.h / Math.max(1, Math.round(c.h / (c.w / cols))));
  const rows = Math.max(1, Math.round(c.h / cell));
  return {cell, rows, cols, ox: c.x0 + (c.w - cols * cell) / 2, oy: c.y0 + (c.h - rows * cell) / 2};
}
const inBox = (c, x, y, pad = 0) => x >= c.x0 - pad && x <= c.x0 + c.w + pad && y >= c.y0 - pad && y <= c.y0 + c.h + pad;
/** Radial layouts: a circle that fits the box, or one that reaches its corners (marks outside the box are dropped). */
const REACH = opt('reach', 'Reach', [{v: 'fit', l: 'Fit'}, {v: 'fill', l: 'Fill'}], 'fit');
function disc(c, p) {
  const fill = p.reach === 'fill', R = fill ? Math.hypot(c.w, c.h) / 2 : Math.min(c.w, c.h) / 2;
  return {R, cx: c.x0 + c.w / 2, cy: c.y0 + c.h / 2, keep: fill ? (x, y) => inBox(c, x, y) : () => true};
}

/* ---------- the layouts ---------- */
export const TAGS = ['Grid', 'Radial', 'Flow', 'Noise', 'Isometric', 'Distortion', 'Organic', 'Random'];

export const LAYOUTS = [
  {
    id: 'field', name: 'Field grid', tags: ['Grid', 'Noise'], glyphs: ['Disc'], pick: 'field', cpick: 'field',
    about: 'A plain grid read through a field of noise: each glyph swells where the field is high and shrinks away where it is low, and can turn with it.',
    params: [num('cols', 'Columns', 4, 80, 1, 22), num('scale', 'Scale', 0.3, 8, 0.1, 2.2), num('contrast', 'Contrast', 0.5, 4, 0.05, 2.6),
      num('detail', 'Detail', 1, 5, 1, 2), num('min', 'Min size', 0, 1, 0.01, 0.08), num('gap', 'Gap', 0, 0.6, 0.01, 0.08), num('turn', 'Turn', 0, 360, 1, 0), SEED],
    build(p, c) {
      const g = gridIn(c, p.cols), marks = [], sc = p.scale / c.L;
      for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
        const px = g.ox + (x + 0.5) * g.cell, py = g.oy + (y + 0.5) * g.cell;
        const v = c01(0.5 + 0.5 * c.fbm(px * sc, py * sc, p.detail) * p.contrast);
        const s = g.cell * (1 - p.gap) * (p.min + (1 - p.min) * v);
        if (s < g.cell * 0.03) continue;
        marks.push({x: px, y: py, s, r: p.turn * v, v, i: x + y * g.cols});
      }
      return {marks};
    },
  },
  {
    id: 'truchet', name: 'Turn tiles', tags: ['Grid', 'Random'], glyphs: ['Quarter'], pick: 'random', cpick: 'turn',
    about: 'Square tiles in a tight grid, each turned a quarter, a half or three quarters. Arcs and corners line up across the seams into paths and rings.',
    params: [num('cols', 'Columns', 2, 48, 1, 12),
      opt('order', 'Order', [{v: 'random', l: 'Random'}, {v: 'noise', l: 'Noise'}, {v: 'weave', l: 'Weave'}, {v: 'diagonal', l: 'Diagonal'}, {v: 'center', l: 'To centre'}], 'random'),
      num('scale', 'Scale', 0.3, 8, 0.1, 2), num('gap', 'Gap', 0, 0.5, 0.01, 0), SEED],
    build(p, c) {
      const g = gridIn(c, p.cols), marks = [], sc = p.scale / c.L, cx = c.x0 + c.w / 2, cy = c.y0 + c.h / 2;
      for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
        const px = g.ox + (x + 0.5) * g.cell, py = g.oy + (y + 0.5) * g.cell;
        let q;
        if (p.order === 'noise') q = Math.floor(c01(0.5 + 0.7 * c.fbm(px * sc, py * sc, 2)) * 3.999);
        else if (p.order === 'weave') q = [0, 1, 3, 2][(x & 1) + 2 * (y & 1)];
        else if (p.order === 'diagonal') q = (x + y + Math.floor(c.rnd() * 1.2)) & 3;
        else if (p.order === 'center') q = px < cx ? (py < cy ? 2 : 1) : py < cy ? 3 : 0;
        else q = Math.floor(c.rnd() * 4);
        marks.push({x: px, y: py, s: g.cell * (1 - p.gap), r: q * 90, v: q / 3, i: q});
      }
      return {marks};
    },
  },
  {
    id: 'split', name: 'Split', tags: ['Grid', 'Random'], glyphs: ['Disc', 'Quarter', 'Block', 'Ring', 'Plus'], pick: 'random', cpick: 'random',
    about: 'Squares split into four again and again, more where a hidden field asks for it, so big glyphs sit beside drifts of small ones.',
    params: [num('start', 'Start', 1, 8, 1, 3), num('depth', 'Depth', 1, 7, 1, 4), num('split', 'Split', 0, 1, 0.01, 0.68),
      num('field', 'Field', 0, 1, 0.01, 0.35), num('scale', 'Scale', 0.3, 8, 0.1, 2), num('gap', 'Gap', 0, 0.5, 0.01, 0.1), TURNS('quarter'), SEED],
    build(p, c) {
      const g = gridIn(c, p.start), marks = [], sc = p.scale / c.L;
      const go = (x, y, s, d) => {
        const cx = x + s / 2, cy = y + s / 2;
        const f = c01(0.5 + 0.8 * c.fbm(cx * sc, cy * sc, 2)), u = lerp(c.rnd(), 1 - f, p.field);
        if (d < p.depth && u < p.split && marks.length < MAX_MARKS) {
          const h = s / 2;
          go(x, y, h, d + 1); go(x + h, y, h, d + 1); go(x, y + h, h, d + 1); go(x + h, y + h, h, d + 1);
          return;
        }
        marks.push({x: cx, y: cy, s: s * (1 - p.gap), r: p.spin === 'quarter' ? Math.floor(c.rnd() * 4) * 90 : 0, v: d / Math.max(1, p.depth), i: d});
      };
      for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) go(g.ox + x * g.cell, g.oy + y * g.cell, g.cell, 0);
      return {marks};
    },
  },
  {
    id: 'waves', name: 'Wave rows', tags: ['Grid', 'Distortion'], glyphs: ['Pill'], pick: 'field', cpick: 'field',
    about: 'Rows of glyphs riding a wave, each row a little later than the one above. Glyphs swell on the crests and turn to follow the slope.',
    params: [num('rows', 'Rows', 3, 60, 1, 18), num('density', 'Density', 0.3, 3, 0.05, 1.3), num('amp', 'Height', 0, 3, 0.05, 0.9),
      num('length', 'Length', 0.05, 1.5, 0.01, 0.45), num('shift', 'Shift', 0, 1, 0.01, 0.08), num('size', 'Size', 0.1, 2, 0.01, 0.85),
      num('swell', 'Swell', 0, 1, 0.01, 0.6), num('follow', 'Follow', 0, 1, 0.01, 1), num('wobble', 'Wobble', 0, 2, 0.01, 0.3), SEED],
    build(p, c) {
      const marks = [], rs = c.h / p.rows, sp = rs / p.density, n = Math.max(1, Math.floor(c.w / sp)), k = TAU / (p.length * c.L), sc = 1.5 / c.L;
      const ox = c.x0 + (c.w - n * sp) / 2;
      for (let j = 0; j < p.rows; j++) for (let i = 0; i < n; i++) {
        const x = ox + (i + 0.5) * sp, base = c.y0 + (j + 0.5) * rs;
        const ph = k * x + TAU * p.shift * j + p.wobble * TAU * c.fbm(x * sc, base * sc, 2);
        const y = base + p.amp * rs * 0.5 * Math.sin(ph), v = 0.5 + 0.5 * Math.sin(ph);
        // slope from a small step, so the wobble counts too
        const x2 = x + 1, ph2 = k * x2 + TAU * p.shift * j + p.wobble * TAU * c.fbm(x2 * sc, base * sc, 2), y2 = base + p.amp * rs * 0.5 * Math.sin(ph2);
        const s = rs * p.size * (1 - p.swell + p.swell * v);
        if (s < rs * 0.02) continue;
        marks.push({x, y, s, r: p.follow * Math.atan2(y2 - y, 1) * DEG, v, i: j});
      }
      return {marks};
    },
  },
  {
    id: 'lens', name: 'Lens', tags: ['Distortion', 'Grid'], glyphs: ['Disc'], pick: 'field', cpick: 'field',
    about: 'A grid seen through one or more lenses. Glyphs under a lens grow and stretch with the glass; a negative strength pinches them together instead.',
    params: [num('cols', 'Columns', 6, 70, 1, 30), num('lenses', 'Lenses', 1, 6, 1, 1), num('strength', 'Strength', -0.9, 1, 0.01, 0.8),
      num('radius', 'Radius', 0.1, 1, 0.01, 0.42), num('size', 'Size', 0.1, 1.4, 0.01, 0.78), SEED],
    build(p, c) {
      const g = gridIn(c, p.cols), marks = [], R = p.radius * Math.min(c.w, c.h), L = [];
      for (let k = 0; k < p.lenses; k++) {
        const f = k === 0 ? 0.15 : 0.7;
        L.push([c.x0 + c.w * (0.5 + (c.rnd() - 0.5) * f), c.y0 + c.h * (0.5 + (c.rnd() - 0.5) * f)]);
      }
      const warp = (x, y) => {
        let qx = x, qy = y;
        for (const [lx, ly] of L) {
          const dx = x - lx, dy = y - ly, r2 = (dx * dx + dy * dy) / (R * R);
          if (r2 < 1) { const f = p.strength * (1 - r2) * (1 - r2); qx += dx * f; qy += dy * f; }
        }
        return [qx, qy];
      };
      const e = g.cell * 0.25;
      for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
        const px = g.ox + (x + 0.5) * g.cell, py = g.oy + (y + 0.5) * g.cell, [qx, qy] = warp(px, py);
        const [ax, ay] = warp(px + e, py), [bx, by] = warp(px - e, py), [cx, cy] = warp(px, py + e), [dx, dy] = warp(px, py - e);
        const k = [(ax - bx) / (2 * e), (ay - by) / (2 * e), (cx - dx) / (2 * e), (cy - dy) / (2 * e)], det = Math.abs(k[0] * k[3] - k[1] * k[2]);
        marks.push({x: qx, y: qy, s: g.cell * p.size, k, v: c01((Math.sqrt(det) - 0.4) / 1.6), i: x + y});
      }
      // A strong, wide lens pushes the edge rows out of the frame: shrink the whole grid back into the box.
      const cx = c.x0 + c.w / 2, cy = c.y0 + c.h / 2, h = g.cell / 2;
      let fit = 1;
      for (const m of marks) {
        const dx = Math.abs(m.x - cx) + h, dy = Math.abs(m.y - cy) + h;
        fit = Math.min(fit, c.w / 2 / dx, c.h / 2 / dy);
      }
      if (fit < 1) for (const m of marks) { m.x = cx + (m.x - cx) * fit; m.y = cy + (m.y - cy) * fit; m.s *= fit; }
      return {marks};
    },
  },
  {
    id: 'magnets', name: 'Magnets', tags: ['Grid', 'Distortion'], glyphs: ['Pill'], pick: 'field', cpick: 'field',
    about: 'A grid with a few hidden magnets in it. Glyphs turn to point at the nearest pull, drift toward it or away, and shrink as they get close.',
    params: [num('cols', 'Columns', 6, 70, 1, 22), num('magnets', 'Magnets', 1, 7, 1, 3), num('pull', 'Pull', -1, 1, 0.01, 0.35),
      num('reach', 'Reach', 0.05, 1, 0.01, 0.35), num('point', 'Point', 0, 1, 0.01, 1), num('shrink', 'Shrink', 0, 1, 0.01, 0.55), num('size', 'Size', 0.1, 1.4, 0.01, 1.05), SEED],
    build(p, c) {
      const g = gridIn(c, p.cols), marks = [], R = p.reach * Math.min(c.w, c.h), M = [];
      for (let k = 0; k < p.magnets; k++) M.push([c.x0 + c.w * (0.12 + 0.76 * c.rnd()), c.y0 + c.h * (0.12 + 0.76 * c.rnd()), c.rnd() < 0.3 ? -1 : 1]);
      for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
        const px = g.ox + (x + 0.5) * g.cell, py = g.oy + (y + 0.5) * g.cell;
        let fx = 0, fy = 0, inf = 0, best = 0, ang = 0;
        for (const [mx, my, sg] of M) {
          const dx = mx - px, dy = my - py, d = Math.hypot(dx, dy) || 1, w = Math.exp(-(d * d) / (R * R));
          fx += (dx / d) * w * sg; fy += (dy / d) * w * sg; inf = Math.max(inf, w);
          if (w > best) { best = w; ang = Math.atan2(dy, dx) * DEG; }
        }
        const qx = px + fx * p.pull * g.cell * 1.5, qy = py + fy * p.pull * g.cell * 1.5;
        const s = g.cell * p.size * (1 - p.shrink * inf);
        if (s < g.cell * 0.03) continue;
        marks.push({x: qx, y: qy, s, r: p.point * ang, v: inf, i: x + y});
      }
      return {marks};
    },
  },
  {
    id: 'ripples', name: 'Ripples', tags: ['Grid', 'Radial'], glyphs: ['Disc'], pick: 'field', cpick: 'field',
    about: 'Drops fall on a still grid and their rings cross. Where crests meet the glyphs grow; where a crest meets a trough they all but vanish.',
    params: [num('cols', 'Columns', 8, 90, 1, 40), opt('lattice', 'Lattice', [{v: 'hex', l: 'Hex'}, {v: 'square', l: 'Square'}], 'hex'),
      num('drops', 'Drops', 1, 6, 1, 2), num('wave', 'Wave', 0.02, 0.4, 0.005, 0.085), num('fade', 'Fade', 0, 3, 0.01, 0.6), num('min', 'Min size', 0, 1, 0.01, 0.04), num('size', 'Size', 0.1, 1.4, 0.01, 0.95), SEED],
    build(p, c) {
      const marks = [], cell = c.w / p.cols, hex = p.lattice === 'hex', dy = hex ? cell * Math.sqrt(3) / 2 : cell;
      const rows = Math.max(1, Math.floor(c.h / dy)), D = [];
      for (let k = 0; k < p.drops; k++) D.push([c.x0 + c.w * (0.15 + 0.7 * c.rnd()), c.y0 + c.h * (0.15 + 0.7 * c.rnd())]);
      const oy = c.y0 + (c.h - (rows - 1) * dy) / 2, lam = p.wave * c.L;
      for (let j = 0; j < rows; j++) {
        const off = hex && j & 1 ? cell / 2 : 0, n = hex && j & 1 ? p.cols - 1 : p.cols;
        for (let i = 0; i < n; i++) {
          const x = c.x0 + (i + 0.5) * cell + off, y = oy + j * dy;
          let sum = 0;
          for (const [qx, qy] of D) { const d = Math.hypot(x - qx, y - qy); sum += Math.cos((TAU * d) / lam) * Math.exp((-p.fade * d) / c.L); }
          const v = c01(0.5 + (0.5 * sum) / Math.sqrt(p.drops)), s = cell * p.size * (p.min + (1 - p.min) * v);
          if (s < cell * 0.03) continue;
          marks.push({x, y, s, v, i: i + j});
        }
      }
      return {marks};
    },
  },
  {
    id: 'rings', name: 'Rings', tags: ['Radial'], glyphs: ['Half'], pick: 'turn', cpick: 'turn',
    about: 'Glyphs set in concentric rings, as many as fit each one, facing out from the centre or along the ring. Twist turns each ring a little past the last.',
    params: [num('rings', 'Rings', 1, 40, 1, 11), num('density', 'Density', 0.3, 3, 0.05, 1), num('size', 'Size', 0.1, 2, 0.01, 0.9),
      num('twist', 'Twist', 0, 1, 0.01, 0), opt('face', 'Facing', [{v: 'out', l: 'Outward'}, {v: 'along', l: 'Along'}, {v: 'up', l: 'Upright'}], 'out'),
      num('hole', 'Hole', 0, 0.9, 0.01, 0.1), num('jitter', 'Jitter', 0, 1, 0.01, 0), REACH, SEED],
    build(p, c) {
      const marks = [], {R, cx, cy, keep} = disc(c, p), dr = (R * (1 - p.hole)) / p.rings;
      for (let k = 0; k < p.rings; k++) {
        const r = R * p.hole + (k + 0.5) * dr, n = Math.max(1, Math.round((TAU * r) / (dr / p.density))), ph = c.rnd();
        for (let i = 0; i < n; i++) {
          const a = (TAU * (i + p.twist * k + p.jitter * (c.rnd() - 0.5) + (p.jitter ? ph : 0))) / n;
          const rot = p.face === 'out' ? a * DEG + 90 : p.face === 'along' ? a * DEG + 180 : 0, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
          if (keep(x, y)) marks.push({x, y, s: dr * p.size, r: rot, v: p.rings > 1 ? k / (p.rings - 1) : 0.5, i: k});
        }
      }
      return {marks};
    },
  },
  {
    id: 'sunflower', name: 'Sunflower', tags: ['Radial', 'Organic'], glyphs: ['Disc'], pick: 'field', cpick: 'field',
    about: 'Each glyph a fixed angle past the last and a little further out, the way seeds pack in a sunflower head. Nudge the angle off 137.5° and arms appear.',
    params: [num('count', 'Count', 20, 4000, 1, 600), num('angle', 'Angle', 120, 160, 0.01, 137.51), num('size', 'Size', 0.1, 2.5, 0.01, 0.75),
      num('growth', 'Growth', -1, 1, 0.01, 0.3), num('turn', 'Turn', 0, 1, 0.01, 1), num('jitter', 'Jitter', 0, 1, 0.01, 0), REACH, SEED],
    build(p, c) {
      const marks = [], {R, cx, cy, keep} = disc(c, p), base = R * Math.sqrt(Math.PI / p.count) * 1.05 * p.size;
      for (let i = 0; i < p.count; i++) {
        const t = Math.sqrt((i + 0.5) / p.count), a = (i * p.angle) / DEG, r = R * t;
        const s = Math.max(base * 0.05, base * (1 + p.growth * (t * 2 - 1)) * (1 - p.jitter * c.rnd() * 0.8));
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (keep(x, y)) marks.push({x, y, s, r: p.turn * (a * DEG + 90), v: t, i});
      }
      return {marks};
    },
  },
  {
    id: 'burst', name: 'Burst', tags: ['Radial'], glyphs: ['Diamond'], pick: 'field', cpick: 'field',
    about: 'Spokes from the centre, a glyph at each step out. Twist bends the spokes into spiral arms; taper grows the glyphs toward the rim or the hub.',
    params: [num('spokes', 'Spokes', 3, 120, 1, 32), num('steps', 'Steps', 2, 60, 1, 14), num('twist', 'Twist', -2, 2, 0.01, 0.35),
      num('taper', 'Taper', -1, 1, 0.01, 0.7), num('size', 'Size', 0.1, 2, 0.01, 1), num('hole', 'Hole', 0, 0.9, 0.01, 0.12),
      num('stagger', 'Stagger', 0, 1, 0.01, 0), num('ragged', 'Ragged', 0, 1, 0.01, 0), num('turn', 'Turn', 0, 1, 0.01, 1), REACH, SEED],
    build(p, c) {
      const marks = [], {R, cx, cy, keep} = disc(c, p), dr = (R * (1 - p.hole)) / p.steps;
      // Ragged: each spoke stops short by a random number of steps.
      const ends = Array.from({length: p.spokes}, () => p.steps - Math.floor(c.rnd() * p.ragged * p.steps));
      for (let a = 0; a < p.spokes; a++) for (let j = 0; j < ends[a]; j++) {
        const t = (j + 0.5) / p.steps, r = R * p.hole + (j + 0.5) * dr;
        const th = (TAU * (a + p.stagger * (j & 1) * 0.5)) / p.spokes + p.twist * TAU * t;
        const room = Math.min(dr, (TAU * r) / p.spokes), tp = p.taper >= 0 ? lerp(1, t, p.taper) : lerp(1, 1 - t, -p.taper);
        const s = room * p.size * tp;
        if (s < 0.3) continue;
        // facing along the spoke as it bends
        const th2 = th + p.twist * TAU * 0.01, r2 = r + dr * 0.01 * p.steps;
        const dir = Math.atan2(Math.sin(th2) * r2 - Math.sin(th) * r, Math.cos(th2) * r2 - Math.cos(th) * r) * DEG;
        const x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
        if (keep(x, y)) marks.push({x, y, s, r: p.turn * (dir + 90), v: t, i: a});
      }
      return {marks};
    },
  },
  {
    id: 'flowgrid', name: 'Flow field', tags: ['Flow', 'Grid', 'Noise'], glyphs: ['Line'], pick: 'field', cpick: 'field',
    about: 'A grid where every glyph turns to the direction of a smooth, swirling field, like iron filings or wind on a weather map.',
    params: [num('cols', 'Columns', 6, 90, 1, 28), num('scale', 'Scale', 0.3, 8, 0.1, 1.6), num('swirl', 'Swirl', 0.2, 3, 0.01, 1.2),
      num('size', 'Size', 0.1, 2, 0.01, 1.35), num('swell', 'Swell', 0, 1, 0.01, 0.55), num('jitter', 'Jitter', 0, 1, 0.01, 0), SEED],
    build(p, c) {
      const g = gridIn(c, p.cols), marks = [], sc = p.scale / c.L;
      for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
        const px = g.ox + (x + 0.5 + p.jitter * (c.rnd() - 0.5)) * g.cell, py = g.oy + (y + 0.5 + p.jitter * (c.rnd() - 0.5)) * g.cell;
        const a = c.fbm(px * sc, py * sc, 2) * Math.PI * p.swirl, v = c01(0.5 + 0.7 * c.fbm(px * sc + 31.7, py * sc + 17.3, 2));
        const s = g.cell * p.size * (1 - p.swell + p.swell * v);
        if (s < g.cell * 0.03) continue;
        marks.push({x: px, y: py, s, r: a * DEG, v, i: x + y});
      }
      return {marks};
    },
  },
  {
    id: 'streams', name: 'Streams', tags: ['Flow', 'Noise', 'Organic'], glyphs: ['Disc'], pick: 'field', cpick: 'field',
    about: 'Glyphs strung along the streamlines of a flowing field, every line kept a set distance from its neighbours, so the flow fills the frame evenly.',
    params: [num('spacing', 'Spacing', 0.008, 0.1, 0.001, 0.028), num('step', 'Step', 0.3, 2, 0.01, 0.9), num('scale', 'Scale', 0.3, 6, 0.1, 1.3),
      num('length', 'Length', 3, 400, 1, 120), num('size', 'Size', 0.1, 2, 0.01, 0.75), num('taper', 'Taper', 0, 1, 0.01, 0.6),
      num('lines', 'Lines', 0, 0.6, 0.01, 0), SEED],
    build(p, c) {
      const sep = p.spacing * c.L, step = sep * p.step, sc = p.scale / c.L, marks = [], lines = [];
      const ang = (x, y) => c.fbm(x * sc, y * sc, 3) * TAU;
      const cs = sep, gw = Math.ceil(c.W / cs) + 2, gh = Math.ceil(c.H / cs) + 2, grid = new Map();
      const key = (x, y) => (Math.floor(y / cs) + 1) * gw + Math.floor(x / cs) + 1;
      const tooNear = (x, y, d) => {
        const gx = Math.floor(x / cs) + 1, gy = Math.floor(y / cs) + 1, rr = Math.ceil(d / cs), d2 = d * d;
        for (let j = gy - rr; j <= gy + rr; j++) for (let i = gx - rr; i <= gx + rr; i++) {
          if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
          const b = grid.get(j * gw + i); if (!b) continue;
          for (let k = 0; k < b.length; k += 2) { const dx = b[k] - x, dy = b[k + 1] - y; if (dx * dx + dy * dy < d2) return true; }
        }
        return false;
      };
      const seeds = [];
      for (let y = c.y0 + sep / 2; y < c.y0 + c.h; y += sep) for (let x = c.x0 + sep / 2; x < c.x0 + c.w; x += sep) seeds.push([x + (c.rnd() - 0.5) * sep * 0.5, y + (c.rnd() - 0.5) * sep * 0.5]);
      for (let i = seeds.length - 1; i > 0; i--) { const j = Math.floor(c.rnd() * (i + 1)); [seeds[i], seeds[j]] = [seeds[j], seeds[i]]; }
      const half = Math.max(1, Math.floor(p.length / 2));
      let sid = 0;
      for (const [sx, sy] of seeds) {
        if (marks.length >= MAX_MARKS) break;
        if (!inBox(c, sx, sy) || tooNear(sx, sy, sep)) continue;
        const parts = [];
        for (const dir of [1, -1]) {
          const out = [];
          let x = sx, y = sy;
          for (let k = 0; k < half; k++) {
            const a = ang(x, y), nx = x + Math.cos(a) * step * dir, ny = y + Math.sin(a) * step * dir;
            if (!inBox(c, nx, ny) || tooNear(nx, ny, sep * 0.55)) break;
            // don't run back over this line's own points
            let loop = false;
            const own = [...parts[0] || [], ...out];
            for (let q = 0; q < own.length - 3 && !loop; q++) { const dx = own[q][0] - nx, dy = own[q][1] - ny; if (dx * dx + dy * dy < sep * sep * 0.3) loop = true; }
            if (loop || (Math.abs(nx - sx) < 1e-9 && Math.abs(ny - sy) < 1e-9)) break;
            out.push([nx, ny]); x = nx; y = ny;
          }
          parts.push(out);
        }
        const pts = [...parts[1].reverse(), [sx, sy], ...parts[0]];
        if (pts.length < Math.min(3, p.length)) continue;
        for (const [x, y] of pts) { const k = key(x, y); let b = grid.get(k); if (!b) grid.set(k, (b = [])); b.push(x, y); }
        const n = pts.length;
        for (let k = 0; k < n; k++) {
          const [x, y] = pts[k], [x2, y2] = pts[Math.min(n - 1, k + 1)], [x1, y1] = pts[Math.max(0, k - 1)], t = n > 1 ? k / (n - 1) : 0.5;
          const s = sep * p.size * (1 - p.taper * (2 * t - 1) * (2 * t - 1));
          marks.push({x, y, s: Math.max(s, sep * 0.05), r: Math.atan2(y2 - y1, x2 - x1) * DEG, v: t, i: sid});
        }
        if (p.lines > 0 && n > 1) lines.push({pts, w: p.lines * sep});
        sid++;
      }
      return {marks, lines};
    },
  },
  {
    id: 'iso', name: 'Iso blocks', tags: ['Isometric', 'Grid'], glyphs: ['Block'], pick: 'turn', cpick: 'turn',
    about: 'Isometric cubes stacked edge to edge, each face a glyph skewed onto it and shaded by the light. Flip turns some cubes over to read as hollows.',
    params: [num('cols', 'Columns', 2, 30, 1, 8), num('flip', 'Flip', 0, 1, 0.01, 0), num('scale', 'Scale', 0.3, 8, 0.1, 2),
      num('gap', 'Gap', 0, 0.4, 0.01, 0.06), num('shade', 'Shade', 0, 1, 0.01, 0.55), SEED],
    build(p, c) {
      // Whole cubes only, centred in the box: `cols` across, as many rows as fit.
      const marks = [], a = c.w / p.cols / Math.sqrt(3), hw = (a * Math.sqrt(3)) / 2, sc = p.scale / c.L;
      const rows = Math.max(1, Math.floor((c.h - 2 * a) / (1.5 * a)) + 1), oy = c.y0 + (c.h - (rows - 1) * 1.5 * a) / 2;
      // A face: the board's corners (0,0), (100,0), (0,100) go to P0, P1, P3; the gap shrinks it about its middle.
      const face = (P0, P1, P3, v, i, o) => {
        const k = 1 - p.gap, mx = (P1[0] + P3[0]) / 2, my = (P1[1] + P3[1]) / 2;
        const q = P => [mx + (P[0] - mx) * k, my + (P[1] - my) * k], A = q(P0), B = q(P1), D = q(P3);
        marks.push({m: [(B[0] - A[0]) / 100, (B[1] - A[1]) / 100, (D[0] - A[0]) / 100, (D[1] - A[1]) / 100, A[0], A[1]], x: mx, y: my, v, i, o});
      };
      for (let j = 0; j < rows; j++) {
        const off = j & 1 ? hw : 0, n = j & 1 ? p.cols - 1 : p.cols;
        for (let i = 0; i < n; i++) {
          const cx = c.x0 + i * 2 * hw + hw + off, cy = oy + j * 1.5 * a;
          const T = [cx, cy - a], UR = [cx + hw, cy - a / 2], LR = [cx + hw, cy + a / 2], B = [cx, cy + a], LL = [cx - hw, cy + a / 2], UL = [cx - hw, cy - a / 2], C = [cx, cy];
          const f = p.flip > 0 && lerp(c.rnd(), c01(0.5 + 0.8 * c.fbm(cx * sc, cy * sc, 2)), 0.6) < p.flip;
          const lit = 1, mid = 1 - p.shade * 0.45, dark = 1 - p.shade * 0.85;
          if (!f) { face(T, UR, UL, 0, 0, lit); face(UL, C, LL, 0.5, 1, mid); face(C, UR, B, 1, 2, dark); }
          else { face(C, LR, LL, 0, 0, dark); face(UL, T, LL, 0.5, 1, lit); face(T, UR, C, 1, 2, mid); }
        }
      }
      return {marks};
    },
  },
  {
    id: 'scatter', name: 'Scatter', tags: ['Organic', 'Random', 'Noise'], glyphs: ['Ring', 'Disc', 'Plus'], pick: 'random', cpick: 'random',
    about: 'Glyphs thrown at random and kept only where they land clear of the others, big where a field of noise is high and small where it is low.',
    params: [num('count', 'Count', 10, 5000, 1, 900), num('min', 'Min size', 0.004, 0.1, 0.001, 0.012), num('max', 'Max size', 0.01, 0.3, 0.001, 0.07),
      num('scale', 'Scale', 0.3, 8, 0.1, 1.8), num('padding', 'Padding', 0, 1, 0.01, 0.2), num('spin', 'Spin', 0, 180, 1, 0), SEED],
    build(p, c) {
      const marks = [], lo = Math.min(p.min, p.max) * c.L, hi = Math.max(p.min, p.max) * c.L, sc = p.scale / c.L;
      const cs = hi, gw = Math.ceil(c.W / cs) + 2, grid = new Map();
      for (let t = 0; t < p.count * 25 && marks.length < p.count; t++) {
        const x = c.x0 + c.rnd() * c.w, y = c.y0 + c.rnd() * c.h, v = c01(0.5 + 0.8 * c.fbm(x * sc, y * sc, 2)), r = lerp(lo, hi, v) / 2;
        const gx = Math.floor(x / cs) + 1, gy = Math.floor(y / cs) + 1;
        let ok = true;
        for (let j = gy - 1; j <= gy + 1 && ok; j++) for (let i = gx - 1; i <= gx + 1 && ok; i++) {
          const b = grid.get(j * gw + i); if (!b) continue;
          for (const m of b) { const d = Math.hypot(m.x - x, m.y - y); if (d < (m.s / 2 + r) * (1 + p.padding)) { ok = false; break; } }
        }
        if (!ok) continue;
        const m = {x, y, s: r * 2, r: (c.rnd() * 2 - 1) * p.spin, v, i: marks.length};
        marks.push(m);
        const k = gy * gw + gx; let b = grid.get(k); if (!b) grid.set(k, (b = [])); b.push(m);
      }
      return {marks};
    },
  },
  {
    id: 'pack', name: 'Packing', tags: ['Organic'], glyphs: ['Disc', 'Ring'], pick: 'random', cpick: 'random',
    about: 'Each glyph takes the biggest space still free where it lands, so a few large ones settle first and ever smaller ones fill the gaps.',
    params: [num('count', 'Count', 10, 2500, 1, 600), num('max', 'Max size', 0.03, 0.5, 0.001, 0.22), num('min', 'Min size', 0.002, 0.05, 0.001, 0.008),
      num('padding', 'Padding', 0, 0.6, 0.01, 0.12), TURNS('none'), SEED],
    build(p, c) {
      const marks = [], maxR = (p.max * c.L) / 2, minR = (p.min * c.L) / 2, pad = p.padding;
      const cs = Math.max(minR * 6, 8), gw = Math.ceil(c.W / cs) + 2, grid = new Map();
      const add = m => {
        const r = m.s / 2;
        for (let j = Math.floor((m.y - r) / cs) + 1; j <= Math.floor((m.y + r) / cs) + 1; j++)
          for (let i = Math.floor((m.x - r) / cs) + 1; i <= Math.floor((m.x + r) / cs) + 1; i++) { const k = j * gw + i; let b = grid.get(k); if (!b) grid.set(k, (b = [])); b.push(m); }
      };
      for (let t = 0; t < p.count * 60 && marks.length < p.count; t++) {
        const x = c.x0 + c.rnd() * c.w, y = c.y0 + c.rnd() * c.h;
        let r = Math.min(maxR, x - c.x0, c.x0 + c.w - x, y - c.y0, c.y0 + c.h - y);
        if (r < minR) continue;
        // inside another one? cheap reject from this point's own cell first
        const own = grid.get((Math.floor(y / cs) + 1) * gw + Math.floor(x / cs) + 1);
        if (own && own.some(m => Math.hypot(m.x - x, m.y - y) < m.s / 2 * (1 + pad))) continue;
        const seen = new Set();
        const rr = Math.ceil((r + maxR) / cs);
        const gx = Math.floor(x / cs) + 1, gy = Math.floor(y / cs) + 1;
        for (let j = gy - rr; j <= gy + rr && r >= minR; j++) for (let i = gx - rr; i <= gx + rr && r >= minR; i++) {
          const b = grid.get(j * gw + i); if (!b) continue;
          for (const m of b) {
            if (seen.has(m)) continue; seen.add(m);
            const room = (Math.hypot(m.x - x, m.y - y) - (m.s / 2) * (1 + pad)) / (1 + pad);
            if (room < r) r = room;
          }
        }
        if (r < minR) continue;
        const m = {x, y, s: r * 2, r: p.spin === 'quarter' ? Math.floor(c.rnd() * 4) * 90 : 0, v: c01((r - minR) / (maxR - minR || 1)), i: marks.length};
        marks.push(m); add(m);
      }
      return {marks};
    },
  },
];
export const LAYOUT = Object.fromEntries(LAYOUTS.map(l => [l.id, l]));

/** A layout's default settings, its glyph and color picks among them. */
export const layoutDefaults = l => ({...Object.fromEntries(l.params.map(q => [q.key, q.def])), pick: l.pick, cpick: l.cpick});

/** Settings from anywhere (a link, a recipe, storage): known keys only, numbers kept in range. */
export function cleanParams(l, raw) {
  const out = layoutDefaults(l);
  if (!raw || typeof raw !== 'object') return out;
  for (const q of l.params) {
    const v = raw[q.key];
    if (q.options) { if (q.options.some(o => o.v === v)) out[q.key] = v; }
    else if (typeof v === 'number' && Number.isFinite(v)) out[q.key] = clamp(v, q.min, q.max);
  }
  for (const k of ['pick', 'cpick']) if (PICKS.some(o => o.v === raw[k])) out[k] = raw[k];
  return out;
}

/** The canvas for a frame shape: the long side is 1000 units; the margin is a share of the short side. */
export function canvasFor(ratio, margin = 0) {
  const W = ratio >= 1 ? 1000 : Math.round(1000 * ratio), H = ratio >= 1 ? Math.round(1000 / ratio) : 1000, m = clamp(margin, 0, 0.4) * Math.min(W, H);
  return {W, H, x0: m, y0: m, w: W - 2 * m, h: H - 2 * m, L: 1000};
}

/** Run a layout: its marks (and lines, for some) on a W × H canvas. */
export function compose(id, params, ratio = 1, margin = 0) {
  const l = LAYOUT[id] || LAYOUTS[0], p = cleanParams(l, params), c = canvasFor(ratio, margin);
  const noise = makeNoise(p.seed * 31 + 7);
  c.rnd = rng(p.seed * 2654435761 + 1);
  c.noise = noise;
  c.fbm = (x, y, oct = 3) => {
    let s = 0, a = 1, f = 1, n = 0;
    for (let k = 0; k < oct; k++) { s += a * noise(x * f + k * 17.3, y * f - k * 9.1); n += a; a *= 0.5; f *= 2; }
    return s / n;
  };
  const out = l.build(p, c);
  const marks = (out.marks || []).slice(0, MAX_MARKS);
  return {marks, lines: out.lines || [], W: c.W, H: c.H, params: p, layout: l};
}

/** Which of n glyphs (or colors) each mark takes: by its field value, at random (fixed by the seed), or in turn. */
export function assign(marks, n, pick, seed) {
  const out = new Uint16Array(marks.length);
  if (n <= 1) return out;
  for (let k = 0; k < marks.length; k++) {
    const m = marks[k];
    out[k] = pick === 'random' ? Math.floor(hash1(k, seed) * n) % n : pick === 'turn' ? (m.i >>> 0) % n : Math.min(n - 1, Math.floor(c01(m.v) * n));
  }
  return out;
}

/* ---------- SVG ---------- */
const f2 = v => +v.toFixed(2), f4 = v => +v.toFixed(4);
/** The mark's matrix: board (0..100, centred on 50, 50) to canvas. */
export function markMatrix(m) {
  if (m.m) return m.m;
  const s = m.s / 100, sy = s * (m.sy ?? 1), a = ((m.r || 0) * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a);
  let A = co * s, B = si * s, C = -si * sy, D = co * sy;
  if (m.k) { const [ka, kb, kc, kd] = m.k; [A, B, C, D] = [ka * A + kc * B, kb * A + kd * B, ka * C + kc * D, kb * C + kd * D]; }
  return [A, B, C, D, m.x - 50 * (A + C), m.y - 50 * (B + D)];
}
const matrix = M => `matrix(${f4(M[0])} ${f4(M[1])} ${f4(M[2])} ${f4(M[3])} ${f2(M[4])} ${f2(M[5])})`;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The pattern as an SVG document.
 *   glyphs: [{els}] in pick order; ink, paper: colors; palette: colors or null (one ink);
 *   inline: every mark a plain group with its colors written out (for Figma) instead of <use>;
 *   outW, outH: the size in pixels; meta: text kept in <metadata> (GLYF reads it back).
 */
export function patternSVG(res, {glyphs, ink = '#000000', paper = '#ffffff', palette = null, transparent = false, inline = false, outW, outH, prefix = 'p', meta = '', title = ''}) {
  const {marks, lines, W, H, params} = res, n = glyphs.length;
  const gi = assign(marks, n, params.pick, params.seed * 3 + 1), pal = palette && palette.length ? palette : null;
  const ci = pal ? assign(marks, pal.length, params.cpick, params.seed * 5 + 2) : null;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${outW || W}" height="${outH || H}">`];
  if (title) out.push(`<title>${esc(title)}</title>`);
  if (meta) out.push(`<metadata id="glyf-pattern">${esc(meta)}</metadata>`);
  if (!transparent) out.push(`<rect width="${W}" height="${H}" fill="${paper}"/>`);
  if (lines.length) {
    out.push(`<g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">`);
    for (const l of lines) out.push(`<polyline stroke-width="${f2(l.w)}" points="${l.pts.map(q => f2(q[0]) + ',' + f2(q[1])).join(' ')}"/>`);
    out.push('</g>');
  }
  if (!n || !marks.length) { out.push('</svg>'); return out.join('\n'); }
  if (!inline) {
    out.push('<defs>' + glyphs.map((g, i) => `<g id="${prefix}g${i}">${shapeInner(g, prefix + 'g' + i)}</g>`).join('') + '</defs>');
    out.push(`<g color="${ink}">`);
    for (let k = 0; k < marks.length; k++) {
      const m = marks[k];
      out.push(`<use xlink:href="#${prefix}g${gi[k]}" transform="${matrix(markMatrix(m))}"${pal ? ` color="${pal[ci[k]]}"` : ''}${m.o != null && m.o < 1 ? ` opacity="${f2(m.o)}"` : ''}/>`);
    }
    out.push('</g>');
  } else {
    // No <use>, no currentColor: each mark carries its own copy of the glyph in its own color.
    const plain = glyphs.map((g, i) => { const s = shapeInner(g, prefix + 'g' + i); return s.includes('<mask') ? null : s; });
    for (let k = 0; k < marks.length; k++) {
      const m = marks[k], col = pal ? pal[ci[k]] : ink;
      const inner = (plain[gi[k]] || shapeInner(glyphs[gi[k]], `${prefix}m${k}`)).replace(/currentColor/g, col);
      out.push(`<g transform="${matrix(markMatrix(m))}"${m.o != null && m.o < 1 ? ` opacity="${f2(m.o)}"` : ''}>${inner}</g>`);
    }
  }
  out.push('</svg>');
  return out.join('\n');
}
