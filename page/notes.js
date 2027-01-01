// The jump's streaks swing upright, turn into falling notes, and the notes land as KeyFall's own title.
// Every bar is one upright slice of a letter, so the name really is written in notes.
const COLOURS = [[0, 1, 1], [1, 0, .71], [1, .90, 0], [0, 1, .31], [1, .47, 0], [.71, 0, 1], [1, .12, .12]];   // the game's own
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const random = (seed) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const VS = `#version 300 es
layout(location=0) in vec4 aBox; layout(location=1) in vec4 aTint; layout(location=2) in vec2 aMore; uniform vec2 uRes; out vec2 vAt, vHalf; out vec4 vTint; out float vHot;
void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float g = aMore.y; vHalf = aBox.zw * .5; vAt = c * (vHalf + g); vTint = aTint; vHot = g; float s = sin(aMore.x), k = cos(aMore.x); vec2 p = aBox.xy + mat2(k, s, -s, k) * vAt; gl_Position = vec4(p / uRes * vec2(2, -2) + vec2(-1, 1), 0, 1); }`;
const FS = `#version 300 es
precision highp float; in vec2 vAt, vHalf; in vec4 vTint; in float vHot; out vec4 o;
void main(){ float r = min(min(vHalf.x, vHalf.y), 5.); vec2 q = abs(vAt) - vHalf + r; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r, core = smoothstep(.7, -.7, d), glow = vHot > .5 ? pow(max(0., 1. - max(d, 0.) / vHot), 2.6) * .42 : 0.;
  float edge = smoothstep(-2.6, -1., d) * .35, foot = smoothstep(vHalf.y - 3.5, vHalf.y - 2., vAt.y) * .6; vec3 c = vTint.rgb * (.78 + edge) + foot * vTint.rgb; float a = core * vTint.a; o = vec4(c * a + vTint.rgb * glow * vTint.a * (1. - core), a + glow * vTint.a * .25 * (1. - core)); }`;

export class Notes {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) throw new Error('This browser has no WebGL.'); this.canvas = canvas;
    const p = gl.createProgram(); for (const [t, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); gl.attachShader(p, s); } gl.linkProgram(p); gl.useProgram(p);
    this.res = gl.getUniformLocation(p, 'uRes'); this.buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer); [[0, 4, 0], [1, 4, 16], [2, 2, 32]].forEach(([i, n, off]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off); gl.vertexAttribDivisor(i, 1); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.cut(); this.data = new Float32Array(this.bars.length * 10);
  }
  // Slice the title into upright runs.
  cut() {
    const C = 119, R = 21, c = document.createElement('canvas'); c.width = C * 8; c.height = R * 8; const x = c.getContext('2d', { willReadFrequently: true }); x.font = "700 100px 'Courier Prime', 'Courier New', monospace"; x.textBaseline = 'alphabetic'; const m = x.measureText('KEYFALL');
    x.setTransform(c.width / m.width, 0, 0, c.height / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent), 0, 0); x.fillText('KEYFALL', 0, m.actualBoundingBoxAscent); this.shape = m.width / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
    const px = x.getImageData(0, 0, c.width, c.height).data, on = (i, j) => { let s = 0; for (let a = 1; a < 8; a += 2) for (let b = 1; b < 8; b += 2) s += px[((j * 8 + b) * c.width + i * 8 + a) * 4 + 3]; return s > 16 * 118; }, r = random(8); this.bars = []; this.C = C; this.R = R;
    for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) if (on(i, j)) { const from = j; while (j < R && on(i, j)) j++; this.bars.push({ x: (i + .5) / C, y: (from + j) / 2 / R, h: (j - from) / R, word: true, when: .52 + .22 * (i / C) + .10 * r() }); }
    for (let i = 0; i < 150; i++) this.bars.push({ x: r() * 1.5 - .25, y: 0, h: .30 + r() * .75, word: false, when: r(), pace: .10 + r() * .16 });
    this.bars.reverse();                                                             // loose notes first, so the title stays in front
    for (const b of this.bars) { b.tint = COLOURS[Math.floor(r() * COLOURS.length)]; b.angle = r() * Math.PI * 2; b.out = .12 + r() * .95; b.speed = .35 + r() * .9; b.seed = r(); }
  }
  size(w, h, ratio) { const W = Math.round(w * ratio), H = Math.round(h * ratio); if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; this.gl.viewport(0, 0, W, H); } this.w = w; this.h = h; }
  // Where the finished title sits, so the page can put real text on the same spot.
  place() { const w = Math.min(this.w * .86, 1180), h = w / this.shape; return { left: (this.w - w) / 2, top: this.h * .40 - h / 2, width: w, height: h }; }
  // jump: 0 stars, 1 the title has landed. gone: 0 to 1, the bars hand over to the real title and drift off.
  draw({ t, jump, gone = 0 }) {
    const { gl, w, h, data } = this, at = this.place(), cw = at.width / this.C, reach = Math.hypot(w, h) / 2, up = smooth(.30, .56, jump), out = smooth(.02, .16, jump); let n = 0;
    for (const b of this.bars) {
      const life = (b.seed + t * b.speed * .5) % 1, rad = reach * Math.pow(life, 1.7) * 1.25 + 20, long = (12 + 260 * life) * out, sx = w / 2 + Math.cos(b.angle) * rad, sy = h / 2 + Math.sin(b.angle) * rad;       // as a streak
      let x, y, bw, bh, a = 1, k;
      if (b.word) { k = smooth(b.when - .24, b.when, jump); x = at.left + b.x * at.width; y = at.top + b.y * at.height - (1 - k) * h * (.75 + b.seed * .7); bw = cw * .80; bh = Math.max(cw * .9, b.h * at.height - cw * .16); }
      else { const f = (b.when + t * b.pace) % 1.25; k = 0; x = b.x * w; y = (f * 1.35 - .2) * h; bw = Math.min(26, w * .022) * (.7 + b.seed * .5); bh = b.h * h * .13; a = .55 * smooth(.30, .48, jump); }
      const turn = b.angle + Math.PI / 2, upright = Math.round(turn / Math.PI) * Math.PI, white = 1 - smooth(.34, .62, jump), land = b.word ? smooth(b.when - .05, b.when, jump) * (1 - smooth(b.when, b.when + .10, jump)) : 0;
      const title = [mix(0, 0, b.x), mix(.84, .80, b.x), mix(1, .72, b.x)], tone = b.word ? b.tint.map((v, i) => mix(v, title[i], k * k)) : b.tint, lift = Math.max(white, land);
      const alpha = (b.word ? 1 - smooth(.0, .5, gone) : a * mix(1, .55, gone)) * mix(out * smooth(0, .25, life) * .95, 1, up); if (alpha < .01) continue;
      const g = b.word ? mix(4, 16, k) * Math.min(1, w / 1000) : 8; data.set([mix(sx, x, up), mix(sy, y, up), mix(2.2 + 2.2 * life, bw, up), mix(long, bh, up), ...tone.map((v) => mix(v, 1, lift)), alpha * (b.word ? 1 : mix(1, .62, up)), mix(turn, upright, up), g], n++ * 10);
    }
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(this.res, w, h); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * 10), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
}
