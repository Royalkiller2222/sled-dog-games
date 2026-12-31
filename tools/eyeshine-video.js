// Exports Eyeshine as the game's startup video, 1920x1080 at 60 fps.
//
//   python tools/eyeshine-sound.py out/     first, for out/eyeshine.wav
//   node tools/eyeshine-video.js out/       needs playwright and ffmpeg
//
// The scene is drawn at 640x360 and every pixel is blown up exactly 3x, so it stays sharp.
// Writes eyeshine.mp4 (Unity, Unreal, most others), eyeshine.webm and eyeshine.ogv (Godot).
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.resolve(process.argv[2] || 'out'), FPS = 60, LENGTH = 8.6, FADE = [7.75, 8.5], WORKERS = 4;
const TYPE = { '.js': 'text/javascript', '.html': 'text/html' };

const server = http.createServer((q, a) => { if (q.url === '/frame') { a.writeHead(200, { 'content-type': 'text/html' }); return a.end('<canvas></canvas>'); }
  fs.readFile(path.join(ROOT, path.normalize(q.url.split('?')[0])), (e, d) => { a.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(q.url)] || 'application/octet-stream' }); a.end(d); }); });

async function render(base, from, to, dir) {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage();
  await page.goto(base + '/frame');
  await page.evaluate(async () => { const [{ Stage }, { loadModels }, { makeScene }] = await Promise.all(['stage', 'models', 'scene'].map((m) => import(`/splash/${m}.js`))), canvas = document.querySelector('canvas'), stage = new Stage(canvas, { cols: 640 }), scene = makeScene(stage, await loadModels(1));
    stage.size(640, 360); scene.frameFor(16 / 9); window.shoot = (t, fade) => { scene.draw(t, { fade }); return canvas.toDataURL('image/png').split(',')[1]; }; });
  for (let i = from; i < to; i++) { const t = i / FPS, fade = Math.min(1, Math.max(0, (FADE[1] - t) / (FADE[1] - FADE[0]))); fs.writeFileSync(path.join(dir, `${String(i).padStart(5, '0')}.png`), Buffer.from(await page.evaluate(([t, f]) => shoot(t, f), [t, fade]), 'base64')); }
  await browser.close();
}

(async () => {
  const dir = path.join(OUT, 'frames'), n = Math.round(LENGTH * FPS); fs.mkdirSync(dir, { recursive: true }); await new Promise((r) => server.listen(0, r)); const base = `http://localhost:${server.address().port}`;
  await Promise.all(Array.from({ length: WORKERS }, (_, k) => render(base, Math.floor(n * k / WORKERS), Math.floor(n * (k + 1) / WORKERS), dir))); server.close();
  const src = ['-y', '-loglevel', 'error', '-framerate', FPS, '-i', path.join(dir, '%05d.png'), '-i', path.join(OUT, 'eyeshine.wav'), '-vf', 'scale=1920:1080:flags=neighbor,format=yuv420p', '-shortest'].map(String);
  const make = (name, args) => { execFileSync('ffmpeg', [...src, ...args, path.join(OUT, name)], { stdio: 'inherit' }); console.log(name, (fs.statSync(path.join(OUT, name)).size / 1e6).toFixed(1), 'MB'); };
  make('eyeshine.mp4', ['-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-profile:v', 'high', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart']);
  if (process.argv[3] !== 'mp4') { make('eyeshine.webm', ['-c:v', 'libvpx-vp9', '-crf', '24', '-b:v', '0', '-row-mt', '1', '-cpu-used', '4', '-c:a', 'libopus', '-b:a', '192k']); make('eyeshine.ogv', ['-c:v', 'libtheora', '-q:v', '9', '-c:a', 'libvorbis', '-q:a', '7']); }
})().catch((e) => { console.error(e); process.exit(1); });
