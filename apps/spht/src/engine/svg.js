// SPHT as SVG: the cell picture (tiles or dots, then the path lines) at W × H. The melt and
// the glow are GPU effects and aren't in it. Framework-free, so the launcher's preview
// card is made from the same code.
import {compose} from './sim.js';

const hex = (r, g, b) => '#' + ((1 << 24) | (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b)).toString(16).slice(1);
const f = v => +v.toFixed(2);

export function svgFrame(sim, pal, cfg, W, H) {
  const {cols, rows, n} = sim;
  const cells = new Uint8ClampedArray(n * 4), paths = new Uint8ClampedArray(n * 4);
  compose(sim, pal, cfg, cells, paths);
  const pw = W / cols, ph = H / rows, half = 0.5 * (1 - cfg.gap);
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`];
  const groups = new Map(); // fill -> shapes
  const add = (fill, s) => { let g = groups.get(fill); if (!g) groups.set(fill, (g = [])); g.push(s); };
  const bg = hex(...pal.bg);

  if (cfg.shape === 'tile') {
    // Grid lines everywhere, background tiles as a pattern, then every other tile.
    const iw = pw * 2 * half, ih = ph * 2 * half;
    out.push(`<rect width="${W}" height="${H}" fill="${hex(...pal.lines)}"/>`);
    out.push(`<defs><pattern id="t" width="${f(pw)}" height="${f(ph)}" patternUnits="userSpaceOnUse"><rect x="${f((pw - iw) / 2)}" y="${f((ph - ih) / 2)}" width="${f(iw)}" height="${f(ih)}" fill="${bg}"/></pattern></defs>`);
    out.push(`<rect width="${W}" height="${H}" fill="url(#t)"/>`);
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const fill = hex(cells[o], cells[o + 1], cells[o + 2]);
      if (fill === bg) continue;
      const x = (i % cols) * pw, y = Math.floor(i / cols) * ph;
      add(fill, `<rect x="${f(x + (pw - iw) / 2)}" y="${f(y + (ph - ih) / 2)}" width="${f(iw)}" height="${f(ih)}"/>`);
    }
  } else {
    out.push(`<rect width="${W}" height="${H}" fill="${bg}"/>`);
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const size = (cells[o + 3] & 127) / 127;
      if (size <= 0) continue;
      const fill = hex(cells[o], cells[o + 1], cells[o + 2]);
      const cx = (i % cols + 0.5) * pw, cy = (Math.floor(i / cols) + 0.5) * ph;
      const h = half * size * Math.min(pw, ph);
      if (cfg.shape === 'round') add(fill, `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(h)}"/>`);
      else {
        // Dots are circles that square off as they grow (as the shader draws them).
        const k = Math.min(1, Math.max(0, (size - 0.55) / 0.45)), round = cfg.shape === 'dot' ? h * (1 - 0.55 * k * k * (3 - 2 * k)) : 0;
        add(fill, `<rect x="${f(cx - h)}" y="${f(cy - h)}" width="${f(2 * h)}" height="${f(2 * h)}"${round ? ` rx="${f(round)}"` : ''}/>`);
      }
    }
  }
  for (const [fill, shapes] of groups) out.push(`<g fill="${fill}">${shapes.join('')}</g>`);

  // Tiles: each runner is one solid block, with no grid lines inside (as the shader draws it).
  if (cfg.shape === 'tile') {
    const hs = Math.max(1, Math.min(cfg.headSize, cols, rows)), g = (1 - 2 * half) / 2;
    const rects = sim.walkers.map(w => `<rect x="${f((w.x + g) * pw)}" y="${f((w.y + g) * ph)}" width="${f((hs - 2 * g) * pw)}" height="${f((hs - 2 * g) * ph)}"/>`);
    out.push(`<g fill="${hex(...pal.head)}">${rects.join('')}</g>`);
  }

  // Path lines: from each cell's center to the sides it connects to, by color and strength.
  if (cfg.lines > 0) {
    const lw = cfg.lines * Math.min(pw, ph), strokes = new Map();
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const a = paths[o + 3];
      if (!a) continue;
      const bits = a & 15, level = Math.ceil((a >> 4) / 4); // 1..4
      const key = hex(paths[o], paths[o + 1], paths[o + 2]) + '|' + level;
      const cx = f((i % cols + 0.5) * pw), cy = f((Math.floor(i / cols) + 0.5) * ph);
      let d = '';
      if (bits & 1) d += `M${cx} ${cy}V${f(cy - ph / 2)}`;
      if (bits & 2) d += `M${cx} ${cy}H${f(cx + pw / 2)}`;
      if (bits & 4) d += `M${cx} ${cy}V${f(cy + ph / 2)}`;
      if (bits & 8) d += `M${cx} ${cy}H${f(cx - pw / 2)}`;
      strokes.set(key, (strokes.get(key) || '') + d);
    }
    for (const [key, d] of strokes) {
      const [stroke, level] = key.split('|');
      out.push(`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${f(lw)}" stroke-linecap="square"${level < 4 ? ` stroke-opacity="${level / 4}"` : ''}/>`);
    }
  }
  out.push('</svg>');
  return out.join('');
}
