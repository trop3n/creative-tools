// Writes the launcher's preview card from the engine: a 400 × 240 SVG of a starter.
//   node scripts/preview.mjs [starter] [units] [out]
import fs from 'node:fs';
import {starterScene, sceneSVG, STAND_IN_GLYPHS} from '@studio/core/mida';

const [id = 'gold-dust', units = '420', out = '../launcher/src/previews/mida.svg'] = process.argv.slice(2);
const sc = starterScene(id, {frame: 'custom', customW: 400, customH: 240, units: Number(units)});
const glyphs = Object.fromEntries(STAND_IN_GLYPHS.map(g => [g.id, g]));
const svg = sceneSVG(sc, {width: 400, height: 240, glyphs, title: 'MIDA'});
fs.writeFileSync(out, svg.replace(/ width="400" height="240"/, '').replace(/ data-layer="[^"]*"/g, ''));
console.log('wrote', out, fs.statSync(out).size, 'bytes');
