// Sculpting with rounded shapes: blend them, then wrap an even mesh around the result.
// Plain arrays in and out, so it can run in a worker.
import { lerp, noise3 } from './noise.js';

// Each shape is a cone with rounded ends: a -> b with radii ra, rb.
// sx/sz squash it and k is how softly it blends into its neighbours.
export const blob = (a, b, ra, rb = ra, o = {}) => ({ a, b, ra, rb, k: .03, sx: 1, sz: 1, ...o });

export function dist(s, x, y, z) {
  const { a, b, ra, rb, sx, sz } = s;
  const px = (x - a[0]) / sx, py = y - a[1], pz = (z - a[2]) / sz, bx = (b[0] - a[0]) / sx, by = b[1] - a[1], bz = (b[2] - a[2]) / sz;
  const l2 = bx * bx + by * by + bz * bz, rr = ra - rb, a2 = l2 - rr * rr, il2 = 1 / l2, yy = px * bx + py * by + pz * bz, zz = yy - l2;
  const qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2, k = Math.sign(rr) * rr * rr * x2;
  let d;
  if (Math.sign(zz) * a2 * z2 > k) d = Math.sqrt(x2 + z2) * il2 - rb;
  else if (Math.sign(yy) * a2 * y2 < k) d = Math.sqrt(x2 + y2) * il2 - ra;
  else d = (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - ra;
  return d * Math.min(1, sx, sz);
}
export function field(shapes, x, y, z) {
  let d = 1e3;
  for (let i = 0; i < shapes.length; i++) { const s = shapes[i], e = dist(s, x, y, z), k = s.k, h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * .25; }
  return d;
}
export function gradient(shapes, x, y, z) {
  const e = .0016, a = field(shapes, x + e, y - e, z - e), b = field(shapes, x - e, y - e, z + e), c = field(shapes, x - e, y + e, z - e), d = field(shapes, x + e, y + e, z + e);
  const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d, l = Math.hypot(gx, gy, gz) || 1; return [gx / l, gy / l, gz / l];
}

const EDGES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
// Surface nets. Whole blocks that cannot touch the surface are skipped.
export function mesh(shapes, cell) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], BL = 4;
  for (const s of shapes) for (const [p, r] of [[s.a, s.ra], [s.b, s.rb]]) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] - r - cell * 3); hi[i] = Math.max(hi[i], p[i] + r + cell * 3); }
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / cell) + 1);
  if (lo[0] < 0 && hi[0] > 0) { const m = Math.ceil(Math.max(-lo[0], hi[0]) / cell); lo[0] = -m * cell; n[0] = 2 * m + 1; }   // mirror-even about x = 0
  const [nx, ny, nz] = n, sy = nx, sz = nx * ny, grid = new Float32Array(nx * ny * nz).fill(NaN), reach = Math.sqrt(3) * BL * cell / 2 * 1.02, far = [];
  for (let z = 0; z < nz; z += BL) for (let y = 0; y < ny; y += BL) for (let x = 0; x < nx; x += BL) {
    const d = field(shapes, lo[0] + (x + BL / 2) * cell, lo[1] + (y + BL / 2) * cell, lo[2] + (z + BL / 2) * cell);
    if (Math.abs(d) > reach) { far.push(x, y, z, d); continue; }
    for (let k = z; k <= Math.min(z + BL, nz - 1); k++) for (let j = y; j <= Math.min(y + BL, ny - 1); j++) for (let l = x; l <= Math.min(x + BL, nx - 1); l++) { const i = l + sy * j + sz * k; if (grid[i] !== grid[i]) grid[i] = field(shapes, lo[0] + l * cell, lo[1] + j * cell, lo[2] + k * cell); }
  }
  for (let f = 0; f < far.length; f += 4) for (let k = far[f + 2]; k < Math.min(far[f + 2] + BL, nz); k++) for (let j = far[f + 1]; j < Math.min(far[f + 1] + BL, ny); j++) for (let l = far[f]; l < Math.min(far[f] + BL, nx); l++) { const i = l + sy * j + sz * k; if (grid[i] !== grid[i]) grid[i] = far[f + 3]; }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], tri = [], off = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], v = new Float32Array(8);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const o = x + sy * y + sz * z; let inside = 0; for (let i = 0; i < 8; i++) { v[i] = grid[o + off[i]]; if (v[i] < 0) inside++; }
    if (!inside || inside === 8) continue;
    let cx = 0, cy = 0, cz = 0, c = 0;
    for (let e = 0; e < 24; e += 2) { const p = EDGES[e], q = EDGES[e + 1]; if ((v[p] < 0) === (v[q] < 0)) continue; const t = v[p] / (v[p] - v[q]); cx += lerp(p & 1, q & 1, t); cy += lerp(p >> 1 & 1, q >> 1 & 1, t); cz += lerp(p >> 2 & 1, q >> 2 & 1, t); c++; }
    id[o] = pos.length / 3; pos.push(lo[0] + (x + cx / c) * cell, lo[1] + (y + cy / c) * cell, lo[2] + (z + cz / c) * cell);
  }
  const quad = (flip, a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? tri.push(a, b, c, a, c, d) : tri.push(a, c, b, a, d, c); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const o = x + sy * y + sz * z, s = grid[o] < 0;
    if (s !== grid[o + 1] < 0) quad(s, id[o - sy - sz], id[o - sz], id[o], id[o - sy]);
    if (s !== grid[o + sy] < 0) quad(s, id[o - 1 - sz], id[o - 1], id[o], id[o - sz]);
    if (s !== grid[o + sz] < 0) quad(s, id[o - 1 - sy], id[o - sy], id[o], id[o - 1]);
  }
  return { pos, tri };
}

// A plain mesh as typed arrays. color(x, y, z, n) returns [r, g, b]; rough = [amount, scale] crumples the surface.
export function sculpt(shapes, cell, color, rough) {
  const m = mesh(shapes, cell), nv = m.pos.length / 3, position = new Float32Array(m.pos.length), normal = new Float32Array(m.pos.length), col = color && new Float32Array(m.pos.length);
  for (let i = 0; i < nv; i++) {
    let x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2]; const g = gradient(shapes, x, y, z), d = field(shapes, x, y, z); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d;
    if (rough) { const [a, f] = rough, q = (noise3(x * f, y * f, z * f) - .5) * a + (noise3(x * f * 2.7, y * f * 2.7, z * f * 2.7) - .5) * a * .5; x += g[0] * q; y += g[1] * q; z += g[2] * q; }
    position.set([x, y, z], i * 3); normal.set(g, i * 3); if (color) col.set(color(x, y, z, g), i * 3);
  }
  return { position, normal, ...(color && { color: col }), index: new Uint32Array(m.tri) };
}
