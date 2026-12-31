"""Textures (numpy only).
feather detail map: R barb light (0.5 = neutral)  G shaft  B rim  A alpha      u = across (0 trailing edge .. 1 leading edge), v = root..tip
scale map:          R light of the scale  G rim line  B height
"""
import numpy as np, cv2

def noise1(x, seed, n=4096):
    r = np.random.default_rng(seed).random(n).astype(np.float32)
    i = np.floor(x).astype(np.int64); f = x - i; f = f * f * (3 - 2 * f)
    return r[i % n] * (1 - f) + r[(i + 1) % n] * f

def noise2(x, y, seed, n=256):
    r = np.random.default_rng(seed).random((n, n)).astype(np.float32)
    i = np.floor(x).astype(np.int64); j = np.floor(y).astype(np.int64)
    f = x - i; g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g)
    a = r[j % n, i % n]; b = r[j % n, (i + 1) % n]; c = r[(j + 1) % n, i % n]; d = r[(j + 1) % n, (i + 1) % n]
    return (a * (1 - f) + b * f) * (1 - g) + (c * (1 - f) + d * f) * g

def feather_map(seed, W=384, H=1024, lean=0.17, splits=2, fray=0.09, rim=1.0):
    rng = np.random.default_rng(1000 + seed)
    w = (np.arange(W) + 0.5) / W * 2 - 1
    s = (np.arange(H) + 0.5) / H
    w, s = np.meshgrid(w.astype(np.float32), s.astype(np.float32))
    a = np.abs(w); side = (w > 0).astype(np.int64)
    # barbs run outwards and towards the tip, softly curved
    b = s - lean * (a ** 1.15) - 0.05 * a * a
    warp = (noise2(a * 3 + side * 31, s * 9, seed + 1) - 0.5) * 0.012
    q = b + warp
    fine = noise1(q * 330 + side * 971, seed + 2) * 0.55 + noise1(q * 150 + side * 377, seed + 3) * 0.45
    broad = noise1(q * 34 + side * 91, seed + 4)
    paint = noise2(a * 5 + side * 17, q * 26, seed + 5)          # brush strokes of the art, lying along the barbs
    R = 0.5 + (fine - 0.5) * 0.42 * (0.35 + 0.65 * a) + (broad - 0.5) * 0.28 + (paint - 0.5) * 0.30
    # shaft, tapering
    sw = 0.052 * (1 - s) ** 0.8 + 0.012
    G = np.clip(1.25 - a / sw, 0, 1)
    # ragged edge: every small bundle of barbs ends a little differently
    e = noise1(q * 120 + side * 53, seed + 6) * 0.6 + noise1(q * 46 + side * 153, seed + 7) * 0.4
    edge = 1.0 - fray * (0.15 + e) * np.where(w > 0, 0.45, 1.0) * (0.35 + 0.65 * np.sin(np.pi * np.clip(s, 0, 1)) ** 0.5)
    A = np.clip((edge - a) / 0.030, 0, 1)
    # a few natural splits, open towards the edge
    for k in range(splits):
        sd = rng.integers(0, 2); q0 = rng.uniform(0.22, 0.70); a0 = rng.uniform(0.45, 0.72); wd = rng.uniform(0.003, 0.008)
        g = np.clip((a - a0) / (1 - a0), 0, 1) ** 1.2
        gap = np.clip((np.abs(b + 0.02 * g - q0) - wd * g) / 0.0035, 0, 1)
        A = np.where((side == sd) & (a > a0), A * gap, A)
    B = np.exp(-((edge - 0.030 - a) / 0.060) ** 2) * rim * np.clip(s * 6, 0, 1)
    return np.clip(np.stack([R, G, B, A], -1), 0, 1).astype(np.float32)

def hair_map(seed, W=384, H=1024):
    """a flame tuft of the art's hair: strands along the length, a few cream lines, cream edge, small fork near the tip"""
    rng = np.random.default_rng(2000 + seed); w = (np.arange(W) + 0.5) / W * 2 - 1; s = (np.arange(H) + 0.5) / H; w, s = np.meshgrid(w.astype(np.float32), s.astype(np.float32)); a = np.abs(w)
    drift = w + .10 * np.sin(2.6 * s + seed) * (1 - a) + (noise2(w * 2 + 5, s * 3, seed + 1) - .5) * .10
    fine = noise1((drift + 1) * 46, seed + 2) * .5 + noise1((drift + 1) * 21, seed + 3) * .5; broad = noise2((drift + 1) * 5, s * 2.2, seed + 4)
    R = .5 + (fine - .5) * .34 * np.clip(s * 4, 0, 1) + (broad - .5) * .40
    G = np.zeros_like(R)
    for w0, wd, g in ((-.42, .026, .75), (.10, .034, .95), (.52, .024, .7)): G = np.maximum(G, np.clip(1.3 - np.abs(drift - w0 - rng.uniform(-.06, .06)) / wd, 0, 1) * g * np.clip((s - .10) / .25, 0, 1) * np.clip((.97 - s) / .2, 0, 1))
    e = noise1(s * 60 + (w > 0) * 53, seed + 6) * .5 + noise1(s * 17 + (w > 0) * 153, seed + 7) * .5; edge = 1 - .10 * e
    A = np.clip((edge - a) / .035, 0, 1)
    wn = .34 if seed % 2 else -.38; q = np.clip((s - .60) / .40, 0, 1); A = A * np.clip((np.abs(w - wn - .25 * q * np.sign(wn)) - .16 * q) / .03, 0, 1) ** (s > .60)
    B = np.exp(-((edge - .035 - a) / .075) ** 2) * np.clip(s * 5, 0, 1); return np.clip(np.stack([R, G, B, A], -1), 0, 1).astype(np.float32)

NVAR = 6
def atlas_map():
    return np.concatenate([feather_map(i) for i in range(4)] + [hair_map(0), hair_map(1)], 1)

def scale_map(N=512, seed=5):
    """one tile = 1 scale wide, 2 rows long; the free edge points towards v = 0 .. row direction -v"""
    y, x = np.meshgrid((np.arange(N) + 0.5) / N * 2, (np.arange(N) + 0.5) / N, indexing='ij')   # y in rows 0..2, x in scales 0..1
    top = np.full((N, N), -1e9, np.float32); shade = np.zeros((N, N), np.float32); line = np.zeros((N, N), np.float32); hh = np.zeros((N, N), np.float32)
    order = list(range(4, -3, -1))
    for j in order:
        cx = 0.5 * (j % 2); dy = y - j
        dx = (x - cx + 0.5) % 1.0 - 0.5
        r = np.sqrt((dx / 0.56) ** 2 + (np.clip(dy - 0.45, 0, 9) / 0.92) ** 2)
        inside = (r < 1) & (dy > -0.35) & (dy < 1.5)
        d = 1 - r
        h = 0.35 + 0.65 * np.clip(dy / 1.35, 0, 1) - 0.30 * (dx / 0.56) ** 2
        shade = np.where(inside, np.clip(0.52 + 0.42 * np.clip(dy / 1.2, 0, 1), 0, 1), shade)
        line = np.where(inside, np.exp(-(d / 0.055) ** 2), line)
        hh = np.where(inside, h, hh)
    return np.stack([shade, line, hh, np.ones_like(hh)], -1).astype(np.float32)

if __name__ == '__main__':
    fs = [feather_map(i) for i in range(4)]
    v = np.concatenate([np.concatenate([f[::-1, :, :3] * 0.8 * f[::-1, :, 3:] + 0.1, np.repeat(f[::-1, :, 3:], 3, 2)], 1) for f in fs], 1)
    cv2.imwrite('t_feather.png', (v[..., ::-1] * 255).astype(np.uint8))
    s = scale_map(); s = np.tile(s, (2, 4, 1)); cv2.imwrite('t_scale.png', (s[:, :, :3] * 255).astype(np.uint8))
