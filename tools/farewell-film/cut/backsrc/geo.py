"""Geometry core (numpy only): rotations, feather ribbons, lofted tubes, the wing.
Units metres. Body frame: x right, y forward (towards the head), z dorsal (up when level)."""
import numpy as np

PI = np.pi
rad = np.deg2rad

def rx(a):
    a = np.asarray(a, float); c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    return np.stack([np.stack([o, z, z], -1), np.stack([z, c, -s], -1), np.stack([z, s, c], -1)], -2)
def ry(a):
    a = np.asarray(a, float); c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    return np.stack([np.stack([c, z, s], -1), np.stack([z, o, z], -1), np.stack([-s, z, c], -1)], -2)
def rz(a):
    a = np.asarray(a, float); c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    return np.stack([np.stack([c, -s, z], -1), np.stack([s, c, z], -1), np.stack([z, z, o], -1)], -2)
def raxis(k, a):
    k = np.asarray(k, float); k = k / np.linalg.norm(k); K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * (K @ K)
def norm(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def smooth(x, a=0.0, b=1.0):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def lerp(a, b, t):
    return a + (b - a) * t
def lin(c):
    """sRGB 0..255 -> linear 0..1"""
    c = np.asarray(c, float) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def pchip(x, y):
    """monotone cubic (Fritsch-Carlson) -> callable; y may be (n,) or (n,k)"""
    x = np.asarray(x, float); y = np.asarray(y, float); h = np.diff(x); one = y.ndim == 1
    if one: y = y[:, None]
    d = np.diff(y, axis=0) / h[:, None]; m = np.zeros_like(y)
    for k in range(1, len(x) - 1):
        w1 = 2 * h[k] + h[k - 1]; w2 = h[k] + 2 * h[k - 1]; ok = d[k - 1] * d[k] > 0
        with np.errstate(divide='ignore', invalid='ignore'):
            m[k] = np.where(ok, (w1 + w2) / (w1 / np.where(ok, d[k - 1], 1) + w2 / np.where(ok, d[k], 1)), 0)
    m[0] = d[0]; m[-1] = d[-1]
    def f(t):
        t = np.asarray(t, float); i = np.clip(np.searchsorted(x, t, 'right') - 1, 0, len(x) - 2)
        u = np.clip((t - x[i]) / h[i], 0, 1)[..., None]; hh = h[i][..., None]
        r = (2 * u**3 - 3 * u**2 + 1) * y[i] + (u**3 - 2 * u**2 + u) * hh * m[i] + (-2 * u**3 + 3 * u**2) * y[i + 1] + (u**3 - u**2) * hh * m[i + 1]
        return r[..., 0] if one else r
    return f
def spline(x, y):
    """natural cubic spline -> callable (smooth speed and acceleration)"""
    x = np.asarray(x, float); y = np.asarray(y, float); n = len(x); h = np.diff(x); one = y.ndim == 1
    if one: y = y[:, None]
    A = np.zeros((n, n)); r = np.zeros_like(y); A[0, 0] = A[-1, -1] = 1
    for k in range(1, n - 1):
        A[k, k - 1] = h[k - 1]; A[k, k] = 2 * (h[k - 1] + h[k]); A[k, k + 1] = h[k]
        r[k] = 6 * ((y[k + 1] - y[k]) / h[k] - (y[k] - y[k - 1]) / h[k - 1])
    M = np.linalg.solve(A, r)
    def f(t):
        t = np.asarray(t, float); i = np.clip(np.searchsorted(x, t, 'right') - 1, 0, n - 2); hh = h[i][..., None]
        a = (x[i + 1] - t)[..., None]; b = (t - x[i])[..., None]
        v = M[i] * a**3 / (6 * hh) + M[i + 1] * b**3 / (6 * hh) + (y[i] / hh - M[i] * hh / 6) * a + (y[i + 1] / hh - M[i + 1] * hh / 6) * b
        return v[..., 0] if one else v
    return f

# ---------------------------------------------------------------- feather ribbons
LONG = pchip([0, .05, .16, .30, .46, .60, .71, .80, .88, .95, 1], [.10, .30, .68, .93, 1, .97, .84, .61, .35, .13, 0.0])
LEAF = pchip([0, .08, .22, .40, .56, .70, .82, .91, .97, 1], [.22, .52, .83, .99, 1, .93, .73, .44, .18, 0.0])
FLAME = pchip([0, .08, .22, .38, .52, .66, .79, .89, .96, 1], [.16, .42, .80, 1, .97, .80, .55, .31, .12, 0.0])

class Ribbons:
    """F feathers sharing one grid.  static: length, half widths (leading, trailing), curl of the tip (in plane), camber, colours"""
    def __init__(self, n, ns, nw, prof, L, WL, WT, curl, camber, stops, variant, warm=None, power=1.0):
        self.F = n; g = np.linspace(0, 1, ns); self.s = 1 - (1 - g) ** 1.12; self.ns = ns; self.nw = nw
        self.w = np.linspace(-1, 1, nw); self.p = prof(self.s)
        f = lambda v: np.broadcast_to(np.asarray(v, float), (n,)).copy()
        self.L, self.WL, self.WT, self.curl, self.camber = f(L), f(WL), f(WT), f(curl), f(camber)
        self.variant = np.broadcast_to(np.asarray(variant), (n,)).astype(int)
        # colours along the feather
        C = np.zeros((n, ns, nw, 3))
        for i in range(n):
            st = stops[i % len(stops)]; xs = np.array([q[0] for q in st], float); cs = lin(np.array([q[1] for q in st], float))
            for k in range(3):
                # the inner vane runs a little behind the outer one, as in the art
                for j, w in enumerate(self.w):
                    C[i, :, j, k] = np.interp(np.clip(self.s + 0.07 * w, 0, 1), xs, cs[:, k])
        self.C = C
    def faces(self, base):
        idx = base + np.arange(self.F * self.ns * self.nw).reshape(self.F, self.ns, self.nw)
        return np.stack([idx[:, :-1, :-1], idx[:, :-1, 1:], idx[:, 1:, 1:], idx[:, 1:, :-1]], -1).reshape(-1, 4)
    def uv(self, nvar=6):
        u = (self.w * 0.5 + 0.5)[None, None, :]; v = self.s[None, :, None]
        U = (self.variant[:, None, None] + 0.004 + 0.992 * u) / nvar
        return np.stack([np.broadcast_to(U, (self.F, self.ns, self.nw)), np.broadcast_to(v, (self.F, self.ns, self.nw))], -1).reshape(-1, 2)
    soft = 1.0
    def color(self):
        c = self.C.reshape(-1, 3); return np.concatenate([c, np.full((len(c), 1), self.soft)], 1)
    def verts(self, root, D, B, N, bend, side=0.0, twist=0.0, curl_gain=1.0, scale=1.0, flutter=None, swirl=None):
        """bend: total out-of-plane turn at the tip (rad, + towards N); side: extra in-plane sway of the tip (rad, + to the leading side)"""
        n = self.F; s = self.s; sm = 0.5 * (s[1:] + s[:-1]); ds = np.diff(s)
        f = lambda v: np.broadcast_to(np.asarray(v, float), (n,))[:, None]
        cu = f(self.curl) * f(curl_gain); bd = f(bend); sd = f(side)
        psi = lambda x: cu * (x ** 2.5 - 0.15 * np.sin(PI * x)) + sd * x * x
        bet = lambda x: bd * (0.30 * x + 0.70 * x * x) + (0 if flutter is None else flutter[:, None] * np.sin(PI * 1.5 * x) * x)
        def tang(x):
            a, b = psi(x)[..., None], bet(x)[..., None]
            h = np.cos(a) * D[:, None] + np.sin(a) * B[:, None]
            return np.cos(b) * h + np.sin(b) * N[:, None], h, a, b
        T, _, _, _ = tang(sm[None]); step = T * ds[None, :, None] * (self.L * np.broadcast_to(scale, (n,)))[:, None, None]
        c = np.concatenate([np.zeros((n, 1, 3)), np.cumsum(step, 1)], 1) + root[:, None]
        T, h, a, b = tang(s[None])
        up = -np.sin(b) * h + np.cos(b) * N[:, None]; bb = -np.sin(a) * D[:, None] + np.cos(a) * B[:, None]
        tw = (f(twist) * s[None])[..., None]
        bt = np.cos(tw) * bb + np.sin(tw) * up; ut = np.cos(tw) * up - np.sin(tw) * bb
        w = self.w[None, None, :, None]; half = np.where(self.w >= 0, self.WL[:, None], self.WT[:, None]) * np.broadcast_to(scale, (n,))[:, None]
        off = half[:, None, :, None] * self.p[None, :, None, None] * w
        cam = -(self.camber[:, None, None, None]) * np.abs(w) ** 1.8 * half[:, None, :, None] * self.p[None, :, None, None]
        return (c[:, :, None] + off * bt[:, :, None] + cam * ut[:, :, None]).reshape(-1, 3)

# ---------------------------------------------------------------- tubes and balls
def loft(C, X, Z, RX, RZ, nu, shape=None):
    """rings around the centres C (m,3) with axes X (right) and Z (dorsal); u = 0 at the dorsal line.  returns (m,nu,3)"""
    th = np.arange(nu) / nu * 2 * PI
    s, c = np.sin(th), np.cos(th)
    if shape is not None: s, c = shape(s, c)
    return C[:, None] + (RX[:, None] * s[None])[..., None] * X[:, None] + (RZ[:, None] * c[None])[..., None] * Z[:, None]
def loft_faces(m, nu, base):
    i = base + np.arange(m * nu).reshape(m, nu); j = np.roll(i, -1, 1)
    return np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)
def ball(nv=18, nu=28):
    """unit sphere as a loft along y (pole to pole), v = 0 at +y"""
    v = np.linspace(0, PI, nv); th = np.arange(nu) / nu * 2 * PI
    v[0] = 1e-3; v[-1] = PI - 1e-3
    return np.stack([np.sin(v)[:, None] * np.sin(th)[None], np.repeat(np.cos(v)[:, None], nu, 1), np.sin(v)[:, None] * np.cos(th)[None]], -1)
