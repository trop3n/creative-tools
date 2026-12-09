// MIDA's embeds: a standalone HTML page that draws (and animates) the scene with a small
// runtime, and a React component that shows that page in a sandboxed iframe.
import {cleanScene, frameAspect, isText, sceneMoves, respondsToPointer} from './model.js';
import {MONO_WEIGHT} from './canvas.js';
import {fmt} from './shapes.js';

/** Whether a visible layer draws characters (the page then needs the font). */
export const usesFont = sc => sc.layers.some(l => l.visible && isText(l.shape));
/** Whether a visible layer follows the pointer (the iframe then takes pointer events). */
export const usesPointer = sc => sc.layers.some(respondsToPointer);

/**
 * The scene as a standalone HTML page. opts: {runtime (the runtime's script, from
 * runtime.js bundled to one file), font (a data: URL of the bold mono font, or ''), glyphs
 * ({gid: {svg}} for GLYF glyph layers), title}. The data goes in a JSON script block with every
 * "<" escaped, so nothing in it (a layer named "</script>") can end the block.
 */
export function patternHtml(scene, {runtime, font = '', glyphs = {}, title = 'MIDA pattern'} = {}) {
  if (!runtime) throw new Error('patternHtml needs the runtime script');
  const sc = cleanScene(scene), ratio = fmt(frameAspect(sc));
  const used = {};
  for (const l of sc.layers) if (l.visible && l.shape === 'glyph') for (const id of l.glyphs) if (glyphs[id]) used[id] = {svg: String(glyphs[id].svg || '')};
  const data = JSON.stringify({scene: sc, glyphs: used}).replace(/</g, '\\u003c');
  const face = font && usesFont(sc) ? `@font-face{font-family:"JetBrains Mono";font-weight:${MONO_WEIGHT};src:url(${font}) format("woff2")}` : '';
  const bg = sc.transparent ? 'transparent' : sc.background;
  return [
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    `<title>${title.replace(/[<&]/g, c => (c === '<' ? '&lt;' : '&amp;'))}</title>`,
    `<style>${face}html,body{margin:0;width:100%;height:100%;overflow:hidden;background:${bg}}body{display:grid;place-items:center}`,
    `canvas{display:block;width:min(100vw,calc(100vh * ${ratio}));height:min(100vh,calc(100vw / ${ratio}))}</style></head>`,
    '<body><canvas aria-hidden="true"></canvas>',
    `<script type="application/json" id="mida-data">${data}</script>`,
    `<script>${runtime.replace(/<\/script/gi, '<\\/script')}</script>`,
    '</body></html>',
  ].join('');
}

/** A React component (one default export) that shows the HTML page in a sandboxed iframe. */
export function reactComponent(html, scene) {
  const pointer = usesPointer(cleanScene(scene)) ? 'auto' : 'none';
  return [
    '// A MIDA pattern. The page inside the iframe draws it; it needs no other files.',
    'export default function MidaPattern() {',
    '  return (',
    '    <iframe',
    '      title="MIDA pattern"',
    '      aria-hidden="true"',
    '      tabIndex={-1}',
    '      sandbox="allow-scripts"',
    `      style={{display: "block", width: "100%", height: "100%", border: 0, pointerEvents: "${pointer}"}}`,
    `      srcDoc={${JSON.stringify(html)}}`,
    '    />',
    '  );',
    '}',
    '',
  ].join('\n');
}

/** Whether the HTML page animates (some layer moves; a visitor who asks for less motion gets a still). */
export const htmlMoves = scene => sceneMoves(cleanScene(scene));
