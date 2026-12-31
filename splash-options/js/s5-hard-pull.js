// 5. Hard pull
// Two inks on rough paper. The dogs tear across, the rope snaps tight and stops them cold.
// They dig in, the load gives, the name comes in letter by letter, and then it all stops dead.
// Drawn on twos, like a hand-printed flipbook.
import * as THREE from './three.js';
import { Dog, TEAM, running, sitting } from './dog.js';
import { word, outline } from './letters.js';
import { Pass, disposeScene } from './stage.js';
import { rng, hash, clamp, lerp, smooth, easeOut, easeIn, wob, spring, GLSL_NOISE } from './noise.js';

const FPS = 12, T = { snap: 8 / 12, give: 13 / 12, slam: 27 / 12 };
// Picture space: 16 wide, 9 tall, origin bottom left. The ground line sits at y = GY.
const GY = 3.02, SCALE = .0260, WORD = word('SLED DOG', { seed: 3, gap: 8, space: 30 }), TAIL = word('GAMES', { seed: 8, gap: 9 });
const REST = 1.86;                                                   // where the S comes to rest

// Reads flat greys from the 3D pass and turns them into ink: solid blacks, cut highlights, red plate.
const PRINT_FS = `${GLSL_NOISE}
uniform sampler2D tDog, tType; uniform vec2 uRes; uniform float uF, uShake; varying vec2 vUv;
float cut(vec2 p, float a, float f, float len, float seed, float amt){ vec2 d = vec2(cos(a), sin(a)); vec2 q = vec2(dot(p, d), dot(p, vec2(-d.y, d.x))); q.y += (vnoise(vec2(q.x * .8, seed)) - .5) * .16; float r = floor(q.y * f), v = abs(fract(q.y * f) - .5), x = q.x / len + h11(r * 3.7 + seed) * 9., i = floor(x), u = fract(x);
  float on = step(1. - amt, h21(vec2(i, r) + seed)), w = pow(max(0., sin(u * 3.1416)), .7) * (.10 + .26 * h21(vec2(r, i) + seed * 2.)) * (.75 + .5 * vnoise(vec2(q.x * 5., r))); return on * step(v, w); }
void main(){ vec2 px = 1. / uRes, p = vUv * vec2(16., 9.); vec2 j = vec2(h11(uF + 1.), h11(uF + 2.)) * 20.;
  vec2 rough = (vec2(vnoise(p * 9. + j), vnoise(p * 9. + 40. + j)) - .5) * .050 + (vec2(vnoise(p * 28. + j), vnoise(p * 28. + 80. + j)) - .5) * .016;   // the knife wanders
  vec2 uv = vUv + rough / vec2(16., 9.);
  vec4 g = texture2D(tDog, uv), t = texture2D(tType, uv), t2 = texture2D(tType, uv + vec2(.0020, -.0016));                                            // red plate printed slightly off
  float grain = fbm(p * 5.5), speck = vnoise(p * 46.), fibre = vnoise(vec2(p.x * 3. + p.y, p.y * 60.) + 9.);
  vec3 paper = vec3(.925, .885, .800) * (.955 + .07 * fibre + .03 * grain), red = vec3(.865, .270, .120), ink = vec3(.082, .072, .078);
  float ground = ${GY.toFixed(3)} + (vnoise(vec2(p.x * 1.1, 1.)) - .5) * .13 + (vnoise(vec2(p.x * 6., 2.)) - .5) * .035;
  // red sky, with long gouges left where the block was cleared
  float sky = step(ground, p.y + rough.y); vec2 pr = p + rough * .6; float g1 = max(cut(pr, .035, 1.7, 2.6, 3., .17 + .22 * smoothstep(5.5, 9., p.y)), cut(pr, .05, 3.1, 1.1, 8., .07)); float edge = smoothstep(.0, .10, min(min(p.x, 16. - p.x), min(9. - p.y, p.y)) - .16 - (vnoise(p * 3.) - .5) * .16);
  float R = sky * (1. - g1) * edge; R = step(.5, R) * smoothstep(.08, .22, speck + grain * .62 + .02);
  vec3 c = mix(paper, red, R);
  // snow: bare paper with a few cut lines
  float clear = smoothstep(.0, .5, length(max(abs(p - vec2(12.4, 1.75)) - vec2(4.2, 1.15), 0.)));   // leave room for the small word
  float s1 = max(cut(pr, -.03, 2.4, 2.2, 11., .30), cut(pr, -.02, 4.6, .9, 17., .10)) * (1. - sky) * step(.5, edge) * step(.5, clear); c = mix(c, ink, s1 * .92);
  // type: t.r face, t.g deep side, t.b dust and rope
  float face = step(.5, t2.r), side = step(.5, t.g), blk = step(.5, t.b);
  c = mix(c, ink, side * smoothstep(.06, .20, speck + grain * .5)); vec3 bone = paper * 1.035; c = mix(c, bone, face);
  c = mix(c, ink, blk);
  // dogs: g.r light, g.g harness, g.a coverage
  float cov = step(.5, g.a), li = g.r + (vnoise(p * 7. + j) - .5) * .22 + (vnoise(p * 21. + j) - .5) * .20; float hi = step(.56, li); float rim = step(.5, texture2D(tDog, uv + vec2(-.0016, .0030)).a) * step(.5, texture2D(tDog, uv + vec2(.0018, .0)).a);
  vec3 d = mix(ink, bone, hi * rim); d = mix(d, red, step(.5, g.g)); c = mix(c, d, cov); 
  float dark = max(max(side, blk), cov * (1. - hi)); c += (speck - .5) * .10 * dark + .05 * dark * step(.80, vnoise(p * 60.));                                 // salty black
  gl_FragColor = vec4(c, 1.); }`;

export default {
  id: 'hard-pull', name: 'Hard pull', size: [1280, 720], hold: 3.6, still: 4.4,
  create(stage) {
    const [W, H] = this.size, dogRT = stage.target(W, H, { samples: 4 }), out = stage.target(W, H, { samples: 0, depth: false });
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 16, 9, 0, -20, 20); cam.position.set(0, 0, 5);
    // Dogs run left, seen side-on, and are lit hard from the front and above so shapes stay simple.
    const inkCoat = (look) => { const d = new Dog(look), m = d.material, base = m.onBeforeCompile; m.onBeforeCompile = (s) => { base(s); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
        float strapped = step(.30, diffuseColor.r - diffuseColor.b * 1.6) * step(vFur.x, .5); float tone = dot(diffuseColor.rgb, vec3(.33)); vec3 nn = normalize(normal);
        float shade = smoothstep(-.35, .75, dot(nn, normalize(vec3(-.35, .85, .45)))); float v = tone * (.35 + .95 * shade) + .10 * smoothstep(.55, .95, nn.y) ;
        gl_FragColor = vec4(pow(v, .70), strapped, 0., 1.);`); }; return d; };
    const pack = [[0, 0, 0], [3, .30, 1], [2, .62, 2]].map(([n, ph, k]) => { const look = { ...TEAM[n], harness: '#ff3000', patch: .2, frost: 0 }; const d = inkCoat(look); d.group.rotation.y = -Math.PI / 2; d.ph = ph; d.k = k; for (const e of d.eyes) e.material = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 vP; void main(){ float r = length(normalize(vP).xy); gl_FragColor = vec4(vec3(step(.42, r) * .95 * step(r, .86)), 1.) * vec4(1., 0., 0., 1.); }' }); d.tongue.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 1, 0) }); scene.add(d.group); return d; });

    // Letters, rope and dust are drawn flat into three separate plates.
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: false }), tex = new THREE.CanvasTexture(cv); tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter; const K = W / 16, Y = (y) => H - y * K;
    const print = new Pass(PRINT_FS, { tDog: { value: dogRT.texture }, tType: { value: tex }, uRes: { value: new THREE.Vector2(W, H) }, uF: { value: 0 }, uShake: { value: 0 } });

    const poly = (pts) => { x.beginPath(); for (const cut of pts) { cut.forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](a * K, Y(b))); x.closePath(); } };
    // One heavy letter block: a deep side, then the face.
    const block = (l, ox, oy, k, rot, squash, deep) => { const c = Math.cos(rot), s = Math.sin(rot), cx = l.x + l.w / 2, f = outline(l).map((cut) => cut.map(([a, b]) => { const u = (a - cx) * k, v = b * k * squash; return [ox + cx * k + u * c - v * s, oy + u * s + v * c]; }));
      x.fillStyle = '#0f0'; const n = deep ? 8 : 0; for (let i = n; i > 0; i--) { const q = deep * i / n; poly(f.map((cut) => cut.map(([a, b]) => [a + q, b - q * .62]))); x.fill('evenodd'); }
      return f; };
    // How far the letters still have to come: nothing until the load gives, one jerk, then a run.
    const FAR = 15.4, HALT = 5.5, travel = (t) => { const a = clamp((t - T.give) / (T.slam - T.give)); return FAR * (1 - (a < .14 ? .05 * smooth(0, .09, a) : .05 + .95 * Math.pow((a - .14) / .86, 1.25))); };
    // The last dog on the line. The other two run ahead of it.
    const wheelDog = (t) => { if (t < T.snap) return lerp(20.6, HALT, t / T.snap); const b = t - T.snap; return HALT - FAR + travel(t) + (t < T.give ? .55 * Math.exp(-b * 9) + .05 * Math.sin(b * 70) : 0); };

    let drawn = '';
    const frame = (time) => {
      const f = Math.floor(time * FPS + 1e-4), key = `${f} ${stage.canvas.width}`; if (key === drawn) return; drawn = key;   // nothing new until the next drawing
      const t = f / FPS, a = t - T.slam, off = travel(t), stop = a >= 0, kick = stop ? Math.exp(-a * 7) : 0;
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
      const shy = kick * .16 * (f % 2 ? 1 : -1); x.setTransform(1, 0, 0, 1, 0, shy * K);

      // letters bunch up when the front one stops: each knocks into the next
      const faces = [], tops = [], base = GY - .10, moving = !stop && t >= T.give;
      WORD.forEach((l, i) => { const late = i * .055, b = a - late, bunch = b > 0 ? 0 : 0, sway = moving ? .030 * Math.sin(f * 2.1 + i * 1.9) : 0; const lean = stop ? -.19 * Math.exp(-Math.max(0, b) * 6.5) * Math.cos(Math.max(0, b) * 15) * (b > -.02 ? 1 : .3) : (moving ? .055 : 0) + sway; const hop = moving ? Math.abs(Math.sin(f * 1.7 + i * 2.3)) * .10 : (b > 0 ? Math.abs(Math.sin(b * 15)) * .30 * Math.exp(-b * 7.5) : 0);
        const gapPull = moving ? i * .10 : i * .10 * Math.exp(-Math.max(0, a) * 16); const ox = REST + off + gapPull + bunch; if (ox + l.x * SCALE > 17 || ox + (l.x + l.w) * SCALE < -1) return; faces.push(block(l, ox, base + hop, SCALE * 1.0, lean, 1 - (b > 0 ? .10 * Math.exp(-b * 10) * Math.cos(b * 20) : 0), .26)); tops.push(ox + l.x * SCALE); });
      // GAMES rides up on top and is thrown off by the stop
      const gk = SCALE * .60, gx = REST + (WORD.width - TAIL.width * .60) * SCALE + off, small = []; TAIL.forEach((l, i) => { const b = a - .06 - i * .035, fall = clamp(b / .30); const sit = base + 100 * SCALE + .04, land = GY - 2.18; const ox = lerp(gx, gx, fall), y = b <= 0 ? sit + (moving ? Math.abs(Math.sin(f * 1.9 + i * 1.4)) * .10 : 0) : fall < 1 ? sit + .75 * Math.sin(fall * Math.PI * .62) - (sit - land) * fall * fall : land + Math.abs(Math.sin((b - .30) * 16)) * .16 * Math.exp(-(b - .30) * 8); if (ox + l.x * gk > 17) return; small.push(block(l, ox, y, gk, b <= 0 ? (moving ? .05 * Math.sin(f * 2.3 + i) : 0) : (1 - fall) * (i % 2 ? .5 : -.4) * Math.sin(fall * 3.1) + .05 * (hash(i + 5) - .5), 1, 0)); });
      x.fillStyle = '#f00'; for (const q of faces) { poly(q); x.fill('evenodd'); }
      x.fillStyle = '#00f'; for (const q of small) { poly(q); x.fill('evenodd'); }

      // dogs
      const tail = wheelDog(t), taut = t >= T.snap, strain = taut && !moving && !stop; pack.forEach((d) => { const { k } = d, run = t * (strain ? 3.6 : 2.55) + d.ph; d.group.scale.setScalar(2.30 * (d.look.size ?? 1)); d.group.visible = true;
        if (!stop) { const jerk = strain ? Math.exp(-(t - T.snap) * 11) : 0; running(d, run, { amt: strain ? .8 : 1, pull: strain ? 1.7 : .9, low: strain ? .09 : .03, headUp: strain ? -.25 : -.05 }); d.b.root.rotation.x -= jerk * .55; d.group.position.set(tail - k * (2.75 - (strain ? .12 : 0)) + jerk * .2 * k, GY - .16 + jerk * .28, 0); if (strain) { d.mouth(.5, .6); d.blink(.7); } else d.blink(0); }
        else { // the rope wins: yanked back into frame, sits down hard, shakes it off
          const b = a, fly = clamp(b / .25), y = Math.sin(fly * Math.PI) * 1.15; d.group.visible = !k; if (k) return; sitting(d, smooth(.10, .25, b), { nod: b > .25 ? .30 * Math.exp(-(b - .25) * 4) * Math.cos((b - .25) * 16) : 0 }); if (b < .15) { running(d, run, { amt: .3, pull: -1.2 }); d.b.root.rotation.x -= .5; }
          d.group.position.set(lerp(-3.4, 1.60, easeOut(fly, 2)), GY - .16 + y, 0);
          const tw = b > .70 && b < 1.08 ? (f % 2 ? .5 : -.5) : 0; d.b.head.rotation.z = tw; d.ears(-.15 + Math.abs(tw) * .4, -.15 - tw * .5, .05); if (b > 1.16) { d.mouth(.55 + .25 * (f % 2), 1); d.b.head.rotation.y = 1.0 * smooth(1.10, 1.3, b); d.b.neck2.rotation.y = .35 * smooth(1.10, 1.3, b); } d.blink(b > .24 && b < 1.08 ? .9 : (f % 34 === 7 ? 1 : 0)); }
      });

      // rope: trailing loose behind the dogs, then a bar-tight line that hums, then loose again
      const rx = tail + .95, ry = GY + 1.32, hx = REST + off + .18, hy = GY + 1.05; x.strokeStyle = '#00f'; x.lineWidth = .105 * K; x.lineCap = x.lineJoin = 'round'; x.beginPath();
      if (!stop) { const hum = taut ? Math.exp(-(t - T.snap) * 6) * .34 : 0, end = taut ? hx : rx + 17; for (let i = 0; i <= 90; i++) { const u = i / 90, px = lerp(rx, end, u), d = px - rx; const py = taut ? lerp(ry, hy, u) + hum * Math.sin(u * Math.PI * 5) * (f % 2 ? 1 : -1) : ry - 1.0 * smooth(0, 2.2, d) + (.34 * Math.sin(px * 1.15 + f * .9) + .13 * Math.sin(px * 2.7 - f * 1.3)) * smooth(0, 1.6, d); x[i ? 'lineTo' : 'moveTo'](px * K, Y(py)); } }
      else { const fly = clamp(a / .25), ex = lerp(-3.4, 1.60, easeOut(fly, 2)) - .1; for (let i = 0; i <= 30; i++) { const u = i / 30, px = lerp(-.6, ex, u); x[i ? 'lineTo' : 'moveTo'](px * K, Y(GY + .95 - .42 * Math.sin(u * 2.6))); } x.moveTo((REST + .75) * K, Y(GY + .96)); x.lineTo((REST - .30) * K, Y(GY + .80)); }
      x.globalCompositeOperation = 'lighter'; x.stroke();

      // snow kicked up: hard little wedges
      const wedge = (px, py, ang, len, w) => { x.beginPath(); x.moveTo((px) * K, Y(py)); x.lineTo((px + Math.cos(ang) * len - Math.sin(ang) * w) * K, Y(py + Math.sin(ang) * len + Math.cos(ang) * w)); x.lineTo((px + Math.cos(ang) * len + Math.sin(ang) * w) * K, Y(py + Math.sin(ang) * len - Math.cos(ang) * w)); x.closePath(); x.fill(); };
      x.fillStyle = '#00f'; if (!stop) pack.forEach((d) => { const n = strain ? 6 : 4; for (let i = 0; i < n; i++) { const h1 = hash(f * 41 + i + d.k * 9), h2 = hash(f * 23 + i * 5 + d.k), px = d.group.position.x + .5 + h1 * 1.2; if (px < 16.5) wedge(px, GY - .10 + h2 * .1, .2 + h2 * .7, (strain ? .55 : .35) + h1 * .5, .04 + h2 * .05); } });
      if (moving && t > T.give + .2) for (let i = 0; i < 26; i++) { const h1 = hash(f * 31 + i), h2 = hash(f * 57 + i * 3), px = REST + off + h1 * WORD.width * SCALE; if (px < 17 && px > -1) wedge(px, GY - .12 + h2 * .25, .25 + h2 * .5, .35 + h1 * .55, .035 + h2 * .05); }
      if (stop && a < .42) for (let i = 0; i < 34; i++) { const h1 = hash(i * 7 + 1), h2 = hash(i * 13 + 5), g = a / .42, px = REST - .2 - h1 * 1.6 * (.4 + g) , py = GY - .05 + h2 * 1.9 * g + g * .5 * (1 - g); wedge(px, py, 2.4 + h2 * .9 - h1, (.9 + h2 * 1.1) * (1 - g * .8), .11 * (1 - g)); }
      tex.needsUpdate = true;

      const r = stage.renderer; cam.top = 9 - shy; cam.bottom = -shy; cam.updateProjectionMatrix(); r.setRenderTarget(dogRT); r.setClearColor(0, 0); r.clear(); r.render(scene, cam);
      print.u.uF.value = f % 3; print.draw(r, out);
      stage.show(out, { raw: true });
    };
    return { frame, dispose() { disposeScene(scene); for (const q of [dogRT, out]) q.dispose(); tex.dispose(); } };
  },
};
