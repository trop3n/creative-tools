// Node checks of GLYF's Patterns (engine/layouts.js): every layout runs at its defaults
// and at each setting's ends, in square, wide and tall frames, with finite marks that stay
// on the canvas, the same marks for the same seed, and SVG with one mark per glyph copy.
import {LAYOUTS, MAX_MARKS, compose, patternSVG, layoutDefaults, cleanParams, assign, markMatrix} from '../src/engine/layouts.js';
import {seedLib} from '../src/engine/shapes.js';

let fails = 0;
const fail = (...m) => { fails++; console.log('FAIL', ...m); };
const lib = seedLib().shapes, byName = n => lib.find(s => s.name === n);
const RATIOS = [1, 16 / 9, 9 / 16];

for (const l of LAYOUTS) {
  const d = layoutDefaults(l), variants = [[d, 1], [d, 16 / 9], [d, 9 / 16]];
  for (const q of l.params) {
    if (q.options) q.options.forEach(o => variants.push([{...d, [q.key]: o.v}, 1]));
    else variants.push([{...d, [q.key]: q.min}, 1], [{...d, [q.key]: q.max}, 1]);
  }
  let total = 0, slowest = 0;
  for (const [p, ratio] of variants) {
    const tag = `${l.id} ${ratio.toFixed(2)} ${JSON.stringify(p)}`;
    let res;
    const t0 = performance.now();
    try { res = compose(l.id, p, ratio, 0.06); } catch (e) { fail(tag, e.message); continue; }
    const ms = performance.now() - t0;
    slowest = Math.max(slowest, ms);
    if (ms > 600) fail(tag, `slow: ${ms.toFixed(0)} ms`);
    const {marks, W, H} = res;
    if (marks.length > MAX_MARKS) fail(tag, 'too many marks', marks.length);
    if (p === d && !marks.length) fail(tag, 'no marks at the defaults');
    const pad = 0.12 * 1000;
    for (const m of marks) {
      const M = markMatrix(m);
      if (!M.every(Number.isFinite) || !Number.isFinite(m.x) || !Number.isFinite(m.y)) { fail(tag, 'non-finite mark', JSON.stringify(m)); break; }
      if (!m.m && !(m.s > 0)) { fail(tag, 'mark with no size', JSON.stringify(m)); break; }
      if (m.x < -pad || m.y < -pad || m.x > W + pad || m.y > H + pad) { fail(tag, 'mark far off the canvas', m.x.toFixed(0), m.y.toFixed(0)); break; }
      if (!(m.v >= -1e-9 && m.v <= 1 + 1e-9)) { fail(tag, 'field value outside 0..1', m.v); break; }
    }
    for (const ln of res.lines) if (!ln.pts.every(q => q.every(Number.isFinite)) || !(ln.w > 0)) { fail(tag, 'bad line'); break; }
    total += marks.length;
  }
  // The same settings give the same marks; another seed gives others.
  const a = JSON.stringify(compose(l.id, d, 1, 0.06).marks), b = JSON.stringify(compose(l.id, d, 1, 0.06).marks);
  if (a !== b) fail(l.id, 'not repeatable');
  // (Some layouts only use the seed once a random setting is up.)
  const rand = {rings: {jitter: 0.5}, sunflower: {jitter: 0.5}, burst: {ragged: 0.5}, iso: {flip: 0.5}}[l.id] || {};
  const s0 = JSON.stringify(compose(l.id, {...d, ...rand}, 1, 0.06).marks), s1 = JSON.stringify(compose(l.id, {...d, ...rand, seed: d.seed + 1}, 1, 0.06).marks);
  if (s0 === s1) fail(l.id, 'the seed changes nothing');
  // SVG: one <use> per mark, the glyphs once; the Figma copy has no <use> and no currentColor.
  const res = compose(l.id, d, 1, 0.06), glyphs = l.glyphs.map(byName);
  if (glyphs.some(g => !g)) fail(l.id, 'a default glyph is not in the starting library', l.glyphs.join());
  const svg = patternSVG(res, {glyphs: glyphs.filter(Boolean), ink: '#112233', paper: '#eeeeee', outW: 800, outH: 800});
  const uses = (svg.match(/<use /g) || []).length;
  if (uses !== res.marks.length) fail(l.id, 'svg marks', uses, 'for', res.marks.length);
  const flat = patternSVG(res, {glyphs: glyphs.filter(Boolean), ink: '#112233', paper: '#eeeeee', palette: ['#ff0000', '#00ff00'], inline: true});
  if (/<use|currentColor/.test(flat)) fail(l.id, 'the Figma copy still has <use> or currentColor');
  if (!/^<svg [^>]*viewBox="0 0 \d+ \d+"/.test(svg)) fail(l.id, 'no viewBox');
  console.log(`${l.id.padEnd(10)} ${String(variants.length).padStart(2)} variants, ${String(total).padStart(6)} marks, slowest ${slowest.toFixed(0)} ms`);
}

// Settings from outside are cleaned: unknown keys dropped, numbers kept in range, bad options ignored.
const f = LAYOUTS[0], q = f.params.find(x => !x.options), clean = cleanParams(f, {[q.key]: q.max * 10, bogus: 1, pick: 'nope', cpick: 'random'});
if (clean[q.key] !== q.max || 'bogus' in clean || clean.pick !== f.pick || clean.cpick !== 'random') fail('cleanParams', JSON.stringify(clean));
// Picks: by field spans every glyph in order; random and in turn stay in range.
const ms = Array.from({length: 100}, (_, i) => ({v: i / 99, i}));
const byField = assign(ms, 4, 'field', 1);
if (byField[0] !== 0 || byField[99] !== 3 || [...byField].some((g, i) => i && g < byField[i - 1])) fail('assign by field');
if ([...assign(ms, 3, 'random', 5)].some(g => g > 2) || assign(ms, 3, 'turn', 5)[4] !== 1) fail('assign random / in turn');
const ids = LAYOUTS.map(l => l.id);
if (new Set(ids).size !== ids.length) fail('duplicate layout ids');
for (const l of LAYOUTS) for (const p of l.params) if (p.label.length > 9) fail(l.id, `label "${p.label}" is too long for the inspector`);
void RATIOS;
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
