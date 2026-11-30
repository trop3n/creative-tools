// Writes the launcher's preview card from the engine: a 400 × 240 SVG frame of a preset.
//   node scripts/preview.mjs [preset] [seconds] [seed]
import fs from 'node:fs';
import {presetConfig, cleanConfig} from '../src/engine/config.js';
import {gridDims, runTo, paletteAt, FPS} from '../src/engine/sim.js';
import {svgFrame} from '../src/engine/svg.js';
const [id = 'circuit', sec = '2.5', seed = '11'] = process.argv.slice(2);
const cfg = cleanConfig({...presetConfig(id), aspect: 'custom', customW: 400, customH: 240, cells: 30, heads: 5, headSize: 2, speed: 8, sparks: 30, spread: 2, noise: 0.12, seed: +seed});
const {cols, rows} = gridDims(cfg.cells, 400 / 240);
const sim = runTo(cfg, cols, rows, Math.round(+sec * FPS));
const out = process.argv[5] || '../launcher/src/previews/spht.svg';
fs.writeFileSync(out, svgFrame(sim, paletteAt(cfg, +sec), cfg, 400, 240).replace(/ width="400" height="240"/, ''));
console.log('wrote', out, fs.statSync(out).size, 'bytes');
