// New systems: random layers and whole scenes from a seeded random generator, in the brand
// colors or any palette. Layer 0 is a carpet over the whole frame; later layers are accents.
import {rngFrom} from './noise.js';
import {SHAPES, ZONES, MAX_SEED, cleanLayer, isGlyphShape} from './model.js';
import {MOSAIC_SETS} from './mosaic.js';

export const BRAND = Object.freeze({navy: '#00304e', ink: '#242222', mist: '#dfdfdf', slate: '#505050', plum: '#4c3046', gold: '#c99530', green: '#90a344'});
const B = BRAND;
/** Backgrounds and the brand colors that read on them. */
export const BRAND_SETS = Object.freeze([
  {bg: B.navy, colors: [B.gold, B.mist, B.green]},
  {bg: B.ink, colors: [B.gold, B.mist, B.green, B.slate]},
  {bg: B.mist, colors: [B.navy, B.plum, B.gold, B.green, B.ink, B.slate]},
  {bg: B.plum, colors: [B.gold, B.mist, B.green]},
  {bg: B.gold, colors: [B.navy, B.ink, B.mist, B.plum]},
]);

const SHAPE_WEIGHTS = {rect: 5, dot: 3, triangle: 2, star: 1, ascii: 1, binary: 0.5, mosaic: 1, glyph: 1.5};
const MODE_WEIGHTS = {fractal: 3, blobs: 3, smooth: 2, snakes: 2, waves: 2, gradient: 1, random: 1};
const CUTS = {snakes: [55, 80], blobs: [15, 50], random: [0, 40], gradient: [0, 25]};
const CHAR_SETS = ['@%#*+=-:.', '0123456789', '#+=-.', '/\\|', '+-', '×+·'];
const ADJECTIVES = {random: 'Scattered', smooth: 'Soft', fractal: 'Fractal', snakes: 'Winding', blobs: 'Clustered', waves: 'Drifting', gradient: 'Fading', image: 'Pictured'};
const NOUNS = {dot: 'dots', triangle: 'triangles', rect: 'bars', star: 'stars', binary: 'bits', ascii: 'characters', mosaic: 'tiles', glyph: 'glyphs'};

const between = (rng, a, b) => a + (b - a) * rng();
const chance = (rng, p) => rng() < p;
const pickOne = (rng, list) => list[Math.floor(rng() * list.length)];
function weighted(rng, table) {
  const entries = Object.entries(table).filter(([, w]) => w > 0);
  let r = rng() * entries.reduce((a, [, w]) => a + w, 0);
  for (const [k, w] of entries) if ((r -= w) < 0) return k;
  return entries[entries.length - 1][0];
}
const OTHER_ZONES = Object.keys(ZONES).filter(z => z !== 'full');

/** A name from the layer's field and shape ("Winding bars"), not one of `taken`. */
export function layerName(layer, taken = []) {
  const noun = layer.shape === 'rect' && layer.aspect > 0.67 && layer.aspect < 1.5 ? 'blocks' : NOUNS[layer.shape] || 'marks';
  const base = `${ADJECTIVES[layer.mode] || 'Soft'} ${noun}`;
  let name = base;
  for (let n = 2; taken.includes(name); n++) name = `${base} ${n}`;
  return name;
}

/**
 * A random layer. opts: {colors (fills to choose from), avoid (colors other layers use),
 * glyphIds (GLYF glyphs it may use; none: no glyph layers), first (a carpet: whole frame, full
 * density), taken (names in use)}.
 */
export function randomLayer(rng, {colors = BRAND_SETS[0].colors, avoid = [], glyphIds = [], first = false, taken = []} = {}) {
  const shape = weighted(rng, glyphIds.length ? SHAPE_WEIGHTS : {...SHAPE_WEIGHTS, glyph: 0});
  const mode = weighted(rng, MODE_WEIGHTS), glyphy = isGlyphShape(shape);
  const size = Math.round(Math.exp(between(rng, Math.log(glyphy ? 12 : 4), Math.log(44))));
  const free = colors.filter(c => !avoid.includes(c)), fill = pickOne(rng, free.length ? free : colors);
  const hollow = !glyphy && chance(rng, 0.14);
  const [c0, c1] = CUTS[mode] || [25, 60];
  const layer = {
    shape, mode, fill, stroke: fill, hollow,
    width: hollow ? Math.round(between(rng, 1.2, 3) * 10) / 10 : 0,
    union: hollow && chance(rng, 0.5),
    size,
    // Mosaic pieces join up across cells with no gap, so most mosaic layers get none.
    gap: shape === 'mosaic' && chance(rng, 0.6) ? 0 : Math.round(size * between(rng, shape === 'mosaic' ? 0.05 : -0.15, 0.6)),
    range: chance(rng, 0.4) ? 0 : Math.round(between(rng, 25, 100)),
    density: chance(rng, 0.7) ? 100 : Math.round(between(rng, 40, 95)),
    scale: Math.round(between(rng, 60, 260)),
    cut: Math.round(between(rng, c0, c1)),
    zone: chance(rng, 0.65) ? 'full' : pickOne(rng, OTHER_ZONES),
    aspect: shape === 'ascii' ? 0.62 : shape === 'mosaic' ? 1 : shape === 'rect' && chance(rng, 0.5) ? Math.round(Math.exp(between(rng, Math.log(0.2), Math.log(4))) * 100) / 100 : 1,
    rounding: shape === 'rect' && chance(rng, 0.4) ? Math.round(between(rng, 20, 85)) : 0,
    chars: shape === 'mosaic' ? pickOne(rng, MOSAIC_SETS).chars : pickOne(rng, CHAR_SETS),
    glyphs: shape === 'glyph' ? Array.from({length: 1 + Math.floor(rng() * Math.min(3, glyphIds.length))}, () => pickOne(rng, glyphIds)).filter((g, i, a) => a.indexOf(g) === i) : [],
    pick: shape === 'ascii' || shape === 'mosaic' || shape === 'glyph' ? (chance(rng, 0.5) ? 'field' : 'random') : 'random',
    speed: chance(rng, 0.2) ? 2 : 1,
    x: Math.round(between(rng, 0, size)),
    y: Math.round(between(rng, 0, size)),
    salt: Math.floor(rng() * MAX_SEED),
  };
  if (first) Object.assign(layer, {zone: 'full', density: 100});
  return cleanLayer({...layer, name: layerName(layer, taken)});
}

/** A palette as {bg, colors}: a brand set, or any colors (the darkest or lightest becomes the background). */
export function paletteSet(rng, colors) {
  if (!colors || colors.length < 2) return pickOne(rng, BRAND_SETS);
  const lum = c => {
    const n = parseInt(c.slice(1), 16);
    return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  };
  const sorted = [...colors].sort((a, b) => lum(a) - lum(b)), bg = chance(rng, 0.5) ? sorted[0] : sorted[sorted.length - 1];
  const rest = colors.filter(c => c !== bg && Math.abs(lum(c) - lum(bg)) > 40);
  return {bg, colors: rest.length ? rest : colors.filter(c => c !== bg)};
}

/**
 * A new system from `seed`: 1–6 layers over a background. opts: {colors (a palette; none: a
 * brand set), glyphIds}. Returns {seed, background, layers}.
 */
export function randomSystem(seed, {colors = null, glyphIds = []} = {}) {
  const rng = rngFrom(seed), set = paletteSet(rng, colors);
  const n = pickOne(rng, [1, 2, 2, 3, 3, 3, 4, 4, 5, 6]), layers = [], used = [];
  for (let k = 0; k < n; k++) {
    const layer = randomLayer(rng, {colors: set.colors, avoid: used, glyphIds, first: k === 0, taken: layers.map(l => l.name)});
    if (k > 0) {
      layer.cut = Math.min(90, layer.cut + Math.round(between(rng, 5, 20)));
      if (chance(rng, 0.45)) layer.zone = pickOne(rng, OTHER_ZONES);
      if (chance(rng, 0.4)) layer.density = Math.round(between(rng, 30, 75));
    }
    used.push(layer.fill);
    layers.push(layer);
  }
  return {seed: Math.floor(rng() * (MAX_SEED + 1)), background: set.bg, layers};
}

/** Shapes the generator can make (for checks). */
export const GENERATED_SHAPES = Object.keys(SHAPES);
