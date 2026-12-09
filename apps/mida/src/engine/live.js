// MIDA's live side: the stage and its loop, the pointer, editing with Undo and Redo, GLYF's
// glyphs, the picture, exports (PNG, SVG, MP4, HTML, React), links, project files, saved
// looks and the recipe hooks. The drawing itself is the engine's (@studio/core/mida).
import {
  saveFile, pickFiles, copyText, encodeFramesToMp4, canEncodeVideo, createLiveSender, takeSent, TOOL_NAMES, suiteGlyphs, watchGlyphs,
  rasterGlyphs, tintGlyph, isImageFile, loadImageFile, noteStart, noteIncoming, registerRecipeTool, suitePalettes,
} from '@studio/core';
import {
  cleanScene, cleanLayer, MAX_LAYERS, PICTURE_SIDE, patternSize, outSize, sceneMoves, respondsToPointer, createCompositor, drawScene,
  sceneSVG, readSvgMetadata, patternHtml, reactComponent, pictureFromRGBA, decodePicture, randomLayer, randomSystem, BRAND,
  BRAND_SETS, STARTERS, starterScene, glyphSets, rngFrom, takesAspect,
} from '@studio/core/mida';
import runtime from 'virtual:mida-runtime';
import monoBold from '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2?inline';
import {S, emit, toast, persist, saved, FPS, newSeed, prefersStill} from './core.js';
import {stateFile, readProject, encodeLink, decodeLink, linkCodeOf, svgMeta, sceneFromSvgMeta, recipeSettings, fromRecipe, fileStem} from './config.js';

export {useStore, selected, toast} from './core.js';

/* ---------- changes, with Undo and Redo ---------- */
const hist = {undo: [], redo: [], group: '', at: 0};
const snapshot = () => ({scene: S.scene, sel: S.sel, starter: S.starter});
/** Keep the scene as it is now for Undo; edits in one group within a moment are one step (a slider drag). */
function remember(group) {
  const now = Date.now();
  if (group && group === hist.group && now - hist.at < 1500) { hist.at = now; return; }
  hist.undo.push(snapshot());
  if (hist.undo.length > 100) hist.undo.shift();
  hist.redo.length = 0;
  hist.group = group;
  hist.at = now;
}
export const canUndo = () => hist.undo.length > 0;
export const canRedo = () => hist.redo.length > 0;
function restore(e) {
  S.scene = e.scene;
  S.sel = e.sel;
  S.starter = e.starter;
  hist.group = '';
  changed({frame: true});
}
export function undo() { const e = hist.undo.pop(); if (e) { hist.redo.push(snapshot()); restore(e); } }
export function redo() { const e = hist.redo.pop(); if (e) { hist.undo.push(snapshot()); restore(e); } }

/** After any change to the scene: keep it, redraw, tell React. */
function changed({frame = false} = {}) {
  S.version++;
  S.sel = Math.min(Math.max(0, S.sel), S.scene.layers.length - 1);
  if (S.time > S.scene.loop) S.time %= S.scene.loop;
  persist();
  if (frame) fitStage();
  requestDraw();
  emit();
}
/** Show `scene` (one Undo step, or part of `group`). */
function commit(scene, {group = '', starter = '', frame = false} = {}) {
  remember(group);
  S.scene = cleanScene(scene);
  S.starter = starter;
  changed({frame});
}

/** Change scene settings (seed, background, frame, motion…); `group` joins a slider drag into one step. */
export function setScene(patch, group = '') {
  const frame = ['frame', 'customW', 'customH', 'units'].some(k => k in patch);
  commit({...S.scene, ...patch}, {group: group && 'scene:' + group, frame});
}
/** Change the selected layer. */
export function setLayer(patch, group = '') {
  const layers = S.scene.layers.slice();
  layers[S.sel] = cleanLayer({...layers[S.sel], ...patch});
  commit({...S.scene, layers}, {group: group && `layer:${S.sel}:${group}`});
}

/* ---------- layers ---------- */
export function selectLayer(i) {
  if (i < 0 || i >= S.scene.layers.length || i === S.sel) return;
  S.sel = i;
  hist.group = '';
  persist();
  emit();
}
export function toggleVisible(i) {
  const layers = S.scene.layers.slice();
  layers[i] = {...layers[i], visible: !layers[i].visible};
  commit({...S.scene, layers});
}
/** The brand (or suite palette) colors that read on the background, for new layers. */
export function layerColors(sc = S.scene) {
  let colors = null;
  if (S.colors !== 'brand') colors = suitePalettes().find(p => p.id === S.colors)?.colors || null;
  if (!colors) colors = BRAND_SETS.find(b => b.bg === sc.background)?.colors || Object.values(BRAND);
  const own = colors.filter(c => c !== sc.background);
  return own.length ? own : colors;
}
const unusedColor = () => layerColors().find(c => !S.scene.layers.some(l => l.fill === c)) || layerColors()[0];
export function addLayer() {
  if (S.scene.layers.length >= MAX_LAYERS) return toast(`Up to ${MAX_LAYERS} layers`, 'info');
  const fill = unusedColor(), layers = S.scene.layers.slice();
  layers.push(cleanLayer({name: `Layer ${layers.length + 1}`, shape: 'dot', mode: 'fractal', size: 10, gap: 4, cut: 50, range: 60, fill, stroke: fill, salt: newSeed()}));
  S.sel = layers.length - 1;
  commit({...S.scene, layers});
}
export function duplicateLayer() {
  if (S.scene.layers.length >= MAX_LAYERS) return toast(`Up to ${MAX_LAYERS} layers`, 'info');
  const layers = S.scene.layers.slice(), src = layers[S.sel], names = layers.map(l => l.name);
  let name = `${src.name} copy`;
  for (let n = 2; names.includes(name); n++) name = `${src.name} copy ${n}`;
  layers.splice(S.sel + 1, 0, cleanLayer({...src, name}));
  S.sel++;
  commit({...S.scene, layers});
}
export function removeLayer() {
  if (S.scene.layers.length <= 1) return toast('Keep at least one layer', 'info');
  const layers = S.scene.layers.filter((_, i) => i !== S.sel);
  S.sel = Math.min(S.sel, layers.length - 1);
  commit({...S.scene, layers});
}
/** Move the selected layer up the stack (+1, drawn later) or down (-1). */
export function moveLayer(dir) {
  const i = S.sel, j = i + dir, layers = S.scene.layers.slice();
  if (j < 0 || j >= layers.length) return;
  [layers[i], layers[j]] = [layers[j], layers[i]];
  S.sel = j;
  commit({...S.scene, layers});
}
/** New random settings for the selected layer (it keeps how it follows the pointer). */
export function randomizeLayer() {
  const l = S.scene.layers[S.sel], others = S.scene.layers.filter((_, i) => i !== S.sel);
  const fresh = randomLayer(rngFrom(newSeed()), {colors: layerColors(), avoid: others.map(o => o.fill), glyphIds: glyphList.map(g => g.id), first: S.sel === 0, taken: others.map(o => o.name)});
  const layers = S.scene.layers.slice();
  layers[S.sel] = cleanLayer({...fresh, mouse: l.mouse, mouseStrength: l.mouseStrength});
  commit({...S.scene, layers});
}

/* ---------- whole scenes ---------- */
const frameOf = sc => ({frame: sc.frame, customW: sc.customW, customH: sc.customH, long: sc.long, units: sc.units});
/** Show a starter (it keeps the frame and the picture). */
export function applyStarter(id) {
  if (!STARTERS.some(s => s.id === id)) return;
  S.sel = 0;
  S.time = 0;
  S.playing = !prefersStill();
  commit(starterScene(id, {...frameOf(S.scene), picture: S.scene.picture}), {starter: id});
}
/** A new random system in the chosen colors (it keeps the frame, the motion and the picture). */
export function newSystem() {
  let colors = null;
  if (S.colors !== 'brand') colors = suitePalettes().find(p => p.id === S.colors)?.colors || null;
  const sys = randomSystem(newSeed(), {colors, glyphIds: glyphList.map(g => g.id)});
  S.sel = 0;
  S.time = 0;
  commit({...S.scene, seed: sys.seed, background: sys.background, transparent: false, layers: sys.layers});
}
export const shuffleSeed = () => setScene({seed: newSeed()});
export function setColorSource(id) {
  S.colors = id || 'brand';
  persist();
  emit();
}
/** Recolor with a palette: the background from it (darkest or lightest), the layers in turn. */
export function applyPalette(colors) {
  if (!colors || colors.length < 2) return;
  const lum = c => { const n = parseInt(c.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
  const dark = lum(S.scene.background) < 128, sorted = [...colors].sort((a, b) => lum(a) - lum(b)), bg = dark ? sorted[0] : sorted[sorted.length - 1];
  const marks = colors.filter(c => c !== bg && Math.abs(lum(c) - lum(bg)) > 30), use = marks.length ? marks : colors.filter(c => c !== bg);
  const layers = S.scene.layers.map((l, i) => cleanLayer({...l, fill: use[i % use.length], stroke: l.hollow || l.stroke === l.fill ? use[i % use.length] : l.stroke}));
  commit({...S.scene, background: bg, layers});
}
/** Replace everything (links, projects, looks, recipes); keepPicture keeps the picture on show when sc has none. */
export function applyScene(sc, {keepPicture = false, remember: rec = true} = {}) {
  const next = cleanScene(sc);
  if (!next.picture && keepPicture) next.picture = S.scene.picture;
  if (rec) remember('');
  S.scene = next;
  S.sel = 0;
  S.starter = '';
  S.time = 0;
  changed({frame: true});
}

/* ---------- the stage ---------- */
let canvas = null, ctx = null, resize = null, last = 0, lastEmit = 0, needsDraw = true, cancelExport = false;
const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
const compositor = createCompositor(makeCanvas);
// Offer the stage to other windows of the suite (the live link); a new watcher gets one more draw.
const live = createLiveSender({label: 'Dot grid', onWatch: () => requestDraw()});

/** Where the loop is, 0..1. */
export const phase = () => (S.time % S.scene.loop) / S.scene.loop || 0;
export const moving = () => S.playing && sceneMoves(S.scene);
export function requestDraw() { needsDraw = true; }

let picCache = {data: null, pic: null};
/** The scene's picture, decoded (kept while it doesn't change). */
function pictureNow() {
  const p = S.scene.picture;
  if (!p) return null;
  if (picCache.data !== p.data) picCache = {data: p.data, pic: decodePicture(p)};
  return picCache.pic;
}

function draw() {
  needsDraw = false;
  if (!canvas || !ctx || canvas.width < 2) return;
  const [W, H] = patternSize(S.scene);
  wantMasks(STAGE_GLYPHS);
  compositor.draw(ctx, S.scene, {W, H, t: phase(), pointer: S.pointer, picture: pictureNow()}, {version: `${S.version}.${glyphVersion}`, playing: moving(), glyphImage: glyphImageAt(STAGE_GLYPHS)});
  live.frame(canvas);
}

/** Fit the stage's canvas inside its box at the frame's shape, then size its pixels. */
export function fitStage() {
  if (!canvas?.parentElement) return;
  const box = canvas.parentElement.getBoundingClientRect(), [W, H] = patternSize(S.scene), a = W / H;
  let w = box.width, h = w / a;
  if (h > box.height) { h = box.height; w = h * a; }
  canvas.style.width = Math.floor(w) + 'px';
  canvas.style.height = Math.floor(h) + 'px';
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const pw = Math.max(2, Math.round(Math.floor(w) * dpr)), ph = Math.max(2, Math.round(Math.floor(h) * dpr));
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  draw();
}

/** Hand the stage canvas over (null to let go). */
export function attachCanvas(c) {
  resize?.disconnect();
  if (!c) { canvas = null; ctx = null; return; }
  canvas = c;
  ctx = c.getContext('2d');
  resize = new ResizeObserver(fitStage);
  resize.observe(c.parentElement);
  fitStage();
}

function tick(now) {
  requestAnimationFrame(tick);
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  if (S.exporting) return;
  if (moving()) { S.time = (S.time + dt) % S.scene.loop; needsDraw = true; }
  if (needsDraw) draw();
  if (now - lastEmit > 250) { lastEmit = now; if (moving()) emit(); }
}
if (typeof window !== 'undefined') {
  requestAnimationFrame(tick);
  window.addEventListener('blur', () => pointerLeave());
  document.fonts?.ready?.then(() => { S.version++; requestDraw(); });
}

export function togglePlay() {
  S.playing = !S.playing;
  requestDraw();
  emit();
}
export function restart() {
  S.time = 0;
  requestDraw();
  emit();
}

/* ---------- the pointer ---------- */
export function pointerMove(ev) {
  if (!canvas) return;
  const r = canvas.getBoundingClientRect(), [W, H] = patternSize(S.scene);
  S.pointer = {x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H};
  if (S.scene.layers.some(respondsToPointer)) requestDraw();
}
export function pointerLeave() {
  if (!S.pointer) return;
  S.pointer = null;
  requestDraw();
}

/** Ctrl/Cmd+Z undoes; Shift+Ctrl/Cmd+Z or Ctrl+Y redoes; Space plays or pauses (outside text fields). */
export function keydown(ev) {
  const t = ev.target;
  if (ev.defaultPrevented || ev.isComposing || ev.altKey) return;
  if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
  const mod = ev.ctrlKey || ev.metaKey, k = ev.key.toLowerCase();
  if (mod && k === 'z') { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); }
  else if (mod && k === 'y') { ev.preventDefault(); redo(); }
}

/* ---------- GLYF's glyphs ---------- */
// MIDA draws glyphs from GLYF's shared set (GLYF publishes it when it opens). Until then, the
// engine's stand-ins fill the pickers; they stay drawable after GLYF's set arrives.
const STAGE_GLYPHS = 256;
let glyphList = [], drawList = [], glyphVersion = 0, glyphLoad = 0;
const masks = new Map(); // `${size}|${id}` → the glyph's ink as a canvas
const loading = new Set();
const usedGlyphs = sc => [...new Set(sc.layers.filter(l => l.visible && l.shape === 'glyph').flatMap(l => l.glyphs))];
/** Rasterize the glyphs in use at `size`; resolves when they are ready. */
function ensureMasks(size, ids = usedGlyphs(S.scene)) {
  const n = glyphLoad, todo = drawList.filter(g => ids.includes(g.id) && !masks.has(size + '|' + g.id));
  if (!todo.length) return Promise.resolve();
  return rasterGlyphs(todo, size).then(rs => {
    if (n !== glyphLoad) return;
    rs.forEach((r, k) => { if (r.mask) masks.set(size + '|' + todo[k].id, r.mask); });
  });
}
/** Start loading masks the stage lacks (it redraws when they arrive). */
function wantMasks(size) {
  const missing = usedGlyphs(S.scene).filter(id => !masks.has(size + '|' + id) && !loading.has(size + '|' + id) && drawList.some(g => g.id === id));
  if (!missing.length) return;
  missing.forEach(id => loading.add(size + '|' + id));
  ensureMasks(size, missing).then(() => {
    missing.forEach(id => loading.delete(size + '|' + id));
    glyphVersion++;
    requestDraw();
  });
}
const glyphImageAt = size => (id, color) => {
  const m = masks.get(size + '|' + id);
  return m ? tintGlyph(m, color) : null;
};
function loadGlyphs() {
  glyphLoad++;
  const shared = suiteGlyphs(), sets = glyphSets(shared);
  glyphList = sets.pick;
  drawList = sets.draw;
  S.glyphCount = shared.length;
  masks.clear();
  loading.clear();
  glyphVersion++;
  S.glyphsReady = true;
  requestDraw();
  emit();
}
if (typeof window !== 'undefined') { loadGlyphs(); watchGlyphs(loadGlyphs); }
/** The glyphs the pickers offer: [{value, label}], plus `gid` when it isn't among them. */
export function glyphChoices(gid) {
  const opts = glyphList.map(g => ({value: g.id, label: g.name || 'Glyph'}));
  if (!gid || glyphList.some(g => g.id === gid)) return opts;
  const g = drawList.find(x => x.id === gid);
  return [...opts, {value: gid, label: g ? `${g.name || 'Glyph'} (stand-in)` : 'Missing glyph'}];
}
export const usesStandIns = () => !S.glyphCount;
export const firstGlyph = () => glyphList[0]?.id || 'mida-leaf';
const glyphMap = () => Object.fromEntries(drawList.map(g => [g.id, g]));

/* ---------- the picture (Picture-mode layers) ---------- */
const lum = c => { const n = parseInt(c.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255); };
/**
 * Use a picture file for Picture-mode layers. With none in the scene, a Picture layer is added
 * on top (on a dark background it draws the light parts). asInput: a recipe starts from it.
 */
export async function openPicture(file, {asInput = true, from = ''} = {}) {
  if (!file) return false;
  try {
    const c = await loadImageFile(file, PICTURE_SIDE), px = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const picture = pictureFromRGBA(px, c.width, c.height, file.name || 'picture');
    const layers = S.scene.layers.slice();
    let added = false;
    if (!layers.some(l => l.visible && l.mode === 'image') && layers.length < MAX_LAYERS) {
      const colors = layerColors(), fill = colors.reduce((a, b) => (Math.abs(lum(b) - lum(S.scene.background)) > Math.abs(lum(a) - lum(S.scene.background)) ? b : a), colors[0]);
      layers.push(cleanLayer({name: 'Picture', shape: 'dot', mode: 'image', size: 8, gap: 1, cut: 6, range: 100, fill, stroke: fill, invert: lum(S.scene.background) < 128, salt: newSeed()}));
      S.sel = layers.length - 1;
      added = true;
    }
    commit({...S.scene, picture, layers});
    if (asInput) noteIncoming(file);
    const what = `Opened ${file.name}${from ? ` from ${from}` : ''}`;
    toast(added ? `${what}: a Picture layer draws it` : what);
    return true;
  } catch (e) {
    console.error(e);
    toast('Could not read that picture. Try a PNG or JPEG.', 'error');
    return false;
  }
}
export async function pickPicture() {
  const [f] = await pickFiles('image/*');
  if (f) openPicture(f);
}
export const clearPicture = () => commit({...S.scene, picture: null});

/* ---------- exports ---------- */
const stem = () => fileStem(S.starter, S.scene.seed);
export const exportDims = () => outSize(S.scene);
export const videoSupported = canEncodeVideo;
export const setVideoLoops = v => { S.videoLoops = Math.min(4, Math.max(1, Math.round(v) || 1)); persist(); emit(); };
const pow2 = v => 2 ** Math.ceil(Math.log2(Math.max(1, v)));
/** Glyph masks big enough for a w-pixel-wide export. */
function exportGlyphSize(sc, w) {
  const [W] = patternSize(sc), zoom = w / W;
  const big = Math.max(0, ...sc.layers.filter(l => l.visible && l.shape === 'glyph').map(l => l.size * Math.max(1, takesAspect(l.shape) ? l.aspect : 1)));
  return Math.min(1024, Math.max(128, pow2(big * zoom)));
}
let scratchCanvas = null;
const scratch = (w, h) => (scratchCanvas ||= makeCanvas(w, h));
/** Draw the scene at loop phase t onto a w × h canvas c (made when not given). */
async function renderFrame(sc, w, h, t, c = makeCanvas(w, h)) {
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const size = exportGlyphSize(sc, w), [W, H] = patternSize(sc);
  await ensureMasks(size, usedGlyphs(sc));
  if (sc.layers.some(l => l.visible && (l.shape === 'ascii' || l.shape === 'binary'))) await document.fonts?.load?.('700 32px "JetBrains Mono"').catch(() => null);
  drawScene(c.getContext('2d'), sc, {W, H, t, pointer: null, picture: pictureNow()}, {glyphImage: glyphImageAt(size), scratch});
  return c;
}
const report = r => toast(r.message, r.status === 'error' ? 'error' : 'info');

/** The frame on show, at export size, as a PNG: what Save PNG saves and Send to sends. */
export async function stillBlob() {
  if (S.exporting) throw new Error('Wait for the render that is running');
  const [w, h] = exportDims(), c = await renderFrame(S.scene, w, h, phase());
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  c.width = c.height = 0;
  if (!blob) throw new Error('the browser could not make the picture; try a smaller size');
  return {blob, name: stem() + '.png'};
}
export async function exportPNG() {
  try {
    const out = await stillBlob();
    report(await saveFile(out.name, out.blob, 'image/png'));
  } catch (e) {
    console.error(e);
    toast('Could not save the picture: ' + e.message, 'error');
  }
}

/** The SVG of the frame on show (its settings in the metadata, so dropping it back reopens it). */
export function svgText() {
  const [w, h] = exportDims();
  return sceneSVG(S.scene, {width: w, height: h, t: phase(), glyphs: glyphMap(), title: 'MIDA dot grid', meta: svgMeta(S.scene)});
}
export async function exportSVG() {
  try {
    report(await saveFile(stem() + '.svg', new Blob([svgText()], {type: 'image/svg+xml'}), 'image/svg+xml'));
  } catch (e) {
    console.error(e);
    toast('Could not save the SVG: ' + e.message, 'error');
  }
}

/** Render the MP4 (whole loops from the start): {blob, name, codecNote}; null when cancelled. */
export async function renderMP4() {
  if (S.exporting) return null;
  const sc = S.scene, loops = S.videoLoops;
  if (!sceneMoves(sc)) throw new Error('Choose a motion first (Slide, Swirl or Evolve), with a layer whose speed is above 0');
  const frames = Math.max(2, Math.round(sc.loop * FPS * loops)), [w, h] = exportDims();
  cancelExport = false;
  S.exporting = {done: 0, total: frames, label: 'Rendering video'};
  emit();
  try {
    const c = makeCanvas(w, h);
    await renderFrame(sc, w, h, 0, c);
    const [W, H] = patternSize(sc), size = exportGlyphSize(sc, w), picture = pictureNow(), glyphImage = glyphImageAt(size);
    const {blob, codecNote} = await encodeFramesToMp4({
      width: w, height: h, fps: FPS, frames,
      drawFrame: i => { drawScene(c.getContext('2d'), sc, {W, H, t: ((i / frames) * loops) % 1, pointer: null, picture}, {glyphImage, scratch}); return c; },
      onProgress: ({frame, total}) => { if (frame % 4 === 0 || frame === total) { S.exporting = {...S.exporting, done: frame, total}; emit(); } },
      isCancelled: () => cancelExport,
    });
    return blob ? {blob, name: stem() + '.mp4', codecNote} : null;
  } finally {
    S.exporting = null;
    emit();
  }
}
export async function exportMP4() {
  if (S.exporting) return;
  try {
    const out = await renderMP4();
    if (out) { const r = await saveFile(out.name, out.blob, 'video/mp4'); report(r.status === 'error' ? r : {...r, message: r.message + (out.codecNote || '')}); }
    else toast('Export cancelled');
  } catch (e) {
    console.error(e);
    toast(e.message || 'Could not make the video', 'error');
  }
}
export const cancelExportRun = () => { cancelExport = true; };

/** The standalone HTML page: the scene, its picture and glyphs, the runtime and (for characters) the font. */
export const htmlText = () => patternHtml(S.scene, {runtime, font: monoBold, glyphs: glyphMap(), title: 'MIDA pattern'});
export async function exportHTML() {
  try {
    report(await saveFile(stem() + '.html', new Blob([htmlText()], {type: 'text/html'}), 'text/html'));
  } catch (e) {
    console.error(e);
    toast('Could not save the page: ' + e.message, 'error');
  }
}
export async function copyHTML() {
  toast((await copyText(htmlText())) ? 'HTML copied' : 'Could not copy the HTML', 'info');
}
export async function copyReact() {
  toast((await copyText(reactComponent(htmlText(), S.scene))) ? 'React component copied' : 'Could not copy the component', 'info');
}

/* ---------- links, project files and saved SVGs ---------- */
async function openLink(code) {
  const sc = await decodeLink(code).catch(() => null);
  if (!sc) return toast('That link is damaged, so it was ignored', 'error');
  history.replaceState(null, '', location.pathname + location.search);
  applyScene(sc, {keepPicture: true});
  toast('Opened the linked look');
}
const codeInAddress = () => linkCodeOf(location.hash);
if (typeof window !== 'undefined' && codeInAddress()) openLink(codeInAddress());
// A link pasted into an open tab only changes the hash, so apply it without a reload.
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { const c = codeInAddress(); if (c) openLink(c); });

export async function copyLink() {
  try {
    const url = location.origin + location.pathname + '#c=' + (await encodeLink(S.scene));
    toast((await copyText(url)) ? (S.scene.picture ? 'Link copied (without the picture)' : 'Link copied') : 'Could not copy the link', 'info');
  } catch (e) {
    console.error(e);
    toast('Could not make the link', 'error');
  }
}
export async function saveProject() {
  const blob = new Blob([JSON.stringify(stateFile(S.scene), null, 2)], {type: 'application/json'});
  report(await saveFile(stem() + '.mida.json', blob, 'application/json'));
}
/** Open a project, a saved SVG (it carries its settings) or a picture. */
export async function openFile(file) {
  if (!file) return;
  const name = file.name || '';
  if (/\.json$/i.test(name) || file.type === 'application/json') {
    let json = null;
    try { json = JSON.parse(await file.text()); } catch (e) { json = null; }
    const sc = readProject(json);
    if (sc) { applyScene(sc); toast('Opened ' + name); return; }
    return toast('That file is not a MIDA project', 'error');
  }
  if (/\.svg$/i.test(name) || file.type === 'image/svg+xml') {
    const sc = sceneFromSvgMeta(readSvgMetadata(await file.text()));
    if (sc) { applyScene(sc, {keepPicture: true}); toast('Opened the system from ' + name); return; }
    return toast('That SVG has no MIDA settings in it', 'info');
  }
  if (isImageFile(file)) return openPicture(file);
  toast('Drop a MIDA project (.mida.json), a saved SVG or a picture', 'info');
}
export async function openProjectPicker() {
  const [f] = await pickFiles('.json,.svg,image/*');
  openFile(f);
}

/* ---------- saved looks ---------- */
const storeLooks = () => {
  if (!saved.set('looks.v1', S.looks)) toast('Browser storage is full: the look was kept for now but not stored', 'error');
};
export function saveLook(name) {
  name = String(name || '').trim().slice(0, 60);
  if (!name) return;
  const i = S.looks.findIndex(l => l.name.toLowerCase() === name.toLowerCase());
  const look = {name, state: stateFile(S.scene)};
  if (i >= 0) S.looks[i] = look; else S.looks.push(look);
  storeLooks();
  emit();
  toast(i >= 0 ? `Updated "${name}"` : `Saved "${name}"`);
}
export function applyLook(name) {
  const l = S.looks.find(x => x.name === name), sc = l && readProject(l.state);
  if (sc) { applyScene(sc); toast(`Using "${name}"`); }
}
export const deleteLook = name => { S.looks = S.looks.filter(l => l.name !== name); storeLooks(); emit(); };

/* ---------- arriving: a picture another tool sent, recipes ---------- */
/** The picture another tool sent here (Send to → MIDA) becomes the scene's picture. */
export async function openSent() {
  const file = await takeSent();
  if (!file) return false;
  return openPicture(file, {from: TOOL_NAMES[file.from] || 'another tool'});
}

// MIDA starts a chain itself, or takes a picture in for its Picture layers. A step keeps the
// scene (without the picture, which is the step's input) and the moment shown.
noteStart();
registerRecipeTool({
  toast: (msg, kind) => (S.toast ? S.toast(msg, kind) : setTimeout(() => toast(msg, kind), 500)),
  getSettings: () => recipeSettings(S.scene, S.time),
  applySettings(s) {
    const st = fromRecipe(s);
    applyScene(st.scene, {remember: false});
    S.time = st.time;
    S.playing = false;
    requestDraw();
    emit();
  },
  setSize: (w, h) => setScene({frame: 'custom', customW: w, customH: h}),
  async load(file) {
    if (!(await openPicture(file, {asInput: false}))) throw new Error(`MIDA could not open ${file.name}`);
  },
  async ready() {
    await new Promise(r => setTimeout(r, 60));
    await ensureMasks(STAGE_GLYPHS);
    draw();
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  },
  renderStill: () => stillBlob(),
  canVideo: () => canEncodeVideo() && sceneMoves(S.scene),
  renderVideo() {
    if (!canEncodeVideo()) throw new Error('This browser cannot encode video. Use Chrome or Edge.');
    return renderMP4();
  },
});

/** What the page was opened with: a link (handled above) or a picture another tool sent. */
export async function init() {
  await openSent().catch(e => { console.error(e); return false; });
}
