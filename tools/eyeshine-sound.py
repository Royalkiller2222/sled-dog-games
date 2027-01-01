"""Mixes the Eyeshine soundtrack from real recordings.

    pip install numpy scipy
    python tools/eyeshine-sound.py out/        needs ffmpeg

Every sound is a recording in tools/sounds/. Nothing is generated. SOURCES.md there says who recorded each one
and under which licence. This only trims, places, filters and balances them.

Writes out/eyeshine.wav (the mix) and one file per part, so any part can be swapped.
CUE matches CUE in splash/scene.js. Change them together.
"""
import json, pathlib, subprocess, sys
import numpy as np
from scipy.signal import butter, sosfiltfilt
from scipy.io import wavfile

SR, LEN = 48000, 8.6
N = int(SR * LEN); T = np.arange(N) / SR
CUE = dict(eyes=[.30, .62, .86, 1.00, 1.13, 1.21], lamp=1.62, fail=3.62, flash=3.89, dark=3.99, him=4.62, blink=5.55)
HERE = pathlib.Path(__file__).parent / 'sounds'
PARTS = {}
db = lambda v: 10 ** (v / 20)


def record(name):                            # a recording, as stereo samples
    f = next(HERE.glob(name + '.*')); raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
def keep(x, lo=None, hi=None, order=2):      # keep what is between two frequencies
    if lo: x = sosfiltfilt(butter(order, lo, 'highpass', fs=SR, output='sos'), x, axis=0)
    if hi: x = sosfiltfilt(butter(order, hi, 'lowpass', fs=SR, output='sos'), x, axis=0)
    return x
def loud(x):                                 # level of the loud half second or less, in dB
    n = min(len(x), SR // 20); e = (x ** 2).mean(1); e = np.convolve(e, np.ones(n) / n, 'valid')[::n // 4 + 1]; return 10 * np.log10(np.quantile(e, .9) + 1e-12)
def line(*points):                           # straight lines through (time, value) pairs, over the whole length
    t, v = zip(*points); return np.interp(T, t, v)

def put(part, name, at, cut=(0, None), level=-24., peak=None, pan=0., fade=(.004, .03), lo=None, hi=None, width=1., speed=1.):
    """Place a piece of a recording. cut: from and to, in seconds. level: how loud its loud moments are, in dB,
    or peak: how high its highest point is, which suits clicks and knocks. pan: -1 left, 1 right."""
    x = record(name); a, b = int(cut[0] * SR), int(cut[1] * SR) if cut[1] else len(x); x = x[a:b]
    if speed != 1: k = np.arange(0, len(x) - 1, speed); x = np.stack([np.interp(k, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
    x = keep(x, lo, hi); mid = x.mean(1, keepdims=True); x = mid + (x - mid) * width; x = x * (db(peak) / np.abs(x).max() if peak is not None else db(level - loud(x)))
    n = len(x); e = np.ones(n); i, o = max(1, int(fade[0] * SR)), max(1, int(fade[1] * SR)); e[:i] *= np.sin(np.linspace(0, np.pi / 2, i)) ** 2; e[-o:] *= np.cos(np.linspace(0, np.pi / 2, o)) ** 2; x = x * e[:, None]
    g = (pan + 1) * np.pi / 4; x = x * np.array([np.cos(g), np.sin(g)]) * 2 ** .5; s = int(round(at * SR)); j = max(0, -s); s = max(0, s); m = min(n - j, N - s)
    if m > 0: PARTS.setdefault(part, np.zeros((N, 2)))[s:s + m] += x[j:j + m]


score = json.loads((HERE / 'score.json').read_text())
for p in score['put']: p = {k: tuple(v) if isinstance(v, list) else v for k, v in p.items() if k != 'why'}; put(**p)
for part, points in score['ride'].items(): PARTS[part] *= db(line(*points))[:, None]             # volume moves, in dB

fade = line((0, 1), (7.75, 1), (8.5, 0), (9, 0))[:, None]; mix = sum(PARTS.values()) * fade
peak = np.abs(mix).max(1); ceiling = db(-1.5)
gain = db(score['louder']); need = np.minimum(1, ceiling / np.maximum(peak * gain, 1e-9)); need = np.minimum.reduceat(need, np.arange(0, N, 48)); need = np.minimum.reduce([np.roll(need, k) for k in range(-4, 5)]); need = np.convolve(np.pad(need, 20, mode='edge'), np.hanning(21) / np.hanning(21).sum(), 'same')[20:-20]
duck = np.interp(np.arange(N), np.arange(len(need)) * 48, need)[:, None] * gain; mix = np.clip(mix * duck, -ceiling, ceiling)   # a limiter: only the loudest instants are held back

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.'); out.mkdir(parents=True, exist_ok=True)
save = lambda name, x: wavfile.write(out / f'{name}.wav', SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
save('eyeshine', mix)
for name, x in PARTS.items(): save(f'part-{name}', x * fade * duck)
print('peak', round(20 * np.log10(np.abs(mix).max()), 1), 'dBFS;', {k: round(20 * np.log10(np.abs(v * fade * duck).max() + 1e-9), 1) for k, v in PARTS.items()})
