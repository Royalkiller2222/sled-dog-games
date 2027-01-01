// One full-screen shader on one canvas.
export const HEAD = /* glsl */`#version 300 es
precision highp float; out vec4 o;
float bayer(ivec2 p){ int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[(p.y & 3) * 4 + (p.x & 3)]) + .5) / 16.; }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
`;

export class Screen {
  constructor(canvas, fragment) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) throw new Error('This browser has no WebGL.');
    this.canvas = canvas; const program = this.program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }'], [gl.FRAGMENT_SHADER, HEAD + fragment]]) {
      const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(program, s);
    }
    gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program)); gl.useProgram(program); this.at = {}; this.units = 0;
  }
  size(w, h) { if (this.canvas.width === w && this.canvas.height === h) return; this.canvas.width = w; this.canvas.height = h; this.gl.viewport(0, 0, w, h); }
  set(name, ...v) { const { gl } = this, at = this.at[name] ??= gl.getUniformLocation(this.program, name); if (Array.isArray(v[0])) gl[`uniform${v[0].length}fv`](at, v.flat()); else gl[`uniform${v.length}f`](at, ...v); }
  texture(name) {
    const { gl } = this, unit = this.units++, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); gl.uniform1i(gl.getUniformLocation(this.program, name), unit);
    return (source) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); };
  }
  draw() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
}

// How far a tall section has been scrolled through: 0 when its top reaches the top of the window, 1 when its bottom reaches the bottom.
export const through = (section) => { const r = section.getBoundingClientRect(); return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight))); };
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Calls draw(seconds) on every frame, but only while the element is on screen.
export function whileSeen(el, draw) {
  let seen = false, last = 0; const tick = (now) => { if (!seen) return; draw(Math.min(.1, (now - last) / 1000), now / 1000); last = now; requestAnimationFrame(tick); };
  new IntersectionObserver(([e]) => { if (e.isIntersecting && !seen) { seen = true; last = performance.now(); requestAnimationFrame(tick); } else if (!e.isIntersecting) seen = false; }, { rootMargin: '15% 0px' }).observe(el);
}
