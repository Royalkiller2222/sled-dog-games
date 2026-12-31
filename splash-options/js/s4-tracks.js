// 4. Tracks
// Straight down on moonlit snow. A dog team drives the studio name in one unbroken line
// and leaves. Then something on two feet, one of them dragging, comes along behind.
import * as THREE from './three.js';
import { Dog, TEAM, running } from './dog.js';
import { makeSled, makeFigure, makeWalker, makeSpruce } from './props.js';
import { scriptPath } from './script.js';
import { Pass, disposeScene } from './stage.js';
import { rng, hash, clamp, lerp, smooth, easeInOut, easeOut, wob, GLSL_NOISE } from './noise.js';

const U = 4.8;                                                       // metres per letter unit
const SUN = [-.50, -.866], REACH = 3.9;                              // where the moon is, and shadow length per metre of height
const SNOW = `${GLSL_NOISE}
float base(vec2 p){ vec2 w = vec2(dot(p, vec2(.94, .34)), dot(p, vec2(-.34, .94)));
  float drift = fbm(p * .085 + 3.) * .62, rip = fbm(vec2(w.x * .42, w.y * 1.55) + fbm(p * .3) * 1.4) , fine = vnoise(p * 7.) * .012 + vnoise(p * 19.) * .006 + vnoise(p * 47.) * .0026;
  return drift + .085 * rip * rip + .018 * vnoise(vec2(w.x * 1.3, w.y * 5.)) * rip + fine * .62; }`;
const BASE_FS = `${SNOW} uniform vec4 uView; varying vec2 vUv; void main(){ vec2 p = uView.xy + (vUv * 2. - 1.) * vec2(1., -1.) * uView.zw; gl_FragColor = vec4(base(p), 0., 0., 1.); }`;
const RIBBON_VS = `attribute vec2 aP; attribute vec3 aS; uniform vec4 uView; varying vec3 vS; varying vec2 vP; void main(){ vS = aS; vP = aP; vec2 q = (aP - uView.xy) / uView.zw; gl_Position = vec4(q.x, -q.y, 0., 1.); }`;
// Two runner grooves with churned paw marks between them. vS = (distance, -1..1 across, -)
const TRACK_FS = `${SNOW} uniform float uHead, uPaws; varying vec3 vS; varying vec2 vP;
void main(){ float s = vS.x, u = vS.y * .62; if (s > uPaws) discard; float n = vnoise(vP * 9.) - .5, m = vnoise(vP * 27.) - .5, au = abs(u + n * .035);
  float ran = smoothstep(uHead + .10, uHead - .05, s);                                                  // runners only where the sled has been
  float groove = smoothstep(.075, .035, abs(au - .27)), mid = smoothstep(.40, .30, au), berm = smoothstep(.10, .0, abs(au - .40 - n * .05)) * (.6 + 1.2 * vnoise(vP * 6.));
  float h = 0.; vec2 c = vec2(s * 2.3, u); for (int k = 0; k < 2; k++) { float side = k == 0 ? -1. : 1.; float i = floor(c.x + float(k) * .5), f = fract(c.x + float(k) * .5) - .5; vec2 o = vec2(f / 2.3 - (h11(i * 1.7 + side) - .5) * .30, u - side * .15 - (h11(i * 3.1 + side) - .5) * .22); h = min(h, -(.045 + .05 * h11(i * 5.3 + side)) * smoothstep(.115, .040, length(o * vec2(1., 1.25)) + n * .05)); }
  h += -.045 * mid + .030 * m * mid; h = mix(h, -.135 + m * .010, groove * ran); h += berm * mix(.022, .075, ran);
  float a = smoothstep(.60, .46, abs(u) + n * .10); gl_FragColor = vec4(base(vP) * .55 + .12 + h, smoothstep(.36, .30, au) * .8, 0., a); }`;
// A boot print, then a long scrape, then a boot print.
const LIMP_FS = `${SNOW} uniform float uHead; varying vec3 vS; varying vec2 vP;
void main(){ float s = vS.x, u = vS.y * .88; float L = 1.18, i = floor(s / L), f = s - i * L; float n = vnoise(vP * 14.) - .5, h = 0., a = 0.;
  if ((i + .62) * L < uHead + .1) { vec2 q = vec2(f - .60, u - .25 - .03 * sin(i * 4.)); float b = min(length((q - vec2(.105, 0.)) * vec2(1., 1.5)) - .125, length((q + vec2(.135, 0.)) * vec2(1., 1.4)) - .092) + n * .012; h = min(h, -.135 * smoothstep(.02, -.03, b)); a = max(a, smoothstep(.06, .01, b)); h += .045 * smoothstep(.05, .0, abs(b - .02)); }
  float e = s - uHead; if (e < .02) { float w = .080 + .030 * vnoise(vec2(s * 3., 1.)), d = abs(u + .25 + .05 * sin(s * 1.9) + n * .03), g = smoothstep(w + .02, w - .02, d); float dip = .5 + .5 * smoothstep(.0, .7, fract(s / L + .25)); h = min(h, -.095 * g * dip); a = max(a, smoothstep(w + .10, w + .02, d)); h += .040 * smoothstep(.05, .0, abs(d - w - .03)); }
  if (a <= .01) discard; gl_FragColor = vec4(base(vP) * .8 + .05 + h, .5 * a, 0., a); }`;

const SHADE_FS = `${GLSL_NOISE}
uniform sampler2D tH, tS; uniform vec4 uView, uLamp; uniform vec2 uRes, uDir; uniform float uLampOn, uT; varying vec2 vUv;
float H(vec2 uv){ return texture2D(tH, uv).r; }
void main(){ vec2 px = 1. / uRes; float m = uView.z * 2. / uRes.x; vec2 p = uView.xy + (vUv * 2. - 1.) * vec2(1., -1.) * uView.zw; float h = H(vUv);
  vec2 g = vec2(H(vUv + vec2(px.x, 0.)) - H(vUv - vec2(px.x, 0.)), H(vUv - vec2(0., px.y)) - H(vUv + vec2(0., px.y))) / (2. * m);          // slope per metre, z down the screen
  vec3 N = normalize(vec3(-g.x, -g.y, 1.)); vec2 sun = normalize(vec2(${SUN[0]}, ${SUN[1]})); vec3 L = normalize(vec3(sun, .36));
  float d = dot(N, L) / L.z;
  float sh = 0.; for (int i = 1; i <= 9; i++) { float r = float(i) * .075 * (1. + float(i) * .10); vec2 q = vUv + vec2(sun.x, -sun.y) * r / (2. * uView.zw); sh = max(sh, (H(q) - h - r * .30) * 26.); } sh = clamp(sh, 0., 1.);
  float gone = 0.; for (int i = 0; i < 9; i++) { vec2 o = vec2(float(i % 3) - 1., float(i / 3) - 1.); gone += texture2D(tS, vUv + o * px * 1.05).r; } gone /= 9.;
  float light = max(0., d) * (1. - .86 * sh) * (1. - .93 * gone), churn = texture2D(tH, vUv).g;
  vec3 c = mix(vec3(.007, .013, .044), vec3(.045, .088, .215), smoothstep(.0, .72, light)); c = mix(c, vec3(.165, .265, .50), smoothstep(.66, 1.30, light)); c = mix(c, vec3(.95, 1.08, 1.25), smoothstep(1.18, 2.15, light)); c *= 1. - .58 * churn;
  c *= .72 + .50 * smoothstep(.2, .9, fbm(p * .07 + 11.));
  float wisp = smoothstep(.50, .86, fbm(vec2(dot(p, vec2(.94, .34)) * .16 - uT * .34, dot(p, vec2(-.34, .94)) * .75 + sin(uT * .3) * .2) + fbm(p * .22 + uT * .10) * .9)); c += vec3(.026, .038, .066) * wisp;   // snow blowing across the surface
  float gl = h21(floor(p * 13.)); vec2 gp = fract(p * 13.) - .5; c += vec3(.55, .66, .85) * step(.991, gl) * smoothstep(.10 + .1 * uView.z / 28., .0, length(gp)) * (.5 + .5 * sin(uT * (2. + gl * 900. - 890.) + gl * 4000.)) * smoothstep(.6, 1.1, light);
  // the driver's headlamp, a warm pool running along ahead of the team
  vec2 v = p - uLamp.xy; float r = length(v), k = dot(v / max(r, .01), uLamp.zw); float pool = (smoothstep(.55, .93, k) * smoothstep(.2, 2.0, r) * exp(-r * .17) * 1.25 + .55 * exp(-r * .9)) * uLampOn;
  float facing = clamp(dot(N, normalize(vec3(-v, r * .30 + .5))) * 2.2 - .35, 0., 1.6); c += vec3(1.0, .62, .27) * pool * facing * .80;
  vec2 e = vUv - .5; c *= 1. - 1.45 * dot(e, e); gl_FragColor = vec4(c, 1.); }`;

export default {
  id: 'tracks', name: 'Tracks', size: [1280, 720], hold: 8.4, still: 9.2,
  create(stage) {
    const [W, H] = this.size, rt = stage.target(W, H), hf = stage.target(W, H, { samples: 0, depth: false }), mask = stage.target(W, H, { samples: 4, type: THREE.UnsignedByteType });
    const view = new THREE.Vector4(), path = scriptPath(.02), P = path.points, LEN = path.length;
    const at = (s) => { const i = clamp(s / path.step, 0, P.length - 1.001), k = Math.floor(i), f = i - k; return [lerp(P[k][0], P[k + 1][0], f) * U, -lerp(P[k][1], P[k + 1][1], f) * U]; };
    const heading = (s, r = .10) => { const a = at(s - r), b = at(s + r); return Math.atan2(b[0] - a[0], b[1] - a[1]); };
    // How far along the line the sled is. Starts at a real pace, then time speeds up.
    const DT = 1 / 240, table = [1.02]; for (let i = 1; i < 240 * 7; i++) { const t = i * DT; table[i] = table[i - 1] + DT * lerp(2.5, 24.5, smooth(.55, 2.3, t)); }
    const along = (t) => { const i = clamp(t / DT, 0, table.length - 2), k = Math.floor(i); return lerp(table[k], table[k + 1], i - k); };

    const ribbon = (points, half, fs, extra) => { const n = points.length, p = new Float32Array(n * 4), s = new Float32Array(n * 6), idx = []; let len = 0;
      for (let i = 0; i < n; i++) { const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l; if (i) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
        for (const [k, e] of [[0, -1], [1, 1]]) { p.set([points[i][0] + nx * half * e, points[i][1] + nz * half * e], i * 4 + k * 2); s.set([len, e, 0], i * 6 + k * 3); } if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('aP', new THREE.BufferAttribute(p, 2)); g.setAttribute('aS', new THREE.BufferAttribute(s, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: RIBBON_VS, fragmentShader: fs, uniforms: { uView: { value: view }, uHead: { value: 0 }, ...extra }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.frustumCulled = false; return m; };
    const track = ribbon(P.map(([x, y]) => [x * U, -y * U]), .62, TRACK_FS, { uPaws: { value: 0 } });
    // The walker keeps just below the sled's line.
    const BIG = 1.85, walkFrom = -8.6, walkTo = 2.3, walkZ = (x) => 2.15 + .30 * Math.sin(x * .55) + x * .10, limp = ribbon(Array.from({ length: 220 }, (_, i) => { const x = lerp(walkFrom, walkTo + 1, i / 219); return [x, walkZ(x)]; }), .88, LIMP_FS, {});
    const hScene = new THREE.Scene(), flat = new THREE.Camera(); hScene.add(track, limp);
    const base = new Pass(BASE_FS, { uView: { value: view } });
    const shade = new Pass(SHADE_FS, { tH: { value: hf.texture }, tS: { value: mask.texture }, uView: { value: view }, uLamp: { value: new THREE.Vector4() }, uRes: { value: new THREE.Vector2(W, H) }, uDir: { value: new THREE.Vector2() }, uLampOn: { value: 0 }, uT: { value: 0 } });

    const scene = new THREE.Scene(), sun = new THREE.DirectionalLight('#a9c3f5', 2.1); sun.position.set(SUN[0] * 5, 2.4, SUN[1] * 5); scene.add(sun, new THREE.HemisphereLight('#5f7fc0', '#0c1430', .75)); const warm = new THREE.PointLight('#ffb765', 0, 9, 1.2); scene.add(warm);
    const team = new THREE.Group(); scene.add(team);
    const dogs = [[TEAM[0], 5.55, -.40], [TEAM[1], 5.40, .42], [TEAM[4], 3.95, -.43], [TEAM[2], 3.85, .40]].map(([look, ahead, side], i) => { const d = new Dog({ ...look, frost: 0 }); d.ahead = ahead; d.side = side; d.ph = [0, .4, .65, .2][i]; team.add(d.group); return d; });
    const sled = makeSled(), driver = makeFigure({ coat: [.22, .065, .03] }); driver.position.set(0, .04, -1.12); sled.add(driver); team.add(sled);
    const ropeM = new THREE.MeshBasicMaterial({ color: '#0f1730' }), rope = new THREE.Mesh(new THREE.BufferGeometry(), ropeM); rope.frustumCulled = false; team.add(rope);
    const walker = makeWalker(); walker.scale.setScalar(BIG); const slot = new THREE.Group(); slot.add(walker); scene.add(slot);
    const treeM = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }), R = rng(21);
    const forest = new THREE.Group(); scene.add(forest);
    [[45.2, 14.4, 7.2], [40.6, 16.0, 5.6], [48.8, 10.6, 5.8], [36.8, 17.4, 4.4], [-6.2, 15.2, 6.2], [-2.0, 16.9, 4.8]].forEach(([x, z, h], i) => { const m = new THREE.Mesh(makeSpruce(60 + i, { green: '#122226', snow: '#9fb6dc' }), treeM); m.position.set(x, 0, z); m.scale.set(h * 1.05, h, h * 1.05); m.rotation.y = R() * 6; forest.add(m); });

    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 60), slant = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 60), lay = (k) => new THREE.Matrix4().set(1, -SUN[0] * k, 0, 0, 0, 1, 0, 0, 0, -SUN[1] * k, 1, 0, 0, 0, 0, 1), shear = lay(REACH), shearHim = lay(2.35);   // his shadow is cut shorter so it still reads as a person
    const throwShadow = (m) => { slant.matrixWorldInverse.copy(cam.matrixWorldInverse).multiply(m); slant.matrixWorld.copy(slant.matrixWorldInverse).invert(); };
    slant.matrixAutoUpdate = slant.matrixWorldAutoUpdate = false;
    const ink = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide });
    const FX = 4.26 * U, FZ = .27 * U, FW = 5.78 * U;                 // full framing of the finished name

    const frame = (t) => {
      const s = along(t), gone = s > LEN - .4, k = easeInOut((t - .75) / 2.35), here = at(s + .55), hw = FW * Math.pow(7.2 / FW, 1 - k), push = 1 - .012 * easeOut((t - 4) / 5);
      // Stay with the team, then let go of it as the whole name comes into view.
      const fx = here[0] + 1.2, fz = here[1] * lerp(.62, .9, smooth(.5, 1.2, t)) + .9, cx = lerp(fx, FX, smooth(0, 1, k)), cz = lerp(fz, FZ, smooth(0, 1, k)); view.set(cx, cz, hw * push, hw * push * H / W);
      cam.left = -view.z; cam.right = view.z; cam.top = view.w; cam.bottom = -view.w; cam.position.set(cx, 30, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      slant.projectionMatrix.copy(cam.projectionMatrix); slant.projectionMatrixInverse.copy(cam.projectionMatrixInverse);

      // team
      const M = 1 / U, SC = 1; team.visible = !gone; const rp = [];
      if (!gone) { const stride = t * 2.7;
        for (const d of dogs) { const q = s + d.ahead * M, [x, z] = at(q), a = heading(q); running(d, stride + d.ph, { amt: .95, pull: .4 }); d.group.position.set(x + Math.cos(a) * d.side, 0, z - Math.sin(a) * d.side); d.group.rotation.y = a; }
        const [x, z] = at(s), a = heading(s, .16); sled.position.set(x, 0, z); sled.rotation.y = a; for (const q of [1.3, 2.4, 3.6, 5.0, 5.9]) { const [u, w] = at(s + q * M); rp.push(new THREE.Vector3(u, .35, w)); } rope.geometry.dispose(); rope.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rp), 24, .018, 4); }
      const [lx, lz] = at(s + 0), la = heading(s + .3, .2); shade.u.uLamp.value.set(lx + Math.sin(la) * .2, lz + Math.cos(la) * .2, Math.sin(la), Math.cos(la)); const on = gone ? 0 : 1; shade.u.uLampOn.value = on; warm.position.set(lx, 1.9, lz); warm.intensity = on * 2.6;
      track.material.uniforms.uHead.value = (s * U); track.material.uniforms.uPaws.value = s * U + 6.0;

      // walker: slides in shadow first
      const w = clamp((t - 4.35) / 3.35), step = 1.18, dist = (walkTo - walkFrom) * w, stepN = dist / step, fr = stepN % 1, lurch = (Math.floor(stepN) + smooth(.08, .72, fr)) * step, x = walkFrom + (w < 1 ? lurch : dist), still = smooth(7.62, 8.5, t); slot.visible = t > 4.3;
      slot.position.set(x, 0, walkZ(x)); slot.rotation.y = lerp(1.15, .62, still); walker.pose(w < 1 ? stepN : Math.floor(stepN) + .02, still * Math.sin((t - 7.6) * .9)); walker.rotation.z = .045 * Math.sin((t - 7.6) * .9) * still;
      limp.material.uniforms.uHead.value = Math.max(0, x - walkFrom); limp.visible = t > 4.3;

      const r = stage.renderer, auto = r.autoClear; base.draw(r, hf); r.autoClear = false; r.render(hScene, flat);
      scene.overrideMaterial = ink; r.setRenderTarget(mask); r.setClearColor(0, 1); r.clear(); const him = slot.visible, them = team.visible; slot.visible = false; throwShadow(shear); r.render(scene, slant);
      if (him) { team.visible = forest.visible = false; slot.visible = true; throwShadow(shearHim); r.clearDepth(); r.render(scene, slant); forest.visible = true; team.visible = them; } scene.overrideMaterial = null;
      shade.u.uT.value = t; r.setRenderTarget(rt); r.clear(); shade.draw(r, rt); r.clearDepth(); r.render(scene, cam); r.autoClear = auto;
      stage.show(rt, { levels: 30, exposure: 1.35, fade: smooth(0, .30, t) });
    };
    return { frame, dispose() { disposeScene(scene); disposeScene(hScene); for (const q of [rt, hf, mask]) q.dispose(); } };
  },
};
