// 2. Musher's view
// First person on the runners, flat out through the trees. The sled swings wide on a bend,
// clips a trail sign, and carries what is left of it for the rest of the ride.
import * as THREE from './three.js';
import { Dog, TEAM, running } from './dog.js';
import { makeSled, makeGlove, makeSpruce, tube } from './props.js';
import { word, trace } from './letters.js';
import { Puffs } from './s1-eyeshine.js';
import { disposeScene } from './stage.js';
import { rng, hash, clamp, lerp, smooth, easeOut, easeIn, wob, spring, GLSL_NOISE } from './noise.js';

const HIT = 2.25, STOP = .075, SPEED = 9.6;
// Distance along the trail. The hit freezes everything for a beat, then the dogs dig back in.
const gone = (t) => { if (t < HIT) return SPEED * t; const a = Math.max(0, t - HIT - STOP); return SPEED * HIT + SPEED * (a - .42 * (1 - Math.exp(-a * 3.2)) / 3.2 * 1.6); };
const SIGN_AT = SPEED * HIT + 1.42;                         // where the sign stands along the trail
// Side to side path of the trail. +X is the driver's left.
const path = (w) => .9 * Math.sin(w * .070 + .6) + 2.9 * smooth(SIGN_AT - 9, SIGN_AT + 13, w) - 1.6 * smooth(SIGN_AT + 16, SIGN_AT + 44, w) + 1.1 * Math.sin((w - SIGN_AT) * .045) * smooth(SIGN_AT + 20, SIGN_AT + 60, w);
const slope = (w) => (path(w + .05) - path(w - .05)) / .1;

function boardTexture(text, w, h, seed, letterH) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), R = rng(seed);
  x.fillStyle = '#4c3120'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < h * 1.7; i++) { const y = R() * h, l = 20 + R() * w * .7, a = R() * w - 30; x.fillStyle = R() > .5 ? `rgba(28,15,8,${.10 + R() * .22})` : `rgba(136,96,62,${.05 + R() * .14})`; for (let q = 0; q < l; q += 3) x.fillRect(a + q, y + Math.sin((a + q) * .035 + seed) * 1.6, 3, 1); }
  const L = word(text, { seed, space: 34, gap: 8 }), k = letterH / 100, X = (w - L.width * k) / 2, Y = (h - letterH) / 2;
  x.save(); x.translate(-1.5, -1.5); trace(x, L, X, Y, letterH); x.fillStyle = '#1b0f08'; x.fill('evenodd'); x.restore();          // cut edge in shadow
  x.save(); trace(x, L, X, Y, letterH); x.fillStyle = '#efe3c4'; x.fill('evenodd'); x.clip('evenodd');
  for (let i = 0; i < 46; i++) { x.fillStyle = `rgba(120,84,52,${.18 + R() * .4})`; x.fillRect(X + R() * L.width * k, Y + R() * letterH, 1 + R() * 9, 1 + R() * 1.4); } x.restore();
  // Claw marks, deep and pale.
  if (seed === 3) for (let i = 0; i < 4; i++) { x.beginPath(); const a = w * .70 + i * w * .024; x.moveTo(a, h * .02 + i * 2); x.quadraticCurveTo(a - w * .035, h * .45, a - w * .075, h * .84 + i * 2); x.lineWidth = 2.1; x.strokeStyle = '#170b05'; x.stroke(); x.lineWidth = .8; x.translate(1.4, 0); x.strokeStyle = '#b98a5b'; x.stroke(); x.translate(-1.4, 0); }
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// A plank with a split, uneven end.
function plank(w, h, d, tex, seed) {
  const R = rng(seed), s = new THREE.Shape(), n = 7, e = (x, dir) => Array.from({ length: n }, (_, i) => [x + dir * (i % 2 ? .035 : 0) * (.4 + R()), -h / 2 + h * i / (n - 1)]);
  const right = e(w / 2, -1), left = e(-w / 2, 1).reverse(); [...right, ...left].forEach(([a, b], i) => s[i ? 'lineTo' : 'moveTo'](a, b)); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5);
  const face = new THREE.MeshLambertMaterial({ map: tex }), edge = new THREE.MeshLambertMaterial({ color: '#8a6440' });
  const m = new THREE.Mesh(g, [face, edge]); m.castShadow = m.receiveShadow = true; return m;
}

const STREAK_VS = `attribute vec4 aS; attribute vec2 aQ; uniform float uS, uT, uLen; uniform vec3 uEye; varying float vA; varying vec2 vQ;
void main(){ vec3 box = vec3(9., 5., 22.), p = mod(aS.xyz * box + vec3(uT * .5 * (aS.w - .3) + sin(uT + aS.w * 50.) * .1, -uT * (.8 + aS.w * .5), -uS), box) - vec3(4.5, .3, 1.8);
  vec3 q = p + vec3(0., 0., aQ.y * uLen); vec4 m = viewMatrix * vec4(q, 1.); float z = max(.05, -m.z); vec4 m2 = viewMatrix * vec4(p + vec3(0., 0., uLen), 1.);
  vec2 dir = normalize(m2.xy / max(.05, -m2.z) - (viewMatrix * vec4(p, 1.)).xy / max(.05, -(viewMatrix * vec4(p, 1.)).z) + 1e-4); m.xy += vec2(-dir.y, dir.x) * aQ.x * (.0030 + .0038 * aS.w) * (1. + z * .22);
  vA = smoothstep(.7, 2.6, z) * exp(-z * .13) * 1.15; vQ = aQ; gl_Position = projectionMatrix * m; }`;

export default {
  id: 'musher', name: "Musher's view", size: [480, 270], hold: 3.6, still: 5.35,
  create(stage) {
    const [W, H] = this.size, rt = stage.target(W, H), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(57, W / H, .05, 60), rig = new THREE.Group();
    const FOG = '#070d1b'; scene.background = new THREE.Color(FOG); scene.fog = new THREE.Fog(FOG, 6, 30); scene.add(rig);
    const px = H / (2 * Math.tan(cam.fov * Math.PI / 360));
    scene.add(new THREE.HemisphereLight('#7f9bd8', '#1a2440', .42)); const moon = new THREE.DirectionalLight('#86a4e6', .5); moon.position.set(6, 9, 10); scene.add(moon);
    const lamp = new THREE.SpotLight('#ffe6bd', 52, 0, .62, .85, 1.15); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.camera.near = 1.2; lamp.shadow.camera.far = 30; lamp.shadow.normalBias = .03; const spill = new THREE.PointLight('#ffe2b8', 1.5, 3.0, 1.6); scene.add(lamp, lamp.target, spill);

    // Snow and trail: a grid that slides with the world but always sits under the sled.
    const NX = 34, NZ = 64, CELL = .55, gx = (i) => { const u = i / (NX - 1) * 2 - 1; return Math.sign(u) * (Math.abs(u) * 2.2 + Math.pow(Math.abs(u), 3) * 11); };
    const gg = new THREE.PlaneGeometry(1, 1, NX - 1, NZ - 1), gp = gg.attributes.position, wv = new THREE.BufferAttribute(new Float32Array(gp.count * 2), 2); gg.setAttribute('aW', wv);
    const gm = new THREE.MeshLambertMaterial({ color: '#b4c2dc', flatShading: true });
    gm.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aW; varying vec2 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vW;\n${GLSL_NOISE}`).replace('#include <color_fragment>', `
        vec2 w = floor(vW * 22.) / 22.; float tr = smoothstep(1.35, 1.0, abs(w.x) + (vnoise(w * 3.) - .5) * .4);
        float clump = vnoise(w * vec2(7., 5.)), fine = vnoise(w * vec2(17., 13.));
        float rut = smoothstep(.055, .02, abs(abs(w.x) - .27)) * tr, paw = tr * step(.80, vnoise(w * vec2(8.5, 6.) + 40.)) * step(abs(w.x), .85);
        diffuseColor.rgb *= (.74 + .30 * clump + .16 * fine) * (1. - .20 * tr) * (1. - .42 * rut) * (1. - .45 * paw);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .08, .07), step(.984, h21(floor(w * 13.))) * step(1.2, abs(w.x)) * step(.6, fine));`);
    };
    const ground = new THREE.Mesh(gg, gm); ground.receiveShadow = true; ground.frustumCulled = false; scene.add(ground);
    const height = (d, w) => { const a = Math.abs(d); return .34 * smooth(1.05, 2.1, a) + .5 * smooth(2.4, 8, a) + (hash(Math.round(d * 40) * 131 + Math.round(w / CELL) * 977) - .5) * (.03 + .16 * smooth(1.1, 2, a)); };

    const VAR = 4, PER = 46, wood = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });
    const trees = Array.from({ length: VAR }, (_, i) => { const m = new THREE.InstancedMesh(makeSpruce(40 + i), wood, PER); m.frustumCulled = false; m.castShadow = true; scene.add(m); return m; });
    const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 260 }, (_, i) => { const a = (hash(i) - .5) * 2.4, e = .12 + hash(i + 900) * .8; return [Math.sin(a) * Math.cos(e) * 50, Math.sin(e) * 50, Math.cos(a) * Math.cos(e) * 50]; }).flat(), 3)), new THREE.PointsMaterial({ color: '#c9d6f2', size: 1.6, sizeAttenuation: false, fog: false })); scene.add(stars);

    const sled = makeSled({ bag: '#39454f', flat: true, bar: 1.0 }); rig.add(sled); const gloves = [1, -1].map((s) => { const g = makeGlove(s, 1.0), turn = s * .14; g.rotation.y = turn; g.position.set(s * .185 + .87 * Math.sin(turn), 0, -.87 * (1 - Math.cos(turn))); return g; }); rig.add(...gloves);
    const dogs = [[.44, 2, 0], [-.42, 2, 1], [-.44, 1, 4], [.43, 1, 2], [.45, 0, 5], [-.43, 0, 3]].map(([x, k, n], i) => { const d = new Dog({ ...TEAM[n], frost: .5 }); d.x = x; d.z = 2.22 + k * 1.32; d.ph = [0, .37, .62, .21, .80, .5][i]; d.rate = 1 + (i % 3 - 1) * .012; scene.add(d.group); return d; });
    const ropeM = new THREE.MeshLambertMaterial({ color: '#d9b36c' }), rope = new THREE.Mesh(new THREE.BufferGeometry(), ropeM); rope.frustumCulled = false; scene.add(rope);
    const lines = 13, seg = new THREE.BufferGeometry(); seg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lines * 18), 3)); const tugs = new THREE.Mesh(seg, new THREE.MeshBasicMaterial({ color: '#8d7347', side: THREE.DoubleSide })); tugs.frustumCulled = false; scene.add(tugs);

    // The sign: two planks on a post. The top one takes the hit, the bottom one ends up hanging off a nail.
    const sign = new THREE.Group(), BW = 1.95, top = plank(BW, .50, .05, boardTexture('SLED DOG', 400, 103, 3, 74), 5), low = plank(BW * .62, .30, .045, boardTexture('GAMES', 248, 60, 8, 44), 9), hang = new THREE.Group();
    hang.position.set(-BW * .22, -.20, .035); low.position.set(BW * .22, -.21, 0); hang.add(low); sign.add(top, hang); scene.add(sign);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), new THREE.MeshLambertMaterial({ color: '#dfe8f7' })); cap.scale.set(BW * .46, .055, .055); cap.position.set(.02, .255, 0); sign.add(cap);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.055, .065, 1.5, 6).translate(0, -.55, -.075), new THREE.MeshLambertMaterial({ color: '#5a3d27', flatShading: true })); post.castShadow = true; sign.add(post);
    const nails = new THREE.MeshLambertMaterial({ color: '#1b1512' }); for (const [x, y] of [[-BW * .465, .16], [-BW * .462, -.15], [BW * .462, .15], [BW * .465, -.16]]) { const n = new THREE.Mesh(new THREE.SphereGeometry(.014, 6, 4), nails); n.position.set(x, y, .032); sign.add(n); }

    const R = rng(77), chips = Array.from({ length: 96 }, (_, i) => { const clod = i > 50, m = new THREE.Mesh(clod ? new THREE.IcosahedronGeometry(.018 + R() * .035, 0) : new THREE.BoxGeometry(.012 + R() * .028, .012 + R() * .022, .06 + R() * .20), new THREE.MeshLambertMaterial({ color: clod ? '#eef3ff' : ['#a77a4e', '#6b472b', '#efe3c4', '#c19362'][i % 4], emissive: clod ? '#5f6b82' : '#1d130b' })); m.castShadow = true; m.v = [(R() - .5) * 5.2, .8 + R() * 4.6, -1.2 - R() * 7.5]; m.p = [(R() - .5) * 1.7, .95 + R() * .7, 1.35 + (R() - .5) * .3]; m.w = [(R() - .5) * 30, (R() - .5) * 30, (R() - .5) * 30]; scene.add(m); return m; });
    const puffs = new Puffs(200, { warm: '#fff6e6', cold: '#4a5a7c' }); scene.add(puffs.points); puffs.points.material.uniforms.uPx.value = px; puffs.points.material.uniforms.uLamp.value = 1.9;

    const NS = 420, sg = new THREE.InstancedBufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); sg.setAttribute('aQ', new THREE.BufferAttribute(new Float32Array([-1, 0, 1, 0, 1, 1, -1, 1]), 2)); sg.setIndex([0, 1, 2, 0, 2, 3]); sg.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(NS * 4).map(() => R()), 4)); sg.instanceCount = NS;
    const streaks = new THREE.Mesh(sg, new THREE.ShaderMaterial({ vertexShader: STREAK_VS, fragmentShader: 'varying float vA; varying vec2 vQ; void main(){ gl_FragColor = vec4(vec3(1., .95, .84) * vA, 1.); }', uniforms: { uS: { value: 0 }, uT: { value: 0 }, uLen: { value: .3 }, uEye: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); streaks.frustumCulled = false; scene.add(streaks);

    const M = new THREE.Matrix4(), Qn = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    // World -> sled frame: the sled is always at the origin, pointing +Z.
    const frame = (t) => {
      const S = gone(t), speed = (gone(t + .01) - gone(t - .01)) / .02 / SPEED, a = t - HIT, skid = 1.05 * smooth(HIT - .75, HIT, t) * (1 - smooth(.1, 1.1, a)), k0 = slope(S);
      const off = (z) => path(S + z) - path(S) - k0 * z * .55 + skid * smooth(0, 2.2, z), yawAt = (z) => Math.atan((off(z + .2) - off(z - .2)) / .4);

      // ground
      const w0 = Math.floor(S / CELL) * CELL; for (let j = 0, i = 0; j < NZ; j++) { const w = w0 + (j - 5) * CELL, z = w - S, o = off(z); for (let q = 0; q < NX; q++, i++) { const d = gx(q); gp.setXYZ(i, d + o, height(d, w), z); wv.setXY(i, d, w % 480); } } gp.needsUpdate = wv.needsUpdate = true;
      // trees
      const count = Array(VAR).fill(0), first = Math.floor((S - 3) / .42);
      for (let i = first; i < first + 88; i++) { const w = i * .42, side = i % 2 ? 1 : -1, r1 = hash(i * 3 + 1), r2 = hash(i * 3 + 2), z = w - S, d = side * (2.75 + r1 * r1 * 8.5), h = 3.0 + r2 * 4.4 + Math.abs(d) * .25; if (Math.abs(w - SIGN_AT) < 2.2 && side < 0 && d > -4) continue;
        const v = i & 3; if (count[v] >= PER) continue; P.set(d + off(z), .2, z); E.set((r1 - .5) * .1, r2 * 6.28, (r2 - .5) * .12); Qn.setFromEuler(E); Sc.set(h * (.8 + r1 * .3), h, h * (.8 + r1 * .3)); trees[v].setMatrixAt(count[v]++, M.compose(P, Qn, Sc)); }
      trees.forEach((m, v) => { m.count = count[v]; m.instanceMatrix.needsUpdate = true; });

      // The ride: small constant chatter, a hard jolt at the hit.
      const f = S * .8, jolt = a > 0 ? Math.exp(-a * 5.5) : 0, bump = .018 * wob(f * 1.7, 1) + .010 * wob(f * 4.1, 2), roll = .020 * wob(f * .9, 3) + .05 * (off(4) * -.12) + jolt * .11 * Math.sin(a * 34);
      rig.position.set(0, bump * .7, 0); rig.rotation.set(.012 * wob(f * 1.3, 4) + jolt * .06 * Math.cos(a * 30), 0, roll * .8);
      const eyeY = 1.60 + bump * .5 + .012 * Math.sin(t * 5.2) - jolt * .10 * Math.cos(a * 16);
      cam.position.set(.02 * wob(f * .5, 5) + jolt * .06 * Math.sin(a * 40), eyeY, -1.62 + jolt * .16 * Math.cos(a * 9)); cam.up.set(Math.sin(-roll * .5), 1, 0);
      const look = smooth(HIT - 1.0, HIT - .35, t) * (1 - smooth(.25, .9, a)), settle = smooth(.5, 1.5, a);
      cam.lookAt(off(7) * .42 * (1 - look * .5) - look * .55, lerp(.47, .86, look) + jolt * .5 * Math.sin(a * 26) + settle * .02, 4.6);
      lamp.position.set(cam.position.x, eyeY + .16, cam.position.z + .1); spill.position.set(cam.position.x + .12, eyeY + .22, cam.position.z + .10); lamp.target.position.set(off(8) * .6 - look * .6 + .25 * wob(t * 1.3, 8), .25 + .2 * wob(t * 1.1, 9) + look * .5, 8);

      // dogs
      puffs.begin(); const L = []; const stride = S / 3.35;
      dogs.forEach((d, i) => {
        const ph = stride * d.rate + d.ph, stumble = a > 0 && a < 1 ? Math.exp(-a * 5) * .10 : 0; running(d, ph, { amt: .92, reach: 1.02, pull: .45, low: .015 + stumble, headUp: .2 + (i > 3 ? .1 : 0) });
        const surge = .05 * Math.sin(stride * 6.283 + i) + .04 * wob(t * .9, i + 30) - stumble * 1.2, z = d.z + surge; d.group.position.set(d.x + off(z) + .035 * wob(t * 1.1, i + 40), .0, z); d.group.rotation.set(0, yawAt(z), 0);
        const g = d.group.position, c = off(z - .75); L.push([[g.x, .58, z - .42], [c, .40, z - 1.15]], [[g.x, .62, z + .25], [off(z + .35), .42, z + .45]]);
        // snow thrown up by the back feet
        for (let n = 0; n < 5; n++) { const born = Math.floor(ph * 2 - .2) / 2 - n / 2, age = (ph - born - .1) * 3.35 / SPEED / Math.max(.4, speed); if (age < 0 || age > .55) continue; const h1 = hash(born * 200 + i * 17), h2 = hash(born * 200 + i * 31 + 5); puffs.add(g.x + (h1 - .5) * .3, .06 + age * 1.1 - age * age * 1.6 + h2 * .05, z - .5 - age * 5.2 * speed, .10 + age * .55, .22 * (1 - age / .55), born * 7 + i); }
      });
      rope.geometry.dispose(); rope.geometry = tube([[0, .30, 1.33], [off(2.1), .37, 2.1], [off(3.4), .42 + .02 * Math.sin(t * 21), 3.4], [off(4.8), .42, 4.8], [off(5.3), .45, 5.3]], .014, 18, 4);
      const pa = seg.attributes.position; L.forEach(([p, q], i) => { const b = i * 6, w = .009; [[p, -w], [p, w], [q, w], [p, -w], [q, w], [q, -w]].forEach(([v, e], n) => pa.setXYZ(b + n, v[0] + e, v[1] + e, v[2])); }); pa.needsUpdate = true;

      // sign: planted in the world until the hit, then riding on the load
      const zs = SIGN_AT - S;
      if (a < 0) { sign.position.set(-1.42 + off(zs) * .35 + skid * 1.28, 1.34 + bump, zs); sign.rotation.set(-.03, Math.PI + .10, -.085); hang.rotation.z = .02; post.visible = true; }
      else {
        const b = Math.max(0, a - STOP), k = easeOut(b / .34, 3), wobble = spring(b, 2.6, 4.2) - 1, ride = .012 * wob(f * 2.2, 11) + .008 * wob(f * 5, 12);
        sign.position.set(lerp(-.08, .0, k), lerp(1.34, 1.0, k) + .22 * Math.sin(Math.min(1, b / .34) * Math.PI) + ride + bump, lerp(1.42, .30, k)); sign.rotation.set(lerp(-.03, .24, k) - ride * .8, Math.PI + lerp(.10, .035, k) + ride, lerp(-.085, .075, k) + wobble * .16 + ride * 1.2);
        // the lower plank has lost a nail
        hang.rotation.z = -(.115 + .16 * Math.exp(-b * 1.3) * Math.cos(b * 9.5) + .035 * wob(t * 2.3, 14) + ride * 1.5) * smooth(0, .15, b); post.visible = b < .02;
      }
      cap.scale.y = .055 * (1 - .75 * smooth(0, .12, a)); cap.visible = a < .02;

      // splinters and the wall of snow
      chips.forEach((m, i) => { const b = a - STOP; m.visible = b > 0 && b < 1.4; if (!m.visible) return; m.position.set(m.p[0] + m.v[0] * b, Math.max(.05, m.p[1] + m.v[1] * b - 4.9 * b * b), m.p[2] + m.v[2] * b * (.6 + .4 * Math.min(1, b * 3))); m.rotation.set(m.w[0] * b, m.w[1] * b, m.w[2] * b); m.visible = m.position.z > cam.position.z + 1.0; });
      if (a > -.02 && a < 1.5) for (let i = 0; i < 74; i++) { const b = Math.max(0, a - hash(i) * .10), h1 = hash(i * 5 + 1) - .5, h2 = hash(i * 5 + 2), h3 = hash(i * 5 + 3), life = .34 + h3 * .48; if (b > life || b <= 0) continue; const go = 1 - Math.exp(-b * 5); puffs.add(h1 * 1.1 + h1 * 2.6 * go, .75 + h2 * .9 + go * (h2 - .2) * 1.1 - b * b * .8, 1.45 - go * (.5 + h3 * 2.0), .22 + go * (.7 + h2 * .7), .80 * Math.pow(1 - b / life, 1.4), i * 3.1); }
      puffs.end();

      const u = streaks.material.uniforms; u.uS.value = S; u.uT.value = t; u.uLen.value = .05 + .26 * Math.max(0, speed);
      stage.renderer.setRenderTarget(rt); stage.renderer.render(scene, cam);
      stage.show(rt, { levels: 15, dither: 0, exposure: 1.15, fade: smooth(0, .28, t), flash: a > 0 && a < .035 ? .55 : 0 });
    };
    return { frame, dispose() { disposeScene(scene); rt.dispose(); } };
  },
};
