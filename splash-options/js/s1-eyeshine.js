// 1. Eyeshine
// Eyes open in the dark, two by two. A headlamp clicks on: it is only the dogs.
// The lamp fails. Now there is one pair too many, standing where the driver should be.
import * as THREE from './three.js';
import { Dog, TEAM, standing } from './dog.js';
import { makeSled, makeFigure, tube } from './props.js';
import { word, shapes, outline } from './letters.js';
import { disposeScene } from './stage.js';
import { rng, clamp, lerp, smooth, easeOut, wob, GLSL_NOISE } from './noise.js';

const PALETTE = ['#030409', '#0a0d17', '#121826', '#1d2536', '#2c3647', '#454e5c', '#6a6f77',      // night
  '#1d1816', '#39302b', '#5c4e44', '#847464', '#b3a48d', '#dccfb6', '#fdf7e6',                       // lamplight
  '#5a2314', '#a63d1e', '#e4572e',                                                                // harness, rust coat
  '#a9d653', '#eef08a', '#5aa6cf'];                                                               // eyes

// When things happen, in seconds.
const T = { on: 1.62, fail: 3.62, dark: 4.02, extra: 4.62, blink: 5.55 };
export const LAMP = (t) => {
  if (t < T.on) return 0;
  if (t < T.fail) { const a = t - T.on; return a < .05 ? .55 : a < .11 ? .04 : a < .15 ? .8 : a < .20 ? .12 : 1 - .06 * Math.max(0, wob(t * 9, 3)); }
  if (t < T.dark) { const a = t - T.fail; return a < .06 ? .25 : a < .13 ? .75 : a < .27 ? .02 : a < .36 ? .62 : 0; } // the last flash is the one that shows him
  return 0;
};

// Per dog: place, when its eyes open, eyeshine colours, and what it does when the light hits.
const CAST = [
  { x: -.63, z: .06, open: .30, shine: ['#ff5a2c', '#d9f06a'], look: TEAM[0] },
  { x: .64, z: -.05, open: .62, shine: ['#e6ee74', '#e6ee74'], look: TEAM[1] },
  { x: .50, z: -1.58, open: .86, shine: ['#b8e25a', '#b8e25a'], look: TEAM[4] },
  { x: -.49, z: -1.50, open: 1.00, shine: ['#c9ea62', '#c9ea62'], look: TEAM[2] },
  { x: -.37, z: -2.98, open: 1.13, shine: ['#e6d65a', '#e6d65a'], look: TEAM[5] },
  { x: .36, z: -2.92, open: 1.21, shine: ['#b8e25a', '#b8e25a'], look: TEAM[3] },
];

const drift = (x, z) => .60 * smooth(-5.4, -7.6, z) * (1 + .12 * Math.sin(x * 1.3 + 1) + .06 * Math.sin(x * 3.1)) + .012 * Math.sin(x * 9 + z * 4) * Math.sin(z * 7 - x * 3);

export function snowGround(w, d, segs, height, color = '#c9d3e4') {
  const g = new THREE.PlaneGeometry(w, d, segs, Math.round(segs * d / w)).rotateX(-Math.PI / 2), p = g.attributes.position;
  return { geo: g, place(z0) { for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i) + z0)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color })); m.position.z = z0; m.receiveShadow = true; return m; } };
}

// Free-standing letters with snow settled along their top edges.
export function standingWord(text, { height, depth = 22, seed = 3, space = 30, gap = 6, face = '#d9d1bd', side = '#6b6458', snow = '#e8eefa', caps = 1 }) {
  const letters = word(text, { seed, space, gap }), g = new THREE.Group(), k = height / 100;
  const mats = [new THREE.MeshLambertMaterial({ color: face }), new THREE.MeshLambertMaterial({ color: side })];
  for (const s of shapes(THREE, letters)) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }), mats); m.castShadow = m.receiveShadow = true; g.add(m); }
  const S = new THREE.MeshLambertMaterial({ color: snow }), R = rng(seed + 50), ball = new THREE.SphereGeometry(1, 18, 10);
  if (caps) for (const l of letters) for (const [ci, cut] of outline(l).entries()) {
    let area = 0; cut.forEach(([x, y], i) => { const [a, b] = cut[(i + 1) % cut.length]; area += x * b - a * y; });
    cut.forEach(([x, y], i) => {
      const [a, b] = cut[(i + 1) % cut.length], len = Math.hypot(a - x, b - y), sgn = (area > 0 ? 1 : -1) * (ci ? -1 : 1), ny = -(a - x) / len * sgn, nx = (b - y) / len * sgn;
      if (ny < .55 || len < 6) return;
      const m = new THREE.Mesh(ball, S); m.position.set((x + a) / 2 + nx * 1.2, (y + b) / 2 + ny * 1.2, depth / 2); m.rotation.z = Math.atan2(b - y, a - x) + (Math.abs(Math.atan2(b - y, a - x)) > Math.PI / 2 ? Math.PI : 0);
      m.scale.set(len / 2 + 2.5, (4.5 + R() * 3.5) * Math.min(1, len / 26 + .45) * caps, depth / 2 + 2.5); m.castShadow = m.receiveShadow = true; g.add(m);
    });
  }
  const o = new THREE.Group(); g.position.set(-letters.width / 2, 0, -depth / 2); o.add(g); o.scale.setScalar(k); o.userData.width = letters.width * k; return o;
}

// Soft puffs of breath, placed by the caller every frame.
const PUFF_VS = `attribute vec4 aP; attribute vec2 aI; uniform float uPx; varying vec2 vI; varying float vD;
void main(){ vec4 m = viewMatrix * vec4(aP.xyz, 1.); vI = aI; vD = -m.z; gl_Position = projectionMatrix * m; gl_PointSize = aP.w * uPx / max(.1, -m.z); }`;
const PUFF_FS = `${GLSL_NOISE} uniform vec3 uWarm, uCold; uniform float uLamp; varying vec2 vI; varying float vD;
void main(){ vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); float n = fbm(p * 1.9 + vI.y * 17.); float a = smoothstep(1., .15, r + (n - .45) * 1.1) * vI.x;
  gl_FragColor = vec4(uWarm * uLamp + uCold, a); }`;
export class Puffs {
  constructor(n, { warm = '#fff0d2', cold = '#0b1020' } = {}) {
    this.n = n; const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aP', this.p = new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aI', this.i = new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: PUFF_VS, fragmentShader: PUFF_FS, transparent: true, depthWrite: false, uniforms: { uPx: { value: 300 }, uWarm: { value: new THREE.Color(warm) }, uCold: { value: new THREE.Color(cold) }, uLamp: { value: 0 } } }));
    this.points.frustumCulled = false; this.k = 0;
  }
  begin() { this.k = 0; }
  add(x, y, z, size, alpha, seed) { if (this.k >= this.n) return; this.p.setXYZW(this.k, x, y, z, size); this.i.setXY(this.k++, alpha, seed); }
  end() { for (let i = this.k; i < this.n; i++) { this.p.setXYZW(i, 0, -99, 0, 0); this.i.setXY(i, 0, 0); } this.p.needsUpdate = this.i.needsUpdate = true; }
}

const SNOW_VS = `attribute vec4 aS; uniform float uT, uPx, uLamp; uniform vec3 uFrom, uDir, uBox, uMin, uWind; varying float vA;
void main(){ vec3 p = uMin + mod(aS.xyz * uBox + uWind * uT * (.7 + aS.w * .6) + vec3(sin(uT * .9 + aS.w * 40.), 0., cos(uT * .7 + aS.w * 60.)) * .10, uBox);
  vec4 m = viewMatrix * vec4(p, 1.); vec3 d = p - uFrom; float L = length(d), c = dot(d / L, uDir);
  vA = smoothstep(.90, .985, c) * uLamp * (1.5 / (.6 + L * .32)) + .022; gl_Position = projectionMatrix * m;
  float z = max(.05, -m.z); gl_PointSize = clamp((.013 + .012 * aS.w) * uPx / z, 1., 7.); vA *= smoothstep(.15, .9, z); }`;
const SNOW_FS = `uniform vec3 uCol; varying float vA; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(uCol * vA, 1.) * smoothstep(.5, .3, r); }`;
export function snowfall(n, min, box, wind, seed = 4, color = '#fff3dc') {
  const R = rng(seed), a = new Float32Array(n * 4).map(() => R()), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: SNOW_VS, fragmentShader: SNOW_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uPx: { value: 600 }, uLamp: { value: 0 }, uFrom: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(0, 0, -1) }, uBox: { value: new THREE.Vector3(...box) }, uMin: { value: new THREE.Vector3(...min) }, uWind: { value: new THREE.Vector3(...wind) }, uCol: { value: new THREE.Color(color) } } }));
  m.frustumCulled = false; return m;
}

// Glints: the bright core of an eye plus a little spill around it.
const GLINT_VS = `attribute vec4 aG; attribute vec3 aC; uniform float uPx; varying vec4 vG; varying vec3 vC;
void main(){ vec4 m = viewMatrix * vec4(position, 1.); vG = aG; vC = aC; gl_Position = projectionMatrix * m; gl_PointSize = aG.x * uPx / -m.z; }`;
const GLINT_FS = `varying vec4 vG; varying vec3 vC;
void main(){ vec2 p = gl_PointCoord * 2. - 1.; float c = cos(vG.w), s = sin(vG.w); p = mat2(c, -s, s, c) * p; vec2 q = p * vec2(3.0, 3.0 / max(.04, vG.z));
  float core = smoothstep(1.15, .75, length(q)), halo = pow(max(0., 1. - length(p)), 2.6) * .30 * vG.z;
  gl_FragColor = vec4(mix(vC, vec3(1., 1., .92), core * smoothstep(.55, .1, length(q)) * .75) * (core * 1.6 + halo) * vG.y, 1.); }`;
class Glints {
  constructor(n) {
    const g = new THREE.BufferGeometry(); this.n = n;
    g.setAttribute('position', this.p = new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aG', this.g = new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aC', this.c = new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: GLINT_VS, fragmentShader: GLINT_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPx: { value: 600 } } })); this.points.frustumCulled = false;
  }
  set(i, p, size, power, open, tilt, color) { this.p.setXYZ(i, p.x, p.y, p.z); this.g.setXYZW(i, size, power, open, tilt); this.c.setXYZ(i, color.r, color.g, color.b); }
  done() { this.p.needsUpdate = this.g.needsUpdate = this.c.needsUpdate = true; }
}

const blinkAt = (t, at, len = .16) => { const a = (t - at) / len; return a <= 0 || a >= 1 ? 0 : Math.sin(a * Math.PI); };

export default {
  id: 'eyeshine', name: 'Eyeshine', size: [640, 360], hold: 6.2, still: 2.75,
  create(stage) {
    const [W, H] = this.size, rt = stage.target(W, H), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, W / H, .05, 60);
    scene.background = new THREE.Color('#000000'); scene.fog = new THREE.Fog('#000000', 8, 21);
    const px = H / (2 * Math.tan(cam.fov * Math.PI / 360));

    scene.add(snowGround(24, 16, 150, drift).place(-5));
    const lamp = new THREE.SpotLight('#ffe0ac', 0, 0, .50, 1, .55); lamp.position.set(.28, 2.15, 3.7); lamp.target.position.set(-.05, .95, -4); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = 1; lamp.shadow.camera.far = 16; lamp.shadow.normalBias = .02; lamp.shadow.bias = -.0004; scene.add(lamp, lamp.target);
    const moon = new THREE.DirectionalLight('#7d9ad6', 0); moon.position.set(-4, 6, -9); const fill = new THREE.HemisphereLight('#6f8cc8', '#0a0f1e', 0), sky = new THREE.DirectionalLight('#8fa6d8', 0); sky.position.set(-5, 3, 6); scene.add(moon, fill, sky);

    const dogs = CAST.map((c, i) => { const d = new Dog({ ...c.look, frost: .55, harness: '#e4572e' }); d.group.position.set(c.x, 0, c.z); d.c = c; d.i = i; d.shine = c.shine.map((h) => new THREE.Color(h)); scene.add(d.group); return d; });
    const sled = makeSled(); sled.position.set(0, .02, -5.35); scene.add(sled);
    // Gangline up the middle, tugs and necklines out to each dog.
    const rope = new THREE.MeshLambertMaterial({ color: '#c9a56a' }), line = (p, r) => { const m = new THREE.Mesh(tube(p, r, 14, 5), rope); m.castShadow = true; scene.add(m); };
    line([[0, .30, -4.05], [0, .20, -3], [0, .24, -1.5], [0, .16, 0], [0, .20, .55]], .013);
    for (const c of CAST) { const s = Math.sign(c.x); line([[0, .20, c.z + .55], [c.x * .5, .36, c.z + .50], [c.x - s * .09, .60, c.z + .32]], .007); line([[0, .22, c.z - 1.0], [c.x * .55, .42, c.z - .75], [c.x, .60, c.z - .38]], .008); }

    const big = standingWord('SLED DOG', { height: 1.66, space: 66, depth: 20, seed: 3 }); big.position.set(0, .56, -7.7); scene.add(big);
    const small = standingWord('GAMES', { height: .47, gap: 11, depth: 26, seed: 8, face: '#e4572e', side: '#5a2313' }); small.position.set(big.userData.width / 2 - small.userData.width / 2 - .36, .36, -6.45); scene.add(small);

    const orange = small.children[0].children[0].material[0]; orange.emissive.set('#e4572e');
    const him = makeFigure({}); him.position.set(.04, .05, -6.72); him.visible = false; scene.add(him);
    const puffs = new Puffs(90); scene.add(puffs.points); puffs.points.material.uniforms.uPx.value = px;
    const snow = snowfall(900, [-4.5, 0, -8], [9, 4.4, 10.6], [-.34, -.52, .10]); scene.add(snow); snow.material.uniforms.uPx.value = px;
    const glints = new Glints(14); scene.add(glints.points); glints.points.material.uniforms.uPx.value = px;
    const e = new THREE.Vector3(), aim = new THREE.Vector3(), cold = new THREE.Color('#cfd8d2');

    const frame = (t) => {
      const L = LAMP(t), lit = smooth(T.on + .1, T.on + .5, t) * (1 - smooth(T.fail, T.dark, t)), night = smooth(T.dark - .1, T.dark + 1.3, t);
      // Whoever wears the lamp breathes and looks around a little.
      const push = easeOut((t - T.on) / 5, 2) * .16;
      cam.position.set(.03 * wob(t * .5, 1), 1.10 + .012 * Math.sin(t * 1.5), 3.12 - push); cam.lookAt(.02 * wob(t * .4, 2), .955, -3);
      lamp.position.set(.28, 2.15 + .012 * Math.sin(t * 1.5), 3.7); lamp.target.position.set(.05 + .16 * wob(t * .8, 5), .80 + .08 * wob(t * .7, 6), -4);
      lamp.intensity = L * 21; moon.intensity = night * 1.0; fill.intensity = night * .16 + L * .12; sky.intensity = night * .24; orange.emissiveIntensity = night * .11;
      sled.visible = L > .3 || night > .02;

      puffs.begin();
      for (const d of dogs) {
        const { c, i } = d, on = t - T.on - .06 * (i % 3), br = Math.sin(t * (2.6 + i * .23) + i * 2.1);
        standing(d, { breathe: br, fl: i % 2 ? .03 : -.02, hr: i % 2 ? -.05 : .04, neck: .04 * wob(t * .6, i + 20) });
        // Everybody watches the camera; each one has its own way of doing it.
        const toCam = Math.atan2(cam.position.x - c.x, cam.position.z - c.z - .5);
        let yaw = toCam + .07 * wob(t * .7, i * 3 + 1), pitch = .05 + .04 * wob(t * .8, i * 3 + 2), roll = .03 * wob(t * .5, i), jaw = 0, tongue = 0, earL = 0, earR = 0, shut = blinkAt(t, [1.36, 2.62, 2.2, 3.1, 1.48, 2.9][i]);
        if (i === 0) { const s = blinkAt(on, .02, .55); pitch += s * .12; earL = earR = -.5 * s; shut = Math.max(shut, s * .75); }                    // lead: squints, then stares you down
        if (i === 1) { const k = smooth(.35, .62, on) * (1 - smooth(1.7, 1.95, on)); roll += k * .48; yaw -= k * .08; earR = -.15 * k; }                // rust: tilts its head
        if (i === 2) { jaw = .45 + .30 * Math.sin(t * 17); tongue = 1; pitch += .03 * Math.sin(t * 17); }                                               // black: pants the whole time
        if (i === 3) { const k = 1 - smooth(.45, .75, on); yaw += k * .75 * (on > -.2 ? 1 : 0) * smooth(-.2, .1, on); }                                   // grey: was looking elsewhere
        if (i === 4) { const k = smooth(.7, .95, on) * (1 - smooth(1.25, 1.5, on)); jaw = k * .9; tongue = k; pitch -= k * .18; shut = Math.max(shut, k * .8); } // pied: yawns
        if (i === 5) { const k = blinkAt(on, .9, .22) + blinkAt(on, 1.25, .22); earL -= k * .7; yaw += .1 * k; }                                          // cream: ear flick
        if (t > T.extra + .55) { const k = smooth(T.extra + .55 + i * .07, T.extra + .9 + i * .07, t); if (i > 1) { earL -= .55 * k; earR -= .55 * k; } }     // the ones nearest him flatten their ears
        const idle = t - T.blink - 1; if (idle > 0) shut = Math.max(shut, blinkAt((idle + i * 1.37) % (3.4 + i * .61), .2));
        const open = smooth(c.open, c.open + .11, t); shut = Math.max(shut, 1 - open);
        d.head(yaw, pitch, roll); d.mouth(jaw, tongue); d.ears(earL, earR, .04); d.tail(-.05, .10 * Math.sin(t * (i === 2 ? 9 : 2) + i)); d.blink(shut);
        d.group.updateMatrixWorld(true);
        d.eyes.forEach((m, s) => {
          const u = m.material.uniforms; u.uLit.value = L * .85 + .02; u.uGlow.value = .10 * L; m.getWorldPosition(e); aim.set(0, 0, 1).transformDirection(m.matrixWorld);
          const facing = smooth(.35, .8, aim.dot(aim.clone().subVectors(cam.position, e).normalize())), dark = 1 - Math.min(1, L * 1.05);
          e.addScaledVector(aim, .02); glints.set(i * 2 + s, e, .115, open * facing * (dark + .10), 1 - shut, s ? .24 : -.24, d.shine[s]);
        });
        // Breath
        const period = i === 2 ? .37 : 1.9 + i * .17, out = i === 2 ? .16 : .55; d.b.jaw.getWorldPosition(e); aim.set(0, 0, 1).transformDirection(d.b.head.matrixWorld);
        for (let k = 0; k < (i === 2 ? 5 : 2); k++) { const n0 = Math.floor((t + i * .7) / period) - k; for (let j = 0; j < (i === 2 ? 1 : 5); j++) { const born = n0 * period - i * .7 + j * out / 5, a = t - born; if (a < 0 || a > 1.2) continue; const go = 1 - Math.exp(-a * 2.2);
          puffs.add(e.x + aim.x * (.20 + go * .36) - .20 * a, e.y + aim.y * .1 - .02 + a * .13, e.z + aim.z * (.20 + go * .30), .07 + a * .27, (i === 2 ? .018 : .080) * smooth(0, .25, a) * (1 - smooth(.35, 1.2, a)), born * 3.7 + i); } }
      }
      puffs.end(); puffs.points.material.uniforms.uLamp.value = L * 1.0; puffs.points.material.uniforms.uCold.value.setRGB(.012 * night, .017 * night, .034 * night);

      him.visible = t > T.fail + .2 && t < T.dark + .2 || night > .02;
      const eo = smooth(T.extra, T.extra + .28, t), b1 = blinkAt(t, T.blink, .30), b2 = blinkAt(t, T.blink + .17, .34), late = t - T.blink - 2.2, lb = late > 0 ? blinkAt(late % 5.3, .3, .34) : 0, lb2 = late > 0 ? blinkAt(late % 5.3, .5, .36) : 0, sway = .025 * Math.sin(t * .9);
      for (const s of [0, 1]) { e.set(.055 + (s ? -.043 : .043) + sway, 1.665 + (s ? .010 : -.010), -6.40); glints.set(12 + s, e, s ? .185 : .200, eo * .85, Math.max(0, (1 - (s ? b2 : b1)) * (1 - (s ? lb2 : lb))), s ? .1 : -.05, cold); }
      him.position.x = sway; glints.done();

      const u = snow.material.uniforms; u.uT.value = t + 20; u.uLamp.value = L * .9; u.uFrom.value.copy(lamp.position); u.uDir.value.copy(lamp.target.position).sub(lamp.position).normalize();
      stage.renderer.setRenderTarget(rt); stage.renderer.render(scene, cam);
      stage.show(rt, { palette: PALETTE, dither: .105, exposure: 1.0 });
    };
    return { frame, dispose() { disposeScene(scene); rt.dispose(); } };
  },
};
