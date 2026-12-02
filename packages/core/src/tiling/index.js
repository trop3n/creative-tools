// @studio/core/tiling: interlocking tiles (Escher-style) for TRAXUS. Framework-free.
//   symmetries.js  the 16 symmetries (skeletons and edge rules), in 7 families
//   tile.js        the tile: bent edges, outline, editing, checks, generate, morph
//   layout.js      filling a frame, lattice and orientations, coloring, drift
//   svg.js         SVG export
import {symmetry} from './symmetries.js';
import {tilePolygon} from './tile.js';
import {viewMatrix, fillFrame, colorer} from './layout.js';

export * from './symmetries.js';
export * from './tile.js';
export * from './layout.js';
export * from './svg.js';
export {IDENTITY, mul, inv, apply, det, translate, rotate, scale, mapSegment, polygonArea, inside} from './geom.js';

/**
 * Everything needed to draw a frame: {view, unit, tiles: [{m, k, u, v, c}], clipped}.
 * opts: tile, w, h, across (tiles along the long side), angle (degrees), shift (tile units,
 * for drift), coloring ({mode, count, seed}), paletteSize, max (copies), reach.
 */
export function planTiling({tile, w, h, across = 6, angle = 0, shift = [0, 0], coloring = {}, paletteSize = 4, max, reach}) {
  const view = viewMatrix(tile.sym, w, h, {across, angle, shift});
  const {tiles, clipped} = fillFrame(tile, w, h, view, {max, reach});
  const color = colorer(tile.sym, coloring, paletteSize);
  for (const t of tiles) t.c = color(t);
  return {view, unit: Math.hypot(view[0], view[1]), tiles, clipped};
}

/** The tile's bounding box [x0, y0, x1, y1] in tile units. */
export function tileBox(tile) {
  const p = tilePolygon(tile, 8);
  const xs = p.map(v => v[0]), ys = p.map(v => v[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** Short facts for a symmetry's menu entry: "C3C3C3C3C3C3 · 3-way". */
export const symmetryHint = id => { const s = symmetry(id); return `${s.heesch} · ${s.familyLabel}`; };
