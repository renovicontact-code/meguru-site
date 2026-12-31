"""Petals, down feathers and light that the wing beats of 「旅立ち」 stir up.  numpy + cv2.

Everything is one small simulation in metres (x right, d away from us, z up; the eye is at x 0, d 0, z 2.3; camera of the painting), 120 steps per second, always the same result:
  - petals lie in the grass from the first picture on, tremble with the soft beats, and are lifted when the ring of wind of the first strong beat reaches them
  - a whirl (clockwise seen from above) carries them up behind the dragon, its wake pulls them over our heads into the sky, the evening breeze blows them away to the right
  - some down comes off the wings at the strong beats and when the wings pass over us
  - grains of light rise with them and go out
From about 8.4 s on nothing of it is left: the sky is empty.

    P = Petals(kind, scale, world, back)
    P.lying(img, n)                   # on the grass (with their little shadows), before the shadow of the dragon
    P.draw(img, n, 'far'|'behind'|'front'|'lens')      # in the air, in place, linear light
"""
import numpy as np, cv2
import camera
from back_lib import paste

F, EYE = 720., 2.3
GX, GY = camera.TIMELINE['front']['ground']; D0 = F * EYE / (GY - 700); X0 = (GX - 512) * D0 / F
RINGS = ((3.96, 1.0), (4.71, .85)); SOFT = (.45, 1.55, 2.65)
HZ, T1 = 120, 9.0
ss = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))


def ground(px, py): d = F * EYE / (np.asarray(py, float) - 700); return (np.asarray(px, float) - 512) * d / F, d


def project(kind, t, P, scale=1.0):
    """metres -> output px (with the small real camera move of the set), art px of the window, distance"""
    x, d, z = P[..., 0], np.maximum(P[..., 1], .25), P[..., 2]; X, Y = camera.seen(t, 512 + F * x / d, 700 + F * (EYE - z) / d, 1 / d); sx, sy = camera.to_screen(kind, t, X, Y, scale); return sx, sy, X, Y


# ---- the way of the dragon in metres (front view, then the flight) ---------------------------------------------------
def _way():
    k = [(t, (x - 512) * D0 * .34 / s / F, D0 * .34 / s, EYE - (y - 700) * D0 * .34 / s / F) for t, x, y, s in camera.TIMELINE['front']['path'] if t < 5.4]
    k += [(5.45, -.10, 2.12, 3.95), (5.70, -.28, 2.10, 4.12), (5.90, -.55, 2.50, 4.24), (6.10, -.92, 3.38, 4.63), (6.50, -1.43, 5.01, 5.36), (6.75, -1.68, 5.97, 5.74), (7.2, -1.98, 7.92, 6.1), (7.8, -2.0, 12.4, 6.9), (8.6, .9, 39., 10.), (9.5, 5., 80., 20.)]
    k = np.array(k); t = np.arange(0, 9.6, 1 / HZ); p = np.stack([np.interp(t, k[:, 0], k[:, i]) for i in (1, 2, 3)], 1); w = np.hanning(25); w /= w.sum()
    p = np.stack([np.convolve(np.pad(p[:, i], 12, mode='edge'), w, 'valid') for i in range(3)], 1); return t, p, np.gradient(p, 1 / HZ, axis=0)
WAY = _way()
def dragon_depth(t): return float(np.interp(t, WAY[0], WAY[1][:, 1]))


# ---- the air ---------------------------------------------------------------------------------------------------------
_AX = np.array([(0., -.033, 3.44), (.9, -.033, 3.44), (1.5, -.04, 3.25), (2.84, -.066, 2.80), (3.9, -.10, 2.45), (4.6, -.45, 2.75), (6., -1.2, 4.2)])
def breeze(t): return np.interp(t, [0, 3.9, 5.2, 6.0, 7.0, 7.8, 9], [.30, .35, .45, .95, 1.55, 2.6, 3.4])
def flow(P, t, q):
    x, d, z = P[:, 0], P[:, 1], P[:, 2]; low = np.clip(z / .5, 0, 1) ** .5; b = breeze(t); u = np.zeros_like(P); u[:, 0] = b * low; u[:, 1] = .42 * b * low * ss(4.8, 6.2, t); u[:, 2] = .10 * b
    rx, rd = x - X0, d - D0; r = np.hypot(rx, rd) + 1e-6
    for t0, a in RINGS:                                                       # the ring of wind that runs outwards over the grass, with its roller of air
        s = t - t0
        if s <= 0: continue
        s = max(s, .035); R = (s / .235) ** (2 / 3); U = min(2 / 3 * R / s, 4.2) * a * np.exp(-(R / 2.9) ** 2); e = np.where(r > R, np.exp(-((r - R) / .22) ** 2), np.exp(-((R - r) / .55) ** 2)); h = .16 + .16 * R; o = U * e * np.exp(-(z / h) ** 2) * (1 - .8 * (z / h) ** 2)
        u[:, 0] += o * rx / r; u[:, 1] += o * rd / r; u[:, 2] += .85 * U * e * np.exp(-((z - .5 * h) / (1.2 * h)) ** 2)
    ax, ad = np.interp(z, _AX[:, 0], _AX[:, 1]), np.interp(z, _AX[:, 0], _AX[:, 2]); ex, ed = x - ax, d - ad; r = np.hypot(ex, ed) + 1e-6; rc = .70 + .10 * np.clip(z, 0, 5); g = float(ss(4.0, 4.45, t) * np.exp(-max(t - 5.35, 0) / .55))
    if g > .01:                                                               # the whirl: clockwise seen from above (behind to the right, on our side to the left)
        th = 2.5 * g * (r / rc) * np.exp(.5 * (1 - (r / rc) ** 2)); u[:, 0] += th * ed / r; u[:, 1] -= th * ex / r; up = 4.0 * g * np.exp(-.5 * (r / (1.75 * rc)) ** 2) * (.35 + .65 * np.clip(z / .5, 0, 1)) * (1 - .60 * ss(3.4, 5.0, z)); u[:, 2] += up
        i = -1.15 * g * (r / rc) * np.exp(-.5 * (r / (2.2 * rc)) ** 2) * np.clip(z / .5, 0, 1); u[:, 0] += i * ex / r; u[:, 1] += i * ed / r
    T, W, V = WAY; j = np.arange(int(t * HZ) - 150, int(t * HZ) + 1, 6); j = j[(j >= int(4.6 * HZ)) & (j < len(T))]
    if len(j):                                                                # the wake: air that still follows the dragon
        age = t - T[j]; D2 = ((P[:, None] - W[j][None]) ** 2).sum(2); sg = .55 + .75 * age; w = np.exp(-D2 / (2 * sg ** 2)) * np.exp(-age / .55); n = w.sum(1); v = V[j]; sp = np.linalg.norm(v, axis=1, keepdims=True); v = v / np.maximum(sp, 1e-6) * np.minimum(sp, 4.0); u += .62 * (w[..., None] * v[None]).sum(1) / np.maximum(n, 1.0)[:, None]
    c = .16 + .30 * b * ss(3.9, 4.6, t); k = q['k']                            # small eddies
    u[:, 0] += c * np.sin(1.9 * d + 2.3 * z + 1.7 * t + q['p'][:, 0]) * low; u[:, 1] += c * np.sin(2.1 * x - 1.7 * z + 1.3 * t + q['p'][:, 1]) * low; u[:, 2] += .75 * c * np.sin(2.6 * x + 1.4 * d - 1.9 * t + q['p'][:, 2]) * low
    f = q['fl'] * low; u[:, 0] += f * np.sin(q['om'] * t + q['p'][:, 3]) * np.cos(k); u[:, 1] += f * np.sin(q['om'] * t + q['p'][:, 3]) * np.sin(k); return u


class Petals:
    def __init__(self, kind, scale, world, back, front=None):
        self.kind, self.s, self.w, self.B = kind, scale, world, back; self._people(); self._run()

    # ---- who takes part ----------------------------------------------------------------------------------------------
    def _people(self):
        r = np.random.default_rng(41); G = self.w.m['grass']; S = self.w.S; ok = lambda x, y: G[int((y - 600) * S), int(np.clip(x * S, 0, G.shape[1] - 1))] > .9; q = dict(P=[], V=[], born=[], kind=[], size=[], turn=[], state=[], life=[])
        def add(P, V, born, kind, size, state, life=99.): q['P'].append(P); q['V'].append(V); q['born'].append(born); q['kind'].append(kind); q['size'].append(size); q['turn'].append(r.uniform(0, 1)); q['state'].append(state); q['life'].append(life)
        pts = []                                                              # 1. lying in the grass from the beginning
        while len(pts) < 36:
            a = r.uniform(0, 6.283); m = 2.35 * r.uniform(.03, 1) ** .55; x, d = X0 + m * np.cos(a), D0 + m * np.sin(a) * .95; px, py = 512 + F * x / d, 700 + F * EYE / d
            if not (1032 < py < 1320 and ok(px, py) and ok(px + 9, py + 3) and ok(px - 9, py - 3)): continue
            if any(np.hypot(px - u, (py - v) * 2.2) < 46 for u, v in pts): continue
            pts.append((px, py)); add((x, d, .012), (0, 0, 0), -1, int(r.choice([0, 2, 0, 2, 3, 3])), r.uniform(.040, .068), 0)
        for t0, n in ((3.98, 46), (4.74, 34)):                                # 2. small ones that were hidden between the blades
            for _ in range(n):
                a = r.uniform(0, 6.283); m = r.uniform(.35, 1.9); b = t0 + .235 * m ** 1.5 + r.uniform(-.02, .05); x, d = X0 + m * np.cos(a), D0 + m * np.sin(a) * .9; px, py = 512 + F * x / d, 700 + F * EYE / d
                if d < 1.7 or not (1000 < py < 1500 and 40 < px < 990 and ok(px, py)): continue
                add((x, d, .03), (.5 * np.cos(a), .5 * np.sin(a), r.uniform(1.2, 2.8)), b, int(r.choice([2, 2, 0, 3, 1])), r.uniform(.022, .042), 1)
        for t0, n, sp in ((4.02, 10, .95), (4.78, 12, 1.05)):                    # 3. down from the wings
            for i in range(n):
                sgn = 1 if i % 2 else -1; j = int(t0 * HZ); c = WAY[1][j]; b = t0 + r.uniform(0, .22); add((c[0] + sgn * r.uniform(.45, 1.05) * sp, c[1] + r.uniform(-.25, .3), c[2] + r.uniform(-.35, .35)), (sgn * r.uniform(0, .5), r.uniform(-.3, .3), r.uniform(-1.6, -.4)), b, int(r.choice([0, 1, 3, 3])), r.uniform(.055, .100), 2)
        for i in range(18):                                                   # 4. down that stays behind when the wings pass over our heads
            b = r.uniform(5.50, 6.05); c = np.array([np.interp(b, WAY[0], WAY[1][:, a]) for a in range(3)]); d = r.uniform(1.15, 3.0); add((c[0] + r.uniform(-1.1, 1.0) * d / 2.2, d, EYE + d * r.uniform(.72, 1.02)), (r.uniform(-.4, .2), r.uniform(.2, 1.0), r.uniform(-.9, -.1)), b, int(r.choice([0, 3, 1, 3, 0])), r.uniform(.050, .095), 3)
        for i in range(9):                                                    # 5. a few large, soft ones close to the lens
            sg = -1 if i % 2 else 1; b = 4.22 + .115 * i + r.uniform(-.03, .03); d = r.uniform(1.0, 1.42); h = float(np.interp(b, [4.2, 4.7, 5.0, 5.3], [1.45, 1.75, 2.1, 2.5])); add((X0 + sg * r.uniform(.25, .62) * d, d, h - r.uniform(.25, .75)), (-.7 * sg, .1, r.uniform(1.2, 2.2)), b, int(r.choice([0, 3, 1, 2])), .08, 3)
        for t0, n in ((4.00, 150), (4.75, 120)):                                # 6. grains of light out of the ring
            for _ in range(n):
                a = r.uniform(0, 6.283); m = r.uniform(.25, 2.3); b = t0 + .235 * m ** 1.5 + r.uniform(0, .22); x, d = X0 + m * np.cos(a), D0 + m * np.sin(a) * .9
                if d < 1.6: continue
                add((x, d, r.uniform(.04, .35)), (.4 * np.cos(a), .4 * np.sin(a), r.uniform(.5, 1.6)), b, 9, r.uniform(0, 1), 4, r.uniform(1.0, 2.9))
        for _ in range(70):                                                   # 7. ... and in the wake
            b = r.uniform(5.0, 7.7); c = np.array([np.interp(b, WAY[0], WAY[1][:, a]) for a in range(3)]); w = .5 + .35 * (b - 5.0); add(tuple(c + r.normal(0, 1, 3) * np.array([.62, .4, .42]) * w), (0, .5, -.1), b, 9, r.uniform(0, 1), 5, r.uniform(.7, 1.9))
        n = len(q['P']); self.q = q = {k: np.array(v, float) for k, v in q.items()}; q['kind'] = q['kind'].astype(int); q['state'] = q['state'].astype(int); q['p'] = r.uniform(0, 6.283, (n, 6)); q['k'] = r.uniform(0, 6.283, n); q['om'] = r.uniform(7, 13, n); mote = q['kind'] == 9
        q['fl'] = np.where(mote, .10, r.uniform(.18, .42, n)); down = np.isin(q['kind'], (0, 1, 3)); q['vt'] = np.where(mote, .02, np.where(down, r.uniform(.42, .70, n), r.uniform(.60, .95, n))); q['tau'] = np.where(mote, .10, np.where(down, r.uniform(.10, .17, n), r.uniform(.09, .14, n))); q['spin'] = r.uniform(.35, .85, n); q['n'] = n; pet = ~mote; q['size'][pet] = np.array([.098, .088, .056, .092])[q['kind'][pet]] * r.uniform(.72, 1.22, int(pet.sum())) * np.array([1.0, .72, 1.12, 1.08])[q['state'][pet]]; self_face = np.array([.70, .33, .72, .72]); L0 = q['state'] == 0; q['turn'][L0] = self_face[np.clip(q['kind'][L0], 0, 3)] + r.uniform(-.07, .07, int(L0.sum()))
        px, py = 512 + F * q['P'][:, 0] / q['P'][:, 1], 700 + F * EYE / q['P'][:, 1]; self.lie = q['state'] == 0; self.lsun = np.ones(n)
        for i in np.nonzero(self.lie)[0]: X, Y = camera.seen(1.5, px[i], py[i], 1 / q['P'][i, 1]); self.lsun[i] = self.w.sun(1.5, X, Y)

    # ---- the simulation ----------------------------------------------------------------------------------------------
    def _run(self):
        q = self.q; n = q['n']; P, V, turn = q['P'].copy(), q['V'].copy(), q['turn'].copy(); N = int(T1 * 30) + 1; self.PP, self.VV, self.TT, self.UP = np.zeros((N, n, 3), np.float32), np.zeros((N, n, 3), np.float32), np.zeros((N, n)), np.full(n, 99.); self.DOWN = np.full(n, 99.); air = np.zeros(n, bool); lying = q['state'] == 0; r0 = np.hypot(P[:, 0] - X0, P[:, 1] - D0); go = 3.96 + .235 * np.maximum(r0 - .12, .02) ** 1.5 + .02 * np.abs(np.sin(q['p'][:, 0])); far = r0 > 2.05; go[far] = 4.71 + .235 * np.maximum(r0[far] - .12, .02) ** 1.5; rk = np.random.default_rng(5); kick = rk.uniform(1.5, 3.4, n)
        for i in range(int(T1 * HZ) + 1):
            t = i / HZ
            if i % 4 == 0: self.PP[i // 4] = P; self.VV[i // 4] = np.where(air[:, None], V, 0); self.TT[i // 4] = turn
            new = ~air & (np.where(lying, go, q['born']) <= t)
            if new.any():
                air |= new; self.UP[new] = t; k = new & lying; ex, ed = (P[k, 0] - X0) / np.maximum(r0[k], .05), (P[k, 1] - D0) / np.maximum(r0[k], .05); V[k] = np.stack([.9 * ex, .9 * ed, kick[k]], 1)
            if air.any():
                a = air; s = {k: q[k][a] for k in ('p', 'k', 'fl', 'om')}; u = flow(P[a], t, s); u[:, 2] -= q['vt'][a]; V[a] += (u - V[a]) * (1 - np.exp(-1 / HZ / q['tau'][a]))[:, None]; P[a] += V[a] / HZ; z = P[a, 2]; hit = z < .012; idx = np.nonzero(a)[0][hit]; P[idx, 2] = .012; V[idx] *= (.90, .90, 0); self.DOWN[idx] = np.where(t > self.UP[idx] + .3, np.minimum(self.DOWN[idx], t), self.DOWN[idx]); P[a, 1] = np.maximum(P[a, 1], .55)
                rel = np.linalg.norm(u - V[a], axis=1) * .0 + np.linalg.norm(V[a], axis=1); turn[a] += q['spin'][a] * (.45 + .38 * np.minimum(rel, 4.0)) / HZ

    # ---- light, sharpness --------------------------------------------------------------------------------------------
    def _focus(self, t): return float(np.interp(t, [0, 4.4, 5.2, 5.8, 6.4, 7.2, 9], [.29, .30, .40, .42, .20, .12, .08]))
    def _light(self, P, t, ph):
        """light on something at P: sun and shade under the tree, full light above the roof"""
        x, d, z = P; a = x + 1.35 * z; s = .52 + .42 * np.sin(2.3 * a + 1.1 * d + .4) * np.sin(1.2 * d - .7 * a + 1.9) + .16 * np.sin(5.1 * a + 2.2 * d + ph); s = float(np.clip(s, 0, 1)); s = max(s, float(ss(1.3, 2.6, z))); sky = float(ss(2.4, 3.6, z)); c = np.array([.34, .39, .44]) * (1 - s) + np.array([1.20, 1.03, .76]) * s; return (c * (1 - sky) + np.array([1.05, 1.00, .97]) * sky).astype(np.float32)

    # ---- on the grass ------------------------------------------------------------------------------------------------
    def lying(self, img, n):
        t = n / 30; q = self.q; H, W = img.shape[:2]; k0 = camera.px_per_art(self.kind, t, self.s)
        for i in np.nonzero(self.lie & (self.UP > t))[0]:
            P = q['P'][i]; sx, sy, _, _ = project(self.kind, t, P, self.s); size = q['size'][i] * F / P[1] * k0
            if not (-30 < sx < W + 30 and -30 < sy < H + 30): continue
            wob = 0.
            for b in SOFT:
                e = t - b - .235 * np.hypot(P[0] - X0, P[1] - D0) ** 1.5 * .8
                if e > 0: wob += .030 * np.exp(-e / .28) * np.sin(16 * e)
            u = max(0., 1 - (self.UP[i] - t) / .10) if self.UP[i] < 90 else 0.; c = self.B.petal(q['kind'][i], q['turn'][i] + wob + .02 * u, size); f = .58 + .42 * u; c = cv2.resize(c, (c.shape[1], max(3, int(round(c.shape[0] * f)))), interpolation=cv2.INTER_AREA); s = self.lsun[i]; L = np.array([.42, .47, .50]) * (1 - s) + np.array([1.16, .99, .70]) * s; c = c * np.array([*L, 1], np.float32)
            a = c[..., 3]; h, w = a.shape; m = max(2, int(size * .3)); sh = cv2.GaussianBlur(cv2.copyMakeBorder(a, m, m, m, m, cv2.BORDER_CONSTANT, value=0), (0, 0), max(.10 * size, .5)); z = np.zeros((*sh.shape, 4), np.float32); z[..., 3] = sh * (.30 + .34 * s); paste(img, z, sx - .13 * size, sy + .10 * size)
            g = c.copy(); r = np.random.default_rng(900 + i); nb = int(r.integers(1, 4))                # a few blades stand in front of it
            if size > 7:
                A = np.ones((h * 4, w * 4), np.float32)
                for _ in range(nb): x0 = r.uniform(.18, .82) * w * 4; y1 = r.uniform(.42, .75) * h * 4; cv2.line(A, (int(x0), h * 4), (int(x0 + r.uniform(-.16, .16) * w * 4), int(y1)), 0.25, max(1, int(round(.045 * size * 4))), cv2.LINE_AA)
                g *= cv2.resize(A, (w, h), interpolation=cv2.INTER_AREA)[..., None]
            paste(img, g, sx, sy)

    def shadows(self, n):
        """soft little shadows of what flies low over the grass: a cover for World.shade, or None"""
        t = n / 30
        if not 3.9 < t < 6.2: return None
        q = self.q; f = min(int(round(n)), len(self.PP) - 1); C = np.zeros((self.w.H, self.w.W), np.float32); any_ = False; k0 = camera.px_per_art(self.kind, t, self.s)
        for i in np.nonzero((self.UP <= t) & (q['kind'] != 9))[0]:
            x, d, z = self.PP[f, i]
            if z > .9: continue
            g = np.array([x - 1.5 * z, d + .18 * z, 0.]); sx, sy, _, _ = project(self.kind, t, g, self.s); r = (q['size'][i] * .5 + .10 * z) * F / d * k0
            if not (-20 < sx < self.w.W + 20 and -20 < sy < self.w.H + 20) or g[1] < 1.2: continue
            R = int(3 * r) + 2; X0_, Y0_ = int(sx) - R, int(sy) - R; a, b, c, e = max(X0_, 0), max(Y0_, 0), min(X0_ + 2 * R + 1, self.w.W), min(Y0_ + 2 * R + 1, self.w.H)
            if c <= a or e <= b: continue
            v = np.exp(-.5 * (((np.arange(a, c)[None] + .5 - sx) / r) ** 2 + ((np.arange(b, e)[:, None] + .5 - sy) / (.45 * r)) ** 2)) * .55 * (q['size'][i] * .5 / (q['size'][i] * .5 + .10 * z)) * (1 - z / .9); C[b:e, a:c] = np.maximum(C[b:e, a:c], v); any_ = True
        return C if any_ else None

    # ---- in the air --------------------------------------------------------------------------------------------------
    def alive(self, t): return (self.UP <= t) & (t < self.UP + self.q['life'])
    def draw(self, img, n, where):
        t = n / 30
        if not 3.9 < t < 8.75: return img
        q = self.q; f = min(int(round(n)), len(self.PP) - 1); H, W = img.shape[:2]; k0 = camera.px_per_art(self.kind, t, self.s); P, V = self.PP[f].astype(float), self.VV[f].astype(float); h = .5 / 30; sx, sy, X, Y = project(self.kind, t, P, self.s); ax, ay, _, _ = project(self.kind, t - h, P - V * h, self.s); bx, by, _, _ = project(self.kind, t + h, P + V * h, self.s); bx, by = bx - ax, by - ay; dd = dragon_depth(t) if t < 8 else 99.; u0 = self._focus(t); end = 1 - ss(8.05, 8.55, t)
        for i in np.nonzero(self.alive(t))[0]:
            d = P[i, 1]; fr = float(ss(dd + .14, dd - .14, d)); z = P[i, 2]
            wf = float(ss(4.9, 5.6, d)); wl = float(ss(1.55, 1.35, d)); mid = (1 - wf) * (1 - wl); w = dict(far=wf, lens=wl, front=fr * mid, behind=(1 - fr) * mid)[where]          # no layer is changed from one picture to the next
            if w <= 0: continue
            if not (-90 * self.s < sx[i] < W + 90 * self.s and -90 * self.s < sy[i] < H + 90 * self.s): continue
            age = t - self.UP[i]; o = w * end * float(ss(0, .09, age)) if q['state'][i] != 0 else w * end; o *= 1 - float(ss(.15, 1.1, t - self.DOWN[i])); coc = 13.5 * abs(1 / d - u0) * k0 / 2.1
            if q['kind'][i] == 9: self._mote(img, i, t, sx[i], sy[i], bx[i], by[i], d, z, coc, o, k0); continue
            size = q['size'][i] * F / d * k0
            if size < 1.6: o *= max(size / 1.6, 0); size = 1.6
            if o < .01: continue
            c = self.B.petal(q['kind'][i], self.TT[f, i], min(size, 150)); L = self._light(P[i], t, q['p'][i, 4]); c = c * np.array([*L, 1], np.float32); sg = .5 * coc; m = int(np.ceil(max(abs(bx[i]), abs(by[i])) * .25 + 2.6 * sg)) + 2; c = cv2.copyMakeBorder(c, m, m, m, m, cv2.BORDER_CONSTANT, value=0)
            if sg > .35: c = cv2.GaussianBlur(c, (0, 0), sg)
            c = self._streak(c, bx[i], by[i]); paste(img, c, sx[i], sy[i], o)
        return img

    @staticmethod
    def _streak(c, bx, by):
        lx, ly = bx * .5, by * .5; n = float(np.hypot(lx, ly))
        if n < .7: return c
        r = int(np.ceil(n / 2)) + 1; k = np.zeros((2 * r + 1, 2 * r + 1), np.float32); m = int(np.ceil(n * 3)) + 1; uu = np.linspace(-.5, .5, m); x, y = r + uu * lx, r + uu * ly; i, j = np.floor(x).astype(int), np.floor(y).astype(int); f, g = x - i, y - j; w = np.cos(np.pi * uu * .92)          # the shutter opens and closes softly
        for a, b, v in ((j, i, (1 - f) * (1 - g)), (j, i + 1, f * (1 - g)), (j + 1, i, (1 - f) * g), (j + 1, i + 1, f * g)): np.add.at(k, (a, b), v * w)
        return cv2.filter2D(c, -1, k / k.sum(), borderType=cv2.BORDER_CONSTANT)

    def _mote(self, img, i, t, x, y, bx, by, d, z, coc, o, k0):
        q = self.q; a = (t - self.UP[i]) / q['life'][i]; env = float(ss(0, .12, a) * (1 - ss(.55, 1, a))); tw = .55 + .45 * np.sin(q['om'][i] * t + q['p'][i, 0]) * np.sin(.61 * q['om'][i] * t + q['p'][i, 1]); r = (1.25 + 1.75 * q['size'][i] ** 2) * k0 / 2.1 * np.clip(3.4 / d, .55, 2.0); r = max(r, 1.15 * k0 / 2.1, .62); bx, by = .12 * bx, .12 * by; rb = np.sqrt(r * r + (.45 * coc) ** 2); lum = o * env * tw * (r / rb) ** 1.3 * (1.75 - 1.05 * float(ss(2.2, 3.4, z)))
        if lum < .012: return
        n = float(np.hypot(bx, by)) * .5; m = int(np.ceil(5.5 * rb + n / 2)) + 1; H, W = img.shape[:2]; cx, cy = int(np.floor(x)), int(np.floor(y)); x0, x1, y0, y1 = max(cx - m, 0), min(cx + m + 1, W), max(cy - m, 0), min(cy + m + 1, H)
        if x1 <= x0 or y1 <= y0: return
        dx, dy = np.arange(x0, x1)[None] + .5 - x, np.arange(y0, y1)[:, None] + .5 - y
        if n > .5: ux, uy = bx * .5 / n, by * .5 / n; l = dx * ux + dy * uy; c = np.clip(l, -n / 2, n / 2); d2 = (dx - c * ux) ** 2 + (dy - c * uy) ** 2; lum *= (2.0 * rb / (2.0 * rb + n)) ** .8
        else: d2 = dx ** 2 + dy ** 2
        d2 = d2 / (rb * rb); v = lum * (.80 * np.exp(-1.3 * d2) + .085 * np.exp(-d2 / 6.5)); img[y0:y1, x0:x1] += (v[..., None] * np.array([1.0, .74, .34])).astype(np.float32)
