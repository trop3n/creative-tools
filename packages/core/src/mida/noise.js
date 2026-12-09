// MIDA's randomness: an integer hash and value noise, pure functions of their inputs, so the
// same seed always draws the same picture. The noise can repeat along u and v (from a given
// cell) and along a third, time axis w; that is how MIDA's motions loop exactly.

/** A hash of the integer lattice point (x, y) and seed s, in [0, 1). */
export function hash(x, y, s) {
  let v = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 144269)) | 0;
  v = Math.imul(v ^ (v >>> 13), 1274126177);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}

/** v clamped to [0, 1]. */
export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);

const fade = t => t * t * (3 - 2 * t);
// The seed of the time axis' k-th plane (k = 0 is the plain seed, so w = 0 is plain 2-D noise).
const plane = (s, k) => (k === 0 ? s : (s + Math.imul(k, 0x5bd1e995)) | 0);
// Lattice index i repeated every p cells counting from i0 (p = 0: no repeat).
const wrap = (i, i0, p) => (p > 0 ? i0 + ((((i - i0) % p) + p) % p) : i);

/** 2-D value noise at (u, v) for seed s, in [0, 1], with smoothstep blending. */
export function noise(u, v, s) {
  const i = Math.floor(u), j = Math.floor(v);
  const fu = fade(u - i), fv = fade(v - j);
  const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
  return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
}

/**
 * Value noise that repeats: every `pu` cells along u counting from cell `iu0`, every `pv` along v
 * from `jv0`, and every `pw` along a third axis w from 0. A period of 0 means no repeat. Inside
 * the window [iu0, iu0 + pu) × [jv0, jv0 + pv) at w = 0 it equals noise(u, v, s) exactly.
 */
export function noiseWrapped(u, v, w, s, pu, iu0, pv, jv0, pw) {
  const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w);
  const fu = fade(u - i), fv = fade(v - j), fw = fade(w - k);
  const i0 = wrap(i, iu0, pu), i1 = wrap(i + 1, iu0, pu), j0 = wrap(j, jv0, pv), j1 = wrap(j + 1, jv0, pv);
  const at = sk => {
    const a = hash(i0, j0, sk), b = hash(i1, j0, sk), c = hash(i0, j1, sk), d = hash(i1, j1, sk);
    return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
  };
  const n0 = at(plane(s, wrap(k, 0, pw)));
  if (fw === 0) return n0;
  return n0 + (at(plane(s, wrap(k + 1, 0, pw))) - n0) * fw;
}

/** A small seeded random generator (mulberry32): () => [0, 1). */
export function rngFrom(seed) {
  let a = (seed | 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
