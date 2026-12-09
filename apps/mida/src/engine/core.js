// MIDA's state and the bits every engine module shares. React reads S through useStore();
// engine code mutates S and calls emit().
import {useSyncExternalStore} from 'react';
import {toolStore} from '@studio/core';
import {STARTERS, starterScene, cleanScene} from '@studio/core/mida';
import {stateFile, readProject, linkCodeOf} from './config.js';

export const saved = toolStore('mida');
export const FPS = 30;
const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const prefersStill = () => reduceMotion;
export const newSeed = () => Math.floor(Math.random() * 1000000);

export const S = {
  scene: starterScene(STARTERS[0].id),
  starter: STARTERS[0].id, // the starter on show ('' once edited)
  sel: 0, // the selected layer's index
  playing: !reduceMotion,
  time: 0, // seconds into the loop of the frame on show
  pointer: null, // {x, y} in pattern units while the pointer is over the stage
  version: 0, // goes up with every change to the picture on show
  videoLoops: 1, // whole loops in an MP4
  colors: 'brand', // where New system takes its colors: 'brand' or a suite palette id
  glyphCount: 0, // GLYF glyphs shared with the suite
  glyphsReady: false,
  exporting: null, // {done, total, label} while an MP4 renders
  looks: (saved.get('looks.v1', []) || []).filter(l => l && typeof l.name === 'string' && l.state),
  toast: null, // set by the app: (message, kind) => void
};

// The last session's scene, unless the page opens with a link.
const stored = saved.get('state.v1', null);
if (stored) {
  const sc = readProject(stored);
  if (sc) {
    S.scene = sc;
    S.starter = saved.get('starter', '') || '';
    S.sel = Math.min(sc.layers.length - 1, Math.max(0, Math.round(saved.get('sel', 0)) || 0));
    S.videoLoops = Math.min(4, Math.max(1, Math.round(saved.get('videoLoops', 1)) || 1));
    S.colors = typeof saved.get('colors', 'brand') === 'string' ? saved.get('colors', 'brand') : 'brand';
  }
}

let version = 0;
const subs = new Set();
export function emit() { version++; subs.forEach(f => f()); }
export function useStore() {
  useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => version);
  return S;
}
export const toast = (msg, kind = 'info') => S.toast?.(msg, kind);

let saveTimer = 0;
/** Keep the scene for next time (a moment later, so sliders don't write on every step). */
export function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (!saved.set('state.v1', stateFile(S.scene))) saved.set('state.v1', stateFile({...S.scene, picture: null}));
    saved.set('starter', S.starter);
    saved.set('sel', S.sel);
    saved.set('videoLoops', S.videoLoops);
    saved.set('colors', S.colors);
  }, 250);
}

/** The selected layer. */
export const selected = () => S.scene.layers[Math.min(S.sel, S.scene.layers.length - 1)];
/** Whether the address carries a #c= link. */
export const hasLink = () => !!linkCodeOf(typeof location !== 'undefined' ? location.hash : '');
export {cleanScene};
