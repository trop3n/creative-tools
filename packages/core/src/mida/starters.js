// MIDA's starters: our own systems, each in the brand colors and each showing off part of the
// tool (shapes, characters, GLYF glyphs, regions, outlines, motion, the pointer).
import {cleanScene} from './model.js';
import {BRAND as B} from './generator.js';

const L = (name, salt, o) => ({name, salt, ...o});

export const STARTERS = Object.freeze([
  {
    id: 'gold-dust', name: 'Gold dust', scene: {
      seed: 2147, background: B.navy, motion: 'evolve', loop: 12,
      layers: [
        L('Mist field', 101, {shape: 'dot', mode: 'fractal', size: 6, gap: 6, cut: 34, range: 70, density: 90, scale: 150, fill: B.mist, mouse: true, mouseStrength: 80}),
        L('Gold bloom', 202, {shape: 'rect', rounding: 60, mode: 'blobs', size: 12, gap: 2, cut: 54, range: 30, scale: 190, fill: B.gold}),
        L('Green threads', 303, {shape: 'rect', mode: 'snakes', size: 4, gap: 2, cut: 70, scale: 230, fill: B.green, speed: 2}),
        L('Sparks', 404, {shape: 'star', mode: 'random', size: 16, gap: 22, density: 22, cut: 40, range: 60, fill: B.white, zone: 'upper', mouse: true, mouseStrength: 70}),
      ],
    },
  },
  {
    id: 'type-shade', name: 'Type shade', scene: {
      seed: 512, background: B.ink, motion: 'slide', along: 'down', loop: 24,
      layers: [
        L('Shading', 101, {shape: 'ascii', chars: '@%#*+=-:.', pick: 'field', aspect: 0.62, mode: 'fractal', size: 18, gap: 2, cut: 22, range: 25, scale: 170, fill: B.mist}),
        // Clears the cells the bits take (same lattice, same field), so they don't print over the shading.
        L('Clearing', 202, {shape: 'rect', aspect: 0.62, mode: 'snakes', size: 18, gap: 2, cut: 70, scale: 140, fill: B.ink}),
        L('Gold bits', 202, {shape: 'binary', aspect: 0.62, mode: 'snakes', size: 18, gap: 2, cut: 70, scale: 140, fill: B.gold}),
      ],
    },
  },
  {
    id: 'survey', name: 'Survey', scene: {
      seed: 88, background: B.white,
      layers: [
        L('Contour, navy', 11, {shape: 'dot', mode: 'snakes', size: 4, gap: 3, cut: 62, scale: 190, fill: B.navy}),
        L('Contour, gold', 22, {shape: 'dot', mode: 'snakes', size: 4, gap: 3, cut: 68, scale: 115, fill: B.gold}),
        L('Fields', 33, {shape: 'rect', mode: 'blobs', size: 7, gap: 5, cut: 45, scale: 260, density: 55, fill: B.green, zone: 'lower'}),
        L('Markers', 44, {shape: 'triangle', mode: 'random', size: 15, gap: 34, density: 30, cut: 45, fill: B.plum, zone: 'orbit'}),
      ],
    },
  },
  {
    id: 'tide-lines', name: 'Tide lines', scene: {
      seed: 1311, background: B.mist, motion: 'slide', along: 'across', loop: 30,
      layers: [
        L('Tide', 101, {shape: 'rect', aspect: 5, mode: 'waves', size: 5, gap: 4, cut: 48, scale: 220, fill: B.navy}),
        L('Crest', 202, {shape: 'triangle', mode: 'fractal', size: 12, gap: 2, cut: 52, range: 50, scale: 130, fill: B.gold, zone: 'cross'}),
        L('Spray', 303, {shape: 'dot', mode: 'random', size: 5, gap: 9, density: 45, cut: 30, fill: B.plum, zone: 'diagonal', mouse: true}),
      ],
    },
  },
  {
    id: 'rings', name: 'Rings', scene: {
      seed: 640, background: B.ink, motion: 'swirl', loop: 10,
      layers: [
        L('Seeds', 101, {shape: 'dot', mode: 'fractal', size: 5, gap: 13, cut: 38, density: 75, fill: B.slate}),
        L('Rings', 202, {shape: 'dot', hollow: true, union: true, width: 2.4, stroke: B.gold, fill: B.gold, mode: 'snakes', size: 32, gap: -9, cut: 68, scale: 160}),
        L('Cores', 303, {shape: 'dot', mode: 'blobs', size: 9, gap: 24, cut: 40, scale: 120, fill: B.green, x: 12, y: 12}),
      ],
    },
  },
  {
    id: 'glyph-garden', name: 'Glyph garden', scene: {
      seed: 777, background: B.white, motion: 'evolve', loop: 16,
      layers: [
        L('Soil', 101, {shape: 'dot', mode: 'random', size: 3, gap: 10, density: 55, cut: 0, fill: B.slate}),
        L('Leaves', 202, {shape: 'glyph', glyphs: ['mida-leaf', 'mida-sprout'], pick: 'random', mode: 'blobs', size: 26, gap: 6, cut: 26, range: 45, scale: 180, fill: B.green}),
        L('Blossoms', 303, {shape: 'glyph', glyphs: ['mida-burst', 'mida-ring'], pick: 'field', mode: 'blobs', size: 22, gap: 10, cut: 55, scale: 140, fill: B.plum}),
      ],
    },
  },
  {
    id: 'halftone', name: 'Halftone', scene: {
      seed: 303, background: B.plum,
      layers: [
        L('Fade', 101, {shape: 'dot', mode: 'gradient', size: 14, gap: 2, cut: 0, range: 100, scale: 130, fill: B.gold}),
        L('Stars', 202, {shape: 'star', mode: 'smooth', size: 12, gap: 16, cut: 62, scale: 90, fill: B.mist, zone: 'upper'}),
      ],
    },
  },
  {
    id: 'signal', name: 'Signal', scene: {
      seed: 4096, background: B.ink, motion: 'slide', along: 'diagonal', loop: 24,
      layers: [
        L('Field', 101, {shape: 'rect', mode: 'blobs', size: 9, gap: 2, cut: 30, scale: 210, fill: B.navy}),
        L('Core', 101, {shape: 'rect', rounding: 100, mode: 'blobs', size: 9, gap: 2, cut: 58, range: 40, scale: 210, fill: B.gold}),
        L('Static', 303, {shape: 'rect', aspect: 3, mode: 'snakes', size: 4, gap: 7, cut: 72, scale: 120, fill: B.mist, speed: 2}),
        L('Beacons', 404, {shape: 'star', mode: 'random', size: 18, gap: 40, density: 35, cut: 20, fill: B.green, mouse: true, mouseStrength: 80}),
      ],
    },
  },
]);

/** A starter's scene, cleaned; `keep` (the frame settings) wins over it. */
export function starterScene(id, keep = {}) {
  const s = STARTERS.find(x => x.id === id) || STARTERS[0];
  return cleanScene({...s.scene, ...keep});
}
