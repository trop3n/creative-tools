// TRAXUS's Tiles view and the glue between the views: the stage and its loop, pointer editing
// of the tile, GLYF's glyphs, exports, links, project files, saved looks and the recipe hooks.
// The Kaleidoscope view's own code is in kaleido.js.
import {
  saveFile, pickFiles, copyText, encodeFramesToMp4, canEncodeVideo, createLiveSender, openWebcam, openLiveSource,
  takeSent, TOOL_NAMES, suiteGlyphs, watchGlyphs, rasterGlyphs, tintGlyph, isImageFile, isVideoFile, noteStart, registerRecipeTool,
} from '@studio/core';
import {
  SYMMETRIES, FAMILIES, neighborColorCounts, tileHandles, tileBox, movePoint, addPoint, removePoint, plainTile,
  varyTile, checkTile, symmetry, inv, apply, tilingSVG, singleTileSVG,
} from '@studio/core/tiling';
import {
  MAX_COLORS, MAX_DETAILS, COLOR_MODES, MOTIONS, ALONG, LONG_SIDES, STARTERS, cleanConfig, cleanState, stateFile, readProject,
  encodeLink, decodeLink, linkCodeOf, svgMeta, readSvgMeta, recipeSettings, fromRecipe, starterConfig, shapeTile,
  outSize, aspectOf, symName,
} from './config.js';
import {frameAt, tilesMoves} from './motion.js';
import {planFrame, drawPlan, drawEdit, drawFrame, baseTile, reachIn, sameHandle, check, drawableDetails, linePx} from './draw.js';
import {kaleidoMoves} from './kaleido-motion.js';
import {S, emit, useStore, toast, persist, currentState, FPS, newSeed, saved, prefersStill} from './core.js';
import {
  drawKal, kalTick, kalExportDims, kalStillBlob, kalRenderMP4, kalExportMP4, kalExportPNG as kalExportPNGRun,
  kalCancelExport, kalEnter, kalTogglePlay, kalRestart, kalVideoSeconds, setKal, pickSample, openMedia, startCamera, startLive,
  setOpenWebcam, usePicture, kalLoops, kaleidoCanvasOf, attachKalCanvas as attachKaleidoCanvas, setKalDrawn,
} from './kaleido.js';

export {
  useStore, STARTERS, MAX_COLORS, MAX_DETAILS, COLOR_MODES, MOTIONS, ALONG, LONG_SIDES, SYMMETRIES, FAMILIES,
  neighborColorCounts, outSize, check, kalExportDims, kalVideoSeconds, toast,
};
export {SAMPLES} from './samples.js';
export {takesShape, takesLean} from './kaleido-motion.js';
setOpenWebcam(openWebcam);

/* ---------- the whole state ---------- */
/** Replace everything (links, projects, recipes, saved looks). */
export function applyState(st) {
  const s = cleanState(st);
  S.config = s.tiles;
  S.kaleido = s.kaleido;
  S.view = s.view;
  S.selected = null;
  S.edit = false;
  S.drag = null;
  S.starter = '';
  S.time = 0;
  historyReset();
  if (s.view === 'kaleido') kalEnter();
  persist();
  fitStage();
  draw();
  emit();
}

/* ---------- links: the state in the address (#c=…) ---------- */
async function openLink(code) {
  const st = await decodeLink(code).catch(() => null);
  if (!st) return toast('That link is damaged, so it was ignored', 'error');
  history.replaceState(null, '', location.pathname + location.search);
  applyState(st);
  toast('Opened the linked look');
}
const codeInAddress = () => linkCodeOf(location.hash);
if (typeof window !== 'undefined' && codeInAddress()) openLink(codeInAddress());
// A link pasted into an open tab only changes the hash, so apply it without a reload.
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { const c = codeInAddress(); if (c) openLink(c); });

/* ---------- the Tiles view: editing the tile (with Undo and Redo) ---------- */
const edits = {undo: [], redo: []};
const historyReset = () => { edits.undo.length = 0; edits.redo.length = 0; };
/** Remember `tile` as it was before a change, so Undo can bring it back. */
function remember(tile) {
  if (!tile) return;
  edits.undo.push(tile);
  if (edits.undo.length > 100) edits.undo.shift();
  edits.redo.length = 0;
}
export const canUndo = () => edits.undo.length > 0;
export const canRedo = () => edits.redo.length > 0;
export function undo() {
  const t = edits.undo.pop();
  if (!t) return;
  edits.redo.push(S.config.tile);
  setTile(t, {remember: false});
}
export function redo() {
  const t = edits.redo.pop();
  if (!t) return;
  edits.undo.push(S.config.tile);
  setTile(t, {remember: false});
}
/** Show `tile` (the tile on show can be undone unless remember is false). */
export function setTile(tile, {remember: rec = true} = {}) {
  if (!tile) return;
  if (rec) remember(S.config.tile);
  S.config = cleanConfig({...S.config, tile});
  S.starter = '';
  if (S.selected && !tileHandles(tile).some(h => sameHandle(h, S.selected))) S.selected = null;
  S.time = 0;
  S.playing = false;
  persist();
  draw();
  emit();
}
/** Switch symmetry: the current Shape settings generate a tile for it, and the editor opens. */
export function setSymmetry(id) {
  if (!symmetry(id) || id === S.config.tile.sym) return;
  setTile(shapeTile(id, S.config, S.config.tile.smooth));
  S.edit = true;
  emit();
}
/** A new generated tile from the Shape settings (New seed rolls the seed first). */
export function generate({newSeed: roll = true} = {}) {
  const seed = roll ? newSeed() : S.config.seed;
  S.config = cleanConfig({...S.config, seed});
  setTile(shapeTile(S.config.tile.sym, S.config, S.config.tile.smooth));
}
/** Shuffle: a small variation of the tile on show. */
export function shuffle() {
  setTile(varyTile(S.config.tile, {seed: newSeed(), amount: 0.12}));
}
/** The plain skeleton, with no bends. */
export function makePlain() {
  setTile(plainTile(S.config.tile.sym, S.config.tile.smooth));
}
/** Change one Tiles setting (tile edits go through setTile, so they can be undone). */
export const set = (key, value) => setConfig({[key]: value});
/** Change several Tiles settings at once. */
export function setConfig(patch) {
  S.config = cleanConfig({...S.config, ...patch});
  S.starter = '';
  if (patch.loop !== undefined || patch.motion !== undefined) S.time = Math.min(S.time, S.config.loop);
  persist();
  if ('aspect' in patch || 'customW' in patch || 'customH' in patch) fitStage();
  draw();
  emit();
}
/** Show a starter (it keeps the frame settings). */
export function applyStarter(id) {
  const keep = {aspect: S.config.aspect, customW: S.config.customW, customH: S.config.customH, long: S.config.long, loop: S.config.loop};
  S.config = starterConfig(id, keep);
  S.starter = STARTERS.some(s => s.id === id) ? id : '';
  S.selected = null;
  S.edit = false;
  S.playing = false;
  S.time = 0;
  historyReset();
  persist();
  draw();
  emit();
}
/** Morph to the tile on show now (it becomes the morph's target). */
export function captureMorph() {
  setConfig({morphTile: S.config.tile});
  toast('The morph now ends at this tile');
}
/** A new seed for the morph's target tile. */
export function newMorphSeed() {
  setConfig({morphSeed: newSeed(), morphTile: null});
}
/** Turn Edit mode on or off. */
export function setEdit(on) {
  S.edit = !!on;
  if (!S.edit) S.selected = null;
  draw();
  emit();
}
/** Remove the selected point (and its copies). */
export function removeSelected() {
  const sel = S.selected;
  if (!sel) return;
  S.selected = null;
  setTile(removePoint(S.config.tile, sel));
}

/* ---------- the stage ---------- */
let canvas = null, ctx = null, resize = null, raf = 0, last = 0, lastEmit = 0, cancelExport = false;
let stagePlan = null, stageGlyphSize = 256;
const pow2 = v => 2 ** Math.round(Math.log2(Math.max(16, v)));

// Offer the stage to other windows of the suite (the live link); a new watcher gets one more draw.
const live = createLiveSender({label: () => (S.view === 'kaleido' ? 'Kaleidoscope' : 'Tiles'), onWatch: () => draw()});
const liveFrame = c => live.frame(c);
setKalDrawn(liveFrame);

/** Where the Tiles loop is, 0..1. */
export const phase = () => ((S.time % S.config.loop) / S.config.loop || 0);
/** While the tile is being edited, the stage and stills show it at rest (no Morph or Reveal blend). */
const editing = () => !!(S.edit || S.drag);
const shownConfig = () => (editing() ? {...S.config, motion: 'none'} : S.config);
const shownPhase = () => (editing() ? 0 : phase());

/** The glyph detail ready to draw at `size` (a glyph image per detail, in its color). */
function marksFor(cfg, size) {
  return drawableDetails(cfg, (gid, color) => {
    const mask = masks.get(size + '|' + gid);
    return mask ? {img: tintGlyph(mask, color)} : null;
  });
}

/** Draw the view on show into its stage canvas. */
export function draw() {
  if (S.view === 'kaleido') { drawKal(); return; }
  if (!canvas || !ctx || canvas.width < 2) return;
  const w = canvas.width, h = canvas.height, cfg = shownConfig();
  const plan = planFrame(cfg, shownPhase(), w, h, 12000);
  stagePlan = plan;
  drawPlan(ctx, plan, cfg, w, h, cfg.details.length ? marksFor(cfg, stageGlyphSize) : []);
  if (S.edit || S.drag) {
    const bad = check(plan.tile);
    drawEdit(ctx, plan, w, h, {selected: S.selected, bad: bad.ok ? null : bad});
  }
  liveFrame(canvas);
}

/** Fit the stage's canvas inside its frame at the picture's shape, then size its pixels. */
export function fitStage() {
  if (S.view === 'kaleido') return;
  if (!canvas?.parentElement) return;
  const box = canvas.parentElement.getBoundingClientRect(), a = aspectOf(S.config.aspect, S.config.customW, S.config.customH);
  let w = box.width, h = w / a;
  if (h > box.height) { h = box.height; w = h * a; }
  canvas.style.width = Math.floor(w) + 'px';
  canvas.style.height = Math.floor(h) + 'px';
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const pw = Math.max(2, Math.round(w * dpr)), ph = Math.max(2, Math.round(h * dpr));
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  setStageGlyphSize(pow2(Math.max(pw, ph) / 4));
  draw();
}

/** Hand the Tiles stage canvas over (null to let go). */
export function attachCanvas(c) {
  resize?.disconnect();
  if (!c) { canvas = null; ctx = null; return; }
  canvas = c;
  ctx = c.getContext('2d');
  resize = new ResizeObserver(fitStage);
  resize.observe(c.parentElement);
  fitStage();
  emit();
}

/** The frame loop: one for both views. Runs from the first canvas on. */
function tick(now) {
  raf = requestAnimationFrame(tick);
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  if (S.exporting || S.busy) return;
  const moving = S.playing && !S.drag && (S.view === 'tiles' ? !S.edit && tilesMoves(S.config) : kaleidoMoves(S.kaleido) || S.media?.kind === 'video' || S.media?.kind === 'camera');
  if (moving) {
    if (S.view === 'tiles') S.time = (S.time + dt) % S.config.loop;
    else kalTick(dt);
    draw();
  }
  if (now - lastEmit > 250) { lastEmit = now; emit(); }
}
if (typeof window !== 'undefined') raf = requestAnimationFrame(tick);

/* ---------- the Tiles view: pointer editing ---------- */
function pointerPos(ev) {
  const r = canvas.getBoundingClientRect();
  return [((ev.clientX - r.left) / r.width) * canvas.width, ((ev.clientY - r.top) / r.height) * canvas.height];
}
const planNow = () => stagePlan || planFrame(S.config, phase(), canvas.width, canvas.height, 12000);

/** The detail glyph under a tile-unit point of the base tile, or -1. */
function detailAt(cfg, tx, ty) {
  const sym = symmetry(cfg.tile.sym), [cx, cy] = sym.center;
  for (let i = cfg.details.length - 1; i >= 0; i--) {
    const d = cfg.details[i], half = Math.max(d.s, 0.1) * 0.6 * sym.size;
    if (Math.abs(cx + d.x * sym.size - tx) < half && Math.abs(cy + d.y * sym.size - ty) < half) return i;
  }
  return -1;
}

/** Pointer down on the Tiles stage: a point, a detail glyph (in Edit mode) or empty space (to pan). */
export function pointerDown(ev) {
  if (S.view !== 'tiles' || !canvas) return;
  const [px, py] = pointerPos(ev), plan = planNow(), base = baseTile(plan, canvas.width, canvas.height);
  if (!base) return;
  const [tx, ty] = apply(inv(base.m), px, py), reach = reachIn(plan, 14);
  let hit = null, best = reach;
  for (const h of tileHandles(plan.tile)) {
    const d = Math.hypot(h.x - tx, h.y - ty);
    if (d < best) { best = d; hit = h; }
  }
  ev.currentTarget.setPointerCapture?.(ev.pointerId);
  S.playing = false;
  if (hit && ev.altKey) {
    // Alt-click a point: remove it.
    S.selected = null;
    setTile(removePoint(S.config.tile, hit));
    return;
  }
  if (hit) {
    // Grabbing a point opens the editor; dragging it moves every copy with it.
    S.edit = true;
    S.selected = hit;
    S.drag = {kind: 'handle', handle: hit, moved: false, from: S.config.tile, x0: px, y0: py};
  } else if (S.edit && detailAt(S.config, tx, ty) >= 0) {
    S.selected = null;
    S.drag = {kind: 'detail', index: detailAt(S.config, tx, ty), moved: false, from: S.config.details};
  } else {
    S.selected = null;
    S.drag = {kind: 'pan', x0: px, y0: py, shift0: S.config.shift.slice(), moved: false};
  }
  draw();
  emit();
}

/** Pointer move on the Tiles stage. */
export function pointerMove(ev) {
  const d = S.drag;
  if (S.view !== 'tiles' || !d || !canvas) return;
  const [px, py] = pointerPos(ev), plan = planNow(), base = baseTile(plan, canvas.width, canvas.height);
  if (!base) return;
  if (d.kind === 'handle') {
    const [tx, ty] = apply(inv(base.m), px, py);
    d.moved = d.moved || Math.hypot(px - d.x0, py - d.y0) > 2;
    S.config = cleanConfig({...S.config, tile: movePoint(d.from, d.handle, tx, ty)});
    draw();
  } else if (d.kind === 'detail') {
    const sym = symmetry(S.config.tile.sym), [cx, cy] = sym.center, [tx, ty] = apply(inv(base.m), px, py);
    const details = d.from.slice();
    details[d.index] = {...details[d.index], x: (tx - cx) / sym.size, y: (ty - cy) / sym.size};
    d.moved = true;
    S.config = cleanConfig({...S.config, details});
    draw();
  } else if (d.kind === 'pan') {
    if (!d.moved && Math.hypot(px - d.x0, py - d.y0) < 4) return;
    d.moved = true;
    const unit = plan.unit || 1, dx = (px - d.x0) / unit, dy = (py - d.y0) / unit, a = (-S.config.angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    S.config = cleanConfig({...S.config, shift: [d.shift0[0] + dx * c - dy * s, d.shift0[1] + dx * s + dy * c]});
    draw();
  }
}

/** Pointer up: a drag is one Undo step; a click on the outline adds a point. */
export function pointerUp(ev) {
  const d = S.drag;
  if (!d) return;
  const [px, py] = ev ? pointerPos(ev) : [0, 0];
  S.drag = null;
  if (d.kind === 'handle' && d.moved) remember(d.from);
  else if (d.kind === 'pan' && !d.moved) {
    const plan = planNow(), base = baseTile(plan, canvas.width, canvas.height), [tx, ty] = apply(inv(base.m), px, py);
    const res = addPoint(S.config.tile, tx, ty, reachIn(plan, 12));
    // Right by a corner, a new point on a smooth edge can tie a small loop there; keep the
    // tile clean instead.
    if (res && !check(res.tile).ok && check(S.config.tile).ok) toast('A point there would make the tile cross itself, so it was not added. Try a little farther from the corner.', 'info');
    else if (res) {
      remember(S.config.tile);
      S.config = cleanConfig({...S.config, tile: res.tile});
      S.starter = '';
      S.selected = res.handle;
      S.edit = true;
    }
  }
  persist();
  draw();
  emit();
}

/** Wheel on the Tiles stage (or a trackpad pinch): more or fewer tiles across. */
export function wheel(ev) {
  if (S.view !== 'tiles') return;
  ev.preventDefault();
  const dir = ev.deltaY > 0 ? 1 : -1;
  set('across', Math.min(40, Math.max(2, Math.round(S.config.across * (1 + dir * 0.08) * 10) / 10)));
}

/** Delete removes the selected point; Ctrl/Cmd+Z undoes; Shift+Ctrl/Cmd+Z or Ctrl+Y redoes; Escape lets go of the point. */
export function keydown(ev) {
  const t = ev.target;
  if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
  const mod = ev.ctrlKey || ev.metaKey;
  if (mod && ev.key.toLowerCase() === 'z') {
    ev.preventDefault();
    if (ev.shiftKey) redo(); else undo();
  } else if (mod && ev.key.toLowerCase() === 'y') {
    ev.preventDefault();
    redo();
  } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && S.selected && S.view === 'tiles') {
    ev.preventDefault();
    removeSelected();
  } else if (ev.key === 'Escape') {
    S.selected = null;
    draw();
    emit();
  }
}

/* ---------- GLYF's glyphs ---------- */
// TRAXUS draws glyphs from GLYF's shared set (GLYF publishes it when it opens). Until GLYF has
// been opened once, a small built-in set stands in, so the Detail section has something to show.
const BUILTIN_GLYPHS = [
  {id: 'traxus-dot', name: 'Dot', svg: '<circle cx="50" cy="50" r="34" fill="currentColor"/>'},
  {id: 'traxus-ring', name: 'Ring', svg: '<circle cx="50" cy="50" r="37" fill="none" stroke="currentColor" stroke-width="11"/>'},
  {id: 'traxus-triangle', name: 'Triangle', svg: '<path d="M50 12 90 84H10Z" fill="currentColor"/>'},
  {id: 'traxus-square', name: 'Square', svg: '<rect x="16" y="16" width="68" height="68" fill="currentColor"/>'},
  {id: 'traxus-diamond', name: 'Diamond', svg: '<path d="M50 8 92 50 50 92 8 50Z" fill="currentColor"/>'},
  {id: 'traxus-star', name: 'Star', svg: '<path d="M50 6 61 37 95 38 68 58 78 91 50 71 22 91 32 58 5 38 39 37Z" fill="currentColor"/>'},
  {id: 'traxus-plus', name: 'Plus', svg: '<path d="M40 10h20v30h30v20H60v30H40V60H10V40h30Z" fill="currentColor"/>'},
  {id: 'traxus-bar', name: 'Bar', svg: '<rect x="8" y="40" width="84" height="20" fill="currentColor"/>'},
  {id: 'traxus-moon', name: 'Moon', svg: '<path d="M62 8a42 42 0 1 0 30 72 46 46 0 0 1-30-72Z" fill="currentColor"/>'},
  {id: 'traxus-chevron', name: 'Chevron', svg: '<path d="M10 30 50 66 90 30v24L50 90 10 54Z" fill="currentColor"/>'},
  {id: 'traxus-eye', name: 'Eye', svg: '<path d="M50 22C28 22 12 50 12 50s16 28 38 28 38-28 38-28-16-28-38-28Zm0 44a16 16 0 1 1 0-32 16 16 0 0 1 0 32Z" fill="currentColor"/>'},
  {id: 'traxus-grain', name: 'Grain', svg: '<g fill="currentColor"><circle cx="26" cy="26" r="9"/><circle cx="62" cy="22" r="7"/><circle cx="80" cy="50" r="10"/><circle cx="40" cy="56" r="12"/><circle cx="66" cy="80" r="8"/><circle cx="22" cy="80" r="6"/></g>'},
];
let glyphList = [], glyphLoad = 0;
const masks = new Map(); // `${size}|${gid}` → the glyph's ink as a canvas (alpha mask)
/** Rasterize the glyphs at `size` and keep their masks. Resolves once they are ready. */
function loadMasks(size) {
  const n = glyphLoad;
  return rasterGlyphs(glyphList, size).then(rs => {
    if (n !== glyphLoad) return;
    rs.forEach((r, i) => { if (r.mask) masks.set(size + '|' + glyphList[i].id, r.mask); });
  });
}
function loadGlyphs() {
  glyphLoad++;
  const shared = suiteGlyphs();
  glyphList = shared.length ? shared : BUILTIN_GLYPHS;
  S.glyphs = Object.fromEntries(glyphList.map(g => [g.id, g]));
  S.glyphCount = shared.length;
  S.glyphsReady = false;
  const n = glyphLoad;
  loadMasks(stageGlyphSize).then(() => loadMasks(256)).then(() => {
    if (n !== glyphLoad) return;
    S.glyphsReady = true;
    draw();
    emit();
  });
}
if (typeof window !== 'undefined') { loadGlyphs(); watchGlyphs(loadGlyphs); }
function setStageGlyphSize(size) {
  if (size === stageGlyphSize) return;
  stageGlyphSize = size;
  if (glyphList.length) loadMasks(size).then(draw);
}
/** The glyph set for the Detail pickers. */
export const glyphChoices = () => glyphList.map(g => ({value: g.id, label: g.name || 'Glyph'}));
export const usesBuiltinGlyphs = () => !suiteGlyphs().length;

/** Marks (detail glyphs with their images) for a w × h export. */
async function exportMarks(cfg, w, h) {
  const size = pow2(Math.max(w, h) / 4);
  await loadMasks(size);
  return marksFor(cfg, size);
}

/** Add a detail glyph (up to MAX_DETAILS). */
export function addDetail() {
  if (S.config.details.length >= MAX_DETAILS) return toast(`Up to ${MAX_DETAILS} glyphs`, 'info');
  const prev = S.config.details[S.config.details.length - 1], g = glyphList[0];
  const d = prev ? {...prev, x: Math.min(1, prev.x + 0.08)} : {gid: g.id, x: 0, y: 0, s: 0.35, r: 0, color: 'lines'};
  setConfig({details: [...S.config.details, d]});
}
/** Change detail i's glyph, place, size, turn or color. */
export function setDetail(i, patch) {
  const details = S.config.details.slice();
  details[i] = {...details[i], ...patch};
  setConfig({details});
}
export const removeDetail = i => setConfig({details: S.config.details.filter((_, k) => k !== i)});

/* ---------- the palette ---------- */
export function setColor(i, c) {
  const palette = S.config.palette.slice();
  palette[i] = c;
  setConfig({palette});
}
export function addColor() {
  if (S.config.palette.length >= MAX_COLORS) return toast(`Up to ${MAX_COLORS} colors`, 'info');
  const next = ['#00304e', '#c99530', '#dfdfdf', '#90a344', '#4c3046', '#505050', '#ffffff', '#242222'].find(c => !S.config.palette.includes(c)) || '#242222';
  setConfig({palette: [...S.config.palette, next]});
}
export function removeColor() {
  if (S.config.palette.length <= 2) return toast('Keep at least two colors', 'info');
  setConfig({palette: S.config.palette.slice(0, -1)});
}
/** Use a suite palette's colors (up to MAX_COLORS). */
export const applySuitePalette = colors => setConfig({palette: colors.slice(0, MAX_COLORS)});

/* ---------- playback and views ---------- */
export function togglePlay() {
  if (S.view === 'kaleido') return kalTogglePlay();
  if (S.edit) S.edit = false;
  S.playing = !S.playing;
  draw();
  emit();
}
export function restart() {
  if (S.view === 'kaleido') return kalRestart();
  S.time = 0;
  draw();
  emit();
}
export function setView(v) {
  if ((v !== 'tiles' && v !== 'kaleido') || v === S.view) return;
  S.view = v;
  S.drag = null;
  S.playing = !prefersStill();
  S.time = 0;
  if (v === 'kaleido') kalEnter();
  else { noteStart(); fitStage(); } // a Tiles picture starts its own recipe
  draw();
  emit();
  persist();
}

/* ---------- the Tiles view: exports ---------- */
const fileName = () => 'traxus-' + (S.starter || S.config.tile.sym) + '-' + S.config.seed;
export const exportDims = () => outSize(S.config);
export const videoSupported = canEncodeVideo;
export const setVideoLoops = v => { S.videoLoops = Math.min(4, Math.max(1, Math.round(v) || 1)); persist(); emit(); };
let offCanvas = null, offCtx = null;
function offscreen(w, h) {
  if (!offCanvas) { offCanvas = document.createElement('canvas'); offCtx = offCanvas.getContext('2d'); }
  offCanvas.width = w;
  offCanvas.height = h;
  return offCanvas;
}
const report = r => toast(r.message, r.status === 'error' ? 'error' : 'info');
/** Say when the tile crosses itself (the files still save). */
const badNote = r => (!check(S.config.tile).ok && r.status !== 'error' ? {...r, message: r.message + ' The tile crosses itself, so some copies overlap.'} : r);
/** The moment a still or SVG shows: the loop's phase, or the tile at rest while editing. */
const stillPhase = shownPhase;

/** The frame on show, at export size, as a PNG: what Save PNG saves and Send to sends. */
export async function stillBlob() {
  if (S.view === 'kaleido') return kalStillBlob();
  if (S.exporting) throw new Error('Wait for the render that is running');
  const cfg = shownConfig(), [w, h] = exportDims(), marks = await exportMarks(cfg, w, h);
  const c = offscreen(w, h);
  drawFrame(offCtx, cfg, stillPhase(), w, h, {marks});
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  if (!blob) throw new Error('the browser could not make the picture');
  return {blob, name: fileName() + '.png'};
}
export async function exportPNG() {
  try {
    const out = await stillBlob();
    report(badNote(await saveFile(out.name, out.blob, 'image/png')));
  } catch (e) {
    console.error(e);
    toast('Could not save the picture: ' + e.message, 'error');
  }
}

/** The SVG of the frame on show (its settings in the metadata, so dropping it back reopens it). */
export async function svgText({flat = false} = {}) {
  const cfg = shownConfig(), [w, h] = exportDims(), plan = planFrame(cfg, stillPhase(), w, h), sym = symmetry(cfg.tile.sym);
  const glyphs = cfg.details.map(d => S.glyphs[d.gid] || {svg: ''});
  const details = cfg.details.map((d, g) => ({g, x: sym.center[0] + d.x * sym.size, y: sym.center[1] + d.y * sym.size, s: d.s * sym.size, r: d.r, color: d.color}));
  return tilingSVG(plan, {
    tile: plan.tile, w, h, palette: cfg.palette, paper: cfg.paper, transparent: cfg.transparent,
    lineWidth: linePx(cfg, w, h), lineColor: cfg.lineColor, details, glyphs, inline: flat, title: 'TRAXUS tiling', meta: svgMeta(cfg),
  });
}
export async function exportSVG({flat = false} = {}) {
  try {
    const svg = await svgText({flat});
    report(badNote(await saveFile(fileName() + (flat ? '-flat.svg' : '.svg'), new Blob([svg], {type: 'image/svg+xml'}), 'image/svg+xml')));
  } catch (e) {
    console.error(e);
    toast('Could not save the SVG: ' + e.message, 'error');
  }
}
/** The tile on show alone (Save tile). */
export async function exportTileSVG() {
  try {
    const cfg = S.config;
    const svg = singleTileSVG(cfg.tile, {size: 1024, fill: cfg.palette[0], paper: cfg.transparent ? null : cfg.paper, lineWidth: linePx(cfg, 1024, 1024), lineColor: cfg.lineColor, box: tileBox(cfg.tile)});
    report(await saveFile(fileName() + '-tile.svg', new Blob([svg], {type: 'image/svg+xml'}), 'image/svg+xml'));
  } catch (e) {
    console.error(e);
    toast('Could not save the tile: ' + e.message, 'error');
  }
}
/** Copy SVG: the frame as a flat SVG (every copy a path with its colors written out), for Figma. */
export async function copySvg() {
  try {
    toast((await copyText(await svgText({flat: true}))) ? 'Flat SVG copied, ready for Figma' : 'Could not copy the SVG', 'info');
  } catch (e) {
    console.error(e);
    toast('Could not copy the SVG: ' + e.message, 'error');
  }
}

/** Render the MP4 that Render MP4 saves: {blob, name, codecNote}; blob is null when cancelled. */
export async function renderMP4() {
  if (S.view === 'kaleido') return kalRenderMP4();
  if (S.exporting) return null;
  const cfg = S.config, loops = S.videoLoops;
  if (!tilesMoves(cfg)) throw new Error('Turn a motion on first: Morph, Reveal, Drift or Spin');
  const frames = Math.max(2, Math.round(cfg.loop * FPS * loops)), [w, h] = exportDims(), name = fileName();
  cancelExport = false;
  S.exporting = {done: 0, total: frames, label: 'Rendering video'};
  emit();
  try {
    const marks = await exportMarks(cfg, w, h), c = offscreen(w, h);
    const {blob, codecNote} = await encodeFramesToMp4({
      width: w, height: h, fps: FPS, frames,
      drawFrame: i => { drawFrame(offCtx, cfg, (i / frames) * loops, w, h, {marks}); return c; },
      onProgress: ({frame, total}) => { if (frame % 4 === 0 || frame === total) { S.exporting = {...S.exporting, done: frame, total}; emit(); } },
      isCancelled: () => cancelExport,
    });
    return blob ? {blob, name: name + '.mp4', codecNote} : null;
  } finally {
    S.exporting = null;
    emit();
  }
}
export async function exportMP4() {
  if (S.view === 'kaleido') return kalExportMP4();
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
export const cancelExportRun = () => { cancelExport = true; kalCancelExport(); };

/** The Tiles view's picture (1024 px long side), to fold in the Kaleidoscope view. */
export async function tilesPicture() {
  const cfg = shownConfig(), [w, h] = outSize({...cfg, long: 1024}), marks = await exportMarks(cfg, w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFrame(c.getContext('2d'), cfg, stillPhase(), w, h, {marks});
  return c;
}
/** Fold the Tiles view's picture in the Kaleidoscope. */
export async function foldTiles() {
  const picture = await tilesPicture();
  setView('kaleido');
  usePicture(picture, 'Tiles');
}
/** Fold the picture on show in the Kaleidoscope (Send to TRAXUS from another tool lands here too). */
export const openKaleidoFile = async file => { setView('kaleido'); return openMedia(file); };
export {attachKaleidoCanvas};

/* ---------- links, project files and saved SVGs ---------- */
export async function copyLink() {
  try {
    const url = location.origin + location.pathname + '#c=' + (await encodeLink(currentState()));
    toast((await copyText(url)) ? 'Link copied' : 'Could not copy the link', 'info');
  } catch (e) {
    console.error(e);
    toast('Could not make the link', 'error');
  }
}
export async function saveProject() {
  const blob = new Blob([JSON.stringify(stateFile(currentState()), null, 2)], {type: 'application/json'});
  report(await saveFile(fileName() + '.traxus.json', blob, 'application/json'));
}
/** Open a project, a saved SVG (it carries its settings) or a picture for the Kaleidoscope. */
export async function openFile(file) {
  if (!file) return;
  const name = file.name || '';
  if (/\.json$/i.test(name) || file.type === 'application/json') {
    let json = null;
    try { json = JSON.parse(await file.text()); } catch (e) { json = null; }
    const st = readProject(json);
    if (st) { applyState(st); toast('Opened ' + name); return; }
    return toast('That file is not a TRAXUS project', 'error');
  }
  if (/\.svg$/i.test(name) || file.type === 'image/svg+xml') {
    const cfg = readSvgMeta(await file.text());
    if (cfg) { applyState({view: 'tiles', tiles: cfg, kaleido: S.kaleido}); toast('Opened the tiling from ' + name); return; }
    return toast('That SVG has no TRAXUS settings in it', 'info');
  }
  if (isImageFile(file) || isVideoFile(file)) return openKaleidoFile(file);
  toast('Drop a TRAXUS project (.traxus.json), a saved SVG, an image or a video', 'info');
}
export async function openProjectPicker() {
  const [f] = await pickFiles('.json,.svg,image/*,video/*');
  openFile(f);
}

/** The picture another tool sent here (Send to → TRAXUS): the Kaleidoscope folds it. */
export async function openSent() {
  const file = await takeSent();
  if (!file) return false;
  S.view = 'kaleido';
  S.playing = !prefersStill();
  kalEnter();
  await openMedia(file);
  toast(`Opened ${file.name} from ${TOOL_NAMES[file.from] || 'another tool'}`);
  return true;
}

/* ---------- saved looks ---------- */
const storeLooks = () => saved.set('looks.v1', S.looks);
export function saveLook(name) {
  name = String(name || '').trim().slice(0, 60);
  if (!name) return;
  const i = S.looks.findIndex(l => l.name.toLowerCase() === name.toLowerCase());
  const look = {name, state: stateFile(currentState())};
  if (i >= 0) S.looks[i] = look; else S.looks.push(look);
  storeLooks();
  emit();
  toast(i >= 0 ? `Updated "${name}"` : `Saved "${name}"`);
}
export function applyLook(name) {
  const l = S.looks.find(x => x.name === name);
  if (l) { applyState(l.state); toast(`Using "${name}"`); }
}
export const deleteLook = name => { S.looks = S.looks.filter(l => l.name !== name); storeLooks(); emit(); };

/* ---------- the Kaleidoscope's controls (the view switches with them) ---------- */
export const setKalSetting = (key, value) => { if (S.view !== 'kaleido') setView('kaleido'); setKal(key, value); };
export const kalPickSample = id => { if (S.view !== 'kaleido') setView('kaleido'); pickSample(id); };
export const kalStartWebcam = () => { if (S.view !== 'kaleido') setView('kaleido'); startCamera(); };
export const kalStartLiveLink = (id, name) => { if (S.view !== 'kaleido') setView('kaleido'); startLive(id, name, openLiveSource); };
export const kalOpenMedia = file => { if (S.view !== 'kaleido') setView('kaleido'); return openMedia(file); };
export const kalSetLoops = kalLoops;
export const kalToggle = kalTogglePlay;
export const kalStartOver = kalRestart;
export const kalSavePNG = kalExportPNGRun;

/* ---------- recipes ---------- */
// A Tiles step starts a chain (the starter's picture is made here); a Kaleidoscope step takes a
// picture, video or camera in, or starts from a sample. A step keeps both looks and the moment.
noteStart();
registerRecipeTool({
  toast: (msg, kind) => (S.toast ? S.toast(msg, kind) : setTimeout(() => toast(msg, kind), 500)),
  getSettings: () => recipeSettings(currentState(), S.time),
  applySettings(s) {
    const st = fromRecipe(s);
    S.config = st.tiles;
    S.kaleido = st.kaleido;
    S.view = st.view;
    S.time = st.time;
    S.playing = false;
    S.edit = false;
    S.drag = null;
    S.starter = '';
    historyReset();
    if (st.view === 'kaleido') kalEnter();
    persist();
    fitStage();
    draw();
    emit();
  },
  setSize: (w, h) => {
    if (S.view === 'kaleido') { setKal('frame', 'custom'); setKal('customW', w); setKal('customH', h); }
    else setConfig({aspect: 'custom', customW: w, customH: h});
  },
  async load(file) {
    const t = S.time;
    if (S.view !== 'kaleido') { S.view = 'kaleido'; kalEnter(); }
    const ok = await openMedia(file);
    S.time = t;
    draw();
    if (!ok || S.media?.label !== file.name) throw new Error(`TRAXUS could not open ${file.name}`);
  },
  async ready() {
    // Let the picture and the glyphs arrive, then draw the moment the step keeps.
    await new Promise(r => setTimeout(r, 60));
    const v = S.media?.video;
    if (v && v.readyState < 2) await new Promise(r => v.addEventListener('loadeddata', r, {once: true}));
    if (!S.glyphsReady) await new Promise(r => setTimeout(r, 300));
    draw();
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  },
  renderStill: () => (S.view === 'kaleido' ? kalStillBlob() : stillBlob()),
  canVideo: () => canEncodeVideo() && (S.view === 'tiles' ? tilesMoves(S.config) : !!S.media),
  renderVideo() {
    if (!canEncodeVideo()) throw new Error('This browser cannot encode video. Use Chrome or Edge.');
    return S.view === 'tiles' ? renderMP4() : kalRenderMP4();
  },
});

/** What the page was opened with: a link (handled above) or a picture another tool sent. */
export async function init() {
  const sent = await openSent().catch(e => { console.error(e); return false; });
  // Opening straight into the Kaleidoscope (it was on show last time): fold its sample.
  if (!sent && S.view === 'kaleido' && !S.media) { kalEnter(); emit(); }
}
export const symLabel = symName;
