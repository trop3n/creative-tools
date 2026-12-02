// JJARO's cloth: a square sheet of particles with velocity, held together by distance
// constraints (structural and shear), long-range attachments to the pins and thin-plate
// bending. Solved with XPBD (Macklin, Müller and Chentanez, 2016) in small steps (the
// same authors, 2019): a fixed 120 Hz step run as several substeps with one constraint pass
// each, so the sheet hardly stretches however few passes run. The forces are physical ones:
// gravity, air drag on each triangle, and friction where the sheet touches something.
// Framework-free, so the Node checks can run it.

export const STEP = 1 / 120; // fixed simulation step, seconds
const SUBSTEPS = 10; // per step, one constraint pass each
const SIZE = 2; // the sheet's width and height, in metres
const MAX_STEPS = 4; // per frame, so one slow frame can't snowball
const GUST_SECONDS = 1.4;
const MASS_PER_AREA = 0.2; // kg/m²: a lined foil cloth (a cotton sheet is 0.2–0.3, silk 0.05–0.1)
const AIR = 1.2; // kg/m³
const DRAG = 1.2; // drag coefficient of a sheet broadside to the air
const SKIN = 0.08; // drag coefficient along the sheet
const AIR_LINEAR = 0.15; // N·s/m³: viscous damping, so a swing halves in about a second
const WIND_SPEED = 1; // m/s of air at wind 1; the push grows with the slider
const DAMPING = 0.05; // of the velocity per second, so nothing drifts forever
const VMAX = 8; // m/s
const SHEAR = 300; // N/m: a diagonal's stiffness (the grid's edges are effectively rigid)
const FLOOR_FRICTION = {still: 0.6, sliding: 0.5}; // cloth on the floor
const BALL_FRICTION = {still: 1.5, sliding: 1.2}; // cloth on the ball, which grips like rubber so the drape stays put
const SELF_RADIUS = 0.9; // of the particle spacing: how far apart folds are kept
const SELF_SLIDE = 0.6; // of the sliding between touching folds, removed per substep
const GRAB_SPEED = 4; // m/s: the fastest the hand can move the cloth it holds
// Bending stiffness in N·m over the Stiffness slider: silk to stiff card (paper is about
// 2e-4, the default). Above about 0.02 the force, which is explicit, buzzes at the mesh scale.
const BEND_SOFT = 1e-5, BEND_STIFF = 1e-2;
const COT_EPS = 1e-9;

export const SETUPS = [
  {id: 'corners', name: 'Hung by two corners'},
  {id: 'edge', name: 'Hung along one edge'},
  {id: 'drape', name: 'Draped over a ball'},
  {id: 'heap', name: 'Dropped in a heap'},
  {id: 'float', name: 'Floating'},
];
export const SETUP_IDS = SETUPS.map(s => s.id);
/** Particles along each side, by quality. */
export const QUALITY = {low: 28, medium: 38, high: 48};

/** Seeded random numbers in 0..1 (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bending stiffness (N·m) for the Stiffness slider, 0..1. */
export const bending = k => BEND_SOFT * Math.pow(BEND_STIFF / BEND_SOFT, Math.min(1, Math.max(0, k)));

/**
 * What each setup puts in the scene: a floor height, a ball, where the camera looks, how much
 * of the scene it frames (half-height), how far it looks down (degrees), and that the sheet
 * must keep its folds apart (every setup does now). The heap starts held at a point off its middle and is
 * let go after `letGo` seconds.
 */
function sceneFor(setup) {
  switch (setup) {
    case 'drape': return {floor: -0.8, ball: {c: [0, -0.25, 0], r: 0.55}, target: [0, -0.3, 0], half: 1.3, lift: 8, gravity: 1, selfHit: true};
    case 'heap': return {floor: -0.8, ball: null, target: [0, -0.45, 0], half: 0.95, lift: 22, gravity: 1, selfHit: true, letGo: 0.6};
    case 'float': return {floor: null, ball: null, target: [0, 0, 0], half: 1.45, lift: 0, gravity: 0, selfHit: true};
    default: return {floor: null, ball: null, target: [0, 0, 0], half: 1.45, lift: 0, gravity: 1, selfHit: true};
  }
}

const hash3 = (x, y, z) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;

export class Cloth {
  /** setup: one of SETUP_IDS; res: particles per side; seed: shapes the start and the wind. */
  constructor({setup = 'corners', res = QUALITY.medium, seed = 1} = {}) {
    const W = Math.max(4, Math.round(res)), N = W * W, h = SIZE / (W - 1);
    Object.assign(this, {setup, W, N, h, seed, time: 0, acc: 0, gustAt: -1e9, grab: null, held: -1});
    this.scene = sceneFor(setup);
    this.releaseAt = this.scene.letGo ?? -1;
    // bend: 0..1 sets the bending stiffness (see `bending`); gravity scales g; wind is the slider.
    this.params = {gravity: 1, bend: 0.3, wind: 0};
    this.pos = new Float64Array(N * 3);
    this.prev = new Float64Array(N * 3); // where the particles were at the start of the step
    this.vel = new Float64Array(N * 3);
    this.accel = new Float64Array(N * 3); // this step's accelerations
    this.sub0 = new Float64Array(N * 3); // where the particles were at the start of the substep
    this.vsub = new Float64Array(N * 3); // and how fast they went
    this.bforce = new Float64Array(N * 3); // the bending forces, as accelerations
    this.nrm = new Float64Array(N * 3);
    this.mass = new Float64Array(N);
    this.inv = new Float64Array(N).fill(1); // inverse mass: 0 = pinned
    this.uv = new Float32Array(N * 2);
    this.pad = h * 0.35; // how far above the floor and the ball the particles are kept
    this.selfR = h * SELF_RADIUS;
    this.hitN = new Float64Array(N); // this substep's push out of the floor or the ball
    this.cnx = new Float64Array(N), this.cny = new Float64Array(N), this.cnz = new Float64Array(N); // and its normal
    this.csurf = new Uint8Array(N); // 1 = the floor, 2 = the ball
    this.pairs = new Int32Array(N * 24); // particles of other folds that might touch
    this.pairCount = 0;
    this.touch = new Int32Array(N * 8); // pairs in contact this substep
    this.touchCount = 0;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      this.uv[i * 2] = x / (W - 1); this.uv[i * 2 + 1] = y / (W - 1);
    }
    this.#constraints();
    this.#triangles();
    this.#place(rng(seed));
    this.#masses();
    this.#bending();
    this.#tethers();
    this.#selfHash();
    this.#settleStart();
    this.prev.set(this.pos);
    this.normals();
  }

  /**
   * Take the slack out of the starting shape with a few passes of the distance constraints,
   * so that the first step doesn't start with a jolt. What's left (the gathered top row of a
   * hanging sheet, say) buckles as it should once the sheet moves.
   */
  #settleStart() {
    const h = STEP / SUBSTEPS, cShear = 1 / SHEAR / (h * h);
    for (let it = 0; it < 8; it++) { this.#distances(cShear); this.#tether(); }
  }

  #constraints() {
    const {W, h} = this, ab = [], len = [], kind = [];
    const add = (a, b, d, k) => { ab.push(a, b); len.push(d); kind.push(k); };
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (x + 1 < W) add(i, i + 1, h, 0);
      if (y + 1 < W) add(i, i + W, h, 0);
      if (x + 1 < W && y + 1 < W) { add(i, i + W + 1, h * Math.SQRT2, 1); add(i + 1, i + W, h * Math.SQRT2, 1); }
    }
    this.cab = Int32Array.from(ab);
    this.clen = Float64Array.from(len);
    this.ckind = Uint8Array.from(kind);
  }

  #triangles() {
    const {W} = this, idx = [];
    for (let y = 0; y + 1 < W; y++) for (let x = 0; x + 1 < W; x++) {
      const a = y * W + x, b = a + 1, c = a + W, d = c + 1;
      // Alternate the diagonal so the mesh has no grain in one direction.
      if ((x + y) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b);
    }
    this.index = Uint32Array.from(idx);
  }

  /** Starting positions and pins for the setup. */
  #place(R) {
    const {W, pos, inv, setup, h} = this;
    const phase = R() * Math.PI * 2, spin = R() * Math.PI * 2;
    const put = (i, x, y, z) => { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; };
    // The gathered curtain's top row: the direction turns sinusoidally along the cloth (five
    // periods, ±61°), so the row spans 72% of the sheet's width.
    const rowX = [0], rowZ = [0];
    for (let k = 1; k < W; k++) {
      const a = 1.06 * Math.sin(2 * Math.PI * (k * h) / 0.8 + phase);
      rowX.push(rowX[k - 1] + h * Math.cos(a)); rowZ.push(rowZ[k - 1] + h * Math.sin(a));
    }
    const shift = (rowX[W - 1] - rowX[0]) / 2;
    for (let k = 0; k < W; k++) rowX[k] -= shift;
    for (let gy = 0; gy < W; gy++) for (let gx = 0; gx < W; gx++) {
      const i = gy * W + gx, u = gx / (W - 1), v = gy / (W - 1);
      const jitter = (R() - 0.5) * 2e-4;
      if (setup === 'corners') {
        put(i, (u * 2 - 1) * 0.8, 1 - v * 2, 0.04 * Math.sin(u * Math.PI * 2 + phase) + jitter);
      } else if (setup === 'edge') {
        // A curtain gathered into five soft pleats. The top row follows a curve of the sheet's
        // own length, one spacing per particle, so no link starts stretched; each column hangs
        // straight down from its particle in it.
        put(i, rowX[gx], 1 - v * 2, rowZ[gx] + jitter);
      } else if (setup === 'drape') {
        const x = u * 2 - 1, z = v * 2 - 1, c = Math.cos(spin * 0.25), s = Math.sin(spin * 0.25);
        put(i, x * c - z * s + 0.08, 0.6 + jitter, x * s + z * c - 0.05);
      } else if (setup === 'heap') {
        // Held up at a point off its middle, flat but for a wave; let go, it collapses into a heap.
        const x = u * 2 - 1, z = v * 2 - 1;
        put(i, x, 0.3 + 0.05 * Math.sin(x * 2.2 + phase) * Math.cos(z * 1.9 - phase) + jitter, z);
      } else { // float
        const x = u * 2 - 1, y = 1 - v * 2;
        put(i, x, y, 0.08 * Math.sin(x * 1.7 + phase) * Math.cos(y * 1.3) + jitter);
      }
    }
    if (setup === 'corners') { inv[0] = 0; inv[W - 1] = 0; }
    if (setup === 'edge') for (let x = 0; x < W; x++) inv[x] = 0;
    if (setup === 'heap') {
      const hx = Math.round((1 + 0.35 * Math.cos(spin)) / 2 * (W - 1)), hz = Math.round((1 + 0.35 * Math.sin(spin)) / 2 * (W - 1));
      this.held = hz * W + hx; inv[this.held] = 0;
    }
  }

  /** Each particle carries a third of every triangle around it. Pins keep no inverse mass. */
  #masses() {
    const {W, N, index, mass} = this, h = this.h;
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t], b = index[t + 1], c = index[t + 2];
      const ax = (a % W) * h, ay = ((a / W) | 0) * h, bx = (b % W) * h, by = ((b / W) | 0) * h, cx = (c % W) * h, cy = ((c / W) | 0) * h;
      const area = 0.5 * Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) * MASS_PER_AREA / 3;
      mass[a] += area; mass[b] += area; mass[c] += area;
    }
    for (let i = 0; i < N; i++) if (this.inv[i] !== 0) this.inv[i] = 1 / mass[i];
  }

  /**
   * Bending: at every interior vertex, the cotangent-weighted sum of the vectors to its
   * neighbours should be zero. For a flat sheet that sum is zero whatever affine stretch or
   * shear it gets (cotangent weights have "linear precision"), so unlike a spring between
   * second neighbours this resists folding alone, and its size doesn't depend on the mesh
   * spacing. The sum is also the discrete mean-curvature vector (Meyer, Desbrun, Schröder and
   * Barr, 2003), so an energy of kB/2 × area × |sum|² stands in for the thin-plate energy
   * kB/2 × ∫ κ² dA. Bending is then the force that energy exerts, -kB times its gradient,
   * evaluated every substep in #bendForce. (Projecting each vertex's sum to zero as an XPBD
   * constraint was tried first: the constraints share particles, and the projections fought
   * each other, raising the energy.)
   */
  #bending() {
    const {W, N, index, mass} = this, h = this.h;
    // cot(angle at p) in triangle (p, i, a) = (i - p) . (a - p) / (2 × the triangle's area).
    const cot = new Map(); // edge (min, max) -> that, summed over its triangles
    const flat = i => [(i % W) * h, ((i / W) | 0) * h];
    for (let t = 0; t < index.length; t += 3) {
      for (let k = 0; k < 3; k++) {
        const p = index[t + k], i = index[t + (k + 1) % 3], a = index[t + (k + 2) % 3];
        const [px, py] = flat(p), [ix, iy] = flat(i), [ax, ay] = flat(a);
        const ux = ix - px, uy = iy - py, vx = ax - px, vy = ay - py;
        const d = ux * vx + uy * vy, n = Math.hypot(ux, uy) * Math.hypot(vx, vy), area2 = Math.abs(ux * vy - uy * vx);
        const key = Math.min(i, a) * N + Math.max(i, a); // a right angle is exactly zero
        cot.set(key, (cot.get(key) || 0) + (Math.abs(d) < COT_EPS * n || area2 < 1e-18 ? 0 : d / area2));
      }
    }
    const start = new Int32Array(N + 1), node = [], weight = [];
    const area = new Float64Array(N), comp = new Float64Array(N);
    for (let i = 0; i < N; i++) area[i] = mass[i] / MASS_PER_AREA;
    const neighbours = Array.from({length: N}, () => []);
    for (const key of cot.keys()) {
      const i = Math.floor(key / N), a = key % N;
      neighbours[i].push(a); neighbours[a].push(i);
    }
    for (let i = 0; i < N; i++) {
      start[i] = node.length;
      const x = i % W, y = (i / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === W - 1) continue; // no stencil at the edge
      let sum = 0;
      for (const a of neighbours[i]) {
        const c = cot.get(Math.min(i, a) * N + Math.max(i, a));
        node.push(a); weight.push(-c / (2 * area[i])); sum += c;
      }
      node.push(i); weight.push(sum / (2 * area[i]));
      // What the stencil reads for a cylinder of curvature 1 along x and along y: 2 when exact.
      let kx = 0, ky = 0;
      for (let k = start[i]; k < node.length; k++) {
        const [ax, ay] = flat(node[k]), m = weight[k];
        kx += m * ax * ax / 2; ky += m * ay * ay / 2;
      }
      // The energy is kB/2 × |sum|² × (4 × area / reading²): its force is -kB × that × the gradient.
      comp[i] = 4 * area[i] / (Math.abs(kx) + Math.abs(ky)) ** 2;
    }
    start[N] = node.length;
    this.bStart = start;
    this.bNode = Int32Array.from(node);
    this.bWeight = Float64Array.from(weight);
    this.bComp = comp;
  }

  #selfHash() {
    const N = this.N, T = 1 << Math.ceil(Math.log2(N * 4));
    this.hashHead = new Int32Array(T);
    this.hashNext = new Int32Array(N);
    this.cellX = new Int32Array(N); this.cellY = new Int32Array(N); this.cellZ = new Int32Array(N);
  }

  /**
   * Long-range attachments (Kim, Chentanez and Müller, 2012): each particle is tied to
   * its two nearest pins by a one-sided limit, its distance from them on the flat sheet.
   * Hanging cloth then can't sag out of shape however few iterations run.
   */
  #tethers() {
    const {N, W, inv, h} = this;
    const pins = [];
    for (let i = 0; i < N; i++) if (inv[i] === 0) pins.push(i);
    this.tie = new Int32Array(N * 2).fill(-1);
    this.tieLen = new Float64Array(N * 2);
    this.tied = pins.length > 0;
    if (!this.tied) return;
    for (let i = 0; i < N; i++) {
      if (inv[i] === 0) continue;
      const xi = i % W, yi = (i / W) | 0;
      let b0 = -1, d0 = Infinity, b1 = -1, d1 = Infinity;
      for (const p of pins) {
        const d = Math.hypot((p % W) - xi, ((p / W) | 0) - yi) * h;
        if (d < d0) { b1 = b0; d1 = d0; b0 = p; d0 = d; } else if (d < d1) { b1 = p; d1 = d; }
      }
      this.tie[i * 2] = b0; this.tieLen[i * 2] = d0;
      this.tie[i * 2 + 1] = b1; this.tieLen[i * 2 + 1] = d1;
    }
  }

  /** The heap's held point lets go. */
  #release() {
    this.releaseAt = -1;
    this.inv[this.held] = 1 / this.mass[this.held];
    this.tied = false;
  }

  /** Air velocity (m/s) at a point and time: a steady flow toward the camera plus slow turbulence. */
  #wind(x, y, z, t, out) {
    const k = this.params.wind;
    if (k <= 0) { out[0] = out[1] = out[2] = 0; return; }
    const gust = 1 + 0.73 * Math.max(0, 1 - (t - this.gustAt) / GUST_SECONDS); // three times the push at its peak
    const s = this.seed * 0.001;
    const speed = WIND_SPEED * Math.sqrt(k) * gust;
    const base = speed * (0.75 + 0.25 * Math.sin(t * 0.7 + s));
    out[0] = base * 0.25 + 0.45 * speed * Math.sin(y * 1.9 + t * 1.3 + s) * Math.cos(z * 1.1 - t * 0.5);
    out[1] = 0.22 * speed * Math.sin(x * 2.3 - t * 1.1 + s * 2);
    out[2] = base + 0.45 * speed * Math.sin(x * 1.7 + y * 0.9 - t * 1.6 + s * 3);
  }

  /** This step's accelerations: gravity, air on every triangle, and the floating sheet's recentring pull. */
  #forces() {
    const {N, pos, vel, accel, inv, index, scene, params} = this;
    const gy = -9.8 * params.gravity * scene.gravity;
    accel.fill(0);
    for (let i = 0; i < N; i++) accel[i * 3 + 1] += gy;
    if (this.setup === 'float') {
      // Floating cloth is pulled gently back to the middle so it stays in view.
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < N; i++) { cx += pos[i * 3]; cy += pos[i * 3 + 1]; cz += pos[i * 3 + 2]; }
      cx = 0.8 * cx / N; cy = 0.8 * cy / N; cz = 0.8 * cz / N;
      for (let i = 0; i < N; i++) { accel[i * 3] -= cx; accel[i * 3 + 1] -= cy; accel[i * 3 + 2] -= cz; }
    }
    const w = [0, 0, 0], k = 0.5 * AIR;
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len < 1e-12) continue;
      const area = len * 0.5; // the normal's length is twice the area
      const ex = nx / len, ey = ny / len, ez = nz / len;
      this.#wind((pos[a] + pos[b] + pos[c]) / 3, (pos[a + 1] + pos[b + 1] + pos[c + 1]) / 3, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3, this.time, w);
      const rx = (vel[a] + vel[b] + vel[c]) / 3 - w[0], ry = (vel[a + 1] + vel[b + 1] + vel[c + 1]) / 3 - w[1], rz = (vel[a + 2] + vel[b + 2] + vel[c + 2]) / 3 - w[2];
      const rn = rx * ex + ry * ey + rz * ez; // through the sheet
      const tx = rx - rn * ex, ty = ry - rn * ey, tz = rz - rn * ez, tn = Math.sqrt(tx * tx + ty * ty + tz * tz); // along it
      // Force / area = -[k DRAG |rn| + AIR_LINEAR] rn e - [k SKIN tn + AIR_LINEAR] t
      const fn = -(k * DRAG * Math.abs(rn) + AIR_LINEAR) * rn * area;
      const ft = -(k * SKIN * tn + AIR_LINEAR) * area;
      const fx = fn * ex + ft * tx, fy = fn * ey + ft * ty, fz = fn * ez + ft * tz;
      for (const p of [a, b, c]) {
        const wi = inv[p / 3] / 3;
        accel[p] += fx * wi; accel[p + 1] += fy * wi; accel[p + 2] += fz * wi;
      }
    }
  }

  /** Run the simulation forward by a frame's worth of real time. */
  advance(dt) {
    this.acc = Math.min(this.acc + dt, MAX_STEPS * STEP);
    while (this.acc >= STEP) { this.step(); this.acc -= STEP; }
  }

  step() {
    const {N, pos, vel, inv, scene, params, hitN} = this;
    if (this.releaseAt >= 0 && this.time >= this.releaseAt) this.#release();
    const h = STEP / SUBSTEPS, ih = 1 / h;
    this.prev.set(pos);
    this.#forces();
    if (scene.selfHit) this.#neighbours();
    const cShear = 1 / SHEAR / (h * h); // the diagonals' compliance over h²; the grid's edges are rigid
    const kB = bending(params.bend), r = this.selfR, r2 = r * r;
    for (let s = 0; s < SUBSTEPS; s++) {
      // Predict from the velocity under this substep's forces, keeping where each particle
      // was and how fast it went.
      this.sub0.set(pos);
      this.vsub.set(vel);
      this.#bendForce(kB, this.bforce);
      for (let i = 0; i < N; i++) {
        if (!inv[i]) continue;
        const j = i * 3;
        vel[j] += (this.accel[j] + this.bforce[j]) * h; vel[j + 1] += (this.accel[j + 1] + this.bforce[j + 1]) * h; vel[j + 2] += (this.accel[j + 2] + this.bforce[j + 2]) * h;
        pos[j] += vel[j] * h; pos[j + 1] += vel[j + 1] * h; pos[j + 2] += vel[j + 2] * h;
      }
      this.#applyGrab(h);
      hitN.fill(0);
      this.#collide(true);
      if (scene.selfHit) this.#repel(r, r2);
      // The constraints have the last word, so a push never leaves a link stretched; the floor
      // and the ball are enforced once more after them.
      this.#distances(cShear);
      this.#tether();
      this.#collide(false);
      // The velocity is where the constraints left each particle. A position projection makes
      // a particle overshoot its rest length next substep and correct back, a seesaw from one
      // substep to the next that nothing damps and that grows; keeping a fifth of the velocity
      // it had before the constraints steadies it without slowing anything visible.
      const {vsub} = this;
      for (let i = 0; i < N; i++) {
        if (!inv[i]) continue;
        const j = i * 3;
        let vx = 0.8 * (pos[j] - this.sub0[j]) * ih + 0.2 * vsub[j], vy = 0.8 * (pos[j + 1] - this.sub0[j + 1]) * ih + 0.2 * vsub[j + 1], vz = 0.8 * (pos[j + 2] - this.sub0[j + 2]) * ih + 0.2 * vsub[j + 2];
        const sp = Math.sqrt(vx * vx + vy * vy + vz * vz);
        if (sp > VMAX) { const k = VMAX / sp; vx *= k; vy *= k; vz *= k; }
        vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz;
      }
      this.#friction(h);
      if (scene.selfHit) this.#slide();
    }
    const keep = 1 - DAMPING * STEP;
    for (let j = 0; j < N * 3; j++) vel[j] *= keep;
    this.time += STEP;
  }

  /** Distance constraints with compliance (XPBD): one pass in Gauss–Seidel order. */
  #distances(cShear) {
    const {pos, inv, cab, clen, ckind} = this;
    for (let c = 0, n = clen.length; c < n; c++) {
      const a = cab[c * 2], b = cab[c * 2 + 1], wa = inv[a], wb = inv[b], ws = wa + wb;
      if (ws === 0) continue;
      const ia = a * 3, ib = b * 3;
      const dx = pos[ib] - pos[ia], dy = pos[ib + 1] - pos[ia + 1], dz = pos[ib + 2] - pos[ia + 2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < 1e-9) continue;
      const s = (d - clen[c]) / (d * (ws + (ckind[c] ? cShear : 0)));
      pos[ia] += dx * s * wa; pos[ia + 1] += dy * s * wa; pos[ia + 2] += dz * s * wa;
      pos[ib] -= dx * s * wb; pos[ib + 1] -= dy * s * wb; pos[ib + 2] -= dz * s * wb;
    }
  }

  /** Bending forces (see #bending): -kB times the gradient of the energy, as accelerations. */
  #bendForce(kB, out) {
    const {N, pos, bStart, bNode, bWeight, bComp, inv} = this;
    out.fill(0);
    for (let i = 0; i < N; i++) {
      const comp = bComp[i];
      if (!comp) continue;
      const s0 = bStart[i], s1 = bStart[i + 1];
      let kx = 0, ky = 0, kz = 0;
      for (let k = s0; k < s1; k++) {
        const j = bNode[k] * 3, m = bWeight[k];
        kx += m * pos[j]; ky += m * pos[j + 1]; kz += m * pos[j + 2];
      }
      const f = -kB * comp;
      for (let k = s0; k < s1; k++) {
        const node = bNode[k], w = inv[node] * bWeight[k] * f, j = node * 3;
        out[j] += w * kx; out[j + 1] += w * ky; out[j + 2] += w * kz;
      }
    }
  }

  #tether() {
    const {N, pos, inv, tie, tieLen} = this;
    if (!this.tied) return;
    for (let i = 0; i < N; i++) {
      if (inv[i] === 0) continue;
      const j = i * 3;
      for (let k = 0; k < 2; k++) {
        const p = tie[i * 2 + k];
        if (p < 0) continue;
        const q = p * 3, L = tieLen[i * 2 + k];
        const dx = pos[j] - pos[q], dy = pos[j + 1] - pos[q + 1], dz = pos[j + 2] - pos[q + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d <= L) continue;
        const s = L / d;
        pos[j] = pos[q] + dx * s; pos[j + 1] = pos[q + 1] + dy * s; pos[j + 2] = pos[q + 2] + dz * s;
      }
    }
  }

  /**
   * The floor and the ball: push the particle out. With `record`, remember how far and which
   * way, for #friction: only the first pass of a substep records, so that what the distance
   * constraints push into the floor doesn't count as the sheet pressing down.
   */
  #collide(record) {
    const {N, pos, inv, scene, hitN, cnx, cny, cnz, csurf, pad} = this;
    const {floor, ball} = scene;
    if (floor === null && !ball) return;
    for (let i = 0; i < N; i++) {
      if (inv[i] === 0) continue;
      const j = i * 3;
      if (ball) {
        const dx = pos[j] - ball.c[0], dy = pos[j + 1] - ball.c[1], dz = pos[j + 2] - ball.c[2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = ball.r + pad;
        if (d < r && d > 1e-9) {
          const s = r / d;
          pos[j] = ball.c[0] + dx * s; pos[j + 1] = ball.c[1] + dy * s; pos[j + 2] = ball.c[2] + dz * s;
          if (record) { hitN[i] = r - d; cnx[i] = dx / d; cny[i] = dy / d; cnz[i] = dz / d; csurf[i] = 2; }
        }
      }
      if (floor !== null && pos[j + 1] < floor + pad) {
        if (record) { hitN[i] = floor + pad - pos[j + 1]; cnx[i] = 0; cny[i] = 1; cnz[i] = 0; csurf[i] = 1; }
        pos[j + 1] = floor + pad;
      }
    }
  }

  /**
   * Coulomb friction where a particle was pushed out of the floor or the ball this substep.
   * A slide shorter than the push × the coefficient stops (static); a longer one loses the
   * push × the coefficient of its length (kinetic). Bouncing is cancelled either way.
   */
  #friction(h) {
    const {N, vel, inv, hitN, cnx, cny, cnz, csurf} = this;
    for (let i = 0; i < N; i++) {
      const push = hitN[i];
      if (!push || !inv[i]) continue;
      const {still, sliding} = csurf[i] === 2 ? BALL_FRICTION : FLOOR_FRICTION;
      const j = i * 3, nx = cnx[i], ny = cny[i], nz = cnz[i];
      const vn = vel[j] * nx + vel[j + 1] * ny + vel[j + 2] * nz;
      const tx = vel[j] - vn * nx, ty = vel[j + 1] - vn * ny, tz = vel[j + 2] - vn * nz;
      const vt = Math.sqrt(tx * tx + ty * ty + tz * tz);
      const keep = Math.max(vn, 0);
      if (vt * h <= still * push) { vel[j] = keep * nx; vel[j + 1] = keep * ny; vel[j + 2] = keep * nz; continue; }
      const k = Math.max(0, 1 - sliding * push / (vt * h));
      vel[j] = keep * nx + tx * k; vel[j + 1] = keep * ny + ty * k; vel[j + 2] = keep * nz + tz * k;
    }
  }

  /**
   * Particles of other folds that may touch during this step: everything within the fold
   * distance plus the farthest any particle can move, except the four neighbours on the
   * grid, which the constraints hold at least a spacing away. A fold is then never sharper
   * than the fold distance allows. A spatial hash keeps it about linear.
   */
  #neighbours() {
    const {N, W, pos, vel, hashHead: head, hashNext: next, cellX, cellY, cellZ, pairs} = this;
    let vmax2 = 0;
    for (let j = 0; j < N * 3; j += 3) { const s = vel[j] * vel[j] + vel[j + 1] * vel[j + 1] + vel[j + 2] * vel[j + 2]; if (s > vmax2) vmax2 = s; }
    const reach = this.selfR + Math.sqrt(vmax2) * STEP, reach2 = reach * reach, ic = 1 / reach;
    const mask = head.length - 1;
    head.fill(-1);
    for (let i = 0; i < N; i++) {
      const x = Math.floor(pos[i * 3] * ic), y = Math.floor(pos[i * 3 + 1] * ic), z = Math.floor(pos[i * 3 + 2] * ic);
      cellX[i] = x; cellY[i] = y; cellZ[i] = z;
      const k = hash3(x, y, z) & mask;
      next[i] = head[k]; head[k] = i;
    }
    let n = 0;
    const cap = pairs.length >> 1;
    for (let i = 0; i < N; i++) {
      const xi = i % W, yi = (i / W) | 0, ax = pos[i * 3], ay = pos[i * 3 + 1], az = pos[i * 3 + 2];
      const X = cellX[i], Y = cellY[i], Z = cellZ[i];
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) for (let oz = -1; oz <= 1; oz++) {
        for (let j = head[hash3(X + ox, Y + oy, Z + oz) & mask]; j !== -1; j = next[j]) {
          if (j <= i) continue;
          if (Math.abs(xi - (j % W)) <= 1 && Math.abs(yi - ((j / W) | 0)) <= 1) continue;
          const dx = pos[j * 3] - ax, dy = pos[j * 3 + 1] - ay, dz = pos[j * 3 + 2] - az;
          if (dx * dx + dy * dy + dz * dz >= reach2) continue;
          if (n < cap) { pairs[n * 2] = i; pairs[n * 2 + 1] = j; }
          n++;
        }
      }
    }
    this.pairCount = Math.min(n, cap);
    this.pairDropped = n - this.pairCount;
  }

  /**
   * Keep folds the fold distance apart, and remember the pairs in contact for #slide. Half a
   * push at a time: the distance constraints run after this and pull back, and a push given
   * whole would leave its link stretched where the two disagree.
   */
  #repel(r, r2) {
    const {pos, inv, pairs, pairCount, touch} = this;
    let nt = 0;
    const tcap = touch.length;
    for (let p = 0; p < pairCount; p++) {
      const i = pairs[p * 2], j = pairs[p * 2 + 1], ia = i * 3, ib = j * 3;
      const dx = pos[ib] - pos[ia], dy = pos[ib + 1] - pos[ia + 1], dz = pos[ib + 2] - pos[ia + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= r2 || d2 < 1e-18) continue;
      const wa = inv[i], wb = inv[j], ws = wa + wb;
      if (!ws) continue;
      const d = Math.sqrt(d2), s = 0.5 * (d - r) / (d * ws);
      pos[ia] += dx * s * wa; pos[ia + 1] += dy * s * wa; pos[ia + 2] += dz * s * wa;
      pos[ib] -= dx * s * wb; pos[ib + 1] -= dy * s * wb; pos[ib + 2] -= dz * s * wb;
      if (nt < tcap) { touch[nt++] = i; touch[nt++] = j; }
    }
    this.touchCount = nt;
  }

  /** Folds in contact hold on to each other: part of their sliding stops each substep. */
  #slide() {
    const {pos, vel, inv, touch, touchCount} = this;
    for (let k = 0; k < touchCount; k += 2) {
      const i = touch[k], j = touch[k + 1], ia = i * 3, ib = j * 3;
      const nx = pos[ib] - pos[ia], ny = pos[ib + 1] - pos[ia + 1], nz = pos[ib + 2] - pos[ia + 2];
      const d = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (d < 1e-9) continue;
      const dvx = vel[ia] - vel[ib], dvy = vel[ia + 1] - vel[ib + 1], dvz = vel[ia + 2] - vel[ib + 2];
      const vn = (dvx * nx + dvy * ny + dvz * nz) / d;
      const tx = dvx - vn * nx / d, ty = dvy - vn * ny / d, tz = dvz - vn * nz / d;
      const ws = inv[i] + inv[j];
      if (!ws) continue;
      const fa = SELF_SLIDE * inv[i] / ws, fb = SELF_SLIDE * inv[j] / ws;
      vel[ia] -= tx * fa; vel[ia + 1] -= ty * fa; vel[ia + 2] -= tz * fa;
      vel[ib] += tx * fb; vel[ib + 1] += ty * fb; vel[ib + 2] += tz * fb;
    }
  }

  /* ---------- grabbing ---------- */

  /**
   * Take hold of particle i. Nearby particles follow with a soft falloff, keeping
   * their offsets from it, so a drag pulls a patch of cloth rather than a spike.
   */
  grabStart(i, target) {
    const {W, pos} = this;
    const R = Math.max(2, Math.round(0.16 / this.h));
    const xi = i % W, yi = (i / W) | 0, held = [];
    for (let y = Math.max(0, yi - R); y <= Math.min(W - 1, yi + R); y++) for (let x = Math.max(0, xi - R); x <= Math.min(W - 1, xi + R); x++) {
      const d = Math.hypot(x - xi, y - yi) / R;
      if (d >= 1) continue;
      const j = y * W + x;
      held.push({j, w: j === i ? 1 : 0.6 * (1 - d) * (1 - d), off: [pos[j * 3] - pos[i * 3], pos[j * 3 + 1] - pos[i * 3 + 1], pos[j * 3 + 2] - pos[i * 3 + 2]]});
    }
    this.grab = {i, held, target: target.slice()};
  }
  grabMove(target) { if (this.grab) this.grab.target = target.slice(); }
  grabEnd() { this.grab = null; }

  #applyGrab(h) {
    const g = this.grab;
    if (!g) return;
    const {pos, sub0, inv, prev} = this, t = g.target, reach = GRAB_SPEED * h;
    for (const {j, w, off} of g.held) {
      // A pin moves only when it's the particle held, and then it stays where it's dropped.
      if (inv[j] === 0 && j !== g.i) continue;
      const k = j * 3;
      let dx = (t[0] + off[0] - pos[k]) * w, dy = (t[1] + off[1] - pos[k + 1]) * w, dz = (t[2] + off[2] - pos[k + 2]) * w;
      // The hand can't move cloth faster than this, whatever it does.
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d > reach) { const s = reach / d; dx *= s; dy *= s; dz *= s; }
      pos[k] += dx; pos[k + 1] += dy; pos[k + 2] += dz;
      // The cloth follows the hand rather than being flung by it.
      sub0[k] += dx; sub0[k + 1] += dy; sub0[k + 2] += dz;
      if (inv[j] === 0) { prev[k] = pos[k]; prev[k + 1] = pos[k + 1]; prev[k + 2] = pos[k + 2]; }
    }
  }

  /** A short burst of stronger wind. */
  gust() { this.gustAt = this.time; }

  /* ---------- for drawing and checks ---------- */

  /** Per-particle normals, area-weighted from the triangles. */
  normals() {
    const {pos, nrm, index} = this;
    nrm.fill(0);
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const p of [a, b, c]) { nrm[p] += nx; nrm[p + 1] += ny; nrm[p + 2] += nz; }
    }
    for (let p = 0; p < nrm.length; p += 3) {
      const l = Math.hypot(nrm[p], nrm[p + 1], nrm[p + 2]) || 1;
      nrm[p] /= l; nrm[p + 1] /= l; nrm[p + 2] /= l;
    }
  }

  /** The bending residual at vertex i, its curvature vector: zero on a flat sheet however it's stretched. */
  bendResidual(i, out = [0, 0, 0]) {
    const {pos, bStart, bNode, bWeight} = this;
    out[0] = out[1] = out[2] = 0;
    for (let k = bStart[i]; k < bStart[i + 1]; k++) {
      const j = bNode[k] * 3, m = bWeight[k];
      out[0] += m * pos[j]; out[1] += m * pos[j + 1]; out[2] += m * pos[j + 2];
    }
    return out;
  }

  /** Mean particle speed, scene units per second: near 0 once settled. */
  speed() {
    const {N, pos, prev} = this;
    let s = 0;
    for (let j = 0; j < N * 3; j += 3) s += Math.hypot(pos[j] - prev[j], pos[j + 1] - prev[j + 1], pos[j + 2] - prev[j + 2]);
    return s / N / STEP;
  }

  /** Largest stretch of any structural constraint, as a ratio of its rest length. */
  maxStretch() {
    const {pos, cab, clen, ckind} = this;
    let m = 0;
    for (let c = 0; c < clen.length; c++) {
      if (ckind[c] !== 0) continue;
      const a = cab[c * 2] * 3, b = cab[c * 2 + 1] * 3;
      m = Math.max(m, Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]) / clen[c]);
    }
    return m;
  }
}
