// The runtime inside MIDA's HTML export: it reads the scene from the page's JSON block and
// draws it on the page's canvas, sharp at any size, following the pointer where layers do and
// looping the motion (unless the visitor asks for less motion). Bundled to one script by the app.
import {cleanScene, patternSize, sceneMoves, respondsToPointer} from './model.js';
import {createCompositor} from './canvas.js';
import {decodePicture} from './picture.js';

const data = JSON.parse(document.getElementById('mida-data').textContent);
const sc = cleanScene(data.scene), [W, H] = patternSize(sc), picture = decodePicture(sc.picture);
const canvas = document.querySelector('canvas'), g = canvas.getContext('2d');
const makeCanvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
const compositor = createCompositor(makeCanvas);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const moves = sceneMoves(sc), follows = sc.layers.some(respondsToPointer);
let pointer = null, version = 0, frame = 0, start = performance.now();

// GLYF glyphs: each drawn once as a mask, then tinted per color.
const masks = {}, tints = {};
for (const [id, gl] of Object.entries(data.glyphs || {})) {
  const img = new Image();
  img.onload = () => {
    const c = makeCanvas(256, 256);
    c.getContext('2d').drawImage(img, 0, 0, 256, 256);
    masks[id] = c;
    version++;
    draw();
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256">${gl.svg}</svg>`);
}
function glyphImage(id, color) {
  const m = masks[id];
  if (!m) return null;
  const k = id + color;
  if (!tints[k]) {
    const c = makeCanvas(m.width, m.height), x = c.getContext('2d');
    x.drawImage(m, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    tints[k] = c;
  }
  return tints[k];
}

const playing = () => moves && !still.matches;
function draw(now = performance.now()) {
  if (canvas.width < 2) return;
  const t = playing() ? ((now - start) / 1000 / sc.loop) % 1 : 0;
  compositor.draw(g, sc, {W, H, t, pointer, picture}, {version, playing: playing(), glyphImage});
}
function tick(now) {
  frame = 0;
  draw(now);
  if (playing()) frame = requestAnimationFrame(tick);
}
function schedule() { if (!frame) frame = requestAnimationFrame(tick); }

function fit() {
  const dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(2, Math.round(canvas.clientWidth * dpr)), h = Math.max(2, Math.round(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  draw();
}
new ResizeObserver(fit).observe(canvas);
still.addEventListener?.('change', () => { start = performance.now(); schedule(); draw(); });
if (follows) {
  canvas.addEventListener('pointermove', ev => {
    if (ev.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    pointer = {x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H};
    schedule();
  });
  const leave = () => { pointer = null; schedule(); };
  canvas.addEventListener('pointerleave', leave);
  addEventListener('blur', leave);
}
document.fonts?.ready?.then(() => { version++; draw(); });
fit();
schedule();
