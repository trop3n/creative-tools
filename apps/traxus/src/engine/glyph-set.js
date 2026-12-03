// The glyphs TRAXUS can draw in its tiles. GLYF's shared set fills the Detail pickers once GLYF
// has been opened; until then a small built-in set stands in. The stand-ins stay drawable after
// GLYF's set arrives, so a detail placed on one keeps its glyph on the stage, in PNGs and SVGs
// and after a reload; its picker lists it as a stand-in until another glyph is picked.

export const BUILTIN_GLYPHS = [
  {id: 'traxus-dot', name: 'Dot', svg: '<circle cx="50" cy="50" r="34" fill="currentColor"/>'},
  {id: 'traxus-ring', name: 'Ring', svg: '<circle cx="50" cy="50" r="37" fill="none" stroke="currentColor" stroke-width="11"/>'},
  {id: 'traxus-triangle', name: 'Triangle', svg: '<path d="M50 12 90 84H10Z" fill="currentColor"/>'},
  {id: 'traxus-square', name: 'Square', svg: '<rect x="16" y="16" width="68" height="68" fill="currentColor"/>'},
  {id: 'traxus-diamond', name: 'Diamond', svg: '<path d="M50 8 92 50 50 92 8 50Z" fill="currentColor"/>'},
  {id: 'traxus-star', name: 'Star', svg: '<path d="M50 6 61 37 95 38 68 58 78 91 50 71 22 91 32 58 5 38 39 37Z" fill="currentColor"/>'},
  {id: 'traxus-plus', name: 'Plus', svg: '<path d="M40 10h20v30h30v20H60v30H40V60H10V40h30Z" fill="currentColor"/>'},
  {id: 'traxus-bar', name: 'Bar', svg: '<rect x="8" y="40" width="84" height="20" fill="currentColor"/>'},
  {id: 'traxus-moon', name: 'Moon', svg: '<path d="M62 8a42 42 0 1 0 30 72 46 46 0 0 1-30-72Z" fill="currentColor"/>'},
  {id: 'traxus-chevron', name: 'Chevron', svg: '<path d="M10 30 50 66 90 30v24L50 90 10 54Z" fill="currentColor"/>'},
  {id: 'traxus-eye', name: 'Eye', svg: '<path d="M50 22C28 22 12 50 12 50s16 28 38 28 38-28 38-28-16-28-38-28Zm0 44a16 16 0 1 1 0-32 16 16 0 0 1 0 32Z" fill="currentColor"/>'},
  {id: 'traxus-grain', name: 'Grain', svg: '<g fill="currentColor"><circle cx="26" cy="26" r="9"/><circle cx="62" cy="22" r="7"/><circle cx="80" cy="50" r="10"/><circle cx="40" cy="56" r="12"/><circle cx="66" cy="80" r="8"/><circle cx="22" cy="80" r="6"/></g>'},
];

/**
 * The glyph sets for GLYF's shared glyphs (empty until GLYF has been opened): `pick`, what the
 * Detail pickers offer, and `draw`, every glyph a detail can name (GLYF's and the stand-ins).
 */
export function glyphSets(shared) {
  if (!shared?.length) return {pick: BUILTIN_GLYPHS, draw: BUILTIN_GLYPHS};
  const ids = new Set(shared.map(g => g.id));
  return {pick: shared, draw: [...shared, ...BUILTIN_GLYPHS.filter(g => !ids.has(g.id))]};
}

/**
 * A detail picker's options: the `pick` set, plus the detail's own glyph when it isn't in it (a
 * stand-in after GLYF's set arrived, or a glyph since removed from GLYF), so the picker shows it.
 */
export function glyphOptions(pick, draw, gid) {
  const opts = pick.map(g => ({value: g.id, label: g.name || 'Glyph'}));
  if (!gid || pick.some(g => g.id === gid)) return opts;
  const g = draw.find(x => x.id === gid);
  return [...opts, {value: gid, label: g ? `${g.name || 'Glyph'} (stand-in)` : 'Missing glyph'}];
}
