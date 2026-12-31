"""Air: evening wind, wings, grass and petals, the pass overhead, the touch of the feather.
Noise shaped in time and pitch by the speed of the wing; leaves, grass and feathers are filtered CC0 recordings (ocean drum, shaker)."""
import numpy as np
from dsp import *; import instruments as I
N = 15 * SR; T = np.arange(N) / SR
OCEAN = I.S + 'vcsl/Membranophones/Other Membranophones/Ocean Drum/OceanDrum_Sus_%d_Mid.wav'
SHAKER = I.S + 'vcsl/Idiophones/Struck Idiophones/Shaker, Large/LShaker_Shake1D_rr2_Mid.wav'
def rec(path, what, a, sec):
    I.use(path, what)
    def make():
        x, sr = read(path); r = sr / SR; L = int(min(sec, len(x) / sr - a - .01) * SR); return np.stack([at(x[:, e], a * sr + np.arange(L) * r) for e in (0, 1)], 1)
    return I.cached(('rec', path, a, sec), make)
def stft_gain(x, G, n=1024):
    """x (N, 2); G(times, freqs) -> dB, shape (frames, bins).  Hann analysis and synthesis, hop n/4."""
    h = n // 4; w = np.sqrt(np.hanning(n + 1)[:-1]); m = len(x); p = np.pad(x, ((n, n), (0, 0))); k = np.arange(0, m + n, h); f = np.fft.rfftfreq(n, 1 / SR); g = 10 ** (np.clip(G((k + n / 2 - n) / SR, f), -140, 40) / 20); out = np.zeros_like(p)
    for e in range(x.shape[1]):
        Y = np.fft.irfft(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(p[:, e], n)[k] * w, axis=1) * g, axis=1) * w
        for j in range(4): q = Y[j::4]; s = k[j]; out[s:s + q.size, e] += q.reshape(-1)
    return out[n:n + m] / 2
def noise(g, n, coh):
    """white stereo noise with coherence coh between left and right"""
    a, b = g.standard_normal(n), g.standard_normal(n); return np.stack([np.sqrt((1 + coh) / 2) * a + np.sqrt((1 - coh) / 2) * b, np.sqrt((1 + coh) / 2) * a - np.sqrt((1 - coh) / 2) * b], 1)
def slow(g, n, lo, hi):
    """slow random curve (about -1..1) whose ups and downs last between 1/hi and 1/lo seconds"""
    f = np.fft.rfftfreq(n, 1 / SR); s = np.zeros(len(f), complex); k = np.where((f >= lo) & (f <= hi))[0]; s[k] = (g.standard_normal(len(k)) + 1j * g.standard_normal(len(k))) / np.sqrt(f[k]); y = np.fft.irfft(s, n); return np.clip(y / y.std() / 1.8, -1.4, 1.4)
def band(f, fc, up, down):
    """gain (dB) of a broad band round fc: `up` dB/octave below, `down` dB/octave above, round top"""
    l = np.log2(np.maximum(f, 20)[None] / np.maximum(fc, 20)[:, None]); return -np.where(l < 0, up, down) * (np.sqrt(l * l + .16) - .4)
def turn(x, p, width=1.0):
    """place a stereo sound: p -1..1 (number or curve), width 0..1"""
    M, D = x.mean(1), (x[:, 0] - x[:, 1]) / 2 * width; th = (np.asarray(p, float) + 1) * np.pi / 4; return np.stack([M * np.cos(th) * np.sqrt(2) + D, M * np.sin(th) * np.sqrt(2) - D], 1)
def grain(g, m, fc, bw):
    """one tiny dry touch: noise of width bw round fc, m samples, no edges"""
    k = np.arange(-31, 32); q = np.convolve(g.standard_normal(m + 62), np.sinc(k * bw / SR) * np.hanning(65)[1:-1], 'valid'); q = q * np.cos(2 * np.pi * fc * np.arange(m) / SR + g.uniform(0, 6.28)) * np.hanning(m); return q / (np.abs(q).max() + 1e-12)
def put(bus, y, t):
    i = int(round(t * SR)); a = max(0, -i); L = min(len(y) - a, N - max(i, 0)); bus[max(i, 0):max(i, 0) + L] += y[a:a + L]
def lufs_peak(y, w=.4): k = (kfilter(y) ** 2).sum(1); c = np.concatenate([[0], np.cumsum(k)]); m = int(min(w * SR, len(y) - 1)); return -0.691 + 10 * np.log10((c[m:] - c[:-m]).max() / m + 1e-20)

def wing(g, dur, lv, fc=(150, 560), power=2.4, skew=.8, rustle=-13, p=0.0, width=.8, dull=0.0, tail=.35, bright=5000):
    """one stroke of a great soft wing.  dur = seconds of the stroke, lv = loudest 400 ms (LUFS).  The air is loudest and highest where the wing is fastest;
    feathers follow a little late.  Sample 0 = start of the stroke."""
    L = int((dur + tail + .1) * SR); t = np.arange(L) / SR; v = lambda q: np.where((q > 0) & (q < dur), np.sin(np.pi * np.clip(q / dur, 0, 1) ** skew), 0.0) ** 1.0
    lag = lambda q, k: np.maximum(v(q), .55 * np.exp(-np.maximum(q - dur * .75, 0) / k) * (q > dur * .5) * v(np.full_like(q, dur * .75)))
    x = noise(g, L, .55); air = stft_gain(x, lambda q, f: 20 * np.log10(np.maximum(lag(q, .10), 1e-4))[:, None] * power + band(f, fc[0] + (fc[1] - fc[0]) * lag(q, .10) ** 1.3, 5, 8.5) + lp(5200, 2)(np.maximum(f, 20))[None] - dull * np.maximum(np.log2(np.maximum(f, 20) / 700), 0)[None], 1024)
    air *= lin(lv - lufs_peak(air)); out = air
    if rustle is not None:
        r = rec(SHAKER, 'feather rustle', .07, .60); k = np.zeros((L, 2))
        # a longer rustle from short pieces of the recording, overlapped at random
        for j in range(int(L / SR / .045)):
            a = int(g.integers(0, int(.22 * SR))); m = int(.09 * SR); b = int((j * .045 + g.uniform(-.015, .015)) * SR); u = r[a:a + m] * np.hanning(m)[:, None] * g.uniform(.5, 1.2); u = u[:, ::-1] if g.random() < .5 else u
            if b >= 0 and b + m < L: k[b:b + m] += u
        k = stft_gain(k, lambda q, f: 20 * np.log10(np.maximum(lag(q - .035, .13), 1e-4))[:, None] * (power + .4) + (eq(hp(1500, 2), lp(bright, 4))(np.maximum(f, 20)))[None] - dull * 2 * np.maximum(np.log2(np.maximum(f, 20) / 1500), 0)[None], 512); out = out + k * lin(lv + rustle - lufs_peak(k))
    return turn(out, p, width) * (1 - ramp(t, L / SR - .12, L / SR - .005))[:, None]
def whump(f0, f1, lv_db, rise=.035, fall=.16):
    """the push of air one feels rather than hears: a low pulse gliding from f0 to f1 Hz"""
    L = int(.9 * SR); t = np.arange(L) / SR; e = np.where(t < rise, np.sin(np.pi / 2 * np.minimum(t / rise, 1)) ** 1.2, np.exp(-(t - rise) / fall)); f = f1 + (f0 - f1) * np.exp(-t / .07); y = np.sin(2 * np.pi * np.cumsum(f) / SR + .3) * e; y *= 1 - ramp(t, .6, .88)
    y = conv(y, fir_min(eq(hp(30, 2), lp(180, 2)), 1024))[:L]; return np.stack([y, y], 1) * lin(lv_db) / np.abs(y).max()

def wind(g, level, leaves):
    """evening wind: three broad bands wandering slowly, a low breath, and leaves (recorded) that answer the gusts"""
    out = np.zeros((N, 2)); gust = slow(g, N, .10, .45)
    for i, (fc, spread, lv) in enumerate(((210, .35, 0), (430, .5, -3), (900, .6, -10))):
        m, q = slow(g, N, .12, .6), slow(g, N, .15, .7); fcur = lambda t, m=m, fc=fc, s=spread: fc * 2 ** (s * np.interp(t, T, m)); lcur = lambda t, q=q, lv=lv: lv + 3.0 * np.interp(t, T, q) + 2.5 * np.interp(t, T, gust)
        out += stft_gain(noise(g, N, .25 if i else .7), lambda t, f: lcur(t)[:, None] + band(f, fcur(t), 7, 9), 2048)
    lo = np.stack([conv(out[:, e], fir_min(eq(hp(75, 2), lp(5200, 1)), 2048))[:N] for e in (0, 1)], 1); lo *= lin(-40 - loud(lo))
    r = rec(OCEAN % 1, 'leaves in the wind', 4.0, 15.2)[:N]; f0 = eq(hp(700, 2), lp(5200, 1), bell(1800, -3, 2)); h = stft_gain(r, lambda t, f: (5.0 * np.interp(t, T, gust) + 2.5 * np.interp(t, T, slow(g, N, .3, 1.2)))[:, None] + f0(np.maximum(f, 20))[None], 1024); h *= lin(-40 - loud(h))
    return lo * lin(curve(T, level))[:, None] + h * lin(curve(T, leaves))[:, None]
def grass(g, dur, lv, peak=.30, bright=5600):
    """a ring of wind running outwards through grass and petals; starts in the middle, ends wide"""
    L = int(dur * SR); t = np.arange(L) / SR; r = rec(OCEAN % 3, 'grass and petals', 2.0 + float(g.uniform(0, 6)), dur + .2)[:L]; e = lambda q: 20 * np.log10(np.maximum(np.where(q < peak, np.clip(q / peak, 0, 1) ** 1.6, np.exp(-(q - peak) / (dur * .23))), 1e-4))
    y = stft_gain(r, lambda q, f: e(q)[:, None] + eq(hp(1100, 2), lp(bright, 1.5))(np.maximum(f, 20))[None], 512)
    p = np.zeros((L, 2)); n = int(46 * dur)                                                                         # petals and blades: tiny separate touches
    for _ in range(n):
        a = peak * .5 + g.gamma(2.0, dur * .13); m = int(g.uniform(.004, .012) * SR); i = int(a * SR)
        if i + m >= L: continue
        q = grain(g, m, g.uniform(1700, 4600), 1500) * g.uniform(.25, 1) ** 1.5; s = g.choice((-1, 1)) * min(.95, .15 + a / dur * 1.3) * g.uniform(.5, 1); p[i:i + m] += pan(q, s, False)
    y *= lin(lv - lufs_peak(y)); p *= lin(lv - 7 - lufs_peak(p)); w = np.clip(t / (dur * .5), 0, 1)[:, None]; M = y.mean(1, keepdims=True); y = M * (1 - .55 * w) + (y - M) * (.35 + 1.0 * w)
    return (y + p) * (1 - ramp(t, dur - .35, dur))[:, None]
def overhead(g, lv):
    """the great wings pass over us and away into the picture: 5.2 .. 6.3 s, loudest at 5.58; near = wide, low and full, far = narrow, dull, to the left where the dragon flies"""
    L = int(1.5 * SR); t = np.arange(L) / SR; e = lambda q: curve(q, [[0, -60], [.10, -34], [.22, -13], [.38, 0], [.55, -4], [.75, -13], [1.0, -26], [1.3, -48], [1.5, -80]]); fc = lambda q: curve(q, [[0, 380], [.25, 640], [.40, 520], [.62, 260], [1.0, 190], [1.5, 170]])
    x = stft_gain(noise(g, L, .35), lambda q, f: e(q)[:, None] + band(f, fc(q), 5, 7.5) + lp(4800, 2)(np.maximum(f, 20))[None] - (curve(q, [[0, 1.5], [.35, 0], [.7, 3], [1.5, 6]]))[:, None] * np.maximum(np.log2(np.maximum(f, 20) / 1200), 0)[None], 1024)
    n = np.arange(L); d = curve(t, [[0, .0052], [.40, .0017], [.8, .0058], [1.5, .0066]]) * SR; x += .38 * np.stack([np.interp(n - d, n, x[:, k]) for k in (0, 1)], 1)       # the ground answers: a gentle sweep
    r = rec(OCEAN % 3, 'great wings, feathers', 13.0, 1.7)[:L]; r = stft_gain(r, lambda q, f: (1.25 * e(q))[:, None] + eq(hp(1600, 2), lp(5200, 2))(np.maximum(f, 20))[None], 512); x *= lin(lv - lufs_peak(x)); r *= lin(lv - 11 - lufs_peak(r)); y = x + r
    w = curve(t, [[0, .5], [.38, 1.25], [.8, .7], [1.5, .4]]); M, D = y.mean(1), (y[:, 0] - y[:, 1]) / 2; p = curve(t, [[0, 0], [.35, 0], [.8, -.30], [1.5, -.38]]); th = (p + 1) * np.pi / 4
    return np.stack([M * np.cos(th) * np.sqrt(2) + D * w, M * np.sin(th) * np.sqrt(2) - D * w], 1)
def touch(g):
    """the feather meets the grass: three blades and a breath, then it rocks once"""
    L = int(.7 * SR); y = np.zeros((L, 2)); t = np.arange(L) / SR
    b = noise(g, L, .5); b = stft_gain(b, lambda q, f: (20 * np.log10(np.maximum(np.where(q < .025, np.clip(q / .025, 0, 1), np.exp(-(q - .025) / .055)), 1e-4)))[:, None] + band(f, np.full(len(q), 1700.0), 9, 9), 256); y += b / np.abs(b).max()
    for a, v, p in ((.004, .8, .06), (.021, .5, .0), (.052, .35, .12), (.305, .22, .02), (.34, .16, .1)):
        m = int(.007 * SR); i = int(a * SR); y[i:i + m] += pan(grain(g, m, g.uniform(1800, 2900), 1400), p, False) * v
    return y

def render(seed=8, info=None):
    g = np.random.default_rng(seed); bus = {k: np.zeros((N, 2)) for k in ('wind', 'wings', 'grass', 'over', 'feather')}
    # wind: [time, dB relative to a -40 LUFS bed]
    bus['wind'] = wind(np.random.default_rng(seed + 100), [[0, -40], [.12, -14], [.45, -2], [2.4, -4], [3.2, -3], [3.95, 1], [4.8, 4], [5.6, 5], [6.8, 1], [8.0, 0], [8.75, 3], [9.25, 8.5], [9.7, 6], [10.2, 0], [11.5, -2.5], [13.0, -4], [13.8, -2.5], [14.4, -6], [15, -12]],
                       [[0, -40], [.12, -17], [.45, -5], [2.4, -7], [3.2, -6], [3.95, 0], [4.8, 3], [5.6, 2], [6.8, -3], [8.0, -3], [8.75, 1], [9.25, 7], [9.7, 4], [10.2, -3], [11.5, -6], [13.0, -8], [13.8, -5], [14.4, -9], [15, -16]])
    W = bus['wings']
    for i, t in enumerate((.35, 1.45, 2.55)):                                      # hovering: slow, deep, soft; the wing goes down, then lifts
        put(W, wing(g, .50, -33.5 - .5 * i, (120, 360), 2.2, .85, -12, 0, .7, .3), t); put(W, wing(g, .46, -41.0, (130, 300), 2.0, 1.1, -7, 0, .9, .6), t + .53); put(W, whump(62, 49, -38.5), t)
    put(W, wing(g, .50, -37.5, (130, 440), 1.8, 1.4, -8, 0, .9, .3), 3.22)            # wings go up: an in-breath
    for t, k, f1 in ((3.90, 0, 46.25), (4.65, -.5, 49.0)):                              # the two strong beats; the deep part lands on the bass note (F#, G)
        put(W, wing(g, .36, -24.5 + k, (160, 580), 2.0, .72, -12, 0, .9, 0, bright=5200), t); put(W, whump(73.4, f1, -21 + k, .022, .15), t); put(W, wing(g, .30, -32.5 + k, (200, 480), 1.8, 1.1, -6, 0, 1.0, .3), t + .40)
    for t, lv, p, dl, w in ((5.75, -28.5, -.38, 1.0, .5), (6.75, -34.0, -.41, 1.8, .35), (7.60, -39.5, -.27, 2.6, .2)): put(W, wing(g, .34, lv, (150, 430), 2.0, .8, -14, p, w, dl), t); put(W, wing(g, .30, lv - 8, (150, 330), 2.0, 1.0, -12, p, w, dl), t + .42)
    put(bus['grass'], grass(g, 1.45, -31.5, .30), 3.97); put(bus['grass'], grass(g, 1.5, -33.0, .34, 5200), 4.74)
    put(bus['over'], overhead(g, -22.0), 5.20)
    F = bus['feather']                                                             # the feather: a hardly audible breath in the middle of every swing, then the touch
    for a, b, p0, p1 in ((10.05, 10.75, .2, -.2), (10.75, 11.45, -.2, .2), (11.45, 12.15, .2, -.14), (12.15, 12.80, -.14, .18), (12.80, 13.20, .18, .04)):
        L = int((b - a) * SR); y = wing(g, b - a, -51, (260, 760), 2.0, 1.0, -9, 0, .3, 0, tail=.05, bright=5200)[:L]; put(F, turn(y, p0 + (p1 - p0) * ramp(np.arange(len(y)) / SR, 0, b - a), .4), a)
    y = touch(g); y *= lin(-42.5 - db(np.abs(y).max())); put(F, y, 13.20)
    return bus
if __name__ == '__main__':
    b = render(); np.savez(I.WORK + 'fx.npz', **{k: v.astype(np.float32) for k, v in b.items()}); print({k: (round(lufs_peak(v), 1), round(float(db(np.abs(v).max())), 1)) for k, v in b.items()})
