"""The garden of the film, alive, seen by the camera of timeline.json.

    import sys; sys.path.insert(0, __import__('os').environ['FILM'] + '/world')
    from world import World, over, encode
    w = World('wide')                        # or 'tall';  World('wide', scale=.25) for small tests, threads=2 for two threads

The short way, a finished frame by its number n (0..449):

    img = w.compose(n, far=dragon_behind_the_leaves, near=dragon_or_feather_or_petals, shadows=[(505, 1182, 150, 26, .8)])
    u8  = encode(img, seed=n)                # sRGB with a fine dither, H x W x 3, RGB

The long way, step by step, t = n / 30:

    img = w.back(t)                          # float32 H x W x 3, linear light: sky, mountains, garden, house, pond, lawn with the gusts
    w.shadow(t, 505, 1182, 150, 26, .8, img) # soft contact shadow on the grass
    ... far dragon (from the moment timeline.json calls behind_leaves_from; see overlap.py) ...
    over(img, w.canopy(t))                   # the big tree: always composite it, back() does not contain it
    ... near actors ...
    over(img, w.front(t))                    # leaves and bushes close to the lens, dust in the light
    img = w.grade(img, t)                    # the evening look of the film, still linear; the fade to rgb(7,21,15) belongs to the composer
    u8  = encode(img, seed=n)

Everything is a pure function of t (seconds), any t in any order.  Coordinates are art px of the camera window (camera.py).
"""
import ctypes, hashlib, json, os, subprocess
import numpy as np, cv2
import camera

HERE = os.path.dirname(os.path.abspath(__file__)); ASSETS = os.path.join(HERE, 'assets')


# ---- the C core ------------------------------------------------------------------------------------------------------
def _core():
    src = os.path.join(HERE, 'core.c')                                      # one library per kind of processor, built when needed
    try: cpu = next(l for l in open('/proc/cpuinfo') if l.startswith('flags'))
    except Exception: cpu = ''
    so = os.path.join(HERE, 'libcore-%s.so' % hashlib.md5(cpu.encode()).hexdigest()[:8])
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src):
        tmp = so + '.%d.tmp' % os.getpid()
        subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', src, '-o', tmp, '-lm']); os.replace(tmp, so)
    return ctypes.CDLL(so)


_L = _core()
_f, _i = ctypes.c_float, ctypes.c_int


def _p(a): return a.ctypes.data_as(ctypes.c_void_p) if a is not None else None


def over(img, rgba, threads=1):
    """img (H x W x 3, linear) = rgba (premultiplied) over img; works in place and returns img"""
    assert img.dtype == np.float32 and rgba.dtype == np.float32 and img.flags.c_contiguous and rgba.flags.c_contiguous and img.shape[:2] == rgba.shape[:2]
    _L.over(_p(img), _p(rgba), ctypes.c_size_t(img.shape[0] * img.shape[1]), _i(threads)); return img


def encode(rgb, bits=8, seed=0, threads=1):
    """linear -> sRGB, uint8 or uint16, with a fine dither against banding"""
    rgb = np.ascontiguousarray(rgb, np.float32); H, W = rgb.shape[:2]; out = np.empty((H, W, 3), np.uint8 if bits == 8 else np.uint16)
    _L.encode(_p(rgb), _p(out), _i(W), _i(H), _i(bits), ctypes.c_uint(seed * 7919 + 13), _i(threads)); return out


def _ss(a, b, v): v = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1); return v * v * (3 - 2 * v)


def _lerp(a, b, k): return a + (b - a) * k


# ---- wind ------------------------------------------------------------------------------------------------------------
class _Wind:
    """One wind for everything.  All plants are damped springs that answer to it, each with its own pitch; the answers are
    worked out once for the whole film (120 steps per second) and looked up afterwards."""
    T0, T1, HZ = -4.0, 19.0, 120

    def __init__(s, leafsets):
        s.n = int((s.T1 - s.T0) * s.HZ); s.t = np.arange(s.n) / s.HZ + s.T0; s.f = np.fft.rfftfreq(s.n, 1 / s.HZ); s.rng = np.random.default_rng(2024)
        ev = camera.TIMELINE; soft = ev['front']['soft_beats']; hard = ev['front']['strong_beats']; back = ev['back']['beats']; tw = ev['back']['twinkle'][0]
        s.soft, s.hard = soft, hard
        # the breeze itself: quiet farewell, a last breath when the dragon has gone, then stillness
        s.level = s._keys([(-4, .55), (3, .55), (5, .62), (7.2, .55), (tw - .1, .60), (tw + .35, 1.0), (tw + 1.2, .85), (11.2, .58), (13.0, .36), (19, .33)], .30)
        s.breeze = s.level * (1 + .42 * s._noise(1, .33)[0] + .22 * s._noise(1, 1.1)[0])
        s.breeze = np.maximum(s.breeze, .05)
        # what the wings stir up: (time, strength, x, y, reach) in the crown
        s.push = [(hard[0] + .55, .55, 420, 330, 420), (hard[1] + .42, 1.05, 400, 260, 420), (5.28, 1.55, 330, 60, 300), (back[0] + .16, 1.25, 310, 90, 290), (back[1] + .45, .45, 310, 250, 330), (back[2] + .9, .16, 400, 380, 360)]
        s.sets = {}
        for name, v in leafsets.items(): s.sets[name] = s._leaves(*v)
        # branches at different heights, each one slow and heavy
        s.by = np.array([20., 110., 190., 270., 350., 430.]); f = np.array([.36, .43, .39, .47, .52, .58]); F = np.stack([s._crown(520, y) * (1 + .35 * n) for y, n in zip(s.by, s._noise(6, .8))]); s.bough = s._spring(F, f, .13)
        # near the ground: bushes, the little tree, grass, pond
        ground = lambda d, a: s.breeze + sum(a * k * s._pulse(b + d, .55) for b, k in [(x, .18) for x in soft] + [(hard[0], 1.0), (hard[1], 1.25)])
        s.bushL = s._spring((ground(.24, 1.7) * (1 + .4 * s._noise(1, 1.0)[0]))[None], np.array([.82]), .14)[0]; s.bushR = s._spring((ground(.22, 1.7) * (1 + .4 * s._noise(1, 1.0)[0]))[None], np.array([.95]), .14)[0]
        s.tree = s._spring((ground(.20, 2.0) * (1 + .5 * s._noise(1, 1.4)[0]))[None], np.array([1.25]), .10)[0]; s.set = s._spring((ground(.30, 1.5) * (1 + .4 * s._noise(1, 1.2)[0]))[None], np.array([.9]), .2)[0]
        s.pond = sum(k * s._pulse(b + .34, .9) for b, k in ((hard[0], 1.0), (hard[1], 1.2)))
        s.shake = s._spring((s._crown(560, 220))[None], np.array([.5]), .35)[0]

    def _keys(s, k, sig):
        v = np.interp(s.t, [a for a, _ in k], [b for _, b in k]); g = np.exp(-.5 * (np.arange(-4 * sig, 4 * sig + 1e-9, 1 / s.HZ) / sig) ** 2); g /= g.sum(); m = len(g) // 2
        return np.convolve(np.pad(v, m, 'edge'), g, 'valid')[:s.n]

    def _noise(s, n, cut):
        w = np.fft.rfft(s.rng.standard_normal((n, s.n)).astype(np.float32), axis=1) / np.sqrt(1 + (s.f / cut) ** 6); w[:, 0] = 0; v = np.fft.irfft(w, s.n, axis=1); return v / v.std(1, keepdims=True)

    def _pulse(s, t0, decay): d = s.t - t0; return np.where(d > 0, (1 - np.exp(-np.maximum(d, 0) / .07)) * np.exp(-np.maximum(d, 0) / decay), 0) * 1.35

    def _crown(s, x, y): return np.interp(s.t - (x - 500) / 270., s.t, s.breeze) + sum(a * s._pulse(t + np.hypot(x - px, y - py) / 900., .42) * np.exp(-.5 * ((x - px) ** 2 + (y - py) ** 2) / r ** 2) for t, a, px, py, r in s.push)

    def _spring(s, F, f, z):
        f = np.asarray(f, float)[:, None]; w = 2 * np.pi * f; q = 2 * np.pi * s.f[None]; H = w * w / (w * w - q * q + 2j * np.asarray(z).reshape(-1, 1) * w * q); return np.fft.irfft(np.fft.rfft(F, axis=1) * H, s.n, axis=1).astype(np.float32)

    def _leaves(s, tab, amp, carry, pace):
        """tab: centre, pivot, size, area, leafness, yellow -> tables of the answers.
        Twigs bend as a smooth field that carries wood and leaves alike (nothing can tear); every leaf adds a small flutter of its own.
        carry(x, y): how far the twigs give way there, 0 at the trunk, 1 at the tips;  pace: near, large leaves move more slowly"""
        n = len(tab); c = tab[:, :2].astype(float); rng = np.random.default_rng(n)
        # twigs: groups of neighbouring leaves
        k = max(4, int(round(n / 27))); w = tab[:, 6] > .5; pts = c[w]; ce = [pts[0]]
        for _ in range(k - 1): d = np.min([((pts - q) ** 2).sum(1) for q in ce], 0); ce.append(pts[d.argmax()])
        ce = np.array(ce)
        for _ in range(6): a = ((pts[:, None] - ce[None]) ** 2).sum(2).argmin(1); ce = np.array([pts[a == j].mean(0) if (a == j).any() else ce[j] for j in range(k)])
        sg = np.sqrt(np.sort(((ce[:, None] - ce[None]) ** 2).sum(2), 1)[:, 1]).mean() * .62; up = (tab[:, 2:4] - tab[:, :2]); up = up[w].mean(0); up /= np.hypot(*up); piv = ce + up * sg * 1.1
        # the field on a coarse grid: displacement = basis x angles of the twigs
        gs = 8.; x0, y0 = pts.min(0) - 48; x1, y1 = pts.max(0) + 48; gx = np.arange(x0, x1 + gs, gs); gy = np.arange(y0, y1 + gs, gs); GX, GY = np.meshgrid(gx, gy); d2 = (GX[..., None] - ce[:, 0]) ** 2 + (GY[..., None] - ce[:, 1]) ** 2
        W = np.exp(-.5 * (d2 - d2.min(-1, keepdims=True)) / sg ** 2); W /= W.sum(-1, keepdims=True); W *= carry(GX, GY)[..., None]
        Fc = np.stack([s._crown(*q) for q in ce]) * (1 + .55 * s._noise(k, 1.6)); X = s._spring(Fc, rng.uniform(.6, 1.5, k) * (.55 + .45 * pace), rng.uniform(.13, .22, k)) - .58
        Fl = np.stack([s._crown(*q) for q in c]) * (1 + .95 * s._noise(n, 3.6 * pace)); size = np.clip(tab[:, 4] / 6.5, .5, 2.2); Y = s._spring(Fl, np.clip(rng.uniform(1.5, 3.0, n) / size ** .5, .8, 3.3) * pace, rng.uniform(.10, .22, n)) - .58
        # neither the light on a leaf nor its flutter may click: first limited, then smoothed, so that the change per frame has a firm upper bound
        slow = lambda v, sec: np.fft.irfft(np.fft.rfft(v, axis=1) * np.exp(-.5 * (2 * np.pi * s.f * sec) ** 2), s.n, axis=1)
        Z = 1.25 * slow(1.5 * np.tanh(Y / 1.2) + .55 * np.clip(s.level, .3, 1) * s._noise(n, .8 * pace), .135 / pace)
        leaf = tab[:, 6].astype(float); Y = 1.2 * slow(1.5 * np.tanh(Y / 1.5), .062 / pace); reach = np.maximum(tab[:, 8], 3.).astype(float)          # reach: how far the leaf extends from its stem
        return dict(n=n, piv=tab[:, 2:4].astype(np.float32), X=X.astype(np.float32), Y=Y.astype(np.float32), Z=Z.astype(np.float32), grid=(x0, y0, gs), Bx=(-(GY[..., None] - piv[:, 1]) * W).astype(np.float32), By=((GX[..., None] - piv[:, 0]) * W).astype(np.float32),
                    own=np.minimum(.50 * amp * leaf * rng.uniform(.6, 1.3, n) / reach, .10).astype(np.float32), reach=reach.astype(np.float32), light=(leaf * (.085 + .13 * tab[:, 7]) * rng.uniform(.6, 1.3, n)).astype(np.float32), twig=np.radians(1.35) * amp, slip=(.22 * amp * leaf).astype(np.float32), ph=rng.uniform(0, 6.28, n))

    def twigs(s, name, t, x, y):
        """how far the twigs carry the painted points x, y (art px) at time t"""
        o = s.sets[name]; th = (-s.at(o['X'], t) * o['twig']).astype(np.float32); x0, y0, gs = o['grid']; mx, my = ((x - x0) / gs).astype(np.float32), ((y - y0) / gs).astype(np.float32); r = lambda B: cv2.remap(B @ th, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); return r(o['Bx']), r(o['By'])

    def _ix(s, t): f = np.clip((t - s.T0) * s.HZ, 0, s.n - 2); i = int(f); return i, float(f - i)

    def at(s, tab, t): i, a = s._ix(t); return tab[..., i] * (1 - a) + tab[..., i + 1] * a

    def leaves(s, name, t, box, ppa):
        """the flutter of the single leaves: 8 numbers per leaf for the C core (texture px)"""
        o = s.sets[name]; Y = s.at(o['Y'], t); Yl = s.at(o['Y'], t - .06); q = np.empty((o['n'], 8), np.float32)
        a = -o['own'] * Y; q[:, 0] = (o['piv'][:, 0] - box[0]) * ppa - .5; q[:, 1] = (o['piv'][:, 1] - box[1]) * ppa - .5; q[:, 2] = np.cos(a) - 1; q[:, 3] = np.sin(a)
        q[:, 4] = o['slip'] * Y * ppa; q[:, 5] = o['slip'] * .5 * Yl * ppa
        q[:, 6] = o['light'] * (s.at(o['Z'], t - .04) + .30 * np.sin(.7 * t + o['ph'])); q[:, 7] = o['reach'] * ppa; return q


# ---- one picture layer -----------------------------------------------------------------------------------------------
class _Layer:
    def __init__(s, name, info, mip):
        s.box = info['box']; s.ppa = info['ppa']; s.tex = np.load(os.path.join(ASSETS, name + '.npy'), mmap_mode='r'); s.occ = np.ascontiguousarray(np.load(os.path.join(ASSETS, name + '_occ.npy'))); s.os = 64
        for _ in range(mip):                                   # small test renders read a smaller version, otherwise they would flicker
            h, w = s.tex.shape[:2]; s.tex = cv2.resize(np.asarray(s.tex[:h // 2 * 2, :w // 2 * 2]).astype(np.float32), (w // 2, h // 2), interpolation=cv2.INTER_AREA).astype(np.float16); s.ppa = s.ppa / 2
            a = s.tex[..., 3] > .002; h, w = a.shape; n = 64; o = np.zeros(((h + n - 1) // n * n, (w + n - 1) // n * n), np.uint8); o[:h, :w] = a; s.occ = np.ascontiguousarray(cv2.dilate(o.reshape(o.shape[0] // n, n, o.shape[1] // n, n).max((1, 3)), np.ones((3, 3), np.uint8)))
        s.h, s.w = s.tex.shape[:2]


class World:
    LATE = (9.0, 13.0)

    def __init__(self, kind, scale=1.0, threads=1):
        assert kind in camera.SIZE; self.kind, self.scale, self.nt = kind, float(scale), int(threads); self.W, self.H = camera.size(kind, scale); self.k_art = camera.px_per_art(kind, 0, scale)
        info = json.load(open(os.path.join(ASSETS, 'info.json'))); mip = 0
        while 3.0 / 2 ** (mip + 1) >= self.k_art * 1.05 and mip < 3: mip += 1
        L = lambda n, m=mip: _Layer(n, info[n], m); fm = max(0, mip - 1)
        self.sky, self.land, self.set, self.tree, self.can = L('sky', fm), L('land'), L('set'), L('tree'), L('canopy'); self.fr = {n: L('front_' + n, fm) for n in ('ul', 'ur', 'bushL', 'bushR')}
        self.skybase = np.load(os.path.join(ASSETS, 'sky_base.npy'))
        m = np.load(os.path.join(ASSETS, 'maps.npy'), mmap_mode='r'); self.m = {n: np.ascontiguousarray(m[i], np.float32) for i, n in enumerate(info['maps']['names'])}; self.S = 1.5
        ll = np.load(os.path.join(ASSETS, 'land_leaf.npy'), mmap_mode='r'); self.ll = [np.ascontiguousarray(ll[i], np.float32) for i in range(3)]
        q = lambda n: np.load(os.path.join(ASSETS, n)); self.lab = {'can': np.ascontiguousarray(q('canopy_lab.npy')), 'ul': np.ascontiguousarray(q('front_ul_lab.npy')), 'ur': np.ascontiguousarray(q('front_ur_lab.npy'))}
        trunk = lambda y: np.interp(y, [0, 190, 370, 455, 505], [828., 868, 912, 938, 950]); self.wind = _Wind({'can': (q('canopy_leaves.npy'), 1.0, lambda x, y: _ss(0, 250, trunk(y) - x) ** 1.15 * _ss(515, 455, y), 1.0),
                           'ul': (q('front_ul_leaves.npy'), .85, lambda x, y: _ss(-20, 130, x), .55), 'ur': (q('front_ur_leaves.npy'), .8, lambda x, y: _ss(660, 520, x), .5)})
        self._uland(); self._place(); self._motes(); self._buf = {}; self._nowkey = None

    # ---- light and time ----------------------------------------------------------------------------------------------
    def late(self, t): return float(_ss(*self.LATE, t))

    def glow(self, t):
        """the light above the mountains into which the dragon flies"""
        return float(np.interp(t, [4.8, 6.4, 8.3, 9.1, 10.4, 12.0], [0, .55, 1.0, 1.0, .72, .55]))

    # ---- camera helpers ----------------------------------------------------------------------------------------------
    def _nodes(self, t, m, gs=8):
        gw = (self.W + gs - 1) // gs + 1; gh = (self.H + 2 * m + gs - 1) // gs + 1; X, Y = camera.to_art(self.kind, t, np.arange(gw) * gs + .5, np.arange(gh) * gs + .5 - m, self.scale); return np.broadcast_to(X[None], (gh, gw)), np.broadcast_to(Y[:, None], (gh, gw))

    def _tilt(self, t, u):
        """vertical speed (px per frame) of a layer at inverse distance u in the middle of the picture"""
        cx, cy, w, h = camera.window(self.kind, t); x, y = camera.painted(t, cx, cy, u); d = 1 / 60.; a = camera.to_screen(self.kind, t + d, *camera.seen(t + d, x, y, u), self.scale); b = camera.to_screen(self.kind, t - d, *camera.seen(t - d, x, y, u), self.scale); return float(a[1] - b[1])

    def _smear(self, t, u):
        """length of the motion blur of a layer (px) and the extra rows it needs above and below"""
        ln = abs(self._tilt(t, u)) * camera.SHUTTER * 1.45; return ln, (int(np.ceil((ln - 1) / 2)) + 1 if ln > .9 else 0)

    def place(self, t, x, y, u=None):
        """where a painted point (art px) is on the screen; u = 1/distance, default: a point on the lawn.  Returns x, y in output px"""
        u = camera.ground_u(y) if u is None else u; return camera.to_screen(self.kind, t, *camera.seen(t, x, y, u), self.scale)

    @staticmethod
    def _uset(y): return np.where(y >= 893, (y - 700) / 1656., np.interp(y, [560, 620, 683, 730, 893], [.099, .100, .125, .1163, .1163]))

    def _uland(self):
        yy, xx = np.mgrid[270:912:4, -8:1036:4].astype(float); u = np.interp(yy, [280, 640, 700, 745, 800, 850, 900], [.05, .05, .055, .065, .085, .108, .1163]); u = np.where((xx < 260) & (yy < 640), .07, u); u = np.where(xx > 790, np.interp(yy, [470, 600, 700, 800, 850, 900], [.045, .055, .07, .10, .112, .1163]), u); u = np.where((xx > 418) & (xx < 792) & (yy < 640), .0005, u)
        self.uland = cv2.GaussianBlur(u.astype(np.float32), (0, 0), sigmaX=7, sigmaY=6)

    def _back_xy(self, t, X, Y, kind):
        """window coordinates -> painted coordinates of the ground/house ('set') or of the land behind ('land')"""
        x, y = X, Y
        for _ in range(4):
            if kind == 'set': u = self._uset(y)
            else: u = cv2.remap(self.uland, ((x + 8) / 4).astype(np.float32), ((y - 270) / 4).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            x, y = camera.painted(t, X, Y, u)
        return x, y

    # ---- drawing -----------------------------------------------------------------------------------------------------
    def _new(self, name, m):
        k = (name, m)
        if k not in self._buf:
            for q in [q for q in self._buf if q[0] == name]: del self._buf[q]
            self._buf[k] = np.zeros((self.H + 2 * m, self.W, 4), np.float32)
        else: self._buf[k][:] = 0
        return self._buf[k]

    def _draw(self, L, x, y, out, mul=None, add=None, F=None, fscale=1.0, forg=(0., 0.), sgn=0, sharp=-.55, gs=8, zoom=1.0):
        """x, y: painted art px of every node.  F: field with fscale nodes per art px, first node centre at painted forg"""
        gh, gw = x.shape; G = np.empty((gh, gw, 8), np.float32); G[..., 3] = (x - L.box[0]) * L.ppa - .5; G[..., 7] = (y - L.box[1]) * L.ppa - .5; G[..., :3] = 1 if mul is None else mul; G[..., 4:7] = 0 if add is None else add
        ratio = abs(float(x[gh // 2, -1] - x[gh // 2, 0])) / ((gw - 1) * gs) * L.ppa; H, W = out.shape[:2]
        if F is None: a = (None, 0, 0, _f(0), _f(0), _f(0))
        else:
            fs = fscale / L.ppa; a = (_p(F), _i(F.shape[1]), _i(F.shape[0]), _f(fs), _f(.5 * fs + (L.box[0] - forg[0]) * fscale), _f(.5 * fs + (L.box[1] - forg[1]) * fscale))
        _L.sample_layer(_p(L.tex), _i(L.w), _i(L.h), _p(L.occ), _i(L.occ.shape[1]), _i(L.occ.shape[0]), _i(L.os), _p(G), _i(gw), _i(gh), _i(gs), *a, _f(ratio), _f(sharp), _i(1), _i(sgn), _p(out), _i(W), _i(H), _i(self.nt))

    def _blur(self, buf, m, length):
        if m == 0: return buf
        out = np.empty((self.H, self.W, 4), np.float32); _L.vblur(_p(buf), _p(out), _i(self.W), _i(self.H), _i(m), _f(length), _i(self.nt)); return out

    @staticmethod
    def _span(x, y, x0, y0, s, w, h, mg=14):
        a = max(0, int((x.min() - x0) * s) - mg); b = min(w, int((x.max() - x0) * s) + mg + 2); c = max(0, int((y.min() - y0) * s) - mg); d = min(h, int((y.max() - y0) * s) + mg + 2); return a, c, b, d

    # ---- sunlight on the lawn ----------------------------------------------------------------------------------------
    def _now(self, t, r):
        """0..1 sunlight on the ground at time t for the map region r = (x0, y0, x1, y1)"""
        key = (round(t, 5), r)
        if self._nowkey == key: return self._nowmap
        x0, y0, x1, y1 = r; w, h = x1 - x0, y1 - y0; st = 16; gx = (np.arange(w // st + 2) * st + x0) / self.S; gy = (np.arange(h // st + 2) * st + y0) / self.S + 600; X, Y = np.meshgrid(gx, gy); s = np.clip((Y - 700) / 482., .3, 1.8)
        U = (X - 512) / s; V = 482 * np.log(s); a = 4.2 * (.55 + .9 * float(np.clip(self.wind.at(self.wind.shake, t - .12), 0, 2.6))) * (1 - .45 * self.late(t)); f = lambda *k: np.sin(k[0] * U + k[1] * V + k[2] * t + k[3])
        dx = a * s * (f(.021, .017, 1.05, 0) * f(-.013, .022, -.62, 1) + .55 * f(.047, -.031, 1.9, 2) * f(.011, .05, .8, .4)); dy = .42 * a * s * (f(.017, -.026, .9, 3) + .5 * f(.052, .024, -1.6, 1.3)); br = 1 + .11 * f(.019, .012, .7, 1.1) * f(.007, -.02, -.45, .3) + .05 * f(.06, .03, 2.1, 2.2)
        up = lambda v: cv2.resize(v.astype(np.float32), ((w // st + 2) * st, (h // st + 2) * st), interpolation=cv2.INTER_CUBIC)[st // 2:st // 2 + h, st // 2:st // 2 + w] if False else cv2.warpAffine(v.astype(np.float32), np.float32([[1 / st, 0, 0], [0, 1 / st, 0]]), (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
        dx, dy, br = up(dx), up(dy), up(br); xx = np.arange(x0, x1, dtype=np.float32)[None] + dx * self.S; yy = np.arange(y0, y1, dtype=np.float32)[:, None] + dy * self.S; k = self.late(t); o = 0
        if k < 1: o = cv2.remap(self.m['M'], xx, yy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) * (1 - k)
        if k > 0: o = o + cv2.remap(self.m['late'], xx, yy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) * k
        self._nowkey, self._nowmap = key, np.ascontiguousarray((o * br).clip(0, 1.2), np.float32); return self._nowmap

    # ---- grass and wing beats ----------------------------------------------------------------------------------------
    def gust(self, t):
        """the rings of wind that run over the lawn at time t: rows of [start, strength, x, z (metres), spread, turn]"""
        gx, gy = camera.TIMELINE['front']['ground']; z = 1656. / (gy - 700); x = (gx - 512) * z / 720; q = [(b + .10, .20, x, z, .40, 0) for b in self.wind.soft] + [(b + .06, a, x, z, .235, 0) for b, a in zip(self.wind.hard, (1.0, 1.2))]
        return np.array([r for r in q if -.1 < t - r[0] < 3.2], np.float32).reshape(-1, 6)

    def gust_at(self, t, x, y):
        """for petals and light: (direction x, direction y, strength 0..1, seconds since the front passed) at a point of the lawn (art px)"""
        z = 1656. / np.maximum(np.asarray(y, float) - 700, 30); X = (np.asarray(x, float) - 512) * z / 720; bx, by, s, ago = np.zeros_like(z), np.zeros_like(z), np.zeros_like(z), np.full_like(z, 99.)
        for q in self.gust(t):
            dx, dz = X - q[2], z - q[3]; r = np.hypot(dx, dz) + 1e-4; tl = t - q[0] - q[4] * r ** 1.5; e = q[1] * np.exp(-r * .27) * _ss(-.06, .06, tl) * np.exp(-np.maximum(tl, 0) * 2.6); bx += e * dx / r; by += -e * dz / r * .45; s = np.maximum(s, e); ago = np.where(tl > -.05, np.minimum(ago, np.maximum(tl, 0)), ago)
        n = np.hypot(bx, by) + 1e-6; return bx / n, by / n, np.clip(s, 0, 1), ago

    # ---- everything behind the actors --------------------------------------------------------------------------------
    def back(self, t):
        t = float(t); ln, m = self._smear(t, .10); buf = self._new('back', m); X, Y = self._nodes(t, m); W = self.wind; k = self.late(t); gl = self.glow(t); yb, yt = float(Y.max()), float(Y.min())
        if yb > 846:                                                       # the little tree in the planter
            x, y = camera.painted(t, X, Y, .1546); h = np.clip((956 - y) / 95., 0, 1.1); a = float(W.at(W.tree, t)) - .58; b = float(W.at(W.tree, t - .16)) - .58; x = x - 3.1 * a * h ** 1.6 - (.55 * np.sin(2.6 * t + x * .10) + .4 * np.sin(4.3 * t + y * .13 + 1)) * h ** 2 * .8; y = y - (.9 * b * h * h + 1.1 * a * h * h * (x - 695) / 45.)
            self._draw(self.tree, x, y, buf, mul=1 + .10 * a * h[..., None])
        if yb > 598:
            x, y = self._back_xy(t, X, Y, 'set'); r = self._span(x, y, 0, 600, self.S, 1536, 1404); x0, y0, x1, y1 = r
            if y1 - y0 > 2:
                if 'F' not in self._buf: self._buf['F'] = np.zeros((1404, 1536, 8), np.float32)
                F = self._buf['F']; Q = self.gust(t) if yb > 905 else np.zeros((0, 6), np.float32); now = self._now(t, r); full = self._buf.setdefault('N', np.zeros((1404, 1536), np.float32)); full[y0:y1, x0:x1] = now
                bs = float(W.at(W.set, t)) - .58; P = np.array([t, .35 + .85 * float(W.at(W.level, t)), self.S, 600, self.set.ppa, 11.5, 5.2, 3.2, 1.9 * bs, .5 * bs, len(Q), float(W.at(W.pond, t)), k, .95 + .25 * k], np.float32); M = self.m
                _L.field_set(*[_p(M[n]) for n in ('grass', 'M')], _p(full), *[_p(M[n]) for n in ('hp', 'r1', 'r2', 'bl', 'flex', 'dap', 'pond', 'gl')], _i(1536), _i(1404), _p(P), _p(Q) if len(Q) else None, _i(x0), _i(y0), _i(x1), _i(y1), _p(F), _i(self.nt))
                self._draw(self.set, x, y, buf, F=F, fscale=self.S, forg=(.5 / self.S, 600 + .5 / self.S))
        if yt < 905:
            x, y = self._back_xy(t, X, Y, 'land'); r = self._span(x, y, 0, 280, 1.5, 1536, 930); x0, y0, x1, y1 = r
            if y1 - y0 > 2 and x1 - x0 > 2:
                if 'FL' not in self._buf: self._buf['FL'] = np.zeros((930, 1536, 8), np.float32); self._buf['FL'][..., :3] = 1
                F = self._buf['FL']; P = np.array([t, .3 + .8 * float(W.at(W.level, t)) + .3 * float(np.clip(W.at(W.shake, t), 0, 2)), .42 * self.land.ppa, .11], np.float32); _L.field_far(*[_p(v) for v in self.ll], _i(1536), _i(930), _p(P), _i(x0), _i(y0), _i(x1), _i(y1), _p(F), _i(self.nt))
                # haze: the farther, the more of the evening air lies in between; the glow spills over the ridge
                far = _ss(.045, .004, cv2.remap(self.uland, ((x + 8) / 4).astype(np.float32), ((y - 270) / 4).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)); d = np.hypot((X - 607), (Y - 545) * 1.3); g = gl * (.20 * np.exp(-d * d / 2 / 60 ** 2) + .09 * np.exp(-d * d / 2 / 150 ** 2)); hz = .05 * far * _ss(690, 540, y)
                self._draw(self.land, x, y, buf, mul=(1 - hz)[..., None] * np.array([1, 1 - .05 * k, 1 - .12 * k]), add=(g[..., None] * np.array([1.0, .66, .36]) + hz[..., None] * np.array([.80, .62, .60])), F=F, fscale=1.5, forg=(.5 / 1.5, 280 + .5 / 1.5))
        if yt < 632: self._sky(t, X, Y, buf, k, gl)
        out = self._blur(buf, m, ln); rgb = np.empty((self.H, self.W, 3), np.float32); _L.rgb_of(_p(out), _p(rgb), ctypes.c_size_t(self.H * self.W), _i(self.nt)); return rgb

    def _sky(self, t, X, Y, buf, k, gl):
        x, y = camera.painted(t, X, Y, 0.0); b = cv2.remap(self.skybase, ((x + 80) * .5 - .5).astype(np.float32), ((y + 60) * .5 - .5).astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        # evening: a softer, warmer, paler blue on top, and a golden haze that rises from the horizon
        lo = np.clip(y / 620., 0, 1)[..., None]; L = b @ np.array([.2126, .7152, .0722]); s = .60 + .26 * lo; b = (L[..., None] + (b - L[..., None]) * s) * (np.array([1.23, 1.13, 1.045]) * (1 - lo) + np.array([1.05, .985, .93]) * lo)
        b = b + (np.exp(-np.clip(600 - y, 0, None) / 150.) * .085)[..., None] * np.array([1.0, .66, .34]); b = b * (1 + k * ((np.array([.90, .82, .82]) * (1 - lo) + np.array([1.05, .85, .70]) * lo) - 1)); q = (x - 607) ** 2 + ((y - 540) * 1.32) ** 2
        b = b + gl * (np.exp(-q / 2 / 32 ** 2) * .42 + np.exp(-q / 2 / 95 ** 2) * .27 + np.exp(-q / 2 / 250 ** 2) * .13)[..., None] * np.array([1.0, .69, .33])
        if 'FS' not in self._buf: self._buf['FS'] = np.zeros((90, 150, 8), np.float32); self._buf['FS'][..., :3] = 1
        F = self._buf['FS']; gx = np.arange(150)[None] * 8. - 80; gy = np.arange(90)[:, None] * 8. - 60; p = self.sky.ppa; s = lambda a, c, w, f: np.sin(a * gx + c * gy + w * t + f)        # clouds breathe a little while they drift
        F[..., 3] = p * (1.5 * s(.021, .034, .23, 0) + .8 * s(.055, -.041, -.31, 2) + .4 * s(.11, .09, .47, 1)); F[..., 7] = p * (1.0 * s(.027, -.022, .19, 1) + .6 * s(-.049, .06, .29, 3)); li = 1 + .05 * s(.013, .017, .21, 4); F[..., 0] = F[..., 1] = F[..., 2] = li
        self._draw(self.sky, x - 7.5 * np.clip(700 - y, 0, None) / 700. * (t - 8.2), y, buf, mul=1 + k * (np.array([1.02, .86, .72]) - 1), add=b, F=F, fscale=1 / 8., forg=(-80, -60), sgn=1)

    # ---- the big tree ------------------------------------------------------------------------------------------------
    def canopy(self, t):
        t = float(t); ln, m = self._smear(t, .22); buf = self._new('can', m); X, Y = self._nodes(t, m); W = self.wind; k = self.late(t)
        if Y.min() < 1045:
            x, y = X, Y
            for _ in range(4):
                u = .18 + .076 * _ss(400, 930, x); g = _ss(800, 1005, y); u = u + (np.maximum(y - 700, 0) / 1656. - u) * g; x, y = camera.painted(t, X, Y, u)
            s = np.clip((938 - x) / 640., 0, 1.15) ** 1.35 * _ss(505, 440, y); w = np.exp(-.5 * ((y[..., None] - W.by) / 46.) ** 2) + 1e-6; w /= w.sum(-1, keepdims=True); a = W.at(W.bough, t) - .58; b = W.at(W.bough, t - .35) - .58
            tx, ty = W.twigs('can', t, x, y); x = x - s * (w @ (2.6 * a)) - tx; y = y - s * (w @ (3.6 * b - 1.2 * a)) - ty; r = self._span(x, y, 250, 0, 1.5, 1161, 741); x0, y0, x1, y1 = r; y0 = min(y0, 738); y1 = 741 if y1 >= 736 else y1
            if x1 - x0 > 2:
                if 'FC' not in self._buf: self._buf['FC'] = np.zeros((741, 1161, 8), np.float32); self._buf['FC'][..., :3] = 1
                F = self._buf['FC']; q = W.leaves('can', t, self.can.box, self.can.ppa); _L.field_leaves(_p(self.lab['can']), _i(1161), _i(741), _f(self.can.ppa / 1.5), _p(q), _i(x0), _i(y0), _i(x1), _i(y1), _p(F), _i(self.nt))
                self._draw(self.can, x, y, buf, mul=np.array([1.0, 1 - .05 * k, 1 - .13 * k]), F=F, fscale=1.5, forg=(250 + .5 / 1.5, .5 / 1.5))
        return self._blur(buf, m, ln) if m else buf.copy()

    # ---- near things -------------------------------------------------------------------------------------------------
    def _place(self):
        """how the near pieces hang and stand: seen at time `at`, the source point `src` (art px) lies at `dst` in the window"""
        P = lambda at, src, dst, zoom, turn, flip, u: dict(at=at, src=src, dst=dst, zoom=zoom, turn=np.radians(turn), flip=flip, u=u)
        if self.kind == 'wide': self.pl = dict(ul=P(6.2, (0, 0), (-78, -96), 1.06, 0, 1, .47), ur=P(6.2, (262, 150), (868, 118), 1.75, 14, 1, .60), bushL=P(0, (0, 1536), (0, 1386), 1.0, 0, 1, .50), bushR=P(0, (1024, 1536), (1030, 1318), 1.0, 0, 1, .52))
        else: self.pl = dict(ul=P(6.2, (0, 0), (-70, -44), 1.0, 0, 1, .47), ur=P(6.2, (262, 150), (652, 96), 1.6, 16, 1, .60), bushL=P(0, (0, 1536), (148, 1540), 1.12, 0, 1, .50), bushR=P(0, (1024, 1536), (862, 1540), 1.10, 0, 1, .52))

    def _near(self, name, t, X, Y):
        """window coordinates -> source art px of a near piece"""
        p = self.pl[name]; x, y = camera.painted(t, X, Y, p['u']); x, y = camera.seen(p['at'], x, y, p['u']); x, y = x - p['dst'][0], y - p['dst'][1]; c, s = np.cos(p['turn']) / p['zoom'], np.sin(p['turn']) / p['zoom']; return p['src'][0] + (c * x + s * y) * p['flip'], p['src'][1] - s * x + c * y

    def _motes(self):
        r = np.random.default_rng(77); n = 210; self.mt = dict(n=n, x=r.uniform(-60, 1084, n), y=np.concatenate([r.uniform(700, 1400, 150), r.uniform(40, 740, 60)]), u=r.uniform(.30, .85, n), soft=r.random(n) < .24, size=r.uniform(0, 1, n), life=r.uniform(5, 9, n), ph=r.uniform(0, 1, n), br=r.uniform(.35, 1, n), w=r.uniform(.5, 1.4, (n, 4)), p=r.uniform(0, 6.28, (n, 4)))

    def _dust(self, t, buf, m):
        """motes in the slanting light: they float, glint and are blown about by the wing beats"""
        q = self.mt; k = camera.px_per_art(self.kind, t, self.scale); a = np.mod(t / q['life'] + q['ph'], 1); env = np.sin(np.pi * a) ** 2; tr = (a - .5) * q['life']; w = q['w']; p = q['p']
        x = q['x'] + 9.0 * tr + 7 * np.sin(w[:, 0] * t * .8 + p[:, 0]) + 3 * np.sin(w[:, 1] * t * 1.9 + p[:, 1]); y = q['y'] - 3.2 * tr + 6 * np.sin(w[:, 2] * t * .7 + p[:, 2]) + 3 * np.sin(w[:, 3] * t * 1.7 + p[:, 3]); gx, gy = camera.TIMELINE['front']['ground']
        for b, s in zip(self.wind.hard, (60., 85.)):
            d = t - b - .05
            if d > 0: dx, dy = x - gx, (y - gy + 60); r = np.hypot(dx, dy) + 30; e = s * (1 - np.exp(-d / .28)) * np.exp(-r / 420) * np.exp(-max(d - .8, 0) / 1.2); x = x + e * dx / r; y = y + e * dy / r * .5 - e * .55 * np.exp(-r / 260)
        X, Y = camera.seen(t, x, y, q['u']); sx, sy = camera.to_screen(self.kind, t, X, Y, self.scale); sy = sy + m
        beam = .30 + .70 * _ss(-.15, .75, np.sin((x * .42 + y * .91) * .024 + .16 * t) * .7 + .45 * np.sin((x * .42 + y * .91) * .061 - .1 * t)); low = np.where(y < 640, .55, 1.0); lum = q['br'] * env * beam * low * (.72 + .28 * np.sin(w[:, 1] * 3.1 * t + p[:, 2])) * (1 - .25 * self.late(t)); H, W = buf.shape[:2]
        for i in np.nonzero((lum > .02) & (sx > -40) & (sx < W + 40) & (sy > -40) & (sy < H + 40))[0]:
            near = .7 + .6 * q['u'][i]; soft = q['soft'][i]; R = max((2.0 + 2.6 * q['size'][i]) * near * k, 1.2) if soft else max((.78 + .95 * q['size'][i] ** 2) * near * k, .62)
            n = int(np.ceil(R * (1.15 if soft else 5.0) + 1)); cx, cy = int(np.floor(sx[i])), int(np.floor(sy[i])); x0, x1, y0, y1 = max(cx - n, 0), min(cx + n + 1, W), max(cy - n, 0), min(cy + n + 1, H)
            if x1 <= x0 or y1 <= y0: continue
            d2 = ((np.arange(x0, x1)[None] + .5 - sx[i]) ** 2 + (np.arange(y0, y1)[:, None] + .5 - sy[i]) ** 2) / (R * R)
            v = lum[i] * .11 * _ss(1.08, .62, np.sqrt(d2)) * (.78 + .22 * d2) if soft else lum[i] * (1.05 * np.exp(-1.25 * d2) + .13 * np.exp(-d2 / 6.0)) / (1 + .55 * q['size'][i] ** 2); buf[y0:y1, x0:x1, :3] += (v[..., None] * np.array([1.0, .80, .44])).astype(np.float32)

    def front(self, t, dust=True):
        t = float(t); ln, m = self._smear(t, .5); buf = self._new('front', m); X, Y = self._nodes(t, m); W = self.wind; k = self.late(t); warm = np.array([1.0, 1 - .06 * k, 1 - .16 * k]) * (1 - .10 * k)
        for name in ('ul', 'ur', 'bushL', 'bushR'):
            L = self.fr[name]; x, y = self._near(name, t, X, Y); b = L.box
            if x.max() < b[0] or x.min() > b[2] or y.max() < b[1] or y.min() > b[3]: continue
            if name in self.lab:
                c = float(W.at(W.bough[1], t)) - .58; d = float(W.at(W.bough[2], t - .3)) - .58; f = np.clip((x + 20) / 260., 0, 1.1) ** 1.3 if name == 'ul' else np.clip((640 - x) / 390., 0, 1) ** 1.3; tx, ty = W.twigs(name, t, x, y); x, y = x - 2.2 * c * f - tx, y - (3.4 * d - c) * f - ty
                lab = self.lab[name]; key = 'F' + name; h, w = lab.shape
                if key not in self._buf: self._buf[key] = np.zeros((h, w, 8), np.float32); self._buf[key][..., :3] = 1
                F = self._buf[key]; q = W.leaves(name, t, b, L.ppa); x0, y0, x1, y1 = self._span(x, y, b[0], b[1], 1.0, w, h)
                if x1 - x0 < 2 or y1 - y0 < 2: continue
                _L.field_leaves(_p(lab), _i(w), _i(h), _f(L.ppa), _p(q), _i(x0), _i(y0), _i(x1), _i(y1), _p(F), _i(self.nt)); self._draw(L, x, y, buf, mul=warm, F=F, fscale=1.0, forg=(b[0] + .5, b[1] + .5), sharp=-.5)
            else:
                a = float(W.at(W.bushL if name == 'bushL' else W.bushR, t)) - .58; a2 = float(W.at(W.bushL if name == 'bushL' else W.bushR, t - .14)) - .58; g = (.35 + .85 * float(W.at(W.level, t))) * (1 + .8 * min(max(a, 0), 1.6)); gx = b[0] + (np.arange(int(b[2] - b[0]) // 3 + 2)) * 3.; gy = b[1] + (np.arange(int(b[3] - b[1]) // 3 + 2)) * 3.; GX, GY = np.meshgrid(gx, gy); h = np.clip((1530 - GY) / 330., 0, 1.05)
                s = lambda c1, c2, w, f: np.sin(c1 * GX + c2 * GY + w * t + f); F = np.zeros(GX.shape + (8,), np.float32); amp = h ** .8
                dx = 5.2 * a * h ** 1.5 + amp * g * (.75 * s(.055, .047, 2.1, 0) * s(-.03, .062, -1.3, 1) + .55 * s(.11, -.083, 3.3, 2)); dy = 1.6 * a2 * h ** 1.3 + amp * g * (.62 * s(.061, -.052, 1.8, 3) * s(.024, .07, 1.1, .5) + .40 * s(-.097, .10, 2.9, 1.4)); F[..., 3] = -dx * L.ppa; F[..., 7] = -dy * L.ppa
                li = 1 + g * h * .07 * s(.083, .061, 1.7, 2.2) * s(-.045, .08, .9, 1.0) + .05 * a * h; F[..., 0] = li * 1.01; F[..., 1] = li; F[..., 2] = 1 + (li - 1) * .5; self._draw(L, x, y, buf, mul=warm, F=F, fscale=1 / 3., forg=(b[0], b[1]), sharp=-.5)
        if dust: self._dust(t, buf, m)
        return self._blur(buf, m, ln) if m else buf.copy()

    # ---- shadows -----------------------------------------------------------------------------------------------------
    def _ground_at(self, t, x0, y0, x1, y1, names, st=2):
        """maps of the ground for the output region, sampled every st px and enlarged"""
        w, h = x1 - x0, y1 - y0; sx = np.arange(w // st + 2) * st + x0 + .5; sy = np.arange(h // st + 2) * st + y0 + .5; X, Y = camera.to_art(self.kind, t, sx, sy, self.scale); X, Y = np.meshgrid(X, Y); x, y = self._back_xy(t, X, Y, 'set'); mx = (x * self.S - .5).astype(np.float32); my = ((y - 600) * self.S - .5).astype(np.float32); o = []; A = np.float32([[1 / st, 0, 0], [0, 1 / st, 0]])
        for n in names:
            if n == 'now':
                r = self._span(x, y, 0, 600, self.S, 1536, 1404, 6)
                if self._nowkey and self._nowkey[0] == round(t, 5) and self._nowkey[1][0] <= r[0] and self._nowkey[1][1] <= r[1] and self._nowkey[1][2] >= r[2] and self._nowkey[1][3] >= r[3]: r, src = self._nowkey[1], self._nowmap
                else:
                    keep = self._nowkey, getattr(self, '_nowmap', None); src = self._now(t, r); self._nowkey, self._nowmap = keep
                v = cv2.remap(src * self.m['grass'][r[1]:r[3], r[0]:r[2]], mx - r[0], my - r[1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            else: v = cv2.remap(self.m[n], mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            o.append(cv2.warpAffine(v, A, (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE))
        return o

    @staticmethod
    def _darken(M, s):
        """what the light becomes when a part s (0..1) of the sun is taken away: the painting's own shadow colour, plus a little contact darkness"""
        k = np.array([11.5, 5.2, 3.2], np.float32) - 1; M = M[..., None]; s = s[..., None]; return ((1 + M * (1 - s) * k) / (1 + M * k) * (1 - s * np.array([.34, .31, .27], np.float32))).astype(np.float32)

    def shadow(self, t, x, y, rx, ry, strength=1.0, out=None):
        """soft shadow lying on the grass; centre x, y and half axes rx, ry in art px (at rx it has faded to about a tenth).
        out given: multiplies it in place and returns it; otherwise returns the multiplier (H x W x 3)"""
        res = np.ones((self.H, self.W, 3), np.float32) if out is None else out; k = camera.px_per_art(self.kind, t, self.scale); cx, cy = camera.to_screen(self.kind, t, x, y, self.scale); R = 1.3
        x0, x1 = max(int(cx - rx * k * R) - 2, 0), min(int(cx + rx * k * R) + 3, self.W); y0, y1 = max(int(cy - ry * k * R) - 2, 0), min(int(cy + ry * k * R) + 3, self.H)
        if x1 - x0 < 2 or y1 - y0 < 2 or strength <= 0: return res
        M, bl, r2 = self._ground_at(t, x0, y0, x1, y1, ('now', 'bl', 'r2')); d = np.sqrt(((np.arange(x0, x1)[None] + .5 - cx) / (rx * k)) ** 2 + ((np.arange(y0, y1)[:, None] + .5 - cy) / (ry * k)) ** 2) + (bl - .5) * .20 + (r2 - .5) * .12
        s = np.clip(1 - (np.maximum(d, 0) / 1.22) ** 2, 0, 1) ** 1.8 * strength * (.90 + .20 * bl); res[y0:y1, x0:x1] *= self._darken(M, np.clip(s, 0, 1).astype(np.float32)); return res

    def shade(self, out, t, cover):
        """like shadow, for any shape: cover (H x W, 0..1) = how much of the sun is hidden at every output pixel; multiplies in place"""
        ys, xs = np.nonzero(cover > .002)
        if len(ys) == 0: return out
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; M, bl = self._ground_at(t, x0, y0, x1, y1, ('now', 'bl')); c = cover[y0:y1, x0:x1]; s = np.clip(c + (bl - .5) * .35 * c * (1 - c) * 4 * .5, 0, 1); out[y0:y1, x0:x1] *= self._darken(M, s.astype(np.float32)); return out

    @staticmethod
    def cast(x, y, height):
        """where the sun throws the shadow of something that floats `height` art px above the ground point (x, y): it comes from the right, a little from our side"""
        return x - height * 1.5, y - height * .18 * .45

    # ---- the look ----------------------------------------------------------------------------------------------------
    def grade(self, rgb, t):
        t = float(t); k = self.late(t); rgb = np.ascontiguousarray(rgb, np.float32); H, W = rgb.shape[:2]; bw, bh = (240, 135) if self.kind == 'wide' else (135, 270); s = cv2.resize(rgb, (bw, bh), interpolation=cv2.INTER_AREA); s = np.maximum(s, 0)
        l = s.max(2, keepdims=True); br = s * _ss(.42, 1.05, l).astype(np.float32); g = lambda v, a: cv2.GaussianBlur(v, (0, 0), a, borderType=cv2.BORDER_REPLICATE)
        bloom = (.46 * g(br, 1.3) + .32 * g(br, 4.2) + .22 * g(br, 13.0)) * np.array([1.06, .98, .84], np.float32) + .16 * g(s, 2.6); sky = float(_ss(560, 300, camera.window(self.kind, t)[1])); e = 1 - .115 * k
        C = np.array([1.01 * e, .965 * e * (1 - .055 * k), .89 * e * (1 - .16 * k), .155 + .03 * k, .085 + .035 * k, .02, .0, .05 + .06 * k, .025 + .02 * k, -.02 - .03 * k, .74, 1.05 - .02 * k, .0012, .0012, .0022], np.float32); C[4] *= 1 - .3 * sky
        out = np.empty_like(rgb); bloom = np.ascontiguousarray(bloom, np.float32); _L.grade(_p(rgb), _p(out), _i(W), _i(H), _p(bloom), _i(bw), _i(bh), _p(C), _i(self.nt)); return out

    # ---- the interface by frame number -------------------------------------------------------------------------------
    def cover(self, t, mask, x0, y0, ppa, strength=1.0):
        """a small shadow mask (h x w, uint8 or 0..1) as a full-size cover for shade(): its top left corner lies at art px (x0, y0), it has ppa px per art px"""
        m = np.asarray(mask, np.float32) / (255. if np.asarray(mask).dtype == np.uint8 else 1.); k = camera.px_per_art(self.kind, t, self.scale) / ppa; sx, sy = camera.to_screen(self.kind, t, x0, y0, self.scale)
        if k < .75: m = cv2.GaussianBlur(m, (0, 0), .42 * np.sqrt(1 / k ** 2 - 1))
        return np.clip(cv2.warpAffine(m, np.float64([[k, 0, sx + .5 * k - .5], [0, k, sy + .5 * k - .5]]), (self.W, self.H), flags=cv2.INTER_LINEAR if k < 1.5 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT) * strength, 0, 1).astype(np.float32)

    def put(self, img, item, n=0):
        """lays an actor over img in place.  item: H x W x 4 premultiplied linear RGBA;  (rgba, sx, sy): a crop whose top left corner is output px (sx, sy), whole numbers (rgba None: nothing);
        a function f(img, n) that returns one of these or paints into img itself;  a list of all that, drawn in this order;  None"""
        if item is None: return img
        if callable(item): return self.put(img, item(img, n), n)
        if isinstance(item, np.ndarray):
            if item.shape[2] == 3: return img                                                    # the function has painted by itself and hands the picture back
            return over(img, np.ascontiguousarray(item, np.float32), self.nt)
        if isinstance(item, tuple) and len(item) == 3 and np.isscalar(item[1]):
            a, sx, sy = item
            if a is None: return img                                                             # nothing to be seen in this frame
            sx, sy = int(sx), int(sy); h, w = a.shape[:2]; x0, y0, x1, y1 = max(sx, 0), max(sy, 0), min(sx + w, self.W), min(sy + h, self.H)
            if x1 > x0 and y1 > y0: c = np.ascontiguousarray(img[y0:y1, x0:x1]).copy(); img[y0:y1, x0:x1] = over(c, np.ascontiguousarray(a[y0 - sy:y1 - sy, x0 - sx:x1 - sx], np.float32), self.nt)
            return img
        for i in item: self.put(img, i, n)
        return img

    def compose(self, n, far=None, near=None, shadows=(), dust=True, grade=True):
        """frame n (0..449) of the film, linear float32 RGB, graded, without the fade.
        far:     what is behind the leaves of the big tree (the flying dragon from behind_leaves_from in timeline.json on; overlap.py tells which moment is invisible)
        near:    what is in front of the tree and behind the leaves close to the lens (the dragon before that, petals, light, the feather); both: see put()
        shadows: on the grass, each one a row (x, y, rx, ry, strength) in art px for shadow(), or an H x W cover 0..1 for shade(), or a function f(img, n) that paints into img"""
        t = n / camera.FPS; img = self.back(t)
        for s in shadows:
            if callable(s): s(img, n)
            elif isinstance(s, np.ndarray) and s.ndim == 2: self.shade(img, t, s)
            else: self.shadow(t, *s, out=img)
        self.put(img, far, n); over(img, self.canopy(t), self.nt); self.put(img, near, n); over(img, self.front(t, dust), self.nt)
        return self.grade(img, t) if grade else img

    def sun(self, t, x, y):
        """0..1: how much sun falls on the lawn at the art point (x, y) of the window (1 = in a streak of light, 0 = in the shade)"""
        sx, sy = camera.to_screen(self.kind, t, x, y, self.scale); m, = self._ground_at(t, int(sx) - 2, int(sy) - 2, int(sx) + 3, int(sy) + 3, ('now',)); return float(np.clip(m.mean(), 0, 1))

    def frame(self, t, dust=True):
        """the empty garden at t seconds, finished (without actors): for tests"""
        return self.compose(t * camera.FPS, dust=dust)
