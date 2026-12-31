// The sculpts: a sled dog with bones and fur, and the one who should not be on the sled.
// No three.js in here, so all of it can be built in a worker.
//
// Dog space: +Z is forward, +Y is up, +X is the dog's left. Units are metres.
import { blob, dist, field, gradient, mesh, sculpt } from './sculpt.js';
import { rng } from './noise.js';

export const BONES = [
  // name, parent, bind position
  ['root', null, [0, .56, -.28]], ['hips', 'root', [0, .56, -.28]], ['spine', 'hips', [0, .57, -.10]], ['chest', 'spine', [0, .57, .08]],
  ['neck', 'chest', [0, .62, .25]], ['neck2', 'neck', [0, .73, .35]], ['head', 'neck2', [0, .82, .425]], ['jaw', 'head', [0, .805, .485]],
  ['earL', 'head', [.050, .888, .436]], ['earR', 'head', [-.050, .888, .436]],
  ['tail1', 'hips', [0, .605, -.37]], ['tail2', 'tail1', [0, .69, -.45]], ['tail3', 'tail2', [0, .79, -.465]], ['tail4', 'tail3', [0, .87, -.41]],
  ['flU', 'chest', [.082, .53, .235]], ['flL', 'flU', [.09, .35, .155]], ['flP', 'flL', [.085, .16, .195]],
  ['frU', 'chest', [-.082, .53, .235]], ['frL', 'frU', [-.09, .35, .155]], ['frP', 'frL', [-.085, .16, .195]],
  ['hlU', 'hips', [.07, .555, -.27]], ['hlL', 'hlU', [.095, .38, -.187]], ['hlP', 'hlL', [.088, .185, -.37]],
  ['hrU', 'hips', [-.07, .555, -.27]], ['hrL', 'hrU', [-.095, .38, -.187]], ['hrP', 'hrL', [-.088, .185, -.37]],
];
const B = Object.fromEntries(BONES.map(([n], i) => [n, i]));
export const REST = Object.fromEntries(BONES.map(([n, , p]) => [n, p]));

// flow, len, lift and dens describe the fur that grows on each part; tau is how far a bone's pull spreads.
const part = (bone, a, b, ra, rb, o) => ({ ...blob(a, b, ra, rb), bone: B[bone], tau: .014, flow: [0, -1, -.2], len: .03, lift: .3, dens: 1, ...o });
const both = (f) => [f(1, 'l'), f(-1, 'r')].flat();

const BODY = [
  part('chest', [0, .530, .205], [0, .545, .05], .137, .132, { sx: .80, k: .05, tau: .03, flow: [0, -.45, -1], len: .045, lift: .25 }),
  part('chest', [0, .50, .285], [0, .445, .15], .070, .070, { sx: .85, k: .05, tau: .03, flow: [0, -1, .25], len: .055, lift: .45, dens: 1.4 }),
  part('spine', [0, .548, .05], [0, .565, -.13], .128, .108, { sx: .80, k: .05, tau: .035, flow: [0, -.4, -1], len: .042, lift: .22 }),
  part('hips', [0, .565, -.13], [0, .556, -.30], .108, .099, { sx: .86, k: .05, tau: .03, flow: [0, -.5, -1], len: .045, lift: .25 }),
  part('neck', [0, .60, .235], [0, .725, .345], .108, .098, { k: .05, tau: .028, flow: [0, -.85, -.5], len: .062, lift: .42, dens: 1.5 }),
  part('neck2', [0, .725, .345], [0, .815, .415], .098, .076, { k: .05, tau: .02, flow: [0, -.8, -.65], len: .060, lift: .45, dens: 1.5 }),
  ...both((s, c) => [
    part('chest', [s * .066, .61, .20], [s * .08, .53, .235], .060, .058, { k: .045, flow: [0, -1, -.5], len: .035 }),
    part(`f${c}U`, [s * .082, .53, .235], [s * .09, .35, .155], .056, .038, { k: .035, flow: [0, -1, -.35], len: .034 }),
    part(`f${c}L`, [s * .09, .35, .155], [s * .085, .16, .195], .040, .0265, { k: .02, flow: [0, -1, -.5], len: .024, lift: .25 }),
    part(`f${c}P`, [s * .085, .16, .195], [s * .085, .045, .215], .0260, .0250, { k: .02, flow: [0, -1, -.1], len: .014, lift: .2, dens: .5 }),
    part(`f${c}P`, [s * .085, .031, .212], [s * .085, .028, .254], .0320, .0285, { k: .014, flow: [0, -.3, 1], len: .010, lift: .2, dens: .4 }),
    part(`h${c}U`, [s * .062, .545, -.265], [s * .092, .385, -.19], .092, .052, { sx: .82, k: .04, flow: [0, -.9, -.8], len: .050, lift: .3, dens: 1.2 }),
    part(`h${c}L`, [s * .092, .385, -.19], [s * .088, .185, -.37], .052, .0250, { k: .025, flow: [0, -.8, -1], len: .036, lift: .3 }),
    part(`h${c}P`, [s * .088, .185, -.37], [s * .088, .045, -.345], .0245, .0235, { k: .018, flow: [0, -1, -.1], len: .014, lift: .2, dens: .5 }),
    part(`h${c}P`, [s * .088, .030, -.348], [s * .088, .027, -.308], .0305, .0275, { k: .014, flow: [0, -.3, 1], len: .010, lift: .2, dens: .4 }),
  ]),
];
const HEAD = [
  part('head', [0, .855, .435], [0, .859, .480], .064, .057, { sx: 1.22, k: .024, flow: [0, .1, -1], len: .024, lift: .2 }),
  part('head', [0, .800, .405], [0, .815, .430], .070, .066, { k: .03, flow: [0, -.8, -.8], len: .050, lift: .45, dens: 1.3 }),
  part('head', [0, .842, .515], [0, .824, .622], .034, .0215, { sx: .92, k: .022, flow: [0, .2, -1], len: .008, lift: .1, dens: .4 }),
  part('head', [0, .815, .52], [0, .8075, .628], .037, .0245, { sx: 1.04, k: .016, flow: [0, -.2, -1], len: .010, lift: .12, dens: .4 }),
  part('head', [0, .8275, .640], [0, .8265, .646], .0150, .0135, { sx: 1.12, k: .005, len: 0, dens: 0 }),
  ...both((s) => [
    part('head', [s * .046, .822, .448], [s * .032, .815, .502], .045, .034, { k: .024, flow: [s * .5, -.6, -.9], len: .040, lift: .4, dens: 1.5 }),
    part('head', [s * .036, .879, .497], [s * .014, .871, .522], .021, .017, { k: .018, flow: [0, .4, -1], len: .012, lift: .15, dens: .6 }),
  ]),
];
const EARS = both((s, c) => [part(c === 'l' ? 'earL' : 'earR', [s * .050, .888, .436], [s * .074, .982, .428], .0360, .0050, { sz: .40, k: .012, flow: [0, 1, -.2], len: .014, lift: .2, dens: .8 })]);
const JAW = [part('jaw', [0, .789, .485], [0, .781, .598], .0270, .0150, { sx: 1.02, k: .01, flow: [0, -.6, -1], len: .014, lift: .25, dens: .7 })];
const TAIL = [
  part('tail1', REST.tail1, REST.tail2, .030, .042, { tau: .02, flow: [0, .7, -.75], len: .060, lift: .5, dens: 1.7 }),
  part('tail2', REST.tail2, REST.tail3, .042, .046, { tau: .02, flow: [0, 1, -.2], len: .070, lift: .5, dens: 1.8 }),
  part('tail3', REST.tail3, REST.tail4, .046, .038, { tau: .02, flow: [0, .85, .5], len: .070, lift: .5, dens: 1.8 }),
  part('tail4', REST.tail4, [0, .895, -.325], .038, .010, { tau: .02, flow: [0, .25, 1], len: .060, lift: .4, dens: 1.8 }),
];
// Where an eyeball sits: the first point where a line from the front meets the face.
export const EYE = (() => { const x = .0365, y = .8545; let z = .60; while (field(HEAD, x, y, z) > 0 && z > .4) z -= .0005; return { p: [x, y, z], n: gradient(HEAD, x, y, z) }; })();

// detail scales mesh density, fur scales the number of tufts. aFur = part, 0 at the root to 1 at the tip, random.
export function buildDog({ detail = 1, fur = 1, seed = 5 } = {}) {
  const P = [], N = [], SI = [], SW = [], F = [], IDX = [], R = rng(seed); let nv = 0;
  for (const [shapes, cell, id, tufts] of [[BODY, .0135, 0, 5200], [HEAD, .0068, 1, 1500], [EARS, .0056, 4, 260], [JAW, .0068, 3, 90], [TAIL, .013, 2, 1500]]) {
    const m = mesh(shapes, cell / detail), V = m.pos, T = m.tri, base = nv, n = V.length / 3, vn = new Float32Array(n * 3), vi = new Uint8Array(n * 4), vw = new Float32Array(n * 4), vf = new Float32Array(n * 6), ds = new Float32Array(shapes.length);
    const add = (x, y, z, nx, ny, nz, w, tuft, rnd) => { P.push(x, y, z); N.push(nx, ny, nz); w *= 4; SI.push(vi[w], vi[w + 1], vi[w + 2], vi[w + 3]); SW.push(vw[w], vw[w + 1], vw[w + 2], vw[w + 3]); F.push(id, tuft, rnd); return nv++; };
    for (let i = 0; i < n; i++) {
      let x = V[i * 3], y = V[i * 3 + 1], z = V[i * 3 + 2]; const g = gradient(shapes, x, y, z), d = field(shapes, x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; V[i * 3] = x; V[i * 3 + 1] = y; V[i * 3 + 2] = z; vn.set(g, i * 3);
      let min = 1e9; shapes.forEach((s, j) => { ds[j] = dist(s, x, y, z); min = Math.min(min, ds[j]); });
      const pull = new Map(); let tw = 0; const f = [0, 0, 0, 0, 0, 0];
      shapes.forEach((s, j) => { const e = ds[j] - min; pull.set(s.bone, (pull.get(s.bone) || 0) + Math.exp(-e / s.tau)); const w = Math.exp(-e / .012); tw += w; f[0] += s.flow[0] * w; f[1] += s.flow[1] * w; f[2] += s.flow[2] * w; f[3] += s.len * w; f[4] += s.lift * w; f[5] += s.dens * w; });
      const top = [...pull].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, t) => s + t[1], 0); top.forEach(([b, w], j) => { vi[i * 4 + j] = b; vw[i * 4 + j] = w / sum; });
      vf.set([f[0], f[1], f[2], f[3] / tw, f[4] / tw, f[5] / tw], i * 6); add(x, y, z, g[0], g[1], g[2], i, 0, .5);
    }
    for (let i = 0; i < T.length; i++) IDX.push(base + T[i]);
    // Fur: thin leaves rooted on the skin, combed along the coat.
    const area = new Float32Array(T.length / 3); let sum = 0;
    for (let i = 0; i < T.length; i += 3) { const a = T[i] * 3, b = T[i + 1] * 3, c = T[i + 2] * 3, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2]; sum += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2; area[i / 3] = sum; }
    for (let i = Math.round(tufts * fur); i > 0; i--) {
      const r = R() * sum; let l = 0, h = area.length - 1; while (l < h) { const q = (l + h) >> 1; area[q] < r ? l = q + 1 : h = q; }
      let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, a = T[l * 3], b = T[l * 3 + 1], c = T[l * 3 + 2], at = (arr, st, o) => arr[a * st + o] * w + arr[b * st + o] * u + arr[c * st + o] * v;
      const len = at(vf, 6, 3), px = at(V, 3, 0), py = at(V, 3, 1), pz = at(V, 3, 2); if (len < .004 || R() > at(vf, 6, 5) / 1.8 || py < .012 || (id === 1 && Math.hypot(px * .95, py - .8275, (pz - .6455) * .8) < .0215)) continue;   // none on the nose
      let nx = at(vn, 3, 0), ny = at(vn, 3, 1), nz = at(vn, 3, 2), q = Math.hypot(nx, ny, nz) || 1; nx /= q; ny /= q; nz /= q;
      let fx = at(vf, 6, 0), fy = at(vf, 6, 1), fz = at(vf, 6, 2); q = Math.hypot(fx, fy, fz) || 1; fx = fx / q + (R() - .5) * .45; fy = fy / q + (R() - .5) * .45; fz = fz / q + (R() - .5) * .45;
      q = fx * nx + fy * ny + fz * nz; fx -= nx * q; fy -= ny * q; fz -= nz * q; q = Math.hypot(fx, fy, fz) || 1; fx /= q; fy /= q; fz /= q;
      const sx = ny * fz - nz * fy, sy = nz * fx - nx * fz, sz = nx * fy - ny * fx, L = len * (.65 + R() * .8), up = at(vf, 6, 4) * (.5 + R()) * L, wd = Math.min(.016, .006 + len * .13) * (.7 + R() * .6), rnd = R(), root = w > u ? (w > v ? a : c) : (u > v ? b : c), sink = Math.min(.003, len * .05);
      const leaf = (al, sd, hi, tuft) => add(px + fx * al * L + sx * sd * wd + nx * (hi - sink), py + fy * al * L + sy * sd * wd + ny * (hi - sink), pz + fz * al * L + sz * sd * wd + nz * (hi - sink), nx, ny, nz, root, tuft, rnd);
      const i0 = leaf(-.12, -1, 0, 0), i1 = leaf(-.12, 1, 0, 0), i2 = leaf(.5, -.72, up * .62, .55), i3 = leaf(.5, .72, up * .62, .55), i4 = leaf(1, 0, up * .75, 1); IDX.push(i0, i1, i3, i0, i3, i2, i2, i3, i4);
    }
  }
  return { position: new Float32Array(P), normal: new Float32Array(N), skinIndex: new Uint8Array(SI), skinWeight: new Float32Array(SW), aFur: new Float32Array(F), index: new Uint32Array(IDX) };
}

// Thin spikes, for fur trim and frayed hems. list of { p, d, r, l, k }.
export function spikes(list, [cr, cg, cb]) {
  const position = [], normal = [], color = [];
  for (const { p, d, r, l, k = 1 } of list) {
    const q = Math.hypot(...d) || 1, D = d.map((v) => v / q); let A = [-D[1], D[0], 0]; const al = Math.hypot(...A); A = al < .1 ? [1, 0, 0] : A.map((v) => v / al);
    const E = [D[1] * A[2] - D[2] * A[1], D[2] * A[0] - D[0] * A[2], D[0] * A[1] - D[1] * A[0]], ring = [0, 2.094, 4.189].map((a) => p.map((v, i) => v + (A[i] * Math.cos(a) + E[i] * Math.sin(a)) * r)), tip = p.map((v, i) => v + D[i] * l);
    for (let i = 0; i < 3; i++) { const a = ring[i], b = ring[(i + 1) % 3], u = b.map((v, j) => v - a[j]), w = tip.map((v, j) => v - a[j]), m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], s = Math.hypot(...m) || 1; for (const c of [a, b, tip]) { position.push(...c); normal.push(m[0] / s, m[1] / s, m[2] / s); color.push(cr * k, cg * k, cb * k); } }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), color: new Float32Array(color) };
}

// Parka, hood up, head hanging to one side. One mitt on the handlebar, the other arm just hangs.
export function buildHim() {
  const tilt = -.27, hx = .055, hy = 1.62, hz = .06, R = rng(12);
  const list = [
    blob([hx - .01, hy + .04, hz - .05], [hx, hy - .03, hz + .01], .165, .150, { k: .05 }), blob([0, 1.40, 0], [.03, 1.50, .02], .13, .12, { k: .07 }),                                                      // hood
    blob([-.17, 1.30, 0], [.17, 1.39, .01], .105, .100, { k: .07 }), blob([0, 1.30, .01], [0, .62, -.02], .185, .250, { sx: 1.08, sz: .86, k: .07 }),                                                             // parka
    blob([-.235, 1.28, .01], [-.325, .96, .03], .088, .074, { k: .04 }), blob([-.325, .96, .03], [-.335, .67, .09], .074, .066, { k: .04 }), blob([-.337, .59, .11], [-.335, .50, .14], .064, .050, { k: .02 }), // the arm that hangs
    blob([.235, 1.37, .01], [.375, 1.13, .10], .088, .074, { k: .04 }), blob([.375, 1.13, .10], [.225, 1.09, .27], .074, .064, { k: .04 }), blob([.205, 1.085, .30], [.150, 1.075, .325], .064, .056, { k: .02 }), // the one that grips
    blob([-.11, .62, -.02], [-.22, .13, -.02], .102, .088, { k: .04 }), blob([-.23, .10, -.05], [-.24, .085, .08], .078, .062), blob([.11, .62, -.02], [.23, .13, -.04], .102, .088, { k: .04 }), blob([.24, .10, -.07], [.27, .085, .05], .078, .062),
  ];
  const face = (x, y) => { const dx = x - hx, dy = y - hy + .005, c = Math.cos(tilt), q = Math.sin(tilt); return Math.hypot((dx * c - dy * q) / .092, (dx * q + dy * c) / .118); };
  const body = sculpt(list, .021, (x, y, z) => {
    if (z > hz + .05 && face(x, y) < 1 && y > 1.45) return [.003, .003, .004];
    if ((Math.abs(y - 1.225) < .021 && Math.abs(x) < .24) || (x < -.25 && Math.abs(y - 1.10) < .021)) return [.88, .85, .74];       // reflective tape: the first thing a headlamp finds
    if ((y < .645 && x < -.26 && y > .4) || (z > .255 && x > .08 && y > .95 && y < 1.2)) return [.105, .066, .038];                    // leather mitts
    if (y < .19) return [.05, .045, .04]; const k = .75 + .5 * (.5 + .5 * Math.sin(y * 31 + Math.sin(x * 14))); return [.060 * k, .070 * k, .088 * k];
  });
  const list2 = [];
  for (let i = 0; i < 150; i++) { const a = i / 150 * 6.283 + R() * .05, x = Math.cos(a) * .100, y = Math.sin(a) * .126, c = Math.cos(tilt), q = Math.sin(tilt); list2.push({ p: [hx + x * c + y * q, hy - .005 - x * q + y * c, hz + .118 - .03 * Math.abs(Math.sin(a)) + R() * .02], d: [(x * c + y * q) * 9, (-x * q + y * c) * 9 - .15, .35 + R() * .5], r: .010, l: .045 + R() * .05, k: .6 + R() * .7 }); }
  for (let i = 0; i < 70; i++) { const a = i / 70 * 6.283; list2.push({ p: [Math.cos(a) * .265, .39 + .02 * Math.sin(a * 5), Math.sin(a) * .21 - .02], d: [Math.cos(a) * .2, -1, Math.sin(a) * .2], r: .016, l: .03 + R() * .09, k: .3 + R() * .3 }); }
  return { body, trim: spikes(list2, [.27, .23, .17]) };
}

// What the scene asks for. near dogs get the thick coat, the ones further back a lighter one.
export const MODELS = {
  near: (q) => buildDog({ detail: .9, fur: lerpQ(q, .7, 1.1) }),
  far: (q) => buildDog({ detail: .72, fur: lerpQ(q, .4, .62), seed: 9 }),
  him: () => buildHim(),
};
const lerpQ = (q, a, b) => a + (b - a) * q;
