// Painting a MIDA scene with Canvas2D: the stage, PNG and MP4 exports and the HTML runtime all
// come through here. The marks come from walk.js.
import {walkLayer} from './walk.js';
import {traceMark, canvasPen} from './shapes.js';
import {mosaicPieces, traceMosaic} from './mosaic.js';
import {isText, isAnimated, respondsToPointer} from './model.js';

/** The font for Binary and Characters layers (the suite's JetBrains Mono, bold). */
export const MONO = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
export const MONO_WEIGHT = 700;
const fontOf = size => `${MONO_WEIGHT} ${size}px ${MONO}`;

/** Whether a layer has to be drawn on its own canvas first (outline-only union knocks out its own fills). */
export const needsIsolation = layer => layer.union && layer.hollow && layer.shape !== 'glyph';

/** Map pattern space (W × H) onto a cw × ch canvas, centred, keeping the shape. */
export function setPatternTransform(g, cw, ch, W, H) {
  const zoom = Math.min(cw / W, ch / H);
  g.setTransform(zoom, 0, 0, zoom, (cw - W * zoom) / 2, (ch - H * zoom) / 2);
}

/**
 * Paint one layer into g, which is already in pattern space. opts: {Path2D (a constructor;
 * the global one by default), glyphImage(gid, color) → an image to draw for a GLYF glyph, or
 * null}. Shapes are filled (and stroked when they have a weight or are outline only);
 * union strokes every mark as one outline, then fills (outline only: knocks the fills out).
 */
export function paintLayer(g, layer, sc, env, opts = {}) {
  const P = opts.Path2D || globalThis.Path2D;
  const weight = layer.width || (layer.hollow ? 1 : 0), shape = layer.shape;
  g.globalCompositeOperation = 'source-over';
  g.lineWidth = layer.width || 1;
  g.strokeStyle = layer.stroke;
  g.fillStyle = layer.fill;
  g.lineJoin = 'round';
  if (shape === 'glyph') {
    const images = layer.glyphs.map(id => (opts.glyphImage ? opts.glyphImage(id, layer.fill) : null));
    walkLayer(layer, sc, env, (x, y, w, h, gi) => {
      const img = images[gi];
      if (img) g.drawImage(img, x - w / 2, y - h / 2, w, h);
    });
    return;
  }
  if (isText(shape)) {
    const chars = shape === 'binary' ? ['0', '1'] : Array.from(layer.chars), texts = [];
    walkLayer(layer, sc, env, (x, y, w, h, gi) => texts.push(chars[gi], x, y, Math.max(1, Math.round(h)), w));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const pass = op => {
      let last = 0;
      for (let k = 0; k < texts.length; k += 5) {
        if (texts[k + 3] !== last) { last = texts[k + 3]; g.font = fontOf(last); }
        g[op](texts[k], texts[k + 1], texts[k + 2], texts[k + 4]);
      }
    };
    if (!layer.union) {
      let last = 0;
      for (let k = 0; k < texts.length; k += 5) {
        if (texts[k + 3] !== last) { last = texts[k + 3]; g.font = fontOf(last); }
        if (weight) g.strokeText(texts[k], texts[k + 1], texts[k + 2], texts[k + 4]);
        if (!layer.hollow) g.fillText(texts[k], texts[k + 1], texts[k + 2], texts[k + 4]);
      }
    } else if (weight) {
      pass('strokeText');
      if (layer.hollow) g.globalCompositeOperation = 'destination-out';
      pass('fillText');
    } else if (!layer.hollow) pass('fillText');
    g.globalCompositeOperation = 'source-over';
    return;
  }
  // Shapes: marks go into paths of up to 400; with a weight (and no union) each mark is
  // stroked and filled on its own, so overlapping outlines stay visible.
  const batches = [];
  let path = new P(), count = 0;
  const pen = canvasPen(() => path), own = weight && !layer.union, pieces = shape === 'mosaic' ? mosaicPieces(layer.chars) : null;
  walkLayer(layer, sc, env, (x, y, w, h, gi) => {
    if (pieces) traceMosaic(pen, pieces[gi], x, y, w, h);
    else traceMark(pen, shape, x, y, w, h, layer.rounding);
    if (own) {
      g.stroke(path);
      if (!layer.hollow) g.fill(path);
      path = new P();
    } else if (++count % 400 === 0) {
      batches.push(path);
      path = new P();
    }
  });
  if (own) return;
  batches.push(path);
  if (layer.union && weight) {
    for (const p of batches) g.stroke(p);
    if (layer.hollow) g.globalCompositeOperation = 'destination-out';
    for (const p of batches) g.fill(p);
    g.globalCompositeOperation = 'source-over';
  } else if (!layer.hollow) for (const p of batches) g.fill(p);
}

/**
 * Draw one layer onto the canvas of g (any size), in pattern space env.W × env.H. A layer that
 * needs isolation goes through opts.scratch(w, h) → a canvas first.
 */
export function drawLayer(g, layer, sc, env, opts = {}) {
  const cw = g.canvas.width, ch = g.canvas.height;
  let target = g;
  if (needsIsolation(layer) && opts.scratch) {
    const c = opts.scratch(cw, ch);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    target = c.getContext('2d');
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.clearRect(0, 0, cw, ch);
  }
  setPatternTransform(target, cw, ch, env.W, env.H);
  paintLayer(target, layer, sc, env, opts);
  target.setTransform(1, 0, 0, 1, 0, 0);
  if (target !== g) g.drawImage(target.canvas, 0, 0);
}

/** Paint the background (or clear it when transparent or opts.noBackground). */
export function drawBackground(g, sc, opts = {}) {
  const cw = g.canvas.width, ch = g.canvas.height;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  if (sc.transparent || opts.noBackground) g.clearRect(0, 0, cw, ch);
  else {
    g.fillStyle = sc.background;
    g.fillRect(0, 0, cw, ch);
  }
}

/** Draw the whole scene onto g's canvas: the background, then every shown layer, bottom first. */
export function drawScene(g, sc, env, opts = {}) {
  drawBackground(g, sc, opts);
  for (const layer of sc.layers) if (layer.visible) drawLayer(g, layer, sc, env, opts);
}

/**
 * A scene drawn again and again (the stage, the HTML runtime): runs of layers that stay the
 * same from frame to frame are kept as pictures, so a frame only draws the layers that move
 * (with a motion playing) or follow the pointer (while it is over the picture).
 * makeCanvas(w, h) → a canvas.
 */
export function createCompositor(makeCanvas) {
  let key = '', runs = [];
  const scratch = (w, h) => {
    if (!scratch.c) scratch.c = makeCanvas(w, h);
    return scratch.c;
  };
  return {
    /** Forget the kept pictures (call when the scene changes). */
    reset() { key = ''; },
    /**
     * Draw sc at loop phase env.t onto g. version: anything that changes when the scene does;
     * playing: whether the motion runs.
     */
    draw(g, sc, env, {version = 0, playing = false, glyphImage = null} = {}) {
      const cw = g.canvas.width, ch = g.canvas.height, opts = {glyphImage, scratch};
      const live = sc.layers.map(l => l.visible && ((playing && isAnimated(l, sc)) || (!!env.pointer && respondsToPointer(l))));
      // Paused, a layer with a motion is still but shows the moment on show.
      const k = `${version}|${cw}x${ch}|${live.join('')}|${playing ? '' : env.t || 0}`;
      if (k !== key) {
        key = k;
        runs = [];
        sc.layers.forEach((layer, i) => {
          if (!layer.visible) return;
          if (live[i]) runs.push({live: layer});
          else if (runs.length && runs[runs.length - 1].still) runs[runs.length - 1].still.push(layer);
          else runs.push({still: [layer], canvas: null});
        });
      }
      drawBackground(g, sc);
      for (const run of runs) {
        if (run.live) { drawLayer(g, run.live, sc, env, opts); continue; }
        if (!run.canvas) {
          run.canvas = makeCanvas(cw, ch);
          const x = run.canvas.getContext('2d');
          // Still layers are drawn as they are at rest, without the pointer.
          const still = {...env, pointer: null};
          for (const layer of run.still) drawLayer(x, layer, sc, still, opts);
        }
        g.drawImage(run.canvas, 0, 0);
      }
    },
  };
}
