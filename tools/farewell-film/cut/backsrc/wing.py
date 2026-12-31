"""One wing of the owner's dragon: 23 long feathers (13 big ones and 10 lying under them), 11 + 9 + 11 coverts and 20 tiny ones on the back,
11 + 9 more on the underside.  Skeleton: shoulder, elbow, wrist, tip; everything is written for the right wing, the left one is its mirror."""
import numpy as np
from geo import *

L1, L2, L3 = 0.165, 0.205, 0.140          # upper arm, forearm, hand (metres)
A1, A2, A3 = rad(4), rad(25), rad(-3)   # their directions in the wing plane when spread (0 = outwards, 90 = forwards)
STROKE_AXIS = rad(-24)                    # stroke axis lies that much below the body axis

# colours measured on the art, root -> tip (sRGB)
K = {
 'P1': [(0, (184,222,228)), (.20, (172,206,240)), (.42, (186,198,243)), (.60, (209,190,244)), (.76, (245,186,226)), (.90, (249,180,200)), (1, (246,198,190))],
 'P2': [(0, (172,216,220)), (.30, (180,220,240)), (.60, (184,204,244)), (.82, (204,188,238)), (1, (226,186,230))],
 'P3': [(0, (180,218,214)), (.24, (182,216,238)), (.44, (194,202,245)), (.62, (224,194,243)), (.78, (249,186,226)), (.91, (250,186,212)), (1, (252,206,218))],
 'P4': [(0, (172,204,236)), (.45, (182,214,243)), (.75, (198,202,245)), (1, (226,196,238))],
 'P5': [(0, (170,206,226)), (.24, (176,226,226)), (.46, (194,234,212)), (.64, (232,238,196)), (.80, (253,228,176)), (1, (251,214,158))],
 'P6': [(0, (172,194,228)), (.4, (192,192,232)), (.7, (222,196,232)), (1, (242,204,226))],
 'P7': [(0, (178,184,228)), (.26, (204,197,244)), (.45, (232,196,239)), (.65, (248,192,220)), (.85, (250,203,202)), (1, (247,200,180))],
 'P7u': [(0, (170,206,234)), (.5, (184,204,245)), (1, (214,192,240))],
 'P8': [(0, (200,190,228)), (.28, (224,196,238)), (.52, (247,198,232)), (.74, (249,191,213)), (.9, (250,204,212)), (1, (242,196,206))],
 'P8u': [(0, (172,208,228)), (.4, (186,230,220)), (.8, (234,236,194)), (1, (251,222,172))],
 'P9': [(0, (198,194,240)), (.28, (210,196,238)), (.5, (238,195,228)), (.7, (248,200,212)), (.88, (250,212,194)), (1, (248,206,194))],
 'P10': [(0, (204,200,243)), (.4, (206,206,247)), (.65, (203,216,242)), (.85, (214,224,220)), (1, (220,224,204))],
 'P11': [(0, (204,190,234)), (.4, (208,198,244)), (.7, (205,207,242)), (1, (214,216,236))],
 'P12': [(0, (196,166,214)), (.5, (212,184,232)), (1, (224,198,240))],
 'P13': [(0, (178,208,232)), (.5, (186,228,224)), (1, (234,236,198))],
 'S0': [(0, (218,198,226)), (.4, (232,198,238)), (.7, (247,196,228)), (1, (245,198,210))],
 # middle row, white with a breath of lilac
 'M1': [(0, (240,226,234)), (.6, (250,236,240)), (1, (252,230,222))], 'M2': [(0, (234,222,238)), (.6, (246,236,246)), (1, (254,245,247))],
 'M3': [(0, (238,228,236)), (.6, (249,238,241)), (1, (252,244,246))], 'M4': [(0, (230,218,238)), (.6, (241,233,247)), (1, (250,242,249))],
 'M6': [(0, (188,204,238)), (.5, (212,224,246)), (1, (243,241,244))], 'M8': [(0, (180,204,222)), (.35, (204,228,228)), (.65, (238,241,222)), (1, (254,243,226))],
 'M10': [(0, (192,208,216)), (.35, (214,233,222)), (.68, (250,239,218)), (1, (251,220,210))], 'M11': [(0, (228,218,238)), (.6, (236,229,241)), (1, (246,239,244))],
 # small white ones
 'W': [(0, (240,228,233)), (.5, (249,239,241)), (1, (254,248,246))], 'W2': [(0, (236,226,236)), (.5, (247,239,244)), (1, (254,248,249))],
}

def alpha_spread(u):
    """direction of the feathers along the arm (u: 0 shoulder, 1 elbow, 2 wrist, 3 tip), wing spread"""
    return rad(pchip([0, .45, 1.0, 1.5, 2.0, 2.5, 3.0], [-121, -106, -87, -66, -39, -9, 18])(u))

class Wing:
    def __init__(self, seed=3):
        rng = np.random.default_rng(seed); self.layers = []
        # ---- long feathers, outside -> inside:  u, extra angle, length, width, curl of the tip, colours
        T = [(2.97, 12, .43, .088, 84, 'S0'), (2.86, 0, .610, .154, 104, 'P1'), (2.68, -2, .540, .136, 52, 'P2'), (2.50, -1, .612, .156, 102, 'P3'),
             (2.31, -1, .540, .136, 46, 'P4'), (2.13, 0, .600, .154, 90, 'P5'), (1.95, 0, .525, .132, 40, 'P6'), (1.77, 0, .570, .150, 78, 'P7'),
             (1.60, 0, .505, .130, 30, 'P7u'), (1.43, 0, .530, .144, 60, 'P8'), (1.27, 0, .465, .126, 14, 'P8u'), (1.11, 0, .485, .138, -46, 'P9'),
             (.95, 0, .435, .122, -20, 'P7u'), (.80, 0, .445, .132, -50, 'P10'), (.64, 0, .40, .115, -20, 'P6'), (.48, 0, .400, .122, -48, 'P11'),
             (.32, 0, .355, .110, -42, 'P12'), (.16, 0, .315, .102, -38, 'P13'), (.03, 0, .27, .088, -28, 'P9')]
        n = len(T); u = np.array([q[0] for q in T]); big = np.array([k in ('S0','P1','P3','P5','P7','P8','P9','P10','P11','P13') for *_, k in T])
        w = np.array([q[3] for q in T])
        self.add('long', Ribbons(n, 26, 9, LONG, [q[2] for q in T], w * .45, w * .55, [rad(q[4]) for q in T], .16, [K[q[5]] for q in T], np.arange(n) % 4),
                 u, rad(np.array([q[1] for q in T], float)), off=np.where(big, .002, -.006) + .0012 * np.arange(n), roll=rad(7) + 0 * u, back=-.012 + 0 * u,
                 flex=.10 + .90 * smooth(u, 0, 3), droop=np.interp(u, [0, 1, 2, 3], [-.30, -.26, -.14, -.02]))
        # ---- coverts: (count, u from, u to, length outer, length inner, width outer, width inner, colours, curl)
        def cov(name, n, u0, u1, lo, li, wo, wi, cols, curl_o, curl_i, off, back, sign, droop, prof=LEAF, grid=(14, 7), aplus=0., curl0=None, jitter=.0):
            u = np.linspace(u0, u1, n); t = np.linspace(0, 1, n)
            L = lerp(lo, li, t) * (1 + jitter * rng.uniform(-1, 1, n)); W = lerp(wo, wi, t)
            cu = lerp(curl_o, curl_i, t)
            if curl0 is not None: cu[0] = curl0
            self.add(name, Ribbons(n, *grid, prof, L, W * .47, W * .53, rad(cu), .20, [K[c] for c in cols], rng.integers(0, 4, n)),
                     u, rad(aplus) + rad(rng.uniform(-1, 1, n) * 40 * jitter), off=sign * (off + (.0010 * np.arange(n) if sign > 0 else .0010 * np.arange(n)[::-1])), roll=rad(8) * np.ones(n) * (1 if sign > 0 else .6),
                     back=back + 0 * u, flex=.5 * smooth(u, 0, 3), droop=droop + 0 * u, sign=sign)
        mid = ['M1', 'M2', 'M3', 'M4', 'M4', 'M6', 'M2', 'M8', 'M4', 'M10', 'M11', 'M2']
        cov('mid', 12, 2.93, .10, .335, .225, .118, .098, mid, 46, -14, .010, -.030, 1, -.10, curl0=78)
        cov('small1', 11, 2.80, .06, .215, .150, .088, .074, ['W', 'W2', 'W'], 34, 0, .017, -.036, 1, -.08, curl0=66, grid=(11, 5), jitter=.05)
        cov('small2', 12, 2.66, .04, .135, .105, .064, .058, ['W2', 'W', 'W'], 24, 0, .023, -.036, 1, -.08, curl0=54, grid=(10, 5), jitter=.06)
        cov('small3', 14, 2.50, .02, .082, .072, .048, .046, ['W', 'W2'], 8, 0, .028, -.030, 1, -.05, grid=(8, 5), jitter=.08)
        cov('small4', 14, 2.42, .05, .066, .062, .042, .042, ['W2', 'W'], 6, 0, .030, -.052, 1, -.05, grid=(8, 5), jitter=.10)
        cov('umid', 12, 2.90, .10, .315, .215, .118, .098, mid, 40, -12, .010, -.028, -1, .10, curl0=70)
        cov('usmall', 12, 2.74, .05, .190, .135, .084, .072, ['W', 'W2', 'W'], 20, 0, .017, -.034, -1, .06, grid=(11, 5), jitter=.05)
        cov('usmall2', 14, 2.60, .03, .105, .090, .056, .054, ['W2', 'W'], 8, 0, .024, -.034, -1, .04, grid=(8, 5), jitter=.08)
        self.count = sum(l['r'].F for l in self.layers)
    def add(self, name, r, u, da, off, roll, back, flex, droop, sign=1):
        r.soft = {'long': 1.0, 'mid': .75, 'umid': .75}.get(name, .45); self.layers.append(dict(name=name, r=r, u=np.asarray(u, float), da=da, off=np.broadcast_to(off, u.shape).astype(float), roll=roll, back=back, flex=flex, droop=droop, sign=sign))

    # ------------------------------------------------ skeleton
    def frames(self, p, u):
        u = np.atleast_1d(np.asarray(u, float))
        A = np.array([0, np.cos(STROKE_AXIS + p.get('axis', 0)), np.sin(STROKE_AXIS + p.get('axis', 0))])
        Rw = raxis(A, -p['phi']) @ rx(p['theta']) @ rz(p['sweep'])
        s1, s2, s3 = smooth(u, .55, 1.45), smooth(u, 1.5, 2.5), smooth(u, 2.0, 3.0)
        bend = p['de'] * s1 + p['dw'] * s2 + p.get('dt', 0) * s3
        tw = p['te'] * s1 + p['tw'] * s2
        return Rw @ ry(-bend) @ rx(tw)
    def bones(self, p, u, soft=.18):
        f = p['fold']
        a1, a2, a3 = A1 - rad(40) * f, A2 + rad(30) * f, A3 - rad(52) * f
        u = np.asarray(u, float)
        return a1 + (a2 - a1) * smooth(u, 1 - soft, 1 + soft) + (a3 - a2) * smooth(u, 2 - soft, 2 + soft)
    def arm(self, p, n=73):
        U = np.linspace(0, 3, n); Q = self.frames(p, U); a = self.bones(p, U)
        d = np.einsum('nij,nj->ni', Q, np.stack([np.cos(a), np.sin(a), 0 * a], -1))
        l = np.where(U < 1, L1, np.where(U < 2, L2, L3))[:, None]
        g = d * l; h = U[1] - U[0]
        P = np.concatenate([np.zeros((1, 3)), np.cumsum(0.5 * (g[1:] + g[:-1]) * h, 0)], 0)
        return U, P, Q, d
    def alpha(self, p, u):
        """feather direction in the wing plane"""
        f = p['fold']; a0 = alpha_spread(u)
        wide = lambda pf: self.bones({**p, 'fold': pf}, u, soft=.55)
        k = np.interp(u, [0, 1, 1.6, 2.2, 3], [.30, .30, .42, .85, 1.0])
        fan = p.get('fan', 1.0)     # < 1 closes the fan of the hand a little
        a = a0 + k * (wide(f) - wide(0.0))
        return lerp(rad(-80), a, 1 - (1 - fan) * smooth(u, .8, 3.0))
    def pose(self, p, time=0.0):
        """p: phi stroke angle (+ up), theta pitch (+ leading edge to the back side), sweep (+ forwards), fold 0..1, de/dw/dt bends at elbow / wrist / hand (+ up),
        te/tw twists, fan, bend (dynamic bend of the feathers, rad at the tip, + up), sway"""
        U, P, Q, d = self.arm(p); out = []
        for L in self.layers:
            u = L['u']; Qu = self.frames(p, u)
            c = np.stack([np.interp(u, U, P[:, k]) for k in range(3)], -1)
            a = self.alpha(p, u) + L['da']
            D = np.stack([np.cos(a), np.sin(a), 0 * a], -1); B = np.stack([-np.sin(a), np.cos(a), 0 * a], -1); N = np.tile([0., 0., 1.], (len(u), 1))
            ro = L['roll']; Br = B * np.cos(ro)[:, None] + N * np.sin(ro)[:, None]; Nr = N * np.cos(ro)[:, None] - B * np.sin(ro)[:, None]
            root = c + np.einsum('nij,nj->ni', Qu, N * L['off'][:, None] + D * L['back'][:, None])
            D, Br, Nr = (np.einsum('nij,nj->ni', Qu, v) for v in (D, Br, Nr))
            fl = np.sin(time * 9.0 + u * 2.1) * .012 + np.sin(time * 14.3 + u * 3.7) * .008
            out.append(L['r'].verts(root, D, Br, Nr, L['droop'] + p['bend'] * L['flex'], side=p.get('sway', 0) * L['flex'], twist=p.get('ftw', 0) * L['flex'],
                                    curl_gain=p.get('curl', 1.0), flutter=fl * L['flex'] * p.get('flutter', 1.0)))
        return out, (U, P, Q, d)

SPREAD = dict(phi=0., theta=0., sweep=0., fold=0., de=0., dw=0., dt=0., te=0., tw=0., fan=1., bend=0.05)
if __name__ == '__main__':
    w = Wing(); print('feathers in one wing', w.count, [(l['name'], l['r'].F) for l in w.layers])
    v, a = w.pose(SPREAD); x = np.concatenate(v); print(x.min(0), x.max(0))
