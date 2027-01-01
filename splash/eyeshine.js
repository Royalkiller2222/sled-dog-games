// Puts Eyeshine on the page. It plays once in silence, then holds, with the dogs watching the pointer.
// play() runs it again from the start with sound. set() is how the page takes the light away when you scroll on.
import { Stage } from './stage.js';
import { loadModels } from './models.js';
import { makeScene, CUE, STILL } from './scene.js';

export async function mount(box, { sound, onsound = () => {} } = {}) {
  const canvas = box.querySelector('canvas');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, light = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  const stage = new Stage(canvas, { quality: light ? 0 : 1 }), scene = makeScene(stage, await loadModels(light ? 0 : 1));
  let t = calm ? STILL : 0, playing = !calm, awake = true, last = 0, odd = false, pace = 0, look = null, audio = null, dim = 0, horde = 0;

  const draw = (dt = 0) => scene.draw(t, { look: dim ? null : look, dt, dim, horde });
  const fit = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; stage.size(w, h, Math.min(devicePixelRatio || 1, 3)); scene.frameFor(w / h); draw(); };
  fit(); await stage.renderer.compileAsync(scene.scene, scene.cam); fit(); box.classList.add('ready');

  const heard = () => audio && !audio.paused;
  function tick(now) {
    requestAnimationFrame(tick); const dt = Math.min(.25, (now - last) / 1000 || 0);
    if (!playing || !awake) { last = now; return; }
    if (t > CUE.end + 1 && !dim && (odd = !odd)) return;               // half rate once it is only idling
    if (t > CUE.end + 1 && pace > .1 && !heard()) { playing = false; return; }   // no graphics card: hold the last frame instead of idling
    last = now; pace += (dt - pace) * .1; t += dt; if (heard() && Math.abs(audio.currentTime - t) > .06) t = audio.currentTime;
    draw(dt);
  }
  requestAnimationFrame(tick);

  new ResizeObserver(fit).observe(box);
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const r = box.getBoundingClientRect(); look = { x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }; }, { passive: true });
  document.addEventListener('pointerleave', () => { look = null; });

  return {
    get time() { return t; }, get playing() { return playing; }, stage,
    // Scrolling on. Whatever the show was up to, the dark takes over from there.
    set(to) { if (to.awake !== awake) { awake = to.awake; last = performance.now(); if (!awake) audio?.pause(); } if (!awake || (to.dim === dim && to.horde === horde)) return; dim = to.dim; horde = to.horde; if (dim > .02 && t < CUE.end) t = CUE.end; if (!playing) draw(); },
    async play() {
      if (!audio) { audio = new Audio(sound); for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, () => onsound(heard())); }
      audio.currentTime = 0; t = 0; playing = true; try { await audio.play(); t = audio.currentTime; } catch { onsound(false); }   // no sound available: it still plays
    },
    hush() { audio?.pause(); },
  };
}
