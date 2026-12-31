// Draws the 3D scene small, limits it to a 20-colour palette with ordered dithering, then scales
// it up with crisp pixel edges. That is the late-90s console look.
import * as THREE from './vendor/three.module.min.js';
import { clamp, GLSL_SAFE } from './noise.js';

// Every hand-written shader gets the safe smoothstep.
THREE.ShaderMaterial.prototype.onBeforeCompile = function (s) { s.vertexShader = GLSL_SAFE + s.vertexShader; s.fragmentShader = GLSL_SAFE + s.fragmentShader; };

export const PALETTE = ['#05070f', '#0b0f1b', '#131a29', '#1e2739', '#2d384b', '#46505f', '#6b727c',   // night
  '#1c1714', '#392f29', '#5d4e43', '#857463', '#b4a48c', '#ddd0b6', '#fef8e8',                       // lamplight
  '#5a2314', '#a63d1e', '#e4572e',                                                                 // harness, rust coat
  '#a9d653', '#eef08a', '#5aa6cf'];                                                                // eyes
const rgb = (hex) => { const c = parseInt(hex.slice(1), 16); return new THREE.Vector3((c >> 16) / 255, (c >> 8 & 255) / 255, (c & 255) / 255); };

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const GRADE = /* glsl */`uniform sampler2D tIn; uniform vec3 uPal[20]; uniform float uDissolve, uFade; varying vec2 vUv;
float bayer(ivec2 p){ int m[16] = int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[(p.y & 3) * 4 + (p.x & 3)]) + .5) / 16.; }
void main(){ ivec2 p = ivec2(gl_FragCoord.xy); vec3 c = pow(1. - exp(-max(texelFetch(tIn, p, 0).rgb, 0.)), vec3(1. / 2.2)) * uFade, o = c; float d = bayer(p), best = 9.;
  vec3 q = c + (d - .5) * .105; for (int i = 0; i < 20; i++) { vec3 e = (q - uPal[i]) * vec3(.75, 1., .6); float k = dot(e, e); if (k < best) { best = k; o = uPal[i]; } }
  float a = uDissolve > 0. ? step(d, smoothstep(0., uDissolve, vUv.y) * 1.02) : 1.; gl_FragColor = vec4(o * a, a); }`;       // the bottom edge crumbles into the page
const SCALE = /* glsl */`uniform sampler2D tIn; uniform vec2 uRes, uOut; varying vec2 vUv;
void main(){ vec2 k = max(uOut / uRes, 1.), t = vUv * uRes, i = floor(t), s = fract(t) - .5, r = .5 - .5 / k; gl_FragColor = texture2D(tIn, (i + (s - clamp(s, -r, r)) * k + .5) / uRes); }`;

class Pass {
  constructor(fragmentShader, uniforms) { this.u = uniforms; this.scene = new THREE.Scene(); this.camera = new THREE.Camera(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending })); q.frustumCulled = false; this.scene.add(q); }
  draw(r, target) { r.setRenderTarget(target); r.render(this.scene, this.camera); }
}

export class Stage {
  // dissolve: how much of the height fades into the page at the bottom. cols: fixed picture width in pixels.
  constructor(canvas, { quality = 1, dissolve = 0, cols = 0 } = {}) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.setClearColor(0, 0);
    this.quality = quality; this.cols = cols;
    this.grade = new Pass(GRADE, { tIn: { value: null }, uPal: { value: PALETTE.map(rgb) }, uDissolve: { value: dissolve }, uFade: { value: 1 } });
    this.scale = new Pass(SCALE, { tIn: { value: null }, uRes: { value: new THREE.Vector2() }, uOut: { value: new THREE.Vector2() } });
  }
  size(cssW, cssH, ratio = 1) {
    const w = this.cols || Math.round(clamp(cssW * .5, 480, 800) / 4) * 4, h = Math.round(w * cssH / cssW), W = Math.min(2560, Math.round(cssW * ratio));
    if (this.w !== w || this.h !== h) {
      this.full?.dispose(); this.small?.dispose(); const o = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
      this.full = new THREE.WebGLRenderTarget(w, h, { ...o, samples: this.quality ? 4 : 2, type: THREE.HalfFloatType }); this.small = new THREE.WebGLRenderTarget(w, h, { ...o, depthBuffer: false }); this.w = w; this.h = h;
    }
    this.renderer.setSize(W, Math.round(W * cssH / cssW), false);
  }
  draw(scene, camera, fade = 1) {
    const r = this.renderer; r.setRenderTarget(this.full); r.render(scene, camera);
    this.grade.u.tIn.value = this.full.texture; this.grade.u.uFade.value = fade; this.grade.draw(r, this.small);
    this.scale.u.tIn.value = this.small.texture; this.scale.u.uRes.value.set(this.w, this.h); r.getDrawingBufferSize(this.scale.u.uOut.value); this.scale.draw(r, null);
  }
}
