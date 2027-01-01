// Eyeshine.
// Eyes open in the dark, two by two. A headlamp clicks on: it is only the dogs, yours, with your own
// boot prints leading back to an empty sled. The lamp fails. Now there is one pair too many.
//
// Every frame is worked out from its time alone, so the scene can be replayed or exported exactly.
import * as THREE from './vendor/three.module.min.js';
import { Dog, TEAM } from './dog.js';
import { makeSled, makeRopes, makeForest, makeGround, makeWord, Breath, makeSnowfall, makeGlints } from './props.js';
import { clamp, lerp, smooth, easeOut, wob } from './noise.js';

// The script, in seconds. The soundtrack is cut to these same times.
export const CUE = { eyes: [.30, .62, .86, 1.00, 1.13, 1.21], lamp: 1.62, fail: 3.62, flash: 3.89, dark: 3.99, him: 4.62, blink: 5.55, end: 6.2 };
export const STILL = 3.2; // the best single frame
// When the black dog breathes out. These are the breaths of the real dog in the soundtrack, so its jaw and its steam keep time with it.
const PANTS = [0.15, 0.34, 0.65, 0.91, 1.09, 1.26, 1.5, 1.75, 2.03, 2.28, 2.54, 2.82, 3.07, 3.26, 3.51], panting = (t) => { let s = 0; for (const p of PANTS) { const a = (t - p) / .095; s += Math.exp(-a * a); } return Math.min(1, s); };

export function lampAt(t) {
  let a = t - CUE.lamp; if (a < 0) return 0;
  if (t < CUE.fail) return a < .05 ? .55 : a < .11 ? .04 : a < .15 ? .8 : a < .20 ? .12 : 1 - .06 * Math.max(0, wob(t * 9, 3));
  if (t >= CUE.dark) return 0;
  a = t - CUE.fail; return a < .06 ? .25 : a < .13 ? .75 : t < CUE.flash ? .02 : .72; // the last flash is the one that shows him
}

const CAST = [
  { look: 'lead', x: -.63, z: .06, shine: ['#ff5a2c', '#d9f06a'], feet: { fl: -.02, hr: .04 } },
  { look: 'rust', x: .64, z: -.05, shine: ['#e6ee74', '#e6ee74'], feet: { fl: .03, hr: -.05 } },
  { look: 'black', x: .50, z: -1.58, shine: ['#b8e25a', '#b8e25a'], feet: { fr: .03, hl: -.04 } },
  { look: 'grey', x: -.49, z: -1.50, shine: ['#c9ea62', '#c9ea62'], feet: { fr: -.03, hl: .05 } },
  { look: 'pied', x: -.37, z: -2.98, shine: ['#e6d65a', '#e6d65a'], feet: { fl: .02 } },
  { look: 'cream', x: .36, z: -2.92, shine: ['#b8e25a', '#b8e25a'], feet: { hr: .03 } },
];
// What comes next: on the page, scrolling on from here puts everything but the eyes out, and then there are more of them.
const HORDE = Array.from({ length: 72 }, (_, i) => { const r = (k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }; return { x: (r(1) - .5) * 2, far: r(2), high: r(9) < .30 ? .32 + r(3) * .6 : 1.36 + r(3) * .46, when: Math.pow(r(4), .8) * .72, sway: r(5), tilt: (r(6) - .5) * .7, wide: .050 + r(7) * .018, red: r(8) }; });
const pulse = (t, at, len) => { const a = (t - at) / len; return a <= 0 || a >= 1 ? 0 : Math.sin(a * Math.PI); };

export function makeScene(stage, models) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 16 / 9, .05, 60); scene.background = new THREE.Color(0); scene.fog = new THREE.Fog(0, 9, 24);
  const lamp = new THREE.SpotLight('#ffe0ac', 0, 0, .54, 1, .55); lamp.castShadow = true; lamp.shadow.mapSize.setScalar(stage.quality ? 2048 : 1024); Object.assign(lamp.shadow.camera, { near: 1, far: 17 }); lamp.shadow.normalBias = .02; lamp.shadow.bias = -.0004;
  const bounce = new THREE.HemisphereLight('#3a3428', '#d0a468', 0), moon = new THREE.DirectionalLight('#7d9ad6', 0), sky = new THREE.DirectionalLight('#8fa6d8', 0), fill = new THREE.HemisphereLight('#6f8cc8', '#0a0f1e', 0); moon.position.set(-4, 6, -9); sky.position.set(-4, 2.2, 7); scene.add(lamp, lamp.target, bounce, moon, sky, fill);

  const dogs = CAST.map((c, i) => { const d = new Dog(TEAM[c.look], i < 2 ? models.near : models.far); d.group.position.set(c.x, 0, c.z); d.c = c; d.shine = c.shine.map((h) => new THREE.Color(h)); d.aim = [0, 0]; scene.add(d.group); return d; });
  const sled = makeSled(); sled.position.set(0, .02, -5.35);
  const big = makeWord('SLED DOG', { height: 1.66, space: 66, depth: 20, seed: 3, paint: '#d9d1bd', side: '#6b6458' }); big.position.set(0, .56, -7.7);
  const small = makeWord('GAMES', { height: .47, gap: 11, depth: 26, seed: 8, paint: '#e4572e', side: '#5a2313' }); small.position.set(0, .36, -6.45); small.paint.emissive.set('#e4572e');
  const him = new THREE.Group(), cloth = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); for (const g of models.him) { const m = new THREE.Mesh(g, cloth); m.castShadow = true; him.add(m); } him.position.set(0, .045, -6.53);
  const trees = makeForest([[-6.3, -9.6, 4.6, .5], [-8.3, -8.2, 5.6, .7], [-10.6, -10.4, 6.4, .9], [-12.6, -7.6, 5.2, .9], [-7.4, -12.2, 6.6, .6], [6.5, -9.9, 5.0, .5], [8.0, -8.0, 4.2, .7], [9.8, -10.2, 6.6, .9], [12.2, -8.2, 5.8, .9], [7.3, -12.4, 6.0, .6], [-15, -9.4, 6.4, .9], [15, -10, 6.2, .9]]);
  const breath = new Breath(90), snow = makeSnowfall(1500), glints = makeGlints(14), others = makeGlints(HORDE.length * 2); others.visible = false; scene.add(others, makeGround(), sled, makeRopes(CAST), big, small, him, trees, breath.points, snow, glints);

  const at = new THREE.Vector3(), ray = new THREE.Vector3(), spot = new THREE.Vector3(), cold = new THREE.Color('#cfd8d2'), blood = new THREE.Color('#ff3a1c'); let near = 0, tall = 0, fov = 30;
  // Keep the whole name in shot at any shape: wide screens get more forest, tall ones step in closer.
  function frameFor(aspect) {
    tall = smooth(1.55, .9, aspect); near = .75 * tall; const need = (big.width / 2 + .42) / (10.82 - near); fov = 2 * Math.atan(Math.max(Math.tan(Math.PI / 12), need / aspect)) * 180 / Math.PI;
    small.position.x = big.width / 2 - small.width / 2 - .36 - .50 * tall; cam.fov = fov; cam.aspect = aspect; cam.updateProjectionMatrix(); const px = stage.h / (2 * Math.tan(fov * Math.PI / 360)); breath.points.u.uPx.value = snow.u.uPx.value = glints.u.uPx.value = others.u.uPx.value = px;
  }

  // look: where the visitor's pointer is, { x, y } in -1..1, once the show is over. dt is only used to ease towards it.
  // dim: 0 to 1, how far everything except the eyes has gone dark. horde: 0 to 1, how close the others have come.
  function draw(t, { look = null, dt = 0, fade = 1, dim = 0, horde = 0 } = {}) {
    const L = lampAt(t) * (1 - dim), night = smooth(CUE.dark - .06, CUE.dark + 1.3, t) * (1 - dim), idle = Math.max(0, t - CUE.end), push = easeOut((t - CUE.lamp) / 5, 2) * .16;
    cam.position.set(.03 * wob(t * .5, 1), 1.10 + .10 * tall + .012 * Math.sin(t * 1.5), 3.12 - push - near); cam.lookAt(.02 * wob(t * .4, 2), lerp(.955, .36, tall), -3); cam.updateMatrixWorld();
    lamp.position.set(.52, 2.42 + .012 * Math.sin(t * 1.5), 3.75 - near * .6); lamp.target.position.set(.05 + .16 * wob(t * .8, 5), .74 + .08 * wob(t * .7, 6), -4);
    lamp.intensity = L * 23; bounce.intensity = L * .42; moon.intensity = night * .72; sky.intensity = night * .50; fill.intensity = night * .10; small.paint.emissiveIntensity = night * .10; sled.visible = L > .3 || night > .02 && dim < .98; trees.visible = sled.visible && tall < .4;

    if (look) spot.set(look.x, look.y, .5).unproject(cam).sub(cam.position).normalize().multiplyScalar(1.5).add(cam.position);
    breath.begin();
    dogs.forEach((d, i) => {
      const { c } = d, on = t - CUE.lamp - .06 * (i % 3), quiet = smooth(CUE.fail, CUE.dark, t), br = Math.sin(t * (2.6 + i * .23) + i * 2.1);
      d.stand({ breathe: br, feet: c.feet, neck: .04 * wob(t * .6, i + 20) });
      // Everybody watches the lamp. Each one has its own way of doing it.
      let yaw = Math.atan2(cam.position.x - c.x, cam.position.z - c.z - .5) + .07 * wob(t * .7, i * 3 + 1), pitch = .05 + .04 * wob(t * .8, i * 3 + 2) - .10 * tall, roll = .03 * wob(t * .5, i), jaw = 0, tongue = 0, earL = 0, earR = 0, shut = pulse(t, [1.36, 2.62, 2.2, 3.1, 1.48, 2.9][i], .16);
      if (i === 0) { const s = pulse(on, .02, .55); pitch += s * .12; earL = earR = -.5 * s; shut = Math.max(shut, s * .75); }                                                            // lead: squints, then stares you down
      if (i === 1) { const k = smooth(.35, .62, on) * (1 - smooth(1.7, 1.95, on)); roll += k * .46; yaw -= k * .08; earR = -.15 * k; }                                                   // rust: tilts its head
      if (i === 2) { const k = 1 - quiet, out = panting(t); jaw = (.28 + .46 * out) * k; tongue = k; pitch += (.03 - .06 * out) * k; }                                                   // black: pants, until he shows up
      if (i === 3) yaw += .75 * smooth(-.2, .1, on) * (1 - smooth(.45, .75, on));                                                                                                        // grey: was looking the other way
      if (i === 4) { const k = smooth(.7, .95, on) * (1 - smooth(1.25, 1.5, on)); jaw = k * .9; tongue = k; pitch -= k * .18; shut = Math.max(shut, k * .8); }                              // pied: yawns
      if (i === 5) { const k = pulse(on, .9, .22) + pulse(on, 1.25, .22); earL -= k * .7; yaw += .1 * k; }                                                                                // cream: flicks an ear
      if (i > 1) { const k = smooth(CUE.him + .55 + i * .07, CUE.him + .9 + i * .07, t); earL -= .55 * k; earR -= .55 * k; }                                                              // ears go flat once he is there
      if (idle) {
        shut = Math.max(shut, pulse((idle + i * 1.37) % (3.4 + i * .61), .4, .2));
        const g = i > 3 ? (idle + (i - 4) * 6.5) % 13 : 0, back = smooth(6, 6.35, g) * (1 - smooth(7.3, 7.7, g)); yaw += Math.sign(c.x) * -1.45 * back; earL += .4 * back; earR += .4 * back;     // the two nearest keep checking behind them
        let [ty, tp] = [0, 0]; if (look && !back) { d.b.head.getWorldPosition(at); ray.subVectors(spot, at); ty = clamp(Math.atan2(ray.x, ray.z) - yaw, -.75, .75); tp = clamp(-Math.atan2(ray.y, Math.hypot(ray.x, ray.z)) - pitch, -.35, .35); }
        const ease = 1 - Math.exp(-dt * (5 - i * .45)); d.aim[0] += (ty - d.aim[0]) * ease; d.aim[1] += (tp - d.aim[1]) * ease; yaw += d.aim[0]; pitch += d.aim[1];
      } else d.aim[0] = d.aim[1] = 0;
      shut = Math.max(shut, 1 - smooth(CUE.eyes[i], CUE.eyes[i] + .11, t), smooth(.46 + .07 * (5 - i), .50 + .07 * (5 - i), horde));          // the dogs know when to hide
      d.head(yaw, pitch, roll); d.mouth(jaw, tongue); d.ears(earL, earR); d.tail(-.05, .10 * Math.sin(t * (i === 2 ? 9 * (1 - quiet) + 1 : 2) + i)); d.blink(shut); d.group.updateMatrixWorld(true);
      d.eyes.forEach((e, s) => { e.material.uniforms.uLit.value = L * .85 + .02; e.getWorldPosition(at); ray.set(0, 0, 1).transformDirection(e.matrixWorld); const facing = smooth(.35, .8, ray.dot(spot2.subVectors(cam.position, at).normalize())); at.addScaledVector(ray, .02); glints.place(i * 2 + s, at, .115, facing * smooth(CUE.eyes[i], CUE.eyes[i] + .11, t) * (1.1 - Math.min(1, L * 1.05)), 1 - shut, s ? .24 : -.24, d.shine[s]); });

      const pant = i === 2 && !quiet, period = 1.9 + i * .17; d.b.jaw.getWorldPosition(at); ray.set(0, 0, 1).transformDirection(d.b.head.matrixWorld);
      const puff = (born, thick) => { const a = t - born; if (a < 0 || a > 1.2) return; const go = 1 - Math.exp(-a * 2.2); breath.add(at.x + ray.x * (.20 + go * .36) - .20 * a, at.y + ray.y * .1 - .02 + a * .13, at.z + ray.z * (.20 + go * .30), .07 + a * .27, thick * smooth(0, .25, a) * (1 - smooth(.35, 1.2, a)), born * 3.7 + i); };
      if (pant) for (const p of PANTS) puff(p, .018); else for (let k = 0; k < 2; k++) for (let j = 0; j < 5; j++) puff((Math.floor((t + i * .7) / period) - k) * period - i * .7 + j * .11, .080);
    });
    breath.end(); breath.points.u.uLamp.value = L; breath.points.u.uNight.value = night;

    // Him. Everyone else's breath steams. His does not.
    him.visible = t > CUE.fail + .15 && (L > .3 || night > .02) && dim < .98; const sway = .022 * Math.sin(t * .9), seen = smooth(CUE.him, CUE.him + .28, t), late = Math.max(0, t - CUE.blink - 2.2) % 5.3; him.position.x = sway * .6; him.rotation.z = sway * .5;
    [0, 1].forEach((s) => { const shut = Math.max(pulse(t, CUE.blink + s * .17, .30 + s * .04), t > CUE.blink + 2.2 ? pulse(late, .3 + s * .2, .35) : 0); at.set(.055 + (s ? -.043 : .043) + sway, 1.667 + (s ? .011 : -.011), -6.31); glints.place(12 + s, at, s ? .185 : .200, seen * .85, 1 - shut, s ? .1 : -.05, cold); });
    glints.done(); others.visible = horde > 0;
    if (horde > 0) {
      HORDE.forEach((e, i) => { const open = smooth(e.when, e.when + .05, horde), k = Math.pow(horde, 2.2), z = lerp(-9 - e.far * 7, 1.3 - e.far * 6.2, k), walk = t * (1.5 + e.sway) + e.sway * 20, blinked = pulse((t + e.sway * 9) % (3 + e.far * 4), .2, .18);
        at.set(e.x * lerp(5.2, 2.5 + e.far * 2.4, k) + .07 * Math.sin(walk), e.high + .03 * Math.sin(walk * 2), z); const hue = e.red < .8 ? blood : cold;
        [-1, 1].forEach((s, j) => others.place(i * 2 + j, { x: at.x + s * e.wide / 2, y: at.y + s * e.tilt * .03, z: at.z }, (.17 + .05 * e.sway) * (1 + .9 * tall), open, 1 - blinked, s * .2 + e.tilt * .4, hue)); }); others.done();
    }

    const u = snow.u; u.uT.value = t + 20; u.uLamp.value = L * .9; u.uFrom.value.copy(lamp.position); u.uDir.value.copy(lamp.target.position).sub(lamp.position).normalize();
    stage.draw(scene, cam, fade);
  }
  const spot2 = new THREE.Vector3();
  return { scene, cam, frameFor, draw };
}
