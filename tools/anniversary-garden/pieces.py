"""飾りの部品（旗・風船・提灯・風鈴・星・睡蓮・紙の花・風車・電球・鉢植え・ケーキなど）。"""
from kit import *
import kit

SOFT = {'rose': '#ef8094', 'cream': '#fbe6c0', 'sun': '#f6bc4c', 'sky': '#88a4f8', 'coral': '#fb9f7e', 'mint': '#a2d49c', 'lilac': '#b9a2f8', 'gold': '#efb548', 'white': '#fbf0dc'}
WOOD, ROPE = '#a96a38', '#d2b47e'
up = Vector((0, 0, 1))


def r(a, b):
    return kit.rng.uniform(a, b)


def cloth(c, rough=0.75):
    return mat(SOFT.get(c, c), rough, vary=0.05, thin=0.3)


def ribbon(points, width, material, side=None):
    """リボン。points をたどる帯。side は帯の幅の向き（省くと自動）"""
    verts, faces = [], []
    n = len(points)
    for i, p in enumerate(points):
        w = side[i] if isinstance(side, list) else side
        k = width[i] if isinstance(width, list) else width
        verts += [p - w * k / 2, p, p + w * k / 2]
    for i in range(n - 1):
        for j in (0, 1):
            a = i * 3 + j
            faces.append((a, a + 3, a + 4, a + 1))
    return put(mesh_of('ribbon', verts, faces), material=material)


def bow(at, size, color, look=(0, -1, 0.05)):
    """ちょう結び"""
    at = Vector(at)
    q = Vector(look).to_track_quat('Z', 'Y')
    m = cloth(color, 0.5)
    for s in (-1, 1):
        pts, wid, side = [], [], []
        for i in range(25):
            t = i / 24 * math.tau
            x = s * (1 - math.cos(t)) * 0.52
            y = math.sin(t) * 0.24 + 0.10 * (1 - math.cos(t)) / 2
            pts.append(at + q @ Vector((x, y, 0.16 * (1 - math.cos(t)) / 2 + 0.05)) * size)
            wid.append(size * (0.13 + 0.34 * (1 - math.cos(t)) / 2))
            side.append(q @ Vector((0, 0.42, 0.9)).normalized())
        ribbon(pts, wid, m, side)
        pts, wid, side = [], [], []
        for i in range(13):
            t = i / 12
            pts.append(at + q @ Vector((s * (0.08 + 0.42 * t + 0.05 * math.sin(t * 6)), -1.05 * t, 0.06 + 0.05 * math.sin(t * 7 + s))) * size)
            wid.append(size * (0.13 + 0.15 * t))
            side.append(q @ Vector((1, 0.35 * s, 0.25)).normalized())
        ribbon(pts, wid, m, side)
    put(ball(), at + q @ Vector((0, 0, 0.08)) * size, (size * 0.13, size * 0.13, size * 0.15), q, m)


def swag(points, color, width=0.13):
    """布の飾り幕。両はしで寄せられた、たるみのひだがある布"""
    n, m = len(points), 26
    verts, faces = [], []
    for i, p in enumerate(points):
        t = math.sin(math.pi * i / (n - 1))
        for j in range(m + 1):
            k = j / m
            fold = math.sin(k * math.pi * 7 + 0.6 * math.sin(i * 0.3)) * 0.022 * (0.45 + 0.55 * t)
            verts.append(p + Vector((0, -0.03 - fold - 0.05 * t * math.sin(k * math.pi), 0.02 - (0.035 + width * 1.75 * t ** 0.8) * k)))
    for i in range(n - 1):
        for j in range(m):
            a = i * (m + 1) + j
            faces.append((a, a + 1, a + m + 2, a + m + 1))
    put(mesh_of('swag', verts, faces), material=cloth(color, 0.8))


def bunting(points, colors, n, size=0.2):
    line(points, 0.009, mat('#efe3c6'))
    for i in range(n):
        p, d = along(points, (i + 0.5) / n)
        w, h, lean = size * 0.46, size * 1.15, r(-0.25, 0.25)
        verts, faces = [], []
        for a in range(9):
            t = a / 8
            for b in range(5):
                u = (b / 4 - 0.5) * 2 * (1 - t) * w
                verts.append(p + d * u + Vector((0, -0.05 * math.sin(t * 2.6) * (1 + lean) - 0.02 * math.sin(u / w * 3 + i), -h * t)))
        for a in range(8):
            for b in range(4):
                q = a * 5 + b
                faces.append((q, q + 1, q + 6, q + 5))
        put(mesh_of('flag', verts, faces), material=cloth(colors[i % len(colors)]))


def balloon(at, size, color, tie=None, sway=0.12):
    at = Vector(at)
    prof = [(0, -1.22), (0.09, -1.23), (0.05, -1.15), (0.10, -1.08)] + [(math.sin(a) * (1 - 0.10 * (1 - math.cos(a)) * 0 - 0.13 * max(0, -math.cos(a)) ** 2), -math.cos(a) * (1.10 if math.cos(a) > 0 else 1.0)) for a in (i / 18 * math.pi for i in range(2, 19))]
    q = face((r(-0.12, 0.12), r(-0.1, 0.1), 1))
    put(lathe('balloon', prof, 36), at, size, q, mat(SOFT.get(color, color), 0.45, coat=0.7, thin=0.22))
    if tie is not None:
        a, b = at + q @ Vector((0, 0, -1.2)) * size, Vector(tie)
        line([a.lerp(b, t) + Vector((math.sin(t * 5) * sway * (1 - t) * t * 2, 0, 0)) for t in (i / 24 for i in range(25))], 0.004, mat('#cdb58a'))


def lantern(at, size, color='#f7cf93', cord=0.12):
    """紙の提灯。at は上の端"""
    at = Vector(at)
    top = at - up * cord
    with upright(at):
        rod(at, top, 0.006, mat('#4a3626'))
        ribs = 9
        prof = []
        for i in range(ribs * 6 + 1):
            t = i / (ribs * 6)
            prof.append(((0.40 + 0.60 * math.sin(math.pi * t) ** 0.75) * (1 - 0.075 * abs(math.cos(t * ribs * math.pi)) ** 3), -0.14 - 1.62 * t))
        put(lathe('lantern', prof, 48), top, size, None, mat(color, 0.85, emit=0.20))
        for i in range(1, ribs):  # 竹の骨
            k = 0.40 + 0.60 * math.sin(math.pi * i / ribs) ** 0.75
            z = -0.14 - 1.62 * i / ribs
            line([top + Vector((math.cos(a) * k * 0.945, math.sin(a) * k * 0.945, z)) * size for a in (j / 40 * math.tau for j in range(40))], 0.0035, mat('#c98f52', 0.7), True)
        m = mat('#6e3520', 0.4, coat=0.5)
        cap = lathe('cap', [(0, 0), (0.40, 0), (0.46, -0.04), (0.46, -0.13), (0.42, -0.17), (0, -0.17)], 34)
        put(cap, top, size, None, m)
        put(cap, top - up * 1.73 * size, size, None, m)
        a = top - up * 1.90 * size
        put(ball(), a - up * 0.08 * size, size * 0.10, None, mat(SOFT['gold'], 0.35, metal=0.4))
        put(lathe('tassel', [(0, 0), (0.07, -0.02), (0.10, -0.1), (0.13, -0.62), (0, -0.62)], 18, lambda a, i, rr, z: (rr * (1 + 0.12 * math.sin(a * 9)), z)), a - up * 0.14 * size, size, None, mat('#d2523c', 0.75))
        halo(top - up * 0.95 * size, 62 * size / 0.29)


def chime(at, size, tint, strip, cord=0.12, twist=0.0):
    """ガラスの風鈴。at は上の端"""
    at = Vector(at)
    with upright(at):
        top = at - up * cord
        rod(at, top, 0.005, mat('#f4ead2'))
        prof = [(0.03, 0), (0.16, -0.02)] + [(math.sin(a), -1 + math.cos(a)) for a in (0.35, 0.6, 0.85, 1.1, 1.35, 1.57, 1.8, 2.02)]
        glass = lathe('chime', prof, 40)
        put(glass, top, size, None, mat(tint, 0.06, coat=1.0, alpha=0.58))
        put(lathe('chimerim', [(0.89, -1.41), (0.93, -1.44), (0.89, -1.48), (0.86, -1.44), (0.89, -1.41)], 40), top, size, None, mat('#ffffff', 0.1, coat=1, alpha=0.75))
        put(lathe('chimeband', [(1.003, -0.92), (1.012, -1.02), (1.0, -1.12)], 40), top, size, None, mat(strip, 0.3, coat=0.6, alpha=0.85))
        for i in range(5):  # ガラスに描いた小さな花
            w = -math.pi / 2 + (i - 2) * 0.62
            d = Vector((math.cos(w) * 0.92, math.sin(w) * 0.92, 0.38 + 0.1 * (i % 2)))
            put(flower('paint' + strip, strip, '#fff3b0', 5, 1, 0.02, 0.5), top + (Vector((0, 0, -1)) + d * 1.02) * size, size * 0.24, face(d, i))
        put(ball(), top - up * 1.42 * size, size * 0.12, None, mat('#fff8e8', 0.3))
        low = top - up * 1.5 * size
        rod(top - up * 0.3 * size, low - up * 0.55 * size, 0.004, mat('#f4ead2'))
        q = Quaternion((0, 0, 1), twist)
        pts = [low + Vector((0, 0.05 * math.sin(i / 10 * 4 + twist * 3) * size, -(0.5 + 1.9 * i / 10) * size)) for i in range(11)]
        ribbon(pts, 0.62 * size, cloth(strip), q @ Vector((1, 0, 0)))


def star(at, size, color='gold', cord=0.0, spin=0.0, turn=0.0):
    """星。at はひもの上の端（cord=0 なら中心）"""
    at = Vector(at)
    if 'star' not in kit._meshes:
        verts, faces = [(0, 0, 0.30), (0, 0, -0.30)], []
        for i in range(10):
            a = i / 10 * math.tau + math.pi / 2
            k = 1.0 if i % 2 == 0 else 0.47
            verts.append((k * math.cos(a), k * math.sin(a), 0))
        for i in range(10):
            a, b = 2 + i, 2 + (i + 1) % 10
            faces += [(0, a, b), (1, b, a)]
        m = mesh_of('star', verts, faces, smooth=False)
        bm = bmesh.new()
        bm.from_mesh(m)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=0.045, segments=2, affect='EDGES', profile=0.5)
        bm.to_mesh(m)
        bm.free()
        kit._meshes['star'] = m
    with upright(at):
        c = at - up * (cord + (size if cord else 0))
        if cord:
            rod(at, c + up * size * 0.9, 0.0045, mat('#f7e6b4'))
            put(ball(), at.lerp(c, 0.45), 0.018, None, mat(SOFT['cream'], 0.3, coat=0.5))
        q = face((math.sin(turn), -math.cos(turn), 0.08)) @ Quaternion((0, 0, 1), spin)
        put(kit._meshes['star'], c, size, q, mat(SOFT.get(color, color), 0.32, metal=0.35, coat=0.6, emit=0.12))


def lily(at, size, color):
    at = Vector(at)
    if 'lily' + color not in kit._meshes:
        flower('lily' + color, SOFT.get(color, color), '#ffcf4a', 9, 3, 0.95, 0.27, 1.25)
        kit._meshes['lily' + color] = kit._meshes.pop('lily' + color)
    put(kit._meshes['lily' + color], at + up * 0.03, size, face((r(-0.1, 0.1), r(-0.35, -0.1), 1), r(0, 6)))


def pad(at, size, spin=0.0):
    if 'pad' not in kit._meshes:
        verts, faces = [(0, 0, 0.0)], []
        n = 40
        for ring in (0.5, 0.92, 1.0):
            for i in range(n + 1):
                a = 0.16 + i / n * (math.tau - 0.32)
                verts.append((ring * math.cos(a), ring * math.sin(a), 0.012 * math.cos(a * 7) + (0.045 if ring == 1 else 0)))
        for i in range(n):
            faces.append((0, 1 + i, 2 + i))
            for k in range(2):
                a = 1 + k * (n + 1) + i
                faces.append((a, a + n + 1, a + n + 2, a + 1))
        kit._meshes['pad'] = mesh_of('pad', verts, faces)
    put(kit._meshes['pad'], Vector(at) + up * 0.015, size, Quaternion((0, 0, 1), spin), mat('#6f9f45', 0.35, coat=0.3, vary=0.14))


def pom(at, size, color, cord=0.15):
    """紙の玉（ハニカムボール）。at は上の端"""
    at = Vector(at)
    with upright(at):
        c = at - up * (cord + size)
        rod(at, c, 0.0045, mat('#fbf3e2'))
        prof = [(math.sin(i / 14 * math.pi), math.cos(i / 14 * math.pi)) for i in range(15)]
        m = lathe('pom', prof, 104, lambda a, i, rr, z: (rr * (1 - 0.11 * abs(math.sin(a * 13)) - 0.03 * (i % 2)), z))
        put(m, c, size, face((r(-0.1, 0.1), r(-0.1, 0.1), 1), r(0, 1)), mat(SOFT.get(color, color), 0.85, vary=0.05, thin=0.2))


def rosette(at, size, color, heart, cord=0.12):
    """紙を折った丸い扇。at は上の端"""
    at = Vector(at)
    with upright(at):
        c = at - up * (cord + size)
        rod(at, c, 0.0045, mat('#fbf3e2'))
        q = face((r(-0.25, 0.25), -1, 0.1), r(0, 1))
        for k, (s, col) in enumerate(((1, color), (0.66, heart), (0.36, color))):
            folds = 28
            verts, faces = [(0, 0, 0.05)], []
            for i in range(folds * 2):
                a = i / (folds * 2) * math.tau
                verts.append((math.cos(a), math.sin(a), 0.09 if i % 2 else -0.02))
            for i in range(folds * 2):
                faces.append((0, 1 + i, 1 + (i + 1) % (folds * 2)))
            key = 'rosette'
            if key not in kit._meshes:
                kit._meshes[key] = mesh_of(key, verts, faces, smooth=False)
            put(kit._meshes[key], c + q @ Vector((0, 0, 0.07 * k * size)), size * s, q, mat(SOFT.get(col, col), 0.8, thin=0.15))
        put(ball(), c + q @ Vector((0, 0, 0.24 * size)), size * 0.1, None, mat(SOFT['gold'], 0.35, metal=0.4))


def pinwheel(foot, height, size, colors, spin=0.0, lean=0.0):
    """かざぐるま。四角い紙の角を、ひとつおきに中心へ巻き込んだ形"""
    foot = Vector(foot)
    top = foot + Vector((lean * height, 0, height))
    with upright(foot):
        rod(foot, top + (top - foot).normalized() * size * 0.12, 0.012, mat('#e9d5ab', 0.6))
        q = face((r(-0.3, 0.2), -1, 0.12), spin)
        hub = top + q @ Vector((0, 0, 0.05))
        verts, faces, index = [], [], []
        n, w = 22, 6
        for k in range(4):
            turn = Matrix.Rotation(k * math.pi / 2, 3, 'Z')
            c0, c1, c2, c3 = Vector((1, 0, 0)), Vector((0.62, 0.62, 0.0)), Vector((0.30, 0.86, 0.62)), Vector((0.02, 0.02, 0.24))
            base = len(verts)
            for i in range(n + 1):
                t = i / n
                e = c0 * (1 - t) ** 3 + c1 * 3 * t * (1 - t) ** 2 + c2 * 3 * t * t * (1 - t) + c3 * t ** 3
                for j in range(w + 1):
                    verts.append(turn @ (e * (0.03 + 0.97 * j / w)))
            for i in range(n):
                for j in range(w):
                    a = base + i * (w + 1) + j
                    faces.append((a, a + 1, a + w + 2, a + w + 1))
                    index.append(1 if i / n > 0.44 else 0)
        put(mesh_of('wheel', verts, faces, mats=[cloth(colors[0], 0.55), cloth(colors[1], 0.55)], index=index), hub, size, q)
        put(ball(), hub + q @ Vector((0, 0, 0.25 * size)), size * 0.10, None, mat(SOFT['gold'], 0.3, metal=0.4))
    tuft(foot, 0.03, 5)


def bulb(at, size, color='#ffdf9a', cord=0.05):
    at = Vector(at)
    with upright(at):
        c = at - up * cord
        rod(at, c, 0.006, mat('#4b3c2c'))
        put(lathe('socket', [(0, 0), (0.36, 0), (0.42, -0.1), (0.42, -0.62), (0, -0.62)], 24), c, size, None, mat('#5b4632', 0.5, coat=0.2))
        prof = [(0.34, -0.6), (0.42, -0.8), (0.72, -1.15), (0.9, -1.55), (0.86, -1.95), (0.62, -2.28), (0.3, -2.45), (0, -2.49)]
        put(lathe('bulb', prof, 30), c, size, None, mat(color, 0.15, emit=0.85, coat=0.6))
        halo(c - up * 1.6 * size, 46)


def tuft(at, radius, n=14):
    """物の足もとにかぶさる芝。背景の芝の色で描くので、finish.py に場所だけを伝える"""
    foot(Vector(at), radius)


def pot(at, size, kinds, blooms=16, color='#b5653f', bush_size=0.115):
    """あじさいの鉢植え。size は鉢の高さ"""
    at = Vector(at)
    k = size / 0.30
    with upright(at):
        put(lathe('pot', [(0, 0), (0.40, 0), (0.44, 0.04), (0.56, 0.78), (0.66, 0.80), (0.68, 1.0), (0.60, 1.0), (0.56, 0.90), (0, 0.88)], 36), at, size, None, mat(color, 0.9, vary=0.10))
        head = at + up * size * 0.98
        put(ball(), head + up * 0.04 * k, (0.18 * k, 0.18 * k, 0.17 * k), None, mat('#33461f', 0.9))
        for i in range(130):
            z = 1 - 1.35 * (i + 0.5) / 130
            a = i * 2.39996
            d = Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z))
            leafy(head + Vector((d.x * 0.18, d.y * 0.18, d.z * 0.18 + 0.03)) * k, 0.135 * k, d, 0.7)
        spots = ((0.0, -0.55, 0.75), (-0.75, -0.55, 0.28), (0.72, -0.60, 0.22), (-0.42, 0.05, 1.0), (0.50, 0.0, 0.92), (0.02, -0.95, 0.12), (-0.95, 0.1, 0.55), (0.95, 0.15, 0.5))
        for i, (x, y, z) in enumerate(spots[:max(5, blooms // 3)]):
            d = Vector((x, y, z)).normalized()
            bush(kinds[i % len(kinds)], head + Vector((d.x * 0.225, d.y * 0.225, d.z * 0.235 + 0.05)) * k, bush_size * k * r(0.88, 1.12), d + Vector((0, -0.2, 0.25)))
    tuft(at, size * 0.40)


def topiary(at, size, kinds, ribbon_color):
    """まるく刈った花の木"""
    at = Vector(at)
    with upright(at):
        put(lathe('pot', [(0, 0), (0.40, 0), (0.44, 0.04), (0.56, 0.78), (0.66, 0.80), (0.68, 1.0), (0.60, 1.0), (0.56, 0.90), (0, 0.88)], 36), at, size * 0.34, None, mat('#c9ab7c', 0.9))
        put(lathe('soil', [(0, 0.9), (0.56, 0.9)], 20), at, size * 0.34, None, mat('#3f2a18', 0.95))
        c = at + up * size * 1.12
        rod(at + up * size * 0.3, c, 0.028 * size, mat(WOOD, 0.8))
        R = 0.36 * size
        put(ball(28), c, R * 0.80, None, mat('#33461f', 0.9))
        for i in range(420):
            z = 1 - 2 * (i + 0.5) / 420
            a = i * 2.39996
            d = Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z))
            leafy(c + d * R * r(0.72, 0.92), 0.105 * size, d, 1.1)
        for i in range(46):
            z = 1 - 2 * (i + 0.5) / 46
            a = i * 2.39996 + 0.6
            d = Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z))
            if d.y < 0.35:
                bloom(kinds[kit.rng.randrange(len(kinds))], c + d * R * r(0.98, 1.10), 0.060 * size * r(0.75, 1.2), d + Vector((r(-0.3, 0.3), -0.25, r(-0.1, 0.3))))
        bow(at + Vector((0, -0.05, size * 0.60)), 0.20 * size, ribbon_color, (0, -1, 0.75))


def basket(at, size, kinds):
    """あじさいと小さな花を入れた、編みかご"""
    at = Vector(at)
    with upright(at):
        weave = lambda a, i, rr, z: (rr * (1 + 0.055 * math.sin(a * 20 + (i // 2 % 2) * math.pi)), z)
        prof = [(0, 0)] + [(0.50 + 0.0135 * i, i * 0.031) for i in range(20)] + [(0.78, 0.61), (0.82, 0.64), (0.76, 0.68), (0.64, 0.55), (0, 0.5)]
        put(lathe('basket', prof, 160, weave), at, size, None, mat('#b5874f', 0.9, vary=0.05))
        for s in (-1, 1):
            line([at + Vector((math.cos(t) * 0.72, s * 0.03 * math.sin(t * 9), 0.6 + math.sin(t) * 0.92)) * size for t in (i / 50 * math.pi for i in range(51))], 0.030 * size, mat('#875426', 0.85))
        c = at + up * size * 0.62
        for i in range(80):
            a = r(0, math.tau)
            d = Vector((math.cos(a), math.sin(a), r(0.0, 0.9)))
            leafy(c + Vector((d.x * 0.52, d.y * 0.52, 0)) * size, 0.27 * size, d, 0.6)
        for i, (x, y, z) in enumerate(((-0.36, -0.30, 0.20), (0.34, -0.34, 0.18), (0.0, 0.10, 0.40), (0.52, 0.12, 0.22), (-0.52, 0.16, 0.24), (0.0, -0.52, 0.10))):
            bush(kinds[i % len(kinds)], c + Vector((x, y, z)) * size, size * 0.265 * r(0.9, 1.08), Vector((x, y - 0.35, 0.7)))
        for i in range(12):
            a = r(-math.pi, 0.2)
            d = Vector((math.cos(a), math.sin(a), 0))
            bloom(kinds[(i + 1) % len(kinds)], c + (d * r(0.45, 0.72) + up * r(0.02, 0.22)) * size, 0.095 * size * r(0.8, 1.2), d + Vector((0, -0.5, 0.6)))


def gift(at, size, color, tape, turn=0.4, tall=0.9):
    at = Vector(at)
    with upright(at):
        q = Quaternion((0, 0, 1), turn)
        put(box((1, 1, 1), 0.035), at, (size, size, size * tall), q, mat(SOFT.get(color, color), 0.55, vary=0.02))
        put(box((1.08, 1.08, 0.2), 0.03), at + up * size * tall * 0.86, (size, size, size), q, mat(SOFT.get(color, color), 0.5, vary=0.02))
        t = cloth(tape, 0.4)
        h = size * (tall * 0.86 + 0.2)
        put(box((1.1, 0.17, 1.0), 0.01), at, (size, size, h + 0.006), q, t)
        put(box((0.17, 1.1, 1.0), 0.01), at, (size, size, h + 0.006), q, t)
        top = at + up * (h + size * 0.10)
        for s in range(4):  # 箱の上の、ふっくらした結び目
            a = turn + s * math.pi / 2 + 0.4
            pts = [top + Vector((math.cos(a) * (1 - math.cos(u)) * 0.24, math.sin(a) * (1 - math.cos(u)) * 0.24, math.sin(u) * 0.12 + 0.06 * (1 - math.cos(u)))) * size for u in (i / 16 * math.tau for i in range(17))]
            ribbon(pts, 0.17 * size, t, Vector((-math.sin(a), math.cos(a), 0)))
        put(ball(), top, size * 0.075, None, t)


def table(at, radius, height, color='#e2cda2', trim='rose'):
    """木の丸い机。背景の机と同じ木の色で、上に小さな布を敷く。上の面の中心を返す"""
    at = Vector(at)
    wood, dark = mat('#b5743c', 0.8, grain='x'), mat('#9c6231', 0.85, grain='z')
    top = at + up * height
    put(lathe('board', [(0, 0), (0.97, 0), (1.0, 0.2), (1.0, 0.8), (0.97, 1), (0, 1)], 60), top - up * 0.05, (radius, radius, 0.05), None, wood)
    put(lathe('apron', [(0.80, 0), (0.80, 1)], 48), top - up * 0.13, (radius, radius, 0.09), None, dark)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2 + 0.18
        d = Vector((math.cos(a), math.sin(a), 0))
        rod(at + d * radius * 0.86, top + d * radius * 0.70 - up * 0.05, 0.034, dark)
        if d.y < 0:  # 奥の脚の根元は、手前の布に隠れる
            foot(lean(at, at + d * radius * 0.86), 0.05)
    drape = lambda a, i, rr, z: (rr * (1 + (0.05 * math.sin(a * 13) + 0.03 * math.sin(a * 5 + 1)) * min(1, max(0, -z) * 6)), z * (1 + 0.22 * math.sin(a * 4 + 0.8)))
    put(lathe('runner', [(0, 0.10), (0.6, 0.10), (0.90, 0.10), (1.02, 0.08), (1.07, -0.10), (1.09, -0.35), (1.10, -0.72)], 150, drape), top, (radius, radius, 0.20), None, mat(color, 0.95, thin=0.12))
    return top + up * 0.018


def cake(top, tiers, main, accent, base=0.30):
    """年の数だけ段とろうそくのあるケーキ"""
    put(lathe('plate', [(0, 0), (0.5, 0), (0.62, 0.05), (1.22, 0.07), (1.24, 0.10), (0, 0.11)], 44), top, (base, base, base * 0.8), None, mat('#f4e4c2', 0.6, coat=0.4))
    z = top.z + base * 0.09
    R = base
    cream = mat('#fbecd2', 0.8)
    deco = mat(SOFT.get(main, main), 0.45, sss=0.2)
    step = 0.80 if tiers < 4 else 0.785
    for k in range(tiers):
        h = 0.185 - 0.012 * k
        c = Vector((top.x, top.y, z))
        put(lathe('tier', [(0, 0), (0.985, 0), (1, 0.05), (1, 0.90), (0.985, 0.97), (0.95, 1), (0, 1)], 60), c, (R, R, h), None, cream if k % 2 == 0 else mat(SOFT.get(main, main), 0.5, sss=0.25))
        n = max(9, int(R / 0.026))
        for i in range(n):  # しぼったクリーム
            a = i / n * math.tau
            d = Vector((math.cos(a), math.sin(a), 0))
            put(ball(12), c + d * R * 1.0 + up * 0.012, 0.021, None, deco if k % 2 == 0 else cream)
            put(ball(12), c + d * R * 0.90 + up * (h + 0.008), 0.017, None, cream if k % 2 == 0 else deco)
        m = 5
        for i in range(m):  # 側面の花
            a = -math.pi / 2 + (i - (m - 1) / 2) * 0.62 + (0.31 if k % 2 else 0)
            d = Vector((math.cos(a), math.sin(a), 0))
            bloom(accent if i % 2 == 0 else 'white', c + d * R * 1.02 + up * h * 0.55, 0.042, d)
        z += h
        R *= step
    R /= step
    c = Vector((top.x, top.y, z))
    for i in range(tiers):  # ろうそく
        # 前から見て、年の数だけ全部見えるように並べる
        x = 0 if tiers == 1 else -0.74 + 1.48 * i / (tiers - 1)
        p = c + Vector((x, -0.30 if i % 2 else 0.22, 0)) * R
        rod(p, p + up * 0.13, 0.0125, mat(SOFT[('rose', 'sky', 'sun', 'mint', 'lilac')[i % 5]], 0.4))
        rod(p + up * 0.13, p + up * 0.145, 0.003, mat('#4a3626'))
        flame = lathe('flame', [(0, 0), (0.5, 0.25), (0.62, 0.55), (0.42, 1.1), (0.15, 1.7), (0, 2.0)], 16)
        put(flame, p + up * 0.14, 0.021, None, mat('#ffc24a', 0.5, emit=5.0))
        lamp(p + Vector((0, -0.03, 0.17)), 0.12, '#ffbf66', 0.02)
        halo(p + up * 0.165, 15)
    if tiers < 5:
        for i in range(5):
            a = i / 5 * math.tau
            put(ball(14), c + Vector((math.cos(a), math.sin(a), 0)) * R * 0.30 * (0.9 if tiers > 1 else 1.35) + up * 0.014, (0.022, 0.022, 0.026), None, mat('#ee4a5c', 0.25, coat=0.6))


def wreath(center, R, kinds, ribbon_color, thick=0.09, leaves=190, blooms=18):
    center = Vector(center)
    pts = [center + Vector((math.cos(a) * R, 0, math.sin(a) * R)) for a in (i / 40 * math.tau for i in range(41))]
    garland(pts, kinds, 0.12, 0.085, leaves, blooms, thick)
    bow(center + Vector((0, -0.12, -R)), 0.24, ribbon_color)


def vine(px, kinds, top=700, foot=880, turns=3.2, blooms=9, half=11):
    """柱に巻きつく花のつる。柱の裏へ回る所は描かない"""
    pts = []
    for i in range(140):
        t = i / 139
        a = t * turns * math.tau
        pts.append((math.cos(a), P(px, foot + (top - foot) * t, -0.12) + Vector((math.sin(a) * half * 1.25 / 86, -0.09 - 0.07 * math.cos(a), 0))))
    run = []
    runs = []
    for c, p in pts + [(-1, None)]:
        if c > -0.25:
            run.append(p)
        elif run:
            runs.append(run)
            run = []
    for q in runs:
        if len(q) < 4:
            continue
        line(q, 0.013, mat('#5b6b34'))
        for i in range(44):
            p, d = along(q, r(0, 1))
            leafy(p, 0.115, Vector((r(-1, 1), -0.8, r(-0.6, 1))), 0.7)
        n = max(2, round(blooms * 1.5 / len(runs)))
        for i in range(n):
            p, d = along(q, (i + 0.5) / n)
            bloom(kinds[(i + len(run)) % len(kinds)] if n > 1 else kinds[0], p + Vector((0, -0.06, 0)), 0.078 * r(0.85, 1.15), (r(-0.4, 0.4), -1, r(-0.1, 0.4)))
            kinds = kinds[1:] + kinds[:1]


def meadow(px, py, kinds, n=16, wide=92, deep=42, size=0.030):
    """芝生のあいだから咲いた、小さな花の群れ"""
    for i in range(n * 3):
        a, k = i * 2.39996 + r(-0.6, 0.6), math.sqrt((i + 0.5) / (n * 3)) * r(0.7, 1.05)
        g = G(px + math.cos(a) * k * wide, py + math.sin(a) * k * deep)
        h = r(0.05, 0.15) * (1.25 - 0.5 * k)
        tip = g + Vector((r(-0.03, 0.03), r(-0.03, 0.03), h))
        rod(g, tip, 0.004, mat('#5f7a2a', vary=0.1))
        bloom(kinds[kit.rng.randrange(len(kinds))], tip, size * r(0.75, 1.3), (r(-0.6, 0.6), -0.7, r(0.5, 1.0)))
        for _ in range(4):
            leafy(g + up * r(0, 0.04), r(0.05, 0.085), (r(-1, 1), r(-1, 0.4), 1.2), 0.5)
        if i % 2 == 0:
            tuft(g, 0.035, 3)


def petals(px, py, colors, n=26, wide=150, deep=60):
    """芝生に散った花びら"""
    for i in range(n):
        a, k = r(0, math.tau), math.sqrt(r(0, 1))
        g = G(px + math.cos(a) * k * wide, py + math.sin(a) * k * deep, 0.02)
        put(blade('petal', 1, 0.4, 0.25, 0.25, 1.1), g, 0.034 * r(0.7, 1.25), face((r(-0.5, 0.5), r(-0.7, 0.1), 1), r(0, 6)), cloth(colors[i % len(colors)]))


def board(at, kinds, width=0.96, height=0.50, low=0.34):
    """木の案内板。いつの記念日かを、finish.py がここに描く"""
    at = Vector(at)
    tilt = math.radians(9)
    out, rise = Vector((0, -math.cos(tilt), math.sin(tilt))), Vector((0, math.sin(tilt), math.cos(tilt)))
    side = Vector((1, 0, 0))
    q = Matrix((side, -out, rise)).transposed().to_quaternion()
    base = at + up * low
    c = base + rise * height / 2
    with upright(at):
        dark = mat('#b07c42', 0.9, grain='z')
        for s in (-1, 1):  # 脚
            a = at + side * s * width * 0.40 - Vector((0, 0.03, 0))
            rod(a, a + rise * (low + height + 0.12), 0.026, dark)
            b = at + Vector((s * width * 0.30, 0.34, 0))
            rod(b, base + side * s * width * 0.36 + rise * (height + 0.05), 0.022, dark)
        for k in range(3):  # 板を3枚
            put(box((width, 0.035, height / 3 - 0.006), 0.008), base + rise * height * k / 3 + side * r(-0.008, 0.008), 1, q, mat(('#d6a566', '#dfae70', '#d09e5f')[k], 0.9, grain='x'))
        for z in (0.0, 1.0):  # ふち
            put(box((width + 0.07, 0.055, 0.042), 0.01), base + rise * (height * z - 0.021) + out * 0.008, 1, q, mat('#c48a49', 0.85, grain='x'))
        for s in (-1, 1):
            put(box((0.045, 0.055, height + 0.05), 0.01), base + side * s * (width / 2 + 0.012) - rise * 0.025 + out * 0.008, 1, q, mat('#c48a49', 0.85, grain='z'))
        # 左上と右下のすみに、花を少し
        for sx, sz, n in ((-1, 1, 3), (1, -1, 3)):
            corner = c + side * sx * width * 0.52 + rise * sz * height * 0.56 + out * 0.05
            for _ in range(24):
                leafy(corner + side * r(-0.08, 0.08) + rise * r(-0.05, 0.05), 0.085, Vector((r(-1, 1), -0.7, r(-1, 1))), 0.6)
            for i in range(n):
                bush(kinds[i % len(kinds)], corner + side * (-sx * 0.115 * i + sx * 0.03) + rise * (sz * 0.01 - sz * 0.035 * (i % 2)) + out * 0.04, 0.066 * (1.0 - 0.13 * i), out + rise * 0.3)
            for i in range(4):
                bloom(kinds[(i + 1) % len(kinds)], corner + side * (-sx * r(0.05, 0.36)) + rise * (sz * r(-0.02, 0.03)) + out * 0.05, 0.032, out + Vector((r(-0.4, 0.4), 0, r(-0.3, 0.3))))
        face_at = lambda x, z: list(screen(lean(at, c + side * x * width * 0.5 + rise * z * height * 0.5 + out * 0.02)))
        boards.append([face_at(-0.93, 0.86), face_at(0.93, 0.86), face_at(0.93, -0.86), face_at(-0.93, -0.86)])
    for s in (-1, 1):
        tuft(at + side * s * width * 0.40, 0.05)
