// The Kaleidoscope view: a picture, video, webcam, live window, a Recent-from-suite item, a
// built-in sample or the Tiles view's picture, folded through one of the 17 wallpaper groups
// (@studio/core/kaleido). The stage is a WebGL2 canvas (a CPU fallback when there is none);
// exports render offline at the export size, except a webcam or live window, which records
// the stage as it plays.
import {
  saveFile, encodeFramesToMp4, renderVideoToMp4, recordCanvas, canEncodeVideo,
  loadImageFile, openVideoFile, cameraErrorMessage, isVideoFile, isImageFile, noteIncoming, noteStart,
} from '@studio/core';
import {createKaleido, renderKaleidoCPU, sourcePolygon} from '@studio/core/kaleido';
import {cleanKaleido, outSize, aspectOf} from './config.js';
import {kaleidoParams, kaleidoMoves, takesShape, takesLean} from './kaleido-motion.js';
import {sampleCanvas, SAMPLES} from './samples.js';
import {S, emit, toast, persist, FPS} from './core.js';

/** Where the loop is, 0..1. With a video playing, the loop follows the video's clock. */
export const kalPhase = () => ((S.time % S.kaleido.loop) / S.kaleido.loop || 0);
export const kalExportDims = () => outSize({...S.kaleido, aspect: S.kaleido.frame});
export const kalAspect = () => aspectOf(S.kaleido.frame, S.kaleido.customW, S.kaleido.customH);
export const kalVideoSupported = canEncodeVideo;
export const kalName = () => 'traxus-kaleido-' + S.kaleido.group + '-' + (S.media?.kind === 'sample' ? S.kaleido.sample : S.media?.kind || 'picture');
export const report = r => toast(r.message, r.status === 'error' ? 'error' : 'info');

/* ---------- the stage ---------- */
let canvas = null, renderer = null, resize = null, srcCanvas = null, lastVideoTime = -1;
let cancelExport = false;

/** The drawing parameters for the frame on show, for a W × H picture. */
export const kalParams = (W, H) => kaleidoParams(S.kaleido, kalPhase(), {W, H});

/** Create (or recreate) the stage renderer. */
function makeRenderer() {
  try { renderer = canvas ? createKaleido(canvas) : null; }
  catch (e) { console.error(e); renderer = null; }
  S.glMissing = !!canvas && !renderer;
  S.glLost = false;
}

/** Hand the Kaleidoscope stage canvas over (null to let go). */
export function attachKalCanvas(c) {
  resize?.disconnect();
  if (!c) { renderer?.dispose(); renderer = null; canvas = null; return; }
  canvas = c;
  makeRenderer();
  resize = new ResizeObserver(fitKal);
  resize.observe(c.parentElement);
  fitKal();
  emit();
}
/** The Kaleidoscope stage canvas (null when its view is not on show). */
export const kaleidoCanvasOf = () => canvas;

/** Fit the canvas inside its frame at the output's shape, then size its pixels. */
export function fitKal() {
  if (!canvas?.parentElement) return;
  const box = canvas.parentElement.getBoundingClientRect(), a = kalAspect();
  let w = box.width, h = w / a;
  if (h > box.height) { h = box.height; w = h * a; }
  canvas.style.width = Math.floor(w) + 'px';
  canvas.style.height = Math.floor(h) + 'px';
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const pw = Math.max(2, Math.round(w * dpr)), ph = Math.max(2, Math.round(h * dpr));
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  drawKal();
}

/** Draw the frame on show. Returns true when something was drawn. */
export function drawKal() {
  const m = S.media;
  if (!canvas || canvas.width < 2 || !m?.el) return false;
  const params = kalParams(canvas.width, canvas.height);
  if (renderer) {
    // A video or camera source changes every frame it plays, so it is uploaded again; a still
    // is not.
    const still = m.kind !== 'video' && m.kind !== 'camera';
    const ok = renderer.draw(m.el, still ? {...params, upload: lastDrawn !== m} : params);
    lastDrawn = ok ? m : null;
    if (!ok && renderer.isLost()) S.glLost = true;
    if (ok) onDrawn(canvas);
    return ok;
  }
  drawCPU(canvas, m, params);
  onDrawn(canvas);
  return true;
}
// live.js hands in the live-link sender, so other windows can watch this view too.
let onDrawn = () => {};
export function setKalDrawn(fn) { onDrawn = fn || (() => {}); }
let lastDrawn = null;

/** Without WebGL2: the CPU renderer on a small copy of the source, scaled up. */
function drawCPU(c, m, params) {
  if (!srcCanvas) srcCanvas = document.createElement('canvas');
  const k = Math.min(1, 360 / Math.max(m.w, m.h)), sw = Math.max(2, Math.round(m.w * k)), sh = Math.max(2, Math.round(m.h * k));
  if (srcCanvas.width !== sw || srcCanvas.height !== sh) { srcCanvas.width = sw; srcCanvas.height = sh; }
  const sx = srcCanvas.getContext('2d', {willReadFrequently: true});
  sx.drawImage(m.el, 0, 0, sw, sh);
  const w = Math.max(2, Math.round(c.width / 3)), h = Math.max(2, Math.round(c.height / 3));
  const out = renderKaleidoCPU(sx.getImageData(0, 0, sw, sh), w, h, kaleidoParams(S.kaleido, kalPhase(), {W: w, H: h}));
  if (!drawKal.small || drawKal.small.width !== w || drawKal.small.height !== h) drawKal.small = document.createElement('canvas');
  const small = drawKal.small;
  small.width = w;
  small.height = h;
  small.getContext('2d').putImageData(out, 0, 0);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true;
  x.drawImage(small, 0, 0, c.width, c.height);
}

/** The loop's clock: with a video playing, follow it; else advance by dt. Called every frame. */
export function kalTick(dt) {
  const v = S.media?.video;
  if (!S.playing) return false;
  if (v && !v.paused && S.media.kind === 'video') {
    if (v.currentTime === lastVideoTime) return false;
    lastVideoTime = v.currentTime;
    S.time = v.currentTime;
    return true;
  }
  S.time = (S.time + dt) % S.kaleido.loop;
  return true;
}

export function kalTogglePlay() {
  const v = S.media?.video;
  if (v) S.playing ? v.play().catch(() => {}) : v.pause();
  S.playing = !S.playing;
  emit();
}
export function kalRestart() {
  S.time = 0;
  const v = S.media?.video;
  if (v) v.currentTime = 0;
  drawKal();
  emit();
}
/** Called when the Kaleidoscope view opens: make sure there is a source and a renderer. */
export function kalEnter() {
  if (!S.media) pickSample(S.kaleido.sample);
  else if (S.media.from) noteIncoming(S.media.from);
  else noteStart();
  if (!renderer && canvas && !S.glMissing) makeRenderer();
  drawKal();
}

/** Kaleidoscope settings: change one field. */
export function setKal(key, value) {
  S.kaleido = cleanKaleido({...S.kaleido, [key]: value});
  S.time = 0;
  persist();
  if (key === 'frame' || key === 'customW' || key === 'customH') fitKal();
  drawKal();
  emit();
}

/** The sampled cell as source pixels, for the guide polygon over the source preview. */
export function guidePolygon() {
  const m = S.media;
  if (!m) return [];
  return sourcePolygon(S.kaleido.group, kaleidoParams(S.kaleido, 0, {W: m.w, H: m.h}), m.w, m.h);
}
export {takesShape, takesLean, kaleidoMoves};

/* ---------- sources ---------- */
function setMedia(m) {
  S.media?.dispose?.();
  S.media = m;
  lastDrawn = null;
  lastVideoTime = -1;
  S.time = 0;
  drawKal();
  emit();
}
export function pickSample(id) {
  S.kaleido = cleanKaleido({...S.kaleido, sample: id});
  noteStart();
  const c = sampleCanvas(id);
  setMedia({kind: 'sample', label: SAMPLES[id] || 'Sample', el: c, w: c.width, h: c.height, dispose: () => {}});
}
/** Open an image or a video file as the source. */
export async function openMedia(file) {
  if (!file) return false;
  S.busy = true;
  emit();
  try {
    if (isImageFile(file)) {
      const c = await loadImageFile(file, 1600);
      setMedia({kind: 'image', label: file.name, el: c, w: c.width, h: c.height, from: file, dispose: () => {}});
      noteIncoming(file);
    } else if (isVideoFile(file)) {
      const v = await openVideoFile(file, {muted: true, loop: true});
      v.video.play().catch(() => {});
      setMedia({kind: 'video', label: file.name, el: v.video, video: v.video, file, from: file, w: v.video.videoWidth, h: v.video.videoHeight, dispose: v.dispose});
      noteIncoming(file);
    } else {
      toast('Open an image or a video', 'info');
      return false;
    }
    return true;
  } catch (e) {
    console.error(e);
    toast(e.message || 'Could not open that file', 'error');
    return false;
  } finally {
    S.busy = false;
    emit();
  }
}
async function openCamera(open, isLive) {
  S.busy = true;
  emit();
  try {
    const cam = await open();
    S.playing = true;
    setMedia({kind: 'camera', live: isLive, label: cam.label || 'Webcam', el: cam.video, video: cam.video, from: {name: 'camera'}, w: cam.video.videoWidth, h: cam.video.videoHeight, dispose: cam.dispose});
    noteIncoming({name: 'camera'});
  } catch (e) {
    toast(isLive ? e.message || 'Could not open the live picture' : cameraErrorMessage(e), 'error');
  } finally {
    S.busy = false;
    emit();
  }
}
export const startCamera = () => openCamera(openWebcamOf(), false);
export const startLive = (id, name, openLive) => openCamera(() => openLive(id, 'Live: ' + name), true);
// openWebcam is passed in by live.js (which imports it), keeping this module's list short.
let openWebcamOf = () => () => Promise.reject(new Error('no camera'));
export function setOpenWebcam(fn) { openWebcamOf = () => fn; }

/** The Tiles view's picture as the source (a canvas from live.js's tilesPicture). */
export function usePicture(canvas, label = 'Tiles') {
  noteStart();
  setMedia({kind: 'tiles', label, el: canvas, w: canvas.width, h: canvas.height, dispose: () => {}});
}

/* ---------- exports ---------- */
function sourceCanvas(m) {
  if (m.el instanceof HTMLCanvasElement) return m.el;
  const c = document.createElement('canvas');
  c.width = m.w;
  c.height = m.h;
  c.getContext('2d').drawImage(m.el, 0, 0, c.width, c.height);
  return c;
}

/** The frame on show, at export size, as a PNG: what Save PNG saves and Send to sends. */
export async function kalStillBlob() {
  const m = S.media;
  if (!m) throw new Error('Open a picture to fold first');
  const [w, h] = kalExportDims(), c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  let ok = false;
  if (renderer || S.glMissing === false) {
    const r = createKaleido(c);
    if (r) {
      try { ok = r.draw(m.el, kaleidoParams(S.kaleido, kalPhase(), {W: w, H: h})); }
      finally { r.dispose(); }
    }
  }
  if (!ok) {
    const src = sourceCanvas(m).getContext('2d').getImageData(0, 0, m.w, m.h);
    c.getContext('2d').putImageData(renderKaleidoCPU(src, w, h, kaleidoParams(S.kaleido, kalPhase(), {W: w, H: h})), 0, 0);
  }
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  if (!blob) throw new Error('the browser could not make the picture');
  return {blob, name: kalName() + '.png'};
}

export async function kalExportPNG() {
  try {
    const out = await kalStillBlob();
    report(await saveFile(out.name, out.blob, 'image/png'));
  } catch (e) {
    console.error(e);
    toast('Could not save the picture: ' + e.message, 'error');
  }
}

/** Seconds the MP4 runs: a video file's whole length (with Match video on), else whole loops. */
export function kalVideoSeconds() {
  const v = S.media?.kind === 'video' ? S.media.video : null;
  if (v && S.kaleido.matchVideo && isFinite(v.duration) && v.duration > 0) return v.duration;
  return S.kaleido.loop * S.kaleido.loops;
}

/**
 * Render the MP4 that Render MP4 saves: {blob, name, codecNote}; blob is null when
 * cancelled. A video source plays through its whole length (or whole loops, each as long as
 * the video); a webcam or live window records the stage for whole loops.
 */
export async function kalRenderMP4() {
  const m = S.media, k = S.kaleido;
  if (!m) throw new Error('Open a picture to fold first');
  if (!canEncodeVideo()) throw new Error('Video export needs Chrome or Edge');
  const [w, h] = kalExportDims(), name = kalName();
  cancelExport = false;
  if (m.kind === 'camera') return recordStage(name, m.live ? 'Recording the live picture' : 'Recording the camera');
  const v = m.kind === 'video' ? m.video : null;
  const wholeVideo = v && k.matchVideo && isFinite(v.duration) && v.duration > 0;
  const loops = k.loops || 1, seconds = wholeVideo ? v.duration : k.loop * loops, frames = Math.max(2, Math.round(seconds * FPS));
  S.exporting = {done: 0, total: frames, label: 'Rendering video'};
  emit();
  const wasPlaying = v && !v.paused;
  v?.pause();
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const r = createKaleido(c);
    if (!r) throw new Error('This browser cannot draw with WebGL2. Try a recent Chrome, Edge, Firefox or Safari.');
    // One loop of the motion per `k.loop` seconds; with a video, the loop is as long as the video
    // (Match video) or runs k.loop seconds and starts over while the video plays.
    const paramsAt = t => kaleidoParams(k, v ? (wholeVideo ? (t / v.duration) % 1 : (t / k.loop) % 1) : (t / k.loop) % 1, {W: w, H: h});
    const progress = ({frame, total}) => { if (frame % 4 === 0 || frame === total) { S.exporting = {...S.exporting, done: frame, total}; emit(); } };
    let out;
    try {
      if (v) {
        const res = await renderVideoToMp4({
          video: v, file: m.file, fps: FPS, maxSide: 4096, audio: !!m.file, isCancelled: () => cancelExport,
          renderFrame: () => { r.draw(v, paramsAt(v.currentTime)); return c; },
          onProgress: progress,
        });
        out = {blob: res.cancelled ? null : res.blob, codecNote: (res.codecNote || '') + (res.audioNote || '')};
      } else {
        const res = await encodeFramesToMp4({
          width: w, height: h, fps: FPS, frames, isCancelled: () => cancelExport,
          drawFrame: i => { r.draw(m.el, {...paramsAt((i / frames) * seconds), upload: i === 0}); return c; },
          onProgress: progress,
        });
        out = {blob: res.cancelled ? null : res.blob, codecNote: res.codecNote || ''};
      }
    } finally { r.dispose(); }
    return out.blob ? {blob: out.blob, name: name + '.mp4', codecNote: out.codecNote} : null;
  } finally {
    S.exporting = null;
    if (wasPlaying) v.play().catch(() => {});
    lastDrawn = null;
    drawKal();
    emit();
  }
}
/**
 * A webcam or live window: record the stage as it plays, for whole loops. `recording` in
 * S.exporting keeps the frame loop drawing the stage, which is what the recorder captures.
 */
async function recordStage(name, label) {
  if (!S.playing) { S.playing = true; emit(); }
  const seconds = S.kaleido.loop * (S.kaleido.loops || 1), rec = recordCanvas(canvas, FPS, 16e6);
  S.exporting = {done: 0, total: Math.round(seconds * FPS), label, recording: true};
  emit();
  const t0 = performance.now(), end = t0 + seconds * 1000;
  const timer = setInterval(() => { S.exporting = {...S.exporting, done: Math.min(S.exporting.total, Math.round(((performance.now() - t0) / 1000) * FPS))}; emit(); }, 250);
  try {
    while (performance.now() < end && !cancelExport) await new Promise(r => setTimeout(r, 100));
    if (cancelExport) { rec.discard(); return null; }
    const {blob, ext} = await rec.stop();
    if (!blob?.size) throw new Error('The recording came out empty, so nothing was saved');
    return {blob, name: name + '.' + ext, codecNote: ext === 'mp4' ? '' : ' (saved as WebM: this browser cannot record MP4)'};
  } finally {
    clearInterval(timer);
    S.exporting = null;
    emit();
  }
}
export async function kalExportMP4() {
  if (S.exporting) return;
  try {
    const out = await kalRenderMP4();
    if (out) { const r = await saveFile(out.name, out.blob, 'video/mp4'); report(r.status === 'error' ? r : {...r, message: r.message + (out.codecNote || '')}); }
    else toast('Export cancelled');
  } catch (e) {
    console.error(e);
    toast(e.message || 'Could not make the video', 'error');
  }
}
export const kalCancelExport = () => { cancelExport = true; };
export const kalLoops = v => { S.kaleido = cleanKaleido({...S.kaleido, loops: v}); persist(); emit(); };
