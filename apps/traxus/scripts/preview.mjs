// Writes the launcher's preview card from the engine: a 400 × 240 SVG tiling of a starter.
//   node scripts/preview.mjs [starter] [across] [out]
import fs from 'node:fs';
import {tilingSVG} from '@studio/core/tiling';
import {starterConfig, cleanConfig} from '../src/engine/config.js';
import {planFrame, linePx} from '../src/engine/draw.js';

const [id = 'navy-gold', across = '5', out = '../launcher/src/previews/traxus.svg'] = process.argv.slice(2);
const cfg = cleanConfig({...starterConfig(id), aspect: 'custom', customW: 400, customH: 240, across: +across, lineWidth: 5});
const plan = planFrame(cfg, 0, 400, 240);
const svg = tilingSVG(plan, {
  tile: plan.tile, w: 400, h: 240, palette: cfg.palette, paper: cfg.paper, transparent: false,
  lineWidth: linePx(cfg, 400, 240), lineColor: cfg.lineColor, title: 'TRAXUS',
});
fs.writeFileSync(out, svg.replace(/ width="400" height="240"/, ''));
console.log('wrote', out, fs.statSync(out).size, 'bytes,', plan.tiles.length, 'tiles');
