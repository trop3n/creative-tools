// Mark outlines, traced onto a "pen" so the same geometry goes to a Canvas2D Path2D and to SVG
// path data. Every outline runs clockwise on screen, so overlapping marks fill as one.

/** Trace one mark centred on (x, y), w × h, onto pen {circle, rect, poly, star}. */
export function traceMark(pen, shape, x, y, w, h, rounding = 0) {
  const a = w / 2, b = h / 2;
  if (shape === 'dot') pen.circle(x, y, a);
  else if (shape === 'triangle') pen.poly([x, y - b, x + a, y + b, x - a, y + b]);
  else if (shape === 'rect') pen.rect(x - a, y - b, w, h, rounding > 0 ? (Math.min(w, h) * rounding) / 200 : 0);
  else if (shape === 'star') pen.star(x, y, a, b);
}

// A four-pointed star with round tips: [start, then (control, end) for each of eight curves],
// as multiples of the half-sizes (a, b). Tips round over a control point just past them; the
// sides bow in toward the middle.
const TIP = 1.06, SHOULDER = 0.88, SPREAD = 0.13, WAIST = 0.17;
export const STAR = [
  [-SPREAD, -SHOULDER],
  [0, -TIP], [SPREAD, -SHOULDER], [WAIST, -WAIST], [SHOULDER, -SPREAD],
  [TIP, 0], [SHOULDER, SPREAD], [WAIST, WAIST], [SPREAD, SHOULDER],
  [0, TIP], [-SPREAD, SHOULDER], [-WAIST, WAIST], [-SHOULDER, SPREAD],
  [-TIP, 0], [-SHOULDER, -SPREAD], [-WAIST, -WAIST], [-SPREAD, -SHOULDER],
];

/** A pen that adds to the Path2D that path() returns. */
export function canvasPen(path) {
  return {
    circle(x, y, r) { const p = path(); p.moveTo(x + r, y); p.arc(x, y, r, 0, Math.PI * 2); },
    rect(x, y, w, h, r) { const p = path(); if (r > 0 && p.roundRect) p.roundRect(x, y, w, h, r); else p.rect(x, y, w, h); },
    poly(pts) {
      const p = path();
      p.moveTo(pts[0], pts[1]);
      for (let k = 2; k < pts.length; k += 2) p.lineTo(pts[k], pts[k + 1]);
      p.closePath();
    },
    star(x, y, a, b) {
      const p = path();
      p.moveTo(x + STAR[0][0] * a, y + STAR[0][1] * b);
      for (let k = 1; k < STAR.length; k += 2) p.quadraticCurveTo(x + STAR[k][0] * a, y + STAR[k][1] * b, x + STAR[k + 1][0] * a, y + STAR[k + 1][1] * b);
      p.closePath();
    },
  };
}

/** A number for SVG: two decimals, no trailing zeros, no "-0". */
export const fmt = v => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
};

/** A pen that writes SVG path data; .d() returns it and starts over. */
export function svgPen() {
  let out = '';
  const f = fmt;
  return {
    circle(x, y, r) { out += `M${f(x + r)} ${f(y)}A${f(r)} ${f(r)} 0 1 1 ${f(x - r)} ${f(y)}A${f(r)} ${f(r)} 0 1 1 ${f(x + r)} ${f(y)}Z`; },
    rect(x, y, w, h, r) {
      if (!(r > 0)) { out += `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`; return; }
      const R = Math.min(r, w / 2, h / 2), a = `A${f(R)} ${f(R)} 0 0 1 `;
      out += `M${f(x + R)} ${f(y)}H${f(x + w - R)}${a}${f(x + w)} ${f(y + R)}V${f(y + h - R)}${a}${f(x + w - R)} ${f(y + h)}H${f(x + R)}${a}${f(x)} ${f(y + h - R)}V${f(y + R)}${a}${f(x + R)} ${f(y)}Z`;
    },
    poly(pts) {
      out += `M${f(pts[0])} ${f(pts[1])}`;
      for (let k = 2; k < pts.length; k += 2) out += `L${f(pts[k])} ${f(pts[k + 1])}`;
      out += 'Z';
    },
    star(x, y, a, b) {
      out += `M${f(x + STAR[0][0] * a)} ${f(y + STAR[0][1] * b)}`;
      for (let k = 1; k < STAR.length; k += 2) out += `Q${f(x + STAR[k][0] * a)} ${f(y + STAR[k][1] * b)} ${f(x + STAR[k + 1][0] * a)} ${f(y + STAR[k + 1][1] * b)}`;
      out += 'Z';
    },
    d() { const d = out; out = ''; return d; },
  };
}
