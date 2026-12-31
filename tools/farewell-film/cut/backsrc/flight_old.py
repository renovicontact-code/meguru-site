"""The flight: path (timeline.json > back), attitude, wing beats, follow-through.  t in seconds of the film."""
import json, numpy as np
from geo import *
from dragon import SPAN
FILM = __import__('os').environ['FILM'] + '/'
TL = json.load(open(FILM + 'timeline.json'))
_p = np.array(TL['back']['path'], float)
_xy = spline(_p[:, 0], _p[:, 1:3]); _ls = spline(_p[:, 0], np.log(_p[:, 3]))
T0, T1 = 5.35, 8.95
def _ext(f):
    """straight continuation outside the keys (needed for derivatives and lags at the ends)"""
    a, b = _p[0, 0], _p[-1, 0]; h = 1e-3; fa, fb = f(a), f(b); da, db = (f(a + h) - fa) / h, (fb - f(b - h)) / h
    def g(t):
        t = np.asarray(t, float); u = np.clip(t, a, b); v = f(u); lo, hi = np.minimum(t - a, 0), np.maximum(t - b, 0)
        return v + (lo[..., None] * da + hi[..., None] * db if v.ndim > t.ndim else lo * da + hi * db)
    return g
xy = _ext(_xy); lsp = _ext(_ls); span = lambda t: np.exp(lsp(t))

FOCAL, HORIZON, CX = 720.0, 700.0, 512.0
def view(t):
    """unit vector from the eye to the anchor, camera axes (right, up, forward as rows), elevation, bearing, distance in metres"""
    x, y = xy(t); L = np.array(((x - CX) / FOCAL, 1.0, (HORIZON - y) / FOCAL)); n = np.linalg.norm(L); D = FOCAL * SPAN / span(t) * n; L = L / n
    r = norm(np.array((L[1], -L[0], 0.))); u = np.cross(r, L); return L, np.stack([r, u, L]), np.arcsin(L[2]), np.arctan2(L[0], L[1]), D

# ---------------------------------------------------------------- the beat:  phase 0 = wings up, pi/2 = middle of the down-beat, pi = down
_ph = np.array([(4.72, -1.5), (5.02, -1.0), (5.25, -.5), (5.47, 0), (5.75, .5), (5.985, 1), (6.21, 1.5), (6.46, 2), (6.75, 2.5), (6.99, 3), (7.17, 3.45), (7.345, 4), (7.60, 4.5), (7.835, 5), (8.12, 5.55), (8.50, 6), (9.2, 6.6)])
phase = lambda t, _f=spline(_ph[:, 0], _ph[:, 1] * PI): _f(np.clip(t, 4.72, 9.2))
_S = pchip([4.7, 6.99, 7.60, 7.84, 8.10, 8.45, 9.3], [1.0, 1.0, .92, .84, .42, 0, 0])
strength = lambda t: _S(np.clip(t, 4.7, 9.3))
def key(*k):
    k = np.array(k, float); f = spline(k[:, 0], k[:, 1]); a, b = k[0, 0], k[-1, 0]; return lambda t: f(np.clip(t, a, b))
# attitude against the line of sight, degrees
yaw_rel = key((4.9, -9), (5.35, -8), (5.9, -2), (6.5, 7), (7.1, 16), (7.7, 20), (8.2, 17), (8.6, 11), (9.1, 5))
pitch_rel = key((4.9, -33), (5.35, -34), (5.75, -30), (6.0, -19), (6.25, -1), (6.5, 14), (6.9, 23), (7.6, 22), (8.1, 16), (8.6, 13), (9.1, 12))
roll = key((4.9, -5), (5.35, -4), (5.9, 1), (6.6, 8), (7.2, 14), (7.75, 18), (8.2, 15), (8.6, 8), (9.1, 3))
pos = lambda x, k=1.0: np.maximum(x, 0) ** k
GLIDE = 1.0

def wing(t, side):
    """side +1 right (inner wing in the turn), -1 left (outer)"""
    t = t - (0.012 if side > 0 else 0.0); S = strength(t); g = 1 - S; P = phase(t); lag = lambda s: phase(t - s); turn = np.clip(roll(t) / 18, 0, 1)
    dn = lambda s: np.sin(lag(s))                 # + while the wing goes down, - while it comes up
    pt = pitch_rel(t); open_ = smooth(pt, -24, 18)
    p = {}
    p['phi'] = rad(S * (11 + 43 * np.cos(P)) + g * (12 - 2.0 * side * turn) - 3.0 * side * turn * S)
    p['theta'] = rad(lerp(-15, 19, open_) + S * (-6 * pos(dn(.0)) + 11 * pos(-dn(.02))) + g * (-2))
    p['sweep'] = rad(-3 + S * (-9 * np.cos(lag(.05))) + g * (-7) - 2 * side * turn)
    p['fold'] = np.clip(S * .56 * pos(-dn(.045), 1.35) + g * (.10 + .05 * side * turn) + .03, 0, 1)
    ud = lambda s, a, b: a * pos(dn(s)) - b * pos(-dn(s))
    p['de'] = rad(S * ud(.05, 4, 9) + g * (-4))
    p['dw'] = rad(S * ud(.085, 9, 15) + g * 3)
    p['dt'] = rad(S * ud(.115, 9, 15) + g * 9)
    p['te'] = rad(S * (-5 * pos(dn(.05)) + 7 * pos(-dn(.05))))
    p['tw'] = rad(S * (-9 * pos(dn(.07)) + 13 * pos(-dn(.07))) + g * 2)
    # while we change from the underside to the back of the wings the inner half turns first and the hand follows, so the wing is never one flat edge
    turnover = smooth(t, 5.93, 6.10) * (1 - smooth(t, 6.16, 6.42)); p['theta'] += rad(9) * turnover; p['te'] += rad(-10) * turnover; p['tw'] += rad(-30) * smooth(t, 5.95, 6.12) * (1 - smooth(t, 6.20, 6.50)); p['fold'] = np.clip(p['fold'] + .14 * turnover, 0, 1)
    p['bend'] = S * (.46 * pos(dn(.10), 1.2) - .40 * pos(-dn(.09), 1.2)) + g * (.30 + .02 * np.sin(5.2 * t + side)) + .03
    p['ftw'] = S * (.18 * dn(.09))
    p['sway'] = S * (-.10 * dn(.06)) + g * -.04
    p['fan'] = 1.0 - S * .10 * pos(-dn(.05)) + .02 * pos(dn(.03))
    p['curl'] = 1.0 - .12 * S * pos(dn(.05)) - .10 * g
    p['axis'] = rad(lerp(0, 4, open_))
    return p

TAIL_GA = key((5.0, 176), (5.45, 174), (5.8, 164), (6.0, 140), (6.2, 96), (6.4, 46), (6.62, 8), (7.0, -12), (7.6, -18), (8.2, -24), (9.1, -26))
def heave(t):
    """body rises on the down-beat, sinks while the wings come up (metres)"""
    return -.030 * strength(t) * np.sin(phase(t - .03))

TS = np.linspace(0, 1, 51)[1:]
def tail_back(L, cam):
    """where the back of the tail looks: at the root up and towards us, further down out to the left, so that the little feathers stand on the outer edge of its curve as in the art"""
    q = smooth(TS, .02, .42)[:, None]; return norm((cam[1] * .75 - L * .65) * (1 - q) + (-cam[0] * .84 - L * .54 + cam[1] * .10) * q)

def state(t):
    L, cam, E, bear, D = view(t); S = strength(t)
    yaw = bear + rad(yaw_rel(t)); beta = E + rad(pitch_rel(t)) + rad(4.0) * S * np.sin(phase(t - .10)); rho = rad(roll(t))
    Rb = rz(-yaw) @ rx(beta) @ ry(rho)
    # the head looks where it flies: steadier than the body, a little ahead of the turn, level
    hb = lerp(E + rad(pitch_rel(t) * .55 + 3.0), beta, .15) - rad(2.0) * S * np.sin(phase(t - .16)); hy = yaw + rad(9.0) * smooth(t, 6.5, 7.6) * (1 - .6 * smooth(t, 8.2, 8.8)); Rh = rz(-hy) @ rx(hb) @ ry(rho * .45)
    # tail, given in the picture: ga = angle from straight down (+ to the right), de = how much it comes towards us.  While the dragon passes over us the tail trails
    # above (it is nearest to us); when the body pulls up it swings through on the right, clockwise, and then hangs in an S.  Every part follows with a delay.
    far = smooth(t, 7.8, 8.6)
    def tail(x):
        x = np.asarray(x, float); tt = t - .06 - .30 * x; wv = strength(tt) * np.sin(phase(tt)); hang = smooth(tt, 6.15, 6.70)
        ga = rad(TAIL_GA(tt)) + hang * rad(np.interp(x, [0, .2, .45, .68, .86, 1], [0, -15, -24, -4, 30, 60])) + rad(8) * np.sin(2.1 * t - 3.0 * x + .6) * x
        early = rad(np.interp(x, [0, .4, 1], [58, 50, 40])); late = rad(lerp(np.interp(x, [0, .3, .6, .85, 1], [58, 57, 54, 46, 38]), np.interp(x, [0, .3, .6, .85, 1], [58, 58, 54, 46, 38]), far))
        de = lerp(early, late, hang) - rad(15) * wv * (.25 + .85 * x) * hang
        r, u = cam[0], cam[1]; return (np.cos(de) * np.sin(ga))[:, None] * r - (np.cos(de) * np.cos(ga))[:, None] * u - np.sin(de)[:, None] * L
    k = dict(Rb=Rb, Rh=Rh, wr=wing(t, 1), wl=wing(t, -1), time=float(t), tail=tail)
    k['hip'] = rad(-5) * S * np.sin(phase(t - .17)) + rad(-6); dn = S * np.sin(phase(t - .20)); k['foot'] = (rad(-7) * dn + rad(3) * np.sin(3 * t), rad(-7) * S * np.sin(phase(t - .24)) + rad(3) * np.sin(3 * t + 1.7))
    k['gust'] = .55 + .6 * S; k['drag'] = .10 * np.sin(phase(t - .22)) * S; k['breath'] = .012 * np.sin(3.3 * t)
    k['tuck'] = 0.; k['sit'] = 1.; k['tail_up'] = tail_back(L, cam); k['plume_n'] = norm(-L + .30 * cam[1] - .25 * cam[0]); k['plume'] = 1.0 + .10 * S * np.sin(phase(t - .55)); k['plume_bend'] = .18 * S * np.sin(phase(t - .52)); k['plume_side'] = .10 * np.sin(2.3 * t - 3.0)
    k['offset'] = np.array((0, 0, heave(t))); return k, (L, cam, E, bear, D)

def sun_dir(t):
    """the light behind the dragon: over the mountains; a little higher while the dragon is still above us, so that the wings glow from behind there too"""
    b, e = rad(16), rad(lerp(30, 13, smooth(t, 5.7, 6.7))); return norm(np.array((np.sin(b) * np.cos(e), np.cos(b) * np.cos(e), np.sin(e))))
SUN = sun_dir(9.)
def sky_fn(d):
    """evening light round the dragon: blue above, peach on the horizon, a glow over the mountains; on our side a soft lavender dusk that keeps the shadows clear"""
    z = d[:, 2]; c = np.clip(d @ SUN, -1, 1); front = smooth(d[:, 1], -.6, .9)[:, None]
    zen, hor = np.array((.34, .47, .88)), np.array((1.0, .78, .70)); k = smooth(z, 0.0, .62)[:, None]; s = hor * (1 - k) + zen * k
    dusk = np.array((.40, .345, .55)) * (1 - .20 * k); s = dusk * (1 - front) + s * front
    s = s + np.exp(-((1 - c) / .10))[:, None] * np.array((2.4, 1.7, 1.05)) + np.exp(-((1 - c) / .42))[:, None] * np.array((.40, .27, .18))
    g = np.array((.415, .355, .455)) * (1 - front) + np.array((.49, .41, .36)) * front; w = smooth(z, -.12, .04)[:, None]; return g * (1 - w) + s * w

if __name__ == '__main__':
    for t in np.arange(5.35, 8.96, .15):
        L, cam, E, b, D = view(t); w = wing(t, -1); print('%.2f  xy %6.1f %6.1f span %6.1f  E %5.1f bear %5.1f D %6.2f  body %5.1f yaw %5.1f  phi %5.1f fold %.2f bend %5.2f S %.2f' % (t, *xy(t), span(t), *np.rad2deg((E, b)), D, np.rad2deg(E) + pitch_rel(t), np.rad2deg(b) + yaw_rel(t), np.rad2deg(w['phi']), w['fold'], w['bend'], strength(t)))
