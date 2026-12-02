// TRAXUS settings, framework-free so the Node checks can run them.
//   Tiles: a tile (its symmetry and bent edges), the generator's settings, the fill, glyph
//   detail, the layout and the motion.
//   Kaleidoscope: a wallpaper group, the repeat, the sampled cell and the motion.
// Everything that comes from outside (links, project files, saved SVGs, recipes, saved
// looks) goes through cleanConfig / cleanKaleido / cleanState first.
import {DEFAULT_SYMMETRY, generateTile, cleanTile, symmetry} from '@studio/core/tiling';
import {FRAME_RATIOS, CUSTOM, isFrame, frameRatio, cleanSide} from '@studio/core/frames';

export const MAX_COLORS = 8;
export const MAX_DETAILS = 6;
export const LONG_SIDES = [1080, 2048, 4096];
export const COLOR_MODES = {orient: 'By facing', neighbors: 'Neighbors differ', random: 'Random', single: 'One color'};
export const MOTIONS = {none: 'None', morph: 'Morph', reveal: 'Reveal'};
export const ALONG = {first: 'First repeat', second: 'Second repeat', both: 'Diagonal'};
export const ASPECTS = FRAME_RATIOS; // 16:9, 9:16, 1:1, 4:5, 4:3, 3:4 and the LED wall (plus Custom size)

/** The 17 wallpaper groups' ids, in the kaleidoscope menu's order. */
export const GROUP_IDS = ['p1', 'p2', 'pm', 'pg', 'cm', 'pmm', 'pmg', 'pgg', 'cmm', 'p4', 'p4m', 'p4g', 'p3', 'p3m1', 'p31m', 'p6', 'p6m'];

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const fin = v => typeof v === 'number' && Number.isFinite(v);
const num = (v, lo, hi, d) => (fin(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v, lo, hi, d) => Math.round(num(v, lo, hi, d));
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);
/** #rrggbb (lowercase) from #rgb or #rrggbb, else d. */
export function hex(v, d) {
  if (typeof v !== 'string') return d;
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return d;
  const h = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  return '#' + h.toLowerCase();
}

/* ---------- Tiles ---------- */
export const DEFAULTS = Object.freeze({
  points: 2, bend: 0.6, seed: 7,
  color: 'orient', colors: 3, colorSeed: 1,
  palette: ['#00304e', '#c99530', '#dfdfdf'], paper: '#242222', transparent: false, lineWidth: 3, lineColor: '#242222',
  across: 7, angle: 0,
  aspect: '16:9', customW: CUSTOM.w, customH: CUSTOM.h, long: 2048,
  motion: 'none', drift: 0, along: 'first', spin: false, loop: 8, morphSeed: 2,
});

/** The tile the generator makes from cfg's Shape settings (or the defaults) for a symmetry. */
export const shapeTile = (sym, c = DEFAULTS, smooth = true) => generateTile(sym, {seed: c.seed, points: c.points, amount: c.bend, smooth});

/** A glyph detail: {gid (GLYF glyph id), x, y (offset from the tile's middle, in tile sizes), s (size, in tile sizes), r (degrees), color}. */
export function cleanDetail(d) {
  if (!isObj(d) || typeof d.gid !== 'string' || !d.gid) return null;
  let color = 'lines';
  if (d.color === 'lines' || d.color === 'paper') color = d.color;
  else if (Number.isInteger(d.color) && d.color >= 0 && d.color < MAX_COLORS) color = d.color;
  else if (hex(d.color, null)) color = hex(d.color, null);
  return {gid: d.gid.slice(0, 80), x: num(d.x, -1, 1, 0), y: num(d.y, -1, 1, 0), s: num(d.s, 0.05, 1.5, 0.35), r: num(d.r, -180, 180, 0), color};
}

/** Every Tiles setting, made safe and in range. Unknown or broken values fall back to the defaults. */
export function cleanConfig(raw) {
  const c = isObj(raw) ? raw : {}, d = DEFAULTS;
  const points = int(c.points, 1, 4, d.points), bend = num(c.bend, 0, 1, d.bend), seed = int(c.seed, 1, 1e9, d.seed);
  const tile = cleanTile(c.tile) || shapeTile(DEFAULT_SYMMETRY, {points, bend, seed});
  const palette = (Array.isArray(c.palette) ? c.palette : []).map(v => hex(v, null)).filter(Boolean).slice(0, MAX_COLORS);
  const morph = cleanTile(c.morphTile);
  const shift = Array.isArray(c.shift) && c.shift.length === 2 ? c.shift.map(v => num(v, -1e4, 1e4, 0)) : [0, 0];
  return {
    tile,
    points, bend, seed,
    color: oneOf(c.color, Object.keys(COLOR_MODES), d.color),
    colors: int(c.colors, 2, 6, d.colors),
    colorSeed: int(c.colorSeed, 1, 1e9, d.colorSeed),
    palette: palette.length ? palette : d.palette.slice(),
    paper: hex(c.paper, d.paper),
    transparent: bool(c.transparent, d.transparent),
    lineWidth: num(c.lineWidth, 0, 24, d.lineWidth),
    lineColor: hex(c.lineColor, d.lineColor),
    details: (Array.isArray(c.details) ? c.details : []).map(cleanDetail).filter(Boolean).slice(0, MAX_DETAILS),
    across: num(c.across, 2, 40, d.across),
    angle: num(c.angle, -180, 180, d.angle),
    shift,
    aspect: typeof c.aspect === 'string' && isFrame(c.aspect, ASPECTS) ? c.aspect : d.aspect,
    customW: cleanSide(c.customW, d.customW),
    customH: cleanSide(c.customH, d.customH),
    long: oneOf(c.long, LONG_SIDES, d.long),
    motion: oneOf(c.motion, Object.keys(MOTIONS), d.motion),
    drift: int(c.drift, 0, 4, d.drift),
    along: oneOf(c.along, Object.keys(ALONG), d.along),
    spin: bool(c.spin, d.spin),
    loop: num(c.loop, 2, 30, d.loop),
    morphSeed: int(c.morphSeed, 1, 1e9, d.morphSeed),
    morphTile: morph && morph.sym === tile.sym ? morph : null,
  };
}

/** Width / height of a frame setting. */
export const aspectOf = (aspect, customW, customH) => frameRatio(aspect, ASPECTS, [customW, customH]) || 16 / 9;

/** The size in pixels of a saved picture: the LED wall or Custom size exactly, else `long` on the long side (even). */
export function outSize({aspect, customW, customH, long}) {
  if (aspect === 'led') return [3072, 1408];
  if (aspect === CUSTOM.id) return [customW, customH];
  const r = aspectOf(aspect, customW, customH);
  return r >= 1 ? [long, Math.round(long / r / 2) * 2] : [Math.round((long * r) / 2) * 2, long];
}

/* ---------- starters ---------- */
// Our own seeds and settings, each in the brand colors; one for every family.
const BRAND = {navy: '#00304e', ink: '#242222', mist: '#dfdfdf', slate: '#505050', plum: '#4c3046', gold: '#c99530', green: '#90a344', white: '#ffffff'};
export const STARTERS = [
  {id: 'navy-gold', name: 'Navy and gold', sym: 'hex-c3', seed: 7, points: 2, bend: 0.6, color: 'orient', palette: [BRAND.navy, BRAND.gold, BRAND.mist], paper: BRAND.ink, lineWidth: 3, lineColor: BRAND.ink, across: 7},
  {id: 'garden', name: 'Garden', sym: 'sq-c4', seed: 12, points: 2, bend: 0.75, color: 'orient', palette: [BRAND.green, BRAND.mist, BRAND.plum, BRAND.gold], paper: BRAND.white, lineWidth: 2, lineColor: BRAND.ink, across: 8},
  {id: 'plum-flip', name: 'Plum flip', sym: 'sq-tg', seed: 5, points: 3, bend: 0.55, color: 'orient', palette: [BRAND.plum, BRAND.mist], paper: BRAND.white, lineWidth: 4, lineColor: BRAND.ink, across: 6},
  {id: 'night-slide', name: 'Night slide', sym: 'sq-t', seed: 3, points: 2, bend: 0.8, color: 'neighbors', colors: 2, palette: [BRAND.navy, BRAND.ink], paper: BRAND.ink, lineWidth: 2, lineColor: BRAND.gold, across: 9, drift: 1, along: 'both', loop: 10},
  {id: 'pinwheel', name: 'Pinwheel', sym: 'tri-c6', seed: 9, points: 2, bend: 0.6, color: 'orient', palette: [BRAND.navy, BRAND.plum, BRAND.gold, BRAND.green, BRAND.mist, BRAND.slate], paper: BRAND.white, lineWidth: 2, lineColor: BRAND.white, across: 6, spin: true, loop: 24},
  {id: 'facets', name: 'Facets', sym: 'dia-c3', seed: 4, points: 1, bend: 0.5, smooth: false, color: 'orient', palette: [BRAND.mist, BRAND.slate, BRAND.ink], paper: BRAND.white, lineWidth: 0, lineColor: BRAND.ink, across: 10},
  {id: 'tide', name: 'Tide', sym: 'hex-tc', seed: 21, points: 3, bend: 0.7, color: 'neighbors', colors: 3, palette: [BRAND.navy, BRAND.mist, BRAND.green], paper: BRAND.white, lineWidth: 3, lineColor: BRAND.navy, across: 6, motion: 'morph', morphSeed: 22, loop: 8},
  {id: 'weave', name: 'Weave', sym: 'sq-cg', seed: 8, points: 2, bend: 0.6, color: 'orient', palette: [BRAND.gold, BRAND.navy, BRAND.mist, BRAND.plum], paper: BRAND.white, lineWidth: 3, lineColor: BRAND.ink, across: 7, motion: 'reveal', loop: 6},
];

/** A starter's full settings (keeps nothing from before but the frame, which the caller passes in). */
export function starterConfig(id, keep = {}) {
  const s = STARTERS.find(x => x.id === id) || STARTERS[0];
  const {sym, smooth = true, name, id: _, ...rest} = s;
  return cleanConfig({...DEFAULTS, ...rest, ...keep, details: keep.details || [], tile: shapeTile(sym, rest, smooth), shift: [0, 0]});
}

/** The first starter: what a fresh TRAXUS shows. */
export const defaultConfig = () => starterConfig(STARTERS[0].id);

/* ---------- Kaleidoscope ---------- */
export const SAMPLE_IDS = ['bloom', 'spheres', 'paint', 'type'];
export const KDEFAULTS = Object.freeze({
  group: 'p6m', cell: 0.3, angle: 0, aspect: 1, skew: 0.25,
  sx: 0.5, sy: 0.5, size: 0.45, sangle: 0,
  drift: 0, along: 'first', spin: false, wander: 0, loop: 8,
  sample: 'paint', frame: '16:9', customW: CUSTOM.w, customH: CUSTOM.h, long: 2048,
  loops: 1, matchVideo: true,
});
export function cleanKaleido(raw) {
  const c = isObj(raw) ? raw : {}, d = KDEFAULTS;
  return {
    group: oneOf(c.group, GROUP_IDS, d.group),
    cell: num(c.cell, 0.04, 1, d.cell),
    angle: num(c.angle, -180, 180, d.angle),
    aspect: num(c.aspect, 0.4, 2.5, d.aspect),
    skew: num(c.skew, -0.5, 0.5, d.skew),
    sx: num(c.sx, 0, 1, d.sx),
    sy: num(c.sy, 0, 1, d.sy),
    size: num(c.size, 0.05, 1.5, d.size),
    sangle: num(c.sangle, -180, 180, d.sangle),
    drift: int(c.drift, 0, 4, d.drift),
    along: oneOf(c.along, Object.keys(ALONG), d.along),
    spin: bool(c.spin, d.spin),
    wander: num(c.wander, 0, 1, d.wander),
    loop: num(c.loop, 2, 30, d.loop),
    sample: oneOf(c.sample, SAMPLE_IDS, d.sample),
    frame: typeof c.frame === 'string' && isFrame(c.frame, ASPECTS) ? c.frame : d.frame,
    customW: cleanSide(c.customW, d.customW),
    customH: cleanSide(c.customH, d.customH),
    long: oneOf(c.long, LONG_SIDES, d.long),
    loops: int(c.loops, 1, 4, d.loops),
    matchVideo: bool(c.matchVideo, d.matchVideo),
  };
}

/* ---------- the whole state: links, project files, recipes ---------- */
export const VIEWS = ['tiles', 'kaleido'];
/** {view, tiles, kaleido} from anything. */
export function cleanState(raw) {
  const s = isObj(raw) ? raw : {};
  return {view: oneOf(s.view, VIEWS, 'tiles'), tiles: cleanConfig(s.tiles), kaleido: cleanKaleido(s.kaleido)};
}
export const stateFile = st => ({app: 'traxus', version: 1, ...cleanState(st)});
/** A project file's state, or null when it isn't a TRAXUS project. */
export function readProject(json) {
  if (!isObj(json) || json.app !== 'traxus') return null;
  return cleanState(json);
}

const b64u = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
// Numbers in links keep four decimals (tile points are already rounded to that).
const short = (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v);

/** The state as the code after #c= (deflated where the browser can, so links stay short). */
export async function encodeLink(st) {
  const json = new TextEncoder().encode(JSON.stringify(cleanState(st), short));
  return typeof CompressionStream === 'function' ? 'z' + b64u(await through(json, new CompressionStream('deflate-raw'))) : 'j' + b64u(json);
}
/** The state from a #c= code, cleaned; throws on a damaged code. */
export async function decodeLink(code) {
  if (typeof code !== 'string' || !/^[zj][A-Za-z0-9_-]+$/.test(code)) throw new Error('not a TRAXUS link');
  const bytes = unb64u(code.slice(1)), raw = code[0] === 'z' ? await through(bytes, new DecompressionStream('deflate-raw')) : bytes;
  return cleanState(JSON.parse(new TextDecoder().decode(raw)));
}
/** The #c= code in an address hash, or null. */
export const linkCodeOf = hash => (/[#&]c=([zj][A-Za-z0-9_-]+)/.exec(hash || '') || [])[1] || null;

/** What a saved SVG keeps in <metadata id="traxus">, and reading it back. */
export const svgMeta = cfg => JSON.stringify({app: 'traxus', v: 1, tiles: cleanConfig(cfg)}, short);
export function readSvgMeta(text) {
  const m = /<metadata id="traxus">([\s\S]*?)<\/metadata>/.exec(text || '');
  if (!m) return null;
  try {
    const json = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
    return json && json.app === 'traxus' ? cleanConfig(json.tiles) : null;
  } catch (e) {
    return null;
  }
}

/** A recipe step's settings: the view, both looks and the moment shown. */
export const recipeSettings = (st, time = 0) => ({...cleanState(st), time: num(time, 0, 1e4, 0)});
export const fromRecipe = s => ({...cleanState(s), time: num(isObj(s) ? s.time : 0, 0, 1e4, 0)});

/** Short description of a symmetry for labels: its name. */
export const symName = id => symmetry(id).name;
