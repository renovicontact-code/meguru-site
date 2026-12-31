"""The fall of the feather: position, attitude, bending, landing.  t in seconds of the film."""
import json, numpy as np
from geo import *
import feather as FE
FILM = __import__('os').environ['FILM'] + '/'; TL = json.load(open(FILM + 'timeline.json'))['feather']
FOCAL, HOR, CX, EYE = 720., 700., 512., 2.3
P = np.array(TL['path'], float); X1, Y1 = P[-1, 1], P[-1, 2]; D0 = FOCAL * EYE / (Y1 - HOR); LEN = TL['length'] * D0 / FOCAL        # depth of the landing place (3.46 m), length of the feather (0.47 m)
# ---------------------------------------------------------------- path: swoops between the turning points
_n = len(P); _dt = np.diff(P[:, 0]); _my = np.diff(P[:, 2]) / _dt
_vy = np.zeros(_n); _vy[1:-1] = .40 * .5 * (_my[1:] + _my[:-1]); _vy[0] = .80 * _my[0]; _vy[-2] = .36 * _my[-2]; _vy[-1] = .45 * _my[-1]
def path(t):
    """art px.  x: cosine from turning point to turning point; y: slow at the turning points, fastest a little before the middle -> bowl-shaped swoops"""
    t = np.asarray(t, float); i = np.clip(np.searchsorted(P[:, 0], t, 'right') - 1, 0, _n - 2); u = np.clip((t - P[i, 0]) / _dt[i], 0, 1); dy = P[i + 1, 2] - P[i, 2]; d0, d1 = _vy[i] / _my[i], _vy[i + 1] / _my[i]
    a = 1 - .5 * (d0 + d1); m = .5 * (d0 - d1); sk = np.where(i == _n - 2, .02, .10); ey = u - a * np.sin(2 * PI * u) / (2 * PI) + m * u * (1 - u) + sk * np.sin(PI * u) ** 2
    ex = np.where(i == 0, np.sin(PI / 2 * u), np.where(i == _n - 2, 1 - np.cos(PI / 2 * np.minimum(u * 1.0, 1)), .5 - .5 * np.cos(PI * u)))
    x = P[i, 1] + (P[i + 1, 1] - P[i, 1]) * ex; y = P[i, 2] + dy * ey
    lo = np.minimum(t - P[0, 0], 0); return np.stack([x + lo * 120, y + lo * _vy[0]], -1)
# ---------------------------------------------------------------- attitude (degrees)
def key(*k):
    k = np.array(k, float); f = spline(k[:, 0], k[:, 1]); a, b = k[0, 0], k[-1, 0]; return lambda t: f(np.clip(t, a, b))
tilt = key((9.2, 10), (9.4, 21), (9.62, 27), (9.92, 10), (10.05, 1), (10.32, -28), (10.62, -12), (10.75, -1), (11.02, 29), (11.32, 13), (11.45, 1), (11.72, -28), (12.02, -12), (12.15, -1), (12.40, 26), (12.68, 10), (12.80, 0), (13.00, -15), (13.14, -13), (13.23, -3), (13.335, 8.5), (13.44, 2.0), (13.52, -2.6), (13.60, -.4), (13.68, 0), (13.9, 0), (15.2, 0))       # + = right end down
# (cut) turns over a little later than the maker's (…(10.05, -10), (10.42, 24), (10.78, 60)…): broad side towards us in front of the dark leaves, edge-on only against the clear sky
roll = key((9.2, -26), (9.6, -23), (10.05, -18), (10.25, -12), (10.42, 2), (10.58, 27), (10.80, 55), (11.10, 68), (11.45, 57), (11.80, 38), (12.15, 38), (12.50, 21), (12.80, 15), (13.05, 6), (13.20, 2), (13.32, -4), (13.45, 2), (13.56, .3), (13.66, 0), (15.2, 0))       # + = hollow side towards us
head = pchip([9.0, 9.4, 10.75, 12.15, 13.20, 13.52, 13.62, 15.5], [213, 208, 191, 174.5, 163, 160.3, 160, 160])                                             # direction of the tip seen from above, 0 = right, 90 = away; falls = clockwise
def speed(t): h = 1e-3; return (path(t + h) - path(t - h)) / (2 * h)
def shape(t):
    v = speed(t - .045)[..., 1]; load = np.clip(v / 560., 0, 1.3) * (1 - smooth(t, 13.08, 13.25)); g = smooth(t, 13.08, 13.30)
    k = lerp(15 + 25 * load, 17.0, g) + 5.5 * np.exp(-np.clip(t - 13.2, 0, 9) / .11) * np.sin(2 * PI * np.clip(t - 13.2, 0, 9) / .24) * (t > 13.2)
    # the tip rests on a blade of grass for a moment, then slips off it
    tip = 11 * (smooth(t, 13.10, 13.22) - smooth(t, 13.42, 13.53)) - 2.6 * np.exp(-np.clip(t - 13.53, 0, 9) / .07) * np.sin(2 * PI * np.clip(t - 13.53, 0, 9) / .17) * (t > 13.53) + 3 * load
    q = 4 * load; quiet = 1 - smooth(t, 13.25, 13.75); down = quiet * (.45 + .8 * load) + (1 - quiet) * .16 * (1 - smooth(t, 14.0, 14.8))
    return dict(kappa=rad(k), tip=rad(tip), quill=rad(q), curl=rad(25 + 4 * load), twist=rad(7 + 9 * np.sin(2.0 * t) * load), camber=.42 + .08 * load, down=float(down), flut=.05 * float(load))
_F = None
def model():
    global _F
    if _F is None: _F = FE.Feather(mirror=True)
    return _F
def attitude(t):
    ps = rad(float(head(t))); A = np.array((np.cos(ps), np.sin(ps), 0.)); U = np.array((0, 0, 1.)); B = np.cross(U, A); return ry(rad(float(tilt(t)))) @ raxis(-A if A[0] < 0 else A, rad(float(roll(t)))) @ np.stack([A, B, U], 1)
def body(t, clock=None):
    """vertices round the middle of the feather in metres, world axes (x right, y away, z up)"""
    return model().verts(shape(t), t if clock is None else clock) @ attitude(t).T * LEN
def low(v):
    """height of the lowest points (feather proper, the down gives way)"""
    m = model(); n = m.nv * m.nq * 2; z = np.concatenate([v[:n, 2], v[m.n * m.nq * 2:, 2]]); return np.partition(z, 60)[:60].mean()
_g = None
def ground():
    """world height of the grass tops under the resting feather, relative to the resting middle"""
    global _g
    if _g is None: _g = low(body(14.9))
    return _g
def to_art(p): return CX + p[0] * FOCAL / D0, HOR + (EYE - p[2]) * FOCAL / D0
_c = {}
def anchor(t):
    """world position of the middle of the feather; lies on the path until it touches the grass, then the grass carries it"""
    k = round(float(t), 6)
    if k in _c: return _c[k]
    x, y = path(t); z = EYE - (y - HOR) * D0 / FOCAL; z0 = EYE - (Y1 - HOR) * D0 / FOCAL
    slide = 3.2 * np.exp(-np.clip(t - 13.2, 0, 9) / .10) * smooth(t, 13.12, 13.2) if t > 13.12 else 0.                      # slips the last few px over the grass
    if t > 12.95:
        c = z0 + ground() - low(body(t)); w = smooth(t, 13.10, 13.24); s = .010; z = z * (1 - w) + c * w if t > 13.24 else (s * np.logaddexp(z / s, c / s)) * (1 - w) + c * w
    r = np.array(((x + slide - CX) * D0 / FOCAL, D0, z)); _c[k] = r; return r
def view(t):
    a = anchor(t) - np.array((0, 0, EYE)); D = np.linalg.norm(a); L = a / D; r = norm(np.array((L[1], -L[0], 0.))); return L, np.stack([r, np.cross(r, L), L]), D
SUN = norm(np.array((.84, -.10, .56)))
def glint(t):
    """position of the light that runs along the resting feather (0 quill .. 1 tip) and its strength"""
    a, b = TL['last_glint']; u = (t - a) / (b - a)
    if u <= 0 or u >= 1: return 0., 0.
    return float(-.10 + 1.22 * (u * u * (3 - 2 * u) * .55 + u * .45)), float(np.sin(PI * u) ** .8)
if __name__ == '__main__':
    print('D0 %.3f LEN %.3f ground %.4f' % (D0, LEN, ground()))
    for t in np.arange(9.4, 13.9, .1):
        L, cam, D = view(t); R = attitude(t); n = R[:, 2]; op = np.rad2deg(np.arcsin(-(n @ L))); A = R[:, 0] @ cam.T; x, y = to_art(anchor(t)); v = speed(t)
        print('%.2f path %6.1f %7.1f  shown %6.1f %7.1f  v %5.0f %5.0f tilt %5.1f roll %5.1f head %5.1f  opening %6.1f  visible length %.2f dir %6.1f low %.3f' % (t, *path(t), x, y, *v, tilt(t), roll(t), head(t), op, np.hypot(A[0], A[1]), np.rad2deg(np.arctan2(A[1], A[0])), low(body(t)) + anchor(t)[2] - (EYE - (Y1 - HOR) * D0 / FOCAL) - ground()))
