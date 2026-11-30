// Run with `npm test -w @studio/spht`.
// Node checks of SPHT's engine: configs clean up, runs are deterministic and stay in
// bounds, the random streams are independent, the cell picture and the SVG are sound,
// and the palette switches on time.
import assert from 'node:assert/strict';
import {PRESETS, presetConfig, randomConfig, cleanConfig, DEFAULT_CONFIG, ASPECTS, aspectOf, colorsFromList, colorList, ROLE_KEYS} from '../src/engine/config.js';
import {Sim, gridDims, compose, paletteAt, runTo, FPS, INK} from '../src/engine/sim.js';
import {svgFrame} from '../src/engine/svg.js';

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };

// Configs: garbage becomes the defaults; cleaning is idempotent; ranges hold.
ok(JSON.stringify(cleanConfig({})) === JSON.stringify(cleanConfig(DEFAULT_CONFIG)), 'empty config is the default');
ok(JSON.stringify(cleanConfig(null)) === JSON.stringify(cleanConfig(DEFAULT_CONFIG)), 'null config is the default');
const junk = cleanConfig({cells: 1e9, heads: -4, shape: 'blob', colors: {bg: 'red', head: '#ABC'}, paths: ['nope'], melt: NaN, aspect: '7:3', flipEvery: 'x'});
ok(junk.cells === 240 && junk.heads === 1 && junk.shape === 'tile' && junk.melt === DEFAULT_CONFIG.melt && junk.aspect === DEFAULT_CONFIG.aspect, 'junk clamps');
ok(junk.colors.bg === DEFAULT_CONFIG.colors.bg && junk.colors.head === '#aabbcc' && junk.paths.length === DEFAULT_CONFIG.paths.length, 'junk colors fall back');
const cfgs = [...PRESETS.map(p => presetConfig(p.id)), ...Array.from({length: 30}, (_, i) => randomConfig(i * 7919 + 3))];
for (const c of cfgs) ok(JSON.stringify(cleanConfig(c)) === JSON.stringify(c), 'cleanConfig is idempotent');

// Runs stay sound on every frame shape.
let frames = 0;
for (const cfg of cfgs) {
  for (const aspect of ['9:16', '16:9', 'led']) {
    const c = cleanConfig({...cfg, aspect, cells: Math.min(cfg.cells, 90)});
    const {cols, rows} = gridDims(c.cells, aspectOf(c));
    const sim = new Sim(c, cols, rows);
    const cells = new Uint8ClampedArray(cols * rows * 4), paths = new Uint8ClampedArray(cols * rows * 4);
    for (let f = 0; f < 60; f++) {
      sim.step(); frames++;
      if (f % 20 !== 19) continue;
      for (let i = 0; i < sim.n; i++) {
        const v = sim.ink[i];
        if (!(v >= 0 && v <= 1)) assert.fail(`ink out of range: ${v}`);
        if (sim.bits[i] && !(sim.path[i] > 0)) assert.fail('a path bit without a path');
        if (v === 0 && sim.kind[i] !== INK.none) assert.fail('kind left on an empty cell');
      }
      const hs = Math.min(c.headSize, cols, rows);
      for (const w of sim.walkers) if (w.x < 0 || w.y < 0 || w.x + hs > cols || w.y + hs > rows) assert.fail('a runner left the grid');
      ok(sim.walkers.length === c.heads, 'runner count');
      compose(sim, paletteAt(c, f / FPS), c, cells, paths);
      for (let o = 0; o < cells.length; o += 4) {
        const size = cells[o + 3] & 127;
        if (c.shape === 'tile' && size !== 127) assert.fail('a tile is not full size');
        if (paths[o + 3] && c.lines <= 0) assert.fail('a path line with lines off');
      }
    }
  }
}

// Same seed, same run; another seed, another run.
const base = presetConfig('circuit');
const {cols, rows} = gridDims(base.cells, aspectOf(base));
const a = runTo(base, cols, rows, 90), b = runTo(base, cols, rows, 90), c2 = runTo({...base, seed: base.seed + 1}, cols, rows, 90);
ok(Buffer.compare(Buffer.from(a.ink.buffer), Buffer.from(b.ink.buffer)) === 0 && Buffer.compare(Buffer.from(a.bits), Buffer.from(b.bits)) === 0, 'a seed repeats exactly');
ok(Buffer.compare(Buffer.from(a.ink.buffer), Buffer.from(c2.ink.buffer)) !== 0, 'another seed differs');

// Changing the sparks (or the noise or the stars) leaves where the runners go alone.
const moved = runTo(cleanConfig({...base, sparks: 3, noise: 0.4, stars: 20, grain: 0.5}), cols, rows, 90);
ok(JSON.stringify(moved.walkers.map(w => [w.x, w.y])) === JSON.stringify(a.walkers.map(w => [w.x, w.y])), 'runner paths are their own stream');

// Live changes: more and fewer runners without starting over.
const live = runTo(base, cols, rows, 10);
live.setConfig(cleanConfig({...base, heads: 30})); live.step();
ok(live.walkers.length === 30, 'runners added live');
live.setConfig(cleanConfig({...base, heads: 2})); live.step();
ok(live.walkers.length === 2, 'runners dropped live');

// The palette switches every flipEvery seconds, and back.
const flip = cleanConfig({...base, flipEvery: 4});
ok(paletteAt(flip, 3.9).bg.join() === paletteAt(flip, 0).bg.join(), 'first palette before the switch');
ok(paletteAt(flip, 4).bg.join() !== paletteAt(flip, 0).bg.join(), 'second palette after it');
ok(paletteAt(flip, 8.1).bg.join() === paletteAt(flip, 0).bg.join(), 'and back');
ok(paletteAt(cleanConfig({...base, flipEvery: 0}), 100).bg.join() === paletteAt(base, 0).bg.join(), 'no switch when off');

// A plain list of colors maps onto the roles and the line colors, and back.
const list = colorList(base.colors, base.paths);
const back = colorsFromList(list);
ok(ROLE_KEYS.every(k => back.colors[k] === base.colors[k]) && back.paths.join() === base.paths.join(), 'color list round trip');
ok(colorsFromList(['#000', '#fff']).colors.head === '#ffffff', 'short lists repeat');

// SVG: well formed, no NaN, both looks.
for (const id of ['circuit', 'flag', 'phosphor', 'paper']) {
  const cfg = presetConfig(id), d = gridDims(cfg.cells, aspectOf(cfg));
  const sim = runTo(cfg, d.cols, d.rows, 45);
  const svg = svgFrame(sim, paletteAt(cfg, 1.5), cfg, 1080, 1920);
  ok(svg.startsWith('<svg') && svg.endsWith('</svg>') && !/NaN|undefined/.test(svg), `svg sound (${id})`);
}

// Speed: a step of the biggest preset grid stays well under a frame.
const big = runTo(base, cols, rows, 30), t0 = performance.now();
for (let i = 0; i < 60; i++) big.step();
const ms = (performance.now() - t0) / 60;
ok(ms < 8, `a step takes ${ms.toFixed(2)} ms`);
console.log(`ok: ${checks} checks, ${frames} frames across ${cfgs.length} configs and 3 frame shapes, ${ms.toFixed(2)} ms a step at ${cols} × ${rows}`);
