// The WebGL2 kaleidoscope: one program, the group picked by a uniform. Each draw()
// uploads the source (skip with params.upload === false for stills), then folds it into
// the whole canvas. Mip levels are built only when the source is being shrunk.
import {VERT, FRAG} from './shader.js';
import {frameMap} from './mapping.js';

const UNIFORMS = ['uTex', 'uGroup', 'uAspect', 'uSkew', 'uHeight', 'uLod', 'uMid', 'uShift', 'uUV0', 'uM', 'uS'];

/** Natural size of an image, video, canvas, ImageBitmap, OffscreenCanvas or VideoFrame ([0, 0] until it has one). */
export function sourceSize(el, out = [0, 0]) {
  if ('videoWidth' in el) { out[0] = el.videoWidth; out[1] = el.videoHeight; }
  else if ('naturalWidth' in el) { out[0] = el.complete ? el.naturalWidth : 0; out[1] = el.complete ? el.naturalHeight : 0; }
  else if ('displayWidth' in el) { out[0] = el.displayWidth; out[1] = el.displayHeight; }
  else { out[0] = el.width || 0; out[1] = el.height || 0; }
  return out;
}

/**
 * Create the renderer on `canvas` (one is made if omitted), or return null without WebGL2.
 * draw(source, params) folds `source` through params.group (see DEFAULT_PARAMS) into the
 * whole canvas and returns false when it couldn't draw (context lost, source not ready).
 */
export function createKaleido(canvas) {
  canvas = canvas || document.createElement('canvas');
  const gl = canvas.getContext('webgl2', {alpha: false, premultipliedAlpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true});
  if (!gl) return null;

  let lost = false, prog = null, tex = null, vao = null, U = {};
  let texSrc = null, texW = 0, texH = 0, mips = false, minFilter = 0;
  const f = {}, size = [0, 0], M = new Float32Array(4), S = new Float32Array(4);

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('Kaleido shader: ' + gl.getShaderInfoLog(s));
    return s;
  };

  /** Build (or rebuild, after a lost context comes back) everything on the GPU. */
  function init() {
    prog = gl.createProgram();
    const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(prog, vs); gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('Kaleido shader: ' + gl.getProgramInfoLog(prog));
    gl.deleteShader(vs); gl.deleteShader(fs);
    U = {};
    for (const name of UNIFORMS) U[name] = gl.getUniformLocation(prog, name);
    vao = gl.createVertexArray();
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    texSrc = null; texW = texH = 0; mips = false; minFilter = gl.LINEAR;
  }

  const onLost = e => { e.preventDefault(); lost = true; };
  const onRestored = () => { init(); lost = false; };
  canvas.addEventListener?.('webglcontextlost', onLost);
  canvas.addEventListener?.('webglcontextrestored', onRestored);
  init();

  const isLost = () => lost || gl.isContextLost();

  return {
    canvas,
    gl,
    isLost,

    /** Size the canvas (device pixels); a no-op when it already is that size. */
    resize(w, h) {
      w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
    },

    draw(source, params = {}) {
      if (!source || isLost()) return false;
      sourceSize(source, size);
      const sw = size[0], sh = size[1];
      if (!sw || !sh) return false;
      const W = canvas.width, H = canvas.height;
      frameMap(params, W, H, sw, sh, f);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (params.upload !== false || source !== texSrc || sw !== texW || sh !== texH) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        if (sw === texW && sh === texH) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
        texSrc = source; texW = sw; texH = sh; mips = false;
      }
      // Shrinking the source: read a blurrier mip level instead of skipping pixels.
      const shrink = f.lod > 0.25;
      if (shrink && !mips) { gl.generateMipmap(gl.TEXTURE_2D); mips = true; }
      const filter = shrink ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR;
      if (filter !== minFilter) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); minFilter = filter; }

      gl.useProgram(prog);
      gl.uniform1i(U.uTex, 0);
      gl.uniform1i(U.uGroup, f.group);
      gl.uniform1f(U.uAspect, f.aspect);
      gl.uniform1f(U.uSkew, f.skew);
      gl.uniform1f(U.uHeight, H);
      gl.uniform1f(U.uLod, shrink ? f.lod : 0);
      gl.uniform2f(U.uMid, f.mx, f.my);
      gl.uniform2f(U.uShift, f.tx, f.ty);
      gl.uniform2f(U.uUV0, f.u0, f.v0);
      M[0] = f.m00; M[1] = f.m10; M[2] = f.m01; M[3] = f.m11; // column-major
      S[0] = f.s00; S[1] = f.s10; S[2] = f.s01; S[3] = f.s11;
      gl.uniformMatrix2fv(U.uM, false, M);
      gl.uniformMatrix2fv(U.uS, false, S);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.bindVertexArray(vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },

    dispose() {
      canvas.removeEventListener?.('webglcontextlost', onLost);
      canvas.removeEventListener?.('webglcontextrestored', onRestored);
      if (gl.isContextLost()) return;
      gl.deleteProgram(prog);
      gl.deleteTexture(tex);
      gl.deleteVertexArray(vao);
      texSrc = null;
    },
  };
}
