// 3. The shake
// The lead dog, up close, with a pile of snow on its head and no patience left.
// It shakes. The snow hits the lens. A paw wipes it off, and what sticks is the name.
import * as THREE from './three.js';
import { Dog, TEAM, standing, buildDogGeometry } from './dog.js';
import { blob, sculpt, fuzzy } from './sculpt.js';
import { word, drawWord } from './letters.js';
import { Pass, disposeScene } from './stage.js';
import { rng, hash, clamp, lerp, smooth, easeOut, easeIn, easeInOut, wob, GLSL_NOISE } from './noise.js';

const T = { notice: .42, turn: .55, wind: 1.42, shake: 1.62, end: 2.62, paw: 2.76, lift: 3.58 };
const HZ = 4.6;
// The shake: a fast twist that builds, holds, then runs down.
const twist = (t) => { const a = t - T.shake; if (a <= 0 || a > 1.25) return 0; return Math.sin(a * HZ * 6.283 + Math.PI) * 1.02 * smooth(0, .13, a) * (1 - smooth(.72, 1.2, a)); };
const spin = (t) => (twist(t + .004) - twist(t - .004)) / .008;

// Where the paw is on the glass (x across the picture, y up, both in picture heights).
const PAW = [[T.paw, .56, .60], [T.paw + .12, .55, .605], [T.paw + .20, .80, .72], [T.paw + .30, 1.34, .74], [T.paw + .37, 1.52, .60], [T.paw + .46, 1.05, .45], [T.paw + .56, .44, .37], [T.paw + .62, .36, .27], [T.paw + .72, .78, .20], [T.paw + .82, 1.50, .24]];
function pawAt(t) { let i = 0; while (i < PAW.length - 2 && PAW[i + 1][0] < t) i++; const [a, b] = [PAW[i], PAW[i + 1]], k = clamp((t - a[0]) / (b[0] - a[0])), p = PAW[Math.max(0, i - 1)], n = PAW[Math.min(PAW.length - 1, i + 2)]; const c = (j) => { const m1 = (b[j] - p[j]) / 2, m2 = (n[j] - a[j]) / 2, k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * a[j] + (k3 - 2 * k2 + k) * m1 + (-2 * k3 + 3 * k2) * b[j] + (k3 - k2) * m2; }; return [c(1), c(2)]; }

const EYE_FS = `${GLSL_NOISE} uniform vec3 uIris; uniform float uPupil; varying vec3 vP;
void main(){ vec3 p = normalize(vP); float r = length(p.xy), a = atan(p.y, p.x);
  float fib = vnoise(vec2(a * 9., r * 5.)) * .6 + vnoise(vec2(a * 23., r * 9.)) * .4;
  vec3 c = uIris * (.45 + .95 * fib) * (1.25 - .55 * smoothstep(.30, .72, r)); c = mix(c, uIris * vec3(1.5, 1.35, 1.0), smoothstep(uPupil + .16, uPupil + .02, r) * .5);
  c *= 1. - .85 * smoothstep(.62, .74, r); c = mix(c, vec3(.045, .030, .028), smoothstep(.74, .80, r)); c = mix(vec3(.004), c, smoothstep(uPupil, uPupil + .05, r));
  c *= mix(1., .22, smoothstep(.10, .75, p.y));                                       // shade from the brow
  vec2 h = p.xy - vec2(-.22, .30); c += vec3(.95, .98, 1.) * smoothstep(.15, .09, max(abs(h.x) * .8, abs(h.y)) + .04 * vnoise(p.xy * 9.)); c += vec3(.9, .45, .2) * .35 * smoothstep(.16, .05, length(p.xy - vec2(.34, -.20)));
  if (p.z < 0.) c = vec3(.01); gl_FragColor = vec4(c, 1.); }`;

// Snow on the glass. Stamps carry their own birth time so any moment can be drawn directly.
const STAMP_VS = `attribute vec4 aA; attribute vec3 aB; uniform float uT; uniform vec2 uAsp; varying vec2 vQ; varying vec3 vB; varying float vG;
void main(){ float age = uT - aA.w; float g = age < 0. ? 0. : mix(.35, 1., 1. - exp(-age * 34.)); vG = g; vB = aB; vQ = position.xy;
  vec2 p = aA.xy + position.xy * aA.z * g * vec2(1., 1. + aB.y * .5); gl_Position = vec4(p.x / uAsp.x * 2. - 1., p.y * 2. - 1., 0., 1.); }`;
const SPLAT_FS = `${GLSL_NOISE} varying vec2 vQ; varying vec3 vB; varying float vG;
void main(){ vec2 s = vQ + vB.x * vec2(61., 37.); float n = vnoise(s * 2.1), m = vnoise(s * 5.2), d = length(vQ) * 1.05 + (n - .5) * .85 + (m - .5) * .34;
  float h = smoothstep(.72, .16, d) * (.55 + .70 * m); vec2 c = floor(vQ * 4.), o = (vec2(h21(c + vB.x * 90.), h21(c + 7. + vB.x * 50.)) - .5) * .6; float far = length((c + .5) / 4.);   // loose crumbs around it
  h = max(h, smoothstep(.34, .12, length(fract(vQ * 4.) - .5 - o)) * step(.62, h21(c + vB.x * 33.)) * step(far, .92) * .6); gl_FragColor = vec4(h * step(.001, vG), 0., 0., 1.); }`;
const WIPE_FS = `varying vec2 vQ; varying vec3 vB; varying float vG; void main(){ gl_FragColor = vec4(0., smoothstep(1., .25, length(vQ)) * step(.001, vG), 0., 1.); }`;
const LENS_FS = `${GLSL_NOISE}
uniform sampler2D tScene, tStamp, tText; uniform vec2 uRes; uniform float uFill, uSag; varying vec2 vUv;
float txt(vec2 uv){ vec2 e = vec2(1.1) / vec2(420., 236.); return (texture2D(tText, uv).r * 2. + texture2D(tText, uv + e).r + texture2D(tText, uv - e).r + texture2D(tText, uv + vec2(e.x, -e.y)).r + texture2D(tText, uv + vec2(-e.x, e.y)).r) / 6.; }
vec2 snow(vec2 uv){ vec2 p = uv * vec2(uRes.x / uRes.y, 1.), s = texture2D(tStamp, uv).rg; float n = fbm(p * 7.), f = fbm(p * 24. + 9.), g = vnoise(p * 74.);
  float fill = smoothstep(n * .85, n * .85 + .22, uFill), h = max(s.r, fill * (.62 + .5 * n)); h += smoothstep(.0, .35, h) * ((f - .45) * .30 + (n - .45) * .45 + (g - .5) * .08);
  float e = s.g + (f - .46) * .34 + (n - .46) * .16, c = smoothstep(.34, .44, e), rim = smoothstep(.10, .33, e) * (1. - c);
  h = h * (1. - c) + rim * .38 * h; h = max(h, .55 * smoothstep(.80, .86, vnoise(p * 46. + 3.)) * smoothstep(.62, .40, e) * c * step(.3, fill));   // crumbs left behind
  float t = txt(uv) + (f - .46) * .30 + (g - .5) * .14, L = smoothstep(.40, .56, t) * (.66 + .46 * n + (f - .45) * .30) * fill; return vec2(max(h, L), L); }
void main(){ vec2 px = 1. / uRes; vec3 sc = texture2D(tScene, vUv).rgb; vec2 q = snow(vUv); float h = q.x;
  float hx = snow(vUv + vec2(px.x * 1.5, 0.)).x - snow(vUv - vec2(px.x * 1.5, 0.)).x, hy = snow(vUv + vec2(0., px.y * 1.5)).x - snow(vUv - vec2(0., px.y * 1.5)).x;
  vec3 N = normalize(vec3(-hx * 2.1, -hy * 2.1, 1.)); float d = dot(N, normalize(vec3(-.55, .70, .62)));
  vec3 c = mix(vec3(.16, .27, .46), vec3(1.55, 1.62, 1.70), smoothstep(-.10, .80, d)); c = mix(c, vec3(2.4), smoothstep(.84, 1., d) * .6); c *= .78 + .34 * smoothstep(.2, 1., h);
  float a = smoothstep(.10, .24, h); float sh = smoothstep(.10, .5, snow(vUv + vec2(-.006, .013)).x); sc *= 1. - .45 * sh * (1. - a);
  gl_FragColor = vec4(mix(sc, c, a), 1.); }`;

const FLAKE_VS = `attribute vec4 aS; uniform float uT, uPx; uniform vec3 uMin, uBox; uniform vec2 uSize; varying float vA;
void main(){ vec3 p = uMin + mod(aS.xyz * uBox + vec3(-.16 * uT * (.5 + aS.w) + sin(uT * 1.1 + aS.w * 40.) * .05, -uT * (.30 + aS.w * .34), 0.), uBox); vec4 m = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = mix(uSize.x, uSize.y, aS.w * aS.w) * uPx / -m.z; vA = .35 + .65 * fract(aS.w * 7.); }`;
const FLAKE_FS = `uniform vec3 uCol; uniform float uSoft; varying float vA; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(uCol, smoothstep(1., uSoft, r) * vA); }`;

export default {
  id: 'shake', name: 'The shake', size: [960, 540], hold: 3.9, still: 4.9,
  create(stage) {
    const [W, H] = this.size, rt = stage.target(W, H), acc = stage.target(W, H, { samples: 0, depth: false }), out = stage.target(W, H, { samples: 0, depth: false }), stamp = stage.target(W, H, { samples: 0, depth: false });
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, W / H, .04, 30), R = rng(31), px = H / (2 * Math.tan(cam.fov * Math.PI / 360)), q = stage.quality ?? 1;
    const back = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.ShaderMaterial({ depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `${GLSL_NOISE} varying vec2 vUv;
      float spruce(vec2 p, float f, float lo, float amp, float soft){ float m = 0.; for (int k = -1; k <= 1; k++) { float j = floor(p.x * f) + float(k), top = lo + amp * h11(j * 1.7 + f), cx = (j + .5 + (h11(j + 3.3) - .5) * .7) / f, dn = top - p.y;
        float u = dn * 15. + h11(j), hw = dn * .20 * (.70 + .30 * smoothstep(0., .8, fract(u)) * smoothstep(1., .85, fract(u))); m = max(m, smoothstep(soft, -soft * .4, abs(p.x - cx) * 1.0 - hw) * step(0., dn + soft)); } return m; }
      void main(){ vec2 p = vUv; vec3 c = mix(vec3(.022, .058, .105), vec3(.004, .010, .026), smoothstep(.30, .72, p.y));
        c = mix(c, vec3(.012, .032, .062), spruce(p, 15., .50, .20, .020) * .75); c = mix(c, vec3(.0035, .010, .021), spruce(p + vec2(.37, 0.), 9., .40, .24, .007) * .92); c += vec3(.105, .036, .009) * pow(max(0., 1. - length((p - vec2(.665, .40)) * vec2(4.2, 5.2))), 2.); gl_FragColor = vec4(c, 1.); }` }));
    back.position.set(0, .9, -3.2); scene.add(back);

    const key = new THREE.DirectionalLight('#d3e4ff', 2.9); key.position.set(-1.5, 2.3, 2.0); key.target.position.set(0, .8, .4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -.45, right: .45, top: .45, bottom: -.45, near: .5, far: 5 }); key.shadow.normalBias = .004; key.shadow.bias = -.0008; key.shadow.radius = 3;
    const rim = new THREE.DirectionalLight('#ff9142', 5.2); rim.position.set(2.4, 1.15, -1.5); rim.target.position.set(0, .8, .3); rim.castShadow = true; rim.shadow.mapSize.set(1024, 1024); Object.assign(rim.shadow.camera, { left: -.5, right: .5, top: .5, bottom: -.5, near: .5, far: 6 }); rim.shadow.normalBias = .012; rim.shadow.bias = -.002; rim.shadow.radius = 4; const rimL = new THREE.DirectionalLight('#7fb6e6', 1.7); rimL.position.set(-2.6, 1.6, -2); scene.add(key, key.target, rim, rim.target, rimL, new THREE.HemisphereLight('#8fb4d8', '#141c28', .95));

    const geo = buildDogGeometry({ detail: 1.3, strand: .17, seed: 9, close: true, tail: false, fur: q, counts: [46000, 88000, 9000, 5200, 0], keep: (x, y, z) => z > .13 && y > .46 });
    const dog = new Dog({ ...TEAM[0], strand: true, straps: false, bib: .10, dark: '#14161b', mid: '#4c5059', light: '#cfcabd', skin: '#6f4a48' }, { geometry: geo }); dog.group.scale.setScalar(1); scene.add(dog.group);
    // Eyes with lids.
    const lid = new THREE.SphereGeometry(.0140, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidM = new THREE.MeshLambertMaterial({ color: '#34353c', side: THREE.DoubleSide });
    const lids = dog.eyes.map((m, i) => { m.material.dispose(); m.material = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: EYE_FS, uniforms: { uIris: { value: new THREE.Color(i ? '#c07a26' : '#7cc3ec') }, uPupil: { value: .30 } } });
      const g = new THREE.Group(); g.position.copy(m.position); g.rotation.copy(m.rotation); g.scale.set(1.08, .95, 1); m.parent.add(g); g.add(m); m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1);
      const up = new THREE.Mesh(lid, lidM), lo = new THREE.Mesh(lid, lidM); lo.rotation.z = Math.PI; const U = new THREE.Group(), L = new THREE.Group(); U.add(up); L.add(lo); g.add(U, L); return { m, U, L }; });
    // Whiskers
    const wp = [], wi = []; for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const a = i % 3, b = (i / 3) | 0, o = [s * (.026 + b * .003), .812 - a * .006, .612 - b * .017], l = .030 + R() * .034, up = (R() - .55) * .5 - a * .12; let prev = null; for (let k = 0; k <= 5; k++) { const u = k / 5, p = [o[0] + s * l * u * .9, o[1] + l * (up * u - .35 * u * u), o[2] - l * u * (.25 + .3 * u) + .012 * u]; const w = .00050 * (1 - u * .8); const n = wp.length / 4; wp.push(p[0], p[1] + w, p[2], u, p[0], p[1] - w, p[2], u); if (k) wi.push(n - 2, n - 1, n, n, n - 1, n + 1); } }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp.filter((_, i) => i % 4 < 3), 3)); wg.setIndex(wi); const whisk = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: '#8f9aa8', side: THREE.DoubleSide })); const hb = [0, .82, .425]; whisk.position.set(-hb[0], -hb[1], -hb[2]); dog.b.head.add(whisk);

    // Snow it has been sitting in: a drift between the ears, a ridge down the muzzle, some on the shoulders.
    const snowM = new THREE.MeshLambertMaterial({ color: '#eef4ff', emissive: '#22304a' }), lump = (list, cell, bone, at) => { const m = new THREE.Mesh(sculpt(list, cell, null, [cell * 1.5, .16 / cell]), snowM); m.position.set(-at[0], -at[1], -at[2]); m.castShadow = m.receiveShadow = true; bone.add(m); return m; };
    const cap = lump([blob([-.032, .908, .447], [.026, .914, .450], .027, .030, { k: .016 }), blob([-.004, .930, .444], [.022, .940, .446], .025, .018, { k: .014 }), blob([-.026, .924, .452], [-.030, .930, .450], .017, .013, { k: .010 }), blob([.0, .905, .480], [.004, .897, .505], .022, .013, { k: .016 }), blob([-.046, .900, .455], [-.050, .894, .470], .016, .012, { k: .014 }), blob([.040, .902, .462], [.046, .896, .474], .015, .010, { k: .014 })], .0036, dog.b.head, hb);
    const bridge = lump([blob([.001, .852, .565], [-.001, .849, .590], .0115, .0135, { k: .010 }), blob([-.002, .851, .600], [.001, .848, .622], .0135, .0095, { k: .010 })], .0026, dog.b.head, hb);
    const hbC = [0, .57, .08], sh = [1, -1].map((s) => lump([blob([s * .085, .655, .20], [s * .12, .60, .19], .040, .026, { k: .03 }), blob([s * .07, .675, .16], [s * .05, .69, .10], .036, .03, { k: .03 })], .012, dog.b.chest, hbC));

    // Snow thrown off, and the part of it that is coming straight at you.
    const bitG = sculpt([blob([-.35, -.1, 0], [.3, .15, .1], .62, .50, { k: .3 }), blob([.2, .3, -.2], [-.2, .35, .2], .42, .36, { k: .3 })], .30, null, [.34, 1.9]);
    const NB = 260, bits = new THREE.InstancedMesh(bitG, snowM, NB); bits.frustumCulled = false; scene.add(bits);
    const B = Array.from({ length: NB }, (_, i) => ({ t: T.shake + .06 + Math.pow(R(), 1.2) * .80, a: R() * 6.283, z: .36 + R() * .20, r: .055 + R() * .06, v: .9 + R() * 1.9, f: .2 + R() * 1.5, s: .0022 + R() * R() * .0085, u: R() }));

    // Lens stamps: 0..NS-1 splats, then the wipe.
    const quad = (n, blendFS) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), Bb = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute('aA', A); g.setAttribute('aB', Bb); g.instanceCount = n;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: STAMP_VS, fragmentShader: blendFS, uniforms: { uT: { value: 0 }, uAsp: { value: new THREE.Vector2(W / H, 1) } }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })); m.frustumCulled = false; return { m, A, B: Bb }; };
    const NS = 210, splats = quad(NS, SPLAT_FS), hits = []; for (let i = 0; i < NS; i++) { const k = i / NS, t = T.shake + .16 + Math.pow(k, .62) * .72 + R() * .04, big = i > 60 ? .5 + R() * .9 : R(); const x = R() * 1.86 - .04, y = R() * 1.06 - .03, r = .018 + .075 * big * (.4 + k); splats.A.setXYZW(i, x, y, r, t); splats.B.setXYZ(i, R(), R() - .3, 0); hits.push({ x, y, r, t }); }
    const NW = 126, wipe = quad(NW, WIPE_FS), print = [[0, -.066, .125], [-.052, .142, .078], [.052, .142, .078], [-.142, .052, .078], [.142, .052, .078], [0, .02, .06]];
    for (let i = 0; i < NW; i++) { if (i < 6) { const [dx, dy, r] = print[i], c = Math.cos(-.12), s = Math.sin(-.12); wipe.A.setXYZW(i, PAW[0][1] + dx * c - dy * s, PAW[0][2] + dx * s + dy * c, r, T.paw + .01); continue; }
      const k = (i - 6) / (NW - 7), t = lerp(T.paw + .13, T.paw + .82, k), [x, y] = pawAt(t); wipe.A.setXYZW(i, x, y, .262 + .03 * Math.sin(i * 1.7), t); }
    const stampScene = new THREE.Scene(), flat = new THREE.Camera(); stampScene.add(splats.m, wipe.m);

    const tc = document.createElement('canvas'); tc.width = 420; tc.height = 236; { const x = tc.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 420, 236); const a = word('SLED DOG', { seed: 3, gap: 11, space: 34 }), b = word('GAMES', { seed: 8, gap: 26 }), h = 306 / a.width * 100; drawWord(x, a, (420 - 306) / 2, 137, h, '#fff'); drawWord(x, b, (420 - b.width * .26) / 2, 137 + h + 7, 26, '#fff'); }
    const text = new THREE.CanvasTexture(tc); text.generateMipmaps = false; text.minFilter = text.magFilter = THREE.LinearFilter;
    const lens = new Pass(LENS_FS, { tScene: { value: null }, tStamp: { value: stamp.texture }, tText: { value: text }, uRes: { value: new THREE.Vector2(W, H) }, uFill: { value: 0 }, uSag: { value: 0 } });
    const add = new Pass('uniform sampler2D tIn; uniform float uK; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tIn, vUv).rgb * uK, 1.); }', { tIn: { value: rt.texture }, uK: { value: 1 } }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });

    // The paw. +Z faces the glass.
    const toes = [[-.0125, .0345], [.0125, .0345], [-.0340, .0130], [.0340, .0130]], pads = [[0, -.0145, .0150], ...toes.map(([x, y]) => [x * 1.0, y, .0088])];
    const pawG = fuzzy([blob([0, -.012, -.022], [0, .008, -.022], .034, .031, { k: .014 }), ...toes.map(([x, y]) => blob([x * .62, y * .45, -.020], [x, y, -.0085], .0165, .0145, { k: .007 })), blob([0, -.0160, -.002], [0, -.0095, .001], .0165, .0135, { sx: 1.32, k: .006 }), ...toes.map(([x, y]) => blob([x, y - .002, .001], [x, y + .003, .0015], .0092, .0085, { k: .004 })), blob([0, -.030, -.038], [.020, -.330, -.200], .030, .046, { k: .02 })], .0031, 26000 * q,
      (x, y, z, n) => { const pad = z > -.0030 && pads.some(([a, b, r]) => Math.hypot(x - a, (y - b) * 1.05) < r * 1.14); return pad ? [.070 + .05 * n[2], .044, .046] : (y > -.028 ? [.29, .285, .27] : [.030, .034, .044]).map((c) => c * (.8 + .25 * Math.sin(x * 900) * Math.sin(y * 700))); },
      (x, y, z, n) => (z > -.0035 && pads.some(([a, b, r]) => Math.hypot(x - a, (y - b) * 1.05) < r * 1.16) ? 0 : .010 + (y < -.03 ? .012 : 0)), (x, y) => (y > -.03 ? [x * 14, .35 + y * 12, .25] : [.0, -1, .1]), R, .00055);
    const paw = new THREE.Group(), pawM = new THREE.Mesh(pawG, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); paw.add(pawM); const claw = new THREE.MeshLambertMaterial({ color: '#1b1719' }); for (const [x, y] of toes) { const c = new THREE.Mesh(new THREE.ConeGeometry(.0030, .013, 6), claw); c.position.set(x * 1.10, y + .0170, -.002); c.rotation.set(.35, 0, -x * 9); paw.add(c); } scene.add(paw);

    const flakes = (n, min, box, size, soft, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(n * 4).map(() => R()), 4)); const p = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: FLAKE_VS, fragmentShader: FLAKE_FS, transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uPx: { value: px }, uMin: { value: new THREE.Vector3(...min) }, uBox: { value: new THREE.Vector3(...box) }, uSize: { value: new THREE.Vector2(...size) }, uSoft: { value: soft }, uCol: { value: new THREE.Color(col) } } })); p.frustumCulled = false; scene.add(p); return p; };
    const far = flakes(230, [-1.7, .05, -2.4], [3.4, 1.8, 2.3], [.010, .040], .35, '#a9c0d6'), near = flakes(46, [-.5, .5, .75], [1.0, .75, .55], [.0022, .0060], .1, '#e8f0ff');

    const mat = new THREE.Matrix4(), Qt = new THREE.Quaternion(), V = new THREE.Vector3(), Sc = new THREE.Vector3(), E = new THREE.Euler();
    const pose = (t, tb = t) => {
      const w = twist(t), dw = spin(t), late = t - T.lift, after = smooth(T.end, T.end + .3, t);
      const turn = easeInOut((t - T.turn) / .42), br = Math.sin(t * 2.3);
      let yaw = lerp(-.80, 0, turn), pitch = lerp(.02, .035, turn) + .010 * br, roll = lerp(.05, 0, turn), gx = lerp(-.05, 0, turn), gy = 0, shut = .30, jaw = 0, tongue = 0, eL = 0, eR = 0;
      const look = smooth(T.notice, T.notice + .07, t) * (1 - turn); gx += look * .62;                                                     // eyes get there before the head does
      const q1 = smooth(1.02, 1.14, t) * (1 - smooth(T.wind - .02, T.wind + .10, t)); roll += .10 * q1; shut += .13 * q1; eR += .20 * q1;   // unimpressed
      const wu = smooth(T.wind, T.shake - .03, t) * (1 - smooth(T.shake, T.shake + .1, t)); roll -= .30 * wu; pitch += .13 * wu;
      const shaking = smooth(T.wind + .02, T.shake - .06, t) * (1 - smooth(T.end + .02, T.end + .2, t)); shut = Math.max(shut, shaking);
      if (t < 1.35) shut = Math.max(shut, smooth(0, 1, 1 - Math.abs(t - .985) / .085));
      if (after > 0) { // pleased with itself
        const idle = Math.max(0, late), cy = idle % 6.4; roll += after * (.05 + .10 * smooth(1.2, 1.5, cy) * (1 - smooth(3.3, 3.7, cy))); yaw += after * .05 * wob(t * .5, 3); pitch += after * -.03; shut = lerp(shut, .20 + .10 * wob(t * .4, 9), after);
        jaw = after * (.42 + .20 * Math.sin(t * 15)); tongue = after; pitch += .012 * after * Math.sin(t * 15);
        for (const b of [.55, 2.6, 2.86, 5.1]) shut = Math.max(shut, smooth(0, 1, 1 - Math.abs(cy - b) / .09)); const tw = smooth(0, 1, 1 - Math.abs(cy - 4.3) / .10) + smooth(0, 1, 1 - Math.abs(cy - 4.55) / .10); eR -= tw * .55; gx += after * (1 - smooth(T.lift - .25, T.lift, t)) * .30 * Math.sin((t - T.paw) * 7);
      }
      standing(dog, { breathe: br * .8 }); dog.b.chest.rotation.z = w * .05; dog.b.neck.rotation.z = twist(t - .012) * .09;
      dog.head(yaw, pitch, 0); dog.b.neck2.rotation.z = twist(t - .006) * .16; dog.b.head.rotation.z = roll + w * .88; dog.b.head.rotation.order = 'ZYX';
      const lag = clamp(-dw * .030, -1.15, 1.15), fl = Math.abs(lag); dog.ears(-.10 - fl * .35 + eL, -.10 - fl * .35 + eR, 0); dog.b.earL.rotation.z = -.12 + lag - fl * .25; dog.b.earR.rotation.z = lag + fl * .25;
      dog.mouth(jaw + .22 * smooth(.2, .9, Math.abs(w)), tongue); dog.material.userData.u.uSwirl.value.x = clamp(-dw * .034, -1.3, 1.3); whisk.rotation.z = clamp(-dw * .008, -.25, .25);
      for (const { m, U, L } of lids) { U.rotation.x = lerp(-.78, .62, clamp(shut)); L.rotation.x = lerp(.86, .20, clamp(shut)) ; m.rotation.set(-gy, gx, 0); }
      const gone = smooth(T.shake + .06, T.shake + .30, t); for (const m of [cap, bridge]) { m.visible = gone < .98; } cap.position.y = -hb[1] + gone * .05; cap.scale.setScalar(1); cap.material.opacity = 1; const k = 1 - gone; cap.scale.set(1, 1, 1); cap.position.set(0, 0, 0); cap.position.set(-hb[0] * 1, -hb[1], -hb[2]); cap.scale.setScalar(Math.max(.001, k)); cap.position.set(0, (.905 - hb[1]) * (1 - k) - hb[1] * k, (.46 - hb[2]) * (1 - k) - hb[2] * k); bridge.scale.setScalar(Math.max(.001, k)); bridge.position.set(0, (.85 - hb[1]) * (1 - k) - hb[1] * k, (.59 - hb[2]) * (1 - k) - hb[2] * k);
      for (const m of sh) m.visible = t < T.shake + .18;

      const pan = easeInOut((t - T.end) / .3); cam.position.set(.012 * wob(t * .5, 1), lerp(.875, .795, pan), lerp(1.51, 1.70, pan) - .03 * easeOut(t / 1.4)); cam.lookAt(0, lerp(.832, .700, pan), .42);
      // the bits
      for (let i = 0; i < NB; i++) {
        const b = B[i], a = tb - b.t; if (i < hits.length && i % 2 === 0) { // on its way to the lens
          const h = hits[i], f = 1 - (h.t - tb) / .20; if (f <= 0 || f >= 1) { Sc.setScalar(0); mat.compose(V.set(0, -9, 0), Qt, Sc); bits.setMatrixAt(i, mat); continue; }
          const d = .30, hh = d * Math.tan(cam.fov * Math.PI / 360), e = f * f * .55 + f * .45; V.set((h.x - W / H / 2) * 2 * hh, (h.y - .5) * 2 * hh, -d).applyMatrix4(cam.matrixWorld); const a0 = b.a; V.lerpVectors(new THREE.Vector3(Math.cos(a0) * .10, .84 + Math.sin(a0) * .09, .47), V, e); Sc.setScalar(.0022 + h.r * .042); E.set(f * 9 + i, f * 7, 0); mat.compose(V, Qt.setFromEuler(E), Sc); bits.setMatrixAt(i, mat); continue; }
        if (a <= 0 || a > .9) { Sc.setScalar(0); mat.compose(V.set(0, -9, 0), Qt, Sc); bits.setMatrixAt(i, mat); continue; }
        const dir = Math.sign(spin(b.t)) || 1, c = Math.cos(b.a), s = Math.sin(b.a), go = (1 - Math.exp(-a * 2.4)) / 2.4; V.set(c * b.r + (-s * dir * 1.0 + c * .75) * b.v * go, .84 + s * b.r + (c * dir * 1.0 + s * .75) * b.v * go - 3.4 * a * a, b.z + b.f * go * .5); Sc.setScalar(b.s * (1 - smooth(.6, .9, a))); E.set(a * 9 + i, a * 7 + i, 0); mat.compose(V, Qt.setFromEuler(E), Sc); bits.setMatrixAt(i, mat);
      }
      bits.instanceMatrix.needsUpdate = true;
      // the paw comes up from below, presses, wipes, drops away
      const pt = clamp(t, T.paw, T.paw + .82), [x, y] = pawAt(pt), inn = easeOut((t - T.paw + .10) / .10, 2), outt = easeIn((t - T.paw - .82) / .26, 2); paw.visible = t > T.paw - .10 && t < T.paw + 1.1;
      if (paw.visible) { const d = .285 + (1 - inn) * .10 + outt * .06, hh = d * Math.tan(cam.fov * Math.PI / 360); cam.updateMatrixWorld(); const [x2] = pawAt(Math.min(pt + .02, T.paw + .82)), lean = clamp((x2 - x) * -9, -.7, .7); V.set((x - W / H / 2) * 2 * hh, (y - .5 - (1 - inn) * .9 - outt * 1.2) * 2 * hh, -d).applyMatrix4(cam.matrixWorld); paw.position.copy(V); paw.quaternion.copy(cam.quaternion); paw.rotateZ(-.12 + lean * .5); paw.scale.setScalar(.50 * (1 + .06 * inn * (1 - smooth(0, .1, t - T.paw)))); }
      far.material.uniforms.uT.value = near.material.uniforms.uT.value = t + 8;
    };

    const r = stage.renderer, black = new THREE.Color(0);
    const frame = (t) => {
      // Motion blur while it shakes and while the paw swings: average a few in-between moments.
      const busy = (t > T.shake && t < T.shake + 1.2) || (t > T.paw - .1 && t < T.paw + 1.1), n = busy ? (q < 1 ? 2 : 4) : 1; r.shadowMap.autoUpdate = false; r.setClearColor(black, 1); r.setRenderTarget(acc); r.clear();
      const auto = r.autoClear; for (let i = 0; i < n; i++) { const dt = n > 1 ? (i / n - .5) * .017 : 0; pose(t + dt, t); r.shadowMap.needsUpdate = i === 0; r.setRenderTarget(rt); r.render(scene, cam); add.u.uK.value = 1 / n; r.autoClear = false; add.draw(r, acc); r.autoClear = auto; }
      splats.m.material.uniforms.uT.value = wipe.m.material.uniforms.uT.value = t; r.setRenderTarget(stamp); r.render(stampScene, flat);
      lens.u.tScene.value = acc.texture; lens.u.uFill.value = 1.12 * smooth(T.shake + .52, T.end - .06, t); lens.draw(r, out);
      r.shadowMap.autoUpdate = true; stage.show(out, { levels: 26, exposure: 1.22, fade: smooth(0, .25, t) });
    };
    return { frame, dispose() { disposeScene(scene); geo.dispose(); for (const x of [rt, acc, out, stamp]) x.dispose(); } };
  },
};
