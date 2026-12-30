"""庭の記念日の飾りを組み立てる部品（Blender の Python 版 bpy を使う）。

背景の庭の絵 public/meguru/assets/morning-garden.webp（もとの大きさは 1024×1536）と同じ見え方になるよう、カメラを合わせてある。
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
SUN = (-0.84, 0.10, -0.56)
rng = random.Random(1)
halos = []  # 光のにじみ（x, y, 半径）。finish.py が描き足す
feet = []   # 芝生に置いた物の足もと（x, y, 横の半径, 縦の半径）。finish.py が、手前にかぶさる芝を描く
boards = []  # 案内板の、文字を描く面の四すみ。finish.py が文字を入れる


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


def lean(at, v):
    """upright(at) の中に置いた点が、実際に見える位置"""
    at, v = Vector(at), Vector(v)
    return Vector((v.x + at.x / (at.y + BACK) * (v.y - at.y), v.y, v.z))


def foot(at, radius):
    x, y = screen(at)
    k = F / (at[1] + BACK)
    feet.append((x, y, radius * k, radius * k * (EYE / (at[1] + BACK))))


def halo(at, radius):
    halos.append((*screen(at), radius))


def reset(seed=1):
    global rng
    rng = random.Random(seed)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    halos.clear()
    feet.clear()
    boards.clear()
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
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.94, 0.87, 0.82, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.80
    # 夕日は右から。空の光は、木かげと土かべの照り返しの色。手前からの弱い光は、軒先の飾りが沈まないように足す
    for name, energy, color, angle, way in (('sun', 5.0, (1.0, 0.87, 0.67), 5, SUN), ('fill', 1.25, (1.0, 0.93, 0.85), 50, (-0.25, 0.9, -0.4))):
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


def paint(color, rough):
    """背景の絵の塗り方に寄せる色：木もれ日のまだら（夕日の向きに落ちる）と、筆のような色むら"""
    tree = bpy.data.node_groups.get('paint')
    if tree is None:
        tree = bpy.data.node_groups.new('paint', 'ShaderNodeTree')
        tree.interface.new_socket('Color', in_out='INPUT', socket_type='NodeSocketColor')
        tree.interface.new_socket('Color', in_out='OUTPUT', socket_type='NodeSocketColor')
        N, L = tree.nodes.new, tree.links.new
        come, go = N('NodeGroupInput'), N('NodeGroupOutput')
        where = N('ShaderNodeNewGeometry')
        turn = N('ShaderNodeMapping')  # 夕日の向きに見た面へ直す（同じ光の筋の中は、同じ明るさになる）
        turn.vector_type = 'POINT'
        turn.inputs['Rotation'].default_value = Vector(SUN).to_track_quat('Z', 'Y').inverted().to_euler()
        flat = N('ShaderNodeVectorMath')
        flat.operation = 'MULTIPLY'
        flat.inputs[1].default_value = (3.4, 2.3, 0.0)
        leaf = N('ShaderNodeTexNoise')
        leaf.inputs['Scale'].default_value, leaf.inputs['Detail'].default_value, leaf.inputs['Roughness'].default_value = 1.0, 2.5, 0.55
        spot = N('ShaderNodeValToRGB')
        spot.color_ramp.elements[0].position, spot.color_ramp.elements[0].color = 0.44, (0.84, 0.81, 0.83, 1)
        spot.color_ramp.elements[1].position, spot.color_ramp.elements[1].color = 0.54, (1.18, 1.11, 0.96, 1)
        dab = N('ShaderNodeTexNoise')
        dab.inputs['Scale'].default_value, dab.inputs['Detail'].default_value, dab.inputs['Roughness'].default_value = 13.0, 2.0, 0.5
        tone = N('ShaderNodeValToRGB')
        tone.color_ramp.elements[0].position, tone.color_ramp.elements[0].color = 0.30, (0.95, 0.93, 0.92, 1)
        tone.color_ramp.elements[1].position, tone.color_ramp.elements[1].color = 0.70, (1.04, 1.03, 1.02, 1)
        L(where.outputs['Position'], turn.inputs['Vector'])
        L(turn.outputs[0], flat.inputs[0])
        L(flat.outputs[0], leaf.inputs['Vector'])
        L(where.outputs['Position'], dab.inputs['Vector'])
        L(leaf.outputs['Fac'], spot.inputs[0])
        L(dab.outputs['Fac'], tone.inputs[0])
        last = come.outputs[0]
        for way in (spot, tone):
            mix = N('ShaderNodeVectorMath')
            mix.operation = 'MULTIPLY'
            L(last, mix.inputs[0])
            L(way.outputs[0], mix.inputs[1])
            last = mix.outputs[0]
        L(last, go.inputs[0])
    return tree


def mat(color, rough=0.62, sss=0.0, emit=0.0, coat=0.0, trans=0.0, metal=0.0, alpha=1.0, vary=0.0, thin=0.0, petal=False, grain=''):
    key = (color, rough, emit, coat, metal, alpha, vary, thin, petal, grain)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new('m%d' % len(_mats))
    m.use_nodes = True
    tree = m.node_tree
    N, L = tree.nodes.new, tree.links.new
    b = tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = max(rough, 0.42)  # つるっとした照りは、背景の絵にはない
    b.inputs['Metallic'].default_value = metal * 0.4
    b.inputs['Coat Weight'].default_value = coat * 0.25
    b.inputs['Coat Roughness'].default_value = 0.35
    b.inputs['Alpha'].default_value = alpha
    b.inputs['Base Color'].default_value = srgb(color)
    if emit:
        b.inputs['Emission Color'].default_value = srgb(color)
        b.inputs['Emission Strength'].default_value = emit
    tint = N('ShaderNodeRGB')
    tint.outputs[0].default_value = srgb(color)
    last = tint.outputs[0]
    if vary or petal:  # 物ごと・花びらごとに、少しずつ違う色
        info, isle = N('ShaderNodeObjectInfo'), N('ShaderNodeNewGeometry')
        both = N('ShaderNodeMath')
        both.operation = 'WRAP'
        plus = N('ShaderNodeMath')
        L(info.outputs['Random'], plus.inputs[0])
        L(isle.outputs['Random Per Island'], plus.inputs[1])
        L(plus.outputs[0], both.inputs[0])
        both.inputs[1].default_value, both.inputs[2].default_value = 1.0, 0.0
        k = max(vary, 0.16 if petal else 0)
        hsv = N('ShaderNodeHueSaturation')
        for socket, low, high, seed in (('Value', 1 - k * 1.3, 1 + k * 0.9, 1.0), ('Hue', 0.5 - k * 0.11, 0.5 + k * 0.11, 7.0)):
            mul, rnd = N('ShaderNodeMath'), N('ShaderNodeMapRange')
            mul.operation = 'MULTIPLY'
            mul.inputs[1].default_value = seed
            frac = N('ShaderNodeMath')
            frac.operation = 'FRACT'
            L(both.outputs[0], mul.inputs[0])
            L(mul.outputs[0], frac.inputs[0])
            L(frac.outputs[0], rnd.inputs['Value'])
            rnd.inputs['To Min'].default_value, rnd.inputs['To Max'].default_value = low, high
            L(rnd.outputs[0], hsv.inputs[socket])
        L(last, hsv.inputs['Color'])
        last = hsv.outputs[0]
    if petal:  # 花びらは、奥が濃く、先が明るい
        at, far = N('ShaderNodeTexCoord'), N('ShaderNodeVectorMath')
        far.operation = 'LENGTH'
        ramp = N('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = petal[0], (0.64, 0.55, 0.62, 1)
        ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = petal[1], (1.12, 1.10, 1.06, 1)
        mix = N('ShaderNodeVectorMath')
        mix.operation = 'MULTIPLY'
        L(at.outputs['Object'], far.inputs[0])
        L(far.outputs['Value'], ramp.inputs[0])
        L(last, mix.inputs[0])
        L(ramp.outputs[0], mix.inputs[1])
        last = mix.outputs[0]
    if grain:  # 木目（x：横に走る、z：たてに走る）
        at, long, streak = N('ShaderNodeNewGeometry'), N('ShaderNodeVectorMath'), N('ShaderNodeTexNoise')
        long.operation = 'MULTIPLY'
        long.inputs[1].default_value = (4, 46, 46) if grain == 'x' else (46, 46, 4)
        streak.inputs['Scale'].default_value, streak.inputs['Detail'].default_value, streak.inputs['Distortion'].default_value = 1.0, 4.0, 0.6
        ramp = N('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.34, (0.72, 0.66, 0.60, 1)
        ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.62, (1.12, 1.10, 1.06, 1)
        mix = N('ShaderNodeVectorMath')
        mix.operation = 'MULTIPLY'
        L(at.outputs['Position'], long.inputs[0])
        L(long.outputs[0], streak.inputs['Vector'])
        L(streak.outputs['Fac'], ramp.inputs[0])
        L(last, mix.inputs[0])
        L(ramp.outputs[0], mix.inputs[1])
        last = mix.outputs[0]
    if emit < 1:
        group = N('ShaderNodeGroup')
        group.node_tree = paint(color, rough)
        L(last, group.inputs[0])
        last = group.outputs[0]
    L(last, b.inputs['Base Color'])
    if thin:  # 紙・花びら・葉：うしろからの光を通す
        out = tree.nodes['Material Output']
        glow = N('ShaderNodeBsdfTranslucent')
        L(last, glow.inputs['Color'])
        mix = N('ShaderNodeMixShader')
        mix.inputs[0].default_value = thin
        L(b.outputs[0], mix.inputs[1])
        L(glow.outputs[0], mix.inputs[2])
        L(mix.outputs[0], out.inputs['Surface'])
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
    mesh = mesh_of(name, verts, faces, mats=[mat(petal, 0.7, vary=0.12, thin=0.3, petal=(0.15, 0.75)), mat(heart, 0.8, vary=0.1)], index=index)
    _meshes[name] = mesh
    return mesh


def face(direction, spin=0.0):
    """+Z を direction へ向ける回転"""
    return Vector(direction).to_track_quat('Z', 'Y') @ Quaternion((0, 0, 1), spin)


LEAVES = ('#7ea838', '#9cc044', '#5f8a34', '#bccb52', '#6e9a34')
FLOWERS = {
    'rose': ('#f2849b', '#f2cb6a', 7, 3), 'cream': ('#ffeccb', '#e8ab48', 6, 2), 'sun': ('#ffc95a', '#bd7a36', 8, 2),
    'sky': ('#93a8ff', '#f8eaa8', 5, 2), 'coral': ('#ffa587', '#f8d27c', 7, 3), 'white': ('#fffaf0', '#eab44a', 6, 1),
    'lilac': ('#bda2ff', '#f8e6aa', 6, 2), 'gold': ('#fccd6c', '#fbe8ae', 7, 3),
}


DEEP = {'rose': '#c8637c', 'cream': '#e2c08a', 'sun': '#dea040', 'sky': '#5567be', 'coral': '#dc7a55', 'white': '#e0cfac', 'lilac': '#7a5fbe', 'gold': '#dfaa50'}  # 花の玉の奥の色


def bush(kind, at, size, direction=(0, 0, 1)):
    """あじさいのような、小さな花が集まった玉（背景の絵のあじさいと同じ咲き方）"""
    name = 'bush-' + kind
    if name not in _meshes:
        verts, faces = [], []
        count = 120
        for i in range(count):
            z = 1 - 1.55 * (i + 0.5) / count
            a = i * 2.39996
            d = Vector((math.sqrt(max(0, 1 - z * z)) * math.cos(a), math.sqrt(max(0, 1 - z * z)) * math.sin(a), z * 0.82))
            q = face(d + Vector((0, 0, 0.1)), i * 1.3)
            c = d * (0.86 + 0.07 * ((i * 7) % 3))
            for k in range(4):
                turn = q @ Quaternion((0, 0, 1), k * math.pi / 2) @ Quaternion((0, 1, 0), -0.28)
                base = len(verts)
                for t, w in ((0.0, 0.03), (0.30, 0.62), (0.62, 0.86), (0.88, 0.60), (1.0, 0.06)):
                    for side in (-1, 0, 1):
                        verts.append(c + turn @ Vector((0.235 * t, 0.128 * w * side, 0.022 * abs(side) - 0.075 * t * t)))
                for row in range(4):
                    for col in range(2):
                        v = base + row * 3 + col
                        faces.append((v, v + 3, v + 4, v + 1))
        petal = FLOWERS[kind][0]
        _meshes[name] = mesh_of(name, verts, faces, mats=[mat(petal, 0.75, vary=0.13, thin=0.25, petal=(0.78, 1.04))])
    put(ball(16), at, (size * 0.86, size * 0.86, size * 0.74), None, mat(DEEP[kind], 0.95))
    return put(_meshes[name], at, size, face(direction, rng.random() * 6.3))


def bloom(kind, at, size, direction, spin=None):
    petal, heart, petals, layers = FLOWERS[kind]
    return put(flower('f-' + kind, petal, heart, petals, layers), at, size, face(direction, rng.random() * 6.3 if spin is None else spin))


def leafy(at, size, direction, spread=0.9):
    """葉を1枚。direction の向きへ、少しばらつかせて伸ばす"""
    d = Vector(direction).normalized() + Vector((rng.uniform(-1, 1), rng.uniform(-1, 0.4), rng.uniform(-1, 1))) * spread * 0.6
    q = d.normalized().to_track_quat('X', 'Z') @ Quaternion((1, 0, 0), rng.uniform(-0.8, 0.8) - 0.9)
    return put(blade('leaf', 1, 0.36, 0.34, 0.14, 0.8), at, size * rng.uniform(0.75, 1.2), q, mat(rng.choice(LEAVES), 0.5, vary=0.16, thin=0.25))


def garland(points, kinds, leaf=0.10, bud=0.075, leaves=70, blooms=14, thick=0.03, front=(0, -1, 0.1)):
    """葉と花の飾り綱。背景の本棚のつる草にならって、葉を多めに、花は小さめにする"""
    line(points, 0.012, mat('#4c5628'))
    leaf, bud, leaves, blooms = leaf * 0.86, bud * 0.70, int(leaves * 1.7), int(blooms * 1.5)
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


def render(path, scale=1.0, samples=48, band=(610, 1230)):
    """band は、飾りのある高さ（背景の絵の y）。その外は描かずに、透明のままにする"""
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
    r.use_border, r.use_crop_to_border = True, False
    r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = 0, 1, 1 - band[1] / H, 1 - band[0] / H
    r.image_settings.file_format = 'PNG'
    r.image_settings.color_mode = 'RGBA'
    r.image_settings.color_depth = '16'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    r.filepath = str(path)
    with open(str(path) + '.json', 'w') as f:
        json.dump({'halos': halos, 'feet': feet, 'boards': boards}, f)
    bpy.ops.render.render(write_still=True)
