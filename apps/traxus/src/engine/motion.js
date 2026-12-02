// What the Tiles view shows at a moment of its loop. Pure: the stage, the exports and the
// Node checks all read the same frame from here.
import {plainTile, revealTile, morphTiles, driftShift, colorPeriod, effectiveColoring} from '@studio/core/tiling';
import {shapeTile} from './config.js';

const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** How far the morph has gone (0 = tile A, 1 = tile B) at loop phase p: A → B → A, eased both ways. */
export const morphAt = p => ease(p < 0.5 ? p * 2 : (1 - p) * 2);
/** How far the reveal has gone (0 = plain skeleton, 1 = the tile) at loop phase p: in, hold, out. */
export function revealAt(p) {
  if (p < 0.35) return ease(p / 0.35);
  if (p < 0.6) return 1;
  return ease((1 - p) / 0.4);
}

/** The tile a Morph loops toward: the one captured, else one generated from the Morph seed. */
export function morphTarget(cfg) {
  return cfg.morphTile || shapeTile(cfg.tile.sym, {points: cfg.points, bend: cfg.bend, seed: cfg.morphSeed}, cfg.tile.smooth);
}

/** The plane shift for a Drift at phase p: whole lattice steps (times the coloring's period), so the loop joins up. */
export function driftAt(cfg, p) {
  if (!cfg.drift) return [0, 0];
  const {mode, count} = effectiveColoring(cfg.tile.sym, {mode: cfg.color, count: cfg.colors});
  return driftShift(cfg.tile.sym, p, cfg.drift * colorPeriod(cfg.tile.sym, {mode, count}, cfg.palette.length), cfg.along);
}

/** True when anything in the Tiles settings moves (so the stage needs an animation loop). */
export const tilesMoves = cfg => cfg.motion !== 'none' || cfg.drift > 0 || cfg.spin;

/**
 * The frame at loop phase p (0..1, wrapping): {tile, shift, angle}. The tile the user edits
 * (cfg.tile) is what shows at rest; while a Morph or Reveal plays, every frame is a blend.
 */
export function frameAt(cfg, p = 0) {
  const phase = ((p % 1) + 1) % 1;
  const shift = [cfg.shift[0] + driftAt(cfg, phase)[0], cfg.shift[1] + driftAt(cfg, phase)[1]];
  const angle = cfg.angle + (cfg.spin ? phase * 360 : 0);
  if (cfg.motion === 'morph') return {tile: morphTiles(cfg.tile, morphTarget(cfg), morphAt(phase)), shift, angle};
  if (cfg.motion === 'reveal') return {tile: revealTile(cfg.tile, revealAt(phase)), shift, angle};
  return {tile: cfg.tile, shift, angle};
}
