// Scrolling is the only control. This works out how far you are and puts the right things on the stage.
import { mount } from '../splash/eyeshine.js';
import { Sky } from './sky.js';
import { Notes } from './notes.js';

const $ = (id) => document.getElementById(id), root = document.documentElement;
const clamp = (x) => Math.min(1, Math.max(0, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, small = matchMedia('(pointer: coarse)').matches || innerWidth < 760;
const parts = Object.fromEntries(['top', 'zombies', 'rise', 'inward', 'jump', 'keyfall'].map((id) => [id, $(id)]));
const layers = Object.fromEntries(['dogs', 'dead', 'sky', 'deep', 'keys', 'notes', 'flash'].map((id) => [id, $(id)]));

// 0 when the section's top reaches the top of the window, 1 when the next section's does.
const how = (el) => { const r = el.getBoundingClientRect(); return clamp(-r.top / r.height); };
const show = (el, v, move = '') => { v = Math.round(v * 1000) / 1000; if (el.shown !== v) { el.shown = v; el.style.opacity = v; el.style.visibility = v ? 'visible' : 'hidden'; } if (el.moved !== move) { el.moved = move; el.style.transform = move; } };

// ---------- footage: each world's clips take turns as you scroll through it ----------
const films = (layer) => [...layer.querySelectorAll('video')].map((v) => ({ v, from: +v.dataset.from, to: +v.dataset.to }));
const reels = { dead: films(layers.dead), deep: films(layers.deep), keys: films(layers.keys) };
function run(reel, at, seen, soft = 0) {
  for (const { v, from, to } of reel) {
    const on = seen && at >= from - soft && (at < to || to === 1), near = seen || Math.abs(at - from) < .3; if (near && v.preload === 'none') { v.preload = 'auto'; }
    show(v, on ? (soft ? smooth(from - soft, from, at) : 1) : 0); if (on && v.paused && !calm) v.play().catch(() => {}); else if (!on && !v.paused) v.pause();
  }
}

// ---------- the live layers. Any of them may be missing, and the page still reads ----------
const start = (make) => { try { return make(); } catch (e) { console.warn('Left out of the page:', e.message); return null; } };
const sky = start(() => new Sky(layers.sky)); await document.fonts.load("700 100px 'Courier Prime'").catch(() => {}); const notes = start(() => new Notes(layers.notes));
const alive = sky && notes; if (!alive) root.classList.remove('live');     // the style sheet then lays the words over stills
let splash = null, sounding = false; const hear = $('hear');
mount(layers.dogs, { sound: 'assets/eyeshine.mp3', onsound: (on) => { sounding = on; hear.textContent = on ? 'Stop the sound' : 'Play the intro with sound'; } })
  .then((s) => { splash = window.eyeshine = s; hear.hidden = false; }, (e) => { console.warn('Showing the still instead.', e.message); layers.dogs.classList.add('still'); });
hear.addEventListener('click', () => { if (sounding) splash.hush(); else { scrollTo(0, 0); splash.play(); } });

const look = [0, 0], want = [0, 0]; if (!calm) addEventListener('pointermove', (e) => { want[0] = e.clientX / innerWidth * 2 - 1; want[1] = 1 - e.clientY / innerHeight * 2; }, { passive: true });
const strokes = [...document.querySelectorAll('#inward svg path')], order = [4, 0, 11, 7, 2, 14, 9, 5, 12, 1, 10, 6, 15, 3, 8, 13], levels = [...document.querySelectorAll('.floors li')].reverse();

// ---------- one frame ----------
let scale = small ? .62 : Math.min(1, 1500 / innerWidth), slow = 0, last = 0, struck = false, drawn = ''; const eased = { y: -1 };
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000 || 0), t = now / 1000; last = now;
  const p = Object.fromEntries(Object.entries(parts).map(([k, el]) => [k, how(el)])), W = innerWidth, H = layers.sky.clientHeight || innerHeight; for (const j of [0, 1]) look[j] += (want[j] - look[j]) * (1 - Math.exp(-dt * 4));
  for (const [k, el] of Object.entries(parts)) el.classList.toggle('on', p[k] > 0 && p[k] < 1 || (k === 'top' && p.top < 1) || (k === 'keyfall' && p.keyfall > 0) || (k === 'zombies' && p.top >= 1 && p.rise === 0) || (k === 'inward' && p.rise >= 1 && p.jump === 0));
  root.classList.toggle('moved', p.top > .5); root.classList.toggle('over', p.top < .02 && splash && (splash.time > 6.4 || !splash.playing));

  // The splash, then the dark, then the others.
  const lit = p.top < .985; show(layers.dogs, lit ? 1 : 0); splash?.set({ awake: lit, dim: calm ? 0 : smooth(.08, .42, p.top), horde: calm ? 0 : clamp((p.top - .26) / .70) });
  if (!lit !== struck) { struck = !lit; if (!calm && p.zombies < .2) layers.flash.animate([{ opacity: 0 }, { opacity: 1, offset: .05 }, { opacity: .12, offset: .24 }, { opacity: .55, offset: .32 }, { opacity: 0 }], { duration: 760, easing: 'linear' }); }

  // The zombies. At the end the camera leaves the street.
  const dead = !lit && p.rise < .30; show(layers.dead, dead ? 1 - smooth(.03, .28, p.rise) : 0, p.rise ? `translate3d(0, ${(p.rise * 130).toFixed(2)}%, 0) scale(${(1 + p.rise * .8).toFixed(3)})` : ''); run(reels.dead, p.zombies, dead);
  const climb = clamp((p.zombies - .70) / .20) * (levels.length - .01); levels.forEach((li, i) => li.classList.toggle('here', Math.floor(climb) === i));

  // Up through the storm, out into orbit, sunrise, and away.
  const aloft = p.rise > 0 && p.jump < .72 && sky; show(layers.sky, aloft ? smooth(0, .14, p.rise) * (1 - smooth(.52, .70, p.jump)) : 0);
  if (aloft) {
    const o = { t: calm ? 8 : t, up: calm ? 1 : Math.pow(smooth(-.10, 1, p.rise), 1.15), day: p.inward, jump: calm ? 0 : clamp(p.jump / .56), look, detail: small ? .3 : 1 }, key = calm ? `${o.day.toFixed(3)} ${W} ${H}` : '';
    if (!calm || key !== drawn) { drawn = key; sky.size(W, H, scale); const a = performance.now(); sky.draw(o); if (!calm) { slow += ((dt > .034 ? 1 : -1) - slow) * .03; if (slow > .55 && scale > .22) { scale *= .8; slow = 0; } } }
  }
  strokes.forEach((s, i) => { s.style.opacity = calm ? 1 : smooth(0, .05, p.inward + smooth(.72, 1, p.rise) * .05 - order.indexOf(i) * .014); });
  const deep = reels.deep.length && p.rise >= 1 && p.jump < .1; show(layers.deep, deep ? 1 - smooth(0, .09, p.jump) : 0); run(reels.deep, p.inward, deep, .05);

  // The streaks become notes, the notes become KeyFall.
  const night = smooth(.44, .66, p.jump); show(layers.keys, night); layers.keys.style.setProperty('--words', smooth(.24, .42, p.keyfall).toFixed(2)); run(reels.keys, p.keyfall, night > 0 && p.keyfall > .05, .09);
  const playing = p.jump > .04 && p.keyfall < .34 && notes; show(layers.notes, playing ? 1 - smooth(.18, .33, p.keyfall) : 0);
  if (playing) { notes.size(W, H, small ? 1.25 : Math.min(devicePixelRatio || 1, 1.5)); notes.draw({ t: calm ? 3 : t, jump: calm ? 1 : clamp(p.jump * 1.06), gone: smooth(.06, .24, p.keyfall) }); }
}
if (alive) requestAnimationFrame(frame);
window.page = { how: () => Object.fromEntries(Object.entries(parts).map(([k, el]) => [k, how(el)])), get scale() { return scale; } };
