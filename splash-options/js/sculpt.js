// Sculpting with rounded shapes: blend them, then wrap an even mesh around the result.
import * as THREE from './three.js';
import { lerp, noise3 } from './noise.js';

// Each shape is a cone with rounded ends: a -> b with radii ra, rb.
// sx/sz squash it and k is how softly it blends into its neighbours.
export const blob = (a, b, ra, rb = ra, o = {}) => ({ a, b, ra, rb, k: .03, sx: 1, sz: 1, ...o });

export function dist(s, x, y, z) {
  const { a, b, ra, rb, sx, sz } = s;
  // Squash about the shape's own axis start.
  const px = (x - a[0]) / sx, py = y - a[1], pz = (z - a[2]) / sz;
  const bx = (b[0] - a[0]) / sx, by = b[1] - a[1], bz = (b[2] - a[2]) / sz;
  const l2 = bx * bx + by * by + bz * bz, rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2;
  const yy = px * bx + py * by + pz * bz, zz = yy - l2;
  const qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy;
  const x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  let d;
  if (Math.sign(zz) * a2 * z2 > k) d = Math.sqrt(x2 + z2) * il2 - rb;
  else if (Math.sign(yy) * a2 * y2 < k) d = Math.sqrt(x2 + y2) * il2 - ra;
  else d = (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - ra;
  return d * Math.min(1, sx, sz);
}
export function field(shapes, x, y, z) {
  let d = 1e3;
  for (const s of shapes) {
    const e = dist(s, x, y, z), k = s.k;
    const h = Math.max(k - Math.abs(d - e), 0) / k;
    d = Math.min(d, e) - h * h * k * .25;
  }
  return d;
}

// Surface nets: turns the sculpt into an even mesh.
export function mesh(shapes, cell) {
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const s of shapes) for (const [p, r] of [[s.a, s.ra], [s.b, s.rb]]) for (let i = 0; i < 3; i++) {
    lo[i] = Math.min(lo[i], p[i] - r - cell * 3); hi[i] = Math.max(hi[i], p[i] + r + cell * 3);
  }
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1);
  // Keep the grid symmetric about x = 0 so left and right match.
  if (lo[0] < 0 && hi[0] > 0) { const m = Math.ceil(Math.max(-lo[0], hi[0]) / cell); lo[0] = -m * cell; n[0] = 2 * m + 1; }
  const [nx, ny, nz] = n, grid = new Float32Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let l = 0; l < nx; l++, i++)
    grid[i] = field(shapes, lo[0] + l * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], tri = [];
  const at = (x, y, z) => x + nx * (y + ny * z);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let cx = 0, cy = 0, cz = 0, c = 0;
    const v = [];
    for (let i = 0; i < 8; i++) v.push(grid[at(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2 & 1))]);
    for (const [p, q] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) {
      if ((v[p] < 0) === (v[q] < 0)) continue;
      const t = v[p] / (v[p] - v[q]);
      cx += lerp(p & 1, q & 1, t); cy += lerp(p >> 1 & 1, q >> 1 & 1, t); cz += lerp(p >> 2 & 1, q >> 2 & 1, t); c++;
    }
    if (!c) continue;
    id[at(x, y, z)] = pos.length / 3;
    pos.push(lo[0] + (x + cx / c) * cell, lo[1] + (y + cy / c) * cell, lo[2] + (z + cz / c) * cell);
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = grid[at(x, y, z)] < 0;
    const quad = (o, a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; o ? tri.push(a, b, c, a, c, d) : tri.push(a, c, b, a, d, c); };
    if (s !== grid[at(x + 1, y, z)] < 0) quad(s, id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)]);
    if (s !== grid[at(x, y + 1, z)] < 0) quad(s, id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)]);
    if (s !== grid[at(x, y, z + 1)] < 0) quad(s, id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)]);
  }
  return { pos, tri };
}

export function gradient(shapes, x, y, z) {
  const e = .002;
  const n = [field(shapes, x + e, y, z) - field(shapes, x - e, y, z), field(shapes, x, y + e, z) - field(shapes, x, y - e, z), field(shapes, x, y, z + e) - field(shapes, x, y, z - e)];
  const l = Math.hypot(...n) || 1;
  return n.map((c) => c / l);
}


// A plain, unskinned geometry. color(x, y, z, n) may return [r, g, b] for vertex colours.
// rough = [amount, scale] crumples the surface.
export function sculpt(shapes, cell, color, rough) {
  const m = mesh(shapes, cell), n = [], c = [];
  for (let i = 0; i < m.pos.length; i += 3) {
    let [x, y, z] = m.pos.slice(i, i + 3); const g = gradient(shapes, x, y, z), d = field(shapes, x, y, z);
    x -= g[0] * d; y -= g[1] * d; z -= g[2] * d;
    if (rough) { const [a, f] = rough, q = (noise3(x * f, y * f, z * f) - .5) * a + (noise3(x * f * 2.7, y * f * 2.7, z * f * 2.7) - .5) * a * .5; x += g[0] * q; y += g[1] * q; z += g[2] * q; }
    m.pos[i] = x; m.pos[i + 1] = y; m.pos[i + 2] = z; n.push(...g);
    if (color) c.push(...color(x, y, z, g));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  if (color) geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  geo.setIndex(m.tri); if (rough) geo.computeVertexNormals(); return geo;
}

// Sculpt plus hair, for one-off furry things that do not bend. hair(x, y, z, n) -> length (0 for bare skin).
export function fuzzy(shapes, cell, count, color, hair, comb, R, width = .0012) {
  const g = sculpt(shapes, cell, color), p = Array.from(g.attributes.position.array), n = Array.from(g.attributes.normal.array), c = Array.from(g.attributes.color.array), idx = Array.from(g.index.array), T = g.index.array, V = p.slice();
  for (let i = 0; i < count; i++) {
    const t = Math.floor(R() * T.length / 3) * 3, u = R(), v = R() * (1 - u), w = 1 - u - v, at = (arr, k) => arr[T[t] * 3 + k] * w + arr[T[t + 1] * 3 + k] * u + arr[T[t + 2] * 3 + k] * v;
    const P = [at(V, 0), at(V, 1), at(V, 2)], N = gradient(shapes, ...P), L = hair(...P, N) * (.6 + R() * .8); if (L <= 0) continue;
    let f = comb(...P).map((q) => q + (R() - .5) * .5); const d = f[0] * N[0] + f[1] * N[1] + f[2] * N[2]; f = f.map((q, k) => q - N[k] * d); const fl = Math.hypot(...f) || 1; f = f.map((q) => q / fl);
    const S = [N[1] * f[2] - N[2] * f[1], N[2] * f[0] - N[0] * f[2], N[0] * f[1] - N[1] * f[0]], up = .25 + R() * .4, C = color(...P, N), b = p.length / 3, k = .75 + R() * .5;
    for (const [a, s, h, m] of [[-.1, -1, 0, .5], [-.1, 1, 0, .5], [.55, -.7, up * .6, .95], [.55, .7, up * .6, .95], [1, 0, up * .8, 1.25]]) { for (let j = 0; j < 3; j++) p.push(P[j] + f[j] * a * L + S[j] * s * width + N[j] * h * L); n.push(...N); c.push(...C.map((q) => q * m * k)); }
    idx.push(b, b + 1, b + 3, b, b + 3, b + 2, b + 2, b + 3, b + 4);
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); o.setIndex(idx); return o;
}
