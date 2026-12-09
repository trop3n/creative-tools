// What a layer samples: its lattice, the motion of its noise at a moment of the loop, its
// scalar field (eight modes) and its region. All pure; the lattice walk is in walk.js.
import {hash, noise, noiseWrapped, clamp01} from './noise.js';
import {takesAspect, isAnimated} from './model.js';

/**
 * A layer's lattice in pattern units: the mark size (w × h at full size), the pitch (dx, dy)
 * and the index ranges i0..i1, j0..j1 that cover the frame W × H, oversized marks included.
 */
export function layerGeometry(layer, W, H) {
  const w = layer.size * (takesAspect(layer.shape) ? layer.aspect : 1), h = layer.size;
  const dx = Math.max(3, w + layer.gap), dy = Math.max(3, h + layer.gap);
  return {
    w, h, dx, dy,
    i0: Math.floor((-w - layer.x) / dx), i1: Math.floor((W + w - layer.x) / dx),
    j0: Math.floor((-h - layer.y) / dy), j1: Math.floor((H + h - layer.y) / dy),
  };
}

const STILL = Object.freeze({du: 0, dv: 0, w: 0, pu: 0, iu0: 0, pv: 0, jv0: 0, pw: 0, wave: 0, wrapped: false});
export const SWIRL_RADIUS = 0.45; // noise cells

/**
 * How a layer's noise has moved at loop phase t (0..1). Every motion is back where it started
 * at t = 1, and is exactly the still field at t = 0:
 * - slide: the noise repeats just outside the lattice's reach and slides `speed` whole repeats;
 * - swirl: the noise circles `speed` times on a small circle;
 * - evolve: the noise travels `speed`·2 cells along a time axis that repeats after them.
 * `wave` is the phase the Waves field adds to its stripes (whole turns over the loop).
 */
export function layerMotion(layer, sc, geo, t) {
  if (!isAnimated(layer, sc)) return STILL;
  const k = layer.speed, turn = 2 * Math.PI * k * t;
  if (sc.motion === 'swirl') {
    const du = SWIRL_RADIUS * (Math.cos(turn) - 1), dv = SWIRL_RADIUS * Math.sin(turn);
    return {...STILL, du, dv, wave: 3 * dv + du};
  }
  if (sc.motion === 'evolve') return {...STILL, w: 2 * k * t, pw: 2 * k, wave: turn, wrapped: true};
  // slide: the window of noise cells the lattice samples (and the next one) repeats.
  const umin = (geo.i0 * geo.dx + layer.x) / layer.scale, umax = (geo.i1 * geo.dx + layer.x) / layer.scale;
  const vmin = (geo.j0 * geo.dy + layer.y) / layer.scale, vmax = (geo.j1 * geo.dy + layer.y) / layer.scale;
  const iu0 = Math.floor(umin), pu = Math.floor(umax) + 2 - iu0, jv0 = Math.floor(vmin), pv = Math.floor(vmax) + 2 - jv0;
  const du = sc.along === 'down' ? 0 : -k * pu * t, dv = sc.along === 'across' ? 0 : -k * pv * t;
  return {du, dv, w: 0, pu, iu0, pv, jv0, pw: 0, wave: turn, wrapped: true};
}

// Octave `oct` of the layer's noise at (u, v), moved by m.
function octave(m, u, v, oct, s) {
  return m.wrapped
    ? noiseWrapped(oct * (u + m.du), oct * (v + m.dv), oct * m.w, s, oct * m.pu, oct * m.iu0, oct * m.pv, oct * m.jv0, oct * m.pw)
    : noise(oct * (u + m.du), oct * (v + m.dv), s);
}

/**
 * The layer's field at pattern point (x, y), lattice cell (i, j), seed s, in [0, 1] (turned over
 * when the layer inverts it). `pic` is the scene's picture as {w, h, data: Uint8Array of
 * darkness} (Picture mode), or null.
 */
export function fieldAt(layer, m, x, y, i, j, s, W, H, pic) {
  const f = rawField(layer, m, x, y, i, j, s, W, H, pic);
  return layer.invert ? 1 - f : f;
}

function rawField(layer, m, x, y, i, j, s, W, H, pic) {
  const mode = layer.mode;
  if (mode === 'random') return hash(i, j, s + 19);
  if (mode === 'image') {
    if (!pic) return 0;
    const r = Math.min(pic.h - 1, Math.max(0, Math.floor((y / H) * pic.h))), c = Math.min(pic.w - 1, Math.max(0, Math.floor((x / W) * pic.w)));
    return pic.data[r * pic.w + c] / 255;
  }
  const u = x / layer.scale, v = y / layer.scale, n = octave(m, u, v, 1, s);
  switch (mode) {
    case 'smooth': return n;
    case 'fractal': return n * 0.62 + octave(m, u, v, 2, s + 8) * 0.26 + octave(m, u, v, 4, s + 12) * 0.12;
    case 'blobs': return clamp01((n + 0.25 * octave(m, u, v, 2, s + 3) - 0.41) * 2.3);
    case 'snakes': return clamp01(1 - Math.abs(n + 0.16 * octave(m, u, v, 2, s + 9) - 0.56) * 6);
    case 'waves': return clamp01(0.55 + 0.33 * Math.sin(3 * v + u + 5 * n + m.wave) + 0.35 * (n - 0.5));
    case 'gradient': return clamp01(1.18 - (1.55 * y) / H + 1.15 * (n - 0.5));
    default: return n;
  }
}

/** Whether pattern point (x, y) is inside a region (seed s wobbles its edges a little). */
export function inside(zone, x, y, s, W, H) {
  if (zone === 'full') return true;
  let u = x / W, v = y / H;
  const wobble = 0.085 * (noise(u * 7, v * 7, s) - 0.5);
  u += wobble;
  v += wobble;
  switch (zone) {
    case 'diagonal': return Math.abs(v - (0.19 + 0.65 * u + 0.1 * Math.sin(u * 8))) < 0.06 + 0.1 * Math.sin(u * 3) ** 2;
    case 'upper': return ((u - 0.43) / 0.41) ** 2 + ((v - 0.2) / 0.22) ** 2 < 1;
    case 'lower': return ((u - 0.51) / 0.39) ** 2 + ((v - 0.71) / 0.19) ** 2 < 1;
    case 'cross': return Math.abs(v - (0.64 - 0.28 * u + 0.11 * Math.sin(u * 9))) < 0.1;
    case 'orbit': return ((u - 0.51) / 0.42) ** 2 + ((v - 0.48) / 0.34) ** 2 < 1;
    default: return true;
  }
}
