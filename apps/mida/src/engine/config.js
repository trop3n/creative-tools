// MIDA's files and links, framework-free so the Node checks can run them: project files, #c=
// links, the settings a saved SVG carries, and recipe steps. Everything from outside goes
// through cleanScene. Links and SVGs leave the picture out (it is large); project files keep it.
import {cleanScene} from '@studio/core/mida';

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const withoutPicture = sc => ({...cleanScene(sc), picture: null});

/** A project file (.mida.json): the whole scene, picture included. */
export const stateFile = sc => ({app: 'mida', version: 1, scene: cleanScene(sc)});
/** A project file's scene, or null when it isn't a MIDA project. */
export function readProject(json) {
  if (!isObj(json) || json.app !== 'mida' || !isObj(json.scene)) return null;
  return cleanScene(json.scene);
}

const b64u = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
// Numbers in links keep three decimals.
const short = (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e3) / 1e3 : v);

/** The scene as the code after #c= (deflated where the browser can), without its picture. */
export async function encodeLink(sc) {
  const json = new TextEncoder().encode(JSON.stringify(withoutPicture(sc), short));
  return typeof CompressionStream === 'function' ? 'z' + b64u(await through(json, new CompressionStream('deflate-raw'))) : 'j' + b64u(json);
}
/** The scene from a #c= code, cleaned; throws on a damaged code. */
export async function decodeLink(code) {
  if (typeof code !== 'string' || !/^[zj][A-Za-z0-9_-]+$/.test(code)) throw new Error('not a MIDA link');
  const bytes = unb64u(code.slice(1)), raw = code[0] === 'z' ? await through(bytes, new DecompressionStream('deflate-raw')) : bytes;
  return cleanScene(JSON.parse(new TextDecoder().decode(raw)));
}
/** The #c= code in an address hash, or null. */
export const linkCodeOf = hash => (/[#&]c=([zj][A-Za-z0-9_-]+)/.exec(hash || '') || [])[1] || null;

/** What a saved SVG keeps in <metadata id="mida"> (the scene without its picture). */
export const svgMeta = sc => JSON.stringify({app: 'mida', v: 1, scene: withoutPicture(sc)}, short);
/** The scene from a saved SVG's metadata JSON, or null. */
export function sceneFromSvgMeta(json) {
  return isObj(json) && json.app === 'mida' && isObj(json.scene) ? cleanScene(json.scene) : null;
}

/** A recipe step's settings: the scene (its picture comes in as the step's input) and the moment shown. */
export const recipeSettings = (sc, time = 0) => ({scene: withoutPicture(sc), time: num(time, 0, 1e4, 0)});
export const fromRecipe = s => ({scene: withoutPicture(isObj(s) ? s.scene : null), time: num(isObj(s) ? s.time : 0, 0, 1e4, 0)});

/** A file name for the scene: mida-<starter or "system">-<seed>. */
export const fileStem = (starter, seed) => `mida-${starter || 'system'}-${seed}`;
