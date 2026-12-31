"""One long wing feather, built barb by barb (numpy).  Unit = length of the feather; local frame: x along the shaft (quill end -> tip), y across (+ = leading, narrow vane), z = hollow side.
Origin = middle of the feather.  The feather is a shallow cradle: both ends rise towards the hollow side."""
import numpy as np
from geo import *
STOPS = [(.06, (254,246,246)), (.14, (253,232,240)), (.23, (251,208,231)), (.33, (247,191,234)), (.43, (223,188,247)), (.53, (192,200,250)), (.63, (174,215,247)), (.71, (174,233,233)), (.79, (194,243,213)), (.86, (224,250,204)), (.93, (243,252,196)), (1.0, (250,250,198))]
O_ = pchip([.085, .12, .17, .24, .34, .46, .58, .69, .79, .87, .93, .97, 1.0], [.05, .32, .58, .81, .96, 1.0, .985, .92, .77, .56, .34, .16, .015])
WL, WT = .086, .134                    # half widths of the narrow and the broad vane
def ramp(s):
    x = np.array([q[0] for q in STOPS]); c = lin(np.array([q[1] for q in STOPS], float)); return np.stack([np.interp(s, x, c[:, k]) for k in range(3)], -1)

class Feather:
    def __init__(self, seed=21, per_side=250, mirror=False):
        rng = np.random.default_rng(seed); self.mirror = mirror; S, V, Q, HW, LIFT, COL, FL = [], [], [], [], [], [], []; self.nq = 9; q = np.linspace(0, 1, self.nq)
        for sd, W, cl in ((1, WL, 9), (-1, WT, 11)):
            n = per_side; r = np.linspace(0, 1, n); s0 = .095 + (.975 - .095) * (r ** .97); ds = np.gradient(s0)
            # clumps: neighbouring barbs lean together, small notches between them; three real splits
            cuts = np.sort(np.concatenate([[.0], np.linspace(.06, .97, cl) + rng.uniform(-.03, .03, cl), [1.]])); k = np.clip(np.searchsorted(cuts, r, 'right') - 1, 0, len(cuts) - 2); mid = .5 * (cuts[k] + cuts[k + 1]); half = .5 * (cuts[k + 1] - cuts[k]) + 1e-6
            off = (mid - r) / half; amp = rng.uniform(.05, .16, len(cuts)); big = rng.choice(np.arange(3, len(cuts) - 3), 2, replace=False); amp[big] = rng.uniform(.42, .60, 2); lean = off * half * amp[k]
            nb = 58 if sd > 0 else 50; bc = np.sort(np.concatenate([[0.], (np.arange(1, nb) + rng.uniform(-.34, .34, nb - 1)) / nb, [1.]])); bk = np.clip(np.searchsorted(bc, r, 'right') - 1, 0, nb - 1); bh = .5 * (bc[bk + 1] - bc[bk]) + 1e-6; bo = (.5 * (bc[bk] + bc[bk + 1]) - r) / bh; bt = rng.uniform(-1, 1, nb)[bk]; bl = rng.normal(0, 1, nb)[bk]
            lean = lean + bo * bh * .88 * rng.uniform(.18, .62, nb)[bk]
            tilt = .8 * rng.uniform(-1, 1, len(cuts))[k] + .9 * bt + .5 * bo; bright = (1 + .07 * rng.uniform(-1, 1, len(cuts))[k] + .125 * bt + .07 * rng.uniform(-1, 1, n)) * (1 - .10 * np.abs(bo) ** 3)
            adv = np.interp(s0, [.09, .2, .5, .8, .95, 1], [.055, .085, .115, .115, .046, .004]) * (1.10 if sd > 0 else 1.0) * (1 + .04 * rng.uniform(-1, 1, n)); adv = np.minimum(adv, 1.0 - s0 - .012 * rng.random(n) * (s0 > .9)); se = s0 + adv; lat = O_(se) * W * (1 + .016 * np.clip(bl, -2, 1.6) - .022 * bo ** 2 - .03 * rng.random(n) ** 3 - .05 * (rng.random(n) < .05))
            qq = q[None]; s = s0[:, None] + adv[:, None] * (.62 * qq + .38 * qq ** 2.2) + lean[:, None] * qq ** 1.6 * .88; v = lat[:, None] * np.sin(qq * PI / 2) ** .92
            hw = ds[:, None] * .74 * (1 - .62 * qq ** 3.0) + .00022
            S.append(s); V.append(sd * v); Q.append(np.broadcast_to(qq, s.shape)); HW.append(np.broadcast_to(hw, s.shape)); LIFT.append(np.broadcast_to((tilt * .0055)[:, None] * qq ** 2, s.shape)); FL.append(np.zeros_like(s))
            c = ramp(s + .05 * (qq - .3)) * bright[:, None, None]; rim = np.clip((qq - .86) / .14, 0, 1)[..., None] * .40; c = c * (1 - rim) + lin((255, 247, 232)) * rim; root = np.exp(-(qq / .10) ** 2)[..., None] * .35; c = c * (1 - root) + lin((255, 248, 238)) * root; COL.append(np.broadcast_to(c, s.shape + (3,)))
        self.nv = sum(len(x) for x in S)
        # down at the base: loose, wavy, thin
        for sd in (1, -1):
            n = 300; s0 = rng.uniform(.066, .265, n); ln = np.interp(s0, [.066, .10, .16, .22, .265], [.050, .105, .140, .125, .080]) * rng.uniform(.55, 1.15, n); a0 = rad(rng.uniform(58, 118, n) - 26 * (s0 - .07) / .15); wv = rng.uniform(.10, .42, n); ph = rng.uniform(0, 6.28, n); fr = rng.uniform(1.2, 2.6, n); qq = q[None]
            ang = a0[:, None] + wv[:, None] * np.sin(fr[:, None] * PI * qq + ph[:, None]) - .55 * qq ** 2; st = ln[:, None] / (self.nq - 1); s = s0[:, None] + np.concatenate([np.zeros((n, 1)), np.cumsum(np.cos(.5 * (ang[:, 1:] + ang[:, :-1])) * st, 1)], 1); v = np.concatenate([np.zeros((n, 1)), np.cumsum(np.sin(.5 * (ang[:, 1:] + ang[:, :-1])) * st, 1)], 1)
            S.append(s); V.append(sd * v); Q.append(np.broadcast_to(qq, s.shape)); HW.append(np.broadcast_to(.00135 * (1 - .55 * qq), s.shape)); LIFT.append((rng.uniform(-.034, .046, n))[:, None] * qq ** 1.5 + .006 * np.sin(fr[:, None] * 4 * qq + ph[:, None]) * qq); FL.append(np.broadcast_to(qq ** 1.4 * rng.uniform(.6, 1.3, n)[:, None], s.shape))
            COL.append(np.broadcast_to((lin((255, 240, 242)) * rng.uniform(.93, 1.04, n)[:, None])[:, None], s.shape + (3,)))
        c = lambda L: np.concatenate([np.array(x, float) for x in L]); self.S, self.V, self.Q, self.HW, self.LIFT, self.FL = map(c, (S, V, Q, HW, LIFT, FL)); self.COL = c(COL); self.n = len(self.S); self.ph = np.random.default_rng(5).uniform(0, 6.28, self.n)
        self.ALPHA = np.where(np.arange(self.n)[:, None] < self.nv, 1.0, .55) * np.ones_like(self.S)
        self.sg = np.where(self.V[:, -1] >= 0, 1., -1.); self.ns = 60; self.nu = 8
    # ------------------------------------------------ topology
    def static(self):
        i = np.arange(self.n * self.nq * 2).reshape(self.n, self.nq, 2); F = np.stack([i[:, :-1, 0], i[:, :-1, 1], i[:, 1:, 1], i[:, 1:, 0]], -1).reshape(-1, 4); base = self.n * self.nq * 2
        col = np.repeat(np.concatenate([self.COL, self.ALPHA[..., None]], -1)[:, :, None], 2, 2).reshape(-1, 4)
        F2 = loft_faces(self.ns, self.nu, base); ss = np.linspace(0, 1, self.ns); sc = np.stack([np.interp(ss, [0, .06, .12, .4, 1], v) for v in lin(np.array([(248,232,214), (255,246,236), (255,251,246), (255,252,246), (255,248,232)], float)).T], -1); col2 = np.concatenate([np.repeat(sc, self.nu, 0), np.ones((self.ns * self.nu, 1))], 1)
        self.sall = np.concatenate([np.repeat(self.S[:, :, None], 2, 2).ravel(), np.repeat(ss, self.nu)]); self.vall = np.concatenate([np.repeat(self.V[:, :, None], 2, 2).ravel(), np.zeros(self.ns * self.nu)])
        return dict(F=np.concatenate([F, F2]), col=np.concatenate([col, col2]), nverts=base + self.ns * self.nu)
    # ------------------------------------------------ shape
    def curve(self, p):
        """centre line and frames, 241 stations.  p: kappa (total bend, rad, + = ends towards the hollow side), tip (extra bend of the last quarter), quill (extra bend of the quill end), curl (in plane), twist"""
        s = np.linspace(-.02, 1.02, 261); m = .5 * (s[1:] + s[:-1]); ds = np.diff(s)
        be = lambda x: p['kappa'] * (x - .5) + p.get('tip', 0) * smooth(x, .68, 1.0) - p.get('quill', 0) * (1 - smooth(x, 0, .30)); cu = lambda x: p.get('curl', rad(38)) * np.clip(x, 0, 1.1) ** 2.6 - rad(5) * np.sin(PI * np.clip(x, 0, 1))
        def tn(x): a, b = cu(x), be(x); return np.stack([np.cos(b) * np.cos(a), np.cos(b) * np.sin(a), np.sin(b)], -1), a, b
        T, _, _ = tn(m); C = np.concatenate([np.zeros((1, 3)), np.cumsum(T * ds[:, None], 0)]); T, a, b = tn(s); U = np.stack([-np.sin(b) * np.cos(a), -np.sin(b) * np.sin(a), np.cos(b)], -1); Bv = np.stack([-np.sin(a), np.cos(a), 0 * a], -1)
        tw = p.get('twist', 0) * (s - .5); c, d = np.cos(tw)[:, None], np.sin(tw)[:, None]; Bv, U = c * Bv + d * U, c * U - d * Bv; k = np.stack([np.interp(.5, s, C[:, j]) for j in range(3)]); C = C - k; return s, C, T, Bv, U
    def verts(self, p, time=0.0):
        s, C, T, Bv, U = self.curve(p); f = lambda A, x: np.stack([np.interp(x, s, A[:, j]) for j in range(3)], -1); wob = p.get('down', 0.) * self.FL * (.020 * np.sin(time * 5.1 + self.ph)[:, None] + .012 * np.sin(time * 8.7 + 2.1 * self.ph)[:, None]); wob2 = p.get('down', 0.) * self.FL * .016 * np.sin(time * 6.3 + 1.7 * self.ph)[:, None]
        V = self.V + wob2; half = np.where(self.V >= 0, WL, WT); cam = p.get('camber', .30) * V * V / half * (1 - .4 * np.abs(V) / half) + self.LIFT + wob + p.get('flut', 0.) * np.sin(9 * self.S - 7 * time) * np.abs(V) * .16
        P = f(C, self.S) + V[..., None] * f(Bv, self.S) + cam[..., None] * f(U, self.S)
        # strips: across = perpendicular to the barb in the surface, one edge a little higher (fine corrugation that catches the light)
        G = np.gradient(P, axis=1); G = norm(G); un = f(U, self.S); ac = norm(np.cross(un, G)); hw = self.HW[..., None]; hi = .30 * hw * un; a, b = P + ac * hw + hi, P - ac * hw - hi; bar = np.stack([a, b], 2).reshape(-1, 3)
        ss = np.linspace(0, 1, self.ns); r = np.interp(ss, [0, .01, .05, .12, .4, .8, 1], [.0030, .0064, .0078, .0072, .0050, .0025, .0009]); tube = loft(f(C, ss) + f(U, ss) * (r * .35)[:, None], f(Bv, ss), f(U, ss), r * 1.05, r, self.nu).reshape(-1, 3)
        out = np.concatenate([bar, tube]);
        if self.mirror: out = out * [1, -1, 1]
        return out
REST = dict(kappa=rad(20), tip=0., quill=0., curl=rad(38), twist=rad(7), camber=.30, down=.0)
if __name__ == '__main__':
    f = Feather(); st = f.static(); v = f.verts(REST); print(f.n, st['nverts'], v.shape, v.min(0).round(3), v.max(0).round(3)); assert len(v) == st['nverts'] and np.isfinite(v).all()
