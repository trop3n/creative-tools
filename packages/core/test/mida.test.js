// MIDA's engine (@studio/core/mida). Run with `npm test -w @studio/core` or `node --test test/mida.test.js`.
// The lattice walk is checked against a brute-force reference written from the rules; every
// motion is checked to loop exactly and to start on the still picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hash, noise, noiseWrapped, rngFrom, clamp01,
  SHAPES, MODES, ZONES, MOTIONS, ALONG, LAYER, SCENE, MAX_LAYERS, PICTURE_SIDE, MIN_ASPECT, MAX_ASPECT, MAX_OFFSET, cleanLayer, cleanScene, cleanPicture, hex, patternSize, outSize,
  isAnimated, sceneMoves, takesAspect, respondsToPointer,
  layerGeometry, layerMotion, fieldAt, inside, walkLayer, layerMarks, glyphCount, pointerRadius,
  traceMark, svgPen, canvasPen, sceneSVG, readSvgMetadata, paintLayer, needsIsolation, createCompositor,
  pictureFromRGBA, decodePicture, darknessOf, pictureSize,
  randomLayer, randomSystem, paletteSet, BRAND, BRAND_SETS, STARTERS, starterScene, STAND_IN_GLYPHS, glyphSets,
  patternHtml, reactComponent, usesFont, usesPointer,
  MOSAIC_SETS, MOSAIC_CHARS, MOSAIC_DEFAULT, mosaicPieces, mosaicOutline, traceMosaic, isMosaicChar,
} from '../src/mida/index.js';

const W0 = 640, H0 = 400;
const sceneOf = (layers, o = {}) => cleanScene({units: W0, frame: 'custom', customW: W0, customH: H0, ...o, layers});
const envOf = (sc, o = {}) => { const [W, H] = patternSize(sc); return {W, H, t: 0, pointer: null, picture: null, ...o}; };

/** A random layer anywhere in the settings' ranges (for the brute-force checks). */
function anyLayer(rng, o = {}) {
  const pick = t => { const k = Object.keys(t); return k[Math.floor(rng() * k.length)]; };
  const r = (a, b) => a + (b - a) * rng();
  return cleanLayer({
    shape: pick(SHAPES), mode: pick({...MODES, image: undefined}), zone: pick(ZONES),
    size: r(2, 40), gap: r(-10, 30), aspect: r(0.2, 3), rounding: rng() < 0.5 ? 0 : r(0, 100),
    x: r(-60, 60), y: r(-60, 60), scale: r(20, 300), cut: r(0, 90), range: rng() < 0.4 ? 0 : r(0, 100),
    density: rng() < 0.5 ? 100 : r(10, 100), speed: 1 + Math.floor(rng() * 4), invert: rng() < 0.2, chars: '@#+-.', glyphs: ['a', 'b'],
    pick: rng() < 0.5 ? 'field' : 'random', mouse: rng() < 0.5, mouseStrength: r(20, 100), salt: Math.floor(rng() * 1e6), ...o,
  });
}

/* ---------- hash and noise ---------- */
test('hash: in [0, 1), deterministic, near-uniform, different per seed', () => {
  let sum = 0, n = 100000, diff = 0;
  for (let k = 0; k < n; k++) {
    const x = (k * 7919) % 1000 - 500, y = Math.floor(k / 1000) - 50, v = hash(x, y, 17);
    assert.ok(v >= 0 && v < 1);
    assert.equal(v, hash(x, y, 17));
    if (v !== hash(x, y, 18)) diff++;
    sum += v;
  }
  assert.ok(Math.abs(sum / n - 0.5) < 0.01, `mean ${sum / n}`);
  assert.ok(diff > n * 0.999, 'another seed gives other values');
});

test('noise: corner hashes at whole points, within [0, 1]', () => {
  for (let i = -5; i < 5; i++) for (let j = -5; j < 5; j++) assert.equal(noise(i, j, 3), hash(i, j, 3));
  const rng = rngFrom(4);
  for (let k = 0; k < 20000; k++) { const v = noise(rng() * 200 - 100, rng() * 200 - 100, 9); assert.ok(v >= 0 && v <= 1); }
});

test('wrapped noise: equals plain noise inside its window at w = 0, and repeats exactly', () => {
  const rng = rngFrom(11);
  for (let k = 0; k < 5000; k++) {
    const iu0 = Math.floor(rng() * 20) - 10, jv0 = Math.floor(rng() * 20) - 10, pu = 2 + Math.floor(rng() * 20), pv = 2 + Math.floor(rng() * 20);
    // A point whose cell and the next one fall inside the window.
    const u = iu0 + rng() * (pu - 1), v = jv0 + rng() * (pv - 1);
    assert.equal(noiseWrapped(u, v, 0, 5, pu, iu0, pv, jv0, 0), noise(u, v, 5));
    assert.equal(noiseWrapped(u, v, 0, 5, 0, 0, 0, 0, 0), noise(u, v, 5), 'no periods: plain noise');
    const a = noiseWrapped(u, v, 0, 5, pu, iu0, pv, jv0, 0);
    assert.ok(Math.abs(noiseWrapped(u + 3 * pu, v - 2 * pv, 0, 5, pu, iu0, pv, jv0, 0) - a) < 1e-12, 'repeats along u and v');
    const pw = 2 + 2 * Math.floor(rng() * 4), w = rng() * pw, b = noiseWrapped(u, v, w, 5, 0, 0, 0, 0, pw);
    assert.ok(b >= 0 && b <= 1);
    assert.ok(Math.abs(noiseWrapped(u, v, w + pw, 5, 0, 0, 0, 0, pw) - b) < 1e-12, 'repeats along w');
  }
});

/* ---------- settings ---------- */
test('cleaning: junk falls back or clamps, cleaning twice changes nothing', () => {
  const junk = cleanScene({
    seed: -4, background: 'blue', transparent: 'yes', frame: '5:2', customW: 3, customH: 1e6, long: 7, units: 9, motion: 'spin', along: 'up', loop: 999,
    picture: {w: 2, h: 2, data: 'nope'},
    layers: [null, {shape: 'hexagon', mode: 'mud', zone: 'moon', fill: '#ABC', stroke: 5, width: 99, size: -1, gap: 1e9, aspect: 0, rounding: 300, x: 1e5, y: -1e5,
      scale: 1, cut: 101, range: -3, density: 1000, speed: 2.6, invert: 1, chars: 'ab\u0007' + 'x'.repeat(100), glyphs: ['g', '', 3, ...Array(9).fill('h')], pick: 'tone', salt: 2e6, name: '   '},
    ...Array(20).fill({})],
  });
  assert.equal(junk.seed, 0);
  assert.equal(junk.background, SCENE.background);
  assert.equal(junk.transparent, false);
  assert.equal(junk.frame, SCENE.frame);
  assert.deepEqual([junk.customW, junk.customH, junk.long, junk.units, junk.motion, junk.along, junk.loop], [16, 8192, SCENE.long, 256, 'none', SCENE.along, 60]);
  assert.equal(junk.picture, null);
  assert.equal(junk.layers.length, MAX_LAYERS);
  const l = junk.layers[0];
  assert.deepEqual([l.shape, l.mode, l.zone, l.fill, l.stroke, l.width], [LAYER.shape, LAYER.mode, LAYER.zone, '#aabbcc', LAYER.stroke, 16]);
  assert.deepEqual([l.size, l.gap, l.aspect, l.rounding, l.x, l.y, l.scale, l.cut, l.range, l.density, l.speed, l.salt], [1, 200, MIN_ASPECT, 100, MAX_OFFSET, -MAX_OFFSET, 12, 100, 0, 100, 3, 999999]);
  assert.deepEqual([cleanLayer({aspect: 1e6}).aspect, cleanLayer({aspect: 360}).aspect, cleanLayer({x: 512}).x], [MAX_ASPECT, 360, 512]);
  assert.ok(2 * MAX_ASPECT > 4096, 'a size-2 bar at the widest aspect is wider than the longest frame');
  assert.equal(l.chars, 'ab' + 'x'.repeat(38));
  assert.deepEqual(l.glyphs, ['g', 'h', 'h', 'h', 'h', 'h']);
  assert.equal(l.pick, 'random');
  assert.equal(l.invert, false);
  assert.equal(l.name, LAYER.name);
  assert.deepEqual(cleanScene(junk), junk);
  assert.equal(cleanScene(null).layers.length, 1, 'a scene always has a layer');
  assert.equal(hex('#AbC', null), '#aabbcc');
  assert.equal(hex('12345g', null), null);
});

test('pattern and export sizes: units on the long side; the LED wall and Custom size exactly', () => {
  assert.deepEqual(patternSize(cleanScene({frame: '16:9', units: 1024})), [1024, 576]);
  assert.deepEqual(patternSize(cleanScene({frame: '9:16', units: 1024})), [576, 1024]);
  const led = cleanScene({frame: 'led', units: 1024});
  assert.deepEqual(outSize(led), [3072, 1408]);
  assert.ok(Math.abs(patternSize(led)[1] - 1024 * 1408 / 3072) < 1e-9, 'the LED wall pattern keeps the exact shape');
  assert.deepEqual(outSize(cleanScene({frame: 'custom', customW: 1000, customH: 500})), [1000, 500]);
  assert.deepEqual(outSize(cleanScene({frame: '4:5', long: 2048})), [1638, 2048]);
});

test('pictures: darkness, base64 round trip, size limits, cleaning', () => {
  const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 255, 0, 0, 255, 10, 200, 30, 255]);
  assert.deepEqual([...darknessOf(rgba, 2, 2)], [0, 255, 255 - Math.round(0.2126 * 255), 255 - Math.round(0.2126 * 10 + 0.7152 * 200 + 0.0722 * 30)]);
  const p = pictureFromRGBA(rgba, 2, 2, 'x.png');
  assert.deepEqual(cleanPicture(p), p);
  assert.deepEqual([...decodePicture(p).data], [...darknessOf(rgba, 2, 2)]);
  assert.equal(decodePicture({...p, w: 3}), null, 'a size that does not match the data is refused');
  assert.equal(cleanPicture({...p, data: p.data.slice(1)}), null);
  assert.throws(() => pictureFromRGBA(new Uint8ClampedArray(4 * 401), 401, 1));
  assert.deepEqual(pictureSize(4000, 2000), [PICTURE_SIDE, PICTURE_SIDE / 2]);
  const big = new Uint8ClampedArray(4 * 300 * 200).fill(128);
  assert.equal(decodePicture(cleanScene({picture: pictureFromRGBA(big, 300, 200)}).picture).data.length, 60000, 'a scene keeps its picture');
});

/* ---------- fields and regions ---------- */
test('fields: every mode within [0, 1] for every motion and moment; Random is the cell hash', () => {
  const rng = rngFrom(21);
  for (const motion of Object.keys(MOTIONS)) for (const mode of Object.keys(MODES)) {
    if (mode === 'image') continue;
    for (let n = 0; n < 6; n++) {
      const layer = anyLayer(rng, {mode, cut: 50}), sc = sceneOf([layer], {motion, seed: n * 31}), env = envOf(sc), geo = layerGeometry(layer, env.W, env.H);
      const m = layerMotion(layer, sc, geo, rng());
      for (let k = 0; k < 300; k++) {
        const x = rng() * env.W, y = rng() * env.H, i = Math.floor(rng() * 100), j = Math.floor(rng() * 100);
        const f = fieldAt(layer, m, x, y, i, j, 77, env.W, env.H, null);
        assert.ok(f >= 0 && f <= 1, `${mode} ${motion} ${f}`);
        if (mode === 'random') assert.equal(f, layer.invert ? 1 - hash(i, j, 77 + 19) : hash(i, j, 77 + 19));
      }
    }
  }
});

test('fields: Gradient falls from top to bottom; Picture reads the picture', () => {
  const layer = cleanLayer({mode: 'gradient'}), sc = sceneOf([layer]), m = layerMotion(layer, sc, layerGeometry(layer, W0, H0), 0);
  const rowMean = y => { let s = 0; for (let x = 0; x < W0; x += 4) s += fieldAt(layer, m, x, y, 0, 0, 5, W0, H0, null); return s / (W0 / 4); };
  assert.ok(rowMean(10) > 0.9 && rowMean(H0 - 10) < 0.15 && rowMean(H0 / 2) < rowMean(10));
  const pic = {w: 2, h: 1, data: new Uint8Array([0, 255])}, img = cleanLayer({mode: 'image'});
  assert.equal(fieldAt(img, m, 10, 10, 0, 0, 5, W0, H0, null), 0, 'no picture: nothing');
  assert.equal(fieldAt(img, m, 10, 10, 0, 0, 5, W0, H0, pic), 0);
  assert.equal(fieldAt(img, m, W0 - 1, 10, 0, 0, 5, W0, H0, pic), 1);
  assert.equal(fieldAt(img, m, -50, H0 + 50, 0, 0, 5, W0, H0, pic), 0, 'outside the frame it reads the nearest edge');
  const light = cleanLayer({mode: 'image', invert: true});
  assert.equal(fieldAt(light, m, 10, 10, 0, 0, 5, W0, H0, pic), 1, 'inverted: the light parts');
  assert.equal(fieldAt(cleanLayer({mode: 'random', invert: true}), m, 1, 1, 3, 4, 5, W0, H0, null), 1 - hash(3, 4, 5 + 19));
});

test('regions: hand-picked points; ellipses stay inside the frame; Full frame takes everything', () => {
  const at = (zone, u, v, s = 3) => inside(zone, u * 1000, v * 800, s, 1000, 800);
  assert.ok(at('upper', 0.43, 0.2) && !at('upper', 0.5, 0.9));
  assert.ok(at('lower', 0.51, 0.71) && !at('lower', 0.1, 0.1));
  assert.ok(at('orbit', 0.51, 0.48) && !at('orbit', 0.02, 0.02));
  assert.ok(at('cross', 0.5, 0.64 - 0.14 + 0.11 * Math.sin(4.5)) && !at('cross', 0.5, 0.05));
  for (let s = 0; s < 20; s++) {
    let hits = 0;
    for (let u = 0.02; u < 1; u += 0.04) {
      const v = 0.19 + 0.65 * u + 0.1 * Math.sin(u * 8);
      if (v < 1 && at('diagonal', u, v, s)) hits++;
      for (const z of ['upper', 'lower', 'orbit']) assert.ok(!at(z, u, -0.3, s) && !at(z, u, 1.3, s) && !at(z, -0.3, u, s) && !at(z, 1.3, u, s));
      assert.ok(at('full', u, 3, s));
    }
    assert.ok(hits >= 18, 'the diagonal band follows its centre line');
  }
});

/* ---------- the lattice walk against a brute-force reference ---------- */
/** Every mark the rules allow, found by scanning a generous block of cells (no shortcuts). */
function referenceMarks(layer, sc, env) {
  const {W, H, pointer, picture} = env, s = sc.seed + layer.salt, out = new Map();
  if (!layer.density || (layer.mode === 'image' && !picture) || (layer.shape === 'glyph' && !layer.glyphs.length) || (layer.shape === 'mosaic' && !glyphCount(layer))) return out;
  const w = layer.size * (takesAspect(layer.shape) ? layer.aspect : 1), h = layer.size, dx = Math.max(3, w + layer.gap), dy = Math.max(3, h + layer.gap);
  const m = layerMotion(layer, sc, layerGeometry(layer, W, H), env.t);
  const strength = pointer && layer.visible && layer.mouse && layer.mouseStrength > 0 ? layer.mouseStrength / 100 : 0, R = Math.min(W, H) * 0.18;
  const boost = (x, y) => { if (!strength) return 0; const d = Math.hypot(x - pointer.x, y - pointer.y); return d < R ? strength * (1 - d / R) ** 2 : 0; };
  const n = glyphCount(layer), cut = layer.cut / 100, density = layer.density / 100;
  const consider = (key, x, y, i, j, thr) => {
    const f = fieldAt(layer, m, x, y, i, j, s, W, H, picture);
    if (f < thr) return;
    const k = 1 - (1 - f) * (layer.range / 100);
    if (h * k < 0.35) return;
    const g = !n ? -1 : layer.pick === 'field' ? Math.min(n - 1, Math.floor((1 - (thr < 1 ? (f - thr) / (1 - thr) : 0)) * n)) : Math.floor(hash(i, j, s + 34) * n);
    out.set(key, {x, y, w: w * k, h: h * k, g});
  };
  const ri = Math.ceil((w + 70) / dx) + 3, rj = Math.ceil((h + 70) / dy) + 3;
  for (let j = -rj; j <= Math.ceil((H + h + 70) / dy) + 3; j++) for (let i = -ri; i <= Math.ceil((W + w + 70) / dx) + 3; i++) {
    const x = i * dx + layer.x, y = j * dy + layer.y, b = boost(x, y), inReg = inside(layer.zone, x, y, s, W, H);
    if (!inReg && !b) continue;
    const p = density + (1 - density) * b;
    if (hash(i, j, s + 1) >= (inReg ? p : p * b)) continue;
    consider(`${i},${j}`, x, y, i, j, layer.mode === 'image' ? cut : cut * (1 - 0.65 * b));
  }
  if (strength && cut < 1) {
    const x0 = layer.x + dx / 2, y0 = layer.y + dy / 2;
    for (let j = -rj; j <= Math.ceil((H + 70) / dy) + 3; j++) for (let i = -ri; i <= Math.ceil((W + 70) / dx) + 3; i++) {
      const x = i * dx + x0, y = j * dy + y0;
      if (x < Math.max(0, pointer.x - R) || x > Math.min(W, pointer.x + R) || y < Math.max(0, pointer.y - R) || y > Math.min(H, pointer.y + R)) continue;
      if (hash(i, j, s + 59) < density * density * (1 - cut) * boost(x, y)) consider(`e${i},${j}`, x, y, i + 6187, j + 4051, cut);
    }
  }
  return out;
}
const touchesFrame = (mk, W, H) => mk.x + mk.w / 2 > 0 && mk.x - mk.w / 2 < W && mk.y + mk.h / 2 > 0 && mk.y - mk.h / 2 < H;

test('walk: every mark it draws follows the rules, and no mark that touches the frame is missing', () => {
  const rng = rngFrom(5);
  let total = 0, layers = 0;
  for (let n = 0; n < 400; n++) {
    const layer = anyLayer(rng), sc = sceneOf([layer], {seed: Math.floor(rng() * 1e6), motion: Object.keys(MOTIONS)[n % 4], along: Object.keys(ALONG)[n % 3]});
    const env = envOf(sc, {t: n % 5 ? rng() : 0, pointer: n % 2 ? {x: rng() * W0, y: rng() * H0} : null});
    const ref = referenceMarks(layer, sc, env), got = layerMarks(layer, sc, env), seen = new Set();
    for (const mk of got) {
      const key = mk.i > 3000 ? `e${mk.i - 6187},${mk.j - 4051}` : `${mk.i},${mk.j}`, r = ref.get(key);
      assert.ok(r, `layer ${n}: mark ${key} breaks the rules`);
      assert.deepEqual([mk.x, mk.y, mk.w, mk.h, mk.g], [r.x, r.y, r.w, r.h, r.g], `layer ${n}: mark ${key} drawn differently`);
      assert.ok(!seen.has(key), 'each cell once');
      seen.add(key);
    }
    for (const [key, r] of ref) if (touchesFrame(r, env.W, env.H)) assert.ok(seen.has(key), `layer ${n}: mark ${key} at ${r.x},${r.y} touches the frame but is missing`);
    total += got.length;
    if (got.length) layers++;
  }
  assert.ok(layers > 320 && total > 80000, `the check drew real layers (${layers}, ${total} marks)`);
});

test('walk: lattice counts and extents', () => {
  const sq = {frame: 'custom', customW: 256, customH: 256, units: 256};
  const sc = sceneOf([cleanLayer({mode: 'random', cut: 0, size: 10, gap: 0})], sq);
  const marks = layerMarks(sc.layers[0], sc, envOf(sc));
  assert.equal(marks.length, 28 * 28, 'size 10, gap 0 on 256 × 256: cells -1..26 each way');
  assert.deepEqual([Math.min(...marks.map(m => m.x)), Math.max(...marks.map(m => m.x))], [-10, 260]);
  const tight = sceneOf([cleanLayer({mode: 'random', cut: 0, size: 10, gap: -4})], sq);
  assert.ok(layerMarks(tight.layers[0], tight, envOf(tight)).length > 28 * 28, 'a negative gap packs more marks');
  const off = sceneOf([cleanLayer({mode: 'random', cut: 0, size: 10, gap: 0, x: 5})], sq);
  assert.equal(Math.min(...layerMarks(off.layers[0], off, envOf(off)).map(m => m.x)), -15, 'an offset moves the first cell');
  assert.equal(layerMarks(cleanLayer({density: 0}), sc, envOf(sc)).length, 0);
  assert.equal(layerMarks(cleanLayer({mode: 'image'}), sc, envOf(sc)).length, 0, 'Picture mode with no picture draws nothing');
  assert.equal(layerMarks(cleanLayer({shape: 'glyph'}), sc, envOf(sc)).length, 0, 'a glyph layer with no glyphs draws nothing');
});

test('walk: By field picks denser characters where the field is stronger', () => {
  const layer = cleanLayer({shape: 'ascii', chars: '@#+.', pick: 'field', mode: 'smooth', cut: 20, size: 8, gap: 1});
  const sc = sceneOf([layer]), marks = layerMarks(layer, sc, envOf(sc));
  const mean = g => { const f = marks.filter(m => m.g === g).map(m => m.f); return f.reduce((a, b) => a + b, 0) / f.length; };
  assert.ok(mean(0) > mean(1) && mean(1) > mean(2) && mean(2) > mean(3));
});

test('pointer: reveals marks around it, and only for layers that follow it', () => {
  const base = {mode: 'smooth', cut: 70, density: 20, size: 6, gap: 2, mouse: true, mouseStrength: 100, zone: 'upper'};
  const sc = sceneOf([cleanLayer(base)]), deaf = sceneOf([cleanLayer({...base, mouse: false})]), R = pointerRadius(W0, H0), s = sc.seed + sc.layers[0].salt;
  let before = 0, after = 0, outside = 0;
  for (let k = 0; k < 24; k++) {
    const at = {x: 40 + (k % 6) * 110, y: 40 + Math.floor(k / 6) * 100}, within = m => Math.hypot(m.x - at.x, m.y - at.y) < R / 2;
    const none = layerMarks(sc.layers[0], sc, envOf(sc)), near = layerMarks(sc.layers[0], sc, envOf(sc, {pointer: at}));
    before += none.filter(within).length;
    after += near.filter(within).length;
    const out = near.filter(m => !inside('upper', m.x, m.y, s, W0, H0));
    assert.ok(out.every(m => Math.hypot(m.x - at.x, m.y - at.y) < R + 1e-9), 'outside the region only within reach');
    outside += out.length;
    assert.deepEqual(layerMarks(deaf.layers[0], deaf, envOf(deaf, {pointer: at})), layerMarks(deaf.layers[0], deaf, envOf(deaf)), 'a layer that does not follow the pointer ignores it');
  }
  assert.ok(after > before * 3 + 100, `the pointer reveals marks (${before} → ${after})`);
  assert.ok(outside > 50, `outside the region too (${outside})`);
  assert.ok(respondsToPointer(sc.layers[0]) && !respondsToPointer(deaf.layers[0]));
});

/* ---------- motions loop exactly ---------- */
test('motions: the field at the end of the loop is the field at its start, which is the still field', () => {
  const rng = rngFrom(99);
  let moved = 0, checked = 0;
  for (const motion of ['slide', 'swirl', 'evolve']) for (const along of Object.keys(ALONG)) for (const mode of ['smooth', 'fractal', 'snakes', 'blobs', 'waves', 'gradient']) for (let n = 0; n < 3; n++) {
    const layer = anyLayer(rng, {mode, cut: 45, density: 100}), sc = sceneOf([layer], {motion, along, seed: n});
    const still = sceneOf([layer], {motion: 'none', seed: n}), env = envOf(sc), geo = layerGeometry(layer, env.W, env.H), s = sc.seed + layer.salt;
    const m0 = layerMotion(layer, sc, geo, 0), m1 = layerMotion(layer, sc, geo, 1), mh = layerMotion(layer, sc, geo, 0.37), mn = layerMotion(layer, still, geo, 0);
    let diff = 0;
    for (let j = geo.j0; j <= geo.j1; j += 2) for (let i = geo.i0; i <= geo.i1; i += 2) {
      const x = i * geo.dx + layer.x, y = j * geo.dy + layer.y;
      const f0 = fieldAt(layer, m0, x, y, i, j, s, env.W, env.H, null), fn = fieldAt(layer, mn, x, y, i, j, s, env.W, env.H, null);
      assert.equal(f0, fn, `${motion} ${mode}: the loop starts on the still field`);
      assert.ok(Math.abs(fieldAt(layer, m1, x, y, i, j, s, env.W, env.H, null) - f0) < 1e-9, `${motion} ${along} ${mode}: the loop closes`);
      diff += Math.abs(fieldAt(layer, mh, x, y, i, j, s, env.W, env.H, null) - f0);
      checked++;
    }
    if (diff > 1) moved++;
  }
  assert.ok(moved >= 3 * 3 * 6 * 3 - 2, `the field really moves mid-loop (${moved})`);
  assert.ok(checked > 10000);
});

test('motions: marks at the loop end equal the marks at the start (borderline fields aside)', () => {
  const rng = rngFrom(7);
  for (let n = 0; n < 60; n++) {
    const layer = anyLayer(rng, {mode: ['fractal', 'snakes', 'blobs', 'waves'][n % 4], mouse: false}), sc = sceneOf([layer], {motion: ['slide', 'swirl', 'evolve'][n % 3], along: Object.keys(ALONG)[n % 3]});
    const key = m => `${m.i},${m.j}`, a = new Map(layerMarks(layer, sc, envOf(sc, {t: 0})).map(m => [key(m), m])), b = new Map(layerMarks(layer, sc, envOf(sc, {t: 1})).map(m => [key(m), m]));
    const near = m => Math.abs(m.f - layer.cut / 100) < 1e-9;
    for (const [k, m] of a) assert.ok(b.has(k) || near(m), `${n}: ${k} lost at the loop end`);
    for (const [k, m] of b) assert.ok(a.has(k) || near(m), `${n}: ${k} gained at the loop end`);
  }
});

test('motions: which layers move', () => {
  const sc = cleanScene({motion: 'slide', layers: [{mode: 'fractal', cut: 40}, {mode: 'random', cut: 40}, {mode: 'fractal', cut: 0, range: 0}, {mode: 'fractal', speed: 0, cut: 40}, {mode: 'smooth', cut: 40, visible: false}]});
  assert.deepEqual(sc.layers.map(l => isAnimated(l, sc)), [true, false, false, false, false]);
  assert.ok(sceneMoves(sc) && !sceneMoves({...sc, motion: 'none'}));
});

/* ---------- shapes ---------- */
test('shapes: canvas and SVG pens trace the same outline for every shape', () => {
  const ops = [];
  const rec = new Proxy({}, {get: (_, k) => (...a) => ops.push([k, ...a.map(v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v))])});
  const pen = canvasPen(() => rec), svg = svgPen();
  for (const shape of ['dot', 'triangle', 'rect', 'star']) for (const r of [0, 50]) {
    ops.length = 0;
    traceMark(pen, shape, 10, 20, 8, 6, r);
    traceMark(svg, shape, 10, 20, 8, 6, r);
    const d = svg.d();
    assert.ok(ops.length > 0 && d.length > 0, shape);
    if (shape === 'triangle') { assert.deepEqual(ops[0], ['moveTo', 10, 17]); assert.ok(d.startsWith('M10 17L14 23L6 23Z')); }
    if (shape === 'rect' && !r) { assert.deepEqual(ops[0], ['rect', 6, 17, 8, 6]); assert.equal(d, 'M6 17h8v6h-8Z'); }
    if (shape === 'dot') assert.equal(d, 'M14 20A4 4 0 1 1 6 20A4 4 0 1 1 14 20Z');
    if (shape === 'star') assert.equal(ops.filter(o => o[0] === 'quadraticCurveTo').length, 8);
  }
});

/* ---------- painting (Canvas2D, with a recording stand-in) ---------- */
function recordingContext() {
  const log = [];
  const g = {
    canvas: {width: 640, height: 400}, log,
    set globalCompositeOperation(v) { log.push(['op', v]); }, get globalCompositeOperation() { return 'source-over'; },
    set font(v) { log.push(['font', v]); },
  };
  for (const k of ['fill', 'stroke', 'fillText', 'strokeText', 'drawImage', 'setTransform', 'clearRect', 'fillRect']) g[k] = (...a) => log.push([k, ...a]);
  return g;
}
class StubPath { constructor() { this.n = 0; } moveTo() { this.n++; } lineTo() {} arc() {} rect() { this.n++; } roundRect() { this.n++; } quadraticCurveTo() {} closePath() {} }

test('painting: fills in batches, strokes per mark with a weight, knocks out for union outline only', () => {
  const sc = sceneOf([]), env = envOf(sc), count = l => layerMarks(l, sc, env).length;
  const plain = cleanLayer({mode: 'random', cut: 0, size: 4, gap: 1}), g1 = recordingContext();
  paintLayer(g1, plain, sc, env, {Path2D: StubPath});
  assert.equal(g1.log.filter(o => o[0] === 'fill').length, Math.floor(count(plain) / 400) + 1, 'one fill per 400 marks');
  const weighted = cleanLayer({...plain, width: 2}), g2 = recordingContext();
  paintLayer(g2, weighted, sc, env, {Path2D: StubPath});
  assert.equal(g2.log.filter(o => o[0] === 'stroke').length, count(weighted), 'each mark stroked on its own');
  const ring = cleanLayer({...plain, union: true, hollow: true}), g3 = recordingContext();
  paintLayer(g3, ring, sc, env, {Path2D: StubPath});
  const ops = g3.log.filter(o => o[0] === 'op').map(o => o[1]);
  assert.ok(ops.includes('destination-out') && ops.at(-1) === 'source-over');
  assert.ok(needsIsolation(ring) && !needsIsolation(weighted));
  const text = cleanLayer({...plain, shape: 'ascii', chars: 'AB'}), g4 = recordingContext();
  paintLayer(g4, text, sc, env, {Path2D: StubPath});
  const texts = g4.log.filter(o => o[0] === 'fillText');
  assert.equal(texts.length, count(text));
  assert.ok(texts.every(o => o[1] === 'A' || o[1] === 'B'));
  assert.ok(g4.log.some(o => o[0] === 'font' && /700 \d+px "JetBrains Mono"/.test(o[1])));
  const glyph = cleanLayer({...plain, shape: 'glyph', glyphs: ['a', 'b']}), g5 = recordingContext(), asked = new Set();
  paintLayer(g5, glyph, sc, env, {Path2D: StubPath, glyphImage: (id, color) => { asked.add(id + color); return id === 'a' ? {img: id} : null; }});
  assert.deepEqual([...asked].sort(), ['a#00304e', 'b#00304e']);
  assert.ok(g5.log.filter(o => o[0] === 'drawImage').length > 0 && g5.log.filter(o => o[0] === 'drawImage').length < count(glyph), 'glyphs without an image are skipped');
});

test('compositor: layers that stay the same are drawn once and kept', () => {
  const made = [];
  const makeCanvas = (w, h) => { const c = {width: w, height: h}; const g = recordingContext(); g.canvas = c; c.getContext = () => g; made.push(c); return c; };
  globalThis.Path2D = StubPath;
  const sc = cleanScene({motion: 'slide', frame: 'custom', customW: 200, customH: 100, units: 200, layers: [{mode: 'random', cut: 0, size: 6}, {mode: 'fractal', cut: 40, size: 6}, {mode: 'random', cut: 0, size: 6}]});
  const main = makeCanvas(200, 100), g = main.getContext(), comp = createCompositor(makeCanvas), env = envOf(sc);
  comp.draw(g, sc, env, {version: 1, playing: true});
  const kept = made.length - 1;
  assert.equal(kept, 2, 'two still runs around the moving layer');
  for (let k = 0; k < 5; k++) comp.draw(g, sc, {...env, t: k / 5}, {version: 1, playing: true});
  assert.equal(made.length - 1, kept, 'playing does not redraw the still runs');
  comp.draw(g, sc, env, {version: 2, playing: true});
  assert.equal(made.length - 1, kept + 2, 'a new version redraws them');
  comp.draw(g, sc, env, {version: 2, playing: false});
  assert.equal(made.length - 1, kept + 3, 'paused, everything is one still run');
  delete globalThis.Path2D;
});

/* ---------- SVG ---------- */
/** Tags open and close in order (a small well-formedness check). */
function balanced(svg) {
  const stack = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    if (m[4] === '/') continue;
    if (m[1]) { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]);
  }
  return stack.length === 0;
}

test('SVG: well formed, one element per mark when marks paint on their own, settings in the metadata', () => {
  const glyphs = Object.fromEntries(STAND_IN_GLYPHS.map(g => [g.id, g]));
  for (const st of STARTERS) {
    const sc = starterScene(st.id), svg = sceneSVG(sc, {width: 1920, height: 1080, glyphs, meta: JSON.stringify({app: 'mida', scene: sc})});
    assert.ok(balanced(svg), st.id);
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') && svg.includes('width="1920" height="1080" viewBox="0 0 1024 576"'));
    assert.deepEqual(readSvgMetadata(svg).scene, sc, 'the settings come back');
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  }
  const own = cleanLayer({mode: 'random', cut: 0, size: 5, gap: 2, width: 1.5, name: 'a <b> & "c"'}), sc = sceneOf([own], {transparent: true});
  const svg = sceneSVG(sc, {width: 640, height: 400});
  assert.equal((svg.match(/<path /g) || []).length, layerMarks(own, sc, envOf(sc)).length);
  assert.ok(svg.includes('data-layer="a &lt;b&gt; &amp; &quot;c&quot;"') && !svg.includes('<rect'), 'names escaped; no background when transparent');
  const text = sceneOf([cleanLayer({shape: 'ascii', chars: '<&>', mode: 'random', cut: 0, size: 12})]);
  const ts = sceneSVG(text, {width: 640, height: 400});
  assert.ok(balanced(ts) && ts.includes('&lt;') && ts.includes('&amp;') && !/>[<&]</.test(ts));
  assert.equal((ts.match(/<text /g) || []).length, layerMarks(text.layers[0], text, envOf(text)).length);
  const ring = sceneOf([cleanLayer({union: true, hollow: true, size: 20, gap: -4, mode: 'random', cut: 30})]);
  assert.ok(/<mask id="mida-m0"[\s\S]*mask="url\(#mida-m0\)"/.test(sceneSVG(ring, {width: 640, height: 400})));
  assert.equal(readSvgMetadata('<svg><metadata id="mida">{broken</metadata></svg>'), null);
});

/* ---------- Mosaic pieces ---------- */
/** Nonzero winding of the piece's outline at (u, v), relative to its centre. */
function insidePiece({polys, circles}, u, v) {
  let wind = 0;
  for (const p of polys) {
    for (let i = 0; i < p.length; i += 2) {
      const x1 = p[i], y1 = p[i + 1], x2 = p[(i + 2) % p.length], y2 = p[(i + 3) % p.length];
      if (y1 <= v ? y2 > v && (x2 - x1) * (v - y1) - (u - x1) * (y2 - y1) > 0 : y2 <= v && (x2 - x1) * (v - y1) - (u - x1) * (y2 - y1) < 0) wind += y1 <= v ? 1 : -1;
    }
  }
  return wind !== 0 || circles.some(([cx, cy, r]) => Math.hypot(u - cx, v - cy) < r);
}
const signedArea = p => { let s = 0; for (let i = 0; i < p.length; i += 2) s += p[i] * p[(i + 3) % p.length] - p[(i + 2) % p.length] * p[i + 1]; return s / 2; };

test('mosaic: every piece stays in its cell and runs clockwise; blocks and triangles cover exactly their part', () => {
  const FILL = {
    '█': () => true, '▀': (u, v) => v < 0, '▄': (u, v) => v > 0, '▌': u => u < 0, '▐': u => u > 0,
    '▘': (u, v) => u < 0 && v < 0, '▝': (u, v) => u > 0 && v < 0, '▖': (u, v) => u < 0 && v > 0, '▗': (u, v) => u > 0 && v > 0,
    '▚': (u, v) => u * v > 0, '▞': (u, v) => u * v < 0,
    '▙': (u, v) => !(u > 0 && v < 0), '▛': (u, v) => !(u > 0 && v > 0), '▜': (u, v) => !(u < 0 && v > 0), '▟': (u, v) => !(u < 0 && v < 0),
    '◢': (u, v) => u + v > 0, '◣': (u, v) => v > u, '◤': (u, v) => u + v < 0, '◥': (u, v) => u > v,
  };
  assert.ok(MOSAIC_CHARS.length >= 60);
  for (const set of MOSAIC_SETS) assert.ok(Array.from(set.chars).every(isMosaicChar), set.name);
  assert.ok(Array.from(MOSAIC_DEFAULT).every(isMosaicChar));
  for (const ch of Array.from(MOSAIC_CHARS)) for (const [w, h] of [[20, 20], [30, 18], [12, 40]]) {
    const o = mosaicOutline(ch, w, h), a = w / 2, b = h / 2;
    assert.ok(o.polys.length + o.circles.length > 0, `${ch} draws`);
    for (const p of o.polys) {
      for (let i = 0; i < p.length; i += 2) assert.ok(Math.abs(p[i]) <= a + 1e-9 && Math.abs(p[i + 1]) <= b + 1e-9, `${ch} ${w}×${h} stays in its cell`);
      assert.ok(signedArea(p) > 0, `${ch} runs clockwise on screen`);
    }
    for (const [cx, cy, r] of o.circles) assert.ok(Math.abs(cx) + r <= a + 1e-9 && Math.abs(cy) + r <= b + 1e-9, `${ch} circle in its cell`);
    // Blocks and triangles, sampled off every edge: inside exactly where the character says.
    if (FILL[ch]) {
      const N = 60;
      let on = 0;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const u = -1 + (2 * (i + 0.37)) / N, v = -1 + (2 * (j + 0.61)) / N, want = FILL[ch](u, v);
        assert.equal(insidePiece(o, u * a, v * b), want, `${ch} ${w}×${h} at ${u.toFixed(2)},${v.toFixed(2)}`);
        on += want;
      }
      // And exactly: the outlines' area is the quarters, halves or whole cell the samples saw.
      const area = o.polys.reduce((s, p) => s + signedArea(p), 0), share = Math.round((on / (N * N)) * 4) / 4;
      assert.ok(Math.abs(area - share * w * h) < 1e-9, `${ch} ${w}×${h} covers ${share} of its cell (${area / (w * h)})`);
    }
  }
});

test('mosaic: lines and diagonals reach the edges they name and no others, so pieces join with no gap', () => {
  const ARMS = {'━': 'EW', '┃': 'NS', '┏': 'ES', '┓': 'SW', '┗': 'NE', '┛': 'NW', '┣': 'NES', '┫': 'NSW', '┳': 'ESW', '┻': 'NEW', '╋': 'NESW'};
  const light = {'─': '━', '│': '┃', '┌': '┏', '┐': '┓', '└': '┗', '┘': '┛', '├': '┣', '┤': '┫', '┬': '┳', '┴': '┻', '┼': '╋'};
  for (const [w, h] of [[20, 20], [30, 18]]) {
    const a = w / 2, b = h / 2, e = 1e-6;
    for (const [ch, arms] of [...Object.entries(ARMS), ...Object.entries(light).map(([l, hv]) => [l, ARMS[hv]])]) {
      const o = mosaicOutline(ch, w, h);
      assert.equal(o.polys.length, 1, `${ch} is one outline (so Outline only shows no seams)`);
      assert.ok(insidePiece(o, 0, 0), `${ch} centre`);
      const at = {N: [0, -b + e], E: [a - e, 0], S: [0, b - e], W: [-a + e, 0]};
      for (const [dir, [u, v]] of Object.entries(at)) assert.equal(insidePiece(o, u, v), arms.includes(dir), `${ch} ${w}×${h} edge ${dir}`);
      const heavy = Object.keys(ARMS).includes(ch), t = (heavy ? 0.12 : 0.05) * Math.min(w, h);
      assert.ok(!insidePiece(o, t + 0.01, t + 0.01) && insidePiece(o, t - 0.01, t - 0.01), `${ch} line weight`);
    }
    // Diagonals run corner to corner; with no gap the next cell's band meets them at the corner.
    const corner = {TL: [-a + e, -b + e], TR: [a - e, -b + e], BL: [-a + e, b - e], BR: [a - e, b - e]};
    for (const [ch, on] of [['╱', ['TR', 'BL']], ['╲', ['TL', 'BR']], ['╳', ['TL', 'TR', 'BL', 'BR']]]) {
      const o = mosaicOutline(ch, w, h);
      for (const [k, [u, v]] of Object.entries(corner)) assert.equal(insidePiece(o, u, v), on.includes(k), `${ch} corner ${k}`);
      assert.ok(insidePiece(o, 0, 0), `${ch} centre`);
    }
  }
  // Arrows point the way they say: the tip side of the centre is covered, the far side's edge is not.
  const dirs = {'→': [1, 0], '↘': [1, 1], '↓': [0, 1], '↙': [-1, 1], '←': [-1, 0], '↖': [-1, -1], '↑': [0, -1], '↗': [1, -1]};
  for (const [ch, [dx, dy]] of Object.entries(dirs)) {
    const o = mosaicOutline(ch, 20, 20), n = Math.hypot(dx, dy), tip = 8.2;
    assert.ok(insidePiece(o, (dx / n) * tip, (dy / n) * tip), `${ch} tip`);
    assert.ok(!insidePiece(o, (dx / n) * -9, (dy / n) * -9), `${ch} tail ends inside the cell`);
    // The head is wider than the tail.
    const px = -dy / n, py = dx / n;
    assert.ok(insidePiece(o, (dx / n) * 3 + px * 4, (dy / n) * 3 + py * 4) && !insidePiece(o, (dx / n) * -3 + px * 4, (dy / n) * -3 + py * 4), `${ch} head`);
  }
});

test('mosaic: layers draw the characters they can, the same on canvas and in SVG, with no font', () => {
  assert.deepEqual(mosaicPieces('a▚b▞→@'), ['▚', '▞', '→']);
  const layer = cleanLayer({shape: 'mosaic', chars: 'a▚▞→', mode: 'random', cut: 0, size: 20, gap: 0}), sc = sceneOf([layer]);
  assert.equal(glyphCount(layer), 3);
  const marks = layerMarks(layer, sc, envOf(sc));
  assert.ok(marks.length > 500 && marks.every(m => m.g >= 0 && m.g < 3) && new Set(marks.map(m => m.g)).size === 3);
  assert.equal(layerMarks(cleanLayer({shape: 'mosaic', chars: 'abc'}), sc, envOf(sc)).length, 0, 'nothing it can draw: no marks');
  // Canvas and SVG trace the same pieces.
  const ops = [];
  const rec = new Proxy({}, {get: (_, k) => (...a) => ops.push([k, ...a])});
  const pen = canvasPen(() => rec), svg = svgPen();
  for (const ch of Array.from(MOSAIC_CHARS)) {
    ops.length = 0;
    traceMosaic(pen, ch, 10, 20, 16, 12);
    traceMosaic(svg, ch, 10, 20, 16, 12);
    const d = svg.d();
    assert.equal(ops.filter(o => o[0] === 'moveTo').length, (d.match(/M/g) || []).length, `${ch} the same subpaths`);
  }
  const out = sceneSVG(sc, {width: 640, height: 400});
  assert.ok(/<g data-layer="Layer"><path d="M/.test(out) && !/<text/.test(out), 'Mosaic writes paths, not text');
  assert.equal(usesFont(sc), false, 'the HTML page needs no font for Mosaic');
  // Painting fills the pieces in batches, like shapes.
  const g = recordingContext();
  paintLayer(g, layer, sc, envOf(sc), {Path2D: StubPath});
  assert.ok(g.log.filter(o => o[0] === 'fill').length >= 1 && !g.log.some(o => o[0] === 'fillText'));
});

test('long bars: lines wider than the frame span every row with no seams, in any frame and size', () => {
  const cases = [[{aspect: 360, size: 3, x: 512}, '16:9', 1024], [{aspect: 360, size: 3, x: 512}, '9:16', 1024], [{aspect: MAX_ASPECT, size: 2}, 'led', 4096], [{aspect: MAX_ASPECT, size: 2}, '1:1', 256]];
  for (const [o, frame, units] of cases) {
    const lines = cleanLayer({shape: 'rect', gap: 5, mode: 'random', cut: 0, ...o});
    const sc = sceneOf([lines], {frame, units}), env = envOf(sc), rows = new Map();
    for (const m of layerMarks(lines, sc, env)) {
      if (!rows.has(m.y)) rows.set(m.y, []);
      rows.get(m.y).push([m.x - m.w / 2, m.x + m.w / 2]);
    }
    assert.ok(rows.size >= Math.floor(env.H / (lines.size + 5)), `${frame} ${units}: a line every row (${rows.size})`);
    for (const [y, spans] of rows) {
      spans.sort((p, q) => p[0] - q[0]);
      let reach = 0;
      for (const [x0, x1] of spans) { if (reach >= env.W) break; assert.ok(x0 <= reach + 1e-9, `${units}: row ${y} has a gap at ${reach}`); reach = Math.max(reach, x1); }
      assert.ok(reach >= env.W, `${units}: row ${y} reaches the right edge`);
    }
  }
});

/* ---------- the generator ---------- */
test('generator: 1,000 systems are valid, varied, and composed as carpet plus accents', () => {
  const seen = {shape: new Set(), mode: new Set(), zone: new Set(), count: new Set()};
  const brandColors = new Set(Object.values(BRAND));
  const glyphIds = STAND_IN_GLYPHS.map(g => g.id);
  for (let k = 0; k < 1000; k++) {
    const sys = randomSystem(k + 1, {glyphIds: k % 2 ? glyphIds : []}), sc = cleanScene(sys);
    assert.deepEqual(cleanScene(sc), sc);
    assert.deepEqual(JSON.parse(JSON.stringify(sc)), sc, 'a system reads back the same from JSON (no -0)');
    assert.deepEqual(sc.layers, sys.layers, 'generated layers are already clean');
    assert.ok(sys.layers.length >= 1 && sys.layers.length <= 6);
    assert.ok(sys.seed >= 0 && sys.seed <= 999999);
    seen.count.add(sys.layers.length);
    assert.equal(sys.layers[0].zone, 'full');
    assert.equal(sys.layers[0].density, 100);
    const fills = sys.layers.map(l => l.fill), set = BRAND_SETS.find(b => b.bg === sys.background);
    assert.ok(set, 'a brand background');
    assert.ok(fills.every(f => set.colors.includes(f)), 'fills from the set');
    if (sys.layers.length <= set.colors.length) assert.equal(new Set(fills).size, fills.length, 'no repeated fill while colors last');
    sys.layers.forEach((l, i) => {
      assert.ok(brandColors.has(l.fill));
      if (i) assert.ok(l.cut <= 90);
      if (l.shape === 'glyph') assert.ok(k % 2 && l.glyphs.length >= 1 && l.glyphs.every(g => glyphIds.includes(g)));
      seen.shape.add(l.shape); seen.mode.add(l.mode); seen.zone.add(l.zone);
    });
    assert.equal(new Set(sys.layers.map(l => l.name)).size, sys.layers.length, 'names differ');
  }
  assert.deepEqual([...seen.shape].sort(), Object.keys(SHAPES).sort());
  assert.deepEqual([...seen.mode].sort(), Object.keys(MODES).filter(m => m !== 'image').sort());
  assert.deepEqual([...seen.zone].sort(), Object.keys(ZONES).sort());
  assert.deepEqual([...seen.count].sort(), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(randomSystem(5), randomSystem(5), 'the same seed, the same system');
});

test('generator: other palettes split into a background and marks that stand out from it', () => {
  const rng = rngFrom(3), colors = ['#000000', '#ffffff', '#ff0000', '#101010'];
  for (let k = 0; k < 50; k++) {
    const p = paletteSet(rng, colors);
    assert.ok(p.bg === '#000000' || p.bg === '#ffffff');
    assert.ok(!p.colors.includes(p.bg) && p.colors.length >= 1);
    if (p.bg === '#000000') assert.ok(!p.colors.includes('#101010'), 'a near match of the background is left out');
  }
  const sys = randomSystem(9, {colors});
  assert.ok(colors.includes(sys.background) && sys.layers.every(l => colors.includes(l.fill)));
  const layer = randomLayer(rngFrom(1), {first: true});
  assert.equal(layer.zone, 'full');
});

/* ---------- starters ---------- */
test('starters: brand colors only, clean, every layer drawn, the frame kept', () => {
  const brand = new Set(Object.values(BRAND));
  assert.ok(STARTERS.length >= 8);
  assert.equal(new Set(STARTERS.map(s => s.id)).size, STARTERS.length);
  assert.ok(STARTERS.some(s => s.scene.motion && s.scene.motion !== 'none') && STARTERS.some(s => s.scene.layers.some(l => l.mouse)) && STARTERS.some(s => s.scene.layers.some(l => l.shape === 'glyph')));
  for (const st of STARTERS) {
    const sc = starterScene(st.id);
    assert.deepEqual(cleanScene(sc), sc, st.id);
    assert.ok(brand.has(sc.background), `${st.id} background`);
    const env = envOf(sc);
    for (const l of sc.layers) {
      assert.ok(brand.has(l.fill) && brand.has(l.stroke), `${st.id} ${l.name} colors`);
      assert.ok(layerMarks(l, sc, env).filter(m => touchesFrame(m, env.W, env.H)).length >= 15, `${st.id} ${l.name} draws`);
      if (l.shape === 'glyph') assert.ok(l.glyphs.every(g => STAND_IN_GLYPHS.some(s => s.id === g)), 'starter glyphs are stand-ins');
    }
    const kept = starterScene(st.id, {frame: 'led', units: 2000});
    assert.deepEqual([kept.frame, kept.units], ['led', 2000]);
  }
  const sets = glyphSets([{id: 'g1', svg: '<path/>'}, {id: 'mida-leaf', svg: '<circle/>'}]);
  assert.equal(sets.pick.length, 2);
  assert.equal(sets.draw.length, 2 + STAND_IN_GLYPHS.length - 1, "stand-ins stay drawable after GLYF's set arrives");
  assert.deepEqual(glyphSets(null).pick, STAND_IN_GLYPHS);
});

/* ---------- embeds ---------- */
test('HTML and React: the data cannot end its block, the font only when needed, pointer events only when needed', () => {
  const runtime = 'console.log("run")';
  const sc = cleanScene({frame: '4:3', layers: [{name: '</script><script>alert(1)</script>', shape: 'dot'}]});
  const html = patternHtml(sc, {runtime, font: 'data:font/woff2;base64,AAAA'});
  assert.equal((html.match(/<\/script>/gi) || []).length, 2, 'only the two real script blocks end');
  const data = JSON.parse(/<script type="application\/json" id="mida-data">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.deepEqual(data.scene, sc, 'the scene reads back');
  assert.ok(html.includes('calc(100vh * 1.33)') && html.includes(`background:${sc.background}`));
  assert.ok(!html.includes('@font-face') && !usesFont(sc), 'no characters: no font');
  const typed = cleanScene({layers: [{shape: 'ascii'}]});
  assert.ok(patternHtml(typed, {runtime, font: 'data:font/woff2;base64,AAAA'}).includes('@font-face{font-family:"JetBrains Mono";font-weight:700'));
  const glyphy = cleanScene({layers: [{shape: 'glyph', glyphs: ['mida-leaf', 'gone']}]});
  const gd = JSON.parse(/id="mida-data">([\s\S]*?)<\/script>/.exec(patternHtml(glyphy, {runtime, glyphs: Object.fromEntries(STAND_IN_GLYPHS.map(g => [g.id, g]))}))[1]);
  assert.deepEqual(Object.keys(gd.glyphs), ['mida-leaf'], 'only the glyphs in use, and only known ones');
  assert.ok(patternHtml(cleanScene({transparent: true}), {runtime}).includes('background:transparent'));
  assert.throws(() => patternHtml(sc, {}));
  const react = reactComponent(html, sc);
  assert.ok(react.startsWith('// A MIDA pattern') && react.includes('export default function MidaPattern()') && react.includes('pointerEvents: "none"'));
  assert.equal(JSON.parse(/srcDoc=\{(.*)\}\n/.exec(react)[1]), html, 'the page is in the component as a string');
  const follows = cleanScene({layers: [{mouse: true}]});
  assert.ok(usesPointer(follows) && reactComponent(html, follows).includes('pointerEvents: "auto"'));
});
