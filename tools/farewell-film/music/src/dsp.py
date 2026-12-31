"""Sound kit for the farewell score: numpy only, 48 kHz, float64.
reading recordings - resampling (windowed sinc) - gentle EQ (minimum phase) - beating reducer for piano notes - small hall."""
import subprocess, numpy as np
SR = 48000
NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
def midi(name): return NAMES.index(name[:-1]) + 12 * (int(name[-1]) + 1)
def hz(m): return 440.0 * 2 ** ((m - 69) / 12)
def db(x): return 20 * np.log10(np.maximum(np.abs(x), 1e-12))
def lin(d): return 10 ** (np.asarray(d, float) / 20)

# ---------------------------------------------------------------- files
def read(path, t=None):
    """recording -> (n, channels) float64 at the file's own rate, rate"""
    q = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=sample_rate,channels', '-of', 'csv=p=0', path], capture_output=True, text=True).stdout.split('\n')[0].split(',')
    cmd = ['ffmpeg', '-v', 'error', '-threads', '1'] + (['-t', str(t)] if t else []) + ['-i', path, '-f', 'f32le', '-c:a', 'pcm_f32le', '-']
    return np.frombuffer(subprocess.run(cmd, capture_output=True).stdout, np.float32).reshape(-1, int(q[1])).astype(np.float64), int(q[0])
def write24(path, x):
    """(n, 2) float -> 24-bit PCM WAV (RIFF, 48 kHz). Rounds, never clips silently."""
    assert np.abs(x).max() < 1.0, 'clipping'
    v = np.round(x * 8388607.0).astype(np.int32); b = np.zeros((v.shape[0], v.shape[1], 3), np.uint8)
    for k in range(3): b[..., k] = (v >> (8 * k)) & 255
    d = b.tobytes(); ch = x.shape[1]; import struct
    with open(path, 'wb') as f:
        f.write(b'RIFF' + struct.pack('<I', 36 + len(d)) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, ch, SR, SR * ch * 3, ch * 3, 24) + b'data' + struct.pack('<I', len(d)) + d)

# ---------------------------------------------------------------- resampling / filtering
_T = None
def _table(half=24, phases=2048, beta=9.0):
    global _T
    if _T is None:
        k = np.arange(-half + 1, half + 1); f = np.arange(phases + 1)[:, None] / phases; d = k[None] - f
        _T = np.sinc(d * .97) * .97 * np.i0(beta * np.sqrt(np.clip(1 - (d / half) ** 2, 0, 1))) / np.i0(beta)
    return _T, half, phases
def at(x, pos):
    """x (n,) read at fractional positions (windowed sinc, 48 taps)"""
    T, half, ph = _table(); n = len(x); i = np.floor(pos).astype(np.int64); f = (pos - i) * ph; j = f.astype(np.int64); g = f - j
    out = np.zeros(len(pos)); p = np.pad(x, (half, half + 1))
    for s in range(0, len(pos), 65536):
        q = slice(s, s + 65536); w = T[j[q]] * (1 - g[q])[:, None] + T[j[q] + 1] * g[q][:, None]
        ii = i[q][:, None] + np.arange(1, 2 * half + 1)[None]; ok = (ii >= 0) & (ii < len(p)); out[q] = (p[np.clip(ii, 0, len(p) - 1)] * ok * w).sum(1)
    return out
def fir_min(curve, n=2048):
    """minimum-phase FIR (at 48 kHz) from a function f -> dB"""
    N = 16384; f = np.fft.rfftfreq(N, 1 / SR); L = np.log(10) / 20 * np.clip(curve(np.maximum(f, 1.0)), -90, 40)
    c = np.fft.irfft(L, N); w = np.zeros(N); w[0] = 1; w[1:N // 2] = 2; w[N // 2] = 1
    h = np.fft.irfft(np.exp(np.fft.rfft(c * w)), N)[:n]; h[-n // 4:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(n // 4) / (n // 4)); return h
def conv(x, h):
    """x (n,) or (n, c) * h (m,) -> length n + m - 1"""
    n = x.shape[0] + len(h) - 1; N = 1 << int(np.ceil(np.log2(n))); H = np.fft.rfft(h, N)
    return np.fft.irfft(np.fft.rfft(x, N, axis=0) * (H if x.ndim == 1 else H[:, None]), N, axis=0)[:n]
def hp(fc, order=2): return lambda f: -10 * np.log10(1 + (fc / f) ** (2 * order))
def lp(fc, order=2): return lambda f: -10 * np.log10(1 + (f / fc) ** (2 * order))
def shelf(fc, gain, slope=1.0): return lambda f: gain / (1 + (fc / f) ** (2 * slope))          # gain dB above fc
def bell(fc, gain, octaves): return lambda f: gain * np.exp(-.5 * (np.log2(f / fc) / (octaves / 2)) ** 2)
def eq(*c): return lambda f: sum(q(f) for q in c)
def ramp(t, a, b):
    """0 before a, 1 after b, cosine between"""
    return 0.5 - 0.5 * np.cos(np.pi * np.clip((np.asarray(t, float) - a) / (b - a), 0, 1))
def curve(t, pts):
    """smooth monotone (PCHIP) curve through [[time, value], ...]"""
    P = np.array(pts, float); x, y = P[:, 0], P[:, 1]; h = np.diff(x); d = np.diff(y) / h; m = np.zeros(len(x))
    for k in range(1, len(x) - 1):
        if d[k - 1] * d[k] > 0: w1, w2 = 2 * h[k] + h[k - 1], h[k] + 2 * h[k - 1]; m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k])
    t = np.clip(t, x[0], x[-1]); i = np.clip(np.searchsorted(x, t, 'right') - 1, 0, len(h) - 1); s = (t - x[i]) / h[i]
    return (1 + 2 * s) * (1 - s) ** 2 * y[i] + s * (1 - s) ** 2 * h[i] * m[i] + s * s * (3 - 2 * s) * y[i + 1] + s * s * (s - 1) * h[i] * m[i + 1]

# ---------------------------------------------------------------- loudness (BS.1770 weighting)
def _biquad(f, b, a):
    z = np.exp(-2j * np.pi * f / SR); return np.abs((b[0] + b[1] * z + b[2] * z * z) / (1 + a[0] * z + a[1] * z * z))
def kweight(f):
    return _biquad(f, (1.53512485958697, -2.69169618940638, 1.19839281085285), (-1.69065929318241, 0.73248077421585)) * _biquad(f, (1.0, -2.0, 1.0), (-1.99004745483398, 0.99007225036621))
def kfilter(x):
    N = 1 << int(np.ceil(np.log2(len(x) + 8192))); f = np.fft.rfftfreq(N, 1 / SR); w = kweight(f)
    return np.fft.irfft(np.fft.rfft(x, N, axis=0) * (w if x.ndim == 1 else w[:, None]), N, axis=0)[:len(x)]
def loud(x):
    """loudness of a piece of (n,) or (n, 2) sound: LUFS without gating (a mono signal counts as both channels)"""
    k = kfilter(x); p = (k ** 2).mean(0); return -0.691 + 10 * np.log10((2 * p if np.ndim(p) == 0 else p.sum()) + 1e-20)

# ---------------------------------------------------------------- piano: smaller beating
def _zoom(x, sr, fc, half, dec):
    n = len(x); L = int(round(2 * sr / half)) | 1; w = np.hanning(L + 2)[1:-1]; w /= w.sum(); N = 1 << int(np.ceil(np.log2(n + L)))
    c = x * np.exp(-2j * np.pi * fc * np.arange(n) / sr); return 2 * np.fft.ifft(np.fft.fft(c, N) * np.fft.fft(w, N))[L // 2:L // 2 + n][::dec]
def _up(z, dec, n):
    """cubic (Catmull-Rom) interpolation of an envelope back to n samples"""
    p = np.arange(n) / dec; i = np.minimum(p.astype(int), len(z) - 1); s = p - i; g = lambda k: z[np.clip(i + k, 0, len(z) - 1)]
    a, b, c, d = g(-1), g(0), g(1), g(2); return b + .5 * s * (c - a + s * (2 * a - 5 * b + 4 * c - d + s * (3 * (b - c) + d - a)))
def f0_of(x, sr, guess, a=.1, b=1.2):
    s = x[int(a * sr):int(b * sr)]; N = 1 << 19; S = np.abs(np.fft.rfft(s * np.blackman(len(s)), N)); d = sr / N; i, j = int(guess * .97 / d), int(guess * 1.03 / d); return (i + int(np.argmax(S[i:j]))) * d
def _decay(P, t):
    """natural decay of a partial: its power P(t) as a sum of falling exponentials with positive weights (non-negative least squares, relative error).
    Beating leaves the mean power alone, so this is the note as its strings would sound without rubbing against each other; it can only fall, and
    fast first, slow later, as a piano does."""
    T60 = np.geomspace(.25, 60, 14); A = np.exp(-13.8155 * t[:, None] / T60[None]); k = max(3, int(.25 * len(t) / t[-1])) | 1
    m = np.convolve(np.pad(P, k // 2, mode='edge'), np.ones(k) / k, 'valid'); W = 1 / np.maximum(m, m.max() * 1e-7); B = A * W[:, None]; y = P * W; G = B.T @ B + 1e-9 * np.eye(14); c = B.T @ y; x = np.full(14, P[:k].mean() / 14 + 1e-20)
    for _ in range(3000): x *= c / (G @ x + 1e-300)
    return x, T60
def debeat(x, sr, f0, alpha=0.35, partials=8, fmax=7000.0, info=None):
    """The 2-3 strings of a piano note beat against each other.  Every partial is written as (natural decay) x (deviation); the deviation, in level and
    in phase, is raised to the power alpha: 1 = as recorded, 0 = none.  Everything outside the partials (hammer, wood, resonance, room) and the first
    30 ms stay as recorded."""
    n = len(x); y = x.copy(); dec = max(1, int(sr // 400)); r = sr / dec; T = np.arange(n) / sr
    for h in range(1, partials + 1):
        g = f0 * h * np.sqrt((1 + 4e-4 * h * h) / (1 + 4e-4))
        if g > fmax: break
        fc = f0_of(x, sr, g, .08, 1.0); half = min(30.0, .3 * f0); z = _zoom(x, sr, fc, half, dec); t = np.arange(len(z)) / r
        L = db(z); nb = np.median(db(_zoom(x, sr, fc + 2.2 * half, half, dec))[int(.5 * r):int(3 * r)])                      # noise beside the partial
        a = int(.05 * r); over = np.where(L[a:] > max(nb + 10, L[a:a + 40].max() - 48))[0]
        if len(over) < .25 * r: continue
        e = min(a + over[-1], len(z) - 1); k = np.arange(a, e); c, T60 = _decay(np.abs(z[k]) ** 2, t[k] - t[a])
        S = 10 * np.log10((np.exp(-13.8155 * np.maximum(t - t[a], 0)[:, None] / T60[None]) * c[None]).sum(1) + 1e-20)
        ph = np.unwrap(np.angle(z)); w2 = np.abs(z[k]) ** 2; q = np.polyfit(t[k], ph[k], 1, w=np.sqrt(w2) + 1e-9); zs = 10 ** (S / 20) * np.exp(1j * np.polyval(q, t))
        dev = np.log(np.abs(z) / np.abs(zs) + 1e-9); th = np.unwrap(np.angle(z / zs)); th -= (th[k] * w2).sum() / w2.sum()
        zn = np.abs(zs) * np.exp(alpha * dev) * np.exp(1j * (np.polyval(q, t) + alpha * th)); j = int(.06 * r); zn *= np.exp(1j * (np.angle(z[j]) - np.angle(zn[j])))   # same phase as the untouched attack
        win = ramp(t, .03, .10) * (1 - ramp(t, t[e] - .5, t[e])); y += (_up((zn - z) * win, dec, n) * np.exp(2j * np.pi * fc * T)).real
        if info is not None: info.append((h, round(fc, 1), round(float(np.std(dev[k]) * 8.686), 1), round(t[e], 2), round(float(np.abs(dev[k] * (1 - alpha) * 8.686)[:int(.4 * r)].max()), 1)))
    return y

# ---------------------------------------------------------------- the hall
def hall(src, seed, rt=((62, 2.0), (125, 2.0), (250, 1.95), (500, 1.9), (1000, 1.8), (2000, 1.55), (4000, 1.15), (8000, .7), (16000, .4)),
         room=(13.0, 20.0, 9.0), ear=(6.5, 13.0, 1.7), seconds=3.0, er_db=0.0, tail_db=0.0, predelay=None):
    """Impulse response (n, 2) of a small wooden hall, WITHOUT the direct sound.  src = (x, y, z) metres, listener looks towards y = 0.
    Early reflections by mirror images (slightly irregular walls, every bounce loses highs), then a dense tail whose decay depends on the pitch;
    left/right are coherent in the lows and independent in the highs, like two microphones 20 cm apart.  Normalised to unit energy."""
    g = np.random.default_rng(seed); n = int(seconds * SR); out = np.zeros((n, 2)); c = 343.0; ears = [np.array(ear) + (s * .10, 0, 0) for s in (-1, 1)]
    d0 = np.linalg.norm(np.array(src) - ear); N = 1 << 16; f = np.fft.rfftfreq(N, 1 / SR); groups = {}
    for ix in range(-3, 4):
        for iy in range(-3, 4):
            for iz in range(-2, 3):
                b = abs(ix) + abs(iy) + abs(iz)
                if b == 0 or b > 4: continue
                p = [(i * r + (s if i % 2 == 0 else r - s)) for i, r, s in zip((ix, iy, iz), room, src)]; p = np.array(p) + g.normal(0, .12 * b, 3)
                for e in (0, 1):
                    v = p - ears[e]; d = np.linalg.norm(v); az = np.arctan2(v[0], -v[1]); want = (-1 if e == 0 else 1) * np.deg2rad(48); card = .62 + .38 * np.cos(az - want)
                    k = (d - d0) / c * SR
                    if 0 < k < n - 64: groups.setdefault(b, []).append((k, card * d0 / d * .80 ** b * g.uniform(.8, 1.1) * (1 if g.random() > .15 else -1), e))
    for b, L in groups.items():
        x = np.zeros((n, 2)); i0 = np.arange(-15, 17)
        for k, a, e in L:
            i = int(k); w = np.sinc(i0 - (k - i)) * np.hanning(34)[1:-1]; j = i + i0; ok = j >= 0; x[j[ok], e] += a * w[ok]
        fir = fir_min(eq(lp(9000 / b ** .5, 1), shelf(4000, -1.5 * b)), 512)
        for e in (0, 1): out[:, e] += conv(x[:, e], fir)[:n]
    early = np.sqrt((out ** 2).sum()); t = np.arange(n) / SR; edges = [q[0] for q in rt]; tail = np.zeros((n, 2)); M = 1 << int(np.ceil(np.log2(n))); F = np.fft.rfftfreq(M, 1 / SR)
    A, B = np.fft.rfft(g.standard_normal(n), M), np.fft.rfft(g.standard_normal(n), M); coh = np.clip(np.sinc(2 * F * .22 / c), 0, .98) ; a, b = np.sqrt((1 + coh) / 2), np.sqrt((1 - coh) / 2)
    for i, (fc, T60) in enumerate(rt):                                                                                         # octave bands, raised cosine in log f
        l = np.log2(np.maximum(F, 1.0) / fc); w = np.where(np.abs(l) < 1, .5 + .5 * np.cos(np.pi * np.clip(l, -1, 1)), 0.0)
        if i == 0: w = np.where(l < 0, 1.0, w)
        if i == len(rt) - 1: w = np.where(l > 0, 1.0, w)
        env = np.exp(-6.9078 * t / T60)[:, None]
        tail += np.stack([np.fft.irfft((a * A + b * B) * w, M)[:n], np.fft.irfft((a * A - b * B) * w, M)[:n]], 1) * env
    pd = .016 if predelay is None else predelay; tail *= (ramp(t, pd, pd + .05) ** 1.2)[:, None]
    tail = np.stack([conv(tail[:, e], fir_min(eq(hp(70, 1), shelf(3500, -4), lp(11000, 1)), 1024))[:n] for e in (0, 1)], 1)
    tail *= early * 10 ** (tail_db / 20) * 1.15 / np.sqrt((tail ** 2).sum()); ir = out * 10 ** (er_db / 20) + tail
    ir *= (1 - ramp(t, seconds - .4, seconds))[:, None]; return ir / np.sqrt((ir ** 2).sum() / 2)
def wet(x, ir):
    """x (n,) mono send or (n, 2) -> (n, 2), same length"""
    if x.ndim == 1: return np.stack([conv(x, ir[:, e])[:len(x)] for e in (0, 1)], 1)
    return np.stack([conv(x[:, e] * .8 + x[:, 1 - e] * .2, ir[:, e])[:len(x)] for e in (0, 1)], 1)
def pan(x, p, itd=True):
    """mono -> stereo. p -1 (left) .. +1 (right), number or curve; constant power plus up to .35 ms of time difference (the far ear hears it later)"""
    if np.ndim(p) == 0:
        th = (p + 1) * np.pi / 4; L, R = x * np.cos(th), x * np.sin(th); d = int(round(abs(p) * .00035 * SR)) if itd else 0
        if d: late = R if p < 0 else L; late[:] = np.concatenate([np.zeros(d), late[:-d]])
        return np.stack([L, R], 1)
    p = np.asarray(p, float); th = (p + 1) * np.pi / 4; n = np.arange(len(x)); d = .00035 * SR * p; f = lambda y, q: np.interp(n - q, n, y)
    return np.stack([f(x * np.cos(th), np.maximum(d, 0)), f(x * np.sin(th), np.maximum(-d, 0))], 1) if itd else np.stack([x * np.cos(th), x * np.sin(th)], 1)
