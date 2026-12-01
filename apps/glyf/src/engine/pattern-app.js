// Patterns in the app: which settings and glyphs each layout uses, the pictures for the
// stage and the gallery, saving (SVG, the Figma copy, PNG), share links, and SVGs that
// carry their own settings so dropping one back on Patterns picks up where it left off.
import {S, emit, toast, saveFile, savePat, byId, changed, MAX_PALETTE} from './store.js';
import {LAYOUT, LAYOUTS, compose, patternSVG, cleanParams} from './layouts.js';
import {FRAME_RATIOS, CUSTOM, fixedSize, frameRatio, isFrame, cleanSide} from '@studio/core/frames';
import {copyText} from '@studio/core';
import {glyphCoverage} from './generator.js';
import {uid, slug} from './shapes.js';

const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export const LONG_SIDES = [1080, 2048, 4096];
export const layoutOf = (id = S.pat.id) => LAYOUT[id] || LAYOUTS[0];
export const paramsOf = (id = S.pat.id) => cleanParams(layoutOf(id), S.pat.params[id]);
/** The layouts the gallery shows (the tag filter), in order. */
export const shownLayouts = () => LAYOUTS.filter(l => !S.pat.tag || l.tags.includes(S.pat.tag));

/* ---------- glyphs: light to dark ---------- */
const covs = new Map(), pending = new Set();
let emitT = 0;
const elsKey = g => JSON.stringify(g.els);
function measure(list) {
  for (const g of list) {
    const k = elsKey(g);
    if (covs.has(k) || pending.has(k)) continue;
    pending.add(k);
    glyphCoverage(g).then(c => { covs.set(k, c); pending.delete(k); clearTimeout(emitT); emitT = setTimeout(emit, 30); });
  }
}
const inked = s => !!(s && Array.isArray(s.els) && s.els.length);
/**
 * The glyphs a layout draws: the ones picked for it, else its own defaults by name, else
 * the generator's set; ordered by ink, lightest first, so "By field" puts heavy glyphs
 * where the field is high.
 */
export function glyphsOf(id = S.pat.id) {
  let list;
  if (S.patTemp && S.patTemp.id === id) list = S.patTemp.glyphs;
  else {
    list = (S.pat.glyphs[id] || []).map(byId).filter(inked);
    if (!list.length) list = layoutOf(id).glyphs.map(n => S.lib.shapes.find(s => s.name === n)).filter(inked);
    if (!list.length) list = S.lib.shapes.filter(s => s.inSet && inked(s)).slice(0, 3);
    if (!list.length) list = S.lib.shapes.filter(inked).slice(0, 1);
  }
  measure(list);
  const cov = g => covs.get(elsKey(g)) ?? 2;
  return list.slice().sort((a, b) => cov(a) - cov(b));
}
/** Library ids picked for the layout now (none while a recipe's own glyphs are showing). */
export const pickedIds = (id = S.pat.id) => (S.patTemp && S.patTemp.id === id ? [] : glyphsOf(id).map(g => g.id));

/* ---------- frame ---------- */
export const ratioNow = () => frameRatio(S.pat.frame, FRAME_RATIOS, [S.pat.customW, S.pat.customH]) || 1;
export const fixedNow = () => fixedSize(S.pat.frame, [S.pat.customW, S.pat.customH]);
/** The size in pixels of a saved SVG or PNG: the LED wall or Custom size exactly, else the long side. */
export function outSize() {
  const f = fixedNow();
  if (f) return f;
  const r = ratioNow(), L = S.pat.long;
  return r >= 1 ? [L, Math.round(L / r / 2) * 2] : [Math.round((L * r) / 2) * 2, L];
}

/* ---------- pictures ---------- */
const results = new Map();
function result(id, ratio, margin) {
  const p = paramsOf(id), key = JSON.stringify([id, p, ratio, margin]);
  let r = results.get(key);
  if (!r) {
    r = compose(id, p, ratio, margin);
    results.set(key, r);
    if (results.size > 40) results.delete(results.keys().next().value);
  }
  return r;
}
const colors = () => ({ink: S.pat.ink, paper: S.pat.paper, palette: S.pat.color === 'palette' ? S.pat.palette : null, transparent: S.pat.transparent});
/** The pattern as SVG: `inline` for the Figma copy; `meta` keeps the settings in it. */
export function svgOf({id = S.pat.id, inline = false, size = outSize(), meta = true, prefix = 'p'} = {}) {
  const res = result(id, ratioNow(), S.pat.margin), l = layoutOf(id);
  const svg = patternSVG(res, {glyphs: glyphsOf(id), ...colors(), inline, outW: size[0], outH: size[1], prefix, title: `${l.name}, seed ${res.params.seed} (GLYF)`, meta: meta ? encodeMeta(settingsOf(id)) : ''});
  return {res, svg};
}
const blobUrl = svg => URL.createObjectURL(new Blob([svg], {type: 'image/svg+xml'}));

let stage = {key: '', url: '', marks: 0};
/** The stage picture (a blob URL), remade only when something in it changed. */
export function stageNow() {
  const id = S.pat.id, key = JSON.stringify([id, paramsOf(id), ratioNow(), S.pat.margin, glyphsOf(id).map(g => g.els), colors(), outSize()]);
  if (key !== stage.key) {
    const {res, svg} = svgOf({meta: false, prefix: 's'});
    if (stage.url) URL.revokeObjectURL(stage.url);
    stage = {key, url: blobUrl(svg), marks: res.marks.length};
  }
  return stage;
}
const thumbs = new Map();
/** A gallery card's picture: the layout as it's set now, square, in the current colors. */
export function thumbOf(id) {
  const glyphs = glyphsOf(id), key = JSON.stringify([paramsOf(id), glyphs.map(g => g.els), colors()]), t = thumbs.get(id);
  if (t && t.key === key) return t.url;
  if (t) URL.revokeObjectURL(t.url);
  const svg = patternSVG(result(id, 1, 0.06), {glyphs, ...colors(), outW: 240, outH: 240, prefix: 't' + id});
  const url = blobUrl(svg);
  thumbs.set(id, {key, url});
  return url;
}

/* ---------- actions ---------- */
const touch = () => { savePat(); emit(); };
const rand = n => Math.floor(Math.random() * n);
export const PA = {
  pick(id) { if (LAYOUT[id] && id !== S.pat.id) { S.pat.id = id; touch(); } },
  /** The previous or next layout in the gallery (with its filter). */
  step(dir) {
    const list = shownLayouts().length ? shownLayouts() : LAYOUTS, i = list.findIndex(l => l.id === S.pat.id);
    PA.pick(list[(i + dir + list.length) % list.length].id);
  },
  tag(t) { S.pat.tag = t; touch(); },
  set(key, v) { const id = S.pat.id; S.pat.params[id] = {...paramsOf(id), [key]: v}; touch(); },
  reseed() { PA.set('seed', 1 + rand(999)); },
  /** A variation: every setting moved at random within about a third of its range of the default, and a new seed. */
  shuffle() {
    const l = layoutOf(), q = {...paramsOf()};
    for (const p of l.params) {
      if (p.key === 'seed') q.seed = 1 + rand(999);
      else if (p.options) q[p.key] = p.options[rand(p.options.length)].v;
      else {
        const span = (p.max - p.min) * 0.35, lo = Math.max(p.min, p.def - span), hi = Math.min(p.max, p.def + span);
        q[p.key] = +Math.min(p.max, Math.max(p.min, lo + Math.round((Math.random() * (hi - lo)) / p.step) * p.step)).toFixed(4);
      }
    }
    S.pat.params[l.id] = q; touch();
  },
  reset() {
    const id = S.pat.id;
    delete S.pat.params[id]; delete S.pat.glyphs[id];
    if (S.patTemp && S.patTemp.id === id) S.patTemp = null;
    touch();
  },
  toggleGlyph(gid) {
    const id = S.pat.id, cur = pickedIds(id), on = cur.includes(gid);
    if (on && cur.length === 1) return toast('A pattern needs at least one glyph');
    S.pat.glyphs[id] = on ? cur.filter(x => x !== gid) : [...cur, gid];
    if (S.patTemp && S.patTemp.id === id) S.patTemp = null;
    touch();
  },
  setOpt(k, v) { S.pat[k] = v; touch(); },
};

/* ---------- saving ---------- */
const fileBase = () => `glyf-${slug(layoutOf().name)}-${paramsOf().seed}`;
export function savePatternSVG() { saveFile(fileBase() + '.svg', svgOf().svg, 'image/svg+xml'); }
/** The Figma copy: every mark a plain group in its own color, no <use> or currentColor. */
export function copyPatternSVG() {
  copyText(svgOf({inline: true, meta: false}).svg).then(ok =>
    toast(ok ? 'SVG copied. Paste it into Figma or any vector editor.' : 'The clipboard is blocked here. Use Save SVG.', ok ? 'info' : 'error'));
}
async function renderPng() {
  const [w, h] = outSize(), url = blobUrl(svgOf({size: [w, h], meta: false, prefix: 'x'}).svg);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('the browser could not draw the SVG')); img.src = url; });
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(img, 0, 0, w, h);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
    if (!blob) throw new Error('the browser could not make a PNG that size');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
export async function savePatternPNG() {
  try { saveFile(fileBase() + '.png', await renderPng(), 'image/png'); } catch (e) { toast('PNG export failed: ' + e.message, 'error'); }
}
/** The pattern as a PNG for Send to and recipes. */
export async function patternPngBlob() { return {blob: await renderPng(), name: fileBase() + '.png'}; }

/* ---------- settings: links, recipes, saved SVGs ---------- */
/** Everything needed to make the same pattern elsewhere, its glyphs included. */
export function settingsOf(id = S.pat.id) {
  const P = S.pat;
  return {
    app: 'glyf-pattern', v: 1, id, params: paramsOf(id), glyphs: glyphsOf(id).map(g => ({name: g.name, els: g.els})),
    color: P.color, ink: P.ink, paper: P.paper, palette: P.palette, transparent: P.transparent,
    frame: P.frame, customW: P.customW, customH: P.customH, long: P.long, margin: P.margin,
  };
}
const fin = v => typeof v === 'number' && Number.isFinite(v);
const TF = /^[a-z0-9\s().,+-]*$/i;
/** Raw SVG from outside, as safe as an import: no scripts, handlers, outside links or foreign content. */
function cleanRaw(m) {
  if (typeof DOMParser !== 'function' || typeof m !== 'string') return null;
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${m}</svg>`, 'image/svg+xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  const svg = doc.documentElement;
  [...svg.querySelectorAll('script,foreignObject,iframe,image,a,animate,set,animateTransform,animateMotion')].forEach(n => n.remove());
  for (const el of svg.querySelectorAll('*'))
    for (const a of [...el.attributes]) {
      const n = a.name.toLowerCase();
      if (n.startsWith('on') || ((n === 'href' || n === 'xlink:href') && !a.value.startsWith('#')) || /url\(\s*['"]?(?!#)/i.test(a.value)) el.removeAttribute(a.name);
    }
  const ser = new XMLSerializer();
  return [...svg.childNodes].map(n => (n.nodeType === 1 ? ser.serializeToString(n) : '')).join('');
}
/** A glyph's parts from outside: known kinds with numbers only, raw SVG cleaned. */
export function cleanEls(els) {
  const out = [];
  for (const e of Array.isArray(els) ? els.slice(0, 200) : []) {
    if (!e || typeof e !== 'object') continue;
    let o = null;
    if ((e.t === 'rect' || e.t === 'quarter' || e.t === 'tri') && [e.x, e.y, e.w, e.h].every(fin)) {
      o = {t: e.t, x: e.x, y: e.y, w: e.w, h: e.h};
      if (e.t === 'rect' && fin(e.rx)) o.rx = e.rx;
      if (e.t !== 'rect') o.c = [0, 1, 2, 3].includes(e.c) ? e.c : 0;
    } else if (e.t === 'ellipse' && [e.cx, e.cy, e.rx, e.ry].every(fin)) o = {t: 'ellipse', cx: e.cx, cy: e.cy, rx: e.rx, ry: e.ry};
    else if (e.t === 'poly' && Array.isArray(e.pts) && e.pts.length >= 3 && e.pts.every(q => Array.isArray(q) && fin(q[0]) && fin(q[1]))) o = {t: 'poly', pts: e.pts.slice(0, 2000).map(q => [q[0], q[1]])};
    else if (e.t === 'raw') { const m = cleanRaw(e.m); if (m && (!e.tf || (typeof e.tf === 'string' && TF.test(e.tf)))) o = {t: 'raw', m, tf: e.tf || ''}; }
    if (!o) continue;
    if (e.cut) o.cut = true;
    if (e.clip) o.clip = true;
    out.push(o);
  }
  return out;
}
/**
 * Use settings from a link, a recipe or a saved SVG. With temp (recipes) the glyphs are used
 * for now only; otherwise glyphs the library lacks are added to it, out of the set.
 */
export function applySettings(s, {temp = false} = {}) {
  if (!s || typeof s !== 'object' || !LAYOUT[s.id]) return false;
  const l = LAYOUT[s.id], P = S.pat;
  P.id = l.id; P.params[l.id] = cleanParams(l, s.params);
  if (s.color === 'ink' || s.color === 'palette') P.color = s.color;
  for (const k of ['ink', 'paper']) if (isHex(s[k])) P[k] = s[k];
  if (Array.isArray(s.palette) && s.palette.length && s.palette.every(isHex)) P.palette = s.palette.slice(0, MAX_PALETTE);
  if (typeof s.transparent === 'boolean') P.transparent = s.transparent;
  if (typeof s.frame === 'string' && isFrame(s.frame, FRAME_RATIOS)) P.frame = s.frame;
  if (s.customW != null) P.customW = cleanSide(s.customW, P.customW);
  if (s.customH != null) P.customH = cleanSide(s.customH, P.customH);
  if (fin(s.margin)) P.margin = Math.min(0.4, Math.max(0, s.margin));
  if (LONG_SIDES.includes(s.long)) P.long = s.long;
  const gl = (Array.isArray(s.glyphs) ? s.glyphs : []).slice(0, 64).map(g => ({name: String((g && g.name) || 'Glyph').slice(0, 60), els: cleanEls(g && g.els)})).filter(inked);
  if (gl.length && temp) S.patTemp = {id: l.id, glyphs: gl.map((g, i) => ({id: 'recipe-p' + i, ...g, inSet: false}))};
  else if (gl.length) {
    const ids = [];
    let added = 0;
    for (const g of gl) {
      const k = elsKey(g), have = S.lib.shapes.find(x => elsKey(x) === k);
      if (have) ids.push(have.id);
      else { const n = {id: uid(), ...g, inSet: false}; S.lib.shapes.push(n); ids.push(n.id); added++; }
    }
    P.glyphs[l.id] = ids; S.patTemp = null;
    if (added) { changed(); toast(`Added ${added} glyph${added > 1 ? 's' : ''} from the pattern to your library`); }
  }
  savePat(); emit();
  return true;
}

const b64u = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const encodeMeta = s => b64u(new TextEncoder().encode(JSON.stringify(s)));

/** The settings as a link: deflated where the browser can, so links stay short. */
async function linkCode() {
  const json = new TextEncoder().encode(JSON.stringify(settingsOf()));
  return typeof CompressionStream === 'function' ? 'z' + b64u(await through(json, new CompressionStream('deflate-raw'))) : 'j' + b64u(json);
}
async function readLinkCode(code) {
  const bytes = unb64u(code.slice(1)), raw = code[0] === 'z' ? await through(bytes, new DecompressionStream('deflate-raw')) : bytes;
  return JSON.parse(new TextDecoder().decode(raw));
}
export async function copyPatternLink() {
  const url = location.origin + location.pathname + '#pattern=' + (await linkCode());
  toast((await copyText(url)) ? 'Link copied. It carries the settings and the glyphs.' : 'Could not copy the link', 'info');
}
/** Open a pattern link in the address (on load, or pasted into an open tab). True if there was one. */
export async function openPatternHash() {
  const m = /^#pattern=([A-Za-z0-9_-]+)/.exec(location.hash);
  if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search + '#patterns');
  try {
    if (!applySettings(await readLinkCode(m[1]))) throw new Error('bad');
    toast('Opened the linked pattern');
  } catch (e) { toast('That pattern link is damaged or from a newer GLYF', 'error'); }
  return true;
}
/** An SVG saved from Patterns carries its settings: open them. False if it has none. */
export function readPatternSVG(text) {
  const m = /<metadata id="glyf-pattern">([A-Za-z0-9_-]+)<\/metadata>/.exec(text || '');
  if (!m) return false;
  try { return applySettings(JSON.parse(new TextDecoder().decode(unb64u(m[1])))); } catch (e) { return false; }
}

/* ---------- recipes ---------- */
/** Recipe hooks for Patterns (media.js routes to these while Patterns is showing). */
export const patternRecipe = {
  get: () => settingsOf(),
  apply: s => applySettings(s, {temp: true}),
  setSize(w, h) { S.pat.customW = cleanSide(w, S.pat.customW); S.pat.customH = cleanSide(h, S.pat.customH); S.pat.frame = CUSTOM.id; touch(); },
  /** Wait for the glyphs' ink to be measured, so the glyph order matches the saved picture. */
  async ready() { glyphsOf(); for (let n = 0; pending.size && n < 400; n++) await new Promise(r => setTimeout(r, 25)); },
  still: patternPngBlob,
};
