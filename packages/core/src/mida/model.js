// MIDA's settings: a scene (seed, background, frame, motion, an optional picture) and its
// layers. Everything from outside (links, projects, saved SVGs, recipes, looks) goes through
// cleanScene first, which fills gaps with defaults and clamps every number to its range.
import {FRAME_RATIOS, CUSTOM, isFrame, frameRatio, frameDims, cleanSide} from '../frames.js';

export const SHAPES = {dot: 'Dot', triangle: 'Triangle', rect: 'Rectangle', star: 'Rounded star', binary: 'Binary', ascii: 'Characters', mosaic: 'Mosaic', glyph: 'GLYF glyphs'};
export const MODES = {random: 'Random', smooth: 'Smooth noise', fractal: 'Fractal', snakes: 'Snakes', blobs: 'Blobs', waves: 'Waves', gradient: 'Gradient', image: 'Picture'};
export const ZONES = {full: 'Full frame', diagonal: 'Diagonal', upper: 'Upper island', lower: 'Lower island', cross: 'Crosscurrent', orbit: 'Orbit'};
export const MOTIONS = {none: 'None', slide: 'Slide', swirl: 'Swirl', evolve: 'Evolve'};
export const ALONG = {across: 'Across', down: 'Down', diagonal: 'Diagonal'};
export const PICKS = {random: 'At random', field: 'By field'};
export const FRAMES = FRAME_RATIOS; // 16:9, 9:16, 1:1, 4:5, 4:3, 3:4 and the LED wall (plus Custom size)
export const LONG_SIDES = [1080, 2048, 4096];
export const MAX_LAYERS = 12;
export const MAX_GLYPHS = 6;
export const MAX_CHARS = 40;
export const MAX_SEED = 999999;
// Aspect runs from tall slivers to lines wider than any frame (2 × 5,000 units beats the 4,096
// long side, so a row of them has no seams); offsets reach past a long side.
export const MIN_ASPECT = 0.1, MAX_ASPECT = 5000, MAX_OFFSET = 4096;
export const PICTURE_SIDE = 400; // a picture's luminance is kept at most this many cells on its long side

/** Shapes that draw text characters, and shapes that stretch with `aspect`. */
export const isText = shape => shape === 'binary' || shape === 'ascii';
export const isGlyphShape = shape => isText(shape) || shape === 'mosaic' || shape === 'glyph';
export const takesAspect = shape => shape === 'rect' || shape === 'ascii' || shape === 'mosaic' || shape === 'glyph';
/** Field modes that never move (they have no noise to move). */
export const isStillMode = mode => mode === 'random' || mode === 'image';

export const LAYER = Object.freeze({
  name: 'Layer', visible: true, shape: 'dot', mode: 'fractal', zone: 'full',
  fill: '#00304e', stroke: '#242222', width: 0, union: false, hollow: false,
  size: 18, gap: 3, aspect: 1, rounding: 0, x: 0, y: 0,
  scale: 110, cut: 40, range: 0, density: 100, speed: 1, invert: false,
  chars: '@%#*+=-:.', glyphs: [], pick: 'random',
  mouse: false, mouseStrength: 50, salt: 0,
});

export const SCENE = Object.freeze({
  seed: 2147, background: '#242222', transparent: false,
  frame: '16:9', customW: CUSTOM.w, customH: CUSTOM.h, long: 2048, units: 1024,
  motion: 'none', along: 'diagonal', loop: 12,
});

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const fin = v => typeof v === 'number' && Number.isFinite(v);
// (+ 0 turns -0 into 0, so a value reads back the same from JSON.)
const num = (v, lo, hi, d) => (fin(v) ? Math.min(hi, Math.max(lo, v)) : d) + 0;
const int = (v, lo, hi, d) => Math.round(num(v, lo, hi, d));
const oneOf = (v, table, d) => (typeof v === 'string' && Object.prototype.hasOwnProperty.call(table, v) ? v : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

/** #rrggbb (lowercase) from #rgb or #rrggbb, with or without #; else d. */
export function hex(v, d) {
  if (typeof v !== 'string') return d;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return d;
  const h = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  return '#' + h.toLowerCase();
}

/** A layer with every key present and in range. */
export function cleanLayer(raw, d = LAYER) {
  const l = isObj(raw) ? raw : {};
  const chars = typeof l.chars === 'string' ? Array.from(l.chars.replace(/[\u0000-\u001f\u007f]/g, '')).slice(0, MAX_CHARS).join('') : d.chars;
  const glyphs = (Array.isArray(l.glyphs) ? l.glyphs : []).filter(g => typeof g === 'string' && g).map(g => g.slice(0, 80)).slice(0, MAX_GLYPHS);
  const name = typeof l.name === 'string' && l.name.trim() ? l.name.trim().slice(0, 60) : d.name;
  return {
    name,
    visible: bool(l.visible, d.visible),
    shape: oneOf(l.shape, SHAPES, d.shape),
    mode: oneOf(l.mode, MODES, d.mode),
    zone: oneOf(l.zone, ZONES, d.zone),
    fill: hex(l.fill, d.fill),
    stroke: hex(l.stroke, d.stroke),
    width: num(l.width, 0, 16, d.width),
    union: bool(l.union, d.union),
    hollow: bool(l.hollow, d.hollow),
    size: num(l.size, 1, 240, d.size),
    gap: num(l.gap, -80, 200, d.gap),
    aspect: num(l.aspect, MIN_ASPECT, MAX_ASPECT, d.aspect),
    rounding: num(l.rounding, 0, 100, d.rounding),
    x: num(l.x, -MAX_OFFSET, MAX_OFFSET, d.x),
    y: num(l.y, -MAX_OFFSET, MAX_OFFSET, d.y),
    scale: num(l.scale, 12, 400, d.scale),
    cut: num(l.cut, 0, 100, d.cut),
    range: num(l.range, 0, 100, d.range),
    density: num(l.density, 0, 100, d.density),
    speed: int(l.speed, 0, 4, d.speed),
    invert: bool(l.invert, d.invert),
    chars: chars || d.chars,
    glyphs,
    pick: oneOf(l.pick, PICKS, d.pick),
    mouse: bool(l.mouse, d.mouse),
    mouseStrength: num(l.mouseStrength, 0, 100, d.mouseStrength),
    salt: int(l.salt, 0, MAX_SEED, d.salt),
  };
}

/** A picture's luminance field {w, h, data: base64 of w·h bytes, name}, or null when broken. */
export function cleanPicture(p) {
  if (!isObj(p) || typeof p.data !== 'string') return null;
  const w = int(p.w, 1, PICTURE_SIDE, 0), h = int(p.h, 1, PICTURE_SIDE, 0);
  if (!w || !h || p.w !== w || p.h !== h) return null;
  // base64 of n bytes is 4·ceil(n/3) characters.
  if (p.data.length !== 4 * Math.ceil((w * h) / 3) || !/^[A-Za-z0-9+/]*={0,2}$/.test(p.data)) return null;
  return {w, h, data: p.data, name: typeof p.name === 'string' ? p.name.slice(0, 120) : 'picture'};
}

/** A whole scene, cleaned: its settings and 1..MAX_LAYERS layers (each with a salt). */
export function cleanScene(raw) {
  const s = isObj(raw) ? raw : {}, d = SCENE;
  let layers = (Array.isArray(s.layers) ? s.layers : []).filter(isObj).slice(0, MAX_LAYERS).map(l => cleanLayer(l));
  if (!layers.length) layers = [cleanLayer({name: 'Layer 1'})];
  return {
    seed: int(s.seed, 0, MAX_SEED, d.seed),
    background: hex(s.background, d.background),
    transparent: bool(s.transparent, d.transparent),
    frame: typeof s.frame === 'string' && isFrame(s.frame, FRAMES) ? s.frame : d.frame,
    customW: cleanSide(s.customW, d.customW),
    customH: cleanSide(s.customH, d.customH),
    long: LONG_SIDES.includes(s.long) ? s.long : d.long,
    units: int(s.units, 256, 4096, d.units),
    motion: oneOf(s.motion, MOTIONS, d.motion),
    along: oneOf(s.along, ALONG, d.along),
    loop: num(s.loop, 2, 60, d.loop),
    layers,
    picture: cleanPicture(s.picture),
  };
}

/** Width / height of the scene's frame. */
export const frameAspect = sc => frameRatio(sc.frame, FRAMES, [sc.customW, sc.customH]) || 16 / 9;

/** The pattern space [W, H] in units: `units` on the long side, the frame's shape (not rounded). */
export function patternSize(sc) {
  const r = frameAspect(sc);
  return r >= 1 ? [sc.units, sc.units / r] : [sc.units * r, sc.units];
}

/** A saved picture's size in pixels: the LED wall or Custom size exactly, else `long` on the long side. */
export const outSize = sc => frameDims(sc.frame, frameAspect(sc), sc.long, [sc.customW, sc.customH]);

/** Whether a layer moves when the scene has a motion: it is shown, has a speed and a field that shows. */
export const isAnimated = (layer, sc) =>
  sc.motion !== 'none' && layer.visible && layer.speed > 0 && layer.density > 0 && (layer.cut > 0 || layer.range > 0) && !isStillMode(layer.mode);

/** Whether any layer moves: the stage plays and MP4 export makes sense. */
export const sceneMoves = sc => sc.layers.some(l => isAnimated(l, sc));

/** Whether a layer reacts to the pointer. */
export const respondsToPointer = layer => layer.visible && layer.mouse && layer.mouseStrength > 0 && layer.density > 0;
