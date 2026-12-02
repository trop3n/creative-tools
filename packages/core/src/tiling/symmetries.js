// The tile symmetries TRAXUS offers. Each is a skeleton polygon (clockwise on screen, y-down)
// plus, for every edge, its partner edge and whether the neighbor across it is flipped.
// The neighbor across edge i is g_i(tile), where g_i is the isometry taking the partner edge
// onto edge i. A self-partnered edge turns a half-turn about its midpoint (Heesch C);
// pairs are translations (T), rotations about a shared corner (C3, C4, C6) or, flipped,
// glide reflections (G). Every entry here is checked in test/tiling.test.js by filling the
// plane with randomly bent tiles and counting coverage.
import {mapSegment, polygonArea, centroid} from './geom.js';

const r3 = Math.sqrt(3);
const SQUARE = [[0, 0], [1, 0], [1, 1], [0, 1]];
const HEXAGON = [0, 1, 2, 3, 4, 5].map(k => [Math.cos(k * Math.PI / 3), Math.sin(k * Math.PI / 3)]);
const TRIANGLE = [[0, 0], [1, 0], [0.5, r3 / 2]];
const RIGHT_TRIANGLE = [[0, 0], [1, 0], [0, 1]];
const DIAMOND = [[0, 0], [1, 0], [1.5, r3 / 2], [0.5, r3 / 2]];

const e = (p, f = false) => ({p, f});

/** Families in menu order: [id, label]. A symmetry's family is how many ways its tiles face. */
export const FAMILIES = [
  ['1', '1-way'], ['2', '2-way'], ['2f', '2-way with flip'], ['3', '3-way'],
  ['4', '4-way'], ['4f', '4-way with flip'], ['6', '6-way'],
];

const DEFS = [
  {id: 'sq-t', family: '1', name: 'Squares that slide', heesch: 'TTTT', verts: SQUARE, edges: [e(2), e(3), e(0), e(1)]},
  {id: 'hex-t', family: '1', name: 'Hexagons that slide', heesch: 'TTTTTT', verts: HEXAGON, edges: [e(3), e(4), e(5), e(0), e(1), e(2)]},
  {id: 'sq-tc', family: '2', name: 'Squares, two sides turn', heesch: 'TCTC', verts: SQUARE, edges: [e(2), e(1), e(0), e(3)]},
  {id: 'sq-c', family: '2', name: 'Squares, every side turns', heesch: 'CCCC', verts: SQUARE, edges: [e(0), e(1), e(2), e(3)]},
  {id: 'hex-tc', family: '2', name: 'Hexagons, four sides turn', heesch: 'TCCTCC', verts: HEXAGON, edges: [e(3), e(1), e(2), e(0), e(4), e(5)]},
  {id: 'sq-tg', family: '2f', name: 'Squares, sides flip', heesch: 'TGTG', verts: SQUARE, edges: [e(2), e(3, true), e(0), e(1, true)]},
  {id: 'sq-gg', family: '2f', name: 'Squares, corners flip', heesch: 'G1G1G2G2', verts: SQUARE, edges: [e(1, true), e(0, true), e(3, true), e(2, true)]},
  {id: 'hex-tg', family: '2f', name: 'Hexagons, sides flip', heesch: 'TG1G1TG2G2', verts: HEXAGON, edges: [e(3), e(2, true), e(1, true), e(0), e(5, true), e(4, true)]},
  {id: 'hex-c3', family: '3', name: 'Hexagons, three-way', heesch: 'C3C3C3C3C3C3', verts: HEXAGON, edges: [e(1), e(0), e(3), e(2), e(5), e(4)]},
  {id: 'dia-c3', family: '3', name: 'Diamonds, three-way', heesch: 'C3C3C3C3', verts: DIAMOND, edges: [e(1), e(0), e(3), e(2)]},
  {id: 'sq-c4', family: '4', name: 'Squares, four-way', heesch: 'C4C4C4C4', verts: SQUARE, edges: [e(1), e(0), e(3), e(2)]},
  {id: 'tri-c4', family: '4', name: 'Triangles, four-way', heesch: 'CC4C4', verts: RIGHT_TRIANGLE, edges: [e(2), e(1), e(0)]},
  {id: 'sq-cg', family: '4f', name: 'Squares, turn and flip', heesch: 'CGCG', verts: SQUARE, edges: [e(0), e(3, true), e(2), e(1, true)]},
  {id: 'sq-gg2', family: '4f', name: 'Squares, every side flips', heesch: 'G1G2G1G2', verts: SQUARE, edges: [e(2, true), e(3, true), e(0, true), e(1, true)]},
  {id: 'hex-cg', family: '4f', name: 'Hexagons, turn and flip', heesch: 'CG1CG2G1G2', verts: HEXAGON, edges: [e(0), e(4, true), e(2), e(5, true), e(1, true), e(3, true)]},
  {id: 'tri-c6', family: '6', name: 'Triangles, six-way', heesch: 'CC6C6', verts: TRIANGLE, edges: [e(1), e(0), e(2)]},
];

function build(def) {
  const V = def.verts, n = V.length;
  const gens = def.edges.map((ed, i) => {
    const j = ed.p, a = V[i], b = V[(i + 1) % n], c = V[j], d = V[(j + 1) % n];
    // Direct: the partner edge runs backward onto this one. Flipped: forward.
    return ed.f ? mapSegment(c, d, a, b, true) : mapSegment(d, c, a, b, false);
  });
  // An edge is a master when it holds the points: a self edge, or the lower of a pair.
  const roles = def.edges.map((ed, i) => (ed.p === i ? 'self' : i < ed.p ? 'master' : 'derived'));
  const area = polygonArea(V);
  const xs = V.map(v => v[0]), ys = V.map(v => v[1]);
  const c = centroid(V);
  return Object.freeze({
    ...def, n, gens, roles, area,
    size: Math.sqrt(area),
    center: c,
    circumradius: Math.max(...V.map(v => Math.hypot(v[0] - c[0], v[1] - c[1]))),
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    familyLabel: FAMILIES.find(f => f[0] === def.family)[1],
  });
}

export const SYMMETRIES = DEFS.map(build);
export const SYMMETRY = Object.fromEntries(SYMMETRIES.map(s => [s.id, s]));
export const DEFAULT_SYMMETRY = 'hex-c3';

/** A symmetry by id, falling back to the default. */
export const symmetry = id => SYMMETRY[id] || SYMMETRY[DEFAULT_SYMMETRY];
