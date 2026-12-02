import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  SYMMETRIES, SYMMETRY, FAMILIES, symmetry, generateTile, plainTile, checkTile, tilePolygon, tileCurves, tileHandles,
  movePoint, addPoint, removePoint, morphTiles, revealTile, varyTile, cleanTile, analyze, facing, planTiling,
  neighborColorCounts, colorPeriod, driftShift, tilingSVG, singleTileSVG, tileBox, mul, apply, inside, IDENTITY,
} from '../src/tiling/index.js';

const near = (a, b, eps = 1e-7) => Math.abs(a - b) <= eps;
const keyOf = m => m.map(v => (v + 1e-7).toFixed(3)).join(',');

/** Rasterize every copy in a frame and count how many cover each sample point. */
function coverage(tile, {w = 400, h = 300, across = 5, angle = 0, step = 3.1} = {}) {
  const plan = planTiling({tile, w, h, across, angle});
  const poly = tilePolygon(tile, 10);
  const polys = plan.tiles.map(t => poly.map(([x, y]) => apply(t.m, x, y)));
  const boxes = polys.map(p => [Math.min(...p.map(v => v[0])), Math.min(...p.map(v => v[1])), Math.max(...p.map(v => v[0])), Math.max(...p.map(v => v[1]))]);
  let bad = 0, total = 0;
  for (let x = 0.5; x < w; x += step) for (let y = 0.7; y < h; y += step) {
    total++;
    let n = 0;
    for (let i = 0; i < polys.length; i++) {
      const b = boxes[i];
      if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) continue;
      if (inside(polys[i], x, y)) n++;
    }
    if (n !== 1) bad++;
  }
  return {bad, total, tiles: plan.tiles.length};
}

test('16 symmetries in 7 families, each family used', () => {
  assert.equal(SYMMETRIES.length, 16);
  for (const [id] of FAMILIES) assert.ok(SYMMETRIES.some(s => s.family === id), `family ${id}`);
  assert.equal(new Set(SYMMETRIES.map(s => s.id)).size, 16);
});

test('edge rules are consistent: equal lengths, mutual partners, g_i · g_j = identity', () => {
  for (const s of SYMMETRIES) {
    s.edges.forEach((e, i) => {
      const j = e.p, len = k => Math.hypot(s.verts[(k + 1) % s.n][0] - s.verts[k][0], s.verts[(k + 1) % s.n][1] - s.verts[k][1]);
      assert.ok(near(len(i), len(j)), `${s.id} edge ${i}`);
      assert.equal(s.edges[j].p, i, `${s.id} mutual ${i}`);
      assert.equal(s.edges[j].f, e.f, `${s.id} flip ${i}`);
      const id = mul(s.gens[i], s.gens[j]);
      id.forEach((v, k) => assert.ok(near(v, IDENTITY[k], 1e-9), `${s.id} g${i}g${j}`));
    });
    assert.ok(s.area > 0, `${s.id} runs clockwise on screen`);
  }
});

test('each symmetry faces the declared number of ways, with or without flips', () => {
  const want = {1: [1, false], 2: [2, false], '2f': [2, true], 3: [3, false], 4: [4, false], '4f': [4, true], 6: [6, false]};
  for (const s of SYMMETRIES) {
    const f = facing(s.id), [ways, flips] = want[s.family];
    assert.equal(f.ways, ways, `${s.id} ways`);
    assert.equal(f.flips, flips, `${s.id} flips`);
    const an = analyze(s.id);
    assert.ok(Math.abs(an.cross) > 1e-6, `${s.id} lattice`);
    assert.ok(near(Math.abs(an.cross), s.area * ways, 1e-6), `${s.id}: cell area = tile area × ways`);
  }
});

test('generated tiles are valid and deterministic', () => {
  for (const s of SYMMETRIES) for (const seed of [1, 2, 3, 4, 5]) {
    const t = generateTile(s.id, {seed, points: 1 + (seed % 4), amount: 0.8, smooth: seed % 2 === 1});
    assert.ok(checkTile(t).ok, `${s.id} seed ${seed}`);
    assert.deepEqual(generateTile(s.id, {seed, points: 1 + (seed % 4), amount: 0.8, smooth: seed % 2 === 1}), t);
    assert.ok(t.edges.some(e => e.length), `${s.id} bends`);
  }
});

test('bent tiles cover the frame exactly once, every symmetry, smooth and straight', () => {
  for (const s of SYMMETRIES) for (const [seed, smooth] of [[11, true], [12, false]]) {
    const tile = generateTile(s.id, {seed, points: 3, amount: 0.9, smooth});
    const {bad, total, tiles} = coverage(tile, {angle: seed * 7});
    assert.ok(tiles > 10, `${s.id} tiles`);
    assert.ok(bad <= 2, `${s.id} ${smooth ? 'smooth' : 'straight'}: ${bad} of ${total} points not covered exactly once`);
  }
});

test("each edge matches its neighbor's partner edge exactly", () => {
  for (const s of SYMMETRIES) {
    const tile = generateTile(s.id, {seed: 21, points: 3, amount: 0.8});
    const curves = tileCurves(tile);
    s.edges.forEach((e, i) => {
      const g = s.gens[i], mine = curves[i].flat(), theirs = curves[e.p].map(p => p.map(q => apply(g, q[0], q[1])));
      const other = (e.f ? theirs : theirs.slice().reverse().map(p => p.slice().reverse())).flat();
      assert.equal(mine.length, other.length);
      mine.forEach((q, k) => assert.ok(near(q[0], other[k][0], 1e-9) && near(q[1], other[k][1], 1e-9), `${s.id} edge ${i} point ${k}`));
    });
  }
});

test('a tile that crosses itself is caught', () => {
  const t = plainTile('sq-t');
  t.edges[0] = [[0.5, 0.8]];    // top edge pushed down past...
  t.edges[1] = [[0.5, 0.8]];    // ...the right edge pushed in: they cross
  const r = checkTile(t);
  assert.equal(r.ok, false);
  assert.ok(r.crossings.length > 0);
  assert.ok(checkTile(plainTile('hex-c3')).ok);
});

test('editing: moving a copy moves its master, adding lands at the click, removing', () => {
  for (const s of SYMMETRIES) {
    let tile = generateTile(s.id, {seed: 5, points: 2, amount: 0.4});
    const hs = tileHandles(tile);
    for (const h of hs) {
      const x = h.x + 0.01, y = h.y - 0.008;
      const next = movePoint(tile, h, x, y);
      const again = tileHandles(next).find(q => q.i === h.i && q.m === h.m && q.k === h.k && (q.half || 0) === (h.half || 0));
      assert.ok(again && near(again.x, x, 1e-9) && near(again.y, y, 1e-9), `${s.id} handle on edge ${h.i}`);
    }
    // Add a point on each edge's midpoint area and check it appears where clicked.
    for (let i = 0; i < s.n; i++) {
      // Click the middle of the edge's first piece (never the fixed midpoint of a turning edge).
      const q = tileCurves(tile)[i][0], p = [0, 1].map(a => (q[0][a] + 3 * q[1][a] + 3 * q[2][a] + q[3][a]) / 8);
      const r = addPoint(tile, p[0] + 0.001, p[1] + 0.001, 0.2);
      if (!r) continue;
      const hit = tileHandles(r.tile).find(q => q.i === r.handle.i && q.m === r.handle.m && q.k === r.handle.k && (q.half || 0) === (r.handle.half || 0));
      assert.ok(hit && near(hit.x, p[0] + 0.001, 1e-9) && near(hit.y, p[1] + 0.001, 1e-9), `${s.id} add on edge ${i}`);
      const back = removePoint(r.tile, r.handle);
      assert.deepEqual(back.edges, tile.edges, `${s.id} remove after add`);
    }
  }
});

test('morph and reveal: exact ends, in-betweens still tile', () => {
  const a = generateTile('hex-c3', {seed: 1, points: 2}), b = generateTile('hex-c3', {seed: 2, points: 2});
  assert.deepEqual(morphTiles(a, b, 0).edges, a.edges);
  morphTiles(a, b, 1).edges.forEach((e, m) => e.forEach((p, k) => assert.ok(near(p[0], b.edges[m][k][0]) && near(p[1], b.edges[m][k][1]))));
  const mid = morphTiles(a, b, 0.5);
  if (checkTile(mid).ok) assert.ok(coverage(mid).bad <= 2);
  // Different point counts: resampled, still a tile of the same symmetry.
  const c = generateTile('hex-c3', {seed: 3, points: 4});
  const mix = morphTiles(a, c, 0.3);
  assert.equal(mix.sym, 'hex-c3');
  assert.ok(checkTile(revealTile(a, 0)).ok);
  assert.ok(revealTile(a, 0).edges.every(e => e.every(p => p[1] === 0)));
  const v = varyTile(a, {seed: 9});
  assert.ok(checkTile(v).ok);
  assert.notDeepEqual(v.edges, a.edges);
});

test('neighbor colorings: no two tiles that share an edge match', () => {
  for (const s of SYMMETRIES) {
    const counts = neighborColorCounts(s.id);
    assert.ok(counts.length && counts[0] <= 4, `${s.id} has a coloring with 4 or fewer colors`);
    const tile = generateTile(s.id, {seed: 3});
    for (const K of counts.slice(0, 2)) {
      const plan = planTiling({tile, w: 500, h: 400, across: 5, coloring: {mode: 'neighbors', count: K}, paletteSize: 6});
      const byPos = new Map(plan.tiles.map(t => [keyOf(t.m), t]));
      let checked = 0;
      for (const t of plan.tiles) for (const g of s.gens) {
        const nb = byPos.get(keyOf(mul(t.m, g)));
        if (!nb) continue;
        checked++;
        assert.notEqual(t.c, nb.c, `${s.id} K=${K}`);
      }
      assert.ok(checked > 20);
      assert.ok(new Set(plan.tiles.map(t => t.c)).size <= K);
    }
  }
  assert.equal(neighborColorCounts('sq-t')[0], 2);
  assert.equal(neighborColorCounts('hex-t')[0], 3);
});

test('drift by the color period loops seamlessly', () => {
  for (const id of ['sq-t', 'hex-c3', 'sq-cg', 'tri-c6']) for (const coloring of [{mode: 'orient'}, {mode: 'neighbors', count: 3}, {mode: 'random', seed: 4}]) {
    const tile = generateTile(id, {seed: 8});
    const p = colorPeriod(id, coloring, 5);
    const sig = shift => {
      const plan = planTiling({tile, w: 300, h: 200, across: 4, shift, coloring, paletteSize: 5});
      return new Set(plan.tiles.filter(t => t.m[4] > 0.37 && t.m[4] < 300.37 && t.m[5] > 0.37 && t.m[5] < 200.37).map(t => `${keyOf(t.m)},${t.c}`));
    };
    for (const along of ['first', 'second']) {
      const a = sig(driftShift(id, 0, p, along)), b = sig(driftShift(id, 1, p, along));
      assert.deepEqual([...b].sort(), [...a].sort(), `${id} ${coloring.mode} ${along}`);
    }
  }
});

test('frames fill at the LED wall size and with a turn', () => {
  const tile = generateTile('tri-c6', {seed: 2});
  const plan = planTiling({tile, w: 3072, h: 1408, across: 12, angle: 30});
  assert.ok(plan.tiles.length > 100 && !plan.clipped);
  assert.ok(coverage(tile, {w: 600, h: 275, across: 12, angle: 30, step: 4}).bad <= 2);
});

test('SVG: one use per copy, lines on top, inline has no <use> or currentColor', () => {
  const tile = generateTile('sq-c4', {seed: 4});
  const plan = planTiling({tile, w: 400, h: 300, across: 4, coloring: {mode: 'orient'}, paletteSize: 4});
  const glyphs = [{svg: '<circle cx="50" cy="50" r="40" fill="currentColor"/><mask id="m"><rect width="100" height="100" fill="white"/></mask>'}];
  const details = [{g: 0, x: 0.5, y: 0.5, s: 0.3, r: 10, color: 'paper'}];
  const svg = tilingSVG(plan, {tile, w: 400, h: 300, palette: ['#00304e', '#c99530', '#90a344', '#4c3046'], lineWidth: 3, details, glyphs, meta: '{"v":1}'});
  assert.equal((svg.match(/<use [^>]*#txt"/g) || []).length, plan.tiles.length * 2);
  assert.ok(svg.indexOf('id="lines"') > svg.indexOf('id="detail"'));
  assert.ok(svg.includes('<metadata id="traxus">{&quot;v&quot;:1}</metadata>'));
  const flat = tilingSVG(plan, {tile, w: 400, h: 300, palette: ['#00304e'], lineWidth: 3, details, glyphs, inline: true});
  assert.ok(!flat.includes('<use') && !flat.includes('currentColor'));
  assert.equal(new Set(flat.match(/id="[^"]+"/g)).size, (flat.match(/id="[^"]+"/g) || []).length, 'ids stay unique');
  const one = singleTileSVG(tile, {box: tileBox(tile), size: 512});
  assert.ok(one.startsWith('<svg') && one.includes('<path'));
});

test('cleanTile keeps good tiles and rejects junk', () => {
  const t = generateTile('hex-cg', {seed: 6});
  assert.deepEqual(cleanTile(JSON.parse(JSON.stringify(t))), t);
  assert.equal(cleanTile(null), null);
  assert.equal(cleanTile({sym: 'nope', edges: []}), null);
  assert.equal(cleanTile({sym: 'sq-t', edges: [[]]}), null);
  const c = cleanTile({sym: 'sq-t', smooth: true, edges: [[[0.5, 99], ['x', 1], [NaN, 0]], [], 'bad', []]});
  assert.equal(c, null);
  const d = cleanTile({sym: 'sq-t', smooth: false, edges: [[[0.5, 99], ['x', 1]], [], [[0.1, 0.1]], []]});
  assert.deepEqual(d.edges, [[[0.5, 0.8]], [], [], []]);
  assert.equal(symmetry('unknown').id, 'hex-c3');
  assert.ok(SYMMETRY['sq-gg2']);
});
