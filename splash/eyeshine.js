// Puts Eyeshine on the page. It plays once in silence, then holds, with the dogs watching the pointer.
// The button plays it again from the start with sound.
import { Stage } from './stage.js';
import { loadModels } from './models.js';
import { makeScene, CUE, STILL } from './scene.js';

export async function mount(box, { button, sound } = {}) {
  const canvas = box.querySelector('canvas');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, light = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  const stage = new Stage(canvas, { quality: light ? 0 : 1, dissolve: .15 }), scene = makeScene(stage, await loadModels(light ? 0 : 1));
  let t = calm ? STILL : 0, playing = !calm, inView = true, last = 0, odd = false, pace = 0, look = null, audio = null;

  const fit = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; stage.size(w, h, Math.min(devicePixelRatio || 1, 3)); scene.frameFor(w / h); scene.draw(t, { look }); };
  fit(); await stage.renderer.compileAsync(scene.scene, scene.cam); fit(); box.classList.add('ready');

  const heard = () => audio && !audio.paused;
  const label = () => { button.textContent = heard() ? 'Stop the sound' : 'Play it with sound'; };
  function tick(now) {
    requestAnimationFrame(tick); const dt = Math.min(.25, (now - last) / 1000 || 0);
    if (!playing || !inView) { last = now; return; }
    if (t > CUE.end + 1 && (odd = !odd)) return;                       // half rate once it is only idling
    if (t > CUE.end + 1 && pace > .1 && !heard()) { playing = false; return; }   // no graphics card: hold the last frame instead of idling
    last = now; pace += (dt - pace) * .1; t += dt; if (heard() && Math.abs(audio.currentTime - t) > .06) t = audio.currentTime;
    scene.draw(t, { look, dt });
  }
  requestAnimationFrame(tick);

  new ResizeObserver(fit).observe(box);
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (!inView && heard()) audio.pause(); }).observe(box);
  addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const r = box.getBoundingClientRect(); look = e.clientY > r.bottom + 200 ? null : { x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }; }, { passive: true });
  document.addEventListener('pointerleave', () => { look = null; });

  if (button && sound) {
    button.hidden = false; label();
    button.addEventListener('click', async () => {
      if (heard()) { audio.pause(); return; }
      if (!audio) { audio = new Audio(sound); for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, label); }
      audio.currentTime = 0; t = 0; playing = true;
      try { await audio.play(); t = audio.currentTime; } catch { label(); }   // no sound available: it still plays
    });
  }
  return { get time() { return t; }, get playing() { return playing; }, stage };
}
