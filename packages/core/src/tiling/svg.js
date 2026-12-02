// A filled frame as an SVG document. The tile is one <path> in <defs>, drawn once per copy
// with <use> (or, with `inline`, a plain path per copy with its colors written out, for Figma).
// Fills come first, then detail glyphs, then lines on top, so every line is drawn whole.
import {glyphSymbol} from '../glyphs.js';
import {tilePath} from './tile.js';

const f = v => (Math.round(v * 1e4) / 1e4).toString();
const matrix = m => `matrix(${f(m[0])} ${f(m[1])} ${f(m[2])} ${f(m[3])} ${f(m[4])} ${f(m[5])})`;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A detail's color: a hex, 'lines', 'paper' or a palette index. */
export function detailColor(c, {palette, paper, lineColor}) {
  if (typeof c === 'number') return palette[((c % palette.length) + palette.length) % palette.length] || lineColor;
  if (c === 'paper') return paper;
  if (c === 'lines' || typeof c !== 'string') return lineColor;
  return c;
}

/** The detail's placement inside a tile: tile units → glyph box (0..100). */
export const detailMatrix = d => {
  const s = (d.s || 0.3) / 100, a = ((d.r || 0) * Math.PI) / 180, co = Math.cos(a) * s, si = Math.sin(a) * s;
  return [co, si, -si, co, d.x - 50 * (co - si), d.y - 50 * (si + co)];
};

const mulM = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** Give every id in some markup (and the references to it) a suffix, so copies don't clash. */
const suffixIds = (svg, sfx) => svg
  .replace(/\bid="([^"]+)"/g, (_, id) => `id="${id}${sfx}"`)
  .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${id}${sfx})`)
  .replace(/href="#([^"]+)"/g, (_, id) => `href="#${id}${sfx}"`);

/**
 * plan: {tiles: [{m, c}], unit} from planTiling. opts:
 *   tile, w, h, palette (hex list), paper, transparent, lineWidth (px), lineColor,
 *   details: [{g (index into glyphs), x, y, s, r, color}], glyphs: [{svg}],
 *   inline (no <use>/currentColor), title, meta (kept in <metadata id="traxus">), prefix.
 */
export function tilingSVG(plan, {tile, w, h, palette = ['#00304e'], paper = '#ffffff', transparent = false, lineWidth = 0, lineColor = '#242222', details = [], glyphs = [], inline = false, title = '', meta = '', prefix = 'tx'}) {
  const d = tilePath(tile), unit = plan.unit || 1, sw = lineWidth / unit;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`];
  if (title) out.push(`<title>${esc(title)}</title>`);
  if (meta) out.push(`<metadata id="traxus">${esc(meta)}</metadata>`);
  if (!transparent) out.push(`<rect width="${w}" height="${h}" fill="${paper}"/>`);
  const cols = {palette, paper, lineColor};
  const marks = details.filter(dt => glyphs[dt.g] && glyphs[dt.g].svg);
  if (!inline) {
    const defs = [`<path id="${prefix}t" d="${d}"/>`];
    const used = [...new Set(marks.map(dt => dt.g))];
    for (const g of used) defs.push(glyphSymbol(glyphs[g], `${prefix}g${g}`));
    out.push(`<defs>${defs.join('')}</defs>`);
    out.push('<g id="tiles">');
    for (const t of plan.tiles) out.push(`<use xlink:href="#${prefix}t" href="#${prefix}t" transform="${matrix(t.m)}" fill="${palette[t.c] || palette[0]}"/>`);
    out.push('</g>');
    if (marks.length) {
      out.push('<g id="detail">');
      for (const t of plan.tiles) {
        out.push(`<g transform="${matrix(t.m)}">`);
        for (const dt of marks) {
          const s = dt.s || 0.3;
          out.push(`<use xlink:href="#${prefix}g${dt.g}" href="#${prefix}g${dt.g}" x="${f(dt.x - s / 2)}" y="${f(dt.y - s / 2)}" width="${f(s)}" height="${f(s)}"${dt.r ? ` transform="rotate(${f(dt.r)} ${f(dt.x)} ${f(dt.y)})"` : ''} color="${detailColor(dt.color, cols)}"/>`);
        }
        out.push('</g>');
      }
      out.push('</g>');
    }
    if (sw > 0) {
      out.push(`<g id="lines" fill="none" stroke="${lineColor}" stroke-width="${f(sw)}" stroke-linejoin="round" stroke-linecap="round">`);
      for (const t of plan.tiles) out.push(`<use xlink:href="#${prefix}t" href="#${prefix}t" transform="${matrix(t.m)}"/>`);
      out.push('</g>');
    }
  } else {
    out.push('<g id="tiles">');
    for (const t of plan.tiles) out.push(`<path d="${d}" transform="${matrix(t.m)}" fill="${palette[t.c] || palette[0]}"/>`);
    out.push('</g>');
    if (marks.length) {
      out.push('<g id="detail">');
      let n = 0;
      for (const t of plan.tiles) for (const dt of marks) {
        const col = detailColor(dt.color, cols), inner = suffixIds(glyphs[dt.g].svg, `-${prefix}${n++}`).replace(/currentColor/g, col);
        out.push(`<g transform="${matrix(mulM(t.m, detailMatrix(dt)))}" fill="${col}">${inner}</g>`);
      }
      out.push('</g>');
    }
    if (sw > 0) {
      out.push('<g id="lines">');
      for (const t of plan.tiles) out.push(`<path d="${d}" transform="${matrix(t.m)}" fill="none" stroke="${lineColor}" stroke-width="${f(sw)}" stroke-linejoin="round" stroke-linecap="round"/>`);
      out.push('</g>');
    }
  }
  out.push('</svg>');
  return out.join('\n');
}

/** One tile alone (no copies), centered in a square `size` px box, for "Save tile". */
export function singleTileSVG(tile, {size = 1024, fill = '#00304e', paper = null, lineWidth = 0, lineColor = '#242222', pad = 0.08, box}) {
  const [x0, y0, x1, y1] = box, span = Math.max(x1 - x0, y1 - y0) * (1 + 2 * pad), k = size / span;
  const m = [k, 0, 0, k, size / 2 - k * (x0 + x1) / 2, size / 2 - k * (y0 + y1) / 2];
  const d = tilePath(tile);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">`,
    paper ? `<rect width="${size}" height="${size}" fill="${paper}"/>` : '',
    `<path d="${d}" transform="${matrix(m)}" fill="${fill}"${lineWidth > 0 ? ` stroke="${lineColor}" stroke-width="${f(lineWidth / k)}" stroke-linejoin="round"` : ''}/>`,
    '</svg>',
  ].filter(Boolean).join('\n');
}
