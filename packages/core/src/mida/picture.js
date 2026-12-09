// The scene's picture, for Picture-mode layers: its darkness (255 − luminance) on a small grid,
// kept as base64 in the scene so links, projects and the HTML export carry it.
import {PICTURE_SIDE, cleanPicture} from './model.js';

/** Bytes to base64 (browser and Node). */
export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
/** base64 to bytes. */
export const fromBase64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));

/** Darkness per pixel of RGBA data (already over white): 255 − Rec. 709 luminance. */
export function darknessOf(rgba, w, h) {
  const out = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < out.length; i++, p += 4) out[i] = 255 - Math.round(0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2]);
  return out;
}

/** A scene picture from RGBA pixels (w, h at most PICTURE_SIDE): {w, h, data, name}. */
export function pictureFromRGBA(rgba, w, h, name = 'picture') {
  if (w > PICTURE_SIDE || h > PICTURE_SIDE) throw new Error(`a picture is at most ${PICTURE_SIDE} pixels on a side here`);
  return {w, h, data: toBase64(darknessOf(rgba, w, h)), name: String(name).slice(0, 120)};
}

/** The size to shrink a w × h picture to: at most PICTURE_SIDE on its long side. */
export function pictureSize(w, h) {
  const k = Math.min(1, PICTURE_SIDE / Math.max(w, h));
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

/** The picture ready to sample: {w, h, data: Uint8Array}, or null. */
export function decodePicture(p) {
  const c = cleanPicture(p);
  if (!c) return null;
  try {
    const data = fromBase64(c.data);
    return data.length === c.w * c.h ? {w: c.w, h: c.h, data} : null;
  } catch (e) {
    return null;
  }
}
