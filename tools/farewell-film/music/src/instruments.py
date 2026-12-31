"""The players: recorded piano, strings, harp and hand chime (all CC0), one function per note."""
import os, hashlib, numpy as np
from dsp import *
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = HERE + '/samples/'; WORK = HERE + '/work/'
PIANO = S + 'vcsl/Chordophones/Zithers/Grand Piano, Steinway B/Sus/JHPiano_Sus_Close_%s_%s_rr1.wav'
HARP = S + 'vcsl/Chordophones/Composite Chordophones/Concert Harp/KSHarp_%s.wav'
CHIME = S + 'vcsl/Idiophones/Struck Idiophones/Hand Chimes/sus_%s_r01_main.wav'
STR = dict(vn=S + 'vsco/Strings/Violin Section/susVib/VlnEns_susVib_%s.wav', va=S + 'vsco/Strings/Viola Section/susvib/ViolaEns_susvib_%s_1.wav',
           vc=S + 'vsco/Strings/Cello Section/susvib/susvib_%s_1.wav', cb=S + 'vsco/Strings/Solo Contrabass/SusVib/BKCtbss_SusVib_%s_rr1.wav')
USED = {}                                                                          # every recording that is really heard -> LICENSES.txt
def use(path, what): USED.setdefault(os.path.relpath(path, S), set()).add(what)
def cached(key, make):
    os.makedirs(WORK, exist_ok=True); p = WORK + hashlib.md5(repr(key).encode()).hexdigest() + '.npy'
    if not os.path.exists(p): np.save(p, make().astype(np.float32))
    return np.load(p).astype(np.float64)
def stretch(m): return 0.0 if m < 72 else (m - 72) * .22                              # a little treble stretch, in cents, as tuners do

def _tuned_ratio(x, sr, src, target):
    """input samples per output sample that brings the recorded note `src` (midi) exactly to `target` (midi)"""
    if src < 48:                                                                    # low notes: partials 2..5 carry the pitch
        s = x[int(.1 * sr):int(3 * sr)]; M = 1 << 20; A = np.abs(np.fft.rfft(s * np.blackman(len(s)), M)); d = sr / M; c, w = [], []
        for h in range(2, 6):
            i, j = int(hz(src) * h * .98 / d), int(hz(src) * h * 1.02 / d); k = i + int(np.argmax(A[i:j])); c.append(1200 * np.log2(k * d / hz(src) / h)); w.append(A[k])
        cents = float(np.average(c, weights=w))
    else: cents = 1200 * np.log2(f0_of(x, sr, hz(src)) / hz(src))
    return 2 ** ((target - src - (cents - stretch(target)) / 100) / 12) * sr / SR, cents

def piano(note, src, lv, seconds, soft=.5, alpha=.35, body=0.0, release=None, sing=0.0):
    """mono, onset exactly at sample 0.  src 'E5:vl2:L', lv = loudness (LUFS, first 0.4 s), soft 0..1 = darker, release = (time, T60) damper,
    sing = dB by which the tone is held up against the knock of the hammer (voicing: softer hammer, longer song)"""
    n, vl, ch = src.split(':'); path = PIANO % (n, vl); use(path, 'piano ' + note)
    def make():
        x, sr = read(path); x = x[:, 'LR'.index(ch)]; f0 = f0_of(x, sr, hz(midi(n)))
        y = debeat(x, sr, f0, alpha) if midi(n) >= 48 else x; r, _ = _tuned_ratio(x, sr, midi(n), midi(note))
        L = int(min(len(x) / r - 64, 9.5 * SR)); return at(y, np.arange(L) * r)
    y = cached(('piano3', n, vl, ch, note, alpha), make); f = hz(midi(note)); L = min(len(y), int(seconds * SR)); y = y[:L].copy(); t = np.arange(L) / SR
    y = conv(y, fir_min(eq(hp(max(32, min((.62 if f < 600 else .56) * f, 800)), 3 if f > 300 else 2), shelf(2400, -6.5 * soft, .8), lp(13000 - 4500 * soft, 2), bell(260, 1.2 * body, 2.2)), 1536))[:L]
    dark = conv(y, fir_min(lp(max(2600, 3.2 * f), 1), 512))[:L]; w = ramp(t, .25, 2.2); y = y * (1 - w) + dark * w      # highs die first, hiss goes with them
    if sing: y *= lin(sing * (1 - np.exp(-t / .20)))
    y *= lin(lv - loud(y[:int(.4 * SR)]))
    if release: y *= 10 ** (-3 * np.maximum(t - release[0], 0) / release[1])
    y *= 1 - ramp(t, t[-1] - .25, t[-1]); return y

HARPS = {'D2_mf1': .0443, 'A2_mf1': .0391, 'C3_mf3': .0063, 'E3_mf1': .0542, 'G3_mf1': .0681, 'B3_mf1': .0352, 'D4_mf1': .0262, 'F4_mf1': .0149, 'A4_mf1': .0224, 'C5_mf1': .0261, 'E5_mf1': .0253, 'G5_mf1': .0219,
         'B5_mf1': .0228, 'D6_mf1': .0211, 'F6_mf1': .0292, 'A6_mf1': .0388, 'B6_mf1': .0241, 'F7_p1': .0127}
def harp(note, lv, seconds=3.0, src=None, soft=.4):
    m = midi(note); name = src or min((k for k in HARPS if k != 'F7_p1' or m > 98), key=lambda k: (abs(midi(k.split('_')[0]) - m), midi(k.split('_')[0]) < m)); path = HARP % name; use(path, 'harp ' + note)
    def make():
        x, sr = read(path); i = int((HARPS[name] - .0012) * sr); x = x[i:]; s0 = midi(name.split('_')[0]); e = (x ** 2).mean(0); x = x[:, int(np.argmax(e))]
        f0 = f0_of(x, sr, hz(s0) * 2 ** (-20 / 1200), .06, .7); r = hz(m) * 2 ** (stretch(m) / 1200) / f0 * sr / SR; L = int(min(len(x) / r - 64, 4.5 * SR)); y = at(x, np.arange(L) * r); y[:48] *= np.linspace(0, 1, 48) ** 2; return y
    y = cached(('harp2', name, note), make); L = min(len(y), int(seconds * SR)); y = y[:L].copy(); t = np.arange(L) / SR; f = hz(m)
    y = conv(y, fir_min(eq(hp(max(50, .6 * f if f < 700 else 420), 3), shelf(3000, -6 * soft, .8), lp(11000, 2)), 1536))[:L]
    y *= lin(lv - loud(y[:int(.25 * SR)])) * (1 - ramp(t, min(1.5, t[-1] - .4), t[-1])); return y

def chime(note, lv, seconds=3.2, src=None):
    """hand chime; the file name is one octave below its sound"""
    src = src or ('A#5' if midi(note) <= midi('A#6') else 'C6')
    path = CHIME % src; use(path, 'high bell ' + note); m = midi(note)
    def make():
        x, sr = read(path); x = x[:, int(np.argmax((x ** 2).mean(0)))]; s0 = midi(src) + 12; f0 = f0_of(x, sr, hz(s0)); r = hz(m) / f0 * sr / SR; i = int(.0055 * sr); L = int((len(x) - i) / r - 64); return at(x, i + np.arange(L) * r)
    y = cached(('chime', src, note), make); L = min(len(y), int(seconds * SR)); y = y[:L].copy(); t = np.arange(L) / SR; y *= ramp(t, 0, .004)
    y = conv(y, fir_min(eq(hp(900, 3), lp(9000, 2)), 1024))[:L]; y *= lin(lv - loud(y[:int(.4 * SR)])) * (1 - ramp(t, t[-1] - 1.0, t[-1])); return y

# ms from the start of each recording until the bow speaks (-6 dB of its steady level), measured
SPEAK = {('vn', 'A3_v2'): 110, ('vn', 'C4_v2'): 70, ('vn', 'E4_v2'): 160, ('vn', 'F#3_v2'): 200, ('vn', 'G4_v2'): 280, ('va', 'B2_v2'): 45, ('va', 'G2_v2'): 35, ('va', 'D3_v2'): 105, ('va', 'F3_v2'): 40,
         ('vc', 'G1_v3'): 30, ('vc', 'B1_v3'): 80, ('vc', 'D2_v3'): 12, ('vc', 'A2_v3'): 35, ('vc', 'C3_v3'): 5, ('cb', 'A#0_v1'): 90}
def section(sec, notes, dyn, N, dark=(1500, 5200), width=.8, pos=0.0, lowmono=140):
    """A string section playing legato: notes = [(from, to, note, file, seconds into the recording, fade in, fade out)]
    (seconds = 'bow': the recorded attack itself, started early enough to speak on the beat), dyn = loudness curve [[t, LUFS]...].
    Level and brightness follow the same curve, as bows do."""
    out = np.zeros((N, 2)); T = np.arange(N) / SR
    for a, b, note, file, off, fi, fo in notes:
        path = STR[sec] % file; use(path, {'vn': 'violins ', 'va': 'violas ', 'vc': 'cellos ', 'cb': 'double bass '}[sec] + note); m = midi(note); base = file.split('_')[0]; s0 = midi(base) + 12
        def make():
            x, sr = read(path); mo = x.mean(1); i0 = int(1.2 * sr); seg = mo[i0:i0 + int(4 * sr)]; M = 1 << 19; A = np.abs(np.fft.rfft(seg * np.blackman(len(seg)), M)); d = sr / M; c, w = [], []
            for h in (1, 2, 3):
                i, j = int(hz(s0) * h * .98 / d), int(hz(s0) * h * 1.02 / d); p = A[i:j] ** 2; c.append(1200 * np.log2((np.arange(i, j) * p).sum() / p.sum() * d / hz(s0) / h)); w.append(np.sqrt(p.max()))
            r = hz(m) / (hz(s0) * 2 ** (float(np.average(c, weights=w)) / 1200)) * sr / SR; L = int(len(x) / r - 64); return np.stack([at(x[:, e], np.arange(L) * r) for e in (0, 1)], 1)
        y = cached(('str3', path, note), make); ref = loud(y[int(1.0 * SR):int(5 * SR)]); early = SPEAK[(sec, file)] / 1000 - .015 if off == 'bow' else 0
        if off == 'bow': off, fi = 0.0, fi; a = a - max(early, .02) + fi / 2
        s = max(0, int((a - fi / 2) * SR)); e = min(N, int((b + fo / 2) * SR)); i = int(off * SR); L = min(e - s, len(y) - i); y = y[i:i + L] * lin(-ref); t = T[s:s + L]
        # slow evening-out of bow noise and level drift inside the recording (0.5 s), so that the phrase curve is what is heard
        p = (y ** 2).sum(1); k = int(.5 * SR); c = np.cumsum(np.concatenate([np.full(k // 2 + 1, p[:k].mean()), p, np.full(k // 2, p[-k:].mean())])); lev = np.sqrt((c[k:k + L] - c[:L]) / k); y = y * (np.median(lev) / np.maximum(lev, 1e-9))[:, None] ** .8
        g = np.sin(np.pi / 2 * ramp(t, a - fi / 2, a + fi / 2)) * np.cos(np.pi / 2 * ramp(t, b - fo / 2, b + fo / 2)); out[s:s + L] += y * g[:, None]
    f0 = min(hz(midi(q[2])) for q in notes); base = fir_min(eq(hp(.72 * f0, 3), shelf(2800, -6, .9), lp(8500, 2)), 1536)
    out = np.stack([conv(out[:, e], base)[:N] for e in (0, 1)], 1); low = np.stack([conv(out[:, e], fir_min(lp(dark[0], 1), 512))[:N] for e in (0, 1)], 1); hi = np.stack([conv(out[:, e], fir_min(lp(dark[1], 1), 512))[:N] for e in (0, 1)], 1)
    L = curve(T, dyn); top = max(p[1] for p in dyn); w = np.clip((L - (top - 16)) / 16, 0, 1)[:, None]; out = (low * (1 - w) + hi * w) * lin(L)[:, None]
    M, D = out.mean(1), (out[:, 0] - out[:, 1]) / 2 * width; D -= conv(D, fir_min(lp(lowmono, 2), 1024))[:N]; th = (pos + 1) * np.pi / 4; gl, gr = np.cos(th) * np.sqrt(2), np.sin(th) * np.sqrt(2); return np.stack([M * gl + D, M * gr - D], 1)
