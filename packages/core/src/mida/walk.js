// The lattice walk: every mark a layer draws at a moment of the loop. One walk feeds the
// Canvas2D painter, the SVG writer and the HTML runtime, so they all draw the same marks.
import {hash} from './noise.js';
import {respondsToPointer} from './model.js';
import {layerGeometry, layerMotion, fieldAt, inside} from './field.js';
import {mosaicPieces} from './mosaic.js';

/** How many glyphs a layer picks from: 2 for Binary, its characters (Mosaic: those it can draw), its GLYF glyphs; 0 for shapes. */
export function glyphCount(layer) {
  if (layer.shape === 'binary') return 2;
  if (layer.shape === 'ascii') return Array.from(layer.chars).length;
  if (layer.shape === 'mosaic') return mosaicPieces(layer.chars).length;
  if (layer.shape === 'glyph') return layer.glyphs.length;
  return 0;
}

/** The pointer's reach: a circle of this many pattern units on a W × H frame. */
export const pointerRadius = (W, H) => Math.min(W, H) * 0.18;

/**
 * Walk a layer's lattice and call emit(x, y, w, h, g, f, i, j) for every mark it draws, bottom
 * row first: the mark's centre and size in pattern units, its glyph index g (-1 for shapes),
 * its field value f and lattice cell. Returns the number of marks.
 *
 * env: {W, H, t (loop phase 0..1), pointer ({x, y} in pattern units, or null), picture
 * ({w, h, data: Uint8Array}, or null)}. A mark appears where the cell passes the density
 * draw, lies in the region and the field reaches the threshold; variation shrinks it with the
 * field. Near the pointer (layers that respond to it), marks show more often, outside the
 * region too, and extra marks fill in between the cells.
 */
export function walkLayer(layer, sc, env, emit) {
  const {W, H} = env, pic = env.picture || null;
  if (!layer.density || (layer.mode === 'image' && !pic)) return 0;
  const n = glyphCount(layer);
  if ((layer.shape === 'glyph' || layer.shape === 'mosaic') && !n) return 0;
  const s = sc.seed + layer.salt, geo = layerGeometry(layer, W, H), {w, h, dx, dy} = geo;
  const m = layerMotion(layer, sc, geo, env.t || 0);
  const pointer = env.pointer || null, strength = pointer && respondsToPointer(layer) ? layer.mouseStrength / 100 : 0;
  const radius = pointerRadius(W, H), r2 = radius * radius;
  const density = layer.density / 100, cut = layer.cut / 100, range = layer.range / 100, byField = layer.pick === 'field';
  let count = 0;
  const boostAt = (x, y) => {
    if (!strength) return 0;
    const mx = x - pointer.x, my = y - pointer.y, d2 = mx * mx + my * my;
    return d2 < r2 ? strength * (1 - Math.sqrt(d2) / radius) ** 2 : 0;
  };
  const add = (x, y, i, j, thr) => {
    const f = fieldAt(layer, m, x, y, i, j, s, W, H, pic);
    if (f < thr) return;
    const k = 1 - (1 - f) * range;
    if (h * k < 0.35) return;
    let g = -1;
    if (n) g = byField ? Math.min(n - 1, Math.floor((1 - (thr < 1 ? (f - thr) / (1 - thr) : 0)) * n)) : Math.floor(hash(i, j, s + 34) * n);
    count++;
    emit(x, y, w * k, h * k, g, f, i, j);
  };
  for (let j = geo.j0; j <= geo.j1; j++) {
    const y = j * dy + layer.y;
    for (let i = geo.i0; i <= geo.i1; i++) {
      const x = i * dx + layer.x;
      const boost = boostAt(x, y), inRegion = inside(layer.zone, x, y, s, W, H);
      if (!inRegion && !boost) continue;
      const near = density + (1 - density) * boost;
      // Outside the region only the pointer's reach can show a mark.
      if (hash(i, j, s + 1) >= (inRegion ? near : near * boost)) continue;
      add(x, y, i, j, layer.mode === 'image' ? cut : cut * (1 - 0.65 * boost));
    }
  }
  // Extra marks halfway between cells near the pointer, so dense layers fill in without moving.
  if (strength && cut < 1) {
    const x0 = layer.x + dx / 2, y0 = layer.y + dy / 2, chance = density * density * (1 - cut);
    for (let j = Math.ceil((Math.max(0, pointer.y - radius) - y0) / dy); j <= (Math.min(H, pointer.y + radius) - y0) / dy; j++) {
      for (let i = Math.ceil((Math.max(0, pointer.x - radius) - x0) / dx); i <= (Math.min(W, pointer.x + radius) - x0) / dx; i++) {
        const x = i * dx + x0, y = j * dy + y0;
        if (hash(i, j, s + 59) < chance * boostAt(x, y)) add(x, y, i + 6187, j + 4051, cut);
      }
    }
  }
  return count;
}

/** Every mark of a layer as an array of {x, y, w, h, g, f, i, j} (for checks and small jobs). */
export function layerMarks(layer, sc, env) {
  const out = [];
  walkLayer(layer, sc, env, (x, y, w, h, g, f, i, j) => out.push({x, y, w, h, g, f, i, j}));
  return out;
}
