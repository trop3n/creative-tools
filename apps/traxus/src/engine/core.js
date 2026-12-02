// TRAXUS's state and the bits every engine module shares. React reads S through useStore()
// (live.js re-exports it); engine code mutates S and calls emit().
import {useSyncExternalStore} from 'react';
import {toolStore} from '@studio/core';
import {cleanConfig, cleanKaleido, cleanState, stateFile, defaultConfig, linkCodeOf} from './config.js';

export const saved = toolStore('traxus');
export const FPS = 30;
const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const prefersStill = () => reduceMotion;
export const newSeed = () => 1 + Math.floor(Math.random() * 999999);

export const S = {
  view: 'tiles', // 'tiles' | 'kaleido'
  config: defaultConfig(), // the Tiles view's settings
  kaleido: cleanKaleido({}), // the Kaleidoscope view's settings
  starter: 'navy-gold', // the starter the Tiles view shows ('' once it has been edited)
  playing: !reduceMotion,
  time: 0, // seconds into the loop of the frame on show
  edit: false, // the tile editor: handles on the stage
  selected: null, // the selected handle {i, m, k, half}
  drag: null, // {kind: 'handle'|'detail'|'pan', ...} while a pointer is down on the Tiles stage
  videoLoops: 1, // whole loops in a Tiles MP4
  glyphCount: 0,
  glyphs: {}, // gid -> {id, name, svg, mask (a 2D canvas of its ink)}
  glyphsReady: false,
  exporting: null, // {done, total, label} while a still or an MP4 renders
  busy: false, // while a source opens
  looks: (saved.get('looks.v1', []) || []).filter(l => l && typeof l.name === 'string' && l.state),
  toast: null, // set by the app: (message, kind) => void
  // The Kaleidoscope view
  media: null, // {kind: 'sample'|'image'|'video'|'camera'|'tiles', label, el, video?, file?, w, h, dispose}
  glLost: false,
  glMissing: false,
};

// The saved state decides both views' settings.
const stored = saved.get('state.v1', null);
if (stored) {
  const st = cleanState(stored);
  S.config = st.tiles;
  S.kaleido = st.kaleido;
  S.view = st.view;
  S.starter = saved.get('starter', '') || '';
  S.videoLoops = Math.min(4, Math.max(1, Math.round(saved.get('videoLoops', 1)) || 1));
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
/** Keep the whole state for next time (a moment later, so sliders don't write on every step). */
export function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saved.set('state.v1', stateFile({view: S.view, tiles: S.config, kaleido: S.kaleido}));
    saved.set('starter', S.starter);
    saved.set('videoLoops', S.videoLoops);
  }, 250);
}
/** The whole state, cleaned. */
export const currentState = () => cleanState({view: S.view, tiles: S.config, kaleido: S.kaleido});

/** Whether the address carries a #c= link. */
export const hasLink = () => !!linkCodeOf(typeof location !== 'undefined' ? location.hash : '');
