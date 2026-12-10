// A MIDA scene as SVG: the same marks as the canvas (walk.js), one group per layer, in pattern
// units (the viewBox) at the export's pixel size. Its settings ride along in
// <metadata id="mida">, so dropping a saved SVG back on MIDA reopens it.
import {walkLayer} from './walk.js';
import {traceMark, svgPen, fmt} from './shapes.js';
import {mosaicPieces, traceMosaic} from './mosaic.js';
import {isText, patternSize} from './model.js';
import {MONO, MONO_WEIGHT} from './canvas.js';
import {decodePicture} from './picture.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = s => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// JetBrains Mono advances every glyph 0.6 em; wider than the cell, a glyph squeezes (like canvas maxWidth).
const ADVANCE = 0.6;

/**
 * The scene at loop phase t as an SVG document of width × height pixels. opts: {t, glyphs
 * ({gid: {svg}} for GLYF glyph layers), title, meta (a string for <metadata id="mida">)}.
 */
export function sceneSVG(sc, {width, height, t = 0, glyphs = {}, title = 'MIDA', meta = ''} = {}) {
  const [W, H] = patternSize(sc), env = {W, H, t, pointer: null, picture: decodePicture(sc.picture)};
  const defs = [], body = [], symbols = new Map();
  const symbolFor = gid => {
    if (!symbols.has(gid)) {
      const id = `mida-g${symbols.size}`;
      symbols.set(gid, id);
      defs.push(`<symbol id="${id}" viewBox="0 0 100 100" overflow="visible">${glyphs[gid]?.svg || ''}</symbol>`);
    }
    return symbols.get(gid);
  };
  sc.layers.forEach((layer, li) => {
    if (layer.visible) body.push(layerSVG(layer, sc, env, li, defs, symbolFor, glyphs));
  });
  const bg = sc.transparent ? '' : `<rect width="${fmt(W)}" height="${fmt(H)}" fill="${sc.background}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="0 0 ${fmt(W)} ${fmt(H)}">` +
    `<title>${esc(title)}</title>` +
    (meta ? `<metadata id="mida">${esc(meta)}</metadata>` : '') +
    (defs.length ? `<defs>${defs.join('')}</defs>` : '') +
    bg + body.join('') + '</svg>'
  );
}

function layerSVG(layer, sc, env, li, defs, symbolFor, glyphs) {
  const weight = layer.width || (layer.hollow ? 1 : 0), sw = fmt(layer.width || 1), shape = layer.shape;
  const label = ` data-layer="${esc(layer.name)}"`;
  if (shape === 'glyph') {
    const ids = layer.glyphs.map(gid => (glyphs[gid] ? symbolFor(gid) : null)), uses = [];
    walkLayer(layer, sc, env, (x, y, w, h, g) => {
      if (ids[g]) uses.push(`<use href="#${ids[g]}" xlink:href="#${ids[g]}" x="${fmt(x - w / 2)}" y="${fmt(y - h / 2)}" width="${fmt(w)}" height="${fmt(h)}"/>`);
    });
    return `<g${label} color="${layer.fill}" fill="${layer.fill}">${uses.join('')}</g>`;
  }
  if (isText(shape)) {
    const chars = shape === 'binary' ? ['0', '1'] : Array.from(layer.chars), texts = [];
    walkLayer(layer, sc, env, (x, y, w, h, g) => {
      const size = Math.max(1, Math.round(h)), squeeze = ADVANCE * size > w ? ` textLength="${fmt(w)}" lengthAdjust="spacingAndGlyphs"` : '';
      texts.push(`<text x="${fmt(x)}" y="${fmt(y)}" font-size="${size}"${squeeze}>${esc(chars[g])}</text>`);
    });
    const font = `font-family="${esc(MONO)}" font-weight="${MONO_WEIGHT}" text-anchor="middle" dominant-baseline="central"`;
    const all = texts.join('');
    if (!layer.union) {
      const paint = layer.hollow ? `fill="none" stroke="${layer.stroke}" stroke-width="${sw}"` : weight ? `fill="${layer.fill}" stroke="${layer.stroke}" stroke-width="${sw}" paint-order="stroke"` : `fill="${layer.fill}"`;
      return `<g${label} ${font} ${paint} stroke-linejoin="round">${all}</g>`;
    }
    if (!weight) return layer.hollow ? '' : `<g${label} ${font} fill="${layer.fill}">${all}</g>`;
    const stroke = `<g ${font} fill="none" stroke="${layer.stroke}" stroke-width="${sw}" stroke-linejoin="round"`;
    if (!layer.hollow) return `<g${label}>${stroke}>${all}</g><g ${font} fill="${layer.fill}">${all}</g></g>`;
    const id = `mida-m${li}`;
    defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="-10000" y="-10000" width="20000" height="20000"><rect x="-10000" y="-10000" width="20000" height="20000" fill="#fff"/><g ${font} fill="#000">${all}</g></mask>`);
    return `<g${label}>${stroke} mask="url(#${id})">${all}</g></g>`;
  }
  // Shapes (and Mosaic pieces, which are shapes too).
  const pen = svgPen(), own = weight && !layer.union && !layer.hollow, parts = [], pieces = shape === 'mosaic' ? mosaicPieces(layer.chars) : null;
  walkLayer(layer, sc, env, (x, y, w, h, g) => {
    if (pieces) traceMosaic(pen, pieces[g], x, y, w, h);
    else traceMark(pen, shape, x, y, w, h, layer.rounding);
    if (own) parts.push(`<path d="${pen.d()}"/>`);
  });
  if (own) return `<g${label} fill="${layer.fill}" stroke="${layer.stroke}" stroke-width="${sw}" stroke-linejoin="round" paint-order="stroke">${parts.join('')}</g>`;
  const d = pen.d();
  if (!d) return '';
  const strokePath = extra => `<path d="${d}" fill="none" stroke="${layer.stroke}" stroke-width="${sw}" stroke-linejoin="round"${extra}/>`;
  if (!weight) return `<g${label}><path d="${d}" fill="${layer.fill}"/></g>`;
  // Outline only, each mark on its own: the outlines of overlapping marks all show.
  if (!layer.union) return `<g${label}>${strokePath('')}</g>`;
  if (!layer.hollow) return `<g${label}>${strokePath('')}<path d="${d}" fill="${layer.fill}"/></g>`;
  // Union, outline only: one outline around the merged marks (the fills knock the inside out).
  const id = `mida-m${li}`;
  defs.push(`<mask id="${id}" maskUnits="userSpaceOnUse" x="-10000" y="-10000" width="20000" height="20000"><rect x="-10000" y="-10000" width="20000" height="20000" fill="#fff"/><path d="${d}" fill="#000"/></mask>`);
  return `<g${label}>${strokePath(` mask="url(#${id})"`)}</g>`;
}

/** The JSON in a saved SVG's <metadata id="mida">, parsed (or null). */
export function readSvgMetadata(text) {
  const m = /<metadata id="mida">([\s\S]*?)<\/metadata>/.exec(text || '');
  if (!m) return null;
  try {
    return JSON.parse(unesc(m[1]));
  } catch (e) {
    return null;
  }
}
