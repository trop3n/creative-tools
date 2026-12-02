// Run with `npm test -w @studio/jjaro`. Node checks of JJARO's cloth: every setup at every
// quality stays finite, hardly stretches, settles when there's no wind, doesn't pass through
// itself, survives rough handling; bending has the properties it should; the air slows a
// falling sheet as air does; and a frame's simulation stays within budget.
import {Cloth, SETUP_IDS, QUALITY, STEP} from '../src/engine/cloth.js';
import {Surface} from '../src/engine/surface.js';
import {piercings} from './pierce.mjs';

let fails = 0;
const fail = (...m) => { fails++; console.log('FAIL', ...m); };
const finite = c => c.pos.every(Number.isFinite);
const run = (c, seconds, frame = 1 / 60) => { for (let t = 0; t < seconds; t += frame) c.advance(frame); };

for (const setup of SETUP_IDS) {
  for (const [q, res] of Object.entries(QUALITY)) {
    const c = new Cloth({setup, res, seed: 7});
    run(c, 8);
    const sp = c.speed(), st = c.maxStretch();
    if (!finite(c)) fail(setup, q, 'non-finite positions');
    const sf = new Surface(c);
    sf.update();
    if (![sf.pos, sf.nrm, sf.tan].every(a => a.every(Number.isFinite))) fail(setup, q, 'non-finite drawn surface');
    // The drawn surface passes through every particle.
    const R = sf.R, k = (R - 1) / (c.W - 1);
    for (const [x, y] of [[0, 0], [c.W - 1, c.W - 1], [c.W >> 1, c.W >> 2]]) {
      const a = (y * c.W + x) * 3, b = (y * k * R + x * k) * 3;
      if (Math.hypot(c.pos[a] - sf.pos[b], c.pos[a + 1] - sf.pos[b + 1], c.pos[a + 2] - sf.pos[b + 2]) > 1e-5) fail(setup, q, 'surface misses particle', x, y);
    }
    // Cloth stretches a few percent under its own weight, not like rubber.
    if (st > 1.08) fail(setup, q, `overstretched ×${st.toFixed(3)}`);
    // Sheet edges crossing a triangle: folds stay apart in every setup (the heap once had 8,800).
    const cross = piercings(c);
    if (cross > 0) fail(setup, q, `passes through itself: ${cross} crossing edges`);
    if (setup !== 'float' && sp > 0.05) fail(setup, q, `still moving after 8 s: ${sp.toFixed(3)} u/s`);
    console.log(`${setup.padEnd(8)} ${q.padEnd(6)} speed ${sp.toFixed(4)}  stretch ×${st.toFixed(3)}  crossings ${cross}`);
  }
}

// Bending. The residual at each vertex is the cotangent-weighted sum of the vectors to its
// neighbours (see cloth.js): zero on a flat sheet however the sheet is stretched, and on a
// bent sheet a reading of the curvature whose energy over the sheet is the thin-plate energy.
{
  const c = new Cloth({setup: 'float', res: 41, seed: 1}), W = c.W, h = c.h, r = [0, 0, 0];
  const shape = f => { for (let i = 0; i < c.N; i++) { const x = (i % W) * h, y = ((i / W) | 0) * h; const [X, Y, Z] = f(x, y); c.pos[i * 3] = X; c.pos[i * 3 + 1] = Y; c.pos[i * 3 + 2] = Z; } };
  const worst = () => { let m = 0; for (let i = 0; i < c.N; i++) if (c.bComp[i] > 0) m = Math.max(m, Math.hypot(...c.bendResidual(i, r))); return m; };
  const energy = () => { let E = 0; for (let i = 0; i < c.N; i++) if (c.bComp[i] > 0) { c.bendResidual(i, r); E += 0.5 * c.bComp[i] * (r[0] * r[0] + r[1] * r[1] + r[2] * r[2]); } return E; };
  shape((x, y) => [1.3 * x + 5, 0.7 * y - 2, 0.1 * x + 0.05 * y + 1]); // stretched, sheared and moved
  if (worst() * h > 1e-5) fail('bending', `a flat, stretched sheet resists bending: residual ${worst().toExponential(2)}`);
  // A cylinder of radius R: kB/2 × width × length × curvature² with kB = 1, over the interior.
  for (const R of [0.25, 0.5, 1, 2, 4]) {
    shape((x, y) => [R * Math.sin(x / R), y, R * (1 - Math.cos(x / R))]);
    const Lin = 2 - 2 * h, ratio = energy() / (0.5 * Lin * Lin / (R * R));
    if (Math.abs(ratio - 1) > 0.15) fail('bending', `cylinder R=${R}: energy ×${ratio.toFixed(3)} of the thin-plate energy`);
  }
  // A crease springs back in proportion to the Stiffness slider: two flat panels hinged along
  // one line, nothing else pulling (the panels have the sheet's own length). Silk (1e-5 N·m)
  // keeps a fold, paper (2e-4) straightens slowly, stiff card (1e-2) at once.
  const angle = d => { let zh = 0, zf = 0, xh = 0, xf = 0, n = 0; for (let i = 0; i < d.N; i++) { const gx = i % d.W; if (gx === d.W >> 1) { zh += d.pos[i * 3 + 2]; xh += d.pos[i * 3]; n++; } if (gx === d.W - 1) { zf += d.pos[i * 3 + 2]; xf += d.pos[i * 3]; } } return Math.atan2(zf / n - zh / n, xf / n - xh / n); };
  const left = {};
  for (const bend of [0, 0.3, 1]) {
    const d = new Cloth({setup: 'drape', res: 31, seed: 2});
    d.params.bend = bend;
    Object.assign(d.scene, {gravity: 0, ball: null, floor: null});
    const a = 40 * Math.PI / 180;
    for (let i = 0; i < d.N; i++) { const x0 = (i % d.W) * d.h, y = ((i / d.W) | 0) * d.h, t = Math.max(0, x0 - 1); d.pos[i * 3] = Math.min(x0, 1) + t * Math.cos(a); d.pos[i * 3 + 1] = y; d.pos[i * 3 + 2] = t * Math.sin(a); }
    const a0 = angle(d);
    run(d, 2);
    left[bend] = angle(d) / a0;
  }
  console.log(`bending: the share of a 40° crease left after 2 s, by stiffness: ${Object.entries(left).map(([k, v]) => `${k}: ${v.toFixed(3)}`).join('  ')}`);
  if (!(left[0] > 0.9)) fail('bending', `silk (0) straightens a crease: ${left[0].toFixed(2)} left`);
  if (!(left[0.3] > 0.8 && left[0.3] < 1)) fail('bending', `paper (0.3) leaves ${left[0.3].toFixed(2)} of a crease after 2 s`);
  if (!(left[1] < 0.7)) fail('bending', `card (1) leaves ${left[1].toFixed(2)} of a crease after 2 s`);
}

// Air. A sheet broadside to its fall settles near 1.6 m/s (2 m square, 0.2 kg/m²), far under
// free fall, and the wind pushes harder as it rises.
{
  const c = new Cloth({setup: 'drape', res: QUALITY.medium, seed: 1}); // a flat sheet; without the ball and the floor it just falls
  Object.assign(c.scene, {ball: null, floor: null});
  run(c, 1.5);
  const sp = c.speed();
  console.log(`air: a falling sheet's mean speed after 1.5 s ${sp.toFixed(2)} m/s (free fall ${(9.8 * 1.5).toFixed(1)})`);
  if (!(sp > 1 && sp < 2.5)) fail('air', `a falling sheet moves at ${sp.toFixed(2)} m/s after 1.5 s`);
  const lift = wind => { const d = new Cloth({setup: 'corners', res: QUALITY.low, seed: 1}); d.params.wind = wind; run(d, 3); let z = 0; for (let i = 0; i < d.N; i++) z += d.pos[i * 3 + 2]; return z / d.N; };
  const z1 = lift(1), z4 = lift(0.25), z0 = lift(0);
  console.log(`air: the hanging sheet's mean lift at wind 0, 0.25 and 1: ${z0.toFixed(3)} ${z4.toFixed(3)} ${z1.toFixed(3)}`);
  if (!(z1 > z4 && z4 > z0)) fail('air', 'the wind does not push harder as it rises');
}

// The hand can't fling cloth: however fast the pointer moves, the cloth it holds follows at a
// bounded speed.
{
  const c = new Cloth({setup: 'float', res: QUALITY.low, seed: 1});
  const mid = (c.W >> 1) * c.W + (c.W >> 1);
  const p = [c.pos[mid * 3], c.pos[mid * 3 + 1], c.pos[mid * 3 + 2]];
  c.grabStart(mid, p);
  c.grabMove([p[0] + 50, p[1], p[2]]);
  c.advance(STEP);
  const moved = Math.hypot(c.pos[mid * 3] - p[0], c.pos[mid * 3 + 1] - p[1], c.pos[mid * 3 + 2] - p[2]) / STEP;
  console.log(`grab: a pointer 50 m away moves the cloth it holds at ${moved.toFixed(2)} m/s`);
  if (moved > 4.1) fail('grab', `the hand moved the cloth at ${moved.toFixed(1)} m/s`);
}

// Rough handling: maximum wind, gusts, heavy gravity, floppy and stiff, a wild drag.
for (const setup of SETUP_IDS) {
  for (const bend of [0, 1]) {
    const c = new Cloth({setup, res: QUALITY.high, seed: 3});
    Object.assign(c.params, {wind: 1, gravity: 2, bend});
    const mid = (c.W >> 1) * c.W + (c.W >> 1);
    c.grabStart(mid, [c.pos[mid * 3], c.pos[mid * 3 + 1], c.pos[mid * 3 + 2]]);
    for (let f = 0; f < 240; f++) {
      if (f % 60 === 0) c.gust();
      c.grabMove([Math.sin(f * 0.3) * 2.5, Math.cos(f * 0.21) * 2, Math.sin(f * 0.17) * 2]);
      c.advance(1 / 60);
    }
    c.grabEnd();
    run(c, 4);
    if (!finite(c)) fail(setup, bend, 'non-finite after rough handling');
    const st = c.maxStretch(), cross = piercings(c);
    if (st > 1.15) fail(setup, bend, `torn apart after rough handling ×${st.toFixed(2)}`);
    if (cross > 0) fail(setup, bend, `passes through itself after rough handling: ${cross} crossing edges`);
  }
}

// Budget: one 60 fps frame (two steps) at high quality, the slowest setups. The cloth is timed
// against a reference kernel measured in the same run, frame by frame: when other programs are
// busy the machine slows both about equally, so the ratio holds (within 40%, even with twice
// as many busy processes as threads), where a plain time limit failed whenever the machine was
// busy. The budgets are the December 2026 solver's idle ratios plus 40%: about 7 ms a frame
// on the desktop, of a 16.7 ms frame.
const REF_W = 48;
const refPos = new Float64Array(REF_W * REF_W * 3);
for (let i = 0; i < REF_W * REF_W; i++) { refPos[i * 3] = (i % REF_W) * 0.04; refPos[i * 3 + 1] = ((i / REF_W) | 0) * 0.04; refPos[i * 3 + 2] = Math.sin(i) * 0.01; }
const refEdges = [];
for (let y = 0; y < REF_W; y++) for (let x = 0; x < REF_W; x++) { const i = y * REF_W + x; if (x + 1 < REF_W) refEdges.push(i, i + 1); if (y + 1 < REF_W) refEdges.push(i, i + REF_W); if (x + 1 < REF_W && y + 1 < REF_W) refEdges.push(i, i + REF_W + 1, i + 1, i + REF_W); }
const refIdx = Int32Array.from(refEdges), refM = refIdx.length / 2;
function reference() {
  // Twenty passes of distance constraints over a cloth-sized grid: the kernel the cloth spends its time in.
  for (let it = 0; it < 20; it++) for (let c = 0; c < refM; c++) {
    const i = refIdx[c * 2] * 3, j = refIdx[c * 2 + 1] * 3;
    const dx = refPos[j] - refPos[i], dy = refPos[j + 1] - refPos[i + 1], dz = refPos[j + 2] - refPos[i + 2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-9, k = (d - 0.04) / d * 0.25;
    refPos[i] += dx * k; refPos[i + 1] += dy * k; refPos[i + 2] += dz * k; refPos[j] -= dx * k; refPos[j + 1] -= dy * k; refPos[j + 2] -= dz * k;
  }
}
const BUDGET = {heap: 4.4, drape: 4.7, edge: 4.2}; // reference kernels per frame
for (const setup of ['heap', 'drape', 'edge']) {
  const c = new Cloth({setup, res: QUALITY.high, seed: 1});
  c.params.wind = 0.5;
  run(c, 1);
  for (let f = 0; f < 10; f++) reference();
  let cloth = 0, ref = 0;
  for (let f = 0; f < 120; f++) {
    let t = performance.now(); c.advance(1 / 60); cloth += performance.now() - t;
    t = performance.now(); reference(); ref += performance.now() - t;
  }
  const ratio = cloth / ref, ms = cloth / 120;
  console.log(`${setup} high: ${ms.toFixed(2)} ms per frame, ${(ratio / BUDGET[setup] * 100).toFixed(0)}% of budget (${ratio.toFixed(2)} of ${BUDGET[setup]} reference kernels)`);
  if (!(ratio < BUDGET[setup])) fail(setup, `too slow: ${ratio.toFixed(2)} reference kernels per frame, budget ${BUDGET[setup]}`);
  if (ms > 60) fail(setup, `far too slow even for a busy machine: ${ms.toFixed(1)} ms per frame`);
}
if (Math.abs(STEP - 1 / 120) > 1e-9) fail('step changed');

console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
