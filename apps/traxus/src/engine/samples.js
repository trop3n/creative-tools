// The Kaleidoscope view's built-in pictures, drawn with the suite's brand colors so there
// is something to fold before any picture is opened.
const INK = '#242222', NAVY = '#00304e', PLUM = '#4c3046', SLATE = '#505050', GREEN = '#90a344', GOLD = '#c99530', MIST = '#dfdfdf', WHITE = '#ffffff';
export const SAMPLES = {bloom: 'Bloom', spheres: 'Spheres', paint: 'Paint', type: 'Type'};

/** A seeded little generator, so a sample is the same every time. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function bloom(x, W, H) {
  const r = rng(11), cols = [GOLD, GREEN, PLUM, MIST, WHITE];
  x.fillStyle = NAVY;
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const cx = r() * W, cy = r() * H, rad = W * (0.03 + r() * 0.14), c = cols[Math.floor(r() * cols.length)];
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(0,48,78,0)');
    x.fillStyle = g;
    x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
}

function spheres(x, W, H) {
  let g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, MIST);
  g.addColorStop(1, SLATE);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  const ball = (cx, cy, rad, light, dark) => {
    x.save();
    x.translate(cx, cy + rad * 0.95);
    x.scale(1, 0.18);
    g = x.createRadialGradient(0, 0, 0, 0, 0, rad * 1.3);
    g.addColorStop(0, 'rgba(0,0,0,.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(-rad * 1.4, -rad * 1.4, rad * 2.8, rad * 2.8);
    x.restore();
    g = x.createRadialGradient(cx - rad * 0.4, cy - rad * 0.45, rad * 0.05, cx, cy, rad);
    g.addColorStop(0, WHITE);
    g.addColorStop(0.25, light);
    g.addColorStop(0.8, dark);
    g.addColorStop(1, '#050505');
    x.fillStyle = g;
    x.beginPath();
    x.arc(cx, cy, rad, 0, Math.PI * 2);
    x.fill();
  };
  ball(W * 0.4, H * 0.46, W * 0.2, GOLD, PLUM);
  ball(W * 0.74, H * 0.68, W * 0.1, '#a9c3d4', NAVY);
  ball(W * 0.15, H * 0.78, W * 0.06, '#c9d69a', '#3e4a19');
  ball(W * 0.62, H * 0.22, W * 0.05, '#e9b8a0', '#7a2e2e');
}

function paint(x, W, H) {
  const r = rng(5), cols = [WHITE, GOLD, GREEN, PLUM, MIST];
  x.fillStyle = NAVY;
  x.fillRect(0, 0, W, H);
  x.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x0 = r() * W, y0 = r() * H, len = W * (0.08 + r() * 0.4), a = r() * Math.PI * 2, bend = (r() - 0.5) * W * 0.3;
    x.strokeStyle = cols[Math.floor(r() * cols.length)];
    x.globalAlpha = 0.55 + r() * 0.45;
    x.lineWidth = W * (0.006 + r() * 0.05);
    x.beginPath();
    x.moveTo(x0, y0);
    x.quadraticCurveTo(x0 + Math.cos(a) * len * 0.5 + Math.sin(a) * bend, y0 + Math.sin(a) * len * 0.5 - Math.cos(a) * bend, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
    x.stroke();
  }
  x.globalAlpha = 1;
}

function type(x, W, H) {
  x.fillStyle = INK;
  x.fillRect(0, 0, W, H);
  x.fillStyle = GOLD;
  x.font = `800 ${Math.round(W * 0.36)}px montserrat, "Segoe UI", Arial, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('TRX', W / 2, H * 0.42);
  x.fillStyle = MIST;
  x.font = `700 ${Math.round(W * 0.075)}px montserrat, "Segoe UI", Arial, sans-serif`;
  x.fillText('FOLD · REPEAT · TURN', W / 2, H * 0.74);
  x.strokeStyle = GREEN;
  x.lineWidth = W * 0.012;
  x.beginPath();
  x.moveTo(W * 0.12, H * 0.6);
  x.lineTo(W * 0.88, H * 0.6);
  x.stroke();
}

const DRAW = {bloom, spheres, paint, type};

/** A sample as a canvas (1200 × 900). */
export function sampleCanvas(id, W = 1200, H = 900) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  (DRAW[id] || bloom)(c.getContext('2d'), W, H);
  return c;
}
