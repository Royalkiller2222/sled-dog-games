// The studio lettering. Every letter is cut by hand from straight knife strokes, the way
// you would cut it out of card or a wood block. Each glyph is 100 units tall, y up.
import { rng } from './noise.js';

const G = {
  S: [66, [[0, 60], [1, 86], [13, 101], [63, 97], [60, 71], [29, 74], [28, 65], [54, 60], [66, 46], [64, 12], [51, -1], [3, 3], [1, 29], [36, 26], [37, 36], [11, 42]]],
  L: [52, [[0, 1], [3, 99], [31, 101], [29, 28], [50, 31], [53, 0]]],
  E: [53, [[0, 0], [1, 100], [53, 98], [50, 72], [28, 74], [28, 63], [46, 63], [45, 39], [28, 38], [28, 27], [51, 29], [54, 1]]],
  D: [64, [[0, 1], [2, 99], [37, 101], [57, 85], [64, 54], [59, 20], [41, 0]], [[28, 27], [28, 75], [34, 73], [38, 60], [37, 36], [33, 27]]],
  O: [67, [[21, 101], [47, 99], [62, 82], [67, 47], [60, 16], [43, -1], [18, 2], [4, 20], [0, 55], [6, 85]], [[29, 75], [37, 73], [40, 49], [37, 27], [29, 26], [26, 52]]],
  G: [66, [[22, 101], [50, 99], [64, 85], [62, 65], [38, 66], [36, 74], [30, 75], [27, 51], [29, 27], [37, 25], [38, 36], [32, 37], [31, 54], [66, 53], [64, 4], [43, -1], [18, 2], [4, 19], [0, 54], [6, 84]]],
  A: [70, [[0, 0], [19, 100], [49, 99], [70, 1], [42, 0], [39, 17], [29, 18], [26, 0]], [[31, 38], [38, 37], [35, 68]]],
  M: [84, [[0, 0], [3, 100], [30, 99], [42, 60], [54, 101], [81, 98], [84, 1], [58, 0], [57, 50], [46, 18], [37, 19], [27, 52], [26, 0]]],
};

// Lays out a word. Repeated letters are re-cut so no two are identical.
// Returns [{ ch, x, w, rot, dy, cuts: [[x, y], ...][] }] with x running from 0, plus total width.
export function word(text, { gap = 6, space = 30, wobble = 1.4, seed = 3 } = {}) {
  const R = rng(seed), out = []; let x = 0;
  for (const ch of text) {
    if (ch === ' ') { x += space - gap; continue; }
    const [w, ...cuts] = G[ch];
    out.push({ ch, x, w, rot: (R() - .5) * .035, dy: (R() - .5) * 3, cuts: cuts.map((c) => c.map(([a, b]) => [a + (R() - .5) * wobble * 2, b + (R() - .5) * wobble * 2])) });
    x += w + gap;
  }
  out.width = x - gap; return out;
}

// Placed outline points in word space (y up), with each letter's own tilt applied.
export function outline(l) {
  const c = Math.cos(l.rot), s = Math.sin(l.rot), cx = l.w / 2, cy = 50;
  return l.cuts.map((cut) => cut.map(([x, y]) => [l.x + cx + (x - cx) * c - (y - cy) * s, l.dy + cy + (x - cx) * s + (y - cy) * c]));
}

// Canvas drawing. (x, y) is the top-left corner of the word's box, h its height in pixels.
export function trace(ctx, letters, x, y, h) {
  const k = h / 100; ctx.beginPath();
  for (const l of letters) for (const cut of outline(l)) { cut.forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](x + a * k, y + (100 - b) * k)); ctx.closePath(); }
}
export function drawWord(ctx, letters, x, y, h, fill) { trace(ctx, letters, x, y, h); ctx.fillStyle = fill; ctx.fill('evenodd'); }

// Extruded 3D letters, one shape per letter, for scenes where the name is a real object.
export function shapes(THREE, letters) {
  return letters.map((l) => {
    const [o, ...holes] = outline(l), v = (c) => c.map(([a, b]) => new THREE.Vector2(a, b));
    const s = new THREE.Shape(v(o)); s.holes = holes.map((h) => new THREE.Path(v(h))); return s;
  });
}
