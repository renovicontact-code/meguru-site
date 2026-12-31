"""Draws score-picture.png from the finished files on disk: events of the film, spectrogram, momentary loudness of the score and its three stems, waveform.
python3 src/picture.py"""
import os, wave, numpy as np
from PIL import Image, ImageDraw, ImageFont
from dsp import *
H = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = 2                                   # drawn twice as large, then reduced: smooth lines
SURF, INK, INK2, GRID = (25, 25, 25), (239, 239, 239), (156, 156, 156), (52, 52, 52)
COL = dict(score=(239, 239, 239), piano=(51, 140, 237), strings_harp=(231, 102, 36), effects=(0, 168, 136)); NAME = dict(score='whole score', piano='piano', strings_harp='strings, harp, bell', effects='effects')
RAMP = np.array([(25, 25, 25), (20, 40, 74), (15, 74, 150), (35, 112, 205), (81, 156, 237), (157, 200, 247), (240, 247, 255)], float); STEP = np.array([0, .16, .36, .56, .74, .90, 1.0])
F = lambda px, w='Regular': ImageFont.truetype(f'/usr/share/fonts/opentype/inter/Inter-{w}.otf', px * S)
def rd(p):
    w = wave.open(p); n, c = w.getnframes(), w.getnchannels(); q = np.frombuffer(w.readframes(n), np.uint8).reshape(-1, 3).astype(np.int32); v = q[:, 0] | q[:, 1] << 8 | q[:, 2] << 16; return np.where(v >= 1 << 23, v - (1 << 24), v).reshape(-1, c) / 8388608.0
X = {'score': rd(H + '/score.wav'), **{k: rd(f'{H}/stems/{k}.wav') for k in ('piano', 'strings_harp', 'effects')}}
W, L0, R0 = 1880, 78, 26; PW = W - L0 - R0; tx = lambda t: (L0 + t / 15 * PW) * S
rows = dict(events=(94, 172), spec=(218, 738), loud=(800, 1150), wave=(1206, 1326)); im = Image.new('RGB', (W * S, 1380 * S), SURF); d = ImageDraw.Draw(im)
def text(x, y, s, f, c=INK, a='la', box=False):
    if box: q = d.textbbox((x, y), s, font=f, anchor=a); d.rectangle([q[0] - 5 * S, q[1] - 4 * S, q[2] + 5 * S, q[3] + 4 * S], fill=SURF)
    d.text((x, y), s, font=f, fill=c, anchor=a)
def momentary(x, w=.4, hop=.02):
    k = np.concatenate([[0], np.cumsum((kfilter(x) ** 2).sum(1))]); m = int(w * SR / 2); t = np.arange(.0, 15.0 + 1e-9, hop); a = np.clip((t * SR).astype(int) - m, 0, len(x)); b = np.clip((t * SR).astype(int) + m, 0, len(x)); return t, -0.691 + 10 * np.log10((k[b] - k[a]) / (2 * m) + 1e-20)
k = np.concatenate([[0], np.cumsum((kfilter(X['score']) ** 2).sum(1))]); i = np.arange(0, 15 * SR - int(.4 * SR) + 1, int(.1 * SR)); p = (k[i + int(.4 * SR)] - k[i]) / int(.4 * SR); l = -0.691 + 10 * np.log10(p + 1e-20); r = -0.691 + 10 * np.log10(p[l > -70].mean()) - 10; integ = -0.691 + 10 * np.log10(p[l > max(-70, r)].mean())
up = 0.0
for e in (0, 1):
    Z = np.fft.rfft(np.pad(X['score'][:, e], 4096)); up = max(up, np.abs(np.fft.irfft(np.pad(Z, (0, (15 * SR + 8192) * 2 + 1 - len(Z))), (15 * SR + 8192) * 4) * 4).max())
text(L0 * S, 20 * S, 'Farewell score, 15.0 s', F(24, 'SemiBold')); text(L0 * S, 54 * S, f'Integrated {integ:.1f} LUFS, true peak {db(up):.1f} dBTP, first 50 ms below {np.ceil(db(np.abs(X["score"][:2400]).max())):.0f} dBFS, last 20 ms digital silence' if np.abs(X['score'][-960:]).max() == 0 else 'END IS NOT SILENT', F(14), INK2)
# ---- events: hairlines through all panels, names in three rows
EV = [(.35, 'wing', 2), (.90, 'coin', 0), (1.40, 'book', 0), (1.45, 'wing', 2), (1.90, 'heart', 0), (2.40, 'star', 0), (2.55, 'wing', 2), (3.90, 'strong beat', 1), (4.65, 'strong beat', 0), (5.40, 'passes overhead', 1), (5.75, 'far beat', 2), (6.75, 'far beat', 2), (7.60, 'far beat', 2), (8.10, 'glide', 1),
      (8.95, 'twinkle', 0), (10.05, 'turn 1', 1), (10.75, 'turn 2', 1), (11.45, 'turn 3', 1), (12.15, 'turn 4', 1), (12.80, 'turn 5', 1), (13.20, 'landing', 0), (14.25, 'fade', 0)]
for t, n, row in EV:
    for a, b in (((rows['events'][0] + 26 * row + 2) * S, (rows['spec'][0] - 2) * S), *[(rows[q][0] * S, rows[q][1] * S) for q in ('loud', 'wave')]): d.line([(tx(t), a), (tx(t), b)], fill=(84, 84, 84), width=S)
for t, n, row in EV:                                                               # names last, on a little ground of their own, so that no line runs through a word
    y = (rows['events'][0] + 26 * row) * S; f = F(12); q = d.textbbox((tx(t) + 5 * S, y), f'{n} {t:.2f}', font=f); d.rectangle([q[0] - 2 * S, q[1] - 2 * S, q[2] + 3 * S, q[3] + 2 * S], fill=SURF); text(tx(t) + 5 * S, y, f'{n} {t:.2f}', f, INK2 if n in ('wing', 'far beat') else INK)
# ---- spectrogram
y0, y1 = rows['spec']; M = X['score'].mean(1); n = 8192; hop = 15 * SR / PW; w = np.hanning(n); P = np.pad(M, n); f0, f1 = 35.0, 14000.0; fy = f0 * (f1 / f0) ** (np.arange(y1 - y0)[::-1] / (y1 - y0 - 1)); g = np.zeros((y1 - y0, PW)); b = fy / (SR / n)
for c in range(PW): a = int(n + (c + .5) * hop - n / 2); A = np.abs(np.fft.rfft(P[a:a + n] * w)) / (n / 4); g[:, c] = np.maximum(np.interp(b, np.arange(len(A)), A), 0)
v = np.clip((db(g) + 100) / 74, 0, 1); img = np.stack([np.interp(v, STEP, RAMP[:, q]) for q in range(3)], -1).astype(np.uint8); im.paste(Image.fromarray(img).resize((PW * S, (y1 - y0) * S), Image.LANCZOS), (L0 * S, y0 * S)); d = ImageDraw.Draw(im)
for t, *_ in EV: d.line([(tx(t), y0 * S), (tx(t), (y0 + 9) * S)], fill=(200, 200, 200), width=S); d.line([(tx(t), (y1 - 9) * S), (tx(t), y1 * S)], fill=(200, 200, 200), width=S)
for q in (50, 100, 200, 500, 1000, 2000, 5000, 10000): y = (y0 + (y1 - y0 - 1) * (1 - np.log(q / f0) / np.log(f1 / f0))) * S; d.line([((L0 - 6) * S, y), (L0 * S, y)], fill=INK2, width=S); text((L0 - 10) * S, y, f'{q:,}', F(12), INK2, 'rm')
text(L0 * S, (y0 - 14) * S, 'Spectrogram, Hz (dark = quiet, light = loud, 74 dB range)', F(13, 'Medium'), INK2, 'ls', True)
# ---- loudness
y0, y1 = rows['loud']; lo, hi = -60, -5; ly = lambda q: (y0 + (hi - q) / (hi - lo) * (y1 - y0)) * S
text(L0 * S, (y0 - 32) * S, 'Momentary loudness, LUFS (400 ms windows)', F(13, 'Medium'), INK2, 'ls'); x = L0 * S + 360 * S
for q in ('score', 'piano', 'strings_harp', 'effects'): d.line([(x, (y0 - 37) * S), (x + 26 * S, (y0 - 37) * S)], fill=COL[q], width=(3 if q == 'score' else 2) * S); text(x + 34 * S, (y0 - 32) * S, NAME[q], F(13), INK, 'ls'); x += 58 * S + d.textlength(NAME[q], font=F(13))
for q in range(lo, hi + 1, 10): d.line([(L0 * S, ly(q)), ((L0 + PW) * S, ly(q))], fill=GRID, width=S); text((L0 - 10) * S, ly(q), f'{q}'.replace('-', '\u2212'), F(12), INK2, 'rm')
for q in ('effects', 'strings_harp', 'piano', 'score'):
    t, m = momentary(X[q]); seg = []
    for a, b in list(zip(t, m)) + [(0, -999)]:
        if b > lo: seg.append((tx(a), ly(b)))
        else:
            if len(seg) > 1: d.line(seg, fill=COL[q], width=(3 if q == 'score' else 2) * S, joint='curve')
            seg = []
    if q == 'score': j = int(np.argmax(m)); cx, cy = tx(t[j]), ly(m[j]); d.ellipse([cx - 6 * S, cy - 6 * S, cx + 6 * S, cy + 6 * S], fill=SURF); d.ellipse([cx - 4 * S, cy - 4 * S, cx + 4 * S, cy + 4 * S], fill=INK); text(cx + 10 * S, cy - 6 * S, f'loudest {m[j]:.1f}'.replace('-', '\u2212') + f' at {t[j]:.1f} s', F(12), INK, 'ls')
# ---- waveform
y0, y1 = rows['wave']; mid = (y0 + y1) / 2 * S; half = (y1 - y0) / 2 * S; text(L0 * S, (y0 - 8) * S, 'Waveform (left and right together); the lines are full scale', F(13, 'Medium'), INK2, 'ls')
for s in (-1, 1): d.line([(L0 * S, mid + s * half), ((L0 + PW) * S, mid + s * half)], fill=INK2, width=S)
e = np.linspace(0, 15 * SR, PW * S + 1).astype(int); q = X['score']
for c in range(PW * S): z = q[e[c]:e[c + 1]]; d.line([(L0 * S + c, mid - z.max() * half), (L0 * S + c, mid - z.min() * half + 1)], fill=COL['piano'])
for t in range(16): d.line([(tx(t), rows['wave'][1] * S), (tx(t), (rows['wave'][1] + 6) * S)], fill=INK2, width=S); text(tx(t), (rows['wave'][1] + 10) * S, f'{t} s' if t in (0, 15) else str(t), F(12), INK2, 'ma')
im.resize((W, 1380), Image.LANCZOS).save(H + '/score-picture.png', optimize=True); print(f'score-picture.png: integrated {integ:.2f} LUFS, true peak {db(up):.2f} dBTP')
