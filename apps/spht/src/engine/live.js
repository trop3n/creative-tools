// SPHT's app state, the animation loop and every action the UI takes. Engine code
// mutates S and calls emit(); React reads it through useStore().
//
// A piece is a run of the simulation from its start, `length` seconds long, at a fixed
// 30 frames a second. The stage plays it and starts over at the end. The melt reads the
// frame before, so a still with the melt on (and every MP4) replays the run from the
// start at the export size; without it a still is the stage's moment drawn bigger.
import {useSyncExternalStore} from 'react';
import {toolStore, saveFile, copyText, encodeFramesToMp4, canEncodeVideo, createLiveSender, registerRecipeTool, noteStart} from '@studio/core';
import {frameDims} from '@studio/core/frames';
import {Sim, gridDims, compose, paletteAt, FPS} from './sim.js';
import {createRenderer, MAX_HEADS} from './renderer.js';
import {svgFrame} from './svg.js';
import {cleanConfig, presetConfig, randomConfig, paletteColors, colorsFromList, PRESETS, aspectOf, RESTART_KEYS, MAX_PATHS} from './config.js';

export const saved = toolStore('spht');
const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- links ---------- */
function configFromHash() {
  const m = /[#&]c=([A-Za-z0-9_-]+)/.exec(location.hash || '');
  if (!m) return null;
  try {
    const json = new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
    return cleanConfig(JSON.parse(json));
  } catch (e) {
    return null;
  }
}
const fromLink = typeof location !== 'undefined' ? configFromHash() : null;
const stored = saved.get('config.v1', null);

export const S = {
  config: fromLink || (stored ? cleanConfig(stored) : presetConfig(PRESETS[0].id)),
  preset: fromLink ? '' : saved.get('preset', stored ? '' : PRESETS[0].id) || '',
  playing: !reduceMotion,
  frame: 0, // frames of the run so far (the one on screen is frame - 1, from 0)
  time: 0, // seconds into the run of the frame on screen
  supported: true,
  looks: (saved.get('looks.v1', []) || []).filter(l => l && typeof l.name === 'string' && l.config),
  exportSize: saved.get('exportSize', 1920),
  exporting: null, // {done, total, label} while a still replays or an MP4 renders
  toast: null, // set by the app: (message, kind) => void
};
if (fromLink) {
  saved.set('config.v1', S.config); saved.set('preset', '');
  history.replaceState(null, '', location.pathname + location.search);
}

let version = 0;
const subs = new Set();
export function emit() { version++; subs.forEach(f => f()); }
export function useStore() {
  useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => version);
  return S;
}
export const toast = (msg, kind = 'info') => S.toast?.(msg, kind);

let saveTimer = 0;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { saved.set('config.v1', S.config); saved.set('preset', S.preset); }, 250);
}

/* ---------- a run and its frames ---------- */
/** A fresh run of cfg: the simulation and the buffers its frames are written into. */
function makeRun(cfg) {
  const {cols, rows} = gridDims(cfg.cells, aspectOf(cfg));
  return {sim: new Sim(cfg, cols, rows), cells: new Uint8Array(cols * rows * 4), paths: new Uint8Array(cols * rows * 4), heads: new Float32Array(MAX_HEADS * 4)};
}
const smooth = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const unit = rgb => rgb.map(v => v / 255);

/** What the renderer needs to draw run's current state as the moment t of cfg. */
function frameFor(run, cfg, t) {
  const {sim} = run, pal = paletteAt(cfg, t);
  compose(sim, pal, cfg, run.cells, run.paths);
  const hs = Math.max(1, Math.min(cfg.headSize, sim.cols, sim.rows)), n = Math.min(MAX_HEADS, sim.walkers.length);
  for (let i = 0; i < n; i++) { const w = sim.walkers[i]; run.heads[i * 4] = w.x; run.heads[i * 4 + 1] = w.y; run.heads[i * 4 + 2] = hs; }
  return {
    cols: sim.cols, rows: sim.rows, cells: run.cells, paths: run.paths,
    shape: cfg.shape, gap: cfg.gap, lineW: cfg.lines,
    bg: unit(pal.bg), lines: unit(pal.lines), headColor: unit(pal.head),
    solid: cfg.shape === 'tile', heads: run.heads, headCount: n,
    time: t,
    melt: cfg.melt * (cfg.build > 0 ? smooth(t / cfg.build) : 1),
    block: cfg.block, drift: cfg.drift, swirl: cfg.swirl, stretch: cfg.stretch, holes: cfg.holes, hold: cfg.hold, soft: cfg.soft, dim: cfg.dim,
    seedKey: (cfg.seed % 9973) * 0.731 + 1.3,
    glow: cfg.glow,
  };
}
export const runFrames = () => Math.max(1, Math.round(S.config.length * FPS));

/* ---------- the stage ---------- */
let canvas = null, renderer = null, resize = null, raf = 0, last = 0, lastEmit = 0, acc = 0;
let run = null;

// Offer the stage to other windows of the suite (the live link); a new watcher gets one more draw.
const live = createLiveSender({label: '', onWatch: () => draw(false)});

/** Draw the stage's moment: advance = a new frame of the run, else the same one again. */
function draw(advance = false) {
  if (!renderer || renderer.lost || !canvas || canvas.width < 2 || !run) return;
  try {
    renderer.render(frameFor(run, S.config, S.time), {advance});
  } catch (e) {
    console.error(e);
    return;
  }
  live.frame(canvas);
}

/** One frame on: step the run (starting over after its length) and draw. */
function advanceStage() {
  if (!run || S.frame >= runFrames()) { run = makeRun(S.config); S.frame = 0; renderer?.reset(); }
  run.sim.step();
  S.frame++;
  S.time = (S.frame - 1) / FPS;
  draw(true);
}

/** Start the run over (its first frame). */
export function restart() {
  run = makeRun(S.config);
  S.frame = 0;
  renderer?.reset();
  advanceStage();
  emit();
}

/** Run silently to `frame` (for a recipe's saved moment); the melt starts over from there. */
function seekTo(frame) {
  run = makeRun(S.config);
  S.frame = 0;
  const n = Math.min(Math.max(1, Math.round(frame)), runFrames());
  for (let i = 0; i < n; i++) run.sim.step();
  S.frame = n;
  S.time = (n - 1) / FPS;
  renderer?.reset();
  draw(true);
}

/** Fit the canvas inside its frame at the chosen aspect, then size its pixels. */
function fit() {
  if (!canvas?.parentElement) return;
  const box = canvas.parentElement.getBoundingClientRect();
  const a = aspectOf(S.config);
  let w = box.width, h = w / a;
  if (h > box.height) { h = box.height; w = h * a; }
  canvas.style.width = Math.floor(w) + 'px';
  canvas.style.height = Math.floor(h) + 'px';
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const pw = Math.max(2, Math.round(w * dpr)), ph = Math.max(2, Math.round(h * dpr));
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  draw(false);
}

function tick(now) {
  raf = requestAnimationFrame(tick);
  const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
  last = now;
  if (!S.playing || S.exporting) return;
  acc += dt;
  let steps = 0;
  while (acc >= 1 / FPS && steps < 3) { acc -= 1 / FPS; advanceStage(); steps++; }
  if (steps === 3) acc = 0; // a slow machine plays slower rather than skipping frames
  if (now - lastEmit > 250) { lastEmit = now; emit(); }
}

function makeStageRenderer() {
  try { renderer = createRenderer(canvas); }
  catch (e) { console.error(e); renderer = null; }
  S.supported = !!renderer;
}
const onRestored = () => { makeStageRenderer(); draw(true); emit(); };

/** Hand the stage canvas over (null to let go). */
export function attachCanvas(c) {
  resize?.disconnect();
  cancelAnimationFrame(raf);
  canvas?.removeEventListener('webglcontextrestored', onRestored);
  // Keep the context: in development React mounts the stage twice on the same canvas.
  if (!c) { renderer?.dispose({lose: false}); renderer = null; canvas = null; return; }
  canvas = c;
  makeStageRenderer();
  c.addEventListener('webglcontextrestored', onRestored);
  resize = new ResizeObserver(fit);
  resize.observe(c.parentElement);
  if (!run) restart(); else renderer?.reset();
  fit();
  last = 0;
  raf = requestAnimationFrame(tick);
  emit();
}

/* ---------- editing ---------- */
function setConfig(cfg, preset = '') {
  const prev = S.config;
  S.config = cleanConfig(cfg);
  S.preset = preset;
  persist();
  if (RESTART_KEYS.some(k => prev[k] !== S.config[k])) {
    if (aspectOf(prev) !== aspectOf(S.config)) fit();
    restart();
  } else {
    run?.sim.setConfig(S.config);
    if (S.frame > runFrames()) restart(); else draw(false);
  }
  emit();
}
/** Change one field (e.g. set('heads', 5)). */
export const set = (key, value) => setConfig({...S.config, [key]: value});

const newSeedValue = () => Math.floor(Math.random() * 1e9);
export const applyPreset = id => { setConfig(presetConfig(id), id); restart(); };
export const randomize = () => { setConfig(randomConfig()); restart(); };
/** The same settings, a different run. */
export const newSeed = () => set('seed', newSeedValue());
export function togglePlay() { S.playing = !S.playing; last = 0; acc = 0; emit(); }

/* ---------- colors ---------- */
export const applyPalette = (id, second = false) => setConfig({...S.config, ...paletteColors(id, second)});
/** Set one role's color in the first palette (or, with second, the other one). */
export function setRole(key, value, second = false) {
  const k = second ? 'colors2' : 'colors';
  setConfig({...S.config, [k]: {...S.config[k], [key]: value}, [second ? 'palette2' : 'palette']: ''});
}
const pathsKey = second => (second ? 'paths2' : 'paths');
function setPaths(list, second) { setConfig({...S.config, [pathsKey(second)]: list, [second ? 'palette2' : 'palette']: ''}); }
export function setPath(i, value, second = false) { const l = S.config[pathsKey(second)].slice(); l[i] = value; setPaths(l, second); }
export function addPath(second = false) {
  const l = S.config[pathsKey(second)];
  if (l.length < MAX_PATHS) setPaths([...l, '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0')], second);
}
export function removePath(second = false) {
  const l = S.config[pathsKey(second)];
  if (l.length <= 1) return toast('Keep at least one line color', 'info');
  setPaths(l.slice(0, -1), second);
}
/** Swap the two palettes. */
export function swapPalettes() {
  const c = S.config;
  setConfig({...c, palette: c.palette2, colors: c.colors2, paths: c.paths2, palette2: c.palette, colors2: c.colors, paths2: c.paths});
}
/** Use a suite palette's colors, in order, for the roles and then the line colors. */
export function applySuitePalette(list) {
  const p = colorsFromList(list);
  if (p) setConfig({...S.config, ...p, palette: ''});
}

/* ---------- export ---------- */
let off = null, offCanvas = null, cancelExport = false;
function offscreen(w, h) {
  if (off && off.lost) { off.dispose(); off = null; }
  if (!off) {
    offCanvas = document.createElement('canvas');
    off = createRenderer(offCanvas, {preserve: true});
  }
  offCanvas.width = w; offCanvas.height = h;
  off.reset();
  return off;
}
const checkAlive = r => { if (r.lost) throw new Error('The graphics card reset during the render. Please try again.'); };
export function exportDims() {
  return frameDims(S.config.aspect, aspectOf(S.config), S.exportSize, [S.config.customW, S.config.customH]);
}
const fileName = () => 'spht-' + (S.preset || S.config.palette || 'custom') + '-' + S.config.seed;
export function setExportSize(v) { S.exportSize = v; saved.set('exportSize', v); emit(); }
const report = r => toast(r.message, r.status === 'error' ? 'error' : 'info');
const breathe = () => new Promise(r => setTimeout(r, 0));

/** The frame on screen at export size, as a PNG: what Save PNG saves and Send to sends. */
export async function stillBlob() {
  if (S.exporting) throw new Error('Wait for the render that is running');
  const cfg = S.config, [w, h] = exportDims(), frames = Math.max(1, S.frame);
  const r = offscreen(w, h);
  try {
    if (cfg.melt > 0 && frames > 1) {
      // The melt holds on to earlier frames: replay the run up to this moment.
      cancelExport = false;
      S.exporting = {done: 0, total: frames, label: 'Replaying the run'};
      emit();
      const rr = makeRun(cfg);
      for (let i = 0; i < frames; i++) {
        if (cancelExport) return null;
        rr.sim.step();
        r.render(frameFor(rr, cfg, i / FPS));
        checkAlive(r);
        if (i % 20 === 19) { S.exporting = {...S.exporting, done: i + 1}; emit(); await breathe(); }
      }
    } else {
      r.render(frameFor(run, cfg, S.time));
      checkAlive(r);
    }
    const blob = await new Promise(res => offCanvas.toBlob(res, 'image/png'));
    if (!blob) throw new Error('the browser could not make the picture');
    return {blob, name: fileName() + '.png'};
  } finally {
    if (S.exporting) { S.exporting = null; emit(); }
  }
}

export async function exportPNG() {
  try {
    const out = await stillBlob();
    if (out) report(await saveFile(out.name, out.blob, 'image/png'));
    else toast('Export cancelled');
  } catch (e) {
    console.error(e);
    toast('Could not save the image: ' + e.message, 'error');
  }
}

export async function exportSVG() {
  if (!run) return;
  try {
    const [w, h] = exportDims();
    const svg = svgFrame(run.sim, paletteAt(S.config, S.time), S.config, w, h);
    const r = await saveFile(fileName() + '.svg', new Blob([svg], {type: 'image/svg+xml'}), 'image/svg+xml');
    const effects = [S.config.melt > 0 && 'melt', S.config.glow > 0 && 'glow'].filter(Boolean);
    report(effects.length && r.status !== 'error' ? {...r, message: `${r.message} The SVG has the cells and lines only; the ${effects.join(' and ')} ${effects.length > 1 ? 'are' : 'is'} in PNG and MP4.`} : r);
  } catch (e) {
    console.error(e);
    toast('Could not save the SVG: ' + e.message, 'error');
  }
}

export const videoSupported = canEncodeVideo;

/** The whole run as the MP4 export makes it: {blob, name, codecNote}, or null if canceled. */
export async function renderMP4() {
  if (S.exporting) return null;
  const cfg = S.config; // edits during the render don't leak in
  const frames = Math.round(cfg.length * FPS), [w, h] = exportDims(), name = fileName();
  cancelExport = false;
  S.exporting = {done: 0, total: frames, label: 'Rendering video'};
  emit();
  try {
    const r = offscreen(w, h), rr = makeRun(cfg);
    const {blob, codecNote} = await encodeFramesToMp4({
      width: w, height: h, fps: FPS, frames,
      drawFrame: i => { rr.sim.step(); r.render(frameFor(rr, cfg, i / FPS)); checkAlive(r); return offCanvas; },
      onProgress: ({frame, total}) => { if (frame % 4 === 0 || frame === total) { S.exporting = {...S.exporting, done: frame, total}; emit(); } },
      isCancelled: () => cancelExport,
    });
    return blob ? {blob, name: name + '.mp4', codecNote} : null;
  } finally {
    S.exporting = null;
    last = 0;
    emit();
  }
}

export async function exportMP4() {
  if (S.exporting) return;
  try {
    const out = await renderMP4();
    if (out) { const r = await saveFile(out.name, out.blob, 'video/mp4'); report(r.status === 'error' ? r : {...r, message: r.message + out.codecNote}); }
    else toast('Export cancelled');
  } catch (e) {
    console.error(e);
    toast(e.message || 'Could not make the video', 'error');
  }
}
export function cancelExportRun() { cancelExport = true; }

/* ---------- saved looks, project files and links ---------- */
const storeLooks = () => saved.set('looks.v1', S.looks);

export function saveLook(name) {
  name = String(name || '').trim().slice(0, 60);
  if (!name) return;
  const i = S.looks.findIndex(l => l.name.toLowerCase() === name.toLowerCase());
  const look = {name, config: S.config};
  if (i >= 0) S.looks[i] = look; else S.looks.push(look);
  storeLooks(); emit();
  toast(i >= 0 ? `Updated "${name}"` : `Saved "${name}"`);
}
export function applyLook(name) {
  const l = S.looks.find(x => x.name === name);
  if (l) { setConfig(l.config); restart(); }
}
export function deleteLook(name) { S.looks = S.looks.filter(l => l.name !== name); storeLooks(); emit(); }

export async function saveProject() {
  const blob = new Blob([JSON.stringify({app: 'spht', version: 1, config: S.config}, null, 2)], {type: 'application/json'});
  report(await saveFile(fileName() + '.spht.json', blob, 'application/json'));
}

export async function openProject(file) {
  if (!file) return;
  let p;
  try { p = JSON.parse(await file.text()); } catch (e) { p = null; }
  if (!p || p.app !== 'spht' || typeof p.config !== 'object') return toast('That file is not a SPHT project', 'error');
  setConfig(p.config);
  restart();
  toast('Opened ' + file.name);
}

export async function copyLink() {
  const bytes = new TextEncoder().encode(JSON.stringify(S.config));
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = location.origin + location.pathname + '#c=' + b64;
  toast((await copyText(url)) ? 'Link copied' : 'Could not copy the link', 'info');
}

// A link pasted into an open tab only changes the hash, so apply it without a reload.
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const cfg = configFromHash();
    if (!cfg) return;
    history.replaceState(null, '', location.pathname + location.search);
    setConfig(cfg);
    restart();
    toast('Opened the linked look');
  });
}

/* ---------- recipes ---------- */
// SPHT starts a chain. A step keeps the config (its frame and Custom size are in it), the
// moment shown (for a still) and the export long side; a video is always the whole run.
noteStart();
registerRecipeTool({
  // A run starts before the app mounts its toaster: wait a moment for it.
  toast: (msg, kind) => (S.toast ? S.toast(msg, kind) : setTimeout(() => toast(msg, kind), 500)),
  getSettings: () => ({config: S.config, frame: S.frame, exportSize: S.exportSize}),
  applySettings(s) {
    S.playing = false;
    if ([1080, 1920, 2560, 3840].includes(s.exportSize)) setExportSize(s.exportSize);
    setConfig(s.config || S.config);
    seekTo(Number(s.frame) || 1);
    emit();
  },
  setSize: (w, h) => {
    const f = S.frame;
    setConfig({...S.config, aspect: 'custom', customW: w, customH: h});
    seekTo(f);
  },
  async ready() { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); },
  renderStill: stillBlob,
  renderVideo() {
    if (!canEncodeVideo()) throw new Error('This browser cannot encode video. Use Chrome or Edge.');
    return renderMP4();
  },
});
