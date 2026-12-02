// The kaleidoscope in GLSL ES 3.00. kfold() is fold.js's foldInto() step for step
// (group = index in GROUPS); the fragment shader is mapping.js's frameMap() chain.
import {HEX_ROW} from './fold.js';

export const GLSL_FOLD = `
const float K_ROW = ${HEX_ROW.toFixed(16)};
vec3 kcycle(vec3 t) {
  if (t.x <= t.y && t.x <= t.z) return t.yzx;
  if (t.y <= t.z) return t.zxy;
  return t;
}
vec2 kfold(int group, vec2 p, float aspect, float skew) {
  int i = group;
  float x = p.x, y = p.y;
  if (i <= 1) {
    float v = y / aspect, u = x - skew * v;
    u = fract(u); v = fract(v);
    if (i == 1 && v > 0.5) { u = fract(1.0 - u); v = 1.0 - v; }
    return vec2(u + skew * v, v * aspect);
  }
  if (i <= 8) {
    float A = aspect, h = 0.5 * aspect;
    x = fract(x); y = fract(y / A) * A;
    if (i == 3) {
      if (x > 0.5) { x = 1.0 - x; y += h; if (y >= A) y -= A; }
    } else if (i == 7) {
      if (y > h) { x = fract(0.5 - x); y -= h; }
      if (x > 0.5) { x -= 0.5; y = h - y; }
    } else {
      if (x > 0.5) x = 1.0 - x;
      if (y > h) {
        if (i == 4) { x = 0.5 - x; y -= h; }
        else if (i == 6) { x = 0.5 - x; y = A - y; }
        else if (i != 2) y = A - y;
      }
      if (i == 8 && 2.0 * x + y / h > 1.0) { x = 0.5 - x; y = h - y; }
    }
    return vec2(x, y);
  }
  if (i <= 11) {
    x = fract(x); y = fract(y);
    if (i == 10) {
      if (x > 0.5) x = 1.0 - x;
      if (y > 0.5) y = 1.0 - y;
      if (y > x) { float t = x; x = y; y = t; }
    } else {
      float dx = x - 0.5, dy = y - 0.5;
      if (dx > 0.0 && dy > 0.0) { x = 0.5 - dx; y = 0.5 - dy; }
      else if (dx > 0.0) { x = 0.5 + dy; y = 0.5 - dx; }
      else if (dy > 0.0) { x = 0.5 - dy; y = 0.5 + dx; }
      if (i == 11 && x + y > 0.5) { float t = x; x = 0.5 - y; y = 0.5 - t; }
    }
    return vec2(x, y);
  }
  float v = y / K_ROW, u = x - 0.5 * v;
  u = fract(u); v = fract(v);
  float s = u + v;
  if (s <= 1.0) { vec3 t = kcycle(vec3(1.0 - s, u, v)); u = t.y; v = t.z; }
  else { vec3 t = kcycle(vec3(s - 1.0, 1.0 - u, 1.0 - v)); u = t.z + t.x; v = t.x + t.y - 1.0; }
  x = u + 0.5 * v; y = v * K_ROW;
  if (i == 13) { if (x > 0.5) x = 1.0 - x; }
  else if (i == 14) { if (y < 0.0) y = -y; }
  else if (i == 15) { if (y < 0.0) { x = 1.0 - x; y = -y; } }
  else if (i == 16) { if (y < 0.0) y = -y; if (x > 0.5) x = 1.0 - x; }
  return vec2(x, y);
}
`;

export const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// One pass: output pixel (y down) → plane → fold → source uv. The fold is an isometry,
// so every pixel reads the same footprint of the source: one mip level (uLod) for all.
export const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uTex;
uniform int uGroup;
uniform float uAspect, uSkew, uHeight, uLod;
uniform vec2 uMid, uShift, uUV0;
uniform mat2 uM, uS;
out vec4 o;
${GLSL_FOLD}
void main() {
  vec2 px = vec2(gl_FragCoord.x, uHeight - gl_FragCoord.y);
  vec2 q = kfold(uGroup, uM * (px - uMid) + uShift, uAspect, uSkew);
  o = vec4(textureLod(uTex, uS * q + uUV0, uLod).rgb, 1.0);
}`;
