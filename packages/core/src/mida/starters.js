// MIDA's starters: our own systems, each in the brand colors and each showing off part of the
// tool (shapes, characters, Mosaic, GLYF glyphs, regions, outlines, long bars, motion, the pointer).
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
        L('Sparks', 404, {shape: 'star', mode: 'random', size: 16, gap: 22, density: 22, cut: 40, range: 60, fill: B.mist, zone: 'upper', mouse: true, mouseStrength: 70}),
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
      seed: 88, background: B.mist,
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
      seed: 777, background: B.mist, motion: 'evolve', loop: 16,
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
        // Scan lines: one bar per row, wider than any frame (so no seams), still while the field slides.
        L('Scan lines', 909, {shape: 'rect', aspect: 5000, size: 2, gap: 5, mode: 'random', cut: 0, fill: B.ink}),
        L('Static', 303, {shape: 'rect', aspect: 3, mode: 'snakes', size: 4, gap: 7, cut: 72, scale: 120, fill: B.mist, speed: 2}),
        L('Beacons', 404, {shape: 'star', mode: 'random', size: 18, gap: 40, density: 35, cut: 20, fill: B.green, mouse: true, mouseStrength: 80}),
      ],
    },
  },
  {
    id: 'pixel-bloom', name: 'Pixel bloom', scene: {
      seed: 318, background: B.mist, motion: 'evolve', loop: 14,
      layers: [
        // Three cuts of one field (same lattice, same salt): each bloom sits inside the last.
        L('Outer petals', 7, {shape: 'rect', rounding: 56, mode: 'blobs', size: 14, gap: 2, cut: 8, scale: 180, fill: B.gold}),
        L('Inner petals', 7, {shape: 'rect', rounding: 56, mode: 'blobs', size: 14, gap: 2, cut: 40, scale: 180, fill: B.plum}),
        L('Hearts', 7, {shape: 'rect', rounding: 56, mode: 'blobs', size: 14, gap: 2, cut: 72, scale: 180, fill: B.navy}),
        L('Pollen', 88, {shape: 'dot', mode: 'random', size: 8, gap: 8, density: 8, cut: 0, x: 3, y: 3, fill: B.green, mouse: true, mouseStrength: 60}),
      ],
    },
  },
  {
    id: 'night-bloom', name: 'Night bloom', scene: {
      seed: 2071, background: B.ink, motion: 'slide', along: 'diagonal', loop: 20,
      layers: [
        L('Outer petals', 9, {shape: 'rect', rounding: 70, mode: 'blobs', size: 12, gap: 3, cut: 10, scale: 160, fill: B.plum}),
        L('Inner petals', 9, {shape: 'rect', rounding: 70, mode: 'blobs', size: 12, gap: 3, cut: 40, scale: 160, fill: B.green}),
        L('Hearts', 9, {shape: 'rect', rounding: 70, mode: 'blobs', size: 12, gap: 3, cut: 70, scale: 160, fill: B.gold}),
        L('Fireflies', 99, {shape: 'dot', mode: 'random', size: 6, gap: 9, density: 6, cut: 0, x: 4, y: 4, fill: B.mist, mouse: true, mouseStrength: 80}),
      ],
    },
  },
  {
    id: 'weave', name: 'Weave', scene: {
      seed: 46, background: B.mist, motion: 'slide', along: 'across', loop: 24,
      layers: [
        L('Warp', 101, {shape: 'rect', aspect: 0.3, size: 24, gap: 4, mode: 'waves', cut: 42, scale: 180, fill: B.navy}),
        L('Weft', 202, {shape: 'rect', aspect: 3.4, size: 6, gap: 5, mode: 'waves', cut: 50, scale: 150, fill: B.gold}),
        L('Knots', 303, {shape: 'rect', size: 5, gap: 22, mode: 'smooth', cut: 50, scale: 90, fill: B.ink}),
      ],
    },
  },
  {
    id: 'route-map', name: 'Route map', scene: {
      seed: 377, background: B.mist,
      layers: [
        L('Hatching', 101, {shape: 'rect', aspect: 0.21, size: 19, gap: 3, mode: 'blobs', cut: 50, fill: B.green}),
        L('Districts', 202, {shape: 'dot', mode: 'blobs', zone: 'upper', cut: 40, size: 34, gap: -5, fill: B.plum}),
        L('Markers', 303, {shape: 'triangle', mode: 'snakes', zone: 'lower', cut: 72, size: 19, gap: 3, fill: B.plum}),
        L('Stops', 404, {shape: 'dot', mode: 'snakes', zone: 'lower', cut: 78, size: 21, gap: 2, fill: B.navy, mouse: true, mouseStrength: 70}),
        L('Route rings', 505, {shape: 'dot', mode: 'snakes', size: 41, gap: -12, cut: 70, density: 70, width: 2.6, fill: B.mist, stroke: B.plum, union: true}),
      ],
    },
  },
  {
    id: 'column-rain', name: 'Column rain', scene: {
      seed: 19, background: B.ink, motion: 'slide', along: 'down', loop: 16,
      layers: [
        L('Bars', 11, {shape: 'ascii', chars: '|', size: 36, aspect: 0.5, gap: 0, width: 3, fill: B.gold, stroke: B.gold, mode: 'waves', scale: 150, cut: 60}),
        L('Rain', 12, {shape: 'ascii', chars: '\\', size: 36, aspect: 0.5, gap: 0, fill: B.mist, mode: 'snakes', scale: 170, cut: 74, speed: 2}),
        L('Hatch', 13, {shape: 'ascii', chars: '/', size: 36, aspect: 0.5, gap: 0, fill: B.green, mode: 'blobs', scale: 120, cut: 56, zone: 'lower'}),
        L('Sun blocks', 21, {shape: 'rect', size: 36, aspect: 0.5, gap: 0, mode: 'random', cut: 0, density: 3, fill: B.gold}),
        L('Plum blocks', 22, {shape: 'rect', size: 36, aspect: 0.5, gap: 0, mode: 'random', cut: 0, density: 3, fill: B.plum}),
        L('Slate blocks', 23, {shape: 'rect', size: 36, aspect: 0.5, gap: 0, mode: 'random', cut: 0, density: 3, fill: B.slate}),
      ],
    },
  },
  {
    id: 'star-lattice', name: 'Star lattice', scene: {
      seed: 913, background: B.plum, motion: 'swirl', loop: 12,
      layers: [
        L('Field', 101, {shape: 'dot', mode: 'random', cut: 0, size: 3, gap: 15, density: 70, range: 60, x: 6, y: 6, fill: B.mist}),
        L('Stars', 202, {shape: 'star', mode: 'blobs', size: 28, gap: 5, range: 55, cut: 24, scale: 150, fill: B.gold, mouse: true, mouseStrength: 60}),
      ],
    },
  },
  {
    id: 'teletext', name: 'Teletext', scene: {
      seed: 41, background: B.mist, motion: 'evolve', loop: 24,
      layers: [
        // Five block colors, each with Mosaic pieces on the same lattice and field (a shared salt),
        // so every piece sits inside its own color.
        L('Slate blocks', 61, {shape: 'rect', mode: 'fractal', scale: 120, cut: 46, size: 24, gap: 0, fill: B.slate}),
        L('Arrows', 61, {shape: 'mosaic', chars: '→↗↘↙←↑', mode: 'fractal', scale: 120, cut: 46, size: 24, gap: 0, fill: B.mist}),
        L('Plum blocks', 11, {shape: 'rect', mode: 'blobs', scale: 200, cut: 46, size: 24, gap: 0, fill: B.plum}),
        L('Box lines', 11, {shape: 'mosaic', chars: '┏┳┣╋┛┗', mode: 'blobs', scale: 200, cut: 46, size: 24, gap: 0, fill: B.mist}),
        L('Navy blocks', 23, {shape: 'rect', mode: 'blobs', scale: 170, cut: 60, size: 24, gap: 0, fill: B.navy}),
        L('Marks', 23, {shape: 'mosaic', chars: '·-+*', mode: 'blobs', scale: 170, cut: 60, size: 24, gap: 0, fill: B.gold}),
        L('Gold blocks', 37, {shape: 'rect', mode: 'waves', scale: 170, cut: 80, size: 24, gap: 0, fill: B.gold}),
        L('Halves', 37, {shape: 'mosaic', chars: '▀▄=', mode: 'waves', scale: 170, cut: 80, size: 24, gap: 0, fill: B.ink}),
        L('Ink blocks', 51, {shape: 'rect', mode: 'snakes', scale: 160, cut: 70, size: 24, gap: 0, fill: B.ink}),
        L('Diagonals', 51, {shape: 'mosaic', chars: '╱╲▚', mode: 'snakes', scale: 160, cut: 70, size: 24, gap: 0, fill: B.slate}),
      ],
    },
  },
  {
    id: 'atlas', name: 'Atlas', scene: {
      seed: 59, background: B.ink,
      layers: [
        L('Forest', 1, {shape: 'rect', size: 13, gap: 2, mode: 'blobs', scale: 300, cut: 34, fill: B.green}),
        L('Clearings', 2, {shape: 'star', size: 9, gap: 6, x: 2, y: 2, mode: 'fractal', scale: 70, cut: 52, fill: B.ink}),
        L('Districts', 3, {shape: 'rect', rounding: 56, size: 13, gap: 2, mode: 'fractal', scale: 90, cut: 66, fill: B.plum}),
        L('Farmland', 4, {shape: 'rect', size: 13, gap: 2, mode: 'fractal', scale: 70, cut: 62, zone: 'upper', fill: B.gold}),
        L('Industry', 5, {shape: 'mosaic', chars: '×', size: 19, gap: -4, mode: 'snakes', scale: 150, cut: 78, zone: 'lower', fill: B.mist}),
        L('Water', 6, {shape: 'dot', hollow: true, width: 2, stroke: B.mist, fill: B.mist, size: 9, gap: 6, x: 2, y: 2, mode: 'snakes', scale: 220, cut: 72}),
        L('Landmarks', 7, {shape: 'dot', hollow: true, width: 3.5, stroke: B.gold, fill: B.gold, size: 22, gap: 70, mode: 'random', density: 55, cut: 50, x: 46, y: 31, mouse: true, mouseStrength: 70}),
      ],
    },
  },
]);

/** A starter's scene, cleaned; `keep` (the frame settings) wins over it. */
export function starterScene(id, keep = {}) {
  const s = STARTERS.find(x => x.id === id) || STARTERS[0];
  return cleanScene({...s.scene, ...keep});
}
