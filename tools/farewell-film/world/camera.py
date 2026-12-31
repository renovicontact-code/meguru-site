"""The one camera of the film.  Every part (garden, dragon, feather, composer) uses this file.

    import sys; sys.path.insert(0, __import__('os').environ['FILM'] + '/world')
    import camera
    cx, cy, w, h = camera.window('wide', t)          # what the camera sees, in art px (1024x1536 painting)
    sx, sy = camera.to_screen('wide', t, x, y)       # art px -> output px (scale=1 is full size)
    x, y   = camera.to_art('wide', t, sx, sy)
    k      = camera.px_per_art('wide', t)            # output px per art px
    vx, vy = camera.drift('wide', t, x, y)           # screen speed (px per frame) of a point that stands still in the art
    M      = camera.matrix('wide', t)                # 2x3 matrix art px -> output px (for cv2.warpAffine)
    d      = camera.frame('wide', n)                 # all these numbers for frame n (0..449); the same as a table: camera_wide.csv, camera_tall.csv

t is in seconds (frame / 30); numpy arrays are welcome everywhere.  Output px: the middle of the first
pixel is 0.5 (add nothing, subtract 0.5 when you index an array).

The keys come from timeline.json.  Between them the camera takes the smoothest possible speed curve that still goes
exactly through the keys and never turns back: no overshoot, no corner in the speed.
The window width is interpolated in the logarithm (an even zoom).
"""
import hashlib, json, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
TIMELINE = json.load(open(os.path.join(HERE, '..', 'timeline.json'), encoding='utf-8'))
FPS = float(TIMELINE['fps'])
FRAMES = int(TIMELINE['frames'])
SECONDS = float(TIMELINE['seconds'])
SIZE = {'wide': (1920, 1080), 'tall': (1080, 2160)}
SHUTTER = 0.5                       # the shutter is open for half a frame (180 degrees)

_DT = 1 / 600.0                     # grid of the tables
_PAD = 0.5                          # seconds of run-up before 0 and after the end


def _speed(tk, vk, n=30):
    """The smoothest possible speed curve (least bending) that covers exactly the way between the keys and never
    turns back inside a part.  Solved once as a small quadratic programme (ADMM); n = grid points per second."""
    tk = np.asarray(tk, float); vk = np.asarray(vk, float); T = tk[-1] - tk[0]
    N = int(round(T * n)) + 1; g = np.linspace(tk[0], tk[-1], N); h = g[1] - g[0]
    way = np.diff(vk); unit = max(np.abs(way).max(), 1e-9); way = way / unit
    # weights of the trapezoid rule between two keys (keys need not lie on the grid)
    A = np.zeros((len(way), N))
    for s in range(len(way)):
        for i in range(N - 1):
            a, b = max(g[i], tk[s]), min(g[i + 1], tk[s + 1])
            if b > a + 1e-12:
                ua, ub = (a - g[i]) / h, (b - g[i]) / h; m = (ub * ub - ua * ua) / 2 * h; A[s, i + 1] += m; A[s, i] += (ub - ua) * h - m
    sign = np.zeros(N); lo = np.zeros(N); hi = np.zeros(N)
    for i, t in enumerate(g):
        s = [np.sign(way[k]) if abs(way[k]) > 1e-9 else 0.0 for k in range(len(way)) if tk[k] - 1e-9 <= t <= tk[k + 1] + 1e-9]
        lo[i] = -np.inf if all(v < 0 for v in s) else 0.0
        hi[i] = np.inf if all(v > 0 for v in s) else 0.0
    D2 = (np.eye(N, N, 1) - 2 * np.eye(N) + np.eye(N, N, -1))[1:-1] / h ** 2
    D1 = (np.eye(N, N, 1) - np.eye(N))[:-1] / h
    Q = (D2.T @ D2 + 0.05 * D1.T @ D1) * h
    # the speed starts and ends level
    Q += (np.outer(D1[0], D1[0]) + np.outer(D1[-1], D1[-1])) * 2.0
    rho = 1.0; Q /= np.abs(np.diag(Q)).mean()
    K = np.block([[Q + rho * 1e-3 * np.eye(N), A.T], [A, np.zeros((len(way), len(way)))]])
    Ki = np.linalg.inv(K); z = np.zeros(N); u = np.zeros(N); r = rho * 1e-3
    Kx = Ki[:N, :N] * r; c = Ki[:N, N:] @ way
    for it in range(6000):
        v = Kx @ (z - u) + c
        zn = np.clip(v + u, lo, hi); u += v - zn
        if it % 50 == 0 and np.abs(v - zn).max() < 1e-6 and np.abs(zn - z).max() < 1e-7: z = zn; break
        z = zn
    return g, v * unit


class Curve:
    """smooth curve through keys without any swing: value(t) and speed(t)"""

    def __init__(self, tk, vk):
        tk = np.asarray(tk, float); vk = np.asarray(vk, float); self.t0 = tk[0] - _PAD
        grid = np.arange(int(round((tk[-1] - tk[0] + 2 * _PAD) / _DT)) + 1) * _DT + self.t0
        key = hashlib.md5(np.concatenate([tk, vk]).tobytes()).hexdigest()[:16]
        os.makedirs(os.path.join(HERE, 'assets'), exist_ok=True); f = os.path.join(HERE, 'assets', 'cam-' + key + '.npy')
        try:
            g, v = np.load(f)
        except Exception:
            g, v = _speed(tk, vk); np.save(f + '.%d.tmp.npy' % os.getpid(), np.array([g, v])); os.replace(f + '.%d.tmp.npy' % os.getpid(), f)
        # cubic interpolation of the speed, then the way as its integral
        d = np.interp(grid, g, v); h = g[1] - g[0]; i = np.clip(((grid - g[0]) / h).astype(int), 0, len(g) - 2); a = (grid - g[0]) / h - i
        p = lambda j: v[np.clip(j, 0, len(g) - 1)]
        c = p(i) + 0.5 * a * (p(i + 1) - p(i - 1) + a * (2 * p(i - 1) - 5 * p(i) + 4 * p(i + 1) - p(i + 2) + a * (3 * (p(i) - p(i + 1)) + p(i + 2) - p(i - 1))))
        d = np.where((grid >= g[0]) & (grid <= g[-1]), c, d)
        way = np.concatenate([[0], np.cumsum((d[1:] + d[:-1]) / 2) * _DT])
        way += vk[0] - np.interp(tk[0], grid, way)
        # the last thousandths: straighten so that every key is met exactly
        way += np.interp(grid, tk, vk - np.interp(tk, grid, way))
        self.v = way; self.d = d

    def _at(self, tab, t):
        f = np.clip((np.asarray(t, float) - self.t0) / _DT, 0, len(tab) - 1.001)
        i = f.astype(int) if isinstance(f, np.ndarray) and f.ndim else int(f)
        a = f - i
        return tab[i] * (1 - a) + tab[np.asarray(i) + 1] * a

    def __call__(self, t): return self._at(self.v, t)
    def speed(self, t): return self._at(self.d, t)


_K = {}
for _kind, _keys in TIMELINE['camera'].items():
    _a = np.array(_keys, float)
    _K[_kind] = (Curve(_a[:, 0], _a[:, 1]), Curve(_a[:, 0], _a[:, 2]), Curve(_a[:, 0], np.log(_a[:, 3])))


def size(kind, scale=1.0):
    W, H = SIZE[kind]
    return int(round(W * scale)), int(round(H * scale))


def window(kind, t):
    """centre x, centre y, width, height of the picture in art px"""
    X, Y, L = _K[kind]; W, H = SIZE[kind]
    w = np.exp(L(t))
    return X(t), Y(t), w, w * H / W


def px_per_art(kind, t, scale=1.0):
    return SIZE[kind][0] * scale / window(kind, t)[2]


def to_screen(kind, t, x, y, scale=1.0):
    cx, cy, w, h = window(kind, t); W, H = SIZE[kind]; k = W * scale / w
    return (np.asarray(x) - cx) * k + W * scale / 2, (np.asarray(y) - cy) * k + H * scale / 2


def to_art(kind, t, sx, sy, scale=1.0):
    cx, cy, w, h = window(kind, t); W, H = SIZE[kind]; k = W * scale / w
    return (np.asarray(sx) - W * scale / 2) / k + cx, (np.asarray(sy) - H * scale / 2) / k + cy


def matrix(kind, t, scale=1.0):
    """art px -> array index of the output (pixel middles at whole numbers), 2x3, for cv2.warpAffine and friends"""
    cx, cy, w, h = window(kind, t); W, H = SIZE[kind]; k = W * scale / w
    return np.array([[k, 0, W * scale / 2 - cx * k - 0.5], [0, k, H * scale / 2 - cy * k - 0.5]], np.float64)


def drift(kind, t, x, y, scale=1.0):
    """how fast a point that stands still in the art moves over the screen, px per frame"""
    X, Y, L = _K[kind]; cx, cy, w, h = window(kind, t); k = SIZE[kind][0] * scale / w; z = L.speed(t)
    return (-X.speed(t) - (np.asarray(x) - cx) * z) * k / FPS, (-Y.speed(t) - (np.asarray(y) - cy) * z) * k / FPS


def frame(kind, n, scale=1.0):
    """the camera at frame n: t; cx, cy, w, h = window in art px; left, top = its corner; k = output px per art px; dx, dy = speed of the picture (px per frame) in its middle; M = matrix()"""
    t = n / FPS; cx, cy, w, h = map(float, window(kind, t)); dx, dy = drift(kind, t, cx, cy, scale)
    return dict(n=n, t=t, cx=cx, cy=cy, w=w, h=h, left=cx - w / 2, top=cy - h / 2, k=float(px_per_art(kind, t, scale)), dx=float(dx), dy=float(dy), M=matrix(kind, t, scale))


def table(kind, path):
    """writes the camera of every frame as a CSV table (full size)"""
    with open(path, 'w') as f:
        f.write('frame,t,centre_x,centre_y,width,height,px_per_art,picture_dx_px_per_frame,picture_dy_px_per_frame,moved_right_m,moved_up_m,moved_forward_m,inverse_distance_kept\n')
        for n in range(FRAMES): d = frame(kind, n); f.write('%d,%.4f,%.4f,%.4f,%.4f,%.4f,%.6f,%.4f,%.4f,%.5f,%.5f,%.5f,%.5f\n' % (n, d['t'], d['cx'], d['cy'], d['w'], d['h'], d['k'], d['dx'], d['dy'], *rig(d['t'])))


# ---- depth: where a painted point of a given distance is seen --------------------------------------------------------
# The camera really moves a little (sideways, up, forwards, in metres).  u = 1/distance (1/m) of a painted point,
# ref(t) = the inverse distance that stays exactly where window() says: the lawn under the actors (3.44 m) while we look
# at the garden, the sky (0) while we look up.  The painting was "photographed" with F = 720 art px from 2.3 m height.
F, EYE, HX, HY = 720.0, 2.3, 512.0, 700.0
_R = {'x': [[0, -.045], [3.2, .018], [4.2, .026], [6.2, .012], [8.0, -.030], [9.6, -.052], [12.4, -.012], [13.2, .000], [15, .014]],
      'y': [[0, .000], [3.2, .000], [4.2, -.010], [6.2, .020], [9.6, .020], [12.4, .004], [13.2, .000], [15, .000]],
      'z': [[0, 0.0], [3.2, .17], [4.2, .20], [6.2, .22], [9.6, .27], [12.4, .30], [13.2, .32], [15, .37]],
      'r': [[0, .29], [4.2, .29], [6.2, 0.0], [9.6, 0.0], [12.4, .29], [15, .29]]}
_R = {k: Curve([a[0] for a in v], [a[1] for a in v]) for k, v in _R.items()}


def rig(t):
    """sideways, up, forward (metres) and the inverse distance that keeps its place"""
    return float(_R['x'](t)), float(_R['y'](t)), float(_R['z'](t)), max(float(_R['r'](t)), 0.0)


def ground_u(y):
    """inverse distance of the lawn at painted height y"""
    return (np.asarray(y, float) - HY) / (F * EYE)


def seen(t, x, y, u):
    """painted point (art px) at inverse distance u -> art coordinates of the camera window (then to_screen)"""
    cx, cy, cz, r = rig(t); k = (1 - cz * r) / (1 - cz * np.asarray(u))
    return HX + (np.asarray(x) - HX - F * cx * u) * k + F * cx * r, HY + (np.asarray(y) - HY + F * cy * u) * k - F * cy * r


def painted(t, x, y, u):
    """the other way round: which painted point is seen at (x, y) of the window coordinates"""
    cx, cy, cz, r = rig(t); k = (1 - cz * np.asarray(u)) / (1 - cz * r)
    return HX + (np.asarray(x) - HX - F * cx * r) * k + F * cx * u, HY + (np.asarray(y) - HY + F * cy * r) * k - F * cy * u


if __name__ == '__main__':                 # python3 camera.py: checks the curves and writes the tables
    t = np.arange(FRAMES) / FPS
    for kind in SIZE:
        table(kind, os.path.join(HERE, 'camera_%s.csv' % kind))
        a = np.array(TIMELINE['camera'][kind], float)
        got = np.array([[*window(kind, k[0])[:3]] for k in a])
        print(kind, 'largest miss at a key:', np.abs(got - a[:, 1:]).max(0).round(4))
        fine = np.arange(0, SECONDS, 1 / 240)
        for name, i in (('x', 0), ('y', 1), ('w', 2)):
            v = np.array(window(kind, fine)[i]); bad = 0.0
            for (p, q) in zip(a[:-1], a[1:]):
                m = (fine >= p[0]) & (fine <= q[0]); lo, hi = sorted((p[1 + i], q[1 + i]))
                bad = max(bad, (lo - v[m]).max(), (v[m] - hi).max())
            s = np.gradient(v, 1 / 240); c = np.gradient(s, 1 / 240)
            print('  ', name, 'overshoot %.3f art px' % bad, ' top speed %.0f/s' % np.abs(s).max(), ' acceleration max %.0f/s2, largest step in it %.1f' % (np.abs(c).max(), np.abs(np.diff(c)).max()))
        dx, dy = drift(kind, t, *window(kind, t)[:2])
        print('   fastest screen motion: %.1f px per frame at t=%.2f' % (np.abs(dy).max(), t[np.abs(dy).argmax()]))
