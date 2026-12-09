// Run with `npm test -w @studio/mida`.
// Node checks of MIDA's own logic (the engine's checks are in @studio/core, test/mida.test.js):
// project files, links, saved SVGs and recipe steps round-trip; links and SVGs leave the
// picture out; every starter makes a well-formed SVG and HTML page at the LED wall size; and the
// export sizes hit the suite's frames exactly.
import assert from 'node:assert/strict';
import {
  STARTERS, starterScene, cleanScene, outSize, patternSize, sceneSVG, readSvgMetadata, patternHtml, reactComponent, pictureFromRGBA,
  randomSystem, STAND_IN_GLYPHS, layerMarks, sceneMoves,
} from '@studio/core/mida';
import {stateFile, readProject, encodeLink, decodeLink, linkCodeOf, svgMeta, sceneFromSvgMeta, recipeSettings, fromRecipe, fileStem} from '../src/engine/config.js';

let checks = 0;
const ok = (cond, msg) => { checks++; assert.ok(cond, msg); };
const same = (a, b, msg) => { checks++; assert.deepEqual(a, b, msg); };

const picture = pictureFromRGBA(new Uint8ClampedArray(4 * 40 * 30).map((_, i) => (i * 7) % 256), 40, 30, 'test.png');
const glyphs = Object.fromEntries(STAND_IN_GLYPHS.map(g => [g.id, g]));

/* ---------- project files keep everything; links, SVGs and recipes leave the picture out ---------- */
for (const st of STARTERS) {
  const sc = cleanScene({...starterScene(st.id), picture});
  same(readProject(JSON.parse(JSON.stringify(stateFile(sc)))), sc, `${st.id}: a project file round-trips, picture included`);
  const code = await encodeLink(sc);
  ok(/^[zj][A-Za-z0-9_-]+$/.test(code) && code.length < 2000, `${st.id}: a link code is URL-safe and short (${code.length})`);
  same(await decodeLink(code), {...sc, picture: null}, `${st.id}: a link round-trips without the picture`);
  const svgScene = sceneFromSvgMeta(readSvgMetadata(sceneSVG(sc, {width: 800, height: 450, glyphs, meta: svgMeta(sc)})));
  same(svgScene, {...sc, picture: null}, `${st.id}: a saved SVG reopens without the picture`);
  same(fromRecipe(JSON.parse(JSON.stringify(recipeSettings(sc, 2.5)))), {scene: {...sc, picture: null}, time: 2.5}, `${st.id}: recipe settings round-trip`);
}
ok(linkCodeOf('#c=zAbc_-1') === 'zAbc_-1' && linkCodeOf('#x=1&c=jQ') === 'jQ' && linkCodeOf('#pattern=abc') === null, 'the link code is found in the hash');
await assert.rejects(() => decodeLink('zNOPE!'), 'a damaged link throws');
checks++;
ok(readProject({app: 'traxus', scene: {}}) === null && readProject(null) === null && readProject({app: 'mida'}) === null, 'other files are not projects');
ok(sceneFromSvgMeta({app: 'glyf', scene: {}}) === null && sceneFromSvgMeta(null) === null, 'other SVGs are not MIDA systems');
same(fromRecipe(null).scene, cleanScene({}), 'empty recipe settings are the defaults');
ok(fileStem('gold-dust', 2147) === 'mida-gold-dust-2147' && fileStem('', 5) === 'mida-system-5', 'file names');

/* ---------- export sizes hit the suite's frames ---------- */
same(outSize(cleanScene({frame: 'led'})), [3072, 1408], 'LED wall');
same(outSize(cleanScene({frame: 'custom', customW: 1000, customH: 500})), [1000, 500], 'Custom size');
same(outSize(cleanScene({frame: '16:9', long: 4096})), [4096, 2304], '16:9 at 4096');
same(outSize(cleanScene({frame: '9:16', long: 1080})), [608, 1080], '9:16 at 1080 (even sides)');

/* ---------- every starter: SVG and HTML at the LED wall ---------- */
const runtime = '/* runtime */';
for (const st of STARTERS) {
  const sc = starterScene(st.id, {frame: 'led'}), [w, h] = outSize(sc), [W, H] = patternSize(sc);
  const svg = sceneSVG(sc, {width: w, height: h, glyphs, meta: svgMeta(sc)});
  ok(svg.includes(`width="3072" height="1408"`) && svg.endsWith('</svg>'), `${st.id}: SVG at the LED wall size`);
  ok(svg.length < 6e6, `${st.id}: the SVG stays a sensible size (${(svg.length / 1e6).toFixed(2)} MB)`);
  const marks = sc.layers.reduce((a, l) => a + layerMarks(l, sc, {W, H, t: 0, pointer: null, picture: null}).length, 0);
  ok(marks > 500, `${st.id}: draws (${marks} marks)`);
  const html = patternHtml(sc, {runtime, font: 'data:font/woff2;base64,AA', glyphs});
  ok(html.startsWith('<!doctype html>') && html.includes(runtime) && html.endsWith('</html>'), `${st.id}: the HTML page`);
  ok(reactComponent(html, sc).includes('export default function MidaPattern()'), `${st.id}: the React component`);
}
ok(STARTERS.filter(s => sceneMoves(starterScene(s.id))).length >= 5, 'most starters move');

/* ---------- new systems make valid scenes and links ---------- */
for (let k = 1; k <= 50; k++) {
  const sc = cleanScene(randomSystem(k * 101, {glyphIds: STAND_IN_GLYPHS.map(g => g.id)}));
  same(await decodeLink(await encodeLink(sc)), sc, `system ${k}: link round-trip`);
}

console.log(`MIDA sanity: ${checks} checks passed`);
