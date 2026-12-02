// Checks for the kaleidoscope folds. Run with `npm test -w @studio/core` (Node 22+).
// The symmetries below are written out by hand from the groups' definitions (lattice
// translations, turns, mirrors and glides in cell units), not taken from fold.js.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GROUPS, GROUP, fold, domain, GLSL_FOLD, FRAG, sourceMap, sourcePolygon, outputMap, frameMap, renderKaleidoCPU, DEFAULT_PARAMS} from '../src/kaleido/index.js';

const IDS = ['p1', 'p2', 'pm', 'pg', 'cm', 'pmm', 'pmg', 'pgg', 'cmm', 'p4', 'p4m', 'p4g', 'p3', 'p3m1', 'p31m', 'p6', 'p6m'];
const ORDER = {p1: 1, p2: 2, pm: 2, pg: 2, cm: 2, pmm: 4, pmg: 4, pgg: 4, cmm: 4, p4: 4, p4m: 8, p4g: 8, p3: 3, p3m1: 6, p31m: 6, p6: 6, p6m: 12};
const LATTICE = {p1: 'oblique', p2: 'oblique', pm: 'rect', pg: 'rect', pmm: 'rect', pmg: 'rect', pgg: 'rect', cm: 'rhombic', cmm: 'rhombic', p4: 'square', p4m: 'square', p4g: 'square', p3: 'hex', p3m1: 'hex', p31m: 'hex', p6: 'hex', p6m: 'hex'};
const OPTS = [{}, {aspect: 1.37, skew: -0.31}, {aspect: 0.62, skew: 0.8}];
const R3 = Math.sqrt(3);

/** Seeded RNG (mulberry32), so failures repeat. */
const rng = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** The lattice shape a group really uses ([aspect, skew]): square and hex are fixed, only oblique leans. */
const shape = (id, o) => {
  const lat = LATTICE[id];
  if (lat === 'square' || lat === 'hex') return [1, 0];
  return [o.aspect ?? 1, lat === 'oblique' ? o.skew ?? 0.25 : 0];
};

// Plane isometries.
const rot = deg => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); return ([x, y]) => [c * x - s * y, s * x + c * y]; };
const shift = (dx, dy) => ([x, y]) => [x + dx, y + dy];
const Mx = ([x, y]) => [-x, y];
const My = ([x, y]) => [x, -y];

/** Generators of each group: the lattice, then turns, mirrors and glides. */
function generators(id, A, K) {
  const lattice = {
    oblique: [shift(1, 0), shift(K, A)],
    rect: [shift(1, 0), shift(0, A)],
    rhombic: [shift(1, 0), shift(0, A), shift(0.5, A / 2)], // centered: the extra (1/2, A/2)
    square: [shift(1, 0), shift(0, 1)],
    hex: [shift(1, 0), shift(0.5, R3 / 2)],
  }[LATTICE[id]];
  const glideY = ([x, y]) => [-x, y + A / 2]; // axis x = 0
  const glideY4 = ([x, y]) => [0.5 - x, y + A / 2]; // axis x = 1/4
  const halfTurn14 = ([x, y]) => [0.5 - x, -y]; // half-turn about (1/4, 0)
  const diag = ([x, y]) => [0.5 - y, 0.5 - x]; // mirror x + y = 1/2
  const point = {
    p1: [], p2: [rot(180)], pm: [Mx], pg: [glideY], cm: [Mx], pmm: [Mx, My], pmg: [Mx, halfTurn14], pgg: [rot(180), glideY4], cmm: [Mx, My],
    p4: [rot(90)], p4m: [rot(90), Mx], p4g: [rot(90), diag],
    p3: [rot(120)], p3m1: [rot(120), Mx], p31m: [rot(120), My], p6: [rot(60)], p6m: [rot(60), My],
  }[id];
  return [...lattice, ...point];
}

// Polygon helpers (domains are convex and counterclockwise).
const area = poly => poly.reduce((s, [x0, y0], k) => { const [x1, y1] = poly[(k + 1) % poly.length]; return s + x0 * y1 - x1 * y0; }, 0) / 2;
function edgeDistance(poly, [px, py]) {
  let d = Infinity;
  for (let k = 0; k < poly.length; k++) {
    const [ax, ay] = poly[k], [bx, by] = poly[(k + 1) % poly.length], ex = bx - ax, ey = by - ay;
    const t = Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey)));
    d = Math.min(d, Math.hypot(px - ax - t * ex, py - ay - t * ey));
  }
  return d;
}
function inside(poly, [px, py], eps = 1e-9) {
  return poly.every(([ax, ay], k) => {
    const [bx, by] = poly[(k + 1) % poly.length];
    return ((bx - ax) * (py - ay) - (by - ay) * (px - ax)) / Math.hypot(bx - ax, by - ay) >= -eps;
  });
}
const close = (p, q, tol) => Math.abs(p[0] - q[0]) <= tol && Math.abs(p[1] - q[1]) <= tol;

const EDGE = 1e-7; // points whose fold lands this close to the domain's edge are skipped (the edges are glued)
const TOL = 1e-9;

test('the 17 groups, by IUC name, with plain names and hints', () => {
  assert.deepEqual(GROUPS.map(g => g.id), IDS);
  for (const g of GROUPS) {
    assert.equal(g.iuc, g.id);
    assert.equal(g.lattice, LATTICE[g.id]);
    assert.ok(typeof g.name === 'string' && g.name.length > 0 && g.name.length <= 24, g.id);
    assert.ok(typeof g.hint === 'string' && /^[A-Z].*\.$/.test(g.hint), g.id);
    assert.equal(GROUP[g.id], g);
  }
  assert.equal(new Set(GROUPS.map(g => g.name)).size, 17);
  assert.throws(() => fold('p7', 0, 0));
});

for (const id of IDS) {
  test(`${id}: fold is invariant, idempotent and lands in its domain`, () => {
    const rand = rng(IDS.indexOf(id) + 1);
    for (const o of OPTS) {
      const [A, K] = shape(id, o), poly = domain(id, o), gens = generators(id, A, K);
      let checked = 0, skipped = 0;
      for (let n = 0; n < 3000; n++) {
        const p = [(rand() - 0.5) * 120, (rand() - 0.5) * 120];
        const f = fold(id, p[0], p[1], o);
        assert.ok(inside(poly, f), `${id} ${JSON.stringify(o)}: fold(${p}) = ${f} is outside the domain`);
        if (edgeDistance(poly, f) < EDGE) { skipped++; continue; }
        checked++;
        assert.ok(close(fold(id, f[0], f[1], o), f, TOL), `${id}: fold is not idempotent at ${p}`);
        for (const [k, g] of gens.entries()) {
          const q = g(p), fq = fold(id, q[0], q[1], o);
          assert.ok(close(fq, f, TOL), `${id} ${JSON.stringify(o)}: generator ${k} moves fold(${p}) from ${f} to ${fq}`);
        }
        // A random word in the generators is a symmetry too.
        let q = p;
        for (let w = 1 + Math.floor(rand() * 6); w > 0; w--) q = gens[Math.floor(rand() * gens.length)](q);
        assert.ok(close(fold(id, q[0], q[1], o), f, TOL), `${id}: a word in the generators moves fold(${p})`);
      }
      assert.ok(checked > 2900 && skipped < 100, `${id}: ${checked} checked, ${skipped} skipped`);
    }
  });

  test(`${id}: points inside the domain stay put, and the domain is 1/${ORDER[id]} of a cell`, () => {
    const rand = rng(100 + IDS.indexOf(id));
    for (const o of OPTS) {
      const [A, K] = shape(id, o), poly = domain(id, o);
      const xs = poly.map(v => v[0]), ys = poly.map(v => v[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      let n = 0;
      while (n < 1000) {
        const q = [x0 + rand() * (x1 - x0), y0 + rand() * (y1 - y0)];
        if (!inside(poly, q, 0) || edgeDistance(poly, q) < 1e-6) continue;
        n++;
        assert.ok(close(fold(id, q[0], q[1], o), q, TOL), `${id}: fold moves ${q}, which is inside the domain`);
      }
      // Cell areas: |a × b| of the primitive cell; the centered (rhombic) cell is half the 1 × A rectangle.
      const cellArea = {oblique: A, rect: A, rhombic: A / 2, square: 1, hex: R3 / 2}[LATTICE[id]];
      assert.ok(area(poly) > 0, `${id}: domain is not counterclockwise`);
      assert.ok(Math.abs(area(poly) - cellArea / ORDER[id]) < 1e-12, `${id}: domain area ${area(poly)} ≠ ${cellArea / ORDER[id]}`);
      assert.ok(K === 0 || LATTICE[id] === 'oblique');
    }
  });
}

test('folds stay exact far from the origin', () => {
  const rand = rng(7);
  for (const id of IDS) {
    const o = {aspect: 1.37, skew: -0.31}, [A, K] = shape(id, o);
    const [ax, ay, bx, by] = LATTICE[id] === 'hex' ? [1, 0, 0.5, R3 / 2] : [1, 0, LATTICE[id] === 'oblique' ? K : 0, A];
    for (let n = 0; n < 200; n++) {
      const p = [(rand() - 0.5) * 4, (rand() - 0.5) * 4], f = fold(id, p[0], p[1], o);
      if (edgeDistance(domain(id, o), f) < 1e-6) continue;
      const i = Math.round((rand() - 0.5) * 2e6), j = Math.round((rand() - 0.5) * 2e6);
      const far = fold(id, p[0] + i * ax + j * bx, p[1] + i * ay + j * by, o);
      assert.ok(close(far, f, 1e-6), `${id}: ${far} ≠ ${f} after shifting by ${i}a + ${j}b`);
    }
  }
});

test('square and hex groups ignore aspect and skew; others ignore what they do not use', () => {
  for (const id of ['p4', 'p4m', 'p4g', 'p3', 'p3m1', 'p31m', 'p6', 'p6m']) assert.deepEqual(fold(id, 3.3, -1.7, {aspect: 2.5, skew: 0.4}), fold(id, 3.3, -1.7));
  for (const id of ['pm', 'pg', 'cm', 'pmm', 'pmg', 'pgg', 'cmm']) assert.deepEqual(fold(id, 3.3, -1.7, {aspect: 1.5, skew: 0.4}), fold(id, 3.3, -1.7, {aspect: 1.5}));
  assert.notDeepEqual(fold('p1', 3.3, -1.7, {skew: 0.4}), fold('p1', 3.3, -1.7, {skew: 0}));
});

test('the 17 groups are told apart by which probe moves they survive', () => {
  // Moves that some groups have and others don't (A = the group's aspect).
  const probes = A => ({
    T: shift(1, 0), Mx, My, R2: rot(180), R4: rot(90), R3: rot(120), R6: rot(60),
    C: shift(0.5, A / 2), Gy: ([x, y]) => [-x, y + A / 2], Gy4: ([x, y]) => [0.5 - x, y + A / 2],
    Q: ([x, y]) => [0.5 - x, -y], D: ([x, y]) => [0.5 - y, 0.5 - x], S: ([x, y]) => [x + 0.5, -y],
  });
  const expected = {
    p1: 'T', p2: 'T R2', pm: 'T Mx', pg: 'T Gy', cm: 'T Mx C Gy4', pmm: 'T Mx My R2', pmg: 'T Mx Q S', pgg: 'T R2 Gy4', cmm: 'T Mx My R2 C Gy4',
    p4: 'T R2 R4', p4m: 'T Mx My R2 R4', p4g: 'T R2 R4 Gy4 D',
    p3: 'T R3', p3m1: 'T Mx R3', p31m: 'T My R3', p6: 'T R2 R3 R6', p6m: 'T Mx My R2 R3 R6',
  };
  const rand = rng(99), o = {aspect: 1.37, skew: 0.25}, seen = new Map();
  for (const id of IDS) {
    const [A] = shape(id, o), poly = domain(id, o), has = [];
    for (const [name, g] of Object.entries(probes(A))) {
      let same = 0, total = 0;
      for (let n = 0; n < 400; n++) {
        const p = [(rand() - 0.5) * 20, (rand() - 0.5) * 20], f = fold(id, p[0], p[1], o);
        if (edgeDistance(poly, f) < EDGE) continue;
        const q = g(p);
        total++;
        if (close(fold(id, q[0], q[1], o), f, 1e-9)) same++;
      }
      assert.ok(same === total || same < total * 0.05, `${id} under ${name}: ${same} of ${total} unchanged`);
      if (same === total) has.push(name);
    }
    const sig = has.join(' ');
    assert.equal(sig, expected[id], id);
    assert.ok(!seen.has(sig), `${id} looks like ${seen.get(sig)}`);
    seen.set(sig, id);
  }
  assert.equal(seen.size, 17);
});

test('the source window: centroid at (sx, sy), cell width = size × short side, turned by sangle', () => {
  // p4's domain is the square [0, 1/2]²: with size 0.5 on a 200 × 100 source it is 25 px wide.
  const poly = sourcePolygon('p4', {sx: 0.5, sy: 0.5, size: 0.5, sangle: 0}, 200, 100);
  const want = [[87.5, 37.5], [112.5, 37.5], [112.5, 62.5], [87.5, 62.5]];
  poly.forEach((v, k) => assert.ok(close(v, want[k], 1e-9), `${v} ≠ ${want[k]}`));
  const turned = sourcePolygon('p4', {sx: 0.5, sy: 0.5, size: 0.5, sangle: 90}, 200, 100);
  assert.ok(close(turned[1], [112.5, 62.5], 1e-9), `${turned[1]}`);
  for (const id of IDS) {
    const params = {sx: 0.3, sy: 0.7, size: 0.4, sangle: 33, aspect: 1.3, skew: 0.2};
    const P = sourcePolygon(id, params, 640, 480), D = domain(id, params);
    const c = P.reduce((s, v) => [s[0] + v[0] / P.length, s[1] + v[1] / P.length], [0, 0]);
    assert.ok(close(c, [192, 336], 1e-9), `${id}: window centered at ${c}`); // all domains are triangles or parallelograms
    const m = sourceMap({...params, group: id}, 640, 480);
    assert.ok(Math.abs(Math.hypot(m.a, m.b) - 0.4 * 480) < 1e-9);
    assert.ok(Math.abs(Math.abs(area(P)) - area(D) * (0.4 * 480) ** 2) < 1e-6);
  }
  assert.equal(sourcePolygon('p6m', {size: 99}, 100, 100).length, 3); // size is clamped, not rejected
});

test('the output map: cell is a fraction of the long side; big offsets stay exact', () => {
  const m = outputMap({group: 'p4', cell: 0.25, angle: 0}, 800, 400);
  assert.ok(Math.abs(m.a - 1 / 200) < 1e-15 && m.b === 0 && m.c === 0);
  // The center of the frame is the pattern origin, give or take a lattice step.
  const [x, y] = [m.a * 400 + m.c * 200 + m.e, m.b * 400 + m.d * 200 + m.f];
  assert.ok(close([x - Math.round(x), y - Math.round(y)], [0, 0], 1e-12));
  const rand = rng(5);
  for (const id of IDS) {
    const p = {group: id, cell: 0.07, angle: 31, ox: 1234.567, oy: -987.65, aspect: 1.2, skew: 0.3}, W = 3072, H = 1408;
    const r = outputMap(p, W, H), cellPx = 0.07 * W, t = 31 * Math.PI / 180;
    for (let n = 0; n < 50; n++) {
      const px = rand() * W, py = rand() * H;
      // Straight from the definition, without the lattice reduction.
      const dx = px - (W / 2 + p.ox * W), dy = py - (H / 2 + p.oy * H);
      const raw = [(Math.cos(t) * dx + Math.sin(t) * dy) / cellPx, (-Math.sin(t) * dx + Math.cos(t) * dy) / cellPx];
      const fr = fold(id, raw[0], raw[1], p), fm = fold(id, r.a * px + r.c * py + r.e, r.b * px + r.d * py + r.f, p);
      if (edgeDistance(domain(id, p), fr) < 1e-6) continue;
      assert.ok(close(fr, fm, 1e-7), `${id}: ${fr} ≠ ${fm}`);
    }
  }
});

test('renderKaleidoCPU: pixels related by a symmetry have the same color', () => {
  const sw = 96, sh = 64, data = new Uint8ClampedArray(sw * sh * 4);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) data.set([40 + 2 * x, 30 + 3 * y, 200 - x - y, 255], (y * sw + x) * 4);
  const src = {width: sw, height: sh, data}, W = 240, H = 160, rand = rng(3);
  for (const id of IDS) {
    const params = {group: id, cell: 0.3, angle: 20, ox: 0.1, oy: -0.05, sx: 0.5, sy: 0.5, size: 0.5, sangle: 10, aspect: 1.25, skew: 0.2};
    const img = renderKaleidoCPU(src, W, H, params);
    assert.equal(img.data.length, W * H * 4);
    const m = outputMap(params, W, H), det = m.a * m.d - m.b * m.c, cellPx = 0.3 * W;
    const toPx = ([x, y]) => [(m.d * (x - m.e) - m.c * (y - m.f)) / det, (-m.b * (x - m.e) + m.a * (y - m.f)) / det];
    const color = (i, j) => [0, 1, 2].map(c => img.data[(j * W + i) * 4 + c]);
    const [A, K] = shape(id, params), poly = domain(id, params), gens = generators(id, A, K);
    const notSymmetry = shift(0.31, 0.17);
    let compared = 0, worst = 0, differs = 0, probes = 0;
    for (let n = 0; n < 600; n++) {
      const i = Math.floor(rand() * W), j = Math.floor(rand() * H);
      const p = [m.a * (i + 0.5) + m.c * (j + 0.5) + m.e, m.b * (i + 0.5) + m.d * (j + 0.5) + m.f];
      if (edgeDistance(poly, fold(id, p[0], p[1], params)) < 3 / cellPx) continue; // keep clear of the seams
      for (const g of [...gens, notSymmetry]) {
        const [X, Y] = toPx(g(p)), i2 = Math.floor(X), j2 = Math.floor(Y);
        if (i2 < 0 || j2 < 0 || i2 >= W || j2 >= H) continue;
        const d = Math.max(...color(i, j).map((v, c) => Math.abs(v - color(i2, j2)[c])));
        if (g === notSymmetry) { probes++; if (d > 8) differs++; }
        else { compared++; worst = Math.max(worst, d); }
      }
    }
    assert.ok(compared > 300, `${id}: only ${compared} pixel pairs`);
    assert.ok(worst <= 4, `${id}: symmetric pixels differ by up to ${worst}`);
    assert.ok(differs > probes * 0.5, `${id}: the test can't tell a non-symmetry (${differs} of ${probes})`);
  }
});

test('the CPU renderer reads the window it was given', () => {
  // A source that is red on the left half and blue on the right: a small window in the
  // left half paints everything red, in the right half everything blue.
  const sw = 64, sh = 32, data = new Uint8ClampedArray(sw * sh * 4);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) data.set(x < 32 ? [255, 0, 0, 255] : [0, 0, 255, 255], (y * sw + x) * 4);
  for (const [sx, want] of [[0.25, [255, 0, 0]], [0.75, [0, 0, 255]]]) {
    const img = renderKaleidoCPU({width: sw, height: sh, data}, 50, 30, {...DEFAULT_PARAMS, group: 'p3', sx, size: 0.3}, {filter: 'nearest'});
    for (let k = 0; k < img.data.length; k += 4) assert.deepEqual([...img.data.subarray(k, k + 4)], [...want, 255]);
  }
});

test('the GLSL fold and shader are wired up', () => {
  assert.match(GLSL_FOLD, /vec2 kfold\(int group, vec2 p, float aspect, float skew\)/);
  assert.ok(FRAG.startsWith('#version 300 es') && FRAG.includes(GLSL_FOLD));
  for (const n of ['uM', 'uS', 'uShift', 'uUV0', 'uLod', 'uGroup']) assert.ok(FRAG.includes(n), n);
  const f = frameMap({group: 'p6m'}, 100, 50, 10, 10);
  assert.equal(f.group, IDS.indexOf('p6m'));
  assert.equal(frameMap({group: 'nope'}, 100, 50).group, IDS.indexOf(DEFAULT_PARAMS.group));
});
