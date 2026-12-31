"""Part D: silhouette of the same dragon from straight above (head up), 24 phases of one calm wing beat -> ../shadow/##.png, ../shadow.json.  numpy + cv2 only."""
import json, os, numpy as np, cv2
from dragon import *
OUT = __import__('os').environ['FILM'] + '/back/shadow/'; N, SS, MPP, CX, CY = 512, 4, .0058, 256.0, 148.0
HAIR = .74
D = Dragon(); fe, sk, ho = D.static()
for _t in D.t:
    if _t.frame == 'spine': _t.lift = _t.lift * 1.15; _t.r.curl = _t.r.curl * .50; _t.r.L = np.asarray(_t.r.L) * .80; _t.r.WL = _t.r.WL * .72; _t.r.WT = _t.r.WT * .72
    if _t.frame == 'head': _t.r.L = np.asarray(_t.r.L) * HAIR
_o = 0; HV = np.zeros(fe['nverts'], bool)                         # which vertices belong to the mane
for _ in range(2):
    for _l in D.wing.layers: _o += _l['r'].F * _l['r'].ns * _l['r'].nw
for _t in D.t:
    _m = _t.r.F * _t.r.ns * _t.r.nw; HV[_o:_o + _m] = _t.frame == 'head'; _o += _m
def wing(P, side):
    """calm beat, P = phase (0 wings up, pi/2 middle of the down-beat, pi wings down); every joint follows a little later"""
    dn = lambda l: np.sin(P - l); pos = lambda x, k=1.: np.maximum(x, 0) ** k; ud = lambda l, a, b: a * pos(dn(l)) - b * pos(-dn(l)); p = {}
    p['phi'] = rad(4 + 30 * np.cos(P)); p['theta'] = rad(-6 * pos(dn(0)) + 9 * pos(-dn(.1))); p['sweep'] = rad(-3 - 7 * np.cos(P - .25)); p['fold'] = .34 * pos(-dn(.25), 1.35)
    p['de'] = rad(ud(.28, 3, 7)); p['dw'] = rad(ud(.48, 7, 13)); p['dt'] = rad(ud(.66, 7, 12)); p['te'] = rad(ud(.3, -4, -6)); p['tw'] = rad(ud(.4, -7, -11))
    p['bend'] = .36 * pos(dn(.55), 1.2) - .30 * pos(-dn(.5), 1.2) + .05; p['ftw'] = .12 * dn(.5); p['sway'] = -.08 * dn(.35); p['fan'] = 1.10 - .12 * pos(-dn(.3)); p['curl'] = .92; p['axis'] = 0.; p['flutter'] = 0.; return p
def pose(P):
    st = rest(0.); st['wing_scale'] = 1.32; st['tuck'] = 1.; st['wr'], st['wl'] = wing(P, 1), wing(P, -1); st['gust'] = 0.; st['hip'] = rad(-4) * np.sin(P - 1.0); st['foot'] = (0., 0.)
    # the head looks down at the garden, so the two crescent horns show in front of the mane
    st['Rh'] = rz(rad(-7)) @ rx(rad(-58 + 3 * np.sin(P - 1.3))); st['head_c'] = np.array((.012, .365 + .010 * np.sin(P - .9), -.030))
    def tail(x):
        x = np.asarray(x, float); az = rad(np.interp(x, [0, .22, .5, .75, 1], [4, 26, 6, -34, -62])) * 1.0 + rad(9) * np.sin(P - 2.4 * x - .6) * x; el = rad(np.interp(x, [0, .4, 1], [-30, -30, -12])) + rad(8) * np.sin(P - 1.0 - 2.0 * x) * x; return np.stack([np.cos(el) * np.sin(az), -np.cos(el) * np.cos(az), np.sin(el)], -1)
    st['tail'] = tail; st['tail_up'] = np.array((0, 0, 1.)); st['plume_n'] = np.array((0, 0, 1.)); st['plume_side'] = .10 * np.sin(P - 2.6); return st
SN = ball(14, 20) * [.092, .135, .080] + np.array((0, .185, 0)); SNF = Dragon._tube_faces(14, 21, 0)
def draw(P):
    st = pose(P); V = list(D.build(st))
    # the wind of the flight combs the mane back over the neck: free forehead with the two horns, flowing strands behind
    h = V[0][HV]; c = st['head_c']; d = np.hypot(h[:, 0] - c[0], h[:, 1] - c[1] + .02); e = np.maximum(d - .175, 0); w = 1 + .10 * np.sin(P - 2.2 + 9 * h[:, 0]); h[:, 1] -= e * 1.75 * w; h[:, 0] = c[0] + (h[:, 0] - c[0]) * (1 - np.clip(e * .95, 0, .36)); V[0][HV] = h
    g = np.concatenate([SN, SN[:, :1]], 1).reshape(-1, 3) @ rz(rad(-7)).T + st['head_c']; V.append(g)          # muzzle
    a = np.zeros((N * SS, N * SS), np.uint8)
    for v, s in zip(V, (fe, sk, ho, dict(F=SNF))):
        q = np.stack([(CX + v[:, 0] / MPP) * SS - .5, (CY - v[:, 1] / MPP) * SS - .5], -1); q = np.round(q * 16).astype(np.int32)[s['F']]
        for f in q: cv2.fillConvexPoly(a, f, 255, cv2.LINE_AA, 4)
    return cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA)
if __name__ == '__main__':
    fr = []
    import sys; sel = [int(q) for q in sys.argv[1:]]
    if sel: cv2.imwrite('t_sil.png', np.concatenate([draw(2 * PI * i / 24) for i in sel], 1)); raise SystemExit
    for i in range(24):
        m = draw(2 * PI * i / 24); cv2.imwrite(OUT + '%02d.png' % i, m); ys, xs = np.nonzero(m); fr.append(dict(file='shadow/%02d.png' % i, phase=i, box=[int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1], wing_span_m=round(float((xs.max() - xs.min()) * MPP), 3))); print(i, fr[-1]['box'], flush=True)
    json.dump(dict(size=N, metres_per_pixel=MPP, back=[CX, CY], phases=24, seconds_per_beat=1.1, about='White on black, 8 bit gray, antialiased. Seen from straight above, head up (towards smaller y), body level, orthographic; the right wing is on the right. back = pixel of the middle of the back between the wings. Phase 0 = wings up, 6 = middle of the down-beat, 12 = wings down, 18 = middle of the up-beat; 23 is followed by 0.', frames=fr), open(__import__('os').environ['FILM'] + '/back/shadow.json', 'w'), indent=1)
    import sys
    s = [cv2.imread(OUT + '%02d.png' % i, 0) for i in range(24)]; cv2.imwrite('t_sil.png', np.concatenate([np.concatenate([cv2.resize(x, (300, 300), interpolation=cv2.INTER_AREA) for x in s[r:r + 6]], 1) for r in range(0, 24, 6)], 0))
