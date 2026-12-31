"""Helpers for the composer (numpy + cv2 only).  Everything in linear light, float32, premultiplied alpha.

The short way, together with world/ (camera.py, world.py), frame number n = 0..449:

    from back_lib import Back
    B = Back()
    a = B.layer('fly', n, camera, 'wide')           # W x H x 4 layer of the dragon (None before frame 168 and after 268), motion blur of path and camera included
    a = B.layer('feather', n, camera, 'wide')       # the feather, frames 282..449, already pushed in between the blades of grass after the landing
    m, x0, y0, k = B.shadow(n)                      # its small shadow on the grass (None while it is too high): w.cover(t, m, x0, y0, k)
    img = w.compose(n, far=a if 219 <= n < 270 else None, near=None if 219 <= n < 270 else a, shadows=[...])
    img = B.petal(k, turn, 26)                      # a tumbling petal (kind 0..3, turn = turns so far, 26 px long); its middle is the middle of the crop
  so that the dragon melts into the glow (from 8.0 s on), give a function instead of the layer; it takes the colour of the sky from the picture itself:
    far = lambda img, n: B.layer('fly', n, camera, 'wide', sky=img)

The long way:

    rgba, ax, ay, m = B.fly(n)                      # crop, anchor pixel, its row of fly.json
    a = place(rgba, ax, ay, m['ppa'], m['x'], m['y'], (cx, cy, w), W, H, blur=(bx, by))
        (cx, cy, w) = camera window in art px;  blur = motion of the anchor on the output in px per frame (it is halved here: 180 degree shutter)
    img = over(a, background)
"""
import json, os, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'; FPS = 30.
def dec(c):
    c = np.asarray(c, np.float32); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4).astype(np.float32)
def enc(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - .055).astype(np.float32)
def ease(a, b, v): v = np.clip((np.asarray(v, float) - a) / (b - a), 0, 1); return v * v * (3 - 2 * v)
def load(path):
    """16-bit PNG, straight alpha, sRGB -> linear premultiplied float32 RGBA"""
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535; a = a[..., [2, 1, 0, 3]]; return np.concatenate([dec(a[..., :3]) * a[..., 3:], a[..., 3:]], -1)
def over(layer, bg): return layer[..., :3] + bg * (1 - layer[..., 3:])
def streak(img, bx, by, shutter=.5):
    """straight motion blur of a premultiplied layer; (bx, by) = motion in px per frame"""
    lx, ly = bx * shutter, by * shutter; n = float(np.hypot(lx, ly))
    if n < .6: return img
    r = int(np.ceil(n / 2)) + 1; k = np.zeros((2 * r + 1, 2 * r + 1), np.float32); m = int(np.ceil(n * 4)) + 1
    for u in np.linspace(-.5, .5, m):                                      # anti-aliased line
        x, y = r + u * lx, r + u * ly; i, j = int(np.floor(x)), int(np.floor(y)); f, g = x - i, y - j
        for q, p, w in ((j, i, (1 - f) * (1 - g)), (j, i + 1, f * (1 - g)), (j + 1, i, (1 - f) * g), (j + 1, i + 1, f * g)):
            if 0 <= q <= 2 * r and 0 <= p <= 2 * r: k[q, p] += w
    return cv2.filter2D(img, -1, k / k.sum(), borderType=cv2.BORDER_CONSTANT)
def place(rgba, ax, ay, ppa, x, y, cam, W, H, blur=(0, 0), scale=1.0):
    """put a crop on the output: its anchor pixel goes to art point (x, y).  scale > 1 enlarges the layer about its anchor"""
    cx, cy, w = cam; s = W / w; r = s / ppa * scale; ox = (x - (cx - w / 2)) * s - (ax * r); oy = (y - (cy - H / s / 2)) * s - (ay * r); src = rgba
    if r < .75:                                                                 # area average first, then a sub-pixel shift
        h2, w2 = max(1, int(np.ceil(rgba.shape[0] * r))), max(1, int(np.ceil(rgba.shape[1] * r))); M = np.array([[r, 0, .5 * r - .5], [0, r, .5 * r - .5]], np.float32); sg = .42 * np.sqrt(max(1 / r ** 2 - 1, 0))
        src = cv2.warpAffine(cv2.GaussianBlur(rgba, (0, 0), sg) if sg > .3 else rgba, M, (w2 + 2, h2 + 2), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT); r2 = 1.0
    else: r2 = r
    if blur[0] or blur[1]:
        p = int(np.ceil(max(abs(blur[0]), abs(blur[1])) * .25 / r2)) + 2; src = cv2.copyMakeBorder(src, p, p, p, p, cv2.BORDER_CONSTANT, value=0); src = streak(src, blur[0] / r2, blur[1] / r2); ox -= p * r2; oy -= p * r2
    M = np.array([[r2, 0, ox + .5 * r2 - .5], [0, r2, oy + .5 * r2 - .5]], np.float32); return cv2.warpAffine(src, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
def paste(img, crop, x, y, opacity=1.):
    """put a small premultiplied crop with its middle at pixel (x, y) of the picture (linear RGB, changed in place), sub-pixel exact"""
    h, w = crop.shape[:2]; X, Y = x - (w - 1) / 2, y - (h - 1) / 2; i, j = int(np.floor(X)), int(np.floor(Y)); c = cv2.warpAffine(crop, np.array([[1, 0, X - i], [0, 1, Y - j]], np.float32), (w + 1, h + 1)) * opacity
    a0, b0, a1, b1 = max(i, 0), max(j, 0), min(i + w + 1, img.shape[1]), min(j + h + 1, img.shape[0])
    if a1 > a0 and b1 > b0: c = c[b0 - j:b1 - j, a0 - i:a1 - i]; img[b0:b1, a0:a1] = c[..., :3] + img[b0:b1, a0:a1] * (1 - c[..., 3:])
    return img
def shift(kind, t):
    """small shift of the flying dragon in art px, per format: in wide to the left, so that head and wings stand against the open sky and not against the leaves; in tall to the right, so that no phone cuts off its left wing"""
    return float(-34 * (ease(5.85, 6.35, t) - ease(7.0, 7.95, t)) if kind == 'wide' else 24 * (ease(5.75, 6.2, t) - ease(6.75, 7.45, t)))
class Back:
    def __init__(self):
        g = lambda n: json.load(open(HERE + n)) if os.path.exists(HERE + n) else dict(frames={}); self.fly_info, self.feather_info = g('fly.json'), g('feather.json'); self.fm, self.em = ({int(k): v for k, v in d['frames'].items()} for d in (self.fly_info, self.feather_info)); self._g = None
    def _get(self, d, f): m = d[f]; return load(HERE + m['file']), m['ax'], m['ay'], m
    def fly(self, f): return self._get(self.fm, f)
    def feather(self, f): return self._get(self.em, f)
    def _maps(self):
        if self._g is None: self._g = {k: cv2.imread(HERE + v['file'], 0).astype(np.float32) / 255 for k, v in self.feather_info['ground'].items()}
        return self._g
    def layer(self, what, n, camera, kind, scale=1.0, dx=0., dy=0., move=None, sky=None):
        """the finished layer of frame n in the window of the film; None where there is nothing.  what: 'fly' or 'feather'.  (dx, dy): shift in art px;  move(n) -> (dx, dy): a shift that changes with time (its blur is added);
        sky: the picture behind it (linear RGB, same size): the far dragon takes on its colour by the amount 'haze' of fly.json"""
        d = self.fm if what == 'fly' else self.em
        if n not in d: return None
        W, H = camera.size(kind, scale); t = n / FPS; rgba, ax, ay, m = self._get(d, n); td = (lambda q: shift(kind, q / FPS)) if what == 'fly' else (lambda q: 0.); mv0 = move or (lambda q: (dx, dy)); mv = lambda q: (mv0(q)[0] + td(q), mv0(q)[1]); a0, a1 = mv(n - .5), mv(n + .5); sx, sy = mv(n); x, y = m['x'] + sx, m['y'] + sy; cx, cy, w = map(float, camera.window(kind, t)[:3]); k = W / w
        gx, gy = camera.drift(kind, t, x, y, scale); a = place(rgba, ax, ay, m['ppa'], x, y, (cx, cy, w), W, H, blur=((m['vx'] + a1[0] - a0[0]) * k + float(gx), (m['vy'] + a1[1] - a0[1]) * k + float(gy)))
        if what == 'fly' and sky is not None and m.get('haze', 0) > 0:
            u, v, q = int((x - cx) * k + W / 2), int((y - cy) * k + H / 2), int(max(m['span'] * k * .8, 14)); c = sky[max(v - q, 0):v + q, max(u - q, 0):u + q].reshape(-1, 3); a = a.copy(); a[..., :3] = a[..., :3] * (1 - m['haze']) + (c.mean(0) if len(c) else 1.) * m['haze'] * a[..., 3:]
        if what == 'fly' and m.get('opacity', 1) < 1: a = a * m['opacity']
        if what == 'feather' and t > 13.03:                                     # blades of grass in front of it, with their small shade
            g = self.feather_info['ground']['blades']; q = float(ease(13.03, 13.2, t)); b = self._maps()['blades']; c = self._put(cv2.GaussianBlur(b, (0, 0), 5), g['x0'] - 1.6, g['y0'] + .3, g['ppa'], (cx, cy, w), W, H) * q; a[..., :3] *= 1 - .38 * c[..., None] * np.array((1, .95, .75), np.float32); a *= 1 - (self._put(b, g['x0'], g['y0'], g['ppa'], (cx, cy, w), W, H) * q)[..., None]
        return a
    @staticmethod
    def _put(m, x0, y0, ppa, cam, W, H):
        cx, cy, w = cam; s = W / w; r = s / ppa; m = cv2.GaussianBlur(m, (0, 0), .42 * np.sqrt(1 / r ** 2 - 1)) if r < .75 else m; return cv2.warpAffine(m, np.array([[r, 0, (x0 - cx + w / 2) * s + .5 * r - .5], [0, r, (y0 - cy + H / s / 2) * s + .5 * r - .5]], np.float32), (W, H), flags=cv2.INTER_LINEAR)
    PIN = (.614, .677, .474, .718)                                              # part of the turn that happens in the plane of the picture, per kind
    def petal(self, k, turn, size):
        """a tumbling petal or down feather: kind 0..3 (see petals.json), turn = turns so far (float; growing = clockwise), size = length in output px (best 10..70).  Linear, premultiplied, square crop, anchor = its middle.
        The two neighbouring poses are turned towards each other before they are blended, so slow tumbling neither steps nor ghosts.  Put it on the picture with paste(), blur it before with streak()"""
        if not hasattr(self, '_p'): self._p = {}
        if k not in self._p:
            a = load(HERE + 'petals/atlas.png')[96 * k:96 * k + 96]; self._p[k] = [cv2.copyMakeBorder(a[:, 96 * i:96 * i + 96], 8, 8, 8, 8, cv2.BORDER_CONSTANT, value=0) for i in range(24)]
        u = (float(turn) % 1) * 24; i = int(u) % 24; f = u - int(u); r = size / 92.; N = int(np.ceil(112 * r)) + 2; out = 0
        for j, d, w in ((i, f, 1 - f), ((i + 1) % 24, f - 1, f)):
            if w < 1e-3: continue
            q = np.radians(15 * self.PIN[k] * d); src = self._p[k][j]; src = cv2.GaussianBlur(src, (0, 0), .42 * np.sqrt(1 / r ** 2 - 1)) if r < .75 else src; c, z = np.cos(q) * r, np.sin(q) * r; m = 55.5; o = (N - 1) / 2
            out = out + w * cv2.warpAffine(src, np.array([[c, -z, o - c * m + z * m], [z, c, o - z * m - c * m]], np.float32), (N, N), flags=cv2.INTER_LINEAR)
        return out
    def shadow(self, n):
        """small shadow of the feather on the grass: mask (h x w, 0..1, strength included), art px of its top left corner, px per art px; None while the feather is too high"""
        s = self.em.get(n, {}).get('shadow'); return None if s is None else (cv2.imread(HERE + s['file'], 0).astype(np.float32) / 255, s['x0'], s['y0'], s['ppa'])
