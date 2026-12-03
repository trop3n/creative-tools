// Run with `npm test -w @studio/traxus`.
// Node checks of TRAXUS's own logic (the tiling and kaleidoscope engines have their tests in
// @studio/core): settings clean up and clamp, links, project files, saved SVGs and recipe
// steps round-trip, the starters tile cleanly, and every motion loops seamlessly.
import assert from 'node:assert/strict';
import {checkTile, neighborColorCounts, tilingSVG, symmetry} from '@studio/core/tiling';
import {renderKaleidoCPU, GROUPS} from '@studio/core/kaleido';
import {
  DEFAULTS, KDEFAULTS, STARTERS, MAX_COLORS, MAX_DETAILS, GROUP_IDS, cleanConfig, cleanKaleido, cleanState, stateFile, readProject,
  encodeLink, decodeLink, linkCodeOf, svgMeta, readSvgMeta, recipeSettings, fromRecipe, starterConfig, defaultConfig, outSize,
} from '../src/engine/config.js';
import {frameAt, morphTarget, tilesMoves} from '../src/engine/motion.js';
import {kaleidoParams, kaleidoMoves} from '../src/engine/kaleido-motion.js';
import {planFrame} from '../src/engine/draw.js';
import {BUILTIN_GLYPHS, glyphSets, glyphOptions} from '../src/engine/glyph-set.js';

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const same = (a, b, msg) => { checks++; assert.deepEqual(a, b, msg); };
const json = v => JSON.stringify(v);

/* ---------- glyph sets: the stand-ins stay drawable after GLYF's set arrives ---------- */
{
  const none = glyphSets([]);
  ok(none.pick === BUILTIN_GLYPHS && none.draw === BUILTIN_GLYPHS, 'without GLYF the stand-ins fill the picker and are drawable');
  same(glyphSets(null), none, 'no shared set is an empty one');
  const shared = [{id: 'g1', name: 'Arc', svg: '<path d="M0 0"/>'}, {id: 'traxus-dot', name: 'GLYF dot', svg: '<circle r="1"/>'}];
  const sets = glyphSets(shared);
  ok(sets.pick === shared, "with GLYF's set the pickers offer only GLYF's glyphs");
  ok(sets.draw.length === shared.length + BUILTIN_GLYPHS.length - 1 && sets.draw.slice(0, 2).every((g, i) => g === shared[i]), "every stand-in stays drawable, GLYF's first");
  ok(sets.draw.filter(g => g.id === 'traxus-dot').length === 1 && sets.draw.find(g => g.id === 'traxus-dot').name === 'GLYF dot', "GLYF's glyph wins over a stand-in with its id");
  ok(sets.draw.some(g => g.id === 'traxus-star'), 'a detail on the star keeps a glyph to draw (stage, PNG and SVG alike)');
  same(glyphOptions(sets.pick, sets.draw, 'g1'), [{value: 'g1', label: 'Arc'}, {value: 'traxus-dot', label: 'GLYF dot'}], "a detail on one of GLYF's glyphs gets GLYF's set");
  same(glyphOptions(sets.pick, sets.draw, 'traxus-star').at(-1), {value: 'traxus-star', label: 'Star (stand-in)'}, 'a detail left on a stand-in shows it in its picker');
  same(glyphOptions(sets.pick, sets.draw, 'gone').at(-1), {value: 'gone', label: 'Missing glyph'}, 'a glyph removed from GLYF shows as missing');
  ok(glyphOptions(none.pick, none.draw, 'traxus-star').length === BUILTIN_GLYPHS.length, 'without GLYF a stand-in is simply in the set');
}

/* ---------- settings: garbage falls back, ranges hold, cleaning is idempotent ---------- */
same(cleanConfig({}).palette, DEFAULTS.palette, 'empty config takes the default palette');
ok(json(cleanConfig(null)) === json(cleanConfig({})), 'null config is the empty config');
const junk = cleanConfig({
  tile: {sym: 'nope', edges: 'x'}, points: 99, bend: -3, seed: 'q', color: 'plaid', colors: 40, palette: ['red', '#ABC', 7, '#00304e', '#1', '#123456', '#aaaaaa', '#bbbbbb', '#cccccc', '#dddddd', '#eeeeee'],
  paper: 'blue', lineWidth: 400, across: 0, angle: 999, shift: [NaN, 1e9], aspect: '7:3', long: 333, motion: 'wobble', drift: 9, along: 'sideways', spin: 'yes', loop: 0.1,
  details: [{gid: 'g', x: 9, y: -9, s: 0, r: 720, color: 99}, {gid: ''}, null, ...Array.from({length: 10}, () => ({gid: 'h'}))],
});
ok(junk.points === 4 && junk.bend === 0 && junk.seed === DEFAULTS.seed && junk.color === DEFAULTS.color && junk.colors === 6, 'shape and color clamp');
ok(junk.palette.length === MAX_COLORS && junk.palette[0] === '#aabbcc' && junk.palette.every(c => /^#[0-9a-f]{6}$/.test(c)), 'palette cleans to 8 hex colors');
ok(junk.paper === DEFAULTS.paper && junk.lineWidth === 24 && junk.across === 2 && junk.angle === 180, 'fill and layout clamp');
same(junk.shift, [0, 1e4], 'shift clamps');
ok(junk.aspect === DEFAULTS.aspect && junk.long === DEFAULTS.long && junk.motion === 'none' && junk.drift === 4 && junk.along === 'first' && junk.spin === false && junk.loop === 2, 'frame and motion clamp');
ok(junk.details.length === MAX_DETAILS, 'details stop at six');
same(junk.details[0], {gid: 'g', x: 1, y: -1, s: 0.05, r: 180, color: 'lines'}, 'a detail clamps');
ok(checkTile(junk.tile).ok && symmetry(junk.tile.sym).id === 'hex-c3', 'a broken tile becomes a generated one');
const kjunk = cleanKaleido({group: 'p7', cell: 9, angle: -999, aspect: 0, skew: 4, sx: -1, sy: 2, size: 0, sangle: 1e6, drift: -2, along: 'x', spin: 1, wander: 3, loop: 99, sample: 'cat', frame: 'nope', long: 1, loops: 9, matchVideo: 'y'});
ok(kjunk.group === KDEFAULTS.group && kjunk.cell === 1 && kjunk.angle === -180 && kjunk.aspect === 0.4 && kjunk.skew === 0.5, 'kaleidoscope repeat clamps');
ok(kjunk.sx === 0 && kjunk.sy === 1 && kjunk.size === 0.05 && kjunk.sangle === 180, 'kaleidoscope sampled cell clamps');
ok(kjunk.drift === 0 && kjunk.along === 'first' && kjunk.spin === false && kjunk.wander === 1 && kjunk.loop === 30 && kjunk.loops === 4 && kjunk.matchVideo === true, 'kaleidoscope motion clamps');
ok(kjunk.sample === KDEFAULTS.sample && kjunk.frame === KDEFAULTS.frame && kjunk.long === KDEFAULTS.long, 'kaleidoscope frame clamps');
ok(GROUP_IDS.length === 17 && GROUP_IDS.every(id => GROUPS.some(g => g.id === id)) && GROUPS.length === 17, 'the 17 wallpaper groups match the engine');
ok(cleanState({view: 'other'}).view === 'tiles' && cleanState({view: 'kaleido'}).view === 'kaleido', 'the view cleans');
const configs = [...STARTERS.map(s => starterConfig(s.id)), junk, defaultConfig()];
for (const c of configs) ok(json(cleanConfig(c)) === json(c), 'cleanConfig is idempotent');
ok(json(cleanKaleido(kjunk)) === json(kjunk), 'cleanKaleido is idempotent');

/* ---------- sizes ---------- */
same(outSize({aspect: 'led', long: 1080}), [3072, 1408], 'LED wall is 3072 × 1408');
same(outSize({aspect: '16:9', long: 2048}), [2048, 1152], '16:9 at 2048');
same(outSize({aspect: '9:16', long: 1080}), [608, 1080], '9:16 at 1080');
same(outSize({aspect: 'custom', customW: 1000, customH: 500, long: 4096}), [1000, 500], 'custom size');

/* ---------- starters: eight, every family, each tiles cleanly ---------- */
ok(STARTERS.length === 8, 'eight starters');
const families = new Set(STARTERS.map(s => symmetry(s.sym).family));
ok(families.size === 7, `starters cover all seven families (${[...families].join(', ')})`);
const BRAND = ['#00304e', '#242222', '#dfdfdf', '#505050', '#4c3046', '#c99530', '#90a344', '#ffffff'];
for (const s of STARTERS) {
  const c = starterConfig(s.id);
  ok(c.tile.sym === s.sym && checkTile(c.tile).ok, `starter ${s.id} tiles cleanly`);
  ok([...c.palette, c.paper, c.lineColor].every(col => BRAND.includes(col)), `starter ${s.id} uses brand colors`);
  if (c.color === 'neighbors') ok(neighborColorCounts(c.tile.sym).includes(c.colors), `starter ${s.id} has a valid color count`);
  if (c.motion === 'morph') ok(checkTile(morphTarget(c)).ok, `starter ${s.id} morphs to a clean tile`);
  const plan = planFrame(c, 0, 1920, 1080);
  ok(plan.tiles.length > 10 && !plan.clipped, `starter ${s.id} fills the frame (${plan.tiles.length} tiles)`);
}

/* ---------- links, project files, saved SVGs and recipe steps round-trip ---------- */
const st = cleanState({
  view: 'kaleido',
  tiles: {...starterConfig('tide'), shift: [0.25, -1.5], angle: 30, details: [{gid: 'glyf-1', x: 0.1, y: -0.2, s: 0.4, r: 45, color: 2}], spin: true, drift: 2, along: 'both'},
  kaleido: {group: 'p4g', cell: 0.2, sx: 0.3, sy: 0.6, size: 0.5, wander: 0.5, drift: 1, along: 'second', spin: true},
});
const code = await encodeLink(st);
ok(/^[zj][A-Za-z0-9_-]+$/.test(code), 'a link code is URL-safe');
same(await decodeLink(code), st, 'a link round-trips');
ok(linkCodeOf('#c=' + code) === code && linkCodeOf('#x=1&c=' + code) === code && linkCodeOf('#pattern=abc') === null, 'the link code is found in the hash');
await assert.rejects(() => decodeLink('zNOPE!'), 'a damaged link throws');
checks++;
same(readProject(JSON.parse(JSON.stringify(stateFile(st)))), st, 'a project file round-trips');
ok(readProject({app: 'spht'}) === null && readProject(null) === null, 'other files are not projects');
const svgCfg = st.tiles, svgPlan = planFrame(svgCfg, 0, 640, 360);
const svg = tilingSVG(svgPlan, {tile: svgPlan.tile, w: 640, h: 360, palette: svgCfg.palette, paper: svgCfg.paper, meta: svgMeta(svgCfg), title: 'TRAXUS tiling'});
ok(svg.startsWith('<svg') && svg.trim().endsWith('</svg>') && !/NaN|undefined/.test(svg), 'the SVG is sound');
same(readSvgMeta(svg), cleanConfig(svgCfg), 'a saved SVG carries its settings back');
ok(readSvgMeta('<svg></svg>') === null, 'an SVG without settings opens nothing');
const rs = JSON.parse(JSON.stringify(recipeSettings(st, 3.5)));
same(fromRecipe(rs), {...st, time: 3.5}, 'recipe settings round-trip');
same(fromRecipe(null), {...cleanState({}), time: 0}, 'empty recipe settings are the defaults');

/* ---------- Tiles motion: the frame at the end of the loop is the frame at its start ---------- */
const tileKey = plan => plan.tiles.map(t => t.m.map(v => Math.round(v * 100) / 100).join(',') + '|' + t.c).sort();
const END = 1 - 1e-9;
const tileLoops = [
  ['morph', {motion: 'morph'}],
  ['reveal', {motion: 'reveal'}],
  ['spin', {spin: true}],
  ['drift first', {drift: 1, along: 'first'}],
  ['drift second', {drift: 2, along: 'second'}],
  ['drift both, neighbors', {drift: 1, along: 'both', color: 'neighbors', colors: 3}],
  ['drift, random', {drift: 1, color: 'random'}],
  ['all at once', {motion: 'morph', spin: true, drift: 3, along: 'both'}],
];
let tileFrames = 0;
for (const s of STARTERS) {
  for (const [name, patch] of tileLoops) {
    const c = cleanConfig({...starterConfig(s.id), ...patch});
    ok(tilesMoves(c), `${name} moves`);
    const a = planFrame(c, 0, 960, 540), b = planFrame(c, END, 960, 540);
    tileFrames += 2;
    same(tileKey(b), tileKey(a), `${s.id}: ${name} loops seamlessly`);
    if (patch.motion) {
      const mid = frameAt(c, 0.2);
      ok(json(mid.tile) !== json(c.tile), `${s.id}: ${name} changes the tile mid-loop`);
    }
  }
}
ok(json(frameAt(starterConfig('navy-gold'), 0.37).tile) === json(starterConfig('navy-gold').tile), 'no motion keeps the tile');

/* ---------- Kaleidoscope motion: the picture at the end of the loop is the picture at its start ---------- */
const SW = 48, SH = 32, src = {width: SW, height: SH, data: new Uint8ClampedArray(SW * SH * 4)};
for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
  const o = (y * SW + x) * 4;
  src.data[o] = (x * 255) / SW; src.data[o + 1] = (y * 255) / SH; src.data[o + 2] = ((x ^ y) & 7) * 32; src.data[o + 3] = 255;
}
const maxDiff = (a, b) => { let m = 0; for (let i = 0; i < a.data.length; i++) m = Math.max(m, Math.abs(a.data[i] - b.data[i])); return m; };
const kalLoops = [
  ['drift first', {drift: 2, along: 'first'}],
  ['drift second', {drift: 1, along: 'second'}],
  ['drift both', {drift: 1, along: 'both'}],
  ['spin', {spin: true}],
  ['wander', {wander: 0.8}],
  ['all at once', {drift: 3, along: 'both', spin: true, wander: 0.5}],
];
let kalFrames = 0;
for (const id of GROUP_IDS) {
  for (const [name, patch] of kalLoops) {
    const k = cleanKaleido({group: id, cell: 0.35, angle: 17, aspect: 1.4, skew: 0.3, ...patch});
    ok(kaleidoMoves(k), `${name} moves`);
    const W = 64, H = 36;
    const a = renderKaleidoCPU(src, W, H, kaleidoParams(k, 0, {W, H}), {filter: 'nearest'});
    const b = renderKaleidoCPU(src, W, H, kaleidoParams(k, END, {W, H}), {filter: 'nearest'});
    const m = renderKaleidoCPU(src, W, H, kaleidoParams(k, 0.37, {W, H}), {filter: 'nearest'});
    kalFrames += 3;
    ok(maxDiff(a, b) === 0, `${id}: ${name} loops seamlessly (max difference ${maxDiff(a, b)})`);
    ok(maxDiff(a, m) > 0, `${id}: ${name} changes the picture mid-loop`);
  }
}

console.log(`ok: ${checks} checks; ${STARTERS.length} starters; ${tileFrames} tile frames over ${tileLoops.length} motions; ${kalFrames} kaleidoscope frames over ${GROUP_IDS.length} groups and ${kalLoops.length} motions`);
