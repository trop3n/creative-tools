// Drawing the Tiles view on a canvas 2D context: the fills, then the glyph detail, then the
// lines on top (the same order as the SVG export). The stage and every export (PNG, MP4,
// Send to, recipes, the preview card) go through drawFrame, so they all match.
import {planTiling, tilePath, tileHandles, checkTile, symmetry, apply, detailColor} from '@studio/core/tiling';
import {frameAt} from './motion.js';

const TAU = Math.PI * 2;
const RED = '#e5484d';

/** The full plan for a frame of cfg at loop phase p in a w × h picture: {view, unit, tiles, tile, phase}. */
export function planFrame(cfg, p, w, h, max) {
  const {tile, shift, angle} = frameAt(cfg, p);
  const plan = planTiling({tile, w, h, across: cfg.across, angle, shift, coloring: {mode: cfg.color, count: cfg.colors, seed: cfg.colorSeed}, paletteSize: cfg.palette.length, max});
  plan.tile = tile;
  plan.phase = p;
  return plan;
}

/** Line width in pixels: the setting is for a 1080 px long side, and scales with the picture. */
export const linePx = (cfg, w, h) => (cfg.lineWidth * Math.max(w, h)) / 1080;

/**
 * cfg's details ready to draw: {x, y, s (tile units), r (degrees), img, color}. `glyphs` is
 * {gid: {img, svg, name}} from the app's glyph set, or a function (gid, color) => {img} | null
 * that picks an image already tinted in the detail's color. A detail whose glyph is gone is skipped.
 */
export function drawableDetails(cfg, glyphs) {
  const sym = symmetry(cfg.tile.sym), size = sym.size, [cx, cy] = sym.center;
  const cols = {palette: cfg.palette, paper: cfg.paper, lineColor: cfg.lineColor};
  return cfg.details.flatMap(dt => {
    const color = detailColor(dt.color, cols);
    const g = typeof glyphs === 'function' ? glyphs(dt.gid, color) : glyphs[dt.gid];
    // A detail's place is its offset from the tile's middle, in tile sizes.
    return g && g.img ? [{x: cx + dt.x * size, y: cy + dt.y * size, s: dt.s * size, r: dt.r, img: g.img, color}] : [];
  });
}

/** Draw the frame `plan` (from planFrame) into ctx, a w × h context with an identity transform. */
export function drawPlan(ctx, plan, cfg, w, h, marks = []) {
  const path = new Path2D(tilePath(plan.tile)), pal = cfg.palette, n = pal.length || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  if (!cfg.transparent) { ctx.fillStyle = cfg.paper; ctx.fillRect(0, 0, w, h); }
  else ctx.clearRect(0, 0, w, h);
  for (const t of plan.tiles) {   // fills
    ctx.setTransform(t.m[0], t.m[1], t.m[2], t.m[3], t.m[4], t.m[5]);
    ctx.fillStyle = pal[((t.c % n) + n) % n] || pal[0];
    ctx.fill(path);
  }
  if (marks.length) {   // detail glyphs, each drawn in one color
    const rad = marks.map(m => (m.r * Math.PI) / 180);
    for (const t of plan.tiles) {
      const m0 = t.m[0], m1 = t.m[1], m2 = t.m[2], m3 = t.m[3], m4 = t.m[4], m5 = t.m[5];
      for (let i = 0; i < marks.length; i++) {
        const m = marks[i], c = Math.cos(rad[i]) * m.s, s = Math.sin(rad[i]) * m.s;
        // tile → pixels, then the glyph's own turn and scale about its center.
        ctx.setTransform(m0 * c + m2 * s, m1 * c + m3 * s, -m0 * s + m2 * c, -m1 * s + m3 * c, m0 * m.x + m2 * m.y + m4, m1 * m.x + m3 * m.y + m5);
        ctx.drawImage(m.img, -0.5, -0.5, 1, 1);
      }
    }
  }
  const lw = linePx(cfg, w, h) / (plan.unit || 1);   // lines on top
  if (lw > 0) {
    ctx.strokeStyle = cfg.lineColor;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const t of plan.tiles) { ctx.setTransform(t.m[0], t.m[1], t.m[2], t.m[3], t.m[4], t.m[5]); ctx.stroke(path); }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return plan;
}

/** Draw the whole frame of cfg at phase p into the w × h ctx. */
export function drawFrame(ctx, cfg, p, w, h, {marks = [], max} = {}) {
  return drawPlan(ctx, planFrame(cfg, p, w, h, max), cfg, w, h, marks);
}

/**
 * The copy of the tile to edit: the one at the lattice origin when it is on screen, else the
 * one nearest the frame's middle. Handles are in tile units, so map pointer pixels with
 * inv(base.m).
 */
export function baseTile(plan, w, h) {
  let best = null, bestD = Infinity;
  for (const t of plan.tiles) {
    if (t.u === 0 && t.v === 0 && t.k === 0) return t;
    const dd = Math.hypot(t.m[4] - w / 2, t.m[5] - h / 2);
    if (dd < bestD) { bestD = dd; best = t; }
  }
  return best;
}

/** A reach of `px` pixels, in tile units. */
export const reachIn = (plan, px) => px / (plan.unit || 1);

const DOT = 5;
function dot(ctx, x, y, r, fill, stroke) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
}

/** Whether two handles name the same point (on the same shown edge and half). */
export const sameHandle = (a, b) => !!a && !!b && a.m === b.m && a.k === b.k && (a.half || 0) === (b.half || 0) && (a.i || 0) === (b.i || 0);

/**
 * The editing overlay, drawn after the frame: the base tile's outline (red when the tile
 * crosses itself, with a dot on each crossing), its own points solid and its partner copies'
 * points hollow.
 */
export function drawEdit(ctx, plan, w, h, {selected = null, bad = null} = {}) {
  const base = baseTile(plan, w, h);
  if (!base) return;
  const tile = plan.tile, unit = plan.unit || 1, m = base.m;
  // A veil over every other copy, so the tile being edited stands out.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const veil = new Path2D();
  veil.rect(0, 0, w, h);
  veil.addPath(new Path2D(tilePath(tile)), new DOMMatrix([m[0], m[1], m[2], m[3], m[4], m[5]]));
  ctx.fillStyle = 'rgba(20, 20, 20, 0.34)';
  ctx.fill(veil, 'evenodd');
  ctx.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
  ctx.beginPath();
  ctx.lineWidth = (bad ? 2.5 : 1.5) / unit;
  ctx.strokeStyle = bad ? RED : 'rgba(255,255,255,0.9)';
  ctx.stroke(new Path2D(tilePath(tile)));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const px = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  if (bad) for (const [x, y] of bad.crossings) dot(ctx, ...px(x, y), 4.5, RED, '#ffffff');
  for (const hd of tileHandles(tile)) {
    const sel = sameHandle(selected, hd);
    dot(ctx, ...px(hd.x, hd.y), sel ? DOT + 2 : DOT, hd.own ? (sel ? '#1f6feb' : '#ffffff') : 'rgba(255,255,255,0.12)', hd.own ? '#242222' : 'rgba(255,255,255,0.95)');
  }
}

/** Whether the tile on show tiles cleanly (see checkTile). */
export const check = tile => checkTile(tile);
