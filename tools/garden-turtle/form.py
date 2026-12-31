"""形をつくる道具（numpy だけ）。なめらかにつながる立体を「面までの距離」で考えて、最後に網の目（メッシュ）へ直す。"""
import numpy as np

F32 = np.float32


def vec(*v):
    return np.array(v, F32)


def unit(v):
    v = np.asarray(v, F32)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def ease(x, a=0.0, b=1.0):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def turn(axis, angle):
    """軸 axis（'x' 'y' 'z'）のまわりの回転"""
    c, s = np.cos(angle), np.sin(angle)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis], F32)


# ─── 面までの距離（中が負） ───
def ball(p, at, r):
    return np.linalg.norm(p - at, axis=-1) - r


def egg(p, at, radii, frame=None):
    """だ円体。frame は、だ円体の軸の向き（3×3 の列が軸）"""
    q = p - at
    if frame is not None:
        q = q @ frame
    radii = np.asarray(radii, F32)
    k0 = np.linalg.norm(q / radii, axis=-1)
    k1 = np.linalg.norm(q / (radii * radii), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def stick(p, a, b, ra, rb):
    """太さの変わる棒。もどり値は（距離、a から b への割合）"""
    d = b - a
    t = np.clip(((p - a) @ d) / float(d @ d), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * d, axis=-1) - mix(ra, rb, t), t


def path(p, points, radii):
    """折れ線にそった管。もどり値は（距離、道のりの割合 0〜1、軸からのずれ）"""
    best, where, off = None, None, None
    n = len(points) - 1
    for i in range(n):
        a, b = np.asarray(points[i], F32), np.asarray(points[i + 1], F32)
        d = b - a
        t = np.clip(((p - a) @ d) / float(d @ d), 0, 1)
        o = p - a - t[..., None] * d
        k = np.linalg.norm(o, axis=-1) - mix(radii[i], radii[i + 1], t)
        if best is None:
            best, where, off = k, (i + t) / n, o
        else:
            near = k < best
            best = np.where(near, k, best)
            where = np.where(near, (i + t) / n, where)
            off = np.where(near[..., None], o, off)
    return best, where, off


def ring(p, at, axis, r, tube):
    """輪（まぶたなど）"""
    q = p - at
    h = q @ axis
    flat = np.linalg.norm(q - h[..., None] * axis, axis=-1) - r
    return np.hypot(flat, h) - tube


def join(a, b, k):
    """なめらかにつなぐ"""
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def carve(a, b, k):
    """a から b をなめらかにくり抜く"""
    return -join(-a, b, k)


# ─── ゆらぎ ───
def noise(p, scale, seed=0, octaves=1, rough=0.5):
    """なめらかなでたらめ模様（だいたい -1〜1）"""
    total, gain, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        q = np.asarray(p, np.float64) * scale * 2 ** o + 37.7 * (seed + o)
        i = np.floor(q).astype(np.int64)
        f = q - i
        f = f * f * f * (f * (f * 6 - 15) + 10)
        value = 0.0
        for c in range(8):
            corner = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
            j = i + corner
            h = (j[..., 0] * 73856093) ^ (j[..., 1] * 19349663) ^ (j[..., 2] * 83492791) ^ (seed * 2654435)
            h = (h ^ (h >> 13)) * 1274126177 & 0x7fffffff
            w = np.prod(np.where(corner, f, 1 - f), axis=-1)
            value = value + w * ((h % 65536) / 32767.5 - 1)
        total, norm = total + value * gain, norm + gain
        gain *= rough
    return (total / norm).astype(F32)


# ─── 網の目 ───
def skin(field, low, high, step):
    """field(点) が 0 になる面を、四角い網の目に直す（点は、網目の1ますに1つ）"""
    low, high = np.asarray(low, F32), np.asarray(high, F32)
    n = np.ceil((high - low) / step).astype(int) + 1
    axes = [low[i] + step * np.arange(n[i], dtype=F32) for i in range(3)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), -1)
    f = np.concatenate([field(part) for part in np.array_split(grid, max(1, grid[..., 0].size // 1500000))], 0).astype(F32)
    inside = f < 0
    cell = tuple(k - 1 for k in f.shape)
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    pick = lambda a, c: a[c[0]:c[0] + cell[0], c[1]:c[1] + cell[1], c[2]:c[2] + cell[2]]
    count = sum(pick(inside, c).astype(np.int8) for c in corners)
    live = (count > 0) & (count < 8)
    where = np.argwhere(live)
    index = np.full(cell, -1, np.int64)
    index[live] = np.arange(len(where))
    total, hits = np.zeros((len(where), 3), np.float64), np.zeros(len(where))
    for a in corners:
        for axis in range(3):
            if a[axis]:
                continue
            b = list(a)
            b[axis] = 1
            fa, fb = pick(f, a)[live], pick(f, b)[live]
            cross = (fa < 0) != (fb < 0)
            t = np.where(cross, fa / np.where(fa == fb, 1, fa - fb), 0)
            point = np.array(a, float) + np.outer(t, np.eye(3)[axis])
            total[cross] += point[cross]
            hits += cross
    verts = low + step * (where + total / hits[:, None])
    faces = []
    for axis in range(3):
        u, v = (axis + 1) % 3, (axis + 2) % 3
        a = [slice(1, -1)] * 3
        a[axis] = slice(0, f.shape[axis] - 1)
        b = [slice(1, -1)] * 3
        b[axis] = slice(1, f.shape[axis])
        sa, sb = inside[tuple(a)], inside[tuple(b)]
        edge = np.argwhere(sa != sb)
        if not len(edge):
            continue
        base = edge.copy()
        base[:, u] += 1
        base[:, v] += 1
        quad = []
        for du, dv in ((0, 0), (-1, 0), (-1, -1), (0, -1)):
            c = base.copy()
            c[:, u] += du
            c[:, v] += dv
            quad.append(index[c[:, 0], c[:, 1], c[:, 2]])
        quad = np.stack(quad, 1)
        flip = sa[tuple(edge.T)]
        quad[~flip] = quad[~flip][:, ::-1]
        faces.append(quad)
    return verts.astype(F32), np.concatenate(faces)


def weave(rows, cols, closed=True):
    """rows×cols に並んだ点を、四角の面でつなぐ。closed なら横にひとまわり"""
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols if closed else cols - 1), indexing='ij')
    k = (j + 1) % cols
    return np.stack([i * cols + j, (i + 1) * cols + j, (i + 1) * cols + k, i * cols + k], -1).reshape(-1, 4)


def normals(verts, faces):
    n = np.zeros_like(verts, np.float64)
    a, b, c, d = (verts[faces[:, i]] for i in range(4))
    face = np.cross(c - a, d - b)
    for i in range(4):
        for k in range(3):
            n[:, k] += np.bincount(faces[:, i], face[:, k], len(verts))
    return unit(n).astype(F32)
