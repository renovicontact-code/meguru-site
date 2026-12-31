"""The owner's dragon as a 3D figure, seen from behind.  Lengths from the art (1 art px of the 1351 px picture = 1.625 mm, wings spread = 2.2 m)."""
import numpy as np
from geo import *
from wing import Wing, K, SPREAD

SPAN = 2.20
NU = 32
K.update({
 'H_pink': [(0, (212,198,240)), (.35, (224,192,240)), (.70, (247,188,224)), (.92, (250,190,208)), (1, (249,208,202))],
 'H_mint': [(0, (194,208,238)), (.40, (200,226,222)), (.75, (230,236,212)), (1, (250,234,204))],
 'H_lilac': [(0, (194,178,236)), (.5, (212,190,242)), (1, (238,202,232))],
 'H_coral': [(0, (240,196,226)), (.45, (250,194,204)), (1, (252,218,198))],
 'H_yellow': [(0, (250,222,212)), (.45, (252,234,202)), (1, (252,224,176))],
 'H_blue': [(0, (208,196,242)), (.45, (190,210,243)), (.8, (200,226,228)), (1, (222,236,220))],
 'H_white': [(0, (238,220,230)), (.6, (245,231,238)), (1, (251,240,240))],
 # big tail feathers
 'S1': [(0, (214,190,240)), (.30, (188,204,246)), (.55, (182,230,222)), (.80, (236,238,196)), (1, (252,226,176))],
 'S2': [(0, (184,214,240)), (.30, (198,192,246)), (.58, (238,184,234)), (.82, (250,190,204)), (1, (252,216,190))],
 'S3': [(0, (246,196,220)), (.32, (250,204,196)), (.60, (252,230,184)), (.84, (222,238,204)), (1, (190,228,226))],
 'S4': [(0, (176,222,226)), (.35, (188,206,247)), (.65, (206,188,246)), (1, (240,190,232))],
 'S5': [(0, (208,190,244)), (.35, (244,186,226)), (.70, (251,200,196)), (1, (252,230,182))],
 'T_main': [(0, (246,214,206)), (.14, (206,204,241)), (.36, (208,194,240)), (.62, (243,192,232)), (.84, (249,196,220)), (1, (250,222,192))],
 'T_yel': [(0, (249,214,196)), (.35, (249,224,196)), (.7, (252,226,196)), (1, (250,210,186))],
 'T_pink': [(0, (206,200,240)), (.4, (228,192,240)), (.75, (248,188,224)), (1, (249,196,210))],
 'T_mint': [(0, (200,186,224)), (.25, (190,214,243)), (.6, (200,226,224)), (1, (222,226,198))],
 'T_lil': [(0, (218,178,226)), (.4, (232,214,248)), (.75, (208,204,246)), (1, (196,196,232))],
})
WHITE = lin((252, 241, 242)); WHITE2 = lin((250, 235, 240)); CREAM = lin((253, 236, 220)); CORAL = lin((244, 146, 138)); IVORY = lin((250, 238, 230))

def frame_from(T, zref):
    Z = norm(zref - np.sum(zref * T, -1, keepdims=True) * T); return np.cross(Z, T), Z      # X (right), Z (dorsal);  T points to the tail

class Tufts:
    """feathers standing on a surface; every one given by root, direction D and face normal N in some frame"""
    def __init__(self, r, frame, root, D, N, mirror, bend, sway=0., ph=None):
        self.r, self.frame, self.mirror = r, frame, np.asarray(mirror, bool); self.root = np.asarray(root, float); self.D = norm(np.asarray(D, float))
        N = np.asarray(N, float); self.N = norm(N - np.sum(N * self.D, -1, keepdims=True) * self.D); self.bend = np.broadcast_to(np.asarray(bend, float), (r.F,)).copy(); self.sway = sway
        self.ph = np.random.default_rng(r.F * 7 + 1).random(r.F) * 6.28 if ph is None else ph

class Dragon:
    def __init__(self, seed=11):
        rng = self.rng = np.random.default_rng(seed); self.wing = Wing(); self.t = []
        # ------------------------------------------------------------ torso rings (body frame): y, z centre, half width, half height
        q = np.array([(.150, -.070, .070, .070), (.100, -.078, .092, .088), (.040, -.098, .116, .110), (-.020, -.116, .130, .122), (-.110, -.134, .144, .138), (-.210, -.148, .158, .152),
                      (-.310, -.152, .163, .156), (-.400, -.142, .150, .142), (-.470, -.126, .124, .120), (-.530, -.114, .102, .102)])
        s = np.linspace(0, 1, 26); f = pchip(np.linspace(0, 1, len(q)), q); q = f(s); self.torso = q
        self.tail_len = 1.22; m = 50; self.ts = np.linspace(0, 1, m + 1)[1:]                      # tail rings
        self.tr = pchip([0, .12, .30, .55, .80, 1], [.103, .094, .085, .070, .049, .026])(self.ts)
        self.rx = np.concatenate([q[:, 2], self.tr]); self.rz = np.concatenate([q[:, 3], self.tr])
        self.nr = len(self.rx)
        # ------------------------------------------------------------ limbs as balls: (frame, centre, radii, rotation, relief, colour, scales round, rows)
        B = self.balls = []
        def b(fr, c, r, R=np.eye(3), rel=1.0, col=WHITE, nu=10, nv=5, gridv=18, gridu=28, mir=(1, -1), down=False):
            for m in mir:
                M = np.diag([m, 1, 1]); B.append(dict(fr=fr, c=np.array(c, float) * [m, 1, 1], r=np.array(r, float), R=M @ R @ M, rel=rel, col=col, nu=nu, nv=nv, g=ball(gridv, gridu) @ (np.array([[-1., 0, 0], [0, 0, 1], [0, 1, 0]]).T if down else np.eye(3)), m=m))
        b('hip', (.132, -.335, -.150), (.122, .165, .160), rx(rad(-14)), 1.0, WHITE, 12, 6, down=True)                                 # thighs
        b('hip', (.140, -.440, -.205), (.070, .095, .078), rx(rad(24)), .8, WHITE, 7, 3, down=True)                                    # shanks
        # feet: sole towards us, toes hanging
        F = self.footR = np.stack([np.array([1., 0, 0]), norm(np.array([0, -.90, .42])), norm(np.array([0, -.42, -.90]))], 1)                     # columns: right, sole normal, toe direction
        fc = np.array((.146, -.508, -.246)); self.fc = fc
        b('foot', fc, (.074, .050, .108), F, .35, WHITE2, 6, 3)
        for dx in (-.045, 0, .045): b('foot', fc + F @ np.array((dx, .004, .088 - abs(dx) * .30)), (.033, .042, .040), F, .0, WHITE2, 4, 2, 12, 16)
        b('foot', fc + F @ np.array((0, .041, -.006)), (.046, .016, .036), F, 0, CORAL, 4, 2, 12, 20)
        for dx in (-.045, 0, .045): b('foot', fc + F @ np.array((dx, .037, .078 - abs(dx) * .34)), (.0195, .014, .024), F, 0, CORAL, 4, 2, 10, 14)
        # arms, folded under the chest; soft paws, knuckles towards us
        A_ = norm(np.array((-.30, .62, -.42))); a2 = norm(np.cross(A_, (0, 0, 1.))); RA = np.stack([a2, A_, np.cross(a2, A_)], 1); b('body', (.112, .062, -.196), (.047, .088, .047), RA, .55, WHITE, 6, 4)
        P_ = norm(np.array((-.16, .90, -.18))); p2 = norm(np.cross(P_, (0, 0, 1.))); RP = np.stack([p2, P_, np.cross(p2, P_)], 1); pc = np.array((.078, .140, -.246)); b('body', pc, (.052, .062, .043), RP, .0, WHITE2, 5, 3, 14, 20)
        for dx in (-.031, 0, .031): b('body', pc + RP @ np.array((dx, .050 - abs(dx) * .35, -.004)), (.0205, .027, .026), RP, .0, WHITE2, 4, 2, 10, 14)
        # throat and jaw (only seen from below)
        b('body', (0, .165, -.108), (.082, .100, .078), np.eye(3), .35, CREAM, 8, 4, mir=(1,)); b('head', (0, .085, -.112), (.132, .150, .098), np.eye(3), .0, WHITE2, 8, 4, 18, 26, mir=(1,))
        # head
        b('head', (0, 0, 0), (.232, .205, .212), np.eye(3), .0, lin((230, 212, 242)), 16, 6, 24, 36, mir=(1,))
        b('head', (.135, .055, -.095), (.112, .125, .100), np.eye(3), .3, WHITE2, 9, 4, 16, 22)                             # cheeks
        # ------------------------------------------------------------ horns (head frame), crescent like the art
        h = np.array([(.150, .010, .120), (.172, .004, .172), (.220, -.012, .236), (.232, -.022, .300), (.200, -.022, .356), (.142, -.012, .388), (.078, .000, .386)])
        sp = spline(np.linspace(0, 1, len(h)), h); a = np.linspace(0, 1, 34); C = sp(a); T = norm(np.gradient(C, axis=0)); Z = norm(np.cross(T, np.tile([0, 1., 0], (len(a), 1)))); X = np.cross(Z, T)
        r = .061 * np.clip(1 - a, 0, 1) ** .72 * (1 + .035 * np.cos(np.clip(a * 1.35, 0, 1) * 5 * 2 * PI)) + .0015
        self.horn = loft(C, X, Z, r, r, 18); hc = np.tile(IVORY, (34 * 18, 1)); ring = np.repeat(np.exp(-((np.abs(((a * 1.35 * 5) % 1) - .5) - .0) / .10) ** 2) * (a < .76), 18)[:, None]
        self.horn_col = hc * (1 - .22 * ring) * np.repeat(lerp(1.0, .93, a), 18)[:, None]
        self.make_tufts(rng)

    # ------------------------------------------------------------------ hair, spine tufts, tail plume
    def make_tufts(self, rng):
        def group(frame, rows, prof=FLAME, grid=(18, 7), jitter=.06, mirror=True, soft=.8, hair=False):
            """rows: root, D, N, length, width, curl(deg), bend(rad), colour"""
            R = []; mir = []
            for q in rows:
                for m in ((False, True) if mirror else (False,)): R.append(q); mir.append(m)
            n = len(R); j = lambda k: 1 + k * rng.uniform(-1, 1, n)
            r = Ribbons(n, *grid, prof, np.array([q[3] for q in R]) * j(jitter), np.array([q[4] for q in R]) * .48 * j(jitter), np.array([q[4] for q in R]) * .52 * j(jitter),
                        rad(np.array([q[5] for q in R], float)) * j(.12), .12 if frame == 'head' else .20, [K[q[7]] for q in R], rng.integers(0, 2, n) + 4 if hair else rng.integers(0, 4, n))
            r.soft = soft
            self.t.append(Tufts(r, frame, [q[0] for q in R], [q[1] for q in R], [q[2] for q in R], mir, np.array([q[6] for q in R], float)))
        E = np.array((.232, .205, .212))
        def head(pa, ring, da, lift, L, W, curl, bend, col, inset=1.0):
            """pa: place round the head (deg from the top, + right), ring: 0 = middle of the back of the head .. 1 = outline (more = towards the face), da: pointing angle in the picture, lift: how far it stands off the head"""
            g = rad(90 * ring); u = np.array((np.sin(g) * np.sin(rad(pa)), -np.cos(g), np.sin(g) * np.cos(rad(pa)))); n = norm(u / E)
            d = np.array((np.sin(rad(da)), 0, np.cos(rad(da))))
            if ring < .95: d = norm(d - np.dot(d, n) * n * .92); D = norm(d + lift * n); return (E * u * inset + n * .004, D, n, L, W, curl, bend, col)
            D = norm(d * (1 - .25 * abs(np.dot(d, n))) + np.array((0, -lift, 0))); return (E * u * .90, D, norm(.30 * n + np.array((0, -1, .10))), L, W, curl, bend, col)      # outline: broad side towards us
        # outline of the head: the big coloured tufts of the art (right side; mirrored)
        hv = lambda n: 4 + rng.integers(0, 2, n)
        group('head', [head(42, 1.0, 30, .10, .215, .108, 58, .05, 'S1'), head(57, 1.04, 44, .10, .295, .128, 74, .04, 'S4'), head(75, 1.04, 66, .08, .290, .126, 70, .04, 'S2'),
                       head(94, 1.04, 88, .08, .280, .120, 62, .04, 'S2'), head(112, 1.02, 108, .08, .255, .112, 54, .05, 'S5'), head(130, 1.0, 130, .08, .235, .104, 44, .06, 'S3'),
                       head(150, .98, 152, .08, .225, .096, -40, .08, 'S4')], grid=(22, 7), soft=.62, hair=True)
        # mane over the whole back of the head: long tufts in rows from the nape up to the crown, every row lies on the one below, flowing down and outwards; the colours run in bands like a rainbow
        q = 0
        for z, n, L, W, lift, cols in ((-.80, 5, .360, .112, .08, ('S4', 'S1', 'S2', 'S1', 'S4')), (-.52, 7, .310, .108, .15, ('S5', 'S4', 'S1', 'S4', 'S1', 'S4', 'S5')), (-.24, 8, .310, .112, .18, ('S3', 'S5', 'S2', 'S4', 'S4', 'S2', 'S5', 'S3')),
                                       (.04, 8, .300, .112, .20, ('S5', 'S2', 'S5', 'S2', 'S2', 'S5', 'S2', 'S5')), (.30, 7, .285, .110, .22, ('S2', 'S4', 'S2', 'S4', 'S2', 'S4', 'S2')), (.54, 6, .270, .108, .23, ('S4', 'S1', 'S4', 'S4', 'S1', 'S4')),
                                       (.74, 6, .265, .112, .22, ('S1', 'S3', 'S1', 'S1', 'S3', 'S1')), (.88, 5, .245, .108, .20, ('S3', 'S5', 'S3', 'S5', 'S3')), (.97, 4, .215, .104, .18, ('S5', 'S3', 'S2', 'S5'))):
            half = np.sqrt(max(1 - z * z, .16)) * .95; xs = np.linspace(-half, half, n); rows = []
            for i, x in enumerate(xs):
                x = x + rng.uniform(-.05, .05); r = min(np.hypot(x, z), .995); ring = np.arcsin(r) * 2 / PI; pa = np.rad2deg(np.arctan2(x, z)); da = np.rad2deg(np.arctan2(x * 1.15, z - 1.75)) + rng.uniform(-9, 9)
                sg = 1 if x + .12 * np.sin(q * 2.1) > 0 else -1                                      # tips turn outwards
                rows.append(head(pa, ring, da, lift * rng.uniform(.8, 1.2), L * rng.uniform(.86, 1.14), W * rng.uniform(.88, 1.1), sg * rng.uniform(34, 62), rng.uniform(.0, .10), cols[i]))
            q += 1; group('head', rows, grid=(20, 7), soft=.55, mirror=False, hair=True)
        # quiff: a flame that leans over to the right, all tips turn clockwise
        group('head', [head(-34, 1.00, -40, .12, .210, .082, 40, .02, 'S5'), head(-20, 1.03, -22, .12, .265, .092, 46, .0, 'S3'), head(-6, 1.06, -6, .10, .300, .098, 50, .0, 'S5'), head(8, 1.05, 10, .10, .285, .096, 52, .0, 'S2'), head(22, 1.02, 27, .10, .240, .090, 50, .0, 'S4'),
                       head(-13, .95, -10, .18, .235, .090, 46, .05, 'S2'), head(2, .93, 8, .18, .240, .092, 48, .05, 'S1'), head(16, .94, 24, .18, .215, .086, 46, .05, 'S5')], grid=(22, 7), mirror=False, soft=.62, hair=True)
        group('head', [head(-14, .98, 188, .20, .200, .098, 40, .05, 'S5'), head(3, 1.0, 176, .20, .210, .100, -40, .05, 'S3'), head(17, .98, 166, .20, .200, .098, 44, .05, 'S1')], grid=(20, 7), mirror=False, soft=.55, hair=True)
        # white down over the shoulders, where the wings grow out of the back
        group('body', [((.045, .050, -.004), (.62, -.70, .10), (0, .1, 1), .150, .084, 18, .10, 'H_white'), ((.075, .010, -.006), (.80, -.52, .10), (0, .1, 1), .165, .088, 22, .10, 'W'), ((.040, -.040, .002), (.42, -.90, .10), (0, .1, 1), .165, .086, -14, .10, 'W2'),
                       ((.080, -.070, -.012), (.66, -.72, .08), (.2, .1, 1), .170, .088, 16, .10, 'H_white'), ((.050, -.130, .000), (.36, -.92, .08), (.1, .1, 1), .160, .084, -14, .10, 'W'), ((.092, -.160, -.022), (.52, -.84, .06), (.3, .1, 1), .165, .084, 12, .10, 'W2')], prof=LEAF, grid=(12, 7), soft=.45)
        r2 = np.random.default_rng(77); rows = []
        def surf(y, th):
            """point and outward normal on the torso; th = degrees from the belly line, + to the right"""
            q = np.array([np.interp(-y, -self.torso[:, 0], self.torso[:, k]) for k in (1, 2, 3)]); a = rad(th); return np.array((q[1] * np.sin(a), y, q[0] - q[2] * np.cos(a))), norm(np.array((np.sin(a) / q[1], 0, -np.cos(a) / q[2])))
        for th, ys, L, W, out, cols in ((104, np.linspace(.045, -.27, 7), .150, .082, .46, ('H_white', 'W', 'W2')), (84, np.linspace(.030, -.245, 7), .128, .074, .30, ('W', 'H_white', 'W2')), (66, np.linspace(.035, -.200, 6), .100, .062, .20, ('W2', 'W', 'H_white'))):
            for i, y in enumerate(ys):
                p, n = surf(y + r2.uniform(-.008, .008), th + r2.uniform(-4, 4)); sd = norm(np.array((n[2], 0, -n[0]))) * -1; D = norm(np.array((0, -1., 0)) + out * n * .55 + sd * r2.uniform(-.10, .28)); rows.append((p + n * .002, D, n, L * r2.uniform(.86, 1.14), W * r2.uniform(.9, 1.1), r2.uniform(-22, 26), r2.uniform(-.05, .16), cols[i % 3]))
        for th, y, L, W, c, cu in ((14, .128, .082, .056, 'H_white', 16), (38, .120, .098, .058, 'S4', 40), (60, .112, .118, .062, 'S5', 48), (28, .098, .066, .050, 'W', 18)):
            p, n = surf(y, th); rows.append((p + n * .004, norm(np.array((.22 * np.sin(rad(th)), -1, -.05))), n, L, W, cu, .06, c))
        keep = self.rng; self.rng = r2; rng_ = rng
        def group2(rows):
            R, mir = [], []
            for q in rows:
                for m in (False, True): R.append(q); mir.append(m)
            n = len(R); r = Ribbons(n, 12, 7, LEAF, np.array([q[3] for q in R]), np.array([q[4] for q in R]) * .48, np.array([q[4] for q in R]) * .52, rad(np.array([q[5] for q in R], float)), .24, [K[q[7]] for q in R], r2.integers(0, 4, n)); r.soft = .5; self.belly.append(Tufts(r, 'body', [q[0] for q in R], [q[1] for q in R], [q[2] for q in R], mir, np.array([q[6] for q in R], float)))
        self.belly = []; group2(rows); self.rng = keep
        # ------------------------------------------------------------ along the spine: station (ring index as a fraction of the whole spine), side angle, lift
        cyc = ['S1', 'S2', 'S3', 'S4', 'S5']; rows = []; st = []; az = []; li = []; sg = []
        xs = np.concatenate([np.linspace(.02, .30, 9), np.linspace(.335, .95, 17)])
        for i, x in enumerate(xs):
            L = np.interp(x, [0, .2, .4, .7, 1], [.225, .265, .345, .325, .260]) * rng.uniform(.88, 1.12); W = L * rng.uniform(.40, .47)
            rows.append((np.zeros(3), np.array([0, -1., 0]), np.array([0, 0, 1.]), L, W, rng.uniform(58, 92), rng.uniform(-.02, .10), cyc[i % 5])); st.append(x + rng.uniform(-.004, .004)); az.append(rng.uniform(2, 13)); sg.append(-1 if i % 2 else 1)
            li.append(rng.uniform(9, 24) * np.interp(x, [0, .3, .45, 1], [.8, .9, 1, .9]))
        m0 = len(self.t); group('spine', rows, grid=(22, 7), soft=.72, mirror=False, hair=True); g = self.t[m0]; g.station = np.array(st); g.az = rad(np.array(az)); g.lift = rad(np.array(li)); g.mirror = np.array(sg) < 0
        # ------------------------------------------------------------ plume at the end of the tail, a bunch of broad flame feathers like the art: (fan angle, depth, length, width, curl, bend, colour, start)
        P = [(-4, .030, .60, .225, 78, .06, 'T_main', .00), (12, .012, .56, .190, 84, .04, 'T_pink', -.02), (-24, .010, .50, .180, 66, .04, 'T_yel', -.02), (27, -.008, .47, .165, 88, .02, 'T_yel', -.05),
             (-42, -.010, .42, .160, 58, .02, 'T_mint', -.05), (41, -.022, .38, .140, 88, .00, 'T_lil', -.08), (4, -.030, .55, .190, 80, .00, 'T_mint', -.03), (-56, -.024, .33, .125, 50, .00, 'T_lil', -.09),
             (3, .046, .30, .130, 66, .10, 'S3', -.10), (-14, .044, .28, .120, 60, .10, 'S5', -.12), (20, .034, .27, .115, 72, .08, 'S2', -.13), (-29, .034, .26, .110, 54, .08, 'S4', -.13)]
        r = Ribbons(len(P), 24, 9, LONG, [q[2] for q in P], np.array([q[3] for q in P]) * .5, np.array([q[3] for q in P]) * .5, rad(np.array([q[4] for q in P], float)), .20, [K[q[6]] for q in P], np.arange(len(P)) % 4)
        z = np.zeros((len(P), 3)); t = Tufts(r, 'plume', z, z + [0, -1, 0], z + [0, 0, 1], [False] * len(P), [q[5] for q in P]); t.P = P; self.t.append(t); self.t += self.belly; self.make_marks()

    def make_marks(self, nu=74, nv=62):
        """coin, book, heart, star with their white petals: colours read from the picture, grid in (degrees round the body, y)"""
        import cv2; a = cv2.imread(__import__('os').environ['FILM'] + '/../../public/meguru/assets/illustrations/dragon-vitality-76-99.webp', cv2.IMREAD_UNCHANGED); c = a[498:616, 614:758, 2::-1]; h, w = c.shape[:2]; u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(0, 1, nv)); s = cv2.remap(cv2.GaussianBlur(c, (0, 0), .7), (u * (w - 1)).astype(np.float32), (v * (h - 1)).astype(np.float32), cv2.INTER_CUBIC); s = lin(np.clip(s, 0, 255).astype(float))
        r = np.hypot((u - .5) / .5, (v - .5) / .5); k = 1 - smooth(r, .74, .98); self.mk_u, self.mk_v, self.mk_k = u, v, k; self.mk_col = (CREAM * (1 - k[..., None]) + s * k[..., None]).reshape(-1, 3); self.mk_shape = (nv, nu)
    # ------------------------------------------------------------------ topology and colours
    def static(self):
        F, uv, col, base = [], [], [], 0
        for _ in range(2):
            for l in self.wing.layers:
                r = l['r']; F.append(r.faces(base)); uv.append(r.uv()); col.append(r.color()); base += r.F * r.ns * r.nw
        for t in self.t:
            r = t.r; F.append(r.faces(base)); uv.append(r.uv()); col.append(r.color()); base += r.F * r.ns * r.nw
        fe = dict(F=np.concatenate(F), uv=np.concatenate(uv), col=np.concatenate(col), nverts=base)
        # skin: torso + tail, belly plates, balls
        F, uv, col, rel, base = [], [], [], [], 0
        m = self.nr; F.append(self._tube_faces(m, NU + 1, 0)); u = np.arange(NU + 1) / NU
        L = np.concatenate([-self.torso[:, 0] + .15, .68 + self.ts * self.tail_len]); r = self.rx; dl = np.diff(L, prepend=L[0]); v = np.cumsum(dl / (2 * (2 * PI * r / 9) * .74))
        U = np.stack([np.broadcast_to(u[None] * 9, (m, NU + 1)), np.broadcast_to(v[:, None], (m, NU + 1))], -1); uv.append(U.reshape(-1, 2)); self.spine_v = v
        c = np.tile(WHITE, (m * (NU + 1), 1)); col.append(c); rel.append(np.full(m * (NU + 1), 1.0)); base += m * (NU + 1)
        nb = 9; F.append(self._tube_faces(m, nb, base)); vb = np.cumsum(dl / .150)
        uv.append(np.stack([np.broadcast_to(np.linspace(.04, .96, nb)[None], (m, nb)), np.broadcast_to(vb[:, None], (m, nb))], -1).reshape(-1, 2)); col.append(np.tile(CREAM, (m * nb, 1))); rel.append(np.full(m * nb, .9)); base += m * nb
        for b in self.balls:
            nv, nu = b['g'].shape[:2]; g = np.concatenate([b['g'], b['g'][:, :1]], 1); b['gg'] = g; F.append(self._tube_faces(nv, nu + 1, base))
            uv.append(np.stack([np.broadcast_to(np.linspace(0, b['nu'], nu + 1)[None], (nv, nu + 1)), np.broadcast_to(np.linspace(0, b['nv'], nv)[:, None], (nv, nu + 1))], -1).reshape(-1, 2))
            col.append(np.tile(b['col'], (nv * (nu + 1), 1))); rel.append(np.repeat(b['rel'] * smooth(np.sin(np.linspace(0, PI, nv)), .30, .72), nu + 1)); base += nv * (nu + 1)
        sk = dict(F=np.concatenate(F), uv=np.concatenate(uv), col=np.concatenate(col), relief=np.concatenate(rel), nverts=base)
        n = 34 * 18; nv, nu = self.mk_shape; g = self._tube_faces(nv, nu, 2 * n); F = np.concatenate([loft_faces(34, 18, 0), loft_faces(34, 18, n), g]); m = nv * nu; ho = dict(F=F, uv=np.zeros((2 * n + m, 2)), col=np.concatenate([np.tile(self.horn_col, (2, 1)), self.mk_col]), nverts=2 * n + m)
        return fe, sk, ho
    @staticmethod
    def _tube_faces(m, n, base):
        i = base + np.arange(m * n).reshape(m, n); return np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)

    # ------------------------------------------------------------------ pose -> vertices (world axes, origin = middle of the back between the wings)
    def build(self, st):
        """st: Rb body rotation, Rh head rotation, wr / wl wing poses, hip (rad), foot (rad, rad), tail_el / tail_az / tail_roll (functions of 0..1 along the tail, world angles), time, gust"""
        Rb, Rh, tm = st['Rb'], st['Rh'], st['time']; up = lambda P: P @ Rb.T
        # hips lag behind the chest
        piv = np.array((0, -.20, -.13)); hip = st['hip']
        def hb(P):
            P = np.asarray(P, float); w = smooth(-P[..., 1], .06, .40) * hip; q = P - piv; c, s = np.cos(w), np.sin(w)
            return np.stack([q[..., 0], c * q[..., 1] - s * q[..., 2], s * q[..., 1] + c * q[..., 2]], -1) + piv
        breath = st.get('breath', 0.0)
        # ---- spine
        q = self.torso; Ct = np.stack([0 * q[:, 0], q[:, 0], q[:, 1]], -1); Ct = up(hb(Ct))
        ts = self.ts; mid = np.concatenate([[0], ts]); mid = .5 * (mid[1:] + mid[:-1]); d = norm(st['tail'](mid)); d0 = norm(Ct[-1] - Ct[-2]); w = smooth(mid, 0, .22)[:, None]; d = norm(d0 * (1 - w) + d * w)
        Ctail = Ct[-1] + np.cumsum(d * (self.tail_len / len(ts)), 0); C = np.concatenate([Ct, Ctail]); T = norm(np.gradient(C, axis=0))
        zb = Rb @ np.array((0, 0, 1.)); zt = st.get('tail_up', np.array((0, 0, 1.))); wz = np.concatenate([np.zeros(len(Ct)), smooth(ts, 0, .8)])[:, None]; X, Z = frame_from(T, zb * (1 - wz) + zt * wz)
        nt = len(Ct); rxs = self.rx * (1 + breath * np.concatenate([np.ones(nt), 0 * ts])); rzs = self.rz
        body = loft(C, X, Z, rxs, rzs, NU); body = np.concatenate([body, body[:, :1]], 1)
        th = PI + np.linspace(-.62, .62, 9); k = np.interp(np.arange(self.nr), [0, 6, 24, self.nr - 8, self.nr - 1], [.6, 1, 1, .8, .5])
        bel = C[:, None] + ((rxs * 1.012)[:, None] * np.sin(PI + (th - PI)[None] * k[:, None]))[..., None] * X[:, None] + ((rzs * 1.012)[:, None] * np.cos(PI + (th - PI)[None] * k[:, None]))[..., None] * Z[:, None]
        skin = [body.reshape(-1, 3), bel.reshape(-1, 3)]
        # ---- balls
        hc = st.get('head_c', np.array((0, .265, .035))); Hc = up(hc); fa, fb = st['foot']
        for b in self.balls:
            br = b['r'] * (1 - st.get('tuck', 0.) * np.array((.20, -.10, .24))) if b['fr'] == 'hip' else b['r']; P = (b['gg'] * br) @ b['R'].T + b['c']            # stretched legs are slimmer
            if b['fr'] == 'head': P = P @ Rh.T + Hc
            elif b['fr'] in ('hip', 'foot'):
                a = fa if b['m'] > 0 else fb; pv = np.array((0, -.36, -.17)); wq = 1.0 if b['fr'] == 'foot' else .45; P = (P - pv) @ rx(a * wq).T + pv; tu = st.get('tuck', 0.)
                if tu > 0:                              # legs stretched back along the tail: the whole leg swings up at the hip, the foot turns on at the ankle (soles up)
                    if b['fr'] == 'foot': an = np.array((0, -.47, -.215)); P = (P - an) @ rx(-rad(34) * tu).T + an
                    hp = np.array((0, -.27, -.115)); P = (P - hp) @ rx(-rad(34) * tu).T + hp; far = smooth(-P[..., 1], .33, .60); P = P + far[..., None] * tu * np.array((-.030 * b['m'], -.055, .0))
                P = up(hb(P))
            else: P = up(P)
            skin.append(P.reshape(-1, 3))
        # ---- horns
        h = self.horn; hs = np.concatenate([h.reshape(-1, 3), (h * [-1, 1, 1]).reshape(-1, 3)]) @ Rh.T + Hc
        # ---- the marks: right half of the body = left half of the picture (she is seen from the front there)
        th = PI + rad(47) * (self.mk_u * 2 - 1); y = .030 - .160 * self.mk_v; ix = np.interp(-y, -self.torso[:, 0], np.arange(nt)); i0 = np.clip(ix.astype(int), 0, nt - 2); fr = (ix - i0)[..., None]; gg = lambda A: A[i0] * (1 - fr) + A[i0 + 1] * fr
        off = (.985 + .042 * self.mk_k)[..., None]; mk = gg(C) + off * (np.sin(th)[..., None] * gg(rxs[:, None]) * gg(X) + np.cos(th)[..., None] * gg(rzs[:, None]) * gg(Z)); hs = np.concatenate([hs, mk.reshape(-1, 3)])
        # ---- wings
        sh = np.array((.080, -.015, -.030)); WS = st.get('wing_scale', 1.075); fe = []
        for m, wp in ((1, st['wr']), (-1, st['wl'])):
            v, arm = self.wing.pose(wp, tm + (0 if m > 0 else .37))
            for P in v: fe.append(up((P * WS + sh) * [m, 1, 1]))
        # ---- tufts
        gust = st.get('gust', 1.0); drag = st.get('drag', 0.0)
        for t in self.t:
            r = t.r; fl = .5 * np.sin(tm * 7.3 + t.ph) + .35 * np.sin(tm * 11.9 + 2.3 * t.ph)
            if t.frame == 'head':
                mr = np.where(t.mirror, -1., 1.)[:, None] * [1, 0, 0] + [0, 1, 1]; B = np.cross(t.N, t.D)
                P = r.verts(t.root, t.D, B, t.N, t.bend + drag * .30 + .05 * gust * fl, side=.05 * gust * np.sin(tm * 6.1 + t.ph)); P = P.reshape(r.F, -1, 3) * mr[:, None]
                fe.append(P.reshape(-1, 3) @ Rh.T + Hc)
            elif t.frame == 'spine':
                x = t.station * (self.nr - 1); i = np.clip(x.astype(int), 0, self.nr - 2); f = (x - i)[:, None]; g = lambda A: A[i] * (1 - f) + A[i + 1] * f
                c, tt, xx, zz = g(C), norm(g(T)), norm(g(X)), norm(g(Z)); rr = g(np.stack([rxs, rzs], -1)); a = np.where(t.mirror, -1, 1) * t.az
                e = np.sin(a)[:, None] * xx + np.cos(a)[:, None] * zz; root = c + (np.sin(a) * rr[:, 0])[:, None] * xx * .96 + (np.cos(a) * rr[:, 1])[:, None] * zz * .96
                li = t.lift + .06 * gust * fl; sg = np.where(t.mirror, -1., 1.); up_ = .17 + drag * .5 + .05 * gust * fl
                D = norm(np.cos(li)[:, None] * tt + (np.sin(li) * sg)[:, None] * xx + up_[:, None] * zz); N = norm(zz + .30 * e); N = norm(N - np.sum(N * D, -1, keepdims=True) * D); B = np.cross(N, D)
                r2 = r.curl.copy(); r.curl = r2 * sg * -1; P = r.verts(root, D, B, N, t.bend + .10 * gust * fl, side=.05 * gust * fl); r.curl = r2; fe.append(P)
            elif t.frame == 'body':
                mr = np.where(t.mirror, -1., 1.)[:, None] * [1, 0, 0] + [0, 1, 1]; B = np.cross(t.N, t.D)
                P = r.verts(t.root, t.D, B, t.N, t.bend + drag * .25 + .04 * gust * fl); P = P.reshape(r.F, -1, 3) * mr[:, None]; fe.append(up(hb(P.reshape(-1, 3))))
            else:                                       # plume: a flat bunch whose face looks along plume_n
                c, tt = C[-1], T[-1]; Ps = t.P; pn = st.get('plume_n', None); nn = Z[-1] if pn is None else pn; nn = norm(nn - np.dot(nn, tt) * tt); bb = np.cross(nn, tt)
                pr = st.get('plume', 1.0); a = rad(np.array([q[0] for q in Ps], float)) * pr; dep = np.array([q[1] for q in Ps])[:, None]
                D = np.cos(a)[:, None] * tt + np.sin(a)[:, None] * bb + dep * 2.2 * nn; D = norm(D); N = np.tile(nn, (len(Ps), 1)) + .25 * np.sin(a)[:, None] * bb; N = norm(N - np.sum(N * D, -1, keepdims=True) * D); B = np.cross(N, D)
                root = c + tt * np.array([q[7] for q in Ps])[:, None] + dep * .55 * nn
                fe.append(r.verts(root, D, B, N, t.bend + st.get('plume_bend', 0.) + .05 * gust * fl, side=st.get('plume_side', 0.) + .03 * gust * fl))
        return np.concatenate(fe), np.concatenate(skin), hs

def rest(time=0.0):
    w = dict(SPREAD); f0 = lambda x: 0 * x
    return dict(Rb=np.eye(3), Rh=np.eye(3), wr=w, wl=dict(w), hip=0., foot=(0., 0.), tail=lambda x: np.stack([0 * x, -np.cos(rad(-6)) + 0 * x, np.sin(rad(-6)) + 0 * x], -1), time=time)
if __name__ == '__main__':
    d = Dragon(); fe, sk, ho = d.static(); a, b, c = d.build(rest())
    for n, s, v in (('feather', fe, a), ('skin', sk, b), ('horn', ho, c)): print(n, s['nverts'], v.shape, len(s['F']), v.min(0).round(2), v.max(0).round(2)); assert s['nverts'] == len(v) and s['F'].max() == len(v) - 1 and np.isfinite(v).all()
    print('feathers', 2 * d.wing.count + sum(t.r.F for t in d.t))
