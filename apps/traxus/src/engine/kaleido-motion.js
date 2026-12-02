// What the Kaleidoscope view shows at a moment of its loop. Pure: the stage, the MP4
// renderer and the Node checks read the same parameters from here.
import {GROUP, groupIndex, latticeShape, latticeB} from '@studio/core/kaleido';

const TAU = Math.PI * 2;
const mod = (a, n) => ((a % n) + n) % n;
const clamp01 = v => Math.min(1, Math.max(0, v));

/** True when anything in the Kaleidoscope settings moves on its own (a still source still animates). */
export const kaleidoMoves = k => k.drift > 0 || k.spin || k.wander > 0;

/** Whether a group's cell takes the Aspect and Lean settings (square and hex cells don't). */
export const takesShape = id => { const g = GROUP[id]; return !!g && g.lattice !== 'square' && g.lattice !== 'hex'; };
export const takesLean = id => GROUP[id]?.lattice === 'oblique';

/**
 * The repeat a Drift moves along, in cell units: the lattice's first vector (1, 0), its second
 * (from the engine's latticeB, so it follows Aspect and Lean) or their sum.
 */
export function driftVector(k) {
  const i = Math.max(0, groupIndex(k.group));
  const [A, K] = latticeShape(i, {aspect: takesShape(k.group) ? k.aspect : 1, skew: takesLean(k.group) ? k.skew : 0});
  const b = latticeB(i, A, K);
  return k.along === 'second' ? [b[0], b[1]] : k.along === 'both' ? [1 + b[0], b[1]] : [1, 0];
}

/**
 * The drawing parameters for loop phase p (0..1) in a W × H picture. Every motion comes back
 * to where it started after one loop: Drift moves a whole number of lattice repeats, Spin makes
 * one full turn and Wander walks the sampled cell round a circle and back.
 */
export function kaleidoParams(k, p = 0, {W = 1920, H = 1080} = {}) {
  const phase = mod(p, 1), long = Math.max(W, H);
  const out = {
    group: k.group,
    cell: k.cell,
    angle: k.angle + (k.spin ? phase * 360 : 0),
    ox: 0,
    oy: 0,
    aspect: takesShape(k.group) ? k.aspect : 1,
    skew: takesLean(k.group) ? k.skew : 0,
    sx: k.sx,
    sy: k.sy,
    size: k.size,
    sangle: k.sangle,
  };
  if (k.drift) {
    // The engine turns an offset o (pixels) into R(-angle)·o / cellPx cell units and takes it
    // modulo the lattice, so o = cellPx · R(angle) · (n · repeat) lands exactly on a repeat.
    const [bx, by] = driftVector(k), n = phase * k.drift, cellPx = k.cell * long;
    const a = (out.angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    out.ox = (cellPx * n * (c * bx - s * by)) / W;
    out.oy = (cellPx * n * (s * bx + c * by)) / H;
  }
  if (k.wander) {
    // A circle a share of the sampled cell across (source units, 0..1), starting where the
    // sampled cell sits and kept on the picture.
    const t = phase * TAU, r = k.wander * 0.25 * k.size;
    out.sx = clamp01(k.sx + (Math.cos(t) - 1) * r);
    out.sy = clamp01(k.sy + Math.sin(t) * r);
  }
  return out;
}
