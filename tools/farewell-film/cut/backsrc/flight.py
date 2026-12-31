"""The fly-over, new (5.60 - 6.6 s): the dragon comes over our heads from behind, wings spread wide, belly side, heading away to the left, then pulls up in a clockwise bank and
flows into the calm view from behind.  From 6.95 s on everything is exactly the old motion (flight_old.py)."""
import numpy as np; from geo import *; import flight_old as O
from flight_old import FOCAL, HORIZON, CX, SPAN, sun_dir, SUN, sky_fn, phase, strength, pos, TL
J0, J1 = 6.60, 6.95; jw = lambda t: smooth(t, J0, J1)                     # joint: 0 = new, 1 = old
# the beat of this passage: one quick, strong down-beat over our heads (fastest at 5.70), up again while the body turns, then a short float with raised wings before the calm beat at 6.75
_pk = np.array([(4.84, -1.0), (5.09, -.5), (5.34, 0), (5.655, .5), (5.83, 1.0), (6.01, 1.5), (6.26, 1.93), (6.49, 2.07), (6.75, 2.5), (6.99, 3), (7.17, 3.45), (7.345, 4), (7.60, 4.5), (7.835, 5)])
_pf = pchip(_pk[:, 0], _pk[:, 1] * PI); phase = lambda t: _pf(np.clip(t, 4.84, 7.835))
# ------------------------------------------------ path in metres, eye = origin: x right, y away, z up.  Higher over us than before: in the picture she sinks in from the top edge, already turning away
PK = np.array([(5.30, .80, .26, 2.32), (5.40, .56, .50, 2.09), (5.50, .32, .80, 1.84), (5.60, .08, 1.15, 1.69), (5.70, -.16, 1.55, 1.635), (5.80, -.38, 2.00, 1.725), (5.90, -.58, 2.47, 1.925), (6.00, -.76, 2.93, 2.14), (6.10, -.92, 3.38, 2.335), (6.20, -1.07, 3.81, 2.525), (6.30, -1.20, 4.22, 2.71), (6.40, -1.32, 4.62, 2.89), (6.50, -1.43, 5.01, 3.06), (6.60, -1.53, 5.40, 3.215), (6.75, -1.68, 5.97, 3.44)])
def _oldp(t): L, _, _, _, D = O.view(t); return L * D
_tj = np.arange(6.90, 7.8, .05); _K = np.concatenate([PK, np.array([(t, *_oldp(t)) for t in _tj])]); _ps = spline(_K[:, 0], _K[:, 1:])
def point(t): t = float(t); return _ps(np.array(t)) if t < J1 else _oldp(t)
def xy(t): p = point(t); return np.array((CX + FOCAL * p[0] / p[1], HORIZON - FOCAL * p[2] / p[1]))
def span(t): return FOCAL * SPAN / point(t)[1]
def view(t):
    p = point(t); D = np.linalg.norm(p); L = p / D; r = norm(np.array((L[1], -L[0], 0.))); return L, np.stack([r, np.cross(r, L), L]), np.arcsin(L[2]), np.arctan2(L[0], L[1]), D
def vel(t, h=.01): return (point(t + h) - point(t - h)) / (2 * h)
def joined(keys, old):
    """new keys before the joint, samples of the old motion after it, one smooth spline"""
    k = [q for q in keys] + [(t, float(old(t))) for t in np.arange(6.75, 7.4, .05)]; k = np.array(k, float); f = spline(k[:, 0], k[:, 1]); return lambda t: float(f(np.clip(t, k[0, 0], None))) if t < J1 else float(old(t))
deg = np.rad2deg
_oE = lambda t: O.view(t)[2]; _ob = lambda t: O.view(t)[3]
pitch_w = joined([(5.3, -12), (5.45, -11), (5.55, -7), (5.65, 1), (5.75, 16), (5.85, 34), (5.95, 46), (6.05, 51.5), (6.18, 53.3), (6.32, 52.8), (6.48, 51.5), (6.62, 50.5)], lambda t: deg(_oE(t)) + O.pitch_rel(t))
yaw_w = joined([(5.3, -32), (5.5, -30), (5.7, -27), (5.9, -22.5), (6.1, -17.5), (6.3, -13), (6.5, -9.8), (6.62, -8)], lambda t: deg(_ob(t)) + O.yaw_rel(t))
roll = joined([(5.3, 3), (5.5, 4), (5.7, 6), (5.9, 8.5), (6.1, 9.8), (6.3, 9.6), (6.5, 9.0), (6.62, 8.8)], O.roll)
# ------------------------------------------------ wings
def _w(name, scale=1.0): return lambda t: float(O.wing(t, -1)[name]) * scale
PH = joined([(5.20, 53), (5.34, 50), (5.45, 43), (5.55, 29), (5.655, 7), (5.75, -14), (5.83, -23), (5.905, -12), (5.985, 14), (6.07, 38), (6.17, 53), (6.29, 58), (6.42, 56), (6.52, 50), (6.62, 38)], _w('phi', deg(1.)))
TH = joined([(5.30, -14), (5.50, -18), (5.63, -20), (5.72, -16), (5.80, -4), (5.87, 12), (5.95, 24), (6.07, 27), (6.22, 23), (6.42, 18), (6.62, 15)], _w('theta', deg(1.)))
FO = pchip([5.3, 5.76, 5.85, 5.95, 6.04, 6.14, 6.25, 6.35, 8.0], [0, 0, .06, .27, .38, .30, .10, .03, .03])
TW = joined([(5.30, -8), (5.62, -8), (5.72, -3), (5.80, 12), (5.88, 24), (5.97, 23), (6.08, 16), (6.21, 9), (6.38, 4), (6.60, -1)], _w('tw', deg(1.)))
TE = joined([(5.30, -4), (5.62, -5), (5.76, -1), (5.85, 8), (5.97, 11), (6.17, 6), (6.38, 1), (6.60, 0)], _w('te', deg(1.)))
def wing(t, side):
    o = O.wing(t, side); j = jw(t)
    if j >= 1: return o
    tt = t - (0.012 if side > 0 else 0.0); lag = lambda s: phase(tt - s); dn = lambda s: float(np.sin(lag(s))); ud = lambda s, a, b: a * pos(dn(s)) - b * pos(-dn(s)); p = {}
    p['phi'] = rad(PH(tt)); p['theta'] = rad(TH(tt)); p['fold'] = float(FO(tt)); p['te'] = rad(TE(tt)); p['tw'] = rad(TW(tt - .02)); p['sweep'] = rad(-2 - 8 * np.cos(lag(.05)))
    p['de'] = rad(ud(.05, 3, 9)); p['dw'] = rad(ud(.085, 7, 14)); p['dt'] = rad(ud(.115, 8, 14)); p['bend'] = .40 * pos(dn(.10), 1.2) - .36 * pos(-dn(.09), 1.2) + .03; p['ftw'] = .16 * dn(.09); p['sway'] = -.10 * dn(.06)
    p['fan'] = 1.06 - .12 * pos(-dn(.05)); p['curl'] = .92; p['axis'] = o['axis']; return {k: lerp(p[k], o[k], j) if k in o else p[k] for k in p}
# ------------------------------------------------ body, head, legs, tail
TAIL, SAG, WAVE, WPH, DROOP, H0, H1, HL, LAG2, GSH, GS2, SWIRL = 1.95, 2.155, .20, 2.4, .423, 5.78, 5.97, .08, .158, .28, .05, 28.            # tail length (m), speed at which it sinks (m/s), size and phase of the wave
GA = lambda t, f=spline([5.2, 5.5, 5.72, 5.86, 5.98, 6.09, 6.20, 6.33, 6.50, 6.70, 7.0], [146, 148, 150, 143, 122, 90, 58, 32, 16, 6, 0]): f(np.clip(t, 5.2, 7.0))
DE = lambda t, f=pchip([5.2, 5.6, 5.85, 6.05, 6.25, 6.6, 7.0], [30, 32, 38, 46, 48, 50, 50]): f(np.clip(t, 5.2, 7.0))
heave = O.heave
def state(t):
    t = float(t)
    if t >= J1: return O.state(t)
    L, cam, E, bear, D = view(t); j = float(jw(t)); S = strength(t); r, u = cam[0], cam[1]
    yaw = rad(yaw_w(t)); beta = rad(pitch_w(t)) + rad(4.0) * S * np.sin(phase(t - .10)); rho = rad(roll(t)); Rb = rz(-yaw) @ rx(beta) @ ry(rho)
    pr = beta - E; hb = lerp(E + (rad(pitch_w(t)) - E) * .55 + rad(3.0), beta, .15) - rad(2.0) * S * np.sin(phase(t - .16)); hy = yaw + rad(9.0) * smooth(t, 6.5, 7.6) + rad(8) * (1 - smooth(t, 5.9, 6.6)); Rh = rz(-hy) @ rx(hb) @ ry(rho * .45)
    ok, (oL, ocam, *_ ) = O.state(t); otail = ok['tail']
    def tail(x):
        """like a long ribbon drawn through the air: every part goes where the body was a moment before, sinks a little under its own weight on the way, and a soft wave runs down it.
        So it comes down with the dragon from above, sinks past the body and hangs below it, one single arc; from 6.4 s on it flows into the calm hanging S of the view from behind"""
        x = np.asarray(x, float); od = otail(x); T_ = t - np.linspace(0, .75, 76); V = np.array([vel(max(q, 5.42)) for q in T_]); way = np.concatenate([[0], np.cumsum(np.linalg.norm(.5 * (V[1:] + V[:-1]), axis=1) * .01)])
        tau = np.interp(x * TAIL, way, t - T_); v = np.stack([np.interp(tau, t - T_, V[:, i]) for i in range(3)], -1); sag = SAG * (1 - np.exp(-tau / .06)); q = -v; q[:, 2] -= sag
        sw = WAVE * np.sin(5.4 * x - 7.0 * (t - 5.60) + WPH) * (.15 + .85 * x) * np.linalg.norm(v, axis=1); q = q + sw[:, None] * r + (.35 * sw * np.cos(4 * x))[:, None] * u; q = norm(q)
        # the end of the tail never points straight at us: it bends over to the side, so that the fan of feathers shows its broad face
        R_, U_, V_ = q @ r, q @ u - DROOP * smooth(x, .35, 1.) * smooth(t, 5.86, 6.02), -(q @ L); m = 1 - .62 * smooth(x, .35, .95); f = np.hypot(R_, U_) + 1e-6; a = np.arctan2(R_ + .10, -U_); V2 = np.minimum(V_, m) if np.ndim(V_) else V_; V2 = m * np.tanh(V_ / m * 1.15); g = np.sqrt(np.maximum(1 - V2 ** 2, .02)); q = (g * np.sin(a))[:, None] * r - (g * np.cos(a))[:, None] * u - V2[:, None] * L
        # from 6.3 s on: the soft swing on the lower right (picture angle ga, 0 = down; depth de)
        tt = t - .05 - LAG2 * x; ga = rad(GA(tt + lerp(GSH, GS2, smooth(t, 5.98, 6.42))) + np.interp(x, [0, .2, .45, .68, .86, 1], [0, -14, -24, -8, 22, 44]) * smooth(tt, 5.98, 6.30) + SWIRL * (.20 + .80 * x) * np.sin(5.6 * x - 6.0 * (t - 5.60) + 2.6) * (1 - smooth(tt, 5.90, 6.32))); de = rad(DE(tt) - 14 * x * S * np.sin(phase(t - .10 - .28 * x))); q2 = (np.cos(de) * np.sin(ga))[:, None] * r - (np.cos(de) * np.cos(ga))[:, None] * u - np.sin(de)[:, None] * L
        h1 = smooth(t - HL * x, H0, H1)[:, None]; q = norm(q * (1 - h1) + q2 * h1); h = smooth(t - .15 * x, 6.36, 6.74)[:, None]; return norm(q * (1 - h) + od * h)
    k = dict(ok); k.update(Rb=lerp(Rb, ok['Rb'], j) if 0 < j < 1 else Rb, Rh=lerp(Rh, ok['Rh'], j) if 0 < j < 1 else Rh, wr=wing(t, 1), wl=wing(t, -1), time=t, tail=tail)
    for n in ('Rb', 'Rh'): U_, _, V_ = np.linalg.svd(k[n]); k[n] = U_ @ V_
    k['tuck'] = float(1 - smooth(t, 5.86, 6.24)); k['sit'] = float(smooth(t, 5.84, 6.18)); k['wing_scale'] = 1.075 * float(lerp(1.30, 1.0, smooth(t, 5.70, 6.40))); k['drag'] = ok['drag']
    tu = smooth(t, 5.60, 5.80); tv = smooth(t, 5.90, 6.16); k['tail_up'] = norm(lerp(np.tile(lerp(L * .80 + cam[1] * .55, -L + cam[1] * .10, tu), (len(O.TS), 1)), O.tail_back(L, cam), tv)); k['plume_n'] = norm(-L + .30 * cam[1] - .25 * cam[0]); k['offset'] = np.array((0, 0, heave(t))); return k, (L, cam, E, bear, D)
if __name__ == '__main__':
    for t in np.arange(5.5, 7.0, .05):
        L, cam, E, b, D = view(t); w = wing(t, -1); v = vel(t); print('%.2f xy %6.1f %6.1f span %6.0f D %.2f E %4.1f | speed %.1f dir %5.1f climb %5.1f | pitch %5.1f (rel %5.1f) yaw %5.1f (rel %5.1f) roll %5.1f | phi %5.1f theta %5.1f tw %5.1f fold %.2f bend %5.2f' % (t, *xy(t), span(t), D, deg(E), np.linalg.norm(v), deg(np.arctan2(v[0], v[1])), deg(np.arctan2(v[2], np.hypot(v[0], v[1]))), pitch_w(t), pitch_w(t) - deg(E), yaw_w(t), yaw_w(t) - deg(b), roll(t), *deg([w[k] for k in ('phi', 'theta', 'tw')]), w['fold'], w['bend']))
