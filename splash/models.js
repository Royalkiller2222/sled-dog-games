// Gets the models built, in a worker where possible, and hands them over as three.js geometry.
import * as THREE from './vendor/three.module.min.js';

export function geometry(m) {
  const g = new THREE.BufferGeometry(), size = { skinIndex: 4, skinWeight: 4 };
  for (const [name, array] of Object.entries(m)) name === 'index' ? g.setIndex(new THREE.BufferAttribute(array, 1)) : g.setAttribute(name, new THREE.BufferAttribute(array, size[name] ?? 3));
  return g;
}
async function build(quality) {
  try {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    try { return await new Promise((ok, no) => { w.onmessage = (e) => ok(e.data); w.onerror = no; w.postMessage(quality); }); } finally { w.terminate(); }
  } catch { // no module workers: do it here instead
    const { MODELS } = await import('./shapes.js'); return Object.fromEntries(Object.entries(MODELS).map(([n, f]) => [n, f(quality)]));
  }
}
export async function loadModels(quality) { const m = await build(quality); return { near: geometry(m.near), far: geometry(m.far), him: [geometry(m.him.body), geometry(m.him.trim)] }; }
