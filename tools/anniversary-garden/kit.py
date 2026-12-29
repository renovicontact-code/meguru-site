"""庭の記念日の飾りを組み立てる部品（Blender の Python 版 bpy を使う）。

背景 public/meguru/assets/morning-garden.webp（1024×1536）と同じ見え方になるよう、カメラを合わせてある。
  ・地平線は y=700、焦点距離は 720px。学び舎の柱の足もと（y≒893）を Y=0 とする（単位はおよそメートル）
  ・夕日は右の少し手前から。地面・壁は「影だけを受ける面」なので、飾りと影だけの透明な絵になる
座標は背景の絵のピクセルで考え、P()（奥行きを決めて置く）と G()（芝生の上に置く）で立体の位置に直す。
"""
import json
import math
import random
from contextlib import contextmanager

import bpy  # bmesh と mathutils より先に読み込む
import bmesh
from mathutils import Matrix, Quaternion, Vector

W, H = 1024, 1536
F, HORIZON, EYE, BACK = 720.0, 700.0, 2.3, 8.6
rng = random.Random(1)
halos = []  # 光のにじみ（x, y, 半径）。finish.py が描き足す


def P(px, py, y=-0.25):
    """背景の絵の (px, py) に見える、奥行き y の点"""
    d = y + BACK
    return Vector(((px - W / 2) * d / F, y, EYE - (py - HORIZON) * d / F))


def G(px, py, z=0.0):
    """背景の絵の (px, py) に見える、高さ z の水平面（ふつうは芝生）の上の点"""
    d = F * (EYE - z) / (py - HORIZON)
    return Vector(((px - W / 2) * d / F, d - BACK, z))


def screen(v):
    """立体の点が、背景の絵のどこに見えるか"""
    d = v[1] + BACK
    return W / 2 + v[0] * F / d, HORIZON + (EYE - v[2]) * F / d


@contextmanager
def upright(at):
    """at のまわりに置く物を、真正面から見た形にする（広い画角のせいで、左右の端の物が斜めに伸びるのを防ぐ）"""
    before = set(bpy.data.objects)
    yield
    at = Vector(at)
    k = at.x / (at.y + BACK)
    shear = Matrix.Identity(4)
    shear[0][1], shear[0][3] = k, -k * at.y
    hub = bpy.data.objects.new('hub', None)
    bpy.context.scene.collection.objects.link(hub)
    for ob in set(bpy.data.objects) - before - {hub}:
        if ob.parent is None and ob.type != 'EMPTY':
            ob.parent = hub
            ob.matrix_parent_inverse = shear


def halo(at, radius):
    halos.append((*screen(at), radius))


def reset(seed=1):
    global rng
    rng = random.Random(seed)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    halos.clear()
    _mats.clear()
    _meshes.clear()
    scene = bpy.context.scene
    cam = bpy.data.cameras.new('cam')
    cam.sensor_fit = 'HORIZONTAL'
    cam.sensor_width = 36
    cam.lens = F / W * 36
    cam.shift_y = -(H / 2 - HORIZON) / W
    eye = bpy.data.objects.new('cam', cam)
    eye.location = (0, -BACK, EYE)
    eye.rotation_euler = (math.pi / 2, 0, 0)
    scene.collection.objects.link(eye)
    scene.camera = eye
    world = bpy.data.worlds.new('sky')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.74, 1.0, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.62
    # 夕日は右から。手前からの弱い光は、軒先や壁の飾りが沈まないように足す
    for name, energy, color, angle, way in (('sun', 4.3, (1.0, 0.80, 0.52), 5, (-0.84, 0.10, -0.56)), ('fill', 0.95, (1.0, 0.90, 0.76), 40, (-0.25, 0.9, -0.4))):
        sun = bpy.data.lights.new(name, 'SUN')
        sun.energy, sun.color, sun.angle = energy, color, math.radians(angle)
        light = bpy.data.objects.new(name, sun)
        light.rotation_mode = 'QUATERNION'
        light.rotation_quaternion = Vector(way).to_track_quat('-Z', 'Y')
        scene.collection.objects.link(light)
    catcher('ground', [(-9, -8, 0), (9, -8, 0), (9, 0.7, 0), (-9, 0.7, 0)])
    catcher('wall', [(-4.2, 0.7, 0), (4.4, 0.7, 0), (4.4, 0.7, 2.35), (-4.2, 0.7, 2.35)])
    return scene


def catcher(name, corners):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(corners, [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new(name, mesh)
    ob.is_shadow_catcher = True
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ─── 材質 ───
_mats = {}
_meshes = {}


def srgb(hexcode):
    h = hexcode.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


def mat(color, rough=0.62, sss=0.0, emit=0.0, coat=0.0, trans=0.0, metal=0.0, alpha=1.0, vary=0.0, thin=0.0):
    key = (color, rough, sss, emit, coat, trans, metal, alpha, vary, thin)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new('m%d' % len(_mats))
    m.use_nodes = True
    tree = m.node_tree
    b = tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Transmission Weight'].default_value = trans
    b.inputs['Alpha'].default_value = alpha
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (0.08, 0.05, 0.03)
    if emit:
        b.inputs['Emission Color'].default_value = srgb(color)
        b.inputs['Emission Strength'].default_value = emit
    if vary:
        info = tree.nodes.new('ShaderNodeObjectInfo')
        hsv = tree.nodes.new('ShaderNodeHueSaturation')
        rnd = tree.nodes.new('ShaderNodeMapRange')
        rnd.inputs['To Min'].default_value, rnd.inputs['To Max'].default_value = 1 - vary, 1 + vary
        hue = tree.nodes.new('ShaderNodeMapRange')
        hue.inputs['To Min'].default_value, hue.inputs['To Max'].default_value = 0.5 - vary * 0.08, 0.5 + vary * 0.08
        tree.links.new(info.outputs['Random'], rnd.inputs['Value'])
        tree.links.new(info.outputs['Random'], hue.inputs['Value'])
        tree.links.new(rnd.outputs[0], hsv.inputs['Value'])
        tree.links.new(hue.outputs[0], hsv.inputs['Hue'])
        hsv.inputs['Color'].default_value = srgb(color)
        tree.links.new(hsv.outputs[0], b.inputs['Base Color'])
    if thin:  # 紙・花びら・葉：うしろからの光を通す
        out = tree.nodes['Material Output']
        glow = tree.nodes.new('ShaderNodeBsdfTranslucent')
        glow.inputs['Color'].default_value = srgb(color)
        mix = tree.nodes.new('ShaderNodeMixShader')
        mix.inputs[0].default_value = thin
        tree.links.new(b.outputs[0], mix.inputs[1])
        tree.links.new(glow.outputs[0], mix.inputs[2])
        tree.links.new(mix.outputs[0], out.inputs['Surface'])
    _mats[key] = m
    return m


# ─── 形 ───
def put(mesh, at=(0, 0, 0), scale=1.0, rot=None, material=None):
    ob = bpy.data.objects.new(mesh.name, mesh)
    ob.rotation_mode = 'QUATERNION'
    ob.location = at
    ob.scale = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    if rot is not None:
        ob.rotation_quaternion = rot if isinstance(rot, Quaternion) else Quaternion(rot[0], rot[1])
    if material is not None:
        if not mesh.materials:
            mesh.materials.append(None)
        ob.material_slots[0].link = 'OBJECT'
        ob.material_slots[0].material = material
    bpy.context.scene.collection.objects.link(ob)
    return ob


def mesh_of(name, verts, faces, smooth=True, mats=None, index=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in verts], [], faces)
    for m in mats or []:
        mesh.materials.append(m)
    if index:
        mesh.polygons.foreach_set('material_index', index)
    mesh.validate()
    (mesh.shade_smooth if smooth else mesh.shade_flat)()
    return mesh


def lathe(name, profile, seg=40, wobble=None):
    """横から見た形（半径, 高さ）を回して立体にする"""
    if name in _meshes:
        return _meshes[name]
    verts, faces = [], []
    n = len(profile)
    for j in range(seg):
        a = j / seg * math.tau
        for i, (r, z) in enumerate(profile):
            k = wobble(a, i, r, z) if wobble else (r, z)
            verts.append((k[0] * math.cos(a), k[0] * math.sin(a), k[1]))
    for j in range(seg):
        for i in range(n - 1):
            a, b = j * n + i, ((j + 1) % seg) * n + i
            faces.append((a, b, b + 1, a + 1))
    mesh = mesh_of(name, verts, faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    _meshes[name] = mesh
    return mesh


def ball(seg=20):
    return lathe('ball%d' % seg, [(math.sin(i / 12 * math.pi), -math.cos(i / 12 * math.pi)) for i in range(13)], seg)


def rod(a, b, r, material, r2=None):
    a, b = Vector(a), Vector(b)
    mesh = lathe('rod', [(0, 0), (1, 0), (1, 1), (0, 1)], 14)
    d = b - a
    return put(mesh, a, (r, r, d.length), d.to_track_quat('Z', 'Y'), material)


def line(points, r, material, cyclic=False):
    curve = bpy.data.curves.new('line', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = r
    curve.bevel_resolution = 3
    s = curve.splines.new('POLY')
    s.points.add(len(points) - 1)
    for p, q in zip(s.points, points):
        p.co = (*q, 1)
    s.use_cyclic_u = cyclic
    curve.materials.append(material)
    ob = bpy.data.objects.new('line', curve)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def sag(a, b, drop, n=40):
    """たるんだひも"""
    a, b = Vector(a), Vector(b)
    return [a.lerp(b, t) - Vector((0, 0, drop * 4 * t * (1 - t))) for t in (i / n for i in range(n + 1))]


def along(points, t):
    """折れ線の上の、割合 t の点と向き"""
    lens = [(points[i + 1] - points[i]).length for i in range(len(points) - 1)]
    goal = max(0.0, min(0.9999, t)) * sum(lens)
    for i, k in enumerate(lens):
        if goal <= k:
            return points[i].lerp(points[i + 1], goal / k), (points[i + 1] - points[i]).normalized()
        goal -= k
    return points[-1], (points[-1] - points[-2]).normalized()


def blade(name, length=1.0, width=0.36, bend=0.35, fold=0.12, tip=1.0, n=9):
    """葉・花びら。根もとが原点、+X へ伸び、+Z が表"""
    if name in _meshes:
        return _meshes[name]
    verts, faces = [], []
    for i in range(n + 1):
        t = i / n
        w = width * (math.sin(math.pi * t ** tip) ** 0.8 if 0 < t < 1 else 0.02)
        for s in (-1, -0.5, 0, 0.5, 1):
            verts.append((length * t, w * s, -bend * length * t * t + fold * abs(s) * w * 2))
    for i in range(n):
        for j in range(4):
            a = i * 5 + j
            faces.append((a, a + 5, a + 6, a + 1))
    mesh = mesh_of(name, verts, faces)
    _meshes[name] = mesh
    return mesh


def flower(name, petal, heart='#f6c64a', petals=6, layers=1, cup=0.35, wide=0.42, tip=1.5):
    """花（+Z が正面、半径およそ 1）。1つの形にまとめて使い回す"""
    if name in _meshes:
        return _meshes[name]
    verts, faces, index = [], [], []
    for layer in range(layers):
        count = max(4, petals - layer)
        size = 1 - 0.27 * layer
        for k in range(count):
            a = (k + 0.5 * layer) / count * math.tau
            turn = Matrix.Rotation(a, 3, 'Z') @ Matrix.Rotation(-(cup + 0.34 * layer), 3, 'Y')
            base = len(verts)
            n = 7
            for i in range(n + 1):
                t = i / n
                w = wide * size * (math.sin(math.pi * min(1, t ** tip * 0.93 + 0.04)) ** 0.62)
                for s in (-1, -0.5, 0, 0.5, 1):
                    v = Vector((0.1 + 0.9 * size * t, w * s, -0.42 * size * t * t + 0.10 * abs(s) + 0.05 * layer))
                    verts.append(turn @ v)
            for i in range(n):
                for j in range(4):
                    q = base + i * 5 + j
                    faces.append((q, q + 5, q + 6, q + 1))
                    index.append(0)
    base = len(verts)
    seg = 12
    for i in range(6):
        b = i / 5 * math.pi / 2
        for j in range(seg):
            a = j / seg * math.tau
            verts.append((0.24 * math.cos(b) * math.cos(a), 0.24 * math.cos(b) * math.sin(a), 0.10 + 0.2 * math.sin(b)))
    for i in range(5):
        for j in range(seg):
            q, r = base + i * seg + j, base + i * seg + (j + 1) % seg
            faces.append((q, r, r + seg, q + seg))
            index.append(1)
    mesh = mesh_of(name, verts, faces, mats=[mat(petal, 0.6, sss=0.15, vary=0.10, thin=0.3), mat(heart, 0.7, vary=0.1)], index=index)
    _meshes[name] = mesh
    return mesh


def face(direction, spin=0.0):
    """+Z を direction へ向ける回転"""
    return Vector(direction).to_track_quat('Z', 'Y') @ Quaternion((0, 0, 1), spin)


LEAVES = ('#5f8f35', '#78a53f', '#477a30', '#8fb54c')
FLOWERS = {
    'rose': ('#f28fa3', '#f7d774', 7, 3), 'cream': ('#fbe9c6', '#f2b84b', 6, 2), 'sun': ('#ffd166', '#d98a35', 8, 2),
    'sky': ('#8fa8f2', '#fdf0b0', 5, 2), 'coral': ('#ff8f6b', '#ffe08a', 7, 3), 'white': ('#f7f3ea', '#f4c34d', 6, 1),
    'lilac': ('#c3a2ee', '#fff0b8', 6, 2), 'gold': ('#ffd97a', '#fff3c4', 7, 3),
}


def bloom(kind, at, size, direction, spin=None):
    petal, heart, petals, layers = FLOWERS[kind]
    return put(flower('f-' + kind, petal, heart, petals, layers), at, size, face(direction, rng.random() * 6.3 if spin is None else spin))


def leafy(at, size, direction, spread=0.9):
    """葉を1枚。direction の向きへ、少しばらつかせて伸ばす"""
    d = Vector(direction).normalized() + Vector((rng.uniform(-1, 1), rng.uniform(-1, 0.4), rng.uniform(-1, 1))) * spread * 0.6
    q = d.normalized().to_track_quat('X', 'Z') @ Quaternion((1, 0, 0), rng.uniform(-0.8, 0.8) - 0.9)
    return put(blade('leaf', 1, 0.3, 0.3, 0.1, 0.85), at, size * rng.uniform(0.75, 1.2), q, mat(rng.choice(LEAVES), 0.5, vary=0.16, thin=0.25))


def garland(points, kinds, leaf=0.10, bud=0.075, leaves=70, blooms=14, thick=0.03, front=(0, -1, 0.1)):
    """葉と花の飾り綱"""
    line(points, 0.012, mat('#5b6b34'))
    for i in range(leaves):
        p, d = along(points, (i + rng.random()) / leaves)
        a = rng.random() * math.tau
        side = Vector((0, -abs(math.cos(a)) - 0.2, 0)) + d.cross(Vector((0, 1, 0))) * math.sin(a) * 1.5
        leafy(p + side * thick * 0.6, leaf, side + d * rng.uniform(-0.9, 0.9), 0.7)
    for i in range(blooms):
        p, d = along(points, (i + 0.5 + rng.uniform(-0.25, 0.25)) / blooms)
        off = Vector((rng.uniform(-1, 1), -1.2, rng.uniform(-1, 1))) * thick
        look = Vector(front) + Vector((rng.uniform(-0.5, 0.5), 0, rng.uniform(-0.4, 0.4)))
        bloom(kinds[i % len(kinds)], p + off, bud * rng.uniform(0.82, 1.18), look)


def box(size, bevel=0.02):
    """底の中心が原点の、角の丸い箱"""
    key = 'box%.3f,%.3f,%.3f' % size
    if key in _meshes:
        return _meshes[key]
    mesh = bpy.data.meshes.new(key)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, size[2] / 2)) @ Matrix.Diagonal((*size, 1)))
    bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=3, affect='EDGES', profile=0.6)
    bm.to_mesh(mesh)
    bm.free()
    mesh.shade_smooth()
    _meshes[key] = mesh
    return mesh


def lamp(at, power, color, r=0.05):
    data = bpy.data.lights.new('lamp', 'POINT')
    data.energy, data.color, data.shadow_soft_size = power, srgb(color)[:3], r
    ob = bpy.data.objects.new('lamp', data)
    ob.location = at
    bpy.context.scene.collection.objects.link(ob)
    return ob


def render(path, scale=1.0, samples=48):
    scene = bpy.context.scene
    r = scene.render
    r.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.cycles.use_adaptive_sampling = True
    r.film_transparent = True
    r.resolution_x, r.resolution_y, r.resolution_percentage = int(W * scale), int(H * scale), 100
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGBA'
    r.image_settings.color_depth = '16'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    r.filepath = str(path)
    with open(str(path) + '.json', 'w') as f:
        json.dump(halos, f)
    bpy.ops.render.render(write_still=True)
