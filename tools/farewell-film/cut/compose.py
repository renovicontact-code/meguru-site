"""「旅立ち」: puts the film together.  Every frame n = 0..449 of both formats is a pure function of n (any order, any split).

    python3 compose.py sheet KIND SCALE OUT.jpg COLS n [n ...]      contact sheet (n may be a-b or a-b/step)
    python3 compose.py still KIND SCALE OUT_PREFIX n [n ...]        PNG pictures  OUT_PREFIX0123.png
    python3 compose.py crop  KIND x y w h OUT.png COLS n [n ...]    pieces of full-size frames side by side (output px)
    python3 compose.py yuv   KIND A B [STEP PHASE]                  frames A..B-1 as yuv420p (bt709, tv range, dithered) on stdout

    from compose import Film; F = Film('wide'); img = F.frame(n)    linear light, float32, graded and faded;  yuv420(img, seed) / encode(img, seed=n)

Order: garden, lying petals, shadows | far petals, far dragon | big tree | petals behind, dragon or feather with light wrap, petals in front | near leaves | petals close to the lens | passing shade, twinkle | grade | fade
"""
import sys, os, json; sys.dont_write_bytecode = True
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
R = __import__('os').environ['FILM'] + '/'; HERE = R + 'cut/'
for _p in ('front', 'back', 'world', 'cut'):
    if R + _p not in sys.path: sys.path.insert(0, R + _p)
import numpy as np, cv2; cv2.setNumThreads(1)
import camera, colour, back_lib
from world import World, over, encode
from frames import Frames
from back_lib import Back
from petals import Petals

FPS = 30.; NEW = (167, 268)                                                  # frames of the flight that were made anew for the cut (cut/fly); from 6.95 s on with the movement of back/
HOLD = .28                                                                 # so many seconds later than the edges of the picture the light on the feather begins to go out
LEAVES = 219                                                                # from here on the dragon is behind the leaves of the big tree
DARK = np.array([(v / 255. / 12.92 if v / 255. <= .04045 else ((v / 255. + .055) / 1.055) ** 2.4) for v in camera.TIMELINE['fade']['rgb']], np.float32)
ss = lambda a, b, x: (lambda q: q * q * (3 - 2 * q))(min(max((x - a) / (b - a), 0.), 1.))


class Flight(Back):
    """the maker's flight and feather, with my frames of the pass over our heads and the colours of the front view"""
    def __init__(self):
        super().__init__()
        for n in range(NEW[0], NEW[1] + 1):
            f = HERE + 'fly/%04d' % n
            if os.path.exists(f + '.json') and os.path.exists(f + '.png'): m = self.fm.get(n, {}); self.fm[n] = dict(json.load(open(f + '.json')), file='../cut/fly/%04d.png' % n, **{k: m[k] for k in ('haze', 'opacity') if k in m})      # how she melts into the light: from back/
        for n in range(282, 360):                                             # the feather turns over a little later (cut/feather)
            f = HERE + 'feather/%04d' % n
            if os.path.exists(f + '.json') and os.path.exists(f + '.png'): self.em[n] = dict(json.load(open(f + '.json')), file='../cut/feather/%04d.png' % n)
    def _get(self, d, f):
        rgba, ax, ay, m = super()._get(d, f)
        if d is self.fm: rgba = colour.match(rgba, **grade_flight(f / FPS))
        return rgba, ax, ay, m
    def layer(self, what, n, camera, kind, scale=1.0, **k):
        """like the maker's, but with a shorter shutter where the eye follows the dragon or the feather: it stays crisp while it travels over the picture"""
        s = shutter(what, n / FPS); keep = back_lib.place
        back_lib.place = lambda *a, blur=(0., 0.), **q: keep(*a, blur=(blur[0] * s, blur[1] * s), **q)
        try: return super().layer(what, n, camera, kind, scale, **k)
        finally: back_lib.place = keep


def shutter(what, t):
    """part of the 180 degree shutter: full in the pass over our heads and for the feather in the grass (as the grass itself)"""
    return 1 - .60 * ss(6.3, 6.9, t) if what == 'fly' else .45 + .55 * ss(12.95, 13.2, t)


def grade_flight(t):
    """close to us the colours of the front view; far away, against the light, a little darker and more of the rainbow that shines through the feathers, so that the white dragon can be followed to the end"""
    q = ss(6.3, 7.2, t); f = ss(7.7, 8.45, t); return dict(k=1.0, sat=.66 + .28 * q + .06 * f, lift=.050 - .060 * q - .035 * f, a0=.036, b0=.012, glow=.45)


def glide(kind):
    """small shifts of the flight in art px, on top of back_lib.shift"""
    if kind == 'wide': return lambda n: (0., 0.)
    return lambda n: (40. * ss(5.70, 5.95, n / FPS) * (1 - ss(6.05, 6.75, n / FPS)), 0.)


GRAIN = 1.0                                                                 # strength of the grain in the sky, in steps of 8 bit (standard deviation)
def grain(size=2048):
    """a tile of very fine, soft grain (standard deviation 1), a little of it in colour"""
    r = np.random.default_rng(815); g = lambda s: (lambda a: a / a.std())(cv2.GaussianBlur(np.pad(r.standard_normal((size, size), np.float32), 24, mode='wrap'), (0, 0), s)[24:-24, 24:-24]); o = lambda: .55 * g(.8) + .60 * g(1.7) + .50 * g(3.6)
    l = o(); a = np.stack([l + .45 * o() for _ in range(3)], 2); return (a / a.std()).astype(np.float32)


class Garden(World):
    """the background with a trace of grain in the sky.  It lies in the sky like the grain of the paper and moves with the clouds: so the compression keeps it, and the flat evening sky shows neither bands nor blocks"""
    def _sky(self, t, X, Y, buf, k, gl):
        d = buf[..., :3].copy(); super()._sky(t, X, Y, buf, k, gl); d = buf[..., :3] - d
        if GRAIN <= 0: return
        if not hasattr(self, '_grain'): self._grain = grain()
        x, y = camera.painted(t, X, Y, 0.0); x = x - 7.5 * (700 - y) / 700. * (t - 8.2); q = 2.0; e = 8.0; o = lambda v: (v[0, 0] * q, (v[0, -1] - v[0, 0]) * q / (e * (v.shape[1] - 1)), (v[-1, 0] - v[0, 0]) * q / (e * (v.shape[0] - 1)))
        (x0, xx, xy), (y0, yx, yy) = o(x), o(y); M = np.array([[xx, xy, x0 % 2048], [yx, yy, y0 % 2048]], np.float64); n = cv2.warpAffine(self._grain, M, (buf.shape[1], buf.shape[0]), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_WRAP); buf[..., :3] += d * n * (.0105 * GRAIN)


class Film:
    def __init__(self, kind, scale=1.0, threads=1):
        self.kind, self.s = kind, float(scale); self.w = Garden(kind, scale, threads); self.D = Frames(kind); self.B = Flight(); self.P = Petals(kind, scale, self.w, self.B); self.H, self.W = self.w.H, self.w.W; self.px = (1080 if kind == 'wide' else 1080) * scale / 1080.   # size of one px at 1080p

    # ---- the dragon seen from the front ------------------------------------------------------------------------------
    def front(self, n):
        a, x, y = self.D.load(n)
        if self.s == 1: return a, x, y
        q = int(round(1 / self.s)); x0, y0 = x // q * q, y // q * q; h, w = a.shape[:2]; b = np.zeros(((y - y0 + h + q - 1) // q * q, (x - x0 + w + q - 1) // q * q, 4), np.float32); b[y - y0:y - y0 + h, x - x0:x - x0 + w] = a; return cv2.resize(b, (b.shape[1] // q, b.shape[0] // q), interpolation=cv2.INTER_AREA), x0 // q, y0 // q

    # ---- an actor laid into the picture, the light of the background wraps a little around its edges --------------------
    def lay(self, img, a, x, y, wrap, sig=5.0):
        """a: crop, premultiplied; (x, y): output px of its corner; wrap: how much light comes round the edge"""
        h, w = a.shape[:2]; x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, self.W), min(y + h, self.H)
        if x1 - x0 < 2 or y1 - y0 < 2: return
        a = np.ascontiguousarray(a[y0 - y:y1 - y, x0 - x:x1 - x]); al = a[..., 3]; bg = img[y0:y1, x0:x1]
        if wrap > 0:
            s = sig * self.px; q = max(1, int(round(3 * self.px))); m = int(3 * s) + 2; e = cv2.copyMakeBorder(al, m, m, m, m, cv2.BORDER_CONSTANT, value=0)
            if y0 == 0: e[:m] = e[m]                                          # the edge of the picture is no edge of the dragon
            if x0 == 0: e[:, :m] = e[:, m:m + 1]
            if x1 == self.W: e[:, -m:] = e[:, -m - 1:-m]
            if y1 == self.H: e[-m:] = e[-m - 1]
            f = cv2.GaussianBlur(e, (0, 0), s)[m:-m, m:-m]; edge = al * np.clip(1 - f, 0, 1) * 2
            X0, Y0, X1, Y1 = max(x0 - 40, 0), max(y0 - 40, 0), min(x1 + 40, self.W), min(y1 + 40, self.H); small = cv2.resize(img[Y0:Y1, X0:X1], ((X1 - X0) // (4 * q) + 1, (Y1 - Y0) // (4 * q) + 1), interpolation=cv2.INTER_AREA); small = cv2.GaussianBlur(small, (0, 0), 14 * self.px / (4 * q) + .3); glow = cv2.resize(small, (X1 - X0, Y1 - Y0), interpolation=cv2.INTER_LINEAR)[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0]
            c = a[..., :3] + bg * (1 - al[..., None]) + glow * (edge * wrap)[..., None]
        else: c = a[..., :3] + bg * (1 - al[..., None])
        img[y0:y1, x0:x1] = c

    @staticmethod
    def box(a, m=6):
        """the part of a full layer where something is"""
        al = a[..., 3]; ys = np.nonzero(al.max(1) > 1e-3)[0]; xs = np.nonzero(al.max(0) > 1e-3)[0]
        if len(ys) == 0 or len(xs) == 0: return None
        y0, y1, x0, x1 = max(ys[0] - m, 0), min(ys[-1] + m + 1, a.shape[0]), max(xs[0] - m, 0), min(xs[-1] + m + 1, a.shape[1]); return a[y0:y1, x0:x1], int(x0), int(y0)

    # ---- sharpness of the garden -------------------------------------------------------------------------------------
    def focus(self, img, t):
        """a little depth of field: the house and the trees behind the lawn, as long as we look at the dragon, and stronger when the feather lies there"""
        a = 1.25 * (1 - ss(4.0, 5.0, t)) + 2.1 * ss(12.2, 13.6, t)
        if a < .05: return img
        near, far = (1105., 960.) if t < 9 else (1140., 1000.); _, y0 = camera.to_screen(self.kind, t, 512, far, self.s); _, y1 = camera.to_screen(self.kind, t, 512, near, self.s); e = int(min(max(np.ceil(y1), 0), self.H))
        if e < 4: return img
        s = a * self.px * (camera.px_per_art(self.kind, t) / (2.1 if self.kind == 'wide' else 1.8)); p = min(e + int(4 * s) + 4, self.H); b = cv2.GaussianBlur(img[:p], (0, 0), max(s, .3)); y = np.arange(e) + .5; k = np.clip((y1 - y) / max(y1 - y0, 1), 0, 1); k = (k * k * (3 - 2 * k)).astype(np.float32)[:, None, None]; img[:e] += (b[:e] - img[:e]) * k; return img

    # ---- light -------------------------------------------------------------------------------------------------------
    def passing(self, img, t):
        """the great wings are between us and the sun for a moment: a soft shade runs over leaves and roof from the right to the left, hardly over the sky"""
        if not 5.30 < t < 6.12: return img
        q = (t - 5.34) / .72; x = np.linspace(0, 1, self.W, dtype=np.float32); c = 1.45 - 1.9 * q; g = np.exp(-((x - c) / .42) ** 2) * ss(5.30, 5.46, t) * (1 - ss(5.92, 6.12, t)); l = cv2.resize(img, (self.W // 8, self.H // 8), interpolation=cv2.INTER_AREA).max(2); l = cv2.GaussianBlur(l, (0, 0), 1.5); m = np.clip((l - .22) / .40, 0, 1); m = cv2.resize(1 - .72 * m * m * (3 - 2 * m), (self.W, self.H), interpolation=cv2.INTER_LINEAR); d = (m * g[None])[..., None]; img *= 1 - d * np.array([.36, .32, .23], np.float32); return img

    def twinkle(self, img, t):
        """8.95 s: one tiny star where the dragon went.  The sky is almost white there, so the star first gathers the glow around it into gold; then its rays can be seen (broad enough to live through the compression)"""
        d = t - 8.95
        if not -.12 < d < .66: return img
        e = ss(-.12, .03, d) * (1 - ss(.12, .66, d)) ** 1.2; X, Y = camera.TIMELINE['back']['twinkle'][1:]; x, y = camera.to_screen(self.kind, t, X, Y, self.s); u = self.px * (1.80 if self.kind == 'tall' else 1.65); R = int(110 * u) + 3; cx, cy = int(np.floor(x)), int(np.floor(y)); gx, gy = np.arange(cx - R, cx + R + 1) + .5 - x, np.arange(cy - R, cy + R + 1)[:, None] + .5 - y; r2 = (gx ** 2 + gy ** 2) / (u * u)
        th = np.radians(3 + 20 * (d + .12)); c, s = np.cos(th), np.sin(th); p, q = (gx * c + gy * s) / u, (-gx * s + gy * c) / u; L = 13.0 + 9.0 * e; ray = lambda l, w, L_: np.clip(1 - np.abs(l) / (L_ * 1.55), 0, 1) ** 2.0 * np.exp(-.5 * (w / (.72 + 1.25 * np.exp(-np.abs(l) / (L_ * .30)))) ** 2)
        gold = e * (.74 * np.exp(-r2 / (2 * 10.5 ** 2)) + .24 * np.exp(-r2 / (2 * 30. ** 2))); star = e * np.maximum(np.maximum(ray(q, p, L), .88 * ray(p, q, L * .78)), 1.0 * np.exp(-.5 * r2 / 2.2 ** 2))
        a, b, f, g = max(cx - R, 0), max(cy - R, 0), min(cx + R + 1, self.W), min(cy + R + 1, self.H); v = lambda k: k[b - cy + R:g - cy + R, a - cx + R:f - cx + R, None].astype(np.float32)
        img[b:g, a:f] *= 1 - v(gold) * np.array([.07, .66, .97], np.float32); img[b:g, a:f] += v(star) * np.array([1.3, 1.26, 1.14], np.float32); return img

    def glint(self, a, t):
        """the last light that runs once along the lying feather (added to the one in the files), from the quill to the tip"""
        a0, a1 = camera.TIMELINE['feather']['last_glint']
        if not a0 - .05 < t < a1 + .1: return a
        c, x, y = a; h, w = c.shape[:2]; al = c[..., 3]; gy, gx = np.mgrid[0:h, 0:w].astype(np.float32); s = al.sum() + 1e-6; mx, my = (gx * al).sum() / s, (gy * al).sum() / s; dx, dy = gx - mx, gy - my; th = .5 * np.arctan2(2 * (al * dx * dy).sum(), (al * (dx * dx - dy * dy)).sum()); p = dx * np.cos(th) + dy * np.sin(th); r = np.sqrt((al * p * p).sum() / s) * 1.9
        on = al > .3; p0, p1 = float(np.percentile(p[on], .5)), float(np.percentile(p[on], 99.5)); along = (p1 - p) / (p1 - p0)          # 0 = end of the quill (right), 1 = tip (left), as in the files
        q = (t - a0) / (a1 - a0); g = min(max(q, 0.), 1.); u = -.10 + 1.22 * (.55 * g * g * (3 - 2 * g) + .45 * g); e = np.sin(np.pi * g) ** .8; k = .42 if self.kind == 'tall' else .32
        v = (np.exp(-((along - u) / .10) ** 2) + .30 * np.exp(-((along - u) / .24) ** 2)) * e * k * al; c = c.copy(); c[..., :3] += v[..., None] * np.array([1.0, .92, .74], np.float32); return c, x, y

    def fade(self, img, t):
        """the garden goes dark first, from its edges; the light on the feather goes out last, and the last frame is the dark green of the page"""
        f = camera.TIMELINE['fade']; a = f['from']; z = 449 / FPS
        if t <= a: return img
        x, y = camera.to_screen(self.kind, t, 540, 1174, self.s); sx, sy = (430, 270) if self.kind == 'wide' else (380, 420); gx, gy = (np.arange(self.W, dtype=np.float32) + .5 - x) / (sx * self.px), (np.arange(self.H, dtype=np.float32) + .5 - y) / (sy * self.px)
        d = a + HOLD * np.exp(-.5 * gy[:, None] ** 2) * np.exp(-.5 * gx[None, :] ** 2); q = np.clip((t - d) / (z - d), 0, 1); q = q * q * (3 - 2 * q); g = ((1 - q) ** 1.8)[..., None].astype(np.float32); img *= g; img += DARK * (1 - g); return img

    # ---- one frame ---------------------------------------------------------------------------------------------------
    def frame(self, n, parts=None):
        t = n / FPS; w = self.w; kind = self.kind; img = self.focus(w.back(t), t); P = self.P
        P.lying(img, n)
        if n <= self.D.last:
            self.D.shadow(img, n); k = self.D.strength(n)
            if k > 0: w.shadow(t, 498, 1186, 180, 30, .55 * k, img)
        c = P.shadows(n)
        if c is not None: w.shade(img, t, c)
        feather = None
        if n >= 282:
            feather = self.B.layer('feather', n, camera, kind, self.s); s = self.B.shadow(n)
            if s: w.shade(img, t, w.cover(t, *s))
        P.draw(img, n, 'far')
        fly = 169 <= n <= 268
        if fly and n >= LEAVES: self.flight(img, n)
        over(img, w.canopy(t), w.nt); P.draw(img, n, 'behind')
        if fly and n < LEAVES: self.flight(img, n)
        if n <= self.D.last: self.lay(img, *self.front(n), wrap=.22, sig=4.5)
        if feather is not None:
            b = self.box(feather)
            if b is not None: b = self.glint(b, t); self.lay(img, *b, wrap=.30 * (1 - ss(12.4, 13.2, t)) + .10, sig=2.5)
        P.draw(img, n, 'front'); over(img, w.front(t), w.nt); P.draw(img, n, 'lens'); img = np.ascontiguousarray(self.passing(img, t)); self.twinkle(img, t)
        return self.fade(w.grade(img, t), t)

    def flight(self, img, n):
        a = self.B.layer('fly', n, camera, self.kind, self.s, move=glide(self.kind), sky=img); b = None if a is None else self.box(a)
        if b is not None: self.lay(img, *b, wrap=.34, sig=4.5 if n < 215 else 3.0)


# ---- picture out -------------------------------------------------------------------------------------------------------
_M = np.array([[.2126, .7152, .0722], [-.2126 / 1.8556, -.7152 / 1.8556, .5], [.5, -.7152 / 1.5748, -.0722 / 1.5748]], np.float32)
DITHER = [float(v) for v in os.environ.get('DITHER', '.6 .5').split()]              # luma, chroma
def yuv420(img, seed=0):
    """linear light -> planar 8 bit 4:2:0, bt709, tv range.  A little triangular dither in luma and chroma against bands (the sky has its own grain, see Garden)"""
    c = back_lib.enc(img); H, W = c.shape[:2]; r = np.random.default_rng(seed * 7919 + 13); d = lambda h, w: (r.random((h, w), np.float32) - r.random((h, w), np.float32)); y = c @ _M[0]; half = cv2.resize(c, (W // 2, H // 2), interpolation=cv2.INTER_AREA)
    # chroma samples sit at the left (as H.264 and VP9 expect by default): average of the pixel columns -1, 0, +1 around the even column
    s = cv2.sepFilter2D(c, -1, np.array([.25, .5, .25], np.float32), np.array([.5, .5], np.float32), anchor=(1, 0), borderType=cv2.BORDER_REPLICATE)[::2, ::2]
    Y = np.clip(np.floor(16 + 219 * y + d(H, W) * DITHER[0] + .5), 16, 235).astype(np.uint8); U, V = (np.clip(np.floor(128 + 224 * (s @ _M[i]) + d(H // 2, W // 2) * DITHER[1] + .5), 16, 240).astype(np.uint8) for i in (1, 2)); return Y, U, V


def numbers(a):
    o = []
    for v in a:
        if '-' in v: p, *q = v.split('/'); b, e = p.split('-'); o += list(range(int(b), int(e) + 1, int(q[0]) if q else 1))
        else: o.append(int(v))
    return o


def label(u, n):
    for c, w in (((0, 0, 0), 3), ((255, 255, 255), 1)): cv2.putText(u, '%d  %.2f' % (n, n / FPS), (6, 16), 0, .45, c, w, cv2.LINE_AA)
    return u


def grid(I, cols):
    while len(I) % cols: I.append(np.zeros_like(I[0]))
    return np.concatenate([np.concatenate(I[i:i + cols], 1) for i in range(0, len(I), cols)], 0)


if __name__ == '__main__':
    cmd, kind = sys.argv[1:3]
    if cmd == 'sheet':
        F = Film(kind, float(sys.argv[3])); I = [label(encode(F.frame(n), seed=n).copy(), n) for n in numbers(sys.argv[6:])]; cv2.imwrite(sys.argv[4], grid(I, int(sys.argv[5]))[..., ::-1], [1, 91])
    elif cmd == 'still':
        F = Film(kind, float(sys.argv[3]))
        for n in numbers(sys.argv[5:]): cv2.imwrite(sys.argv[4] + '%04d.png' % n, encode(F.frame(n), seed=n)[..., ::-1])
    elif cmd == 'crop':
        x, y, w, h = map(int, sys.argv[3:7]); F = Film(kind); I = [label(encode(F.frame(n), seed=n)[y:y + h, x:x + w].copy(), n) for n in numbers(sys.argv[9:])]; cv2.imwrite(sys.argv[7], grid(I, int(sys.argv[8]))[..., ::-1], [1, 95])
    elif cmd == 'yuv':
        a, b = int(sys.argv[3]), int(sys.argv[4]); st, ph = (int(sys.argv[5]), int(sys.argv[6])) if len(sys.argv) > 5 else (1, 0); F = Film(kind)
        for n in range(a + ph, b, st):
            for p in yuv420(F.frame(n), n): sys.stdout.buffer.write(p.tobytes())
            sys.stdout.buffer.flush()
