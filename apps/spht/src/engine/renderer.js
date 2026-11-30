// SPHT's WebGL2 renderer. One pass draws the cell picture straight from two small
// textures (a byte per cell for color and size, and one for the path line through it):
// tiles, dots, round dots or pixels, with solid runners and path lines on top. The same
// pass does the melt: blocks of the frame (some big, some split) take turns holding the
// last frame instead of the fresh one, pushed, zoomed and swirled a little each frame,
// sometimes gone to black, with fresh marks always drawn over them. The frame lives in
// two textures that swap (each frame reads the last). Then an optional glow: the bright
// parts at a quarter size, blurred, added back.

const VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const MAX_HEADS = 64;

const FS_MAIN = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uCells, uPaths, uPrev;
uniform vec2 uRes, uGrid;
uniform int uShape, uFirst, uHeadCount, uSolid;
uniform float uGap, uLineW;
uniform vec3 uBg, uLines, uHeadColor;
uniform vec4 uHeads[${MAX_HEADS}];
uniform float uTime, uMelt, uBlock, uDrift, uSwirl, uStretch, uHoles, uHold, uSeed, uSoft, uDim;
out vec4 o;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}

// The fresh picture at pixel px (y down): its color, and how much of it is foreground.
vec4 fresh(vec2 px) {
  vec2 pitch = uRes / uGrid;
  vec2 g = px / pitch;
  ivec2 c = clamp(ivec2(floor(g)), ivec2(0), ivec2(uGrid) - 1);
  vec2 f = g - vec2(c) - 0.5;
  float aa = 1.0 / min(pitch.x, pitch.y); // a pixel, in cells
  vec4 cell = texelFetch(uCells, c, 0);
  float a = floor(cell.a * 255.0 + 0.5);
  float isFg = step(127.5, a);
  float size = mod(a, 128.0) / 127.0;
  float hf = 0.5 * (1.0 - uGap);
  float d;
  if (uShape == 0) { vec2 q = abs(f) - hf; d = max(q.x, q.y); }
  else if (uShape == 1) {
    // Dots: circles that square off as they grow.
    float h = hf * size;
    float r = h * (1.0 - 0.55 * smoothstep(0.55, 1.0, size));
    vec2 q = abs(f) - (h - r);
    d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  } else if (uShape == 2) d = length(f) - hf * size;
  else { vec2 q = abs(f) - hf * size; d = max(q.x, q.y); }
  float cov = (uShape == 0 || size > 0.0) ? clamp(0.5 - d / aa, 0.0, 1.0) : 0.0;
  vec3 col = mix(uShape == 0 ? uLines : uBg, cell.rgb, cov);
  float fg = isFg * cov;

  // Solid runners: one block each, no grid lines inside.
  if (uSolid == 1) {
    for (int k = 0; k < ${MAX_HEADS}; k++) {
      if (k >= uHeadCount) break;
      vec4 h = uHeads[k];
      vec2 q = max(h.xy + 0.5 - hf - g, g - (h.xy + h.z - 0.5 + hf));
      float hc = clamp(0.5 - max(q.x, q.y) / aa, 0.0, 1.0);
      col = mix(col, uHeadColor, hc);
      fg = max(fg, hc);
    }
  }

  // Path lines, from the cell's center out through the sides it connects.
  vec4 pth = texelFetch(uPaths, c, 0);
  float pa = floor(pth.a * 255.0 + 0.5);
  int bits = int(mod(pa, 16.0));
  if (bits != 0 && uLineW > 0.0) {
    float s = floor(pa / 16.0) / 15.0;
    float t = uLineW * 0.5;
    float ax = clamp(0.5 - (abs(f.x) - t) / aa, 0.0, 1.0);
    float ay = clamp(0.5 - (abs(f.y) - t) / aa, 0.0, 1.0);
    float l = 0.0;
    if ((bits & 1) != 0 && f.y <= t) l = max(l, ax);
    if ((bits & 4) != 0 && f.y >= -t) l = max(l, ax);
    if ((bits & 2) != 0 && f.x >= -t) l = max(l, ay);
    if ((bits & 8) != 0 && f.x <= t) l = max(l, ay);
    l *= smoothstep(0.0, 0.5, s);
    col = mix(col, pth.rgb, l);
    fg = max(fg, l);
  }
  return vec4(col, fg);
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 px = vec2(fc.x, uRes.y - fc.y);
  vec4 fr = fresh(px);
  vec3 col = fr.rgb;
  if (uMelt > 0.0 && uFirst == 0) {
    vec2 pitch = uRes / uGrid;
    vec2 g = px / pitch;
    // Blocks: a big one stays whole, or splits into halves or quarters, now and then anew.
    vec2 big = floor(g / (uBlock * 4.0));
    float era = floor(uTime / (uHold * 4.0) + hash12(big + uSeed));
    float hs = hash12(big * 1.7 + era * 3.1 + uSeed);
    float bs = uBlock * (hs < 0.25 ? 4.0 : hs < 0.6 ? 2.0 : 1.0);
    vec2 blk = floor(g / bs);
    vec2 id = blk * bs + vec2(bs * 7.31, bs * 1.93);
    float epoch = floor(uTime / uHold + hash12(id * 0.37 + uSeed));
    vec2 key = id + epoch * vec2(17.17, 3.71) + uSeed;
    if (hash12(key) < uMelt) {
      // Hold the last frame here: slid, zoomed about the block's center and swirled.
      vec2 uv = fc / uRes;
      vec2 cpx = (blk + 0.5) * bs * pitch;
      vec2 cuv = vec2(cpx.x, uRes.y - cpx.y) / uRes;
      vec2 mv = hash22(key * 1.31) * 2.0 - 1.0;
      // Mostly zooming out, which folds the grid into finer and finer moiré; now and then in.
      float z = 1.0 - (hash12(key * 2.7) - 0.25) * 0.08 * uStretch;
      vec2 suv = cuv + (uv - cuv) / z;
      suv -= mv * uDrift * 0.5 * pitch / uRes;
      // Swirl: a smooth field, up to about a cell a frame, that turns slowly.
      vec2 sp = uv * vec2(uRes.x / uRes.y, 1.0) * 7.0;
      vec2 sw = vec2(vnoise(sp + vec2(uTime * 0.3, uSeed)), vnoise(sp + vec2(19.3, uSeed - uTime * 0.27))) - 0.5;
      suv += sw * uSwirl * 2.0 * pitch / uRes;
      // Nearest pixels keep the grid crisp (it shears and beats into moiré); Blur softens it.
      vec3 prev = texelFetch(uPrev, ivec2(clamp(suv * uRes, vec2(0.0), uRes - 1.0)), 0).rgb;
      if (uSoft > 0.0) prev = mix(prev, texture(uPrev, suv).rgb, uSoft);
      prev *= 1.0 - 0.04 * uDim; // what's held darkens
      float hole = step(hash12(key * 3.9 + 11.0), uHoles);
      col = mix(mix(prev, vec3(0.0), hole), fr.rgb, fr.a);
    }
  }
  o = vec4(col, 1.0);
}`;

// The bright parts, at a quarter size (four bilinear taps cover each 4 × 4).
const FS_BRIGHT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uTexel;
out vec4 o;
void main() {
  vec3 c = 0.25 * (texture(uSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture(uSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb
    + texture(uSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture(uSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb);
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(0.3, 0.9, l), 1.0);
}`;

const FS_BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc;
uniform vec2 uStep;
out vec4 o;
void main() {
  vec3 c = texture(uSrc, vUv).rgb * 0.2270;
  c += (texture(uSrc, vUv + uStep * 1.3846).rgb + texture(uSrc, vUv - uStep * 1.3846).rgb) * 0.3162;
  c += (texture(uSrc, vUv + uStep * 3.2308).rgb + texture(uSrc, vUv - uStep * 3.2308).rgb) * 0.0703;
  o = vec4(c, 1.0);
}`;

const FS_OUT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrc, uBloom;
uniform float uGlow;
out vec4 o;
void main() {
  vec3 c = texture(uSrc, vUv).rgb;
  if (uGlow > 0.0) c += texture(uBloom, vUv).rgb * uGlow * 1.8;
  o = vec4(c, 1.0);
}`;

function compile(gl, fs) {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh) || 'shader error');
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(prog) || 'link error');
  const u = {};
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) {
    const name = gl.getActiveUniform(prog, i).name;
    u[name.replace(/\[0\]$/, '')] = gl.getUniformLocation(prog, name);
  }
  return {prog, u};
}

const SHAPE_INDEX = {tile: 0, dot: 1, round: 2, square: 3};

/** A renderer bound to one canvas. Throws when WebGL2 isn't there. */
export function createRenderer(canvas, {preserve = false} = {}) {
  const gl = canvas.getContext('webgl2', {antialias: false, depth: false, stencil: false, alpha: false, preserveDrawingBuffer: preserve});
  if (!gl) throw new Error('WebGL2 unavailable');
  const main = compile(gl, FS_MAIN), bright = compile(gl, FS_BRIGHT), blur = compile(gl, FS_BLUR), out = compile(gl, FS_OUT);
  const vao = gl.createVertexArray();
  let lost = false;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; });

  const tex = (filter) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const cellTex = tex(gl.NEAREST), pathTex = tex(gl.NEAREST);
  let gridW = 0, gridH = 0;

  // Render targets: two full-size frames that swap, two quarter-size ones for the glow.
  const target = () => ({tex: tex(gl.LINEAR), fbo: gl.createFramebuffer(), w: 0, h: 0});
  const frames = [target(), target()], small = [target(), target()];
  function size(t, w, h) {
    if (t.w === w && t.h === h) return;
    t.w = w; t.h = h;
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && !gl.isContextLost()) {
      throw new Error(`This browser cannot draw a ${w} × ${h} frame. Try a smaller size.`);
    }
  }
  let cur = 0, have = 0; // which frame is newest; how many frames hold a picture (0..2)

  function upload(t, data, w, h) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    if (w === gridW && h === gridH) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  }
  const pass = (p, t, w, h) => {
    gl.useProgram(p.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null);
    gl.viewport(0, 0, w, h);
  };
  const bindTex = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  return {
    get lost() { return lost || gl.isContextLost(); },
    /** Forget the held frames (the next frame starts the melt over). */
    reset() { have = 0; },
    /**
     * Draw a frame. advance: a new moment (the melt reads the frame before); otherwise the
     * same moment again with new settings (it reads the same frame as last time).
     */
    render(f, {advance = true} = {}) {
      if (this.lost) return;
      const W = canvas.width, H = canvas.height;
      if (frames[0].w !== W || frames[0].h !== H) { size(frames[0], W, H); size(frames[1], W, H); have = 0; }
      gl.bindVertexArray(vao);
      gl.disable(gl.BLEND);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      upload(cellTex, f.cells, f.cols, f.rows);
      upload(pathTex, f.paths, f.cols, f.rows);
      gridW = f.cols; gridH = f.rows;

      let to, from, first;
      if (advance || have === 0) { to = 1 - cur; from = cur; first = have === 0; }
      else { to = cur; from = 1 - cur; first = have < 2; }

      const u = main.u;
      pass(main, frames[to], W, H);
      bindTex(0, cellTex); bindTex(1, pathTex); bindTex(2, frames[from].tex);
      gl.uniform1i(u.uCells, 0); gl.uniform1i(u.uPaths, 1); gl.uniform1i(u.uPrev, 2);
      gl.uniform2f(u.uRes, W, H);
      gl.uniform2f(u.uGrid, f.cols, f.rows);
      gl.uniform1i(u.uShape, SHAPE_INDEX[f.shape] ?? 0);
      gl.uniform1i(u.uFirst, first ? 1 : 0);
      gl.uniform1f(u.uGap, f.gap);
      gl.uniform1f(u.uLineW, f.lineW);
      gl.uniform3fv(u.uBg, f.bg);
      gl.uniform3fv(u.uLines, f.lines);
      gl.uniform3fv(u.uHeadColor, f.headColor);
      gl.uniform1i(u.uSolid, f.solid ? 1 : 0);
      gl.uniform1i(u.uHeadCount, Math.min(MAX_HEADS, f.headCount));
      if (u.uHeads) gl.uniform4fv(u.uHeads, f.heads);
      gl.uniform1f(u.uTime, f.time);
      gl.uniform1f(u.uMelt, f.melt);
      gl.uniform1f(u.uBlock, f.block);
      gl.uniform1f(u.uDrift, f.drift);
      gl.uniform1f(u.uSwirl, f.swirl);
      gl.uniform1f(u.uStretch, f.stretch);
      gl.uniform1f(u.uHoles, f.holes);
      gl.uniform1f(u.uHold, f.hold);
      gl.uniform1f(u.uSeed, f.seedKey);
      gl.uniform1f(u.uSoft, f.soft);
      gl.uniform1f(u.uDim, f.dim);
      draw();
      cur = to;
      if (advance || have === 0) have = Math.min(2, have + 1);

      // Glow: bright parts at a quarter size, blurred twice each way.
      const glow = f.glow > 0;
      if (glow) {
        const sw = Math.max(1, Math.round(W / 4)), sh = Math.max(1, Math.round(H / 4));
        size(small[0], sw, sh); size(small[1], sw, sh);
        pass(bright, small[0], sw, sh);
        bindTex(0, frames[cur].tex);
        gl.uniform1i(bright.u.uSrc, 0);
        gl.uniform2f(bright.u.uTexel, 1 / W, 1 / H);
        draw();
        for (const spread of [1, 2]) {
          pass(blur, small[1], sw, sh); bindTex(0, small[0].tex); gl.uniform1i(blur.u.uSrc, 0);
          gl.uniform2f(blur.u.uStep, spread / sw, 0); draw();
          pass(blur, small[0], sw, sh); bindTex(0, small[1].tex); gl.uniform1i(blur.u.uSrc, 0);
          gl.uniform2f(blur.u.uStep, 0, spread / sh); draw();
        }
      }
      pass(out, null, W, H);
      bindTex(0, frames[cur].tex); bindTex(1, small[0].tex);
      gl.uniform1i(out.u.uSrc, 0); gl.uniform1i(out.u.uBloom, 1);
      gl.uniform1f(out.u.uGlow, glow ? f.glow : 0);
      draw();
    },
    /** Free the GPU memory. lose: also give up the context (not for a canvas that may come back). */
    dispose({lose = true} = {}) {
      for (const t of [...frames, ...small]) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); }
      gl.deleteTexture(cellTex); gl.deleteTexture(pathTex);
      for (const p of [main, bright, blur, out]) gl.deleteProgram(p.prog);
      gl.deleteVertexArray(vao);
      if (lose) gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
