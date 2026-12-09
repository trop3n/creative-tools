// Glyphs for MIDA's "GLYF glyphs" shape. GLYF shares its set with the suite once it has been
// opened (studio.shared.glyphs.v1, @studio/core glyphs.js); until then these stand in. They stay
// drawable after GLYF's set arrives, so a look made with them keeps its glyphs.

const burst = (() => {
  const pts = [];
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8 - Math.PI / 2, r = k % 2 ? 18 : 44;
    pts.push(`${Math.round(50 + r * Math.cos(a))} ${Math.round(50 + r * Math.sin(a))}`);
  }
  return `M${pts.join('L')}Z`;
})();

/** [{id, name, svg}]: SVG markup in a 100 × 100 box, filled with currentColor. */
export const STAND_IN_GLYPHS = Object.freeze([
  {id: 'mida-leaf', name: 'Leaf', svg: '<path d="M50 8C78 24 86 60 50 92 14 60 22 24 50 8Z" fill="currentColor"/>'},
  {id: 'mida-drop', name: 'Drop', svg: '<path d="M50 8C66 34 80 50 80 66a30 30 0 0 1-60 0c0-16 14-32 30-58Z" fill="currentColor"/>'},
  {id: 'mida-ring', name: 'Ring', svg: '<circle cx="50" cy="50" r="36" fill="none" stroke="currentColor" stroke-width="12"/>'},
  {id: 'mida-cross', name: 'Cross', svg: '<path d="M38 8h24v30h30v24H62v30H38V62H8V38h30Z" fill="currentColor"/>'},
  {id: 'mida-arch', name: 'Arch', svg: '<path d="M8 72a42 42 0 0 1 84 0Z" fill="currentColor"/>'},
  {id: 'mida-quarter', name: 'Quarter', svg: '<path d="M14 86V14a72 72 0 0 1 72 72Z" fill="currentColor"/>'},
  {id: 'mida-diamond', name: 'Diamond', svg: '<path d="M50 6 94 50 50 94 6 50Z" fill="currentColor"/>'},
  {id: 'mida-chevron', name: 'Chevron', svg: '<path d="M8 28 50 62 92 28v26L50 88 8 54Z" fill="currentColor"/>'},
  {id: 'mida-sprout', name: 'Sprout', svg: '<path d="M46 92V54C28 54 14 42 12 18c20 0 32 12 34 28 2-20 16-34 40-34 0 24-14 40-34 42v38Z" fill="currentColor"/>'},
  {id: 'mida-burst', name: 'Burst', svg: `<path d="${burst}" fill="currentColor"/>`},
]);

/**
 * The glyphs MIDA can offer and draw: `pick` (the pickers' list: GLYF's set, or the stand-ins
 * until GLYF has shared one) and `draw` (every glyph a layer can name: GLYF's, then the stand-ins).
 */
export function glyphSets(shared) {
  if (!shared || !shared.length) return {pick: STAND_IN_GLYPHS, draw: STAND_IN_GLYPHS};
  const ids = new Set(shared.map(g => g.id));
  return {pick: shared, draw: [...shared, ...STAND_IN_GLYPHS.filter(g => !ids.has(g.id))]};
}
