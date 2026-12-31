// A sled dog: coat, bones and posture. The shape itself comes from shapes.js.
import * as THREE from './vendor/three.module.min.js';
import { BONES, REST, EYE } from './shapes.js';
import { clamp, GLSL_NOISE } from './noise.js';

const C = (hex) => new THREE.Color(hex), HEAD_SCALE = 1.17;

// Markings are painted by position on the body, so they stay crisp at any size.
const COAT = GLSL_NOISE + /* glsl */`
uniform vec3 uDark, uMid, uLight, uHarness, uSkin; uniform vec4 uMark; uniform float uFrost, uTorn;   // uMark: saddle height, face mask, patchiness, seed
float seg2(vec2 p, vec2 a, vec2 b){ vec2 q = p-a, d = b-a; return length(q - d*clamp(dot(q,d)/dot(d,d), 0., 1.)); }
float brow(float u){ return u<.012 ? mix(.836,.866,u/.012) : u<.028 ? mix(.866,.8985,(u-.012)/.016) : u<.048 ? mix(.8985,.884,(u-.028)/.020) : u<.064 ? mix(.884,.852,(u-.048)/.016) : mix(.852,.812,clamp((u-.064)/.02,0.,1.)); }
vec3 coat(vec3 b, vec3 n, float part, float tuft, float rnd){
  vec3 q = b + uMark.w * vec3(3.1, 1.7, 2.3); float streak = fbm(q * vec3(60., 20., 34.)) - .44, blot = fbm(q * vec3(10., 9., 7.)) - .44, u = abs(b.x), w; vec3 c;
  if (part < .5) {                                   // body, neck, legs
    float back = b.y - (uMark.x + .02 * sin(b.z * 11. + uMark.w)), nape = dot(b - vec3(0., .655, .315), vec3(0., .76, -.65)) + .035, d = mix(back, nape, smoothstep(.60, .70, b.y) * smoothstep(.14, .24, b.z));
    d = max(d, .035 - abs(length((b - vec3(b.x, .47, -.24)).yz) - .02) * .9 - (1. - uMark.z) * .1);
    w = max(smoothstep(.040, -.040, d + streak * .11 + blot * .16 * uMark.z), smoothstep(.40, .33, b.y + streak * .05));
  } else if (part < 1.5) {                           // face
    float side = smoothstep(.47, .43, b.z), edge = mix(brow(u) + (1. - uMark.y) * .05, .815, side); w = smoothstep(.0065, -.0065, b.y - edge + streak * .020 + blot * .012) * (1. - side * smoothstep(.80, .83, b.y));
    w *= 1. - .75 * smoothstep(.0125, .0075, u + streak * .008) * smoothstep(.819, .830, b.y) * smoothstep(.632, .60, b.z) * step(.5, uMark.y);
  } else if (part < 2.5) w = max(smoothstep(-.385, -.335, b.z + streak * .05) * step(.8, b.y), smoothstep(-.43, -.39, b.z + streak * .05 + blot * .03) * smoothstep(.86, .80, b.y + streak * .06));   // tail
  else if (part < 3.5) w = 1.;                       // jaw
  else { float hw = mix(.025, .002, clamp((b.y - .880) / .098, 0., 1.)); w = smoothstep(.431, .436, b.z) * smoothstep(hw, hw * .55, abs(u - (.050 + (b.y - .888) * .255))) * .82; }                      // ears
  c = w < .5 ? mix(uDark, uMid, w * 2.) : mix(uMid, uLight, w * 2. - 1.); if (part > 3.5) c = mix(c, uSkin, w * .45);
  c *= .86 + streak * .75 + (rnd - .5) * .22 + tuft * .14;
  if (part > .5 && part < 1.5) {
    vec2 e = vec2(u - .0365, b.y - .8545); e.y -= e.x * .28; c = mix(c, uDark * .16, smoothstep(.0175, .0140, length(e * vec2(1., 1.45))) * step(.47, b.z));                                               // eye rim
    c = mix(c, vec3(.018, .016, .018) + .07 * smoothstep(.5, .9, n.y), smoothstep(.0205, .0175, length((b - vec3(b.x*.2, .8275, .6455)) * vec3(.95, 1., .8))) * step(tuft, .001));                          // nose
    c = mix(c, uDark * .2, smoothstep(.0035, .001, abs(b.y - (.7985 + max(0., .6 - b.z) * .05))) * smoothstep(.50, .53, b.z) * .8);                                                                       // lips
  }
  if (part > 2.5 && part < 3.5) c = mix(c, uDark * .15, smoothstep(.788, .794, b.y));
  if (part < .5) {                                   // harness webbing
    float s = 1.; if (b.z > .14 && b.y > .50) s = abs(dot(b - vec3(0., .652, .292), vec3(0., .60, .80)));
    if (u > .045) s = min(s, min(seg2(b.zy, vec2(.24, .615), vec2(.02, .575)), seg2(b.zy, vec2(.02, .575), vec2(-.34, .615))));
    if (b.y > .40 && b.y < .70) s = min(s, abs(b.z - .055 - (b.y - .575) * .25)); if (b.y > .60 && b.z < .2) s = min(s, abs(u - .012 - .05 * abs(sin((b.z - .2) * 5.8)))); if (b.z > .12 && b.y < .60) s = min(s, u);
    float strap = smoothstep(.0135, .0105, s); c = mix(c, c * .35, (smoothstep(.0175, .0135, s) - strap) * .8); c = mix(c, uHarness * (.82 + .3 * streak), strap);
  }
  return mix(c, vec3(.80, .86, .95), smoothstep(.35, .95, n.y) * smoothstep(.52, .66, fbm(b * 46. + uMark.w) + uFrost * .42 - .22));                                                                      // settled snow
}`;

function coatMaterial(o) {
  const u = { uDark: { value: C(o.dark) }, uMid: { value: C(o.mid) }, uLight: { value: C(o.light) }, uHarness: { value: C('#e4572e') }, uSkin: { value: C('#8d5a55') }, uMark: { value: new THREE.Vector4(o.saddle, o.mask, o.patch, o.seed) }, uFrost: { value: .55 }, uTorn: { value: o.torn ? 1 : 0 } };
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFur; varying vec3 vBind, vBindN, vFur;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBind = position; vBindN = normal; vFur = aFur;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBind, vBindN, vFur;\n${COAT}`).replace('#include <color_fragment>', `
      if (uTorn > .5 && vFur.x > 3.5 && vBind.x > 0. && (vBind.x > .064 + abs(vBind.y - .940) * .95 || vBind.y > .966 + (vBind.x - .066) * 1.4)) discard;   // the lead dog's bitten ear
      diffuseColor.rgb = coat(vBind, normalize(vBindN), vFur.x, vFur.y, vFur.z);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');                                          // fur leaves take the skin's normal on both sides
  };
  return m;
}

const eyeGeo = new THREE.SphereGeometry(.0132, 16, 12);
const eyeMaterial = (color) => new THREE.ShaderMaterial({ uniforms: { uIris: { value: C(color) }, uLit: { value: 1 } }, vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform vec3 uIris; uniform float uLit; varying vec3 vP; void main(){ vec3 p = normalize(vP); float r = length(p.xy) + step(p.z, 0.) * 2.; vec3 c = mix(uIris * (1.15 - r * .7), vec3(.01), smoothstep(.62, .74, r)); c = mix(vec3(.006), c, smoothstep(.27, .33, r)); gl_FragColor = vec4(mix(c, vec3(1.), smoothstep(.17, .11, length(p.xy - vec2(.28, .34)))) * uLit, 1.); }` });
const tongueGeo = (() => { const g = new THREE.BoxGeometry(.026, .0055, .085, 6, 1, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i) + .0425; const t = z / .085, a = Math.max(0, t - .42) * 2.1, r = .034; x *= 1 - Math.pow(Math.max(0, t - .72) / .28, 2) * .62; y += Math.abs(x) * .22 * (1 - t * .5); if (a) { y += -r * (1 - Math.cos(a)) - Math.sin(a) * .004; z = .0357 + r * Math.sin(a); } p.setXYZ(i, x, y, z); }
  g.computeVertexNormals(); return g; })();

export class Dog {
  constructor(look, geometry) {
    this.look = look; this.group = new THREE.Group(); this.b = {};
    for (const [name, parent, p] of BONES) { const b = this.b[name] = new THREE.Bone(), q = parent ? REST[parent] : [0, 0, 0]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); b.userData.rest = b.position.clone(); (parent ? this.b[parent] : this.group).add(b); }
    const m = this.mesh = new THREE.SkinnedMesh(geometry, coatMaterial(look)); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); this.group.updateMatrixWorld(true); m.bind(new THREE.Skeleton(Object.values(this.b)));
    for (const n of ['neck2', 'head']) this.b[n].userData.rest.multiplyScalar(.78);                                                                       // a thick, short neck
    this.eyes = [1, -1].map((s) => { const e = new THREE.Mesh(eyeGeo, eyeMaterial((s > 0 ? look.eyeL : look.eyeR) ?? look.eye)), h = REST.head, { p, n } = EYE; e.position.set(s * (p[0] - n[0] * .0075), p[1] - n[1] * .0075 - h[1], p[2] - n[2] * .0075 - h[2]); e.rotation.order = 'YXZ'; e.rotation.set(-n[1] * .3, s * n[0] * .75, s * .26); this.b.head.add(e); return e; });
    this.tongue = new THREE.Mesh(tongueGeo, new THREE.MeshLambertMaterial({ color: '#d4606c', emissive: '#3a0f14' })); const j = REST.jaw; this.tongue.position.set(.004 - j[0], .8065 - j[1], .557 - j[2]); this.b.jaw.add(this.tongue); this.group.scale.setScalar(look.size);
  }
  // Four feet planted, chest breathing. feet = how far each paw is off square, front to back.
  stand({ breathe = 0, neck = 0, feet = {} } = {}) {
    for (const b of Object.values(this.b)) { b.position.copy(b.userData.rest); b.rotation.set(0, 0, 0); b.scale.setScalar(1); }
    this.b.head.scale.setScalar(HEAD_SCALE); this.b.chest.scale.set(1 + breathe * .025, 1 + breathe * .018, 1); this.b.neck.rotation.x = .20 + neck; this.group.updateMatrixWorld(true);
    for (const leg of ['fl', 'fr', 'hl', 'hr']) this.plant(leg, (leg[0] === 'f' ? .238 : -.322) + (feet[leg] ?? 0));
  }
  blink(k) { for (const e of this.eyes) e.scale.set(1.08, .84 * Math.max(.05, 1 - k), 1); }
  mouth(k, tongue = 0) { this.b.jaw.rotation.x = k * .42; this.tongue.visible = tongue > .02; this.tongue.scale.z = .35 + tongue * .65; }
  head(yaw, pitch, roll) { this.b.neck2.rotation.set(pitch * .35, yaw * .4, 0); this.b.head.rotation.set(-this.b.neck.rotation.x + pitch * .65, yaw * .6, roll); }
  ears(l, r) { this.b.earL.rotation.set(l, 0, this.look.torn ? -.14 : -.04); this.b.earR.rotation.set(r, 0, .04); }
  tail(curl, wag) { for (const n of ['tail1', 'tail2', 'tail3', 'tail4']) this.b[n].rotation.set(curl, 0, wag); }
  // Bend a leg so its pad lands at z on the ground.
  plant(leg, z) {
    const up = this.b[leg + 'U'], lo = this.b[leg + 'L'], foot = this.b[leg + 'P'], [a, b, c] = ['U', 'L', 'P'].map((s) => REST[leg + s]), hind = leg[0] === 'h', wrap = (q) => Math.atan2(Math.sin(q), Math.cos(q));
    const inv = new THREE.Matrix4().copy(up.parent.matrixWorld).invert().multiply(this.group.matrixWorld), T = new THREE.Vector3(c[0], c[1], z + c[2] - (hind ? -.322 : .238)).applyMatrix4(inv).sub(up.position);
    const l1 = Math.hypot(b[1] - a[1], b[2] - a[2]), l2 = Math.hypot(c[1] - b[1], c[2] - b[2]), D = clamp(Math.hypot(T.y, T.z), Math.abs(l1 - l2) + .01, (l1 + l2) * .999), k = D / Math.hypot(T.y, T.z);
    const q1 = Math.atan2(T.z, T.y) + Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)) * (hind ? -1 : 1), q2 = Math.atan2(T.z * k - Math.sin(q1) * l1, T.y * k - Math.cos(q1) * l1);
    const r1 = wrap(q1 - Math.atan2(b[2] - a[2], b[1] - a[1])), r2 = wrap(q2 - Math.atan2(c[2] - b[2], c[1] - b[1])); up.rotation.x = r1; lo.rotation.x = wrap(r2 - r1); foot.rotation.x = -r2;
  }
}

// A real team is a mixed bag. The lead has odd eyes and a bite out of one ear.
export const TEAM = {
  lead: { dark: '#15171c', mid: '#565a63', light: '#d9d5ca', saddle: .50, mask: 1, patch: .55, seed: 2.3, eyeL: '#8fd0f0', eyeR: '#c98a35', torn: true, size: 1.04 },
  rust: { dark: '#6e3a1f', mid: '#b98357', light: '#efe6d6', saddle: .535, mask: 1, patch: .25, seed: 5.1, eye: '#b57a2c', size: .97 },
  grey: { dark: '#4a525e', mid: '#8f98a3', light: '#ebeae4', saddle: .545, mask: 1, patch: .2, seed: 8.7, eye: '#8fd0f0', size: 1 },
  cream: { dark: '#b7a78c', mid: '#d6cab4', light: '#efeadd', saddle: .57, mask: .4, patch: .5, seed: 1.4, eye: '#7a5526', size: .95 },
  black: { dark: '#0b0c0f', mid: '#1a1b20', light: '#4a4541', saddle: .42, mask: .15, patch: .3, seed: 4.2, eye: '#c98a35', size: 1.05 },
  pied: { dark: '#2c241f', mid: '#a59a8c', light: '#efece3', saddle: .60, mask: .8, patch: 1, seed: 9.3, eye: '#7a5526', size: 1.02 },
};
