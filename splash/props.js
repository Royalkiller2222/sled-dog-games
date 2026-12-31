// Everything on the trail that is not a dog: sled, ropes, spruces, snow, breath, and the name itself.
import * as THREE from './vendor/three.module.min.js';
import { blob, sculpt } from './sculpt.js';
import { geometry } from './models.js';
import { word } from './letters.js';
import { rng, noise3, smooth, GLSL_NOISE } from './noise.js';

const lambert = (color, o) => new THREE.MeshLambertMaterial({ color, ...o });
const tube = (pts, r, seg = 24, sides = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', .35), seg, r, sides);

export function makeSled() {
  const g = new THREE.Group(), wood = lambert('#8a5f38'), dark = lambert('#2a2320'), strap = lambert('#e4572e'), add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); };
  for (const s of [1, -1]) {
    add(tube([[s * .27, .02, -1.25], [s * .27, .018, -.4], [s * .27, .02, .75], [s * .26, .11, 1.02], [s * .24, .27, 1.16]], .020, 30), dark);
    add(tube([[s * .25, .26, -.62], [s * .25, .25, .3], [s * .23, .27, 1.14]], .015, 20), wood); for (const z of [-.55, -.05, .5]) add(tube([[s * .27, .03, z], [s * .25, .27, z - .02]], .015, 4), wood);
    add(tube([[s * .27, .03, -.55], [s * .26, .5, -.66], [s * .24, .96, -.80]], .016, 14), wood); add(tube([[s * .245, .62, -.70], [s * .245, .47, -.1], [s * .24, .27, .62]], .012, 16), wood);
  }
  add(tube([[.24, .96, -.80], [.21, 1.03, -.83], [0, 1.05, -.84], [-.21, 1.03, -.83], [-.24, .96, -.80]], .017, 30), wood); add(tube([[.24, .27, 1.12], [.17, .29, 1.27], [0, .30, 1.33], [-.17, .29, 1.27], [-.24, .27, 1.12]], .018, 24), wood);
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(.5, .012, .07).translate(0, .265, -.5 + i * .28), wood);
  add(geometry(sculpt([blob([0, .37, -.42], [0, .35, .55], .165, .13, { k: .08, sx: 1.25 }), blob([.05, .47, -.25], [-.04, .43, .2], .12, .10, { k: .08, sx: 1.3 })], .03)), lambert('#3d4a56'));
  for (const z of [-.28, .08, .42]) { const a = Math.abs(z); add(tube([[.25, .28, z], [.19, .49 - a * .1, z], [0, .60 - a * .16, z], [-.19, .49 - a * .1, z], [-.25, .28, z]], .010, 18), strap); }
  return g;
}

// The team is standing easy, so every line is slack and lying on the snow.
export function makeRopes(cast) {
  const g = new THREE.Group(), m = lambert('#a58a5c'), add = (p, r) => { const o = new THREE.Mesh(tube(p, r, 22, 5), m); o.castShadow = true; g.add(o); };
  add([[0, .28, -4.04], [.03, .08, -3.75], [-.07, .024, -3.2], [.06, .020, -2.4], [-.05, .020, -1.6], [.04, .024, -.95], [0, .03, -.66]], .0105);
  cast.forEach(({ x, z }, i) => { const s = Math.sign(x), e = .03 * Math.sin(i * 2.4); add([[e, .022, z - 1.02], [x * .5, .020, z - .98 + e], [x * .86, .16, z - .78], [x, .60, z - .40]], .0075); if (z < -1) add([[x - s * .10, .61, z + .30], [x * .62, .20, z + .40], [x * .30, .022, z + .28 + e], [e, .022, z + .05]], .0065); });
  const [a, b] = cast; add([[a.x + .10, .62, a.z + .32], [-.26, .20, .52], [.05, .13, .55], [.30, .22, .46], [b.x - .10, .59, b.z + .30]], .0070);
  return g;
}

// Spruce: ragged drooping skirts with snow lying on them, one unit tall.
export function makeSpruce(seed) {
  const R = rng(seed), pos = [], col = [], green = new THREE.Color('#141f1e'), snow = new THREE.Color('#aebcd2'), bark = new THREE.Color('#2a1f1a'), tri = (a, b, c, k) => { for (const q of [a, b, c]) pos.push(...q); for (const q of k) col.push(q.r, q.g, q.b); };
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, b = (i + 1) / 5 * 6.283; tri([Math.cos(a) * .035, 0, Math.sin(a) * .035], [0, .5, 0], [Math.cos(b) * .035, 0, Math.sin(b) * .035], [bark, bark, bark]); }
  let y = .09; for (let l = 0; l < 8; l++) {
    const t = l / 7, r = (.23 - .19 * t) * (.88 + R() * .28), h = .22 - .10 * t, top = y + h, sides = l > 4 ? 5 : 7, off = R() * 6, tip = [(R() - .5) * .02, top, (R() - .5) * .02], rim = [];
    for (let i = 0; i < sides * 2; i++) { const a = off + i / (sides * 2) * 6.283, q = (i % 2 ? .56 : 1) * (.82 + R() * .36); rim.push([Math.cos(a) * r * q, y + (i % 2 ? .045 : -.014) + R() * .016, Math.sin(a) * r * q]); }
    rim.forEach((p, i) => { const q = rim[(i + 1) % rim.length], w = R(), dim = green.clone().multiplyScalar(.7 + w * .8); tri(tip, q, p, [w > .5 ? snow : dim, dim, dim]); if (w > .34) tri([tip[0], top - .015, tip[2]], [q[0] * .74, q[1] + (top - q[1]) * .28 + .010, q[2] * .74], [p[0] * .74, p[1] + (top - p[1]) * .28 + .010, p[2] * .74], [snow, snow, snow]); });
    y += h * .50;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
export function makeForest(spots) {
  const kinds = [71, 72, 73].map(makeSpruce), m = lambert('#ffffff', { vertexColors: true, side: THREE.DoubleSide, flatShading: true }), g = new THREE.Group();
  spots.forEach(([x, z, h, y = 0], i) => { const t = new THREE.Mesh(kinds[i % 3], m); t.position.set(x, y - .05, z); t.scale.set(h * 1.12, h, h * 1.12); t.rotation.y = i * 2.4; t.castShadow = t.receiveShadow = true; g.add(t); }); return g;
}

// How high the snow lies: flat under the team, drifting up against the name.
export const drift = (x, z) => .60 * smooth(-5.4, -7.6, z) * (1 + .12 * Math.sin(x * 1.3 + 1) + .06 * Math.sin(x * 3.1)) + .35 * smooth(5, 11, Math.abs(x)) + .012 * Math.sin(x * 9 + z * 4) * Math.sin(z * 7 - x * 3);
const SNOW = /* glsl */`
uniform vec4 uStep[16];
float boot(vec2 p){ float d = 9.; for (int i = 0; i < 16; i++) { vec4 s = uStep[i]; vec2 q = p - s.xy; if (dot(q, q) > .06) continue; q = vec2(q.x * s.w - q.y * s.z, q.x * s.z + q.y * s.w);
  d = min(d, min(length((q - vec2(0., .050)) / vec2(.060, .094)), length((q + vec2(0., .094)) / vec2(.048, .053)))); } return d; }
float trod(vec2 p){ return smoothstep(1.12, .78, abs(p.x) + .35 * (vnoise(p * 1.4) - .5)) * smoothstep(1.7, .6, p.y); }
float lie(vec2 p, float fine){ vec2 w = vec2(dot(p, vec2(.92, .39)), dot(p, vec2(-.39, .92))); float h = .055 * fbm(p * 1.1) + .030 * vnoise(vec2(w.x * .8, w.y * 3.6)) + fine * (.012 * vnoise(p * 7.) + .007 * vnoise(p * 19.)), t = trod(p);
  h = mix(h, -.030 + .036 * vnoise(p * 5.0) + fine * .016 * vnoise(p * 13.), t * .9); h -= .055 * smoothstep(.075, .030, abs(abs(p.x) - .27)) * smoothstep(-4.9, -6.2, p.y);                                    // churned trail, runner marks behind the sled
  float b = boot(p); return h - .105 * smoothstep(1.10, .80, b) + .020 * smoothstep(1.6, 1.15, b) * step(1.1, b); }`;
// Your own way round the team, from the sled to where you are standing now.
const WALK = new THREE.CatmullRomCurve3([[.55, -6.5], [1.35, -5.6], [2.25, -4.3], [2.45, -2.9], [2.05, -1.5], [1.45, -.2], [.95, 1.2], [.55, 2.8]].map(([x, z]) => new THREE.Vector3(x, 0, z)));
const STEPS = Array.from({ length: 16 }, (_, i) => { const u = (i + .5) / 16, p = WALK.getPointAt(u), d = WALK.getTangentAt(u), s = i % 2 ? .13 : -.13; return new THREE.Vector4(p.x + d.z * s, p.z - d.x * s, d.x, d.z); });
export function makeGround() {
  const g = new THREE.PlaneGeometry(46, 19, 230, 95).rotateX(-Math.PI / 2).translate(0, 0, -5.5), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, drift(p.getX(i), p.getZ(i))); g.computeVertexNormals();
  const m = lambert('#c9d3e4'); m.onBeforeCompile = (s) => {
    s.uniforms.uStep = { value: STEPS }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW, vWn;\n${GLSL_NOISE}${SNOW}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= (.88 + .24 * fbm(vW.xz * 2.3)) * (1. - .20 * trod(vW.xz)) * (1. - .58 * smoothstep(1.08, .84, boot(vW.xz)));')
      .replace('#include <normal_fragment_begin>', `float far = length(vViewPosition), e = max(.012, far * .0032), fine = smoothstep(11., 4., far), h0 = lie(vW.xz, fine);
        vec3 slope = vec3(h0 - lie(vW.xz + vec2(e, 0.), fine), 0., h0 - lie(vW.xz + vec2(0., e), fine)) / e; vec3 normal = normalize((viewMatrix * vec4(normalize(vWn / vWn.y + slope * 1.25), 0.)).xyz), nonPerturbedNormal = normal;`);
  };
  const o = new THREE.Mesh(g, m); o.receiveShadow = true; return o;
}

const lumps = [0, 1, 2].map((k) => { const g = new THREE.SphereGeometry(1, 20, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = .86 + .30 * noise3(x * 1.7 + k * 9, y * 1.7, z * 1.7 + 4) + .10 * noise3(x * 4.2, y * 4.2 + k * 5, z * 4.2); p.setXYZ(i, x * q, y * q * (y < 0 ? .45 : 1), z * q); } g.computeVertexNormals(); return g; });
const icicle = new THREE.ConeGeometry(1, 1, 5).rotateX(Math.PI).translate(0, -.5, 0);
// The name as free-standing cut-out letters: painted boards, snow along every ledge, ice under every overhang.
export function makeWord(text, { height, depth, seed, space, gap, paint, side }) {
  const letters = word(text, { seed, space, gap }), g = new THREE.Group(), R = rng(seed + 50), snow = lambert('#e8eefa'), ice = lambert('#b9cbe6', { emissive: '#141c2a' }), add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const board = (color) => { const m = lambert(color); m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL;\n${GLSL_NOISE}`).replace('#include <color_fragment>', `float y = vL.y / 25. + .12, b = floor(y), f = fract(y);
      diffuseColor.rgb *= (.84 + .22 * h11(b * 3.7 + floor(vL.x / 118. + b * .37) * 5.1)) * (.90 + .20 * vnoise(vec2(vL.x * .07, vL.y * 1.3))) * (1. - .52 * smoothstep(.034, .012, min(f, 1. - f)));                          // boards, grain, gaps
      float rub = fbm(vL.xy * .055 + b); diffuseColor.rgb *= 1. - .20 * smoothstep(.58, .72, rub); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .90, .97), smoothstep(.10, .0, vL.y / 100. - .10 * rub) * .8);`); }; return m; }; // worn paint, drifted foot
  const face = board(paint), edge = board(side);
  for (const cuts of letters) {
    const v = (c) => c.map(([a, b]) => new THREE.Vector2(a, b)), s = new THREE.Shape(v(cuts[0])); s.holes = cuts.slice(1).map((h) => new THREE.Path(v(h))); add(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }), [face, edge]);
    cuts.forEach((cut, hole) => {
      let area = 0; cut.forEach(([x, y], i) => { const [a, b] = cut[(i + 1) % cut.length]; area += x * b - a * y; }); const turn = (area > 0 ? 1 : -1) * (hole ? -1 : 1);
      cut.forEach(([x, y], i) => {
        const [a, b] = cut[(i + 1) % cut.length], len = Math.hypot(a - x, b - y), nx = (b - y) / len * turn, ny = -(a - x) / len * turn; let q = Math.atan2(b - y, a - x); if (Math.abs(q) > Math.PI / 2) q += Math.PI;
        if (ny > .55 && len > 6) { const m = add(lumps[(i + hole) % 3], snow); m.position.set((x + a) / 2 + nx * 1.0, (y + b) / 2 + ny * 1.0, depth / 2); m.rotation.z = q; m.scale.set(len / 2 + 3, (5 + R() * 3.5) * Math.min(1, len / 26 + .45), depth / 2 + 2.5); }
        if (ny < -.72 && len > 6 && (y + b) / 2 > 14) for (let k = Math.floor(len / 4.6); k > 0; k--) { const u = R(), m = add(icicle, ice); m.position.set(x + (a - x) * u, y + (b - y) * u + .6, depth * (.55 + R() * .42)); m.scale.set(.75 + R() * .7, 3 + R() * R() * 13, .75 + R() * .7); }
      });
    });
  }
  const o = new THREE.Group(); g.position.set(-letters.width / 2, 0, -depth / 2); o.add(g); o.scale.setScalar(height / 100); o.width = letters.width * height / 100; o.paint = face; return o;
}

const points = (n, attrs, o) => { const g = new THREE.BufferGeometry(), a = {}; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (const [k, size] of Object.entries(attrs)) g.setAttribute(k, a[k] = new THREE.BufferAttribute(new Float32Array(n * size), size)); const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...o })); p.frustumCulled = false; p.a = a; p.u = p.material.uniforms; return p; };

// Breath: soft puffs, placed afresh every frame.
export class Breath {
  constructor(n) { this.n = n; this.points = points(n, { aP: 4, aI: 2 }, { uniforms: { uPx: { value: 1 }, uLamp: { value: 0 }, uNight: { value: 0 } }, vertexShader: 'attribute vec4 aP; attribute vec2 aI; uniform float uPx; varying vec2 vI; void main(){ vec4 m = viewMatrix * vec4(aP.xyz, 1.); vI = aI; gl_Position = projectionMatrix * m; gl_PointSize = aP.w * uPx / max(.1, -m.z); }',
    fragmentShader: `${GLSL_NOISE} uniform float uLamp, uNight; varying vec2 vI; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float a = smoothstep(1., .15, length(p) + (fbm(p * 1.9 + vI.y * 17.) - .45) * 1.1) * vI.x; gl_FragColor = vec4(vec3(1., .88, .66) * uLamp + vec3(.016, .023, .044) * uNight, a); }` }); this.k = 0; }
  begin() { this.k = 0; }
  add(x, y, z, size, alpha, seed) { if (this.k < this.n) { this.points.a.aP.setXYZW(this.k, x, y, z, size); this.points.a.aI.setXY(this.k++, alpha, seed); } }
  end() { const { aP, aI } = this.points.a; for (let i = this.k; i < this.n; i++) aP.setXYZW(i, 0, -99, 0, 0); aP.needsUpdate = aI.needsUpdate = true; }
}

// Falling snow, bright only where the beam catches it.
export function makeSnowfall(n) {
  const R = rng(4), p = points(n, { aS: 4 }, { blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uPx: { value: 1 }, uLamp: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec4 aS; uniform float uT, uPx, uLamp; uniform vec3 uFrom, uDir; varying vec3 vC;
      void main(){ vec3 box = vec3(18., 5.6, 11.6), p = vec3(-9., 0., -9.) + mod(aS.xyz * box + vec3(-.34, -.52, .10) * uT * (.7 + aS.w * .6) + vec3(sin(uT * .9 + aS.w * 40.), 0., cos(uT * .7 + aS.w * 60.)) * .10, box); vec4 m = viewMatrix * vec4(p, 1.); vec3 d = p - uFrom; float L = length(d), z = max(.05, -m.z);
        vC = (vec3(1., .90, .70) * smoothstep(.86, .985, dot(d / L, uDir)) * uLamp * 1.5 / (.6 + L * .32) + vec3(.016, .021, .034)) * smoothstep(.15, .9, z); gl_Position = projectionMatrix * m; gl_PointSize = clamp((.013 + .012 * aS.w) * uPx / z, 1., 7.); }`,
    fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.) * smoothstep(.5, .3, length(gl_PointCoord - .5)); }' });
  p.a.aS.array.forEach((_, i, a) => { a[i] = R(); }); return p;
}

// Eyeshine: the bright core of an eye plus a little spill around it.
export function makeGlints(n) {
  const p = points(n, { aP: 3, aG: 4, aC: 3 }, { blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 1 } }, vertexShader: 'attribute vec3 aP, aC; attribute vec4 aG; uniform float uPx; varying vec4 vG; varying vec3 vC; void main(){ vec4 m = viewMatrix * vec4(aP, 1.); vG = aG; vC = aC; gl_Position = projectionMatrix * m; gl_PointSize = aG.x * uPx / -m.z; }',
    fragmentShader: `varying vec4 vG; varying vec3 vC; void main(){ vec2 p = gl_PointCoord * 2. - 1.; float c = cos(vG.w), s = sin(vG.w); p = mat2(c, -s, s, c) * p; vec2 q = p * vec2(3., 3. / max(.04, vG.z)); float core = smoothstep(1.15, .75, length(q)), halo = pow(max(0., 1. - length(p)), 2.6) * .30 * vG.z;
      gl_FragColor = vec4(mix(vC, vec3(1., 1., .92), core * smoothstep(.55, .1, length(q)) * .75) * (core * 1.6 + halo) * vG.y, 1.); }` });
  p.place = (i, at, size, power, open, tilt, color) => { p.a.aP.setXYZ(i, at.x, at.y, at.z); p.a.aG.setXYZW(i, size, power, open, tilt); p.a.aC.setXYZ(i, color.r, color.g, color.b); };
  p.done = () => { for (const a of Object.values(p.a)) a.needsUpdate = true; }; return p;
}
