// SPHT's settings: defaults, palettes, presets, and cleanConfig, which turns anything
// (old saves, links, files) into a valid config.
import {LED_RATIO, CUSTOM, cleanSide, isFrame, frameRatio} from '@studio/core/frames';
import {rng} from './sim.js';

export const ASPECTS = {'9:16': 9 / 16, '4:5': 4 / 5, '1:1': 1, '16:9': 16 / 9, '4:3': 4 / 3, '3:4': 3 / 4, led: LED_RATIO};
/** Width / height of the frame a config asks for (Custom size: its own width and height). */
export const aspectOf = c => frameRatio(c.aspect, ASPECTS, [c.customW, c.customH]);

/** How a cell is drawn. Tiles always fill their cell; the others grow with the ink in them. */
export const SHAPES = {tile: 'Tiles', dot: 'Dots', round: 'Round dots', square: 'Pixels'};
export const EDGES = {bounce: 'Turn at the edges', wrap: 'Wrap around'};

/** The colors a palette gives a role, in the order a plain color list maps onto them. */
export const ROLES = [
  {key: 'bg', label: 'Background', short: 'Base'},
  {key: 'lines', label: 'Grid lines', short: 'Grid lines'},
  {key: 'shade', label: 'Noise', short: 'Noise'},
  {key: 'head', label: 'Runners', short: 'Runners'},
  {key: 'rise', label: 'Up sparks', short: 'Up'},
  {key: 'fall', label: 'Down sparks', short: 'Down'},
  {key: 'side', label: 'Side sparks', short: 'Sideways'},
];
export const ROLE_KEYS = ROLES.map(r => r.key);
export const MAX_PATHS = 6;

export const PALETTES = [
  {id: 'cobalt', name: 'Cobalt', colors: {bg: '#1d2ed2', lines: '#0a1690', shade: '#02040f', head: '#ffffff', rise: '#ff3a1c', fall: '#ffd43a', side: '#d8e0ff'},
    paths: ['#38f2c0', '#ff3bf0', '#ffe14a', '#3ec8ff']},
  {id: 'ember', name: 'Ember', colors: {bg: '#d9401e', lines: '#7a190b', shade: '#0a0200', head: '#ffffff', rise: '#ffe14a', fall: '#2f4cff', side: '#ffd9c2'},
    paths: ['#ff3bf0', '#3df57a', '#3ec8ff', '#2f4cff', '#ffe14a']},
  {id: 'tricolor', name: 'Tricolor', colors: {bg: '#000000', lines: '#000000', shade: '#16161c', head: '#ffffff', rise: '#ff4422', fall: '#2f5cff', side: '#ffffff'},
    paths: ['#ffffff']},
  {id: 'phosphor', name: 'Phosphor', colors: {bg: '#020a04', lines: '#000000', shade: '#0c2c14', head: '#d8ffe0', rise: '#3dff7a', fall: '#1f9e4a', side: '#a8ffbe'},
    paths: ['#3dff7a', '#d8ffe0']},
  {id: 'paper', name: 'Paper', colors: {bg: '#f2eee4', lines: '#d6cfbf', shade: '#c4bca9', head: '#141414', rise: '#e8312a', fall: '#2350d8', side: '#141414'},
    paths: ['#e8312a', '#2350d8', '#141414']},
  {id: 'acid', name: 'Acid', colors: {bg: '#111111', lines: '#000000', shade: '#2a2a2a', head: '#f4ff3a', rise: '#ff3bf0', fall: '#3ec8ff', side: '#f4ff3a'},
    paths: ['#ff3bf0', '#3ec8ff', '#f4ff3a']},
  {id: 'violet', name: 'Violet', colors: {bg: '#3a1d8f', lines: '#1c0b52', shade: '#07021a', head: '#ffffff', rise: '#ff8a3d', fall: '#5cf2ff', side: '#e5d8ff'},
    paths: ['#ff8a3d', '#5cf2ff', '#ff3b8a', '#c6ff3a']},
];

export const DEFAULT_CONFIG = {
  seed: 1,
  aspect: '9:16',
  customW: CUSTOM.w,
  customH: CUSTOM.h,
  // grid
  cells: 96, // cells across the frame's short side, 24..240
  shape: 'tile',
  gap: 0.18, // gap between cells, as a fraction of a cell, 0..0.6
  // runners
  heads: 12, // 1..60
  headSize: 3, // cells, 1..8
  speed: 10, // cells a second, 0..60
  straight: 10, // average run before a turn, in cells, 1..60
  edges: 'bounce',
  trail: 0.3, // seconds a runner's trail lasts, 0..8
  lines: 0.3, // width of the path lines, as a fraction of a cell (0: off), 0..1
  lineFade: 4, // seconds a path line lasts, 0.2..20
  // sparks
  sparks: 30, // a second, per runner, 0..200
  rise: 1, fall: 1, side: 1, // how often each direction is picked, 0..1
  reach: 6, // longest streak, in cells, 1..40
  spread: 2, // scatter around the runner, in cells, 0..12
  sparkSpeed: 30, // cells a second, 2..120
  fade: 0.6, // seconds a spark's mark lasts, 0.05..6
  bleed: 0, // sparks a second from each cell of a runner's trail, 0..2
  grain: 0, // how unevenly new marks ink their cells, 0..1
  // background
  noise: 0.15, // share of cells shaded, 0..0.6
  flicker: 0.5, // share of the noise rerolled each second, 0..1
  stars: 0, // sparkles a second per thousand cells, 0..100
  glow: 0, // 0..1
  // melt: the last frame held, pushed and stretched in blocks, under fresh marks
  melt: 0, // share of blocks that hold, 0..1
  build: 3, // seconds the melt takes to come in, 0..20
  block: 3, // smallest block, in cells, 1..16
  drift: 0.5, // how far held blocks slide, 0..1
  swirl: 0.5, // smooth swirling of held blocks, 0..1
  stretch: 0.3, // zooming of held blocks, 0..1
  holes: 0.1, // share of held blocks that go black, 0..0.6
  hold: 1, // seconds a block keeps its state, 0.1..4
  soft: 0, // how much held blocks blur as they move, 0..1
  dim: 0, // how fast held blocks darken, 0..1
  // colors
  palette: 'cobalt',
  colors: PALETTES[0].colors,
  paths: PALETTES[0].paths,
  palette2: 'ember',
  colors2: PALETTES[1].colors,
  paths2: PALETTES[1].paths,
  flipEvery: 0, // seconds between switches to the other palette (0: never), 0..60
  length: 24, // seconds the piece runs (and the MP4 lasts), 2..120
};

// Settings that need a new run (the grid or the random draw changes).
export const RESTART_KEYS = ['seed', 'cells', 'aspect', 'customW', 'customH'];

const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
// Hex only: the cells are filled with plain sRGB bytes.
function color(v, d) {
  const m = typeof v === 'string' && /^#?([\da-f]{3}|[\da-f]{6})$/i.exec(v.trim());
  if (!m) return d;
  const h = m[1].toLowerCase();
  return '#' + (h.length === 3 ? h.replace(/./g, x => x + x) : h);
}
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
function cleanColors(v, d) {
  const c = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  return Object.fromEntries(ROLE_KEYS.map(k => [k, color(c[k], d[k])]));
}
function cleanPaths(v, d) {
  const list = Array.isArray(v) ? v.map(x => color(x, null)).filter(Boolean).slice(0, MAX_PATHS) : [];
  return list.length ? list : d.slice();
}

export function cleanConfig(raw = {}) {
  const d = DEFAULT_CONFIG, c = raw && typeof raw === 'object' ? raw : {};
  return {
    seed: Math.floor(num(c.seed, 0, 1e9, d.seed)),
    aspect: isFrame(c.aspect, ASPECTS) ? c.aspect : d.aspect,
    customW: cleanSide(c.customW, d.customW),
    customH: cleanSide(c.customH, d.customH),
    cells: Math.round(num(c.cells, 24, 240, d.cells)),
    shape: oneOf(c.shape, Object.keys(SHAPES), d.shape),
    gap: num(c.gap, 0, 0.6, d.gap),
    heads: Math.round(num(c.heads, 1, 60, d.heads)),
    headSize: Math.round(num(c.headSize, 1, 8, d.headSize)),
    speed: num(c.speed, 0, 60, d.speed),
    straight: num(c.straight, 1, 60, d.straight),
    edges: oneOf(c.edges, Object.keys(EDGES), d.edges),
    trail: num(c.trail, 0, 8, d.trail),
    lines: num(c.lines, 0, 1, d.lines),
    lineFade: num(c.lineFade, 0.2, 20, d.lineFade),
    sparks: num(c.sparks, 0, 200, d.sparks),
    rise: num(c.rise, 0, 1, d.rise),
    fall: num(c.fall, 0, 1, d.fall),
    side: num(c.side, 0, 1, d.side),
    reach: Math.round(num(c.reach, 1, 40, d.reach)),
    spread: Math.round(num(c.spread, 0, 12, d.spread)),
    sparkSpeed: num(c.sparkSpeed, 2, 120, d.sparkSpeed),
    fade: num(c.fade, 0.05, 6, d.fade),
    bleed: num(c.bleed, 0, 2, d.bleed),
    grain: num(c.grain, 0, 1, d.grain),
    noise: num(c.noise, 0, 0.6, d.noise),
    flicker: num(c.flicker, 0, 1, d.flicker),
    stars: num(c.stars, 0, 100, d.stars),
    glow: num(c.glow, 0, 1, d.glow),
    melt: num(c.melt, 0, 1, d.melt),
    build: num(c.build, 0, 20, d.build),
    block: Math.round(num(c.block, 1, 16, d.block)),
    drift: num(c.drift, 0, 1, d.drift),
    swirl: num(c.swirl, 0, 1, d.swirl),
    stretch: num(c.stretch, 0, 1, d.stretch),
    holes: num(c.holes, 0, 0.6, d.holes),
    hold: num(c.hold, 0.1, 4, d.hold),
    soft: num(c.soft, 0, 1, d.soft),
    dim: num(c.dim, 0, 1, d.dim),
    palette: typeof c.palette === 'string' ? c.palette : c.colors ? '' : d.palette,
    colors: cleanColors(c.colors, d.colors),
    paths: cleanPaths(c.paths, d.paths),
    palette2: typeof c.palette2 === 'string' ? c.palette2 : c.colors2 ? '' : d.palette2,
    colors2: cleanColors(c.colors2, d.colors2),
    paths2: cleanPaths(c.paths2, d.paths2),
    flipEvery: num(c.flipEvery, 0, 60, d.flipEvery),
    length: num(c.length, 2, 120, d.length),
  };
}

/** A palette's colors, ready to merge into a config as the first (or, with second, the other) palette. */
export function paletteColors(id, second = false) {
  const p = PALETTES.find(x => x.id === id) || PALETTES[0];
  return second
    ? {palette2: p.id, colors2: {...p.colors}, paths2: p.paths.slice()}
    : {palette: p.id, colors: {...p.colors}, paths: p.paths.slice()};
}

/** A plain list of colors (a suite palette) as roles and path colors: in order, repeating when short. */
export function colorsFromList(list) {
  const cs = (list || []).map(x => color(x, null)).filter(Boolean);
  if (!cs.length) return null;
  const colors = Object.fromEntries(ROLE_KEYS.map((k, i) => [k, cs[i % cs.length]]));
  const rest = cs.slice(ROLE_KEYS.length, ROLE_KEYS.length + MAX_PATHS);
  return {colors, paths: rest.length ? rest : [colors.rise, colors.fall, colors.side]};
}
/** The roles and path colors as one list, for saving as a suite palette. */
export const colorList = (colors, paths) => [...ROLE_KEYS.map(k => colors[k]), ...paths];

export const PRESETS = [
  {id: 'circuit', name: 'Circuit melt', config: {
    cells: 135, shape: 'tile', gap: 0.2,
    heads: 18, headSize: 4, speed: 16, straight: 18, edges: 'bounce', trail: 0.3, lines: 0.45, lineFade: 10,
    sparks: 110, rise: 1, fall: 0.9, side: 1, reach: 6, spread: 5, sparkSpeed: 24, fade: 1.6, bleed: 0.15,
    noise: 0.15, flicker: 0.25, stars: 0, glow: 0.12,
    melt: 0.75, build: 2.5, block: 3, drift: 0.7, swirl: 0.25, stretch: 0.8, holes: 0.12, hold: 1.6, soft: 0.1, dim: 0.5,
    ...paletteColors('cobalt'), ...paletteColors('ember', true), flipEvery: 16, length: 24,
  }},
  {id: 'flag', name: 'Flag dots', config: {
    cells: 66, shape: 'dot', gap: 0.12,
    heads: 4, headSize: 5, speed: 12, straight: 40, edges: 'bounce', trail: 5, lines: 0, lineFade: 4,
    sparks: 90, rise: 1, fall: 1, side: 0.5, reach: 5, spread: 4, sparkSpeed: 12, fade: 2.5, bleed: 0.6, grain: 0.6,
    noise: 0, flicker: 0, stars: 30, glow: 0.45,
    melt: 0, ...paletteColors('tricolor'), ...paletteColors('cobalt', true), flipEvery: 0, length: 24,
  }},
  {id: 'ember', name: 'Ember melt', config: {
    cells: 120, shape: 'tile', gap: 0.22,
    heads: 10, headSize: 3, speed: 9, straight: 8, trail: 0.2, lines: 0.32, lineFade: 5,
    sparks: 40, rise: 1, fall: 1, side: 0.6, reach: 5, spread: 3, sparkSpeed: 26, fade: 0.7,
    noise: 0.12, flicker: 0.3, glow: 0.15,
    melt: 0.85, build: 1.5, block: 3, drift: 0.7, swirl: 0.8, stretch: 0.6, holes: 0.12, hold: 0.8, soft: 0.3, dim: 0.2,
    ...paletteColors('ember'), ...paletteColors('cobalt', true), flipEvery: 8, length: 24,
  }},
  {id: 'phosphor', name: 'Phosphor terminal', config: {
    cells: 80, shape: 'round', gap: 0.2,
    heads: 8, headSize: 2, speed: 12, straight: 6, trail: 1.5, lines: 0, sparks: 20, rise: 0.4, fall: 0.4, side: 1,
    reach: 12, spread: 1, sparkSpeed: 40, fade: 1.2, noise: 0.08, flicker: 0.1, stars: 3, glow: 0.6,
    melt: 0, ...paletteColors('phosphor'), ...paletteColors('acid', true), flipEvery: 0,
  }},
  {id: 'paper', name: 'Paper circuit', config: {
    cells: 72, shape: 'square', gap: 0.12,
    heads: 9, headSize: 2, speed: 8, straight: 12, trail: 0.6, lines: 0.22, lineFade: 12,
    sparks: 18, rise: 1, fall: 1, side: 0.3, reach: 6, spread: 2, sparkSpeed: 18, fade: 1,
    noise: 0.05, flicker: 0.05, glow: 0, melt: 0, ...paletteColors('paper'), ...paletteColors('acid', true), flipEvery: 0,
  }},
  {id: 'acid', name: 'Acid melt', config: {
    cells: 100, shape: 'dot', gap: 0.1,
    heads: 14, headSize: 3, speed: 14, straight: 10, trail: 0.8, lines: 0.2, lineFade: 3,
    sparks: 60, rise: 1, fall: 1, side: 1, reach: 7, spread: 3, sparkSpeed: 34, fade: 0.6,
    noise: 0.1, flicker: 0.6, stars: 10, glow: 0.35,
    melt: 0.7, build: 4, block: 5, drift: 0.9, swirl: 0.4, stretch: 0.8, holes: 0.2, hold: 0.6,
    ...paletteColors('acid'), ...paletteColors('violet', true), flipEvery: 6,
  }},
];

export const presetConfig = id => cleanConfig({...DEFAULT_CONFIG, ...(PRESETS.find(p => p.id === id) || PRESETS[0]).config});

/** A whole new look from a seed. */
export function randomConfig(seed = Math.floor(Math.random() * 1e9)) {
  const R = rng(seed);
  const pick = a => a[Math.floor(R() * a.length)];
  const between = (lo, hi) => lo + R() * (hi - lo);
  const shape = pick(['tile', 'tile', 'dot', 'round', 'square']);
  const melt = R() < 0.5 ? between(0.5, 0.95) : 0;
  const a = pick(PALETTES), b = pick(PALETTES.filter(p => p !== a));
  return cleanConfig({
    ...DEFAULT_CONFIG,
    seed: Math.floor(R() * 1e9),
    cells: Math.round(between(48, 150)),
    shape,
    gap: shape === 'tile' ? between(0.1, 0.3) : between(0.05, 0.25),
    heads: Math.round(between(3, 20)),
    headSize: Math.round(between(1, 5)),
    speed: between(3, 18),
    straight: between(3, 30),
    edges: R() < 0.8 ? 'bounce' : 'wrap',
    trail: R() < 0.5 ? between(0.1, 0.6) : between(1, 4),
    lines: R() < 0.55 ? between(0.15, 0.4) : 0,
    lineFade: between(2, 10),
    sparks: between(10, 70),
    rise: between(0.2, 1), fall: between(0.2, 1), side: between(0, 1),
    reach: Math.round(between(2, 12)),
    spread: Math.round(between(0, 5)),
    sparkSpeed: between(10, 45),
    fade: between(0.3, 2),
    bleed: R() < 0.4 ? between(0.05, 0.4) : 0,
    grain: R() < 0.5 ? between(0.1, 0.7) : 0,
    noise: shape === 'tile' ? between(0, 0.25) : between(0, 0.1),
    flicker: between(0, 0.6),
    stars: R() < 0.4 ? between(1, 12) : 0,
    glow: between(0, 0.6),
    melt,
    build: between(1, 6),
    block: Math.round(between(2, 6)),
    drift: between(0.2, 1), swirl: between(0.2, 1), stretch: between(0.1, 0.8),
    holes: between(0, 0.2), hold: between(0.5, 2), soft: R() < 0.5 ? between(0, 0.5) : 0, dim: between(0, 0.5),
    ...paletteColors(a.id), ...paletteColors(b.id, true),
    flipEvery: R() < 0.35 ? Math.round(between(4, 16)) : 0,
  });
}
