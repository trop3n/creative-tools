// Mosaic: teletext and box-drawing characters drawn as shapes, not type. Each piece fills its
// cell exactly (blocks, quarters, triangles) or runs to the cell's edges (lines, diagonals), so
// with no gap the pieces join across cells, and the PNG, SVG, MP4 and HTML page all draw the
// same outlines on any computer, with no font involved. Outlines run clockwise on screen, like
// every other mark (shapes.js), so pieces that overlap fill as one.

/** Ready-made piece sets for the inspector (any mix of supported characters works). */
export const MOSAIC_SETS = Object.freeze([
  {id: 'blocks', name: 'Blocks', chars: '█▀▄▌▐'},
  {id: 'quarters', name: 'Quarters', chars: '▘▝▖▗▚▞▙▛▜▟'},
  {id: 'triangles', name: 'Triangles', chars: '◢◣◤◥'},
  {id: 'heavy', name: 'Heavy lines', chars: '━┃┏┓┗┛┣┫┳┻╋'},
  {id: 'light', name: 'Light lines', chars: '─│┌┐└┘├┤┬┴┼'},
  {id: 'diagonals', name: 'Diagonals', chars: '╱╲╳'},
  {id: 'arrows', name: 'Arrows', chars: '→↘↓↙←↖↑↗'},
  {id: 'marks', name: 'Marks', chars: '·•●◆+×*-='},
]);
/** The set a new Mosaic layer starts with. */
export const MOSAIC_DEFAULT = MOSAIC_SETS[1].chars;

// Pieces are traced from the cell's centre: a, b are the half-width and half-height; m is the
// cell's shorter side, so lines, arrows and marks keep their proportions in long cells.
const R = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1];
const HEAVY = 0.12, LIGHT = 0.05, DIAG = 0.3;

/** One polygon around a centre square of half-size t with arms to the cell's edges (N, E, S, W). */
function cross(t, [n, e, s, w], a, b) {
  const p = [-t, -t];
  if (n) p.push(-t, -b, t, -b, t, -t); else p.push(t, -t);
  if (e) p.push(a, -t, a, t, t, t); else p.push(t, t);
  if (s) p.push(t, b, -t, b, -t, t); else p.push(-t, t);
  if (w) p.push(-a, t, -a, -t);
  if (p[p.length - 2] === p[0] && p[p.length - 1] === p[1]) p.length -= 2;
  return p;
}
/** A band from the bottom-left corner to the top-right one, k wide along each edge. */
const slash = (a, b, k) => [-a, b - k, a - k, -b, a, -b, a, -b + k, -a + k, b, -a, b];
/** The same band from the top-left corner (mirrored, and reversed so it still runs clockwise). */
function backslash(a, b, k) {
  const p = slash(a, b, k), out = [];
  for (let i = p.length - 2; i >= 0; i -= 2) out.push(-p[i], p[i + 1]);
  return out;
}
/** A right-pointing arrow turned by `turn` quarter turns clockwise (0.5 = diagonal). */
function arrow(m, turn) {
  const r = 0.42 * m, s = 0.08 * m, hw = 0.26 * m, hl = 0.3 * m;
  const p = [-r, -s, r - hl, -s, r - hl, -hw, r, 0, r - hl, hw, r - hl, s, -r, s];
  const ang = (turn * Math.PI) / 2, c = Math.cos(ang), sn = Math.sin(ang);
  const out = [];
  for (let i = 0; i < p.length; i += 2) out.push(p[i] * c - p[i + 1] * sn, p[i] * sn + p[i + 1] * c);
  return out;
}
/** A six-armed asterisk: outer and inner points in turn, clockwise from the top. */
function asterisk(m) {
  const out = [];
  for (let k = 0; k < 12; k++) {
    const ang = -Math.PI / 2 + (k * Math.PI) / 6, r = (k % 2 ? 0.12 : 0.38) * m;
    out.push(r * Math.cos(ang), r * Math.sin(ang));
  }
  return out;
}
/** A thin bar from the centre at an angle (for ×). */
function bar(len, t, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), p = R(-len, -t, len, t), out = [];
  for (let i = 0; i < p.length; i += 2) out.push(p[i] * c - p[i + 1] * s, p[i] * s + p[i + 1] * c);
  return out;
}

const box = (t, arms) => (a, b, m) => [cross(t * m, arms, a, b)];
// Arms as [N, E, S, W].
const LINES = {
  '━': [0, 1, 0, 1], '┃': [1, 0, 1, 0], '┏': [0, 1, 1, 0], '┓': [0, 0, 1, 1], '┗': [1, 1, 0, 0], '┛': [1, 0, 0, 1],
  '┣': [1, 1, 1, 0], '┫': [1, 0, 1, 1], '┳': [0, 1, 1, 1], '┻': [1, 1, 0, 1], '╋': [1, 1, 1, 1],
};
const LIGHT_LINES = {'─': '━', '│': '┃', '┌': '┏', '┐': '┓', '└': '┗', '┘': '┛', '├': '┣', '┤': '┫', '┬': '┳', '┴': '┻', '┼': '╋'};

/** Each piece: (a, b, m) → {polys: [flat point lists], circles: [[cx, cy, r]]} or just polys. */
const PIECES = {
  '█': (a, b) => [R(-a, -b, a, b)],
  '▀': (a, b) => [R(-a, -b, a, 0)],
  '▄': (a, b) => [R(-a, 0, a, b)],
  '▌': (a, b) => [R(-a, -b, 0, b)],
  '▐': (a, b) => [R(0, -b, a, b)],
  '▘': (a, b) => [R(-a, -b, 0, 0)],
  '▝': (a, b) => [R(0, -b, a, 0)],
  '▖': (a, b) => [R(-a, 0, 0, b)],
  '▗': (a, b) => [R(0, 0, a, b)],
  '▚': (a, b) => [R(-a, -b, 0, 0), R(0, 0, a, b)],
  '▞': (a, b) => [R(0, -b, a, 0), R(-a, 0, 0, b)],
  '▙': (a, b) => [[-a, -b, 0, -b, 0, 0, a, 0, a, b, -a, b]],
  '▛': (a, b) => [[-a, -b, a, -b, a, 0, 0, 0, 0, b, -a, b]],
  '▜': (a, b) => [[-a, -b, a, -b, a, b, 0, b, 0, 0, -a, 0]],
  '▟': (a, b) => [[0, -b, a, -b, a, b, -a, b, -a, 0, 0, 0]],
  '◢': (a, b) => [[a, -b, a, b, -a, b]],
  '◣': (a, b) => [[-a, -b, a, b, -a, b]],
  '◤': (a, b) => [[-a, -b, a, -b, -a, b]],
  '◥': (a, b) => [[-a, -b, a, -b, a, b]],
  '╱': (a, b, m) => [slash(a, b, DIAG * m)],
  '╲': (a, b, m) => [backslash(a, b, DIAG * m)],
  '╳': (a, b, m) => [slash(a, b, DIAG * m), backslash(a, b, DIAG * m)],
  '→': (a, b, m) => [arrow(m, 0)],
  '↘': (a, b, m) => [arrow(m, 0.5)],
  '↓': (a, b, m) => [arrow(m, 1)],
  '↙': (a, b, m) => [arrow(m, 1.5)],
  '←': (a, b, m) => [arrow(m, 2)],
  '↖': (a, b, m) => [arrow(m, 2.5)],
  '↑': (a, b, m) => [arrow(m, 3)],
  '↗': (a, b, m) => [arrow(m, 3.5)],
  '◆': (a, b) => [[0, -b, a, 0, 0, b, -a, 0]],
  '+': (a, b, m) => [cross(0.07 * m, [1, 1, 1, 1], 0.34 * m, 0.34 * m)],
  '×': (a, b, m) => [bar(0.34 * m, 0.07 * m, Math.PI / 4), bar(0.34 * m, 0.07 * m, -Math.PI / 4)],
  '*': (a, b, m) => [asterisk(m)],
  '-': (a, b, m) => [R(-0.3 * m, -0.07 * m, 0.3 * m, 0.07 * m)],
  '=': (a, b, m) => [R(-0.3 * m, -0.22 * m, 0.3 * m, -0.08 * m), R(-0.3 * m, 0.08 * m, 0.3 * m, 0.22 * m)],
  '·': (a, b, m) => ({circles: [[0, 0, 0.13 * m]]}),
  '•': (a, b, m) => ({circles: [[0, 0, 0.24 * m]]}),
  '●': (a, b, m) => ({circles: [[0, 0, 0.5 * m]]}),
};
for (const [ch, arms] of Object.entries(LINES)) PIECES[ch] = box(HEAVY, arms);
for (const [ch, heavy] of Object.entries(LIGHT_LINES)) PIECES[ch] = box(LIGHT, LINES[heavy]);

/** Every character Mosaic can draw. */
export const MOSAIC_CHARS = Object.freeze(Object.keys(PIECES).join(''));
/** Whether Mosaic can draw this character. */
export const isMosaicChar = ch => Object.prototype.hasOwnProperty.call(PIECES, ch);
/** The characters of a layer's set that Mosaic can draw, in order (the others are skipped). */
export const mosaicPieces = chars => Array.from(chars || '').filter(isMosaicChar);

/** A piece's outline relative to its centre: {polys: [[x, y, …]], circles: [[cx, cy, r]]}. */
export function mosaicOutline(ch, w, h) {
  const make = PIECES[ch];
  if (!make) return {polys: [], circles: []};
  const out = make(w / 2, h / 2, Math.min(w, h));
  return Array.isArray(out) ? {polys: out, circles: []} : {polys: out.polys || [], circles: out.circles || []};
}

/** Trace one piece centred on (x, y), w × h, onto a pen (see shapes.js). */
export function traceMosaic(pen, ch, x, y, w, h) {
  const {polys, circles} = mosaicOutline(ch, w, h);
  for (const p of polys) {
    const q = new Array(p.length);
    for (let i = 0; i < p.length; i += 2) { q[i] = x + p[i]; q[i + 1] = y + p[i + 1]; }
    pen.poly(q);
  }
  for (const [cx, cy, r] of circles) pen.circle(x + cx, y + cy, r);
}
