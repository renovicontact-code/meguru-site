"""元のイラストを切り分けて動かし、ドット絵のコマにする道具（pixel_from_art.py が使う）。
要るもの：numpy・scipy・scikit-learn・opencv-python-headless
座標は 2 つ。src … 元のイラストの画素 ／ ドット … 作業用画面の背景の 1 ドット（コマはその D 倍の細かさで描く）
"""
import math
from functools import lru_cache

import cv2
import numpy as np
from scipy import ndimage as nd
from sklearn.cluster import KMeans

D = 2   # 背景の 1 ドットを、相棒では縦横いくつに分けて描くか
SS = 6  # コマの 1 画素を、何画素ぶんで描いてからまとめるか
cv2.setNumThreads(1)  # 相棒と場面ごとに、別の処理として並べて作るので
CHROMA = np.array([1, 1.7, 1.7])  # 色を選ぶとき、色みの違いを明るさの違いより重く見る

_M1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]])
_M2 = np.array([[.2104542553, .793617785, -.0040720468], [1.9779984951, -2.428592205, .4505937099], [.0259040371, .7827717662, -.808675766]])


def oklab(rgb):
    rgb = np.asarray(rgb, float)
    return np.cbrt(np.where(rgb <= .04045, rgb / 12.92, ((np.maximum(rgb, 0) + .055) / 1.055) ** 2.4) @ _M1.T) @ _M2.T


def unlab(lab):
    c = np.clip(((lab @ np.linalg.inv(_M2).T) ** 3) @ np.linalg.inv(_M1).T, 0, 1)
    return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)


def hexc(s):
    return np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


def shift(x, y): return np.array([[1, 0, x], [0, 1, y], [0, 0, 1.]])
def scale(x, y): return np.diag([x, y, 1.])


def spin(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.]])


def about(pivot, rot=0.0, sx=1.0, sy=1.0, move=(0, 0)):
    """pivot を中心に、のびちぢみ → 回転。そのあと move だけずらす（src の座標）"""
    return shift(pivot[0] + move[0], pivot[1] + move[1]) @ spin(rot) @ scale(sx, sy) @ shift(-pivot[0], -pivot[1])


@lru_cache(64)
def soft(shape, poly, feather):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.array(poly, np.int32)], 255)
    return cv2.GaussianBlur(m.astype(np.float32) / 255, (0, 0), feather)


@lru_cache(4)
def grid(h, w):
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    return xx, yy


class Art:
    """元のイラスト（色に透明度を掛けた RGBA、0〜1）"""

    def __init__(self, px): self.px = px

    @staticmethod
    def open(path, width=None):
        im = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)[..., [2, 1, 0, 3]].astype(np.float32) / 255
        im[..., :3] *= im[..., 3:]
        if width and im.shape[1] != width:
            im = np.clip(cv2.resize(im, (width, round(im.shape[0] * width / im.shape[1])), interpolation=cv2.INTER_CUBIC), 0, 1)
        return Art(im)

    def mask(self, *polys, feather=1.5):
        m = np.zeros(self.px.shape[:2], np.uint8)
        for poly in polys:
            cv2.fillPoly(m, [np.round(np.array(poly)).astype(np.int32)], 255)
        m = m.astype(np.float32) / 255
        return cv2.GaussianBlur(m, (0, 0), feather) if feather else m

    def cut(self, *polys, feather=1.5): return Art(self.px * self.mask(*polys, feather=feather)[..., None])
    def drop(self, *polys, feather=1.5): return Art(self.px * (1 - self.mask(*polys, feather=feather)[..., None]))
    def over(self, top): return Art(top.px + self.px * (1 - top.px[..., 3:]))
    def shade(self, k): return Art(self.px * np.array([k, k * .97, k * 1.02, 1], np.float32))

    def move(self, m):
        h, w = self.px.shape[:2]
        return Art(cv2.warpAffine(self.px, m[:2], (w, h), flags=cv2.INTER_LINEAR, borderValue=0))

    def heal(self, *polys, grow=6, fill=False):
        """切り取ったところを、まわりの色でうめる。fill … 透けているところも塗る"""
        k = 4
        h, w = self.px.shape[:2]
        m = cv2.dilate((self.mask(*polys, feather=0) > .5).astype(np.uint8), np.ones((grow, grow), np.uint8))
        a = self.px[..., 3]
        rgb = np.where(a[..., None] > .02, self.px[..., :3] / np.maximum(a[..., None], .02), 0)
        size = (w // k, h // k)
        small = cv2.resize((np.clip(rgb, 0, 1) * 255).astype(np.uint8), size, interpolation=cv2.INTER_AREA)
        hole = cv2.resize(m * 255, size, interpolation=cv2.INTER_AREA) > 0
        empty = cv2.resize(a, size, interpolation=cv2.INTER_AREA) < .98
        full = cv2.inpaint(small, ((hole | empty) * 255).astype(np.uint8), 6, cv2.INPAINT_TELEA)
        full = cv2.resize(cv2.GaussianBlur(full, (0, 0), 1.5), (w, h), interpolation=cv2.INTER_CUBIC).astype(np.float32) / 255
        s = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.5)[..., None]
        out = self.px.copy()
        if fill:
            out[..., 3:] = np.maximum(out[..., 3:], s)
        out[..., :3] = out[..., :3] * (1 - s) + full * out[..., 3:] * s
        return Art(out)

    def _lay(self, out, m, col):
        out[..., :3] = out[..., :3] * (1 - m) + hexc(col) * out[..., 3:] * m

    def lids(self, eyes, how='shut', wide=1.26):
        """まぶた。目のところをまわりの肌の色でうめてから、まつげの線を引く。
        eyes … (中心x, 中心y, 横の半径, 縦の半径, 傾き, まつげの色)、wide … うめる幅（はねたまつげが長い目では広く）
        how … shut 閉じる ／ smile にっこり閉じる ／ down 下を見る（目を、下のふちにそろえて縦に縮める）"""
        a = np.linspace(0, math.tau, 40, endpoint=False)
        turn = lambda eye, x, y: np.stack([eye[0] + x * math.cos(eye[4]) - y * math.sin(eye[4]), eye[1] + x * math.sin(eye[4]) + y * math.cos(eye[4])], -1)
        out = self.heal(*[turn(eye, wide * eye[2] * np.cos(a), 1.24 * eye[3] * np.sin(a)) for eye in eyes]).px
        t = np.linspace(-1, 1, 24)
        for eye in eyes:
            rx, ry = eye[2:4]
            y = {'shut': .10 * ry + .42 * ry * (1 - t ** 2), 'smile': .30 * ry - .55 * ry * (1 - t ** 2)}.get(how)
            if how == 'down':
                patch = self.cut(turn(eye, .97 * wide * rx * np.cos(a), 1.2 * ry * np.sin(a)), feather=5)
                foot = eye[0] - ry * .9 * math.sin(eye[4]), eye[1] + ry * .9 * math.cos(eye[4])
                out = Art(out).over(patch.move(about(foot, 0, 1, .66))).px
                continue
            line = np.zeros(out.shape[:2], np.uint8)
            cv2.polylines(line, [np.round(turn(eye, t * rx * .98, y) * 8).astype(np.int32)], False, 255, max(13, round(ry * .24)), cv2.LINE_AA, 3)
            self._lay(out, line.astype(np.float32)[..., None] / 255, eye[5])
        return Art(out)

    def ribbon(self, pts, col='#f0508a', light='#ff9cc4', dark='#a82a5c', width=46, inside=True):
        """頭に巻いたヘッドバンド。pts … 額を通る線"""
        out = self.px.copy()
        t = np.linspace(0, 1, 60)
        x = np.interp(t, np.linspace(0, 1, len(pts)), [p[0] for p in pts])
        y = np.interp(t, np.linspace(0, 1, len(pts)), [p[1] for p in pts])
        k = np.ones(9) / 9
        x, y = (np.convolve(np.pad(v, 4, 'edge'), k, 'valid') for v in (x, y))
        for w_, dy, c in ((width + 16, 0, dark), (width, 0, col), (width * .32, -width * .22, light)):
            m = np.zeros(out.shape[:2], np.uint8)
            cv2.polylines(m, [np.round(np.stack([x, y + dy], -1) * 8).astype(np.int32)], False, 255, round(w_), cv2.LINE_AA, 3)
            self._lay(out, m.astype(np.float32)[..., None] / 255, c)
        return Art(out)

    def bend(self, *waves):
        """やわらかく曲げる。waves … (根もと, 先, 先の動き, 効かせる範囲の多角形)"""
        h, w = self.px.shape[:2]
        xx, yy = grid(h, w)
        dx, dy = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
        for (x0, y0), (x1, y1), (mx, my), poly in waves:
            ax, ay = x1 - x0, y1 - y0
            t = np.clip(((xx - x0) * ax + (yy - y0) * ay) / (ax * ax + ay * ay), 0, 1.15) ** 1.5 * soft((h, w), tuple(poly), 14)
            dx += t * mx
            dy += t * my
        return Art(cv2.remap(self.px, xx - dx, yy - dy, cv2.INTER_LINEAR, borderValue=0))


class Paint:
    """道具を描く筆。座標はドット。m … その座標をさらに動かす行列"""

    def __init__(self, w, h, m=None):
        self.k, self.m = SS * D, np.eye(3) if m is None else m
        self.px = np.zeros((h * self.k, w * self.k, 4), np.float32)

    def _lay(self, pts, col, pad, fn):
        """pts のまわりだけを塗る（全体を塗り直すと遅いので）"""
        q = pts // 16
        x0, y0 = np.maximum(q.min(0) - pad, 0)
        x1, y1 = np.minimum(q.max(0) + pad + 2, self.px.shape[1::-1])
        if x1 <= x0 or y1 <= y0:
            return
        m = np.zeros((y1 - y0, x1 - x0), np.uint8)
        fn(m, pts - np.array([x0, y0]) * 16)
        m = m.astype(np.float32)[..., None] / 255
        part = self.px[y0:y1, x0:x1]
        part *= 1 - m
        part[..., :3] += m * hexc(col)
        part[..., 3:] += m

    def _pts(self, pts):
        p = np.concatenate([np.array(pts, float), np.ones((len(pts), 1))], 1) @ self.m.T
        return np.round(p[:, :2] * self.k * 16).astype(np.int32)

    def poly(self, pts, col, line=None, width=.55):
        self._lay(self._pts(pts), col, 2, lambda m, q: cv2.fillPoly(m, [q.astype(np.int32)], 255, cv2.LINE_AA, 4))
        if line:
            self.line(list(pts) + [pts[0]], line, width)

    def line(self, pts, col, width=.6):
        w = max(1, round(width * self.k))
        self._lay(self._pts(pts), col, w + 2, lambda m, q: cv2.polylines(m, [q.astype(np.int32)], False, 255, w, cv2.LINE_AA, 4))

    def disc(self, x, y, rx, ry, col, line=None, width=.55):
        self.poly([(x + rx * math.cos(a), y + ry * math.sin(a)) for a in np.linspace(0, math.tau, 48, endpoint=False)], col, line, width)

    def box(self, x0, y0, x1, y1, col, line=None, width=.55):
        self.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], col, line, width)


def shrink(px, line):
    """SS × SS 画素を 1 画素にまとめる。line … 細い線を残す強さ（まわりより暗い画素を重く見る）"""
    h, w = px.shape[0] // SS, px.shape[1] // SS
    cells = px.reshape(h, SS, w, SS, 4).transpose(0, 2, 1, 3, 4).reshape(h, w, SS * SS, 4)
    al = cells[..., 3].mean(-1)
    out = np.zeros((h, w, 4), np.float32)
    on = al > .02
    c = cells[on]
    col = c[..., :3].sum(1) / np.maximum(c[..., 3].sum(1), 1e-4)[:, None]
    flat = c[..., :3] / np.maximum(c[..., 3:], 1e-3)
    luma = np.array([.3, .6, .1], np.float32)
    n = SS * SS // 4
    idx = np.argpartition(flat @ luma + (c[..., 3] < .5) * 9, n, -1)[:, :n]
    dark = np.take_along_axis(flat, idx[..., None], 1).mean(1)
    t = np.clip(((col - dark) @ luma - .08) / .25, 0, 1)[:, None] * line
    out[on, :3] = np.clip(col * (1 - t) + dark * t, 0, 1)
    out[..., 3] = al
    return out


CROSS = nd.generate_binary_structure(2, 1)


class Cell:
    """コマ 1 枚。大きさと位置はドットで指定する"""

    def __init__(self, w, h, ground, k):
        self.w, self.h, self.ground, self.k = w, h, ground, k  # k … src の 1 画素が何ドットか
        self.body, self.layers, self.shade = np.eye(3), [], None

    def place(self, base, at, rot=0.0, sx=1.0, sy=1.0):
        """体の基準点 base（src）を、コマの at（ドット）に置く"""
        self.body = shift(*at) @ spin(rot) @ scale(self.k * sx, self.k * sy) @ shift(-base[0], -base[1])
        return self

    def at(self, p, m=None):
        """src の点が、コマのどこ（ドット）になるか"""
        q = self.body @ (np.eye(3) if m is None else m) @ np.array([p[0], p[1], 1.])
        return q[0], q[1]

    def put(self, art, m=None, rim=0.0, free=False):
        """m … 体の中での動き（src の座標）。free … m をそのままドットへの行列として使う。rim … 重なったふちに引く線の濃さ"""
        full = scale(SS * D, SS * D) @ (m if free else self.body @ (np.eye(3) if m is None else m))
        k = math.sqrt(abs(np.linalg.det(full[:2, :2])))
        src = cv2.GaussianBlur(art.px, (0, 0), .45 / k) if k < .75 else art.px
        big = cv2.warpAffine(src, full[:2], (self.w * SS * D, self.h * SS * D), flags=cv2.INTER_LINEAR, borderValue=0)
        self.layers.append((shrink(big, .5), rim, False))
        return self

    def draw(self, fn, src=False):
        """道具を描く。src … 体の座標（src）で描く"""
        p = Paint(self.w, self.h, self.body if src else None)
        fn(p)
        self.layers.append((shrink(p.px, .25), 0, True))
        return self

    def wipe(self, y):
        """ここまでに重ねた絵の、y（ドット）より下を消す（机のうしろに隠れるところ）"""
        for px, _, _ in self.layers:
            px[round(y * D):] = 0
        return self

    def shadow(self, half, x=None):
        self.shade = (self.w / 2 if x is None else x, half)
        return self

    def flat(self, rim=.60):
        """重ねて 1 枚にする。相棒の輪郭は、その場の色を暗くした線にする"""
        size = (self.h * D, self.w * D)
        lab, mask, prop = np.zeros(size + (3,)), np.zeros(size, bool), np.zeros(size, bool)
        for px, edge, tool in self.layers:
            m = px[..., 3] > .5
            c = oklab(px[..., :3])
            inner = nd.binary_erosion(m, CROSS, border_value=1)
            if edge:
                e = m & ~inner & mask
                c[e] *= [1 - edge, 1.08, 1.08]
            lab[m] = c[m]
            mask |= m
            prop[m] = tool
        mask &= nd.convolve(mask.astype(int), np.ones((3, 3), int), mode='constant') > 1  # 1 画素だけ離れた粒は消す
        e = mask & ~nd.binary_erosion(mask, CROSS, border_value=1) & ~prop
        dark = lab[e] * [rim, 1.15, 1.15]
        dark[:, 0] = np.minimum(dark[:, 0], .56)
        lab[e] = dark
        return lab, mask, prop


def palette(pts, k):
    if not len(pts):
        return np.zeros((1, 3))
    rng = np.random.default_rng(3)
    if len(pts) > 60000:
        pts = pts[rng.choice(len(pts), 60000, False)]
    k = min(k, len(np.unique(pts.round(4), axis=0)))
    return KMeans(k, n_init=2, random_state=1).fit(pts * CHROMA).cluster_centers_


def nearest(pts, pal):
    out = np.empty((len(pts), 3))
    for i in range(0, len(pts), 40000):
        p = pts[i:i + 40000] * CHROMA
        out[i:i + 40000] = pal[((p[:, None] - pal[None]) ** 2).sum(-1).argmin(1)]
    return (np.clip(unlab(out / CHROMA), 0, 1) * 255).round().astype(np.uint8)


def render(cells, pal=None, k=(44, 26)):
    """コマをまとめて、同じ色数にそろえて塗る。pal … すでに決めた色"""
    flat = [c.flat() for c in cells]
    pal = pal or [palette(np.concatenate([lab[m & (p == tool)] for lab, m, p in flat]), n) for tool, n in ((False, k[0]), (True, k[1]))]
    out = []
    for c, (lab, mask, prop) in zip(cells, flat):
        px = np.zeros((c.h * D, c.w * D, 4), np.uint8)
        for tool in (False, True):
            m = mask & (prop == tool)
            px[m, :3] = nearest(lab[m], pal[tool])
        px[mask, 3] = 255
        if c.shade:
            x, half = c.shade
            for i, f in enumerate((.74, .86, .94, .98, 1, 1, .98, .92, .84, .70)):
                row = px[c.ground * D - 6 + i, max(0, round((x - half * f) * D)):max(0, round((x + half * f) * D))]
                row[row[:, 3] == 0] = (10, 22, 44, 105)
        out.append(px)
    return out, pal
