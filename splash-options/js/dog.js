// The sled dog. Sculpted from rounded shapes at load time, skinned to a small skeleton,
// then given fur tufts and per-dog markings so no two dogs on the team look the same.
//
// Dog space: +Z is forward, +Y is up, +X is the dog's left. Units are metres.
import * as THREE from './three.js';
import { rng, clamp, lerp, GLSL_NOISE } from './noise.js';
import { dist, field, mesh, gradient } from './sculpt.js';

// ---------- skeleton ----------
const B = {};
const BONES = [
  // name, parent, bind position
  ['root', null, [0, 0.56, -0.28]],
  ['hips', 'root', [0, 0.56, -0.28]],
  ['spine', 'hips', [0, 0.57, -0.10]],
  ['chest', 'spine', [0, 0.57, 0.08]],
  ['neck', 'chest', [0, 0.62, 0.25]],
  ['neck2', 'neck', [0, 0.73, 0.35]],
  ['head', 'neck2', [0, 0.82, 0.425]],
  ['jaw', 'head', [0, 0.805, 0.485]],
  ['earL', 'head', [0.050, 0.888, 0.436]],
  ['earR', 'head', [-0.050, 0.888, 0.436]],
  ['tail1', 'hips', [0, 0.605, -0.37]],
  ['tail2', 'tail1', [0, 0.69, -0.45]],
  ['tail3', 'tail2', [0, 0.79, -0.465]],
  ['tail4', 'tail3', [0, 0.87, -0.41]],
  ['flU', 'chest', [0.082, 0.53, 0.235]], ['flL', 'flU', [0.09, 0.35, 0.155]], ['flP', 'flL', [0.085, 0.16, 0.195]],
  ['frU', 'chest', [-0.082, 0.53, 0.235]], ['frL', 'frU', [-0.09, 0.35, 0.155]], ['frP', 'frL', [-0.085, 0.16, 0.195]],
  ['hlU', 'hips', [0.07, 0.555, -0.27]], ['hlL', 'hlU', [0.095, 0.38, -0.187]], ['hlP', 'hlL', [0.088, 0.185, -0.37]],
  ['hrU', 'hips', [-0.07, 0.555, -0.27]], ['hrL', 'hrU', [-0.095, 0.38, -0.187]], ['hrP', 'hrL', [-0.088, 0.185, -0.37]],
];
BONES.forEach(([n], i) => { B[n] = i; });
const bindPos = Object.fromEntries(BONES.map(([n, , p]) => [n, p]));

// ---------- sculpt ----------
// Rounded cones (see sculpt.js) tied to a bone. flow, len and lift describe the fur that grows there.
function shape(bone, a, b, ra, rb, o = {}) {
  return { bone: B[bone], a, b, ra, rb, k: o.k ?? .03, sx: o.sx ?? 1, sz: o.sz ?? 1, tau: o.tau ?? .014, flow: o.flow ?? [0, -1, -.2], len: o.len ?? .03, lift: o.lift ?? .3, dens: o.dens ?? 1 };
}
const both = (f) => [f(1, 'l'), f(-1, 'r')].flat();

const BODY = [
  shape('chest', [0, .530, .205], [0, .545, .05], .137, .132, { sx: .80, k: .05, tau: .03, flow: [0, -.45, -1], len: .045, lift: .25 }),
  shape('chest', [0, .50, .285], [0, .445, .15], .070, .070, { sx: .85, k: .05, tau: .03, flow: [0, -1, .25], len: .055, lift: .45, dens: 1.4 }),
  shape('spine', [0, .548, .05], [0, .565, -.13], .128, .108, { sx: .80, k: .05, tau: .035, flow: [0, -.4, -1], len: .042, lift: .22 }),
  shape('hips', [0, .565, -.13], [0, .556, -.30], .108, .099, { sx: .86, k: .05, tau: .03, flow: [0, -.5, -1], len: .045, lift: .25 }),
  shape('neck', [0, .60, .235], [0, .725, .345], .108, .098, { k: .05, tau: .028, flow: [0, -.85, -.5], len: .062, lift: .42, dens: 1.5 }),
  shape('neck2', [0, .725, .345], [0, .815, .415], .098, .076, { k: .05, tau: .02, flow: [0, -.8, -.65], len: .060, lift: .45, dens: 1.5 }),
  ...both((s, c) => [
    shape('chest', [s * .066, .61, .20], [s * .08, .53, .235], .060, .058, { k: .045, flow: [0, -1, -.5], len: .035 }),
    shape(`f${c}U`, [s * .082, .53, .235], [s * .09, .35, .155], .056, .038, { k: .035, flow: [0, -1, -.35], len: .034 }),
    shape(`f${c}L`, [s * .09, .35, .155], [s * .085, .16, .195], .040, .0265, { k: .02, flow: [0, -1, -.5], len: .024, lift: .25 }),
    shape(`f${c}P`, [s * .085, .16, .195], [s * .085, .045, .215], .0260, .0250, { k: .02, flow: [0, -1, -.1], len: .014, lift: .2, dens: .5 }),
    shape(`f${c}P`, [s * .085, .031, .212], [s * .085, .028, .254], .0320, .0285, { k: .014, flow: [0, -.3, 1], len: .010, lift: .2, dens: .4 }),
    shape(`h${c}U`, [s * .062, .545, -.265], [s * .092, .385, -.19], .092, .052, { sx: .82, k: .04, flow: [0, -.9, -.8], len: .050, lift: .3, dens: 1.2 }),
    shape(`h${c}L`, [s * .092, .385, -.19], [s * .088, .185, -.37], .052, .0250, { k: .025, flow: [0, -.8, -1], len: .036, lift: .3 }),
    shape(`h${c}P`, [s * .088, .185, -.37], [s * .088, .045, -.345], .0245, .0235, { k: .018, flow: [0, -1, -.1], len: .014, lift: .2, dens: .5 }),
    shape(`h${c}P`, [s * .088, .030, -.348], [s * .088, .027, -.308], .0305, .0275, { k: .014, flow: [0, -.3, 1], len: .010, lift: .2, dens: .4 }),
  ]),
];

const HEAD = [
  shape('head', [0, .855, .435], [0, .859, .480], .064, .057, { sx: 1.22, k: .024, flow: [0, .1, -1], len: .024, lift: .2 }),
  shape('head', [0, .800, .405], [0, .815, .430], .070, .066, { sx: 1.0, k: .03, flow: [0, -.8, -.8], len: .050, lift: .45, dens: 1.3 }),
  shape('head', [0, .842, .515], [0, .824, .622], .034, .0215, { sx: .92, k: .022, flow: [0, .2, -1], len: .008, lift: .1, dens: .4 }),
  shape('head', [0, .815, .52], [0, .8075, .628], .037, .0245, { sx: 1.04, k: .016, flow: [0, -.2, -1], len: .010, lift: .12, dens: .4 }),
  shape('head', [0, .8275, .640], [0, .8265, .646], .0150, .0135, { sx: 1.12, k: .005, len: 0, dens: 0 }),
  ...both((s) => [
    shape('head', [s * .046, .822, .448], [s * .032, .815, .502], .045, .034, { k: .024, flow: [s * .5, -.6, -.9], len: .040, lift: .4, dens: 1.5 }),
    shape('head', [s * .036, .879, .497], [s * .014, .871, .522], .021, .017, { k: .018, flow: [0, .4, -1], len: .012, lift: .15, dens: .6 }),
  ]),
];
const EARS = both((s, c) => [
  shape(c === 'l' ? 'earL' : 'earR', [s * .050, .888, .436], [s * .074, .982, .428], .0360, .0050, { sz: .40, k: .012, flow: [0, 1, -.2], len: .014, lift: .2, dens: .8 }),
]);
const JAW = [
  shape('jaw', [0, .789, .485], [0, .781, .598], .0270, .0150, { sx: 1.02, k: .01, flow: [0, -.6, -1], len: .014, lift: .25, dens: .7 }),
];
const TAIL = [
  shape('tail1', bindPos.tail1, bindPos.tail2, .030, .042, { k: .03, tau: .02, flow: [0, .7, -.75], len: .060, lift: .5, dens: 1.7 }),
  shape('tail2', bindPos.tail2, bindPos.tail3, .042, .046, { k: .03, tau: .02, flow: [0, 1, -.2], len: .070, lift: .5, dens: 1.8 }),
  shape('tail3', bindPos.tail3, bindPos.tail4, .046, .038, { k: .03, tau: .02, flow: [0, .85, .5], len: .070, lift: .5, dens: 1.8 }),
  shape('tail4', bindPos.tail4, [0, .895, -.325], .038, .010, { k: .03, tau: .02, flow: [0, .25, 1], len: .060, lift: .4, dens: 1.8 }),
];

function weights(shapes, x, y, z) {
  const w = new Map(); let min = 1e9; const ds = shapes.map((s) => { const d = dist(s, x, y, z); min = Math.min(min, d); return d; });
  shapes.forEach((s, i) => { const v = Math.exp(-(ds[i] - min) / s.tau); w.set(s.bone, (w.get(s.bone) || 0) + v); });
  const top = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = top.reduce((s, t) => s + t[1], 0);
  while (top.length < 4) top.push([0, 0]);
  return top.map(([b, v]) => [b, v / sum]);
}

export const PART = { body: 0, head: 1, tail: 2, jaw: 3, ear: 4 };
export const SHAPES = { body: BODY, head: HEAD, ears: EARS, jaw: JAW, tail: TAIL };

// Builds one merged geometry. detail scales mesh density, fur scales tuft count.
// strand < 1 makes finer hairs for close-ups; keep(x, y, z) can skip fur the camera never sees.
export function buildDogGeometry({ detail = 1, fur = 1, seed = 5, strand = 1, counts = [5200, 1500, 260, 90, 1500], keep = null, close = false, tail = true } = {}) {
  const P = [], N = [], SI = [], SW = [], F = [], IDX = []; let nv = 0;
  const R = rng(seed);
  const add = (x, y, z, nx, ny, nz, w, o, part, tuft, rnd, len) => { P.push(x, y, z); N.push(nx, ny, nz); for (let i = 0; i < 4; i++) { SI.push(w[o + i * 2]); SW.push(w[o + i * 2 + 1]); } F.push(part, tuft, rnd, len); return nv++; };
  for (const [gi, [shapes, cell, part]] of [[BODY, .0135, 0], [HEAD, .0068, 1], [EARS, .0056, 4], [JAW, .0068, 3], [TAIL, .013, 2]].entries()) {
    if (part === 2 && !tail) continue;
    const m = mesh(shapes, cell / detail), base = nv, n = m.pos.length / 3;
    // Per vertex: normal, skin weights, and which way the coat lies there.
    const vn = new Float32Array(n * 3), vw = new Float32Array(n * 8), vf = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      let x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
      const g = gradient(shapes, x, y, z), d = field(shapes, x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; m.pos[i * 3] = x; m.pos[i * 3 + 1] = y; m.pos[i * 3 + 2] = z; vn.set(g, i * 3);
      weights(shapes, x, y, z).forEach(([q, v], j) => { vw[i * 8 + j * 2] = q; vw[i * 8 + j * 2 + 1] = v; });
      let min = 1e9, tw = 0; const ds = shapes.map((s) => { const e = dist(s, x, y, z); min = Math.min(min, e); return e; }), f = [0, 0, 0, 0, 0, 0];
      shapes.forEach((s, j) => { const w = Math.exp(-(ds[j] - min) / .012); tw += w; f[0] += s.flow[0] * w; f[1] += s.flow[1] * w; f[2] += s.flow[2] * w; f[3] += s.len * w; f[4] += s.lift * w; f[5] += s.dens * w; });
      vf.set([f[0], f[1], f[2], f[3] / tw, f[4] / tw, f[5] / tw], i * 6);
      add(x, y, z, g[0], g[1], g[2], vw, i * 8, part, 0, .5, 0);
    }
    for (const t of m.tri) IDX.push(base + t);
    // Fur: thin leaves rooted on the surface, combed along the coat.
    const T = m.tri, V = m.pos, area = new Float32Array(T.length / 3); let sum = 0;
    for (let i = 0; i < T.length; i += 3) {
      const [a, b, c] = [T[i] * 3, T[i + 1] * 3, T[i + 2] * 3], ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], wx = V[c] - V[a], wy = V[c + 1] - V[a + 1], wz = V[c + 2] - V[a + 2];
      if (!keep || keep(V[a], V[a + 1], V[a + 2])) sum += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2; area[i / 3] = sum;
    }
    const count = Math.round(counts[gi] * fur), W3 = [0, 0, 0], mix3 = (arr, st, o) => arr[W3[0] * st + o] * bw[0] + arr[W3[1] * st + o] * bw[1] + arr[W3[2] * st + o] * bw[2], bw = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const r = R() * sum; let l = 0, h = area.length - 1; while (l < h) { const q = (l + h) >> 1; area[q] < r ? l = q + 1 : h = q; }
      let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } bw[0] = 1 - u - v; bw[1] = u; bw[2] = v; for (let j = 0; j < 3; j++) W3[j] = T[l * 3 + j];
      let len = mix3(vf, 6, 3), dens = mix3(vf, 6, 5); if (close && len > .003) { dens = Math.max(dens, 1.5); len = Math.max(len * .92, .0085); }
      const lift = mix3(vf, 6, 4), px = mix3(V, 3, 0), py = mix3(V, 3, 1), pz = mix3(V, 3, 2);
      if (len < .004 || R() > dens / 1.8 || py < .012 || (part === 1 && Math.hypot(px * .95, py - .8275, (pz - .6455) * .8) < .0215)) continue;   // no hair on the nose
      let nx = mix3(vn, 3, 0), ny = mix3(vn, 3, 1), nz = mix3(vn, 3, 2); const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      let fx = mix3(vf, 6, 0), fy = mix3(vf, 6, 1), fz = mix3(vf, 6, 2); const fl0 = Math.hypot(fx, fy, fz) || 1; fx = fx / fl0 + (R() - .5) * .45; fy = fy / fl0 + (R() - .5) * .45; fz = fz / fl0 + (R() - .5) * .45;
      const dn = fx * nx + fy * ny + fz * nz; fx -= nx * dn; fy -= ny * dn; fz -= nz * dn; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
      const sx = ny * fz - nz * fy, sy = nz * fx - nx * fz, sz = nx * fy - ny * fx, L = len * (.65 + R() * .8), up = lift * (.5 + R()) * L, wd = Math.min(.016, .006 + len * .13) * (.7 + R() * .6) * strand, rnd = R(), wo = W3[bw[0] > bw[1] ? (bw[0] > bw[2] ? 0 : 2) : (bw[1] > bw[2] ? 1 : 2)] * 8;
      const sink = Math.min(.003, len * .05), q = (al, sd, hi, tf) => add(px - nx * sink + fx * al * L + sx * sd * wd + nx * hi, py - ny * sink + fy * al * L + sy * sd * wd + ny * hi, pz - nz * sink + fz * al * L + sz * sd * wd + nz * hi, nx, ny, nz, vw, wo, part, tf, rnd, L);
      const i0 = q(-.12, -1, 0, .02), i1 = q(-.12, 1, 0, .02), i2 = q(.5, -.72, up * .62, .55), i3 = q(.5, .72, up * .62, .55), i4 = q(1, 0, up * .75, 1);
      IDX.push(i0, i1, i3, i0, i3, i2, i2, i3, i4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  g.setAttribute('aFur', new THREE.Float32BufferAttribute(F, 4)); g.setIndex(IDX);
  return g;
}

let shared; // one geometry for every ordinary dog
export const dogGeometry = () => (shared ??= buildDogGeometry({ detail: .85, fur: .78 }));

// ---------- coat ----------
export const COAT_GLSL = GLSL_NOISE + /* glsl */`
uniform vec3 uDark, uMid, uLight, uHarness, uSkin;
uniform vec4 uMark;   // saddle height, face mask, patchiness, seed
uniform float uFrost, uTorn, uStraps, uStrand, uBib;
float seg2(vec2 p, vec2 a, vec2 b){ vec2 q = p-a, d = b-a; return length(q - d*clamp(dot(q,d)/dot(d,d), 0., 1.)); }
float curve6(float u, float a, float b, float c, float d, float e, float f){ // values at u = 0, .012, .028, .048, .064, .084
  return u<.012 ? mix(a,b,u/.012) : u<.028 ? mix(b,c,(u-.012)/.016) : u<.048 ? mix(c,d,(u-.028)/.020) : u<.064 ? mix(d,e,(u-.048)/.016) : mix(e,f,clamp((u-.064)/.02,0.,1.)); }
vec3 coat(vec3 b, vec3 n, float part, float tuft, float rnd){
  vec3 q = b + uMark.w * vec3(3.1, 1.7, 2.3);
  float streak = fbm(q * vec3(60., 20., 34.)) - .44, blot = fbm(q * vec3(10., 9., 7.)) - .44, w;
  float u = abs(b.x);
  vec3 c;
  if (part < .5) {                                   // body, neck, legs
    float back = b.y - (uMark.x + .02 * sin(b.z * 11. + uMark.w));
    float nape = dot(b - vec3(0., .655, .315), vec3(0., .76, -.65)) + .035;
    float onNeck = smoothstep(.60, .70, b.y) * smoothstep(.14, .24, b.z);
    float d = mix(back, nape, onNeck);
    d = max(d, .035 - abs(length((b - vec3(b.x, .47, -.24)).yz) - .02) * .9 - (1. - uMark.z) * .1);   // thigh patch on patchy dogs
    w = smoothstep(.040, -.040, d + streak * .11 + blot * .16 * uMark.z);
    w = max(w, smoothstep(.40, .33, b.y + streak * .05)) * mix(1., uBib, smoothstep(.34, .46, b.y));
  } else if (part < 1.5) {                           // face
    float edge = curve6(u, .836, .866, .8985, .884, .852, .812) + (1. - uMark.y) * .05;
    float side = smoothstep(.47, .43, b.z);
    edge = mix(edge, .815, side);
    w = smoothstep(.0065, -.0065, b.y - edge + streak * .020 + blot * .012);
    w = mix(w, 0., side * smoothstep(.80, .83, b.y));
    float bridge = smoothstep(.0125, .0075, u + streak * .008) * smoothstep(.819, .830, b.y) * smoothstep(.632, .60, b.z) * step(.5, uMark.y);
    w *= 1. - bridge * .75;
  } else if (part < 2.5) {                           // tail: pale underside and tip
    float tip = smoothstep(-.385, -.335, b.z + streak * .05) * step(.8, b.y);
    w = max(tip, smoothstep(-.43, -.39, b.z + streak * .05 + blot * .03) * smoothstep(.86, .80, b.y + streak * .06));
  } else if (part < 3.5) w = 1.;
  else {                                             // ears
    float front = smoothstep(.431, .436, b.z), rim = u - (.050 + (b.y - .888) * .255), hw = mix(.025, .002, clamp((b.y - .880) / .098, 0., 1.));
    w = front * smoothstep(hw, hw * .55, abs(rim)) * .82;
  }
  c = w < .5 ? mix(uDark, uMid, w * 2.) : mix(uMid, uLight, w * 2. - 1.);
  if (part > 3.5) c = mix(c, uSkin, w * .45);
  c *= .86 + streak * .75 + (rnd - .5) * .22 + tuft * .14;          // strands
  if (uStrand > .5) { c *= tuft > .001 ? mix(.42, 1.28, tuft) * (.72 + .56 * rnd) : .55; if (rnd > .955) c += vec3(.16) * tuft; }   // close-up: dark roots, bright tips, stray grey hairs
  if (part > .5 && part < 1.5) {
    vec2 e = vec2(u - .0365, b.y - .8545); e.y -= e.x * .28;          // almond eye rim, tilted
    float rim = length(e * vec2(1., 1.45)); 
    c = mix(c, uDark * .16, smoothstep(.0175, .0140, rim) * step(.47, b.z));
    float nose = length((b - vec3(b.x*.2, .8275, .6455)) * vec3(.95, 1., .8));
    float leather = smoothstep(.0205, .0175, nose) * step(tuft, .001);
    vec3 nc = vec3(.018, .016, .018) + .05 * smoothstep(.5, .9, n.y);
    if (uStrand > .5) { vec2 h = vec2(u - .0088 - (b.y - .8265) * .35, b.y - .8262); nc = vec3(.020, .018, .021) * (.8 + .5 * h31(floor(b * 900.)));
      nc += vec3(.34, .38, .44) * pow(max(0., dot(n, normalize(vec3(.25, .80, .55)))), 22.); nc *= 1. - .93 * smoothstep(.0052, .0030, length(h * vec2(1., 1.25))); nc *= 1. - .6 * smoothstep(.0012, .0005, u) * step(b.y, .8265); }
    c = mix(c, nc, leather);
    c = mix(c, uDark * .2, smoothstep(.0035, .001, abs(b.y - (.7985 + max(0., .6 - b.z) * .05))) * smoothstep(.50, .53, b.z) * .8);
  }
  if (part > 2.5 && part < 3.5) c = mix(c, uDark * .15, smoothstep(.788, .794, b.y));
  if (part < .5 && uStraps > .5) {                   // harness webbing
    float s = 1.;
    float loop = abs(dot(b - vec3(0., .652, .292), vec3(0., .60, .80)));
    if (b.z > .14 && b.y > .50) s = min(s, loop);
    if (u > .045) { s = min(s, seg2(b.zy, vec2(.24, .615), vec2(.02, .575))); s = min(s, seg2(b.zy, vec2(.02, .575), vec2(-.34, .615))); }
    if (b.y > .40 && b.y < .70) s = min(s, abs(b.z - .055 - (b.y - .575) * .25));
    if (b.y > .60 && b.z < .2) s = min(s, abs(u - .012 - .05 * abs(sin((b.z - .2) * 5.8))));
    if (b.z > .12 && b.y < .60) s = min(s, u);
    float strap = smoothstep(.0135, .0105, s), edge = smoothstep(.0175, .0135, s) - strap;
    c = mix(c, c * .35, edge * .8); c = mix(c, uHarness * (.82 + .3 * streak), strap);
  }
  float up = smoothstep(.35, .95, n.y);
  c = mix(c, vec3(.80, .86, .95), up * smoothstep(.52, .66, fbm(b * 46. + uMark.w) + uFrost * .42 - .22) * step(.01, uFrost));
  return c;
}`;

const V3 = (hex) => new THREE.Color(hex);
export function coatUniforms(o = {}) {
  return {
    uDark: { value: V3(o.dark ?? '#23262e') }, uMid: { value: V3(o.mid ?? '#6b7078') }, uLight: { value: V3(o.light ?? '#e9e6dc') },
    uHarness: { value: V3(o.harness ?? '#e4572e') }, uSkin: { value: V3(o.skin ?? '#8d5a55') },
    uMark: { value: new THREE.Vector4(o.saddle ?? .53, o.mask ?? 1, o.patch ?? .3, o.seed ?? 1) },
    uStrand: { value: o.strand ? 1 : 0 }, uBib: { value: o.bib ?? 1 }, uSwirl: { value: new THREE.Vector4() }, uFrost: { value: o.frost ?? 0 }, uTorn: { value: o.torn ? 1 : 0 }, uStraps: { value: o.straps === false ? 0 : 1 },
  };
}

// Injects the coat into any lit three.js material.
export function coatMaterial(look = {}, Base = THREE.MeshLambertMaterial, params = {}) {
  const u = coatUniforms(look), m = new Base({ side: THREE.DoubleSide, ...params });
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aFur; uniform vec4 uSwirl; varying vec3 vBind, vBindN; varying vec3 vFur;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vBind = position; vBindN = normal; vFur = aFur.xyz;
      if (uSwirl.x != 0.) { vec2 q = position.xy - vec2(0., .82); float a = aFur.y * aFur.y * aFur.w * (.7 + aFur.z * .6);   // hair trails the shake
        transformed.xy += vec2(-q.y, q.x) / max(.04, length(q)) * uSwirl.x * a; transformed.xy += normalize(q + 1e-4) * abs(uSwirl.x) * a * .45; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBind, vBindN; varying vec3 vFur;\n${COAT_GLSL}`)
      .replace('#include <color_fragment>', `
      if (uTorn > .5 && vFur.x > 3.5 && vBind.x > 0.) {   // the lead dog's bitten ear
        vec2 e = vec2(vBind.x, vBind.y); if (e.x > .064 + abs(e.y - .940) * .95 || e.y > .966 + (e.x - .066) * 1.4) discard; }
      diffuseColor.rgb = coat(vBind, normalize(vBindN), vFur.x, vFur.y, vFur.z);`)
      // Fur leaves use the skin's normal on both sides.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif');
  };
  return m;
}

// ---------- the dog ----------
const eyeGeo = new THREE.SphereGeometry(.0132, 16, 12);
export const HEAD_SCALE = 1.17;
const eyeSpot = (() => { // first point where a line from the front meets the face
  const x = .0365, y = .8545; let z = .60; while (field(HEAD, x, y, z) > 0 && z > .4) z -= .0005;
  return { p: [x, y, z], n: gradient(HEAD, x, y, z) };
})();
function eyeMaterial(color) {
  return new THREE.ShaderMaterial({
    uniforms: { uIris: { value: V3(color) }, uLit: { value: 1 }, uGlow: { value: 0 }, uShine: { value: V3(color) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uIris, uShine; uniform float uLit, uGlow; varying vec3 vP;
      void main(){ vec3 p = normalize(vP); float r = length(p.xy) + step(p.z, 0.) * 2.;
        vec3 c = mix(uIris * (1.15 - r * .7), vec3(.01), smoothstep(.62, .74, r)); c = mix(vec3(.006), c, smoothstep(.27, .33, r));
        c = mix(c, vec3(1.), smoothstep(.17, .11, length(p.xy - vec2(.28, .34)))); c *= uLit;
        c = mix(c, uShine * (1.9 - r * 1.1), uGlow * smoothstep(1.05, .8, r)); gl_FragColor = vec4(c, 1.); }`,
  });
}

function tongueGeometry() {
  const g = new THREE.BoxGeometry(.026, .0055, .085, 6, 1, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i) + .0425; const t = z / .085;
    x *= 1 - Math.pow(Math.max(0, t - .72) / .28, 2) * .62; y += Math.abs(x) * .22 * (1 - t * .5);
    const bend = Math.max(0, t - .42) * 2.1, r = .034;       // hangs over the front teeth
    if (bend > 0) { const c = bend; y += -r * (1 - Math.cos(c)) - Math.sin(c) * .004; z = .0357 + r * Math.sin(c); }
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g;
}
const tongueGeo = tongueGeometry();

export class Dog {
  constructor(look = {}, opt = {}) {
    this.look = look;
    this.group = new THREE.Group();
    this.bones = BONES.map(([name, parent, p]) => {
      const b = new THREE.Bone(); b.name = name;
      const q = parent ? bindPos[parent] : [0, 0, 0];
      b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);  b.userData.rest = b.position.clone(); return b;
    });
    BONES.forEach(([, parent], i) => (parent ? this.bones[B[parent]] : this.group).add(this.bones[i]));
    this.b = Object.fromEntries(BONES.map(([n], i) => [n, this.bones[i]]));
    this.material = opt.material ?? coatMaterial(look);
    this.mesh = new THREE.SkinnedMesh(opt.geometry ?? dogGeometry(), this.material);
    this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.group.add(this.mesh); this.group.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    for (const n of ['neck2', 'head']) this.b[n].userData.rest.multiplyScalar(.78);   // a thick, short neck
    this.eyes = [1, -1].map((s) => {
      const m = new THREE.Mesh(eyeGeo, eyeMaterial((s > 0 ? look.eyeL : look.eyeR) ?? look.eye ?? '#7fc4e8'));
      const h = bindPos.head, { p, n } = eyeSpot;
      m.position.set(s * (p[0] - n[0] * .0075), p[1] - n[1] * .0075 - h[1], p[2] - n[2] * .0075 - h[2]);
      m.rotation.order = 'YXZ'; m.rotation.set(-n[1] * .3, s * n[0] * .75, s * .26);
      this.b.head.add(m); return m;
    });
    this.tongue = new THREE.Mesh(tongueGeo, new THREE.MeshLambertMaterial({ color: '#d4606c', emissive: '#3a0f14' }));
    const j = bindPos.jaw; this.tongue.position.set(.004 - j[0], .8065 - j[1], .557 - j[2]); this.b.jaw.add(this.tongue); this.tongue.visible = false;
    this.group.scale.setScalar(look.size ?? 1);
    this.reset(); this.blink(0);
  }
  reset() { for (const b of this.bones) { b.position.copy(b.userData.rest); b.rotation.set(0, 0, 0); b.scale.setScalar(1); } this.b.head.scale.setScalar(HEAD_SCALE); if (this.look.torn) this.b.earL.rotation.z = -.12; return this; }
  blink(k) { for (const e of this.eyes) e.scale.set(1.08, .84 * Math.max(.05, 1 - k), 1); }
  // jaw 0..1
  mouth(k, tongue = 0) { this.b.jaw.rotation.x = k * .42; this.tongue.visible = tongue > .02; this.tongue.scale.set(1, 1, .35 + tongue * .65); }
  head(yaw = 0, pitch = 0, roll = 0) {
    const level = -this.b.neck.rotation.x;                 // cancel the neck's lean so 0 looks straight ahead
    this.b.neck2.rotation.set(pitch * .35, yaw * .4, 0); this.b.head.rotation.set(level + pitch * .65, yaw * .6, roll);
  }
  ears(l = 0, r = l, out = 0) { this.b.earL.rotation.set(l, 0, -out - (this.look.torn ? .1 : 0)); this.b.earR.rotation.set(r, 0, out); }
  tail(curl = 0, wag = 0) { for (const n of ['tail1', 'tail2', 'tail3', 'tail4']) this.b[n].rotation.set(curl, 0, wag); }

  // Plant a paw. leg: 'fl' 'fr' 'hl' 'hr'. (z, y) is where the pad sits in dog space, ang tips the foot.
  plant(leg, z, y, ang = 0, splay = 0) {
    const up = this.b[leg + 'U'], lo = this.b[leg + 'L'], pw = this.b[leg + 'P'], hind = leg[0] === 'h';
    const J = [bindPos[leg + 'U'], bindPos[leg + 'L'], bindPos[leg + 'P']];
    this.group.updateMatrixWorld(true);
    // Work in the parent's frame, in the side plane.
    const inv = new THREE.Matrix4().copy(up.parent.matrixWorld).invert().multiply(this.group.matrixWorld);
    const rest = hind ? [.0, -.348 + .026] : [.0, .212 + .026];       // pad centre at bind
    const foot = [rest[0] - J[2][1], rest[1] - J[2][2]];               // ankle -> pad (y, z)
    const c = Math.cos(ang), s = Math.sin(ang), fy = foot[0] * c - foot[1] * s, fz = foot[0] * s + foot[1] * c;
    const T = new THREE.Vector3(J[2][0], y - fy, z - fz).applyMatrix4(inv);
    const S = up.position; let dy = T.y - S.y, dz = T.z - S.z;
    const l1 = Math.hypot(J[1][1] - J[0][1], J[1][2] - J[0][2]), l2 = Math.hypot(J[2][1] - J[1][1], J[2][2] - J[1][2]);
    const D = clamp(Math.hypot(dy, dz), Math.abs(l1 - l2) + .01, (l1 + l2) * .999);
    const dir = Math.atan2(dz, dy), a1 = Math.acos(clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1)), bend = hind ? -1 : 1;
    const ang1 = dir + a1 * bend;                                       // knee forward, elbow back
    const ey = Math.cos(ang1) * l1, ez = Math.sin(ang1) * l1, k = D / Math.hypot(dy, dz), ang2 = Math.atan2(dz * k - ez, dy * k - ey);
    const b1 = Math.atan2(J[1][2] - J[0][2], J[1][1] - J[0][1]), b2 = Math.atan2(J[2][2] - J[1][2], J[2][1] - J[1][1]);
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), r1 = wrap(ang1 - b1), r2 = wrap(ang2 - b2);
    up.rotation.set(r1, 0, splay); lo.rotation.x = wrap(r2 - r1);
    // Keep the foot's own angle independent of the leg above it.
    let body = 0; for (let p = up.parent; p && p !== this.group; p = p.parent) body += p.rotation.x;
    pw.rotation.x = wrap(ang - r2 - body);
  }
}

// ---------- poses ----------
const FL = .238, HL = -.322; // where the pads rest at bind

export function standing(dog, o = {}) {
  dog.reset();
  const { crouch = 0, lean = 0, breathe = 0 } = o;
  dog.b.root.position.y += -crouch; dog.b.root.position.z += lean;
  dog.b.chest.scale.set(1 + breathe * .025, 1 + breathe * .018, 1);
  dog.b.neck.rotation.x = .20 + (o.neck ?? 0);
  for (const [l, z] of [['fl', FL], ['fr', FL], ['hl', HL], ['hr', HL]]) dog.plant(l, z + (o[l] ?? 0), 0);
}

// Cyclic Catmull-Rom through [phase, ...values] keys.
function cyc(keys, p) {
  p -= Math.floor(p); const n = keys.length; let i = 0; while (i < n - 1 && keys[i + 1][0] <= p) i++;
  const k = (j) => { const w = Math.floor(j / n), q = keys[((j % n) + n) % n]; return [q[0] + w, ...q.slice(1)]; };
  const a = k(i - 1), b = k(i), c = k(i + 1), d = k(i + 2), t = (p - b[0]) / (c[0] - b[0]);
  return b.slice(1).map((v, j) => {
    const m1 = (c[j + 1] - a[j + 1]) / (c[0] - a[0]) * (c[0] - b[0]), m2 = (d[j + 1] - b[j + 1]) / (d[0] - b[0]) * (c[0] - b[0]);
    const t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c[j + 1] + (t3 - t2) * m2;
  });
}
// phase, z from the joint, height, foot angle
const FORE = [[0, .27, 0, -.35], [.13, .03, 0, .05], [.25, -.22, .012, .75], [.36, -.23, .15, 1.75], [.53, -.04, .20, 1.7], [.71, .20, .185, .5], [.88, .345, .085, -.45]];
const HIND = [[0, .25, 0, -.30], [.14, .0, 0, .05], [.29, -.30, .02, .75], [.40, -.39, .105, 1.10], [.57, -.20, .115, .95], [.75, .10, .085, .25], [.90, .28, .045, -.30]];

// A sled dog's lope. p is the stride phase, amt 0..1 how hard it is running.
export function running(dog, p, o = {}) {
  const { amt = 1, low = 0, reach = 1, headUp = 0, pull = 0 } = o, TAU = Math.PI * 2;
  dog.reset();
  const flex = Math.cos(TAU * (p - .93)) * amt;                 // 1 gathered, -1 stretched
  const pitch = Math.sin(TAU * (p - .06)) * .10 * amt + pull * .10;
  dog.b.root.position.y += -.050 - low + .024 * Math.cos(TAU * 2 * (p - .92)) * amt;
  dog.b.root.rotation.x = -pitch * .8 + pull * .12;
  dog.b.hips.rotation.x = -flex * .20; dog.b.spine.rotation.x = flex * .20 + .02; dog.b.chest.rotation.x = flex * .17;
  dog.b.neck.rotation.x = -flex * .10 + pitch * .5 + .42 - headUp * .5; dog.b.neck2.rotation.x = -flex * .05 + .12 - headUp * .2; dog.b.head.rotation.x = pitch * .4 - .42 - flex * .05 + headUp * .35;
  dog.ears(-.45 - .12 * Math.sin(TAU * (p - .2)), -.5 - .12 * Math.sin(TAU * (p - .26)), .10);
  [-.95, -.5, -.42, -.30].forEach((r, i) => { dog.b['tail' + (i + 1)].rotation.x = r + .13 * Math.sin(TAU * (p - .1 - i * .12)) * amt; });
  const fz = .235 + flex * -.01, hz = -.27;
  for (const [l, off] of [['fr', .46], ['fl', .585]]) { const [z, y, a] = cyc(FORE, p - off); dog.plant(l, fz + z * reach, y, a); }
  for (const [l, off] of [['hl', 0], ['hr', .11]]) { const [z, y, a] = cyc(HIND, p - off); dog.plant(l, hz + z * reach, y, a); }
}

// Sat back on its haunches.
export function sitting(dog, k = 1, o = {}) {
  dog.reset();
  const r = dog.b.root; r.position.y -= .335 * k; r.position.z += .02 * k; r.rotation.x = -.80 * k;
  dog.b.spine.rotation.x = .06 * k; dog.b.chest.rotation.x = .10 * k; dog.b.neck.rotation.x = .12 * k; dog.b.neck2.rotation.x = .20 * k; dog.b.head.rotation.x = .36 * k + (o.nod ?? 0);
  dog.b.tail1.rotation.x = -.9 * k; dog.b.tail2.rotation.x = .1;
  for (const l of ['fl', 'fr']) dog.plant(l, lerp(FL, .165, k), 0, .0);
  for (const l of ['hl', 'hr']) dog.plant(l, lerp(HL, -.055, k), 0, 0, (l === 'hl' ? 1 : -1) * .22 * k);
}

// ---------- the team ----------
// Real teams are mixed: rust, black, cream, wolf grey. Lead dog first.
export const TEAM = [
  { name: 'lead', dark: '#15171c', mid: '#565a63', light: '#d9d5ca', saddle: .50, mask: 1, patch: .55, seed: 2.3, eyeL: '#8fd0f0', eyeR: '#c98a35', torn: true, size: 1.04 },
  { name: 'rust', dark: '#6e3a1f', mid: '#b98357', light: '#efe6d6', saddle: .535, mask: 1, patch: .25, seed: 5.1, eye: '#b57a2c', size: .97 },
  { name: 'grey', dark: '#4a525e', mid: '#8f98a3', light: '#ebeae4', saddle: .545, mask: 1, patch: .2, seed: 8.7, eye: '#8fd0f0', size: 1.0 },
  { name: 'cream', dark: '#b7a78c', mid: '#d6cab4', light: '#efeadd', saddle: .57, mask: .4, patch: .5, seed: 1.4, eye: '#7a5526', size: .95 },
  { name: 'black', dark: '#111216', mid: '#22242a', light: '#5a5550', saddle: .42, mask: .15, patch: .3, seed: 4.2, eye: '#c98a35', size: 1.05 },
  { name: 'pied', dark: '#2c241f', mid: '#a59a8c', light: '#efece3', saddle: .60, mask: .8, patch: 1.0, seed: 9.3, eyeL: '#7a5526', eyeR: '#7a5526', size: 1.02 },
];
