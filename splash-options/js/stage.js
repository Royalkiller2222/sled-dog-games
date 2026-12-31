// Plays a splash on a canvas. Every splash is a pure function of time, so it can be
// replayed, paused, scrubbed, or exported frame by frame for the game's startup video.
import * as THREE from './three.js';
import { GLSL_SAFE } from './noise.js';

// Every hand-written shader gets the safe smoothstep.
THREE.ShaderMaterial.prototype.onBeforeCompile = function (s) { s.vertexShader = GLSL_SAFE + s.vertexShader; s.fragmentShader = GLSL_SAFE + s.fragmentShader; };

const QUAD_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

// Limits the picture to a small palette with ordered dithering, like a late-90s console.
const GRADE_FS = /* glsl */`
uniform sampler2D tIn; uniform vec3 uPal[20]; uniform int uN; uniform float uDither, uLevels, uExposure, uFade, uRaw; uniform vec3 uFlash; uniform float uFlashAmt;
varying vec2 vUv;
float bayer(ivec2 p){ int x = p.x & 3, y = p.y & 3, m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[y*4+x]) + .5) / 16.; }
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(tIn, p, 0).rgb;
  if (uRaw > .5) { gl_FragColor = vec4(c * uFade, 1.); return; }   // already finished colour
  c = 1. - exp(-max(c, 0.) * uExposure);
  c = pow(c, vec3(1. / 2.2)) * uFade;
  c = mix(c, uFlash, uFlashAmt);
  float d = bayer(p) - .5;
  if (uN > 0) {
    vec3 q = c + d * uDither; float best = 9.; vec3 o = c;
    for (int i = 0; i < 20; i++) { if (i >= uN) break; vec3 e = (q - uPal[i]) * vec3(.75, 1., .6); float k = dot(e, e); if (k < best) { best = k; o = uPal[i]; } }
    c = o;
  } else if (uLevels > 0.) c = floor(c * uLevels + d + .5) / uLevels;
  gl_FragColor = vec4(c, 1.);
}`;

// Scales up with crisp pixel edges at any size.
const SCALE_FS = /* glsl */`
uniform sampler2D tIn; uniform vec2 uRes, uOut; varying vec2 vUv;
void main(){
  vec2 k = max(uOut / uRes, 1.), t = vUv * uRes, i = floor(t), s = fract(t) - .5, r = .5 - .5 / k;
  gl_FragColor = texture2D(tIn, (i + (s - clamp(s, -r, r)) * k + .5) / uRes);
}`;

export class Pass {
  constructor(fragmentShader, uniforms = {}, extra = {}) {
    this.material = new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.u = this.material.uniforms; this.scene = new THREE.Scene(); this.camera = new THREE.Camera();
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material); q.frustumCulled = false; this.scene.add(q);
  }
  draw(renderer, target = null) { renderer.setRenderTarget(target); renderer.render(this.scene, this.camera); }
}

const srgb = (hex) => { const c = parseInt(hex.slice(1), 16); return new THREE.Vector3((c >> 16) / 255, (c >> 8 & 255) / 255, (c & 255) / 255); };

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // colour is handled in the grade pass
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.grade = new Pass(GRADE_FS, { tIn: { value: null }, uPal: { value: Array.from({ length: 20 }, () => new THREE.Vector3()) }, uN: { value: 0 }, uDither: { value: .1 }, uLevels: { value: 0 }, uExposure: { value: 1 }, uFade: { value: 1 }, uRaw: { value: 0 }, uFlash: { value: new THREE.Vector3(1, 1, 1) }, uFlashAmt: { value: 0 } });
    this.scale = new Pass(SCALE_FS, { tIn: { value: null }, uRes: { value: new THREE.Vector2() }, uOut: { value: new THREE.Vector2() } });
  }
  // Picture size the splash draws at. The canvas itself can be any size.
  target(w, h, { samples = 4, type = THREE.HalfFloatType, depth = true } = {}) {
    return new THREE.WebGLRenderTarget(w, h, { samples: (this.quality ?? 1) < 1 ? Math.min(2, samples) : samples, type, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  }
  fit(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) this.renderer.setSize(w, h, false); }
  // Grade a finished picture and put it on screen.
  show(rt, { palette, dither = .1, levels = 0, exposure = 1, fade = 1, flash = 0, raw = false } = {}) {
    const g = this.grade.u, { width: w, height: h } = rt;
    if (!this.small || this.small.width !== w || this.small.height !== h) { this.small?.dispose(); this.small = this.target(w, h, { samples: 0, type: THREE.UnsignedByteType, depth: false }); }
    g.tIn.value = rt.texture; g.uN.value = palette ? palette.length : 0; palette?.forEach((c, i) => g.uPal.value[i].copy(srgb(c)));
    g.uDither.value = dither; g.uLevels.value = levels; g.uExposure.value = exposure; g.uFade.value = fade; g.uRaw.value = raw ? 1 : 0; g.uFlashAmt.value = flash;
    this.grade.draw(this.renderer, this.small);
    this.scale.u.tIn.value = this.small.texture; this.scale.u.uRes.value.set(w, h); this.scale.u.uOut.value.set(this.canvas.width, this.canvas.height);
    this.scale.draw(this.renderer, null);
  }
  dispose() { this.renderer.dispose(); this.renderer.forceContextLoss?.(); }
}

export function disposeScene(scene) {
  scene.traverse((o) => { if (o.geometry && !o.isSkinnedMesh) o.geometry.dispose(); for (const m of [].concat(o.material ?? [])) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m.dispose(); } });
}
