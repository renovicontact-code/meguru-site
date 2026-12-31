"""Blades of the painted lawn that stand in front of the feather once it lies there: a mask (1 = the painting stays in front), following strokes that really are in the painting; and the sunlit part of the lawn."""
import numpy as np, cv2
from geo import *
BG = __import__('os').environ['FILM'] + '/garden/bg-3072.png'; X0, Y0, W, H, K = 492, 1150, 112, 52, 8     # region in art px, px per art px
def lum(): return cv2.cvtColor(cv2.imread(BG), cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
def curve(b, n=24):
    (xb, yb, xt, yt, bend) = b; u = np.linspace(0, 1, n)[:, None]; a, c = np.array((xb, yb)), np.array((xt, yt)); d = c - a; nrm = np.array((-d[1], d[0])); m = .5 * (a + c) + nrm * bend; return (1 - u) ** 2 * a + 2 * u * (1 - u) * m + u * u * c
def score(L, b):
    p = curve(b); d = norm(np.gradient(p, axis=0)); n = np.stack([-d[:, 1], d[:, 0]], -1); f = lambda q: cv2.remap(L, (q[None, :, 0] * 3).astype(np.float32), (q[None, :, 1] * 3).astype(np.float32), cv2.INTER_LINEAR)[0]
    c = f(p); return float((c - .5 * (f(p + 1.3 * n) + f(p - 1.3 * n))).mean() * 3 + .35 * c.mean())
# nominal blades: base x, y, tip x, y, bend, width
B0 = [(506.5, 1184, 505.0, 1171.5, .06, .85), (511.0, 1186, 514.5, 1176.5, -.10, .75), (521.0, 1189.5, 518.6, 1171.0, .05, 1.0), (524.0, 1189.0, 526.6, 1177.5, -.08, .8), (533.0, 1189.5, 531.0, 1181.0, .12, .7), (538.5, 1190.5, 541.5, 1179.5, -.10, .85),
      (545.5, 1191.0, 551.8, 1177.6, .08, 1.0), (549.5, 1191.5, 547.0, 1183.0, -.12, .7), (558.5, 1191.5, 561.0, 1180.0, -.07, .85), (567.0, 1190.0, 563.8, 1179.0, .10, .8), (571.5, 1190.5, 573.6, 1172.0, -.05, 1.0), (577.5, 1190.0, 575.0, 1180.5, .10, .75), (584.0, 1189.0, 587.0, 1178.5, -.10, .8)]
def blades():
    L = cv2.GaussianBlur(lum(), (0, 0), 1.0); rng = np.random.default_rng(4); out = []
    for b in B0:
        best = max(((score(L, q), q) for q in [tuple(np.array(b[:5]) + rng.normal(0, 1, 5) * (1.5, .8, 1.7, 1.1, .05) * (i > 0)) for i in range(260)]), key=lambda s: s[0]); out.append((*best[1], b[5]))
    return out
def mask(bl=None):
    m = np.zeros((H * K, W * K), np.float32); S = 4
    for b in bl or blades():
        a = np.zeros((H * K * 1, W * K * 1), np.uint8); p = curve(b[:5], 40); d = norm(np.gradient(p, axis=0)); n = np.stack([-d[:, 1], d[:, 0]], -1); u = np.linspace(0, 1, 40); w = b[5] * .5 * (1 - u) ** .62 * (.80 + .35 * np.sin(PI * np.minimum(u * 1.3, 1)))
        q = np.concatenate([p + n * w[:, None], (p - n * w[:, None])[::-1]]); q = (q - (X0, Y0)) * K - .5; cv2.fillPoly(a, [np.round(q * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); m = np.maximum(m, a.astype(np.float32) / 255)
    return cv2.GaussianBlur(m, (0, 0), 1.1)
def sunlit():
    """0..1, 2 px per art px, region (330..700, 1090..1250): how much evening sun lies on the lawn there"""
    L = lum()[1090 * 3:1250 * 3, 330 * 3:700 * 3]; L = cv2.resize(cv2.GaussianBlur(L, (0, 0), 9), (740, 320), interpolation=cv2.INTER_AREA); return smooth(L, .34, .56).astype(np.float32)
if __name__ == '__main__':
    bl = blades(); m = mask(bl); print(np.round(np.array(bl), 1)); cv2.imwrite('grass_mask.png', (m * 255 + .5).astype(np.uint8)); s = sunlit(); cv2.imwrite('sunlit.png', (s * 255).astype(np.uint8)); print(m.shape, m.max(), s.shape, s.mean())
