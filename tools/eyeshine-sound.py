"""Makes the Eyeshine soundtrack from nothing but noise, sine waves and timing.

    pip install numpy scipy
    python tools/eyeshine-sound.py out/

Writes out/eyeshine.wav (the mix) and one file per stem, so any part can be swapped for a recording.
CUE matches CUE in splash/scene.js. Change them together.
"""
import sys, pathlib
import numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
from scipy.io import wavfile

SR, LEN = 48000, 8.6
N = int(SR * LEN)
T = np.arange(N) / SR
CUE = dict(eyes=[.30, .62, .86, 1.00, 1.13, 1.21], lamp=1.62, fail=3.62, flash=3.89, dark=3.99, him=4.62, blink=5.55)
rnd = np.random.default_rng(7)
db = lambda v: 10 ** (v / 20)
STEMS = {k: np.zeros((N, 2)) for k in ('wind', 'dogs', 'lamp', 'low', 'sled')}
WET = np.zeros((N, 2))                      # what gets sent to the reverb


# ---------- helpers ----------
def band(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, min(hi, SR * .49)], 'bandpass', fs=SR, output='sos'), x)
def low(x, f, order=2): return sosfilt(butter(order, f, 'lowpass', fs=SR, output='sos'), x)
def high(x, f, order=2): return sosfilt(butter(order, f, 'highpass', fs=SR, output='sos'), x)
def ramp(points):                            # smooth curve through (time, value) pairs
    t, v = zip(*points); return np.interp(T, t, v)
def drift(rate, seed):                       # slow random wander, 0..1
    r = np.random.default_rng(seed); k = r.random(int(LEN * rate) + 4); x = np.arange(len(k)) / rate; f = np.interp(T, x, k)
    return sosfiltfilt(butter(2, rate, 'lowpass', fs=SR, output='sos'), f)
def coloured(n, tilt, rng=rnd):              # noise with its spectrum tilted by `tilt` dB per octave
    f = np.fft.rfftfreq(n, 1 / SR); s = np.fft.rfft(rng.standard_normal(n)); s *= np.maximum(f, 20) ** (tilt / 6.02); x = np.fft.irfft(s, n); return x / np.std(x)
def put(stem, x, at, gain=0., pan=0., wet=0.):   # drop a sound in at a time. pan -1..1, wet = reverb send in dB below dry
    i = int(round(at * SR)); j = max(0, -i); n = min(len(x) - j, N - max(i, 0))
    if n <= 0: return
    a = (pan + 1) * np.pi / 4; y = x[j:j + n, None] * db(gain) * np.array([np.cos(a), np.sin(a)]) * 1.414
    STEMS[stem][max(i, 0):max(i, 0) + n] += y
    if wet: WET[max(i, 0):max(i, 0) + n] += y * db(wet)
def hump(n, attack, power=1.):               # quick rise, natural fall
    t = np.arange(n) / SR; e = np.minimum(1, t / attack) * np.exp(-np.maximum(0, t - attack) / (n / SR / 4.2)); return (e * np.minimum(1, (n - np.arange(n)) / (SR * .01))) ** power
def glide(freqs):                            # phase for a frequency curve
    return 2 * np.pi * np.cumsum(freqs) / SR

LAMP = np.select([T < CUE['lamp'], T < 1.67, T < 1.73, T < 1.77, T < 1.82, T < CUE['fail'], T < 3.68, T < 3.75, T < CUE['flash'], T < CUE['dark']], [0, .55, .04, .8, .12, 1, .25, .75, .02, .72], 0.)


# ---------- wind ----------
def wind():
    gust = .45 + .55 * drift(.9, 3); hush = ramp([(0, 0), (.25, .8), (1.5, 1), (1.62, .62), (3.6, .55), (3.9, .5), (4.0, .10), (4.5, .14), (5.4, .75), (6.8, .9), (7.7, .8), (8.5, 0), (9, 0)])
    for side in (0, 1):
        r = np.random.default_rng(20 + side); body = coloured(N, -5.2, r); out = np.zeros(N)
        middle = 430 + 170 * drift(.6, 9 + side) + 60 * np.sin(T * 1.1 + side)                                   # where the howl sits
        for f in np.geomspace(140, 1500, 13):
            out += band(body, f / 1.10, f * 1.10) * (.30 * drift(1.3, int(f) + side) + 1.5 * np.exp(-(np.log2(f / middle) / .22) ** 2) * gust ** 2) * (f / 300) ** .35
        out += .55 * low(body, 130) * gust + .050 * band(r.standard_normal(N), 3400, 9000) * gust ** 2 * drift(5, 40 + side)
        STEMS['wind'][:, side] += high(out, 45) * hush * db(-22.5)


# ---------- dogs ----------
def breath_noise(n, formants, rng=rnd):
    x = rng.standard_normal(n + 2400); return sum(g * band(x, f - w / 2, f + w / 2, 1) for f, w, g in formants)[2400:]
OUT = [(430, 240, 1.), (1180, 420, .95), (2450, 800, .5), (4300, 1600, .22)]
IN = [(760, 320, .5), (1900, 600, .9), (3300, 1100, .7)]
NOSE = [(210, 160, 1.), (640, 300, .7), (1500, 700, .35), (3000, 1500, .14)]
def dogs():
    # The black dog pants from the dark until the moment the lamp starts to go.
    t = .16
    while t < CUE['fail'] + .02:
        loud = -20 + 7 * np.clip((t - .2) / 1.5, 0, 1) + rnd.normal(0, .9)
        n = int(SR * .155); put('dogs', breath_noise(n, OUT) * hump(n, .016), t + rnd.normal(0, .005), loud, .30, -13)
        n = int(SR * .120); put('dogs', breath_noise(n, IN) * hump(n, .030), t + .185 + rnd.normal(0, .005), loud - 7, .30, -13)
        t += .37
    # The two in front breathe through the nose, in time with the steam you can see.
    for first, period, pan in ((0., 1.90, -.42), (-.70, 2.07, .42)):
        for k in range(6):
            at = first + k * period
            if at < .2 or at > 7.4: continue
            n = int(SR * .62); put('dogs', breath_noise(n, NOSE) * hump(n, .09, .9), at, -15.5 if at < CUE['dark'] else -23, pan, -14)
    # Pied yawns: a squeak that slides up, then falls apart.
    n = int(SR * .78); u = np.arange(n) / n; f = np.interp(u, [0, .38, .55, 1], [610, 1010, 940, 520]) * (1 + .014 * np.sin(2 * np.pi * 7.3 * u * .78)); p = glide(f)
    y = (np.sin(p) + .28 * np.sin(2 * p) + .10 * np.sin(3 * p)) * np.interp(u, [0, .10, .5, .8, 1], [0, .7, 1, .35, 0]) + .9 * breath_noise(n, OUT) * np.interp(u, [0, .3, .7, 1], [0, .15, .55, 0])
    put('dogs', low(y, 3200), 2.40, -29.5, -.22, -7)
    # Somebody at the back does not like this.
    n = int(SR * .62); u = np.arange(n) / n; p = glide(np.interp(u, [0, .25, 1], [560, 640, 455]) * (1 + .010 * np.sin(2 * np.pi * 6.1 * u * .62)))
    put('dogs', low((np.sin(p) + .22 * np.sin(2 * p)) * np.sin(np.pi * u) ** .8, 2400), 6.38, -33.5, .20, -5)
    # Harness rings when they shift, and feet in the snow.
    for at, pan, hits in ((1.93, -.30, 4), (2.10, .42, 5), (2.52, .18, 3), (2.88, .20, 3), (3.30, .40, 3), (4.95, -.2, 2), (5.12, .22, 3)):
        for _ in range(hits):
            n = int(SR * .16); t0 = np.arange(n) / SR; f0 = rnd.uniform(3100, 5100); y = sum(a * np.sin(2 * np.pi * f0 * m * t0 + rnd.uniform(0, 6)) * np.exp(-t0 / d) for m, a, d in ((1, 1, .050), (1.52, .6, .034), (2.24, .35, .022), (2.93, .2, .014)))
            put('dogs', y * np.minimum(1, t0 / .0008), at + rnd.uniform(0, .10), rnd.uniform(-41, -35), pan, -9)
        crunch(at + rnd.uniform(-.02, .05), pan, -31)
def crunch(at, pan, gain):
    n = int(SR * .13); g = np.zeros(n); k = rnd.integers(0, n, 150); g[k] = rnd.standard_normal(150) * np.exp(-k / (SR * .045)); put('dogs', (band(g, 900, 5200) * 5 + low(g, 500) * 3) * np.minimum(1, np.arange(n) / (SR * .004)), at, gain, pan, -14)


# ---------- lamp ----------
def click(gain, body=1.):
    n = int(SR * .09); t = np.arange(n) / SR; y = sum(a * np.sin(2 * np.pi * f * t + i) * np.exp(-t / d) for i, (f, a, d) in enumerate(((1850, .8, .009), (2930, .7, .007), (4120, .5, .005), (6350, .35, .003)))) + high(rnd.standard_normal(n), 2200) * np.exp(-t / .0022) * .8 + body * 1.3 * np.sin(2 * np.pi * 185 * t) * np.exp(-t / .018)
    return y * db(gain)
def lamp():
    put('lamp', click(-23, .5), CUE['lamp'] - .020, 0, .10, -16); put('lamp', click(-15.5, .7), CUE['lamp'], 0, .10, -14)
    sag = ramp([(0, 1), (3.62, 1), (3.99, .80), (9, .8)]); p = glide(100 * sag); buzz = sum(np.sin(k * p + k * k) / k ** .75 for k in range(1, 34)); level = low(LAMP, 260, 1)
    put('lamp', low(buzz, 420) * level * db(-43) + band(buzz, 900, 5200) * level * db(-50), 0, 0, .06)                                                             # hum while it is on
    for at in (1.62, 1.67, 1.73, 1.77, 1.82, 3.62, 3.68, 3.75, 3.89):                                                                                                   # it spits each time it changes its mind
        n = int(SR * .075); t = np.arange(n) / SR; g = np.where(rnd.random(n) < .035, rnd.standard_normal(n), 0) * np.exp(-t / .022); put('lamp', band(g, 1500, 9000, 1) * 2.4 + band(buzz[:n], 700, 4200) * np.exp(-t / .02) * .5, at, -25, .06, -15)
    put('lamp', click(-18, 1.), CUE['dark'], 0, .10, -9)                                                                                                             # and goes for good


# ---------- low end and music ----------
def lows():
    for i, at in enumerate(CUE['eyes']):                                                                                                                              # one soft pulse per pair of eyes
        n = int(SR * .42); t = np.arange(n) / SR; p = glide(44 + 40 * np.exp(-t / .035)); put('low', np.tanh(1.5 * np.sin(p) * np.exp(-t / .10)) * np.minimum(1, t / .003) + .25 * low(rnd.standard_normal(n), 220) * np.exp(-t / .03) + .30 * np.sin(2 * np.pi * 148 * t) * np.exp(-t / .035) * np.minimum(1, t / .003), at, -20.5 + i * 1.3, (-.25, .25, .12, -.12, -.06, .06)[i], -18)
    a, b = int(1.16 * SR), int(1.605 * SR); u = np.linspace(0, 1, b - a); put('low', band(rnd.standard_normal(b - a), 260, 2600) * u ** 3.2, 1.16, -29, 0, -12)          # the air draws in before the click
    # Light: an open, warm chord. When the lamp fails it runs down like a stopped tape.
    slow = ramp([(0, 1), (3.62, 1), (3.75, .90), (3.99, .60), (4.35, .30), (9, .3)]); env = ramp([(0, 0), (1.66, 0), (2.15, .8), (2.9, 1), (3.62, .95), (3.75, .8), (4.0, .5), (4.4, 0), (9, 0)])
    for f, g, pan in ((73.42, 1., 0.), (110., .75, -.25), (146.83, .65, .25), (185., .42, -.4), (220., .34, .4), (293.66, .16, 0.)):
        y = np.zeros(N)
        for c in (-7, -3, 0, 4, 8): p = glide(f * 2 ** (c / 1200) * slow) + rnd.uniform(0, 6.28); y += sum(np.sin(k * p) / k for k in range(1, 9))
        put('low', low(y, 780) * env * (1 + .06 * np.sin(T * 4.1 + f)), 0, -37.5 + 20 * np.log10(g), pan, -8)
    # The drop.
    a = T - CUE['fail']; f = 31 + 92 * np.exp(-np.maximum(a, 0) / .22); e = np.interp(a, [0, .04, .37, .55, .85, 1.3], [0, .55, 1., .75, .28, 0]) * (a > 0); put('low', np.tanh(2.2 * np.sin(glide(f)) * e) * .9 + .22 * band(np.tanh(6 * np.sin(glide(f * 2)) * e), 90, 420), 0, -14, 0, -20)
    # The flash. A tenth of a second of the wrong chord, cut off hard.
    n = int((CUE['dark'] - CUE['flash']) * SR); t = np.arange(n) / SR; y = sum(sum(np.sin(2 * np.pi * k * f * 2 ** (c / 1200) * t + rnd.uniform(0, 6)) / k for k in range(1, 9)) for f in (880, 932.3, 987.8, 1244.5, 1661.2) for c in (-9, 0, 11))
    put('low', band(y, 700, 6200) * np.minimum(1, np.minimum(t / .003, (n / SR - t) / .004)), CUE['flash'], -32.5, 0, 1)
    # Afterwards: something very low that was not there before.
    put('low', (np.sin(2 * np.pi * 36.7 * T) + .8 * np.sin(2 * np.pi * 37.2 * T + 1) + .45 * np.sin(2 * np.pi * 73.6 * T) * (.6 + .4 * np.sin(2 * np.pi * .43 * T)) + .20 * np.sin(2 * np.pi * 110.4 * T)) * ramp([(0, 0), (4.25, 0), (5.2, 1), (7.4, 1), (8.4, 0), (9, 0)]), 0, -31.5, 0)


# ---------- the sled takes a weight ----------
def creak(at, dur, rates, gain, pan):
    n = int(SR * (dur + .15)); hit = np.zeros(n); t = 0.
    while t < dur: hit[int(t * SR)] = rnd.uniform(.5, 1.) * np.sin(np.pi * min(1, t / dur * 1.02)) ** .7; t += 1 / (np.interp(t / dur, np.linspace(0, 1, len(rates)), rates) * rnd.uniform(.86, 1.16))
    k = np.arange(int(SR * .06)) / SR; ring = sum(a * np.sin(2 * np.pi * f * k) * np.exp(-k / d) for f, a, d in ((310, .9, .014), (705, 1., .011), (1190, .7, .008), (1870, .45, .006), (2650, .28, .004)))
    put('sled', fftconvolve(hit, ring)[:n], at, gain, pan, -8)
def sled():
    creak(4.52, .62, (26, 44, 78, 95, 62), -20.5, .02); creak(5.24, .26, (70, 52, 34), -27, -.04); creak(6.95, .48, (30, 48, 40, 28), -29, .03)


for part in (wind, dogs, lamp, lows, sled): part()

# One shared space: open ground at night, dark and short.
n = int(SR * 1.7); t = np.arange(n) / SR; ir = np.stack([band(np.random.default_rng(90 + c).standard_normal(n), 180, 4200, 1) * np.exp(-t / .24) * np.minimum(1, t / .012) for c in (0, 1)], 1); ir /= np.sqrt((ir ** 2).sum(0))
room = np.stack([fftconvolve(WET[:, c], ir[:, c])[:N] for c in (0, 1)], 1)
fade = ramp([(0, 1), (7.75, 1), (8.5, 0), (9, 0)])[:, None]
mix = (sum(STEMS.values()) + room) * fade
drive = 2.1; gain = db(-1.5) / np.abs(np.tanh(mix * drive)).max(); mix = np.tanh(mix * drive) * gain; gain *= drive   # a little saturation, then level

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '.'); out.mkdir(parents=True, exist_ok=True)
save = lambda name, x: wavfile.write(out / f'{name}.wav', SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
save('eyeshine', mix)
for name, x in {**STEMS, 'reverb': room}.items(): save(f'stem-{name}', x * fade * gain)
print('peak', round(20 * np.log10(np.abs(mix).max()), 1), 'dBFS;', {k: round(20 * np.log10(np.abs(v).max() * gain + 1e-9), 1) for k, v in {**STEMS, 'reverb': room}.items()})
