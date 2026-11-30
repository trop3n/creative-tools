// SPHT's simulation. Runners (square blocks of cells) walk the grid in straight runs with
// right-angle turns, leaving path lines and fading trails, and spray sparks up, down and
// to the sides, each direction its own color. Noise cells flicker in the background and
// stars pop up and fade. Everything lives on the cell grid, steps at a fixed 30 frames a
// second and draws only from its own seeded random numbers, so the stage, every export
// and the Node checks see the same run for a seed. Framework-free.

export const FPS = 30;

/** mulberry32: a small, fast, seeded generator of numbers in [0, 1). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Columns and rows: `cells` across the short side, as many as stay square along the long one. */
export function gridDims(cells, aspect) {
  return aspect >= 1
    ? {cols: Math.max(1, Math.round(cells * aspect)), rows: cells}
    : {cols: cells, rows: Math.max(1, Math.round(cells / aspect))};
}

// Directions clockwise from up; each one's path-line bit.
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0], BIT = [1, 2, 4, 8];

/** What put the ink in a cell (and so its color). */
export const INK = {none: 0, head: 1, rise: 2, fall: 3, side: 4};

/** The per-frame multiplier that takes a mark from 1 down to 1/50 in `seconds`. */
export const fadeFactor = seconds => (seconds <= 0 ? 0 : Math.pow(0.02, 1 / (seconds * FPS)));

const MAX_SPARKS = 30000;
// Separate random streams, so changing (say) the sparks doesn't change where runners go.
const STREAM = {walk: 0x9e3779b9, spark: 0x85ebca6b, noise: 0xc2b2ae35, star: 0x27d4eb2f, grain: 0x165667b1};

/** How many events happen this frame when `e` are expected: the whole part, plus one by chance. */
const count = (e, R) => Math.floor(e) + (R() < e - Math.floor(e) ? 1 : 0);

export class Sim {
  constructor(cfg, cols, rows) {
    this.cfg = cfg;
    this.cols = cols;
    this.rows = rows;
    const n = (this.n = cols * rows);
    const seed = cfg.seed >>> 0;
    this.Rw = rng(seed ^ STREAM.walk);
    this.Rs = rng(seed ^ STREAM.spark);
    this.Rn = rng(seed ^ STREAM.noise);
    this.Rt = rng(seed ^ STREAM.star);
    this.Rg = rng(seed ^ STREAM.grain);
    this.ink = new Float32Array(n); // 0..1, fades
    this.kind = new Uint8Array(n); // INK.*
    this.decay = new Float32Array(n); // this cell's fade per frame
    this.path = new Float32Array(n); // path-line strength, 0..1, fades
    this.bits = new Uint8Array(n); // which sides the path line leaves by
    this.pathCol = new Uint8Array(n); // which runner color
    this.shade = new Uint8Array(n); // noise
    this.trailCells = new Int32Array(n); // this frame's trail cells, for trail sparks
    this.frame = 0;
    this.walkers = [];
    this.sparks = [];
    this.noiseLevel = cfg.noise;
    this.fillNoise();
    this.syncHeads();
  }

  /** Take new settings without starting over (the grid and seed stay). */
  setConfig(cfg) {
    const noiseChanged = cfg.noise !== this.noiseLevel;
    this.cfg = cfg;
    if (noiseChanged) { this.noiseLevel = cfg.noise; this.fillNoise(); }
    this.syncHeads();
  }

  fillNoise() {
    const {cols, n} = this;
    this.shade.fill(0);
    if (this.cfg.noise <= 0) return;
    for (let i = 0; i < n;) i += this.noiseRun(i, cols);
  }
  /** Reroll a short run of noise starting at cell i; returns its length. */
  noiseRun(i, cols) {
    const R = this.Rn;
    const len = 1 + (R() < 0.35 ? 1 : 0) + (R() < 0.15 ? 1 : 0);
    const v = R() < this.cfg.noise ? 1 : 0;
    const end = Math.min(i + len, (Math.floor(i / cols) + 1) * cols);
    for (let k = i; k < end; k++) this.shade[k] = v;
    return len;
  }

  newRun() { return 1 + Math.floor(-Math.log(1 - this.Rw()) * this.cfg.straight); }

  /** Add or drop runners to match the setting. */
  syncHeads() {
    const want = this.cfg.heads, R = this.Rw;
    if (this.walkers.length > want) this.walkers.length = want;
    while (this.walkers.length < want) {
      const hs = Math.min(this.cfg.headSize, this.cols, this.rows);
      this.walkers.push({
        x: Math.floor(R() * (this.cols - hs + 1)),
        y: Math.floor(R() * (this.rows - hs + 1)),
        dir: Math.floor(R() * 4),
        acc: R(),
        run: this.newRun(),
        col: Math.floor(R() * 60), // a path color, taken modulo the palette's count
      });
    }
  }

  /** Ink a cell (newest mark wins its color; the stronger value stays). A strong trail keeps its color. */
  mark(x, y, kind, v, decay) {
    if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return;
    const i = y * this.cols + x;
    if (this.kind[i] === INK.head && this.ink[i] > 0.5) return;
    if (v > this.ink[i]) this.ink[i] = v;
    this.kind[i] = kind;
    this.decay[i] = decay;
  }

  /** One frame: fade, flicker, move the runners, fly the sparks, pop stars. */
  step() {
    const c = this.cfg, dt = 1 / FPS, {cols, rows, n, ink, kind, decay, path, bits, pathCol} = this;

    // Everything fades. Note the trail cells on the way.
    const pk = fadeFactor(c.lineFade), trail = this.trailCells;
    let trails = 0;
    for (let i = 0; i < n; i++) {
      if (ink[i] > 0) {
        const v = ink[i] * decay[i];
        if (v < 0.02) { ink[i] = 0; kind[i] = 0; } else {
          ink[i] = v;
          if (kind[i] === INK.head && v > 0.25) trail[trails++] = i;
        }
      }
      if (path[i] > 0) {
        const v = path[i] * pk;
        if (v < 0.02) { path[i] = 0; bits[i] = 0; } else path[i] = v;
      }
    }

    // Noise flickers: reroll a share of it each second.
    if (c.flicker > 0 && c.noise > 0) {
      for (let k = count((c.flicker * n * dt) / 1.5, this.Rn); k > 0; k--) this.noiseRun(Math.floor(this.Rn() * n), cols);
    }

    // Runners step along, drawing path lines between their centers, and spray sparks.
    const hs = Math.max(1, Math.min(c.headSize, cols, rows));
    const maxX = cols - hs, maxY = rows - hs, off = hs >> 1;
    const Rw = this.Rw, Rs = this.Rs;
    const wsum = c.rise + c.fall + c.side;
    const pickDir = () => {
      const r = Rs() * wsum;
      return r < c.rise ? 0 : r < c.rise + c.fall ? 2 : Rs() < 0.5 ? 1 : 3;
    };
    const SPARK_INK = [INK.rise, INK.side, INK.fall, INK.side];
    for (const w of this.walkers) {
      w.x = Math.min(w.x, maxX);
      w.y = Math.min(w.y, maxY);
      w.acc += c.speed * dt;
      for (let moves = 0; w.acc >= 1 && moves < 8; moves++) {
        w.acc -= 1;
        if (w.run <= 0) { w.dir = (w.dir + (Rw() < 0.5 ? 1 : 3)) % 4; w.run = this.newRun(); }
        let nx = w.x + DX[w.dir], ny = w.y + DY[w.dir], wrapped = false;
        if (nx < 0 || ny < 0 || nx > maxX || ny > maxY) {
          if (c.edges === 'wrap') {
            nx = (nx + maxX + 1) % (maxX + 1);
            ny = (ny + maxY + 1) % (maxY + 1);
            wrapped = true;
          } else {
            // Turn to whichever side stays inside (either, by chance), else turn back.
            nx = w.x; ny = w.y;
            for (const t of Rw() < 0.5 ? [1, 3, 2] : [3, 1, 2]) {
              const d = (w.dir + t) % 4, tx = w.x + DX[d], ty = w.y + DY[d];
              if (tx >= 0 && ty >= 0 && tx <= maxX && ty <= maxY) { w.dir = d; nx = tx; ny = ty; break; }
            }
            w.run = this.newRun();
          }
        }
        const a = (w.y + off) * cols + w.x + off, b = (ny + off) * cols + nx + off;
        if (!wrapped && a !== b) {
          path[a] = 1; path[b] = 1;
          bits[a] |= BIT[w.dir]; bits[b] |= BIT[(w.dir + 2) % 4];
          pathCol[a] = pathCol[b] = w.col;
        }
        w.x = nx; w.y = ny; w.run--;
      }
      if (wsum <= 0 || c.sparks <= 0) continue;
      for (let k = count(c.sparks * dt, Rs); k > 0; k--) {
        const d = pickDir(), sk = SPARK_INK[d];
        const along = Math.floor(Rs() * Rs() * (c.spread + 1)); // a gap before the streak, mostly none
        const across = Math.floor(Rs() * (hs + 2 * c.spread)) - c.spread; // where along the runner's edge
        let x, y;
        if (d === 0) { x = w.x + across; y = w.y - 1 - along; }
        else if (d === 2) { x = w.x + across; y = w.y + hs + along; }
        else if (d === 1) { x = w.x + hs + along; y = w.y + across; }
        else { x = w.x - 1 - along; y = w.y + across; }
        const left = 1 + Math.floor(Math.pow(Rs(), 1.6) * c.reach); // mostly short, now and then long
        if (this.sparks.length < MAX_SPARKS) this.sparks.push({x, y, d, left, acc: 0, kind: sk, fresh: true});
      }
    }

    // Trails bleed: sparks leave from their outer edges (never from inside a trail).
    if (c.bleed > 0 && wsum > 0 && trails) {
      for (let k = count(c.bleed * trails * dt, Rs); k > 0; k--) {
        const i = trail[Math.floor(Rs() * trails)], d = pickDir();
        const x = (i % cols) + DX[d], y = Math.floor(i / cols) + DY[d];
        if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
        const o = y * cols + x;
        if (kind[o] === INK.head && ink[o] > 0.25) continue;
        const left = 1 + Math.floor(Math.pow(Rs(), 1.6) * c.reach);
        if (this.sparks.length < MAX_SPARKS) this.sparks.push({x, y, d, left, acc: 0, kind: SPARK_INK[d], fresh: true});
      }
    }

    // Sparks fly straight, inking each cell they cross (unevenly, with grain).
    const sd = fadeFactor(c.fade), sp = this.sparks, Rg = this.Rg, grain = c.grain;
    const sv = () => (grain > 0 ? 1 - grain * 0.7 * Rg() : 1);
    let j = 0;
    for (let s = 0; s < sp.length; s++) {
      const p = sp[s];
      if (p.fresh) { p.fresh = false; this.mark(p.x, p.y, p.kind, sv(), sd); p.left--; }
      p.acc += c.sparkSpeed * dt;
      while (p.acc >= 1 && p.left > 0) {
        p.acc -= 1; p.x += DX[p.d]; p.y += DY[p.d]; p.left--;
        this.mark(p.x, p.y, p.kind, sv(), sd);
      }
      if (p.left > 0 && p.x >= 0 && p.y >= 0 && p.x < cols && p.y < rows) sp[j++] = p;
    }
    sp.length = j;

    // Stars: single cells in any spark color (or the runners'), at any strength.
    if (c.stars > 0) {
      const Rt = this.Rt;
      for (let k = count((c.stars / 1000) * n * dt, Rt); k > 0; k--) {
        const i = Math.floor(Rt() * n);
        this.mark(i % cols, Math.floor(i / cols), 1 + Math.floor(Rt() * 4), 0.35 + 0.65 * Rt(), sd);
      }
    }

    // Runners last, so a spark never paints over one.
    const hd = fadeFactor(c.trail);
    for (const w of this.walkers) {
      for (let y = w.y; y < w.y + hs; y++) for (let x = w.x; x < w.x + hs; x++) {
        const i = y * cols + x;
        ink[i] = grain > 0 ? 1 - grain * 0.8 * Rg() : 1; kind[i] = INK.head; decay[i] = hd;
      }
    }
    this.frame++;
  }
}

/* ---------- colors and the cell picture ---------- */

export const hexRGB = h => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const palCache = new WeakMap();
/** The palette in use at time t (it switches every flipEvery seconds), as RGB bytes. */
export function paletteAt(cfg, t) {
  const second = cfg.flipEvery > 0 && Math.floor(t / cfg.flipEvery + 1e-9) % 2 === 1;
  let both = palCache.get(cfg);
  if (!both) {
    const make = (colors, paths) => ({
      ...Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, hexRGB(v)])),
      paths: paths.map(hexRGB),
    });
    both = [make(cfg.colors, cfg.paths), make(cfg.colors2, cfg.paths2)];
    palCache.set(cfg, both);
  }
  return both[second ? 1 : 0];
}

/**
 * Write the cell picture for the renderer: per cell, RGB and a byte whose top bit says
 * "foreground" (ink, which stays sharp over the melt) and whose low 7 bits are the size
 * (0..127); and per cell the path line: RGB and a byte with the 4 side bits low and the
 * line's strength (1..15) high. Tiles always fill their cell, blending ink into the
 * background; the other shapes grow with the ink.
 */
export function compose(sim, pal, cfg, cells, paths) {
  const {n, ink, kind, shade, path, bits, pathCol} = sim;
  const inks = [pal.bg, pal.head, pal.rise, pal.fall, pal.side];
  const tile = cfg.shape === 'tile', lines = cfg.lines > 0, np = pal.paths.length;
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    const v = ink[i];
    let r, g, b, a;
    if (tile) {
      const base = shade[i] ? pal.shade : pal.bg;
      if (v > 0) {
        const k = inks[kind[i]], t = Math.min(1, v * 1.25);
        r = base[0] + (k[0] - base[0]) * t; g = base[1] + (k[1] - base[1]) * t; b = base[2] + (k[2] - base[2]) * t;
        a = 127 | (v > 0.2 ? 128 : 0);
      } else { [r, g, b] = base; a = 127; }
    } else if (v > 0) {
      [r, g, b] = inks[kind[i]];
      a = Math.max(1, Math.round(Math.pow(v, 0.6) * 127)) | 128;
    } else if (shade[i]) { [r, g, b] = pal.shade; a = 44; }
    else { [r, g, b] = pal.bg; a = 0; }
    cells[o] = r; cells[o + 1] = g; cells[o + 2] = b; cells[o + 3] = a;
    // A path line shows unless a runner sits on it.
    if (lines && bits[i] && !(kind[i] === INK.head && v > 0.5)) {
      const p = pal.paths[pathCol[i] % np];
      paths[o] = p[0]; paths[o + 1] = p[1]; paths[o + 2] = p[2];
      paths[o + 3] = bits[i] | (Math.max(1, Math.min(15, Math.round(path[i] * 15))) << 4);
    } else paths[o + 3] = 0;
  }
}

/** A run of `frames` frames from the start, for checks and previews. */
export function runTo(cfg, cols, rows, frames) {
  const sim = new Sim(cfg, cols, rows);
  for (let i = 0; i < frames; i++) sim.step();
  return sim;
}
