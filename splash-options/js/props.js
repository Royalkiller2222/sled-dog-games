// Things that share the trail with the dogs: the sled, ropes, and people.
import * as THREE from './three.js';
import { blob, sculpt } from './sculpt.js';
import { rng } from './noise.js';

const v = (p) => new THREE.Vector3(...p);
export function tube(points, r = .014, seg = 24, sides = 6) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v), false, 'catmullrom', .35), seg, r, sides); }

// A basket sled. +Z is forward, the driver stands at the back on the runners.
export function makeSled({ wood = '#8a5f38', dark = '#2a2320', bag = '#3d4a56', trim = '#e4572e', flat = false, bar = 1.05 } = {}) {
  const g = new THREE.Group(), W = new THREE.MeshLambertMaterial({ color: wood }), D = new THREE.MeshLambertMaterial({ color: dark });
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  for (const s of [1, -1]) {
    add(tube([[s * .27, .02, -1.25], [s * .27, .018, -.4], [s * .27, .02, .75], [s * .26, .11, 1.02], [s * .24, .27, 1.16]], .020, 30), D);
    add(tube([[s * .25, .26, -.62], [s * .25, .25, .3], [s * .23, .27, 1.14]], .015, 20), W);
    for (const z of [-.55, -.05, .5]) add(tube([[s * .27, .03, z], [s * .25, .27, z - .02]], .015, 4), W);
    add(tube([[s * .27, .03, -.55], [s * .26, .5, -.66], [s * .24, bar - .09, -.80]], .016, 14), W);       // stanchions up to the bar
    add(tube([[s * .245, .62, -.70], [s * .245, .47, -.1], [s * .24, .27, .62]], .012, 16), W);       // side rail
  }
  add(tube([[.24, bar - .09, -.80], [.21, bar - .02, -.83], [0, bar, -.84], [-.21, bar - .02, -.83], [-.24, bar - .09, -.80]], .017, 30), W); // handlebar
  add(tube([[.24, .27, 1.12], [.17, .29, 1.27], [0, .30, 1.33], [-.17, .29, 1.27], [-.24, .27, 1.12]], .018, 24), W);     // brush bow
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(.5, .012, .07).translate(0, .265, -.5 + i * .28), W);
  // Loaded sled bag, lashed down.
  const q = flat ? .62 : 1, b = add(sculpt([
    blob([0, .37, -.42], [0, .35, .55], .165, .13, { k: .08, sx: 1.25 }), blob([.05, .47, -.25], [-.04, .43, .2], .12, .10, { k: .08, sx: 1.3 }),
  ], .03).translate(0, -.27, 0).scale(1, q, 1).translate(0, .27, 0), new THREE.MeshLambertMaterial({ color: bag }));
  b.name = 'bag';
  const T = new THREE.MeshLambertMaterial({ color: trim });
  const lift = (y) => .27 + (y - .27) * q; for (const z of [-.28, .08, .42]) add(tube([[.25, .28, z], [.19, lift(.49 - Math.abs(z) * .1), z], [0, lift(.60 - Math.abs(z) * .16), z], [-.19, lift(.49 - Math.abs(z) * .1), z], [-.25, .28, z]], .010, 18), T);
  return g;
}

// Fur trim or loose threads: thin spikes standing off a ring or a line of points.
function spikes(list, color) { // list of { p, d, r, l }
  const pos = [], c = new THREE.Color(color), col = [];
  for (const { p, d, r, l, k = 1 } of list) {
    const D = v(d).normalize(), A = new THREE.Vector3(0, 0, 1).cross(D).normalize(), P = v(p); if (A.lengthSq() < .1) A.set(1, 0, 0); const E = new THREE.Vector3().crossVectors(D, A);
    const base = [0, 2.09, 4.19].map((q) => P.clone().addScaledVector(A, Math.cos(q) * r).addScaledVector(E, Math.sin(q) * r)), tip = P.clone().addScaledVector(D, l);
    for (let i = 0; i < 3; i++) for (const q of [base[i], base[(i + 1) % 3], tip]) { pos.push(q.x, q.y, q.z); col.push(c.r * k, c.g * k, c.b * k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}

// The driver, long past caring. Parka, hood up, head hanging to one side, mitts dangling.
export function makeFigure({ coat = [.055, .062, .075], trim = '#8d8371', cell = .024 } = {}) {
  const tilt = -.24, hx = .055, hy = 1.62, hz = .03, R = rng(12);
  const s = [
    blob([hx - .01, hy + .04, hz - .05], [hx, hy - .03, hz + .01], .165, .150, { k: .05 }), blob([.0, 1.40, -.02], [.03, 1.50, -.01], .13, .12, { k: .07 }),        // hood
    blob([-.17, 1.31, -.01], [.17, 1.39, -.01], .105, .100, { k: .07 }), blob([0, 1.30, 0], [0, .60, 0], .185, .255, { sx: 1.08, sz: .86, k: .07 }),               // parka
    blob([-.235, 1.29, 0], [-.325, .97, .03], .088, .074, { k: .04 }), blob([-.325, .97, .03], [-.335, .68, .10], .074, .066, { k: .04 }), blob([-.337, .60, .12], [-.335, .52, .15], .064, .052, { k: .02 }),
    blob([.235, 1.37, 0], [.335, 1.06, .02], .088, .074, { k: .04 }), blob([.335, 1.06, .02], [.350, .78, .08], .074, .066, { k: .04 }), blob([.352, .70, .10], [.350, .62, .13], .064, .052, { k: .02 }),
    blob([-.11, .60, 0], [-.13, .10, .02], .100, .088, { k: .04 }), blob([-.13, .07, 0], [-.14, .055, .13], .078, .062), blob([.11, .60, 0], [.15, .10, -.03], .100, .088, { k: .04 }), blob([.15, .07, -.04], [.21, .055, .07], .078, .062),
  ];
  const face = (x, y) => { const dx = x - hx, dy = y - hy + .005, c = Math.cos(tilt), q = Math.sin(tilt); return Math.hypot((dx * c - dy * q) / .092, (dx * q + dy * c) / .118); };
  const geo = sculpt(s, cell, (x, y, z) => (z > hz + .05 && face(x, y) < 1 ? [.004, .004, .005] : y < .66 && Math.abs(x) > .26 ? [.09, .06, .04] : y < .17 ? [.05, .045, .04] : coat.map((c) => c * (.75 + .5 * (.5 + .5 * Math.sin(y * 31 + Math.sin(x * 14)))))));
  const g = new THREE.Group(), M = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), add = (q) => { const m = new THREE.Mesh(q, M); m.castShadow = true; g.add(m); };
  add(geo);
  const ring = [];
  for (let i = 0; i < 130; i++) { const a = i / 130 * Math.PI * 2 + R() * .05, x = Math.cos(a) * .100, y = Math.sin(a) * .126, c = Math.cos(tilt), q = Math.sin(tilt); ring.push({ p: [hx + x * c + y * q, hy - .005 - x * q + y * c, hz + .118 - .03 * Math.abs(Math.sin(a)) + R() * .02], d: [(x * c + y * q) * 9, (-x * q + y * c) * 9 - .15, .35 + R() * .5], r: .010, l: .045 + R() * .05, k: .6 + R() * .7 }); }
  for (let i = 0; i < 70; i++) { const a = i / 70 * Math.PI * 2; ring.push({ p: [Math.cos(a) * .27, .37 + .02 * Math.sin(a * 5), Math.sin(a) * .215], d: [Math.cos(a) * .2, -1, Math.sin(a) * .2], r: .016, l: .03 + R() * .09, k: .3 + R() * .3 }); }
  add(spikes(ring, trim)); return g;
}

// Leather work gloves closed over a handlebar that runs along X at height y. s = 1 is the driver's left.
export function makeGlove(s, y = .97) {
  const f = [-.048, -.016, .016, .046], B = y + .010;
  const list = [
    blob([.004 * s, B + .022, -.985], [0, B + .046, -.892], .030, .033, { sx: 1.75, k: .022 }),                       // back of the hand
    ...f.flatMap((x, i) => { const r = i === 3 ? .0165 : .0190, l = i === 3 ? .012 : 0; return [
      blob([x * s, B + .052, -.895 - l * .4], [x * s * 1.04, B + .042, -.828 - l], r + .001, r, { k: .007 }), blob([x * s * 1.04, B + .040, -.826 - l], [x * s * 1.02, B - .018, -.806 - l], r, r - .003, { k: .007 })]; }),
    blob([-.040 * s, B + .010, -.965], [-.078 * s, B - .002, -.890], .024, .0185, { k: .014 }),                       // thumb
    blob([.006 * s, B + .012, -1.010], [.024 * s, B - .010, -1.110], .044, .062, { k: .012 }),                        // gauntlet
    blob([.030 * s, B - .025, -1.130], [.150 * s, B - .13, -1.45], .062, .090, { k: .010 }),                          // sleeve
  ];
  const hide = [.30, .155, .065], stitch = [.075, .035, .015], cuff = [.78, .17, .05], sleeve = [.06, .085, .12];
  const geo = sculpt(list, .0088, (x, py, z) => {
    if (z < -1.125) return sleeve.map((c) => c * (.8 + .35 * Math.sin(z * 70 + x * 20)));
    if (z < -1.075) return cuff; if (z < -1.012) return hide.map((c) => c * .66); if (z < -.995) return stitch;
    const u = x * s, between = z > -.905 ? Math.min(...[-.032, 0, .031].map((q) => Math.abs(u - q))) : 1; if (between < .0062) return stitch;
    if (z < -.905 && z > -.985 && Math.min(Math.abs(u + .020), Math.abs(u - .020)) < .0040) return stitch;             // seams down the back
    return z > -.915 && z < -.888 ? hide.map((c) => c * 1.35) : hide;                                                   // scuffed knuckles
  });
  const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = true; return m;
}

// Spruce: ragged drooping skirts with snow lying on them.
export function makeSpruce(seed, { green = '#16241f', snow = '#c8d6ea', bark = '#2a1f1a' } = {}) {
  const R = rng(seed), pos = [], col = [], g1 = new THREE.Color(green), sn = new THREE.Color(snow), bk = new THREE.Color(bark);
  const tri = (a, b, c, k) => { for (const q of [a, b, c]) pos.push(...q); for (const q of [].concat(k)) col.push(q.r, q.g, q.b); };
  const n = 7; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, b = (i + 1) / 5 * 6.283; tri([Math.cos(a) * .05, 0, Math.sin(a) * .05], [0, .5, 0], [Math.cos(b) * .05, 0, Math.sin(b) * .05], [bk, bk, bk]); }
  let y = .10; const layers = 6;
  for (let l = 0; l < layers; l++) {
    const t = l / (layers - 1), r = (.27 - .20 * t) * (.9 + R() * .25), h = .27 - .10 * t, top = y + h, sides = n - (l > 3 ? 2 : 0), off = R() * 6; const rim = [];
    for (let i = 0; i < sides * 2; i++) { const a = off + i / (sides * 2) * 6.283, q = (i % 2 ? .58 : 1) * (.85 + R() * .3); rim.push([Math.cos(a) * r * q, y + (i % 2 ? .055 : -.012) + R() * .02, Math.sin(a) * r * q]); }
    const tip = [(R() - .5) * .02, top, (R() - .5) * .02];
    rim.forEach((p, i) => { const q = rim[(i + 1) % rim.length], w = R(), lit = w > .42 ? sn : g1.clone().multiplyScalar(.7 + w), mid = [0, 1, 2].map((j) => (p[j] + q[j]) / 2 * .62 + tip[j] * .38); mid[1] += .018;
      tri(tip, q, p, [lit, g1, g1]); if (w > .3) tri([tip[0], tip[1] - .02, tip[2]], [q[0] * .72, q[1] + (top - q[1]) * .30 + .012, q[2] * .72], [p[0] * .72, p[1] + (top - p[1]) * .30 + .012, p[2] * .72], [sn, sn, sn]); });
    y += h * .50;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}

// Something that used to be a person, with joints so it can shamble. Faces +Z.
export function makeWalker() {
  const M = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), G = () => new THREE.Group(), R = rng(5), root = G();
  const cloth = (x, y, z) => { const k = .8 + .4 * Math.sin(y * 37 + x * 21); return [.07 * k, .08 * k, .095 * k]; }, skin = () => [.30, .33, .27];
  const part = (list, col = cloth, cell = .026) => { const m = new THREE.Mesh(sculpt(list, cell, col), M); m.castShadow = true; return m; };
  const at = (g, x, y, z) => { g.position.set(x, y, z); return g; }, torso = at(G(), 0, .95, 0), head = at(G(), .02, .56, .02); root.add(torso);
  torso.add(part([blob([0, .04, 0], [0, .40, .01], .150, .175, { sx: 1.12, sz: .84, k: .06 }), blob([-.16, .44, 0], [.16, .49, 0], .085, .080, { k: .05 }), blob([0, .50, 0], [.02, .60, .02], .06, .055), blob([0, .02, 0], [0, -.14, 0], .165, .190, { sz: .8, k: .05 })]), head);
  head.add(part([blob([.01, .12, .015], [.02, .19, .0], .088, .098), blob([.01, .055, .05], [.012, .075, .055], .052, .058)], skin));
  const hair = []; for (let i = 0; i < 26; i++) { const a = R() * 6.283, e = .3 + R() * 1.1; hair.push({ p: [.02 + Math.cos(a) * Math.cos(e) * .09, .19 + Math.sin(e) * .09, Math.sin(a) * Math.cos(e) * .09], d: [Math.cos(a), .9 + R(), Math.sin(a) - .3], r: .012, l: .03 + R() * .06, k: .5 }); } head.add(new THREE.Mesh(spikes(hair, '#2a2622'), M));
  const limb = (x, y, a, b, end) => { const u = at(G(), x, y, 0), l = at(G(), 0, -a[2], 0); u.add(part([blob([0, 0, 0], [0, -a[2], 0], a[0], a[1])]), l); l.add(part([blob([0, 0, 0], [0, -b[2], 0], b[0], b[1])]), end); end.position.y = -b[2]; return { u, l, end }; };
  const hand = () => { const g = G(), h = part([blob([0, -.02, 0], [0, -.07, .01], .034, .038), ...[-.03, -.01, .012, .032].map((x, i) => blob([x, -.08, .01], [x * 1.5, -.165 + Math.abs(i - 1.5) * .012, .035 + R() * .03], .013, .008, { k: .008 }))], skin, .0125); g.add(h); return g; };
  const boot = () => { const g = G(); g.add(part([blob([0, -.03, 0], [0, -.055, .15], .058, .046, { k: .03 })])); return g; };
  const aL = limb(.20, .46, [.058, .048, .29], [.047, .036, .26], hand()), aR = limb(-.20, .43, [.058, .048, .29], [.047, .036, .26], hand()), lL = limb(.095, .92, [.088, .064, .42], [.062, .046, .42], boot()), lR = limb(-.095, .92, [.088, .064, .42], [.062, .046, .42], boot());
  torso.add(aL.u, aR.u); root.add(lL.u, lR.u);
  // rags
  const rag = []; for (let i = 0; i < 34; i++) { const a = i / 34 * 6.283; rag.push({ p: [Math.cos(a) * .19, -.24 + R() * .03, Math.sin(a) * .15], d: [Math.cos(a) * .3, -1, Math.sin(a) * .3], r: .020, l: .05 + R() * .12, k: .6 }); } torso.add(new THREE.Mesh(spikes(rag, '#262a30'), M));
  // p: walk phase. One good leg, one that only follows.
  root.pose = (p, sway = 0) => { const s = Math.sin(p * 6.283), c = Math.cos(p * 6.283), lift = Math.max(0, c);
    lR.u.rotation.set(-.46 * s - .06, 0, -.09); lR.l.rotation.x = .12 + .75 * lift * (s < .6 ? 1 : .5); lR.end.rotation.x = .12 * s;                    // good leg swings
    lL.u.rotation.set(.20 + .20 * s, 0, .20); lL.l.rotation.x = .10; lL.end.rotation.set(.55, .5, 0);                                         // bad leg drags, foot turned out
    torso.rotation.set(.16 + .05 * c, .10 * s, -.10 - .07 * s + sway * .05); head.rotation.set(.18 + .06 * s, -.2 + sway * .2, .42 + .06 * c);
    aL.u.rotation.set(-.78 + .08 * s, 0, .62); aL.l.rotation.set(-.35 + .06 * c, 0, -.30); aL.end.rotation.x = .55;                                      // one arm reaching
    aR.u.rotation.set(.06 - .16 * s, 0, -.34); aR.l.rotation.set(-.12, 0, .10); root.position.y = .02 * Math.abs(c); };
  return root;
}
