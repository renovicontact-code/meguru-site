"""python3 check.py    self-test: run it after every change of the camera keys in timeline.json
1. no layer may show its margin (mirrored reserve outside the painting) in any frame of either format
2. the short way (compose) gives the same picture as the long way, crops may hang over every edge"""
import os, sys
os.environ.setdefault('OMP_NUM_THREADS', '1')
import numpy as np, cv2
cv2.setNumThreads(1); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import camera, world
bad = 0
for kind in camera.SIZE:
    w = world.World(kind, .1); R = {}
    def note(name, x, y, m, t, x0, x1, y0, y1):
        if not m.any(): return
        a = R.setdefault(name, [9e9, -9e9, 9e9, -9e9, []]); a[0] = min(a[0], x[m].min()); a[1] = max(a[1], x[m].max()); a[2] = min(a[2], y[m].min()); a[3] = max(a[3], y[m].max())
        if x[m].min() < x0 or x[m].max() > x1 or y[m].min() < y0 or y[m].max() > y1: a[4].append(t)
    W, H = camera.size(kind)
    for n in range(0, camera.FRAMES, 2):
        t = n / camera.FPS; X, Y = np.meshgrid(*camera.to_art(kind, t, np.linspace(0, W, 61), np.linspace(0, H, 121))); x, y = X, Y
        for _ in range(4): u = .18 + .076 * world._ss(400, 930, x); g = world._ss(800, 1005, y); u = u + (np.maximum(y - 700, 0) / 1656. - u) * g; x, y = camera.painted(t, X, Y, u)
        note('big tree', x, y, y < 1000, t, 0, 1024, 12, 1536)                       # 12: the crown sways up to 11 art px
        x, y = w._back_xy(t, X, Y, 'set'); note('garden, house', x, y, y > 590, t, 0, 1024, 0, 1536)
        x, y = w._back_xy(t, X, Y, 'land'); note('land', x, y, (y > 300) & (y < 890), t, 0, 1024, 0, 1536)
        x, y = camera.painted(t, X, Y, 0.0); note('sky', x - 7.5 * np.clip(700 - y, 0, None) / 700. * (t - 8.2), y, y < 620, t, 0, 1024, 0, 1536)
        for name in ('ul', 'ur', 'bushL', 'bushR'):
            x, y = w._near(name, t, X, Y); L = w.fr[name]; b = L.box; m = (x > b[0]) & (x < b[2]) & (y > b[1]) & (y < b[3])
            if m.any(): i = ((x - b[0]) * L.ppa).astype(int).clip(0, L.w - 1); j = ((y - b[1]) * L.ppa).astype(int).clip(0, L.h - 1); note('near ' + name, x, y, m & (L.tex[j, i, 3] > .02), t, -2, 1026, -2, 1538)
    for name, a in R.items(): bad += len(a[4]); print('%-5s %-14s uses x %4.0f..%4.0f  y %4.0f..%4.0f   %s' % (kind, name, *a[:4], 'MARGIN VISIBLE at t = ' + ' '.join('%.2f' % v for v in a[4][:12]) if a[4] else 'always inside the painting'))
    w = world.World(kind, .2); n = 126; t = n / 30; a = w.back(t); w.shadow(t, 505, 1182, 150, 26, .8, a); A = np.zeros((w.H, w.W, 4), np.float32); A[10:60, 20:70] = (.4, .2, .1, .5); world.over(a, A); world.over(a, w.canopy(t)); world.over(a, w.front(t)); a = w.grade(a, t)
    c = np.zeros((50, 50, 4), np.float32); c[:] = (.4, .2, .1, .5); b = w.compose(n, far=(c, 20, 10), shadows=[(505, 1182, 150, 26, .8)]); e = float(np.abs(a - b).max())
    f = lambda img, n: [None, (None, 0, 0), (c, -20, -20), (c, w.W - 20, w.H - 20), [(c, w.W + 5, 5), (c, 5, -90)]]; b2 = w.compose(n, near=f, shadows=[lambda img, n: w.shadow(n / 30, 505, 1182, 150, 26, .8, img), np.zeros((w.H, w.W), np.float32)]); ok = e < 1e-5 and b2.shape == (w.H, w.W, 3) and np.isfinite(b2).all() and b2.min() >= 0
    m = w.cover(13.4, np.full((40, 100), 255, np.uint8), 500, 1170, 2.0, .5); ys, xs = np.nonzero(m > .25); p = camera.to_screen(kind, 13.4, 500, 1170, .2); ok &= abs(xs.min() - p[0]) < 1.5 and abs(ys.min() - p[1]) < 1.5
    bad += not ok; print('%-5s compose = step by step: largest difference %.1e, crops over the edges, functions, lists, masks: %s;  sun on the grass where the feather lands %.2f, in the shade beside it %.2f' % (kind, e, 'ok' if ok else 'WRONG', w.sun(14, 545, 1178), w.sun(14, 330, 1130)))
print('all fine' if not bad else '%d PROBLEMS' % bad); sys.exit(1 if bad else 0)
