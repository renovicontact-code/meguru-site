"""亀を、庭の絵と同じ見え方で描く（Blender の Python 版 bpy を使う）。

  python render.py <一歩の番号 0〜3> <right|left> <出力.npz> [細かさ=2] [サンプル数=96]

夕日だけの絵・空の光だけの絵・芝生に落ちる影を、別々に描いて1つのファイルにまとめる（混ぜる・筆のタッチをつけるのは finish.py）。
左向きは、右向きを裏返さない。夕日はいつも右から当たるので、左向きの亀は、おなかの側から照らされる。
"""
import math
import os
import sys
import tempfile

sys.dont_write_bytecode = True
import bpy  # numpy より先に読み込む
import numpy as np
from mathutils import Vector

import turtle

# ─── できあがりの絵の寸法（画素）。finish.py も、ここを見る ───
WIDTH, HEIGHT = 720, 312
ANCHOR = (462, 196)   # 亀の体のまん中の、芝生の上の点が来る所
UNIT = 338.0          # 甲羅の長さ
LEVEL = math.radians(27)   # 見おろす角度。芝生のこのあたりを見る角度に合わせる
AWAY = 26.0           # カメラまでの距離（甲羅いくつ分か）。庭の絵の、縁側の目の高さから見た遠さ
SUN = (-0.80, -0.26, -0.55)   # 夕日の向き。芝生に落ちている木の影のすじと、そろえてある
MIDDLE = 0.080        # 鼻先としっぽの先の、ちょうどまん中（甲羅の中心から前へ）
HEADING = {'right': math.radians(-9), 'left': math.radians(180 + 9)}  # ほんの少しだけ、こちらへ顔を向けて歩く


def node_color(tree, last, kind):
    """塗りの色むら（筆のような、大きめのまだら）"""
    N, L = tree.nodes.new, tree.links.new
    where = N('ShaderNodeTexCoord')
    dab = N('ShaderNodeTexNoise')
    dab.inputs['Scale'].default_value = 9.0
    dab.inputs['Detail'].default_value = 2.0
    ramp = N('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.32, (0.88, 0.88, 0.93, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.68, (1.10, 1.08, 1.02, 1)
    mix = N('ShaderNodeVectorMath')
    mix.operation = 'MULTIPLY'
    L(where.outputs['Object'], dab.inputs['Vector'])
    L(dab.outputs['Fac'], ramp.inputs[0])
    L(last, mix.inputs[0])
    L(ramp.outputs[0], mix.inputs[1])
    return mix.outputs[0]


def material(kind):
    rough, sheen, coat = {'shell': (0.46, 0.70, 0.22), 'belly': (0.6, 0.3, 0), 'skin': (0.66, 0.30, 0), 'claw': (0.5, 0.3, 0), 'eye': (0.12, 0.6, 0.6)}[kind]
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    tree = m.node_tree
    b = tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = sheen
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.35 if kind != 'eye' else 0.03
    color = tree.nodes.new('ShaderNodeAttribute')
    color.attribute_name = 'col'
    last = color.outputs['Color']
    if kind in ('shell', 'skin'):
        last = node_color(tree, last, kind)
        grain, bump = tree.nodes.new('ShaderNodeTexNoise'), tree.nodes.new('ShaderNodeBump')
        grain.inputs['Scale'].default_value, grain.inputs['Detail'].default_value = (38.0, 3.0) if kind == 'skin' else (24.0, 3.0)
        bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = (0.35, 0.006) if kind == 'skin' else (0.22, 0.006)
        where = tree.nodes.new('ShaderNodeTexCoord')
        tree.links.new(where.outputs['Object'], grain.inputs['Vector'])
        tree.links.new(grain.outputs['Fac'], bump.inputs['Height'])
        tree.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    tree.links.new(last, b.inputs['Base Color'])
    return m


def solid(name, verts, faces, colors, mat):
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(verts))
    mesh.vertices.foreach_set('co', np.asarray(verts, np.float32).ravel())
    mesh.loops.add(faces.size)
    mesh.loops.foreach_set('vertex_index', np.asarray(faces, np.int32).ravel())
    mesh.polygons.add(len(faces))
    mesh.polygons.foreach_set('loop_start', np.arange(0, faces.size, 4, dtype=np.int32))
    mesh.update(calc_edges=True)
    mesh.validate()
    layer = mesh.color_attributes.new(name='col', type='FLOAT_COLOR', domain='POINT')
    layer.data.foreach_set('color', np.c_[colors, np.ones(len(colors))].astype(np.float32).ravel())
    mesh.shade_smooth()
    mesh.materials.append(mat)
    ob = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def lawn(color):
    mesh = bpy.data.meshes.new('lawn')
    mesh.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
    m = bpy.data.materials.new('lawn')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = color
    b.inputs['Roughness'].default_value = 1.0
    b.inputs['Specular IOR Level'].default_value = 0.0
    mesh.materials.append(m)
    ob = bpy.data.objects.new('lawn', mesh)
    bpy.context.scene.collection.objects.link(ob)
    return ob, b


def sky(on):
    """空の光：真上の、ひんやりした夕空がいちばん明るい。横は木かげで暗く、土かべの照り返しで少しあたたかい

    庭の絵の石は、日かげでも、上の面が横の面の3倍くらい明るく塗られている。その差に合わせてある。
    """
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    tree = world.node_tree
    N, L = tree.nodes.new, tree.links.new
    back = tree.nodes['Background']
    back.inputs[1].default_value = 1.0 if on else 0.0
    where, split, ramp = N('ShaderNodeTexCoord'), N('ShaderNodeSeparateXYZ'), N('ShaderNodeValToRGB')
    L(where.outputs['Generated'], split.inputs[0])
    L(split.outputs['Z'], ramp.inputs[0])
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = 0.0, (0.38, 0.35, 0.24, 1)
    stops[1].position, stops[1].color = 1.0, (1.30, 1.42, 1.78, 1)
    for at, color in ((0.28, (0.44, 0.44, 0.38, 1)), (0.62, (0.92, 0.98, 1.10, 1))):
        stops.new(at).color = color
    L(ramp.outputs[0], back.inputs[0])
    return world


def shoot(scene, samples):
    """描いて、画素の並び（上から下、色は光の強さのまま、透明ぶんは掛けずみ）を返す"""
    r = scene.render
    scene.cycles.samples = samples
    path = os.path.join(tempfile.mkdtemp(), 'a.exr')
    r.filepath = path
    bpy.ops.render.render(write_still=True)
    image = bpy.data.images.load(path)
    w, h = image.size
    data = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(data)
    bpy.data.images.remove(image)
    os.remove(path)
    return data.reshape(h, w, 4)[::-1].copy()


def main(k, side, target, fine=2.0, samples=96, level=LEVEL, heading=None, sun=SUN):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    parts, spots = turtle.build(k, -1 if side == 'right' else 1)
    mats = {kind: material(kind) for kind in ('shell', 'belly', 'skin', 'claw', 'eye')}
    hub = bpy.data.objects.new('hub', None)
    scene.collection.objects.link(hub)
    way = HEADING[side] if heading is None else heading
    hub.rotation_euler = (0, 0, way)
    hub.location = (-MIDDLE * math.cos(way), -MIDDLE * math.sin(way), 0)
    animal = []
    for i, (v, f, c, kind) in enumerate(parts):
        ob = solid(f'{kind}{i}', v, f, c, mats[kind])
        ob.parent = hub
        animal.append(ob)
    ground, paint = lawn((0.10, 0.17, 0.035, 1))
    lamp = bpy.data.lights.new('sun', 'SUN')
    lamp.energy, lamp.color, lamp.angle = 3.6, (1.0, 0.80, 0.50), math.radians(4)
    light = bpy.data.objects.new('sun', lamp)
    light.rotation_mode = 'QUATERNION'
    light.rotation_quaternion = Vector(sun).to_track_quat('-Z', 'Y')
    scene.collection.objects.link(light)

    lens = bpy.data.cameras.new('eye')
    lens.sensor_fit = 'HORIZONTAL'
    lens.sensor_width = 36
    lens.lens = AWAY * UNIT / WIDTH * 36
    lens.clip_end = 200
    lens.shift_x = -(ANCHOR[0] - WIDTH / 2) / WIDTH
    lens.shift_y = (ANCHOR[1] - HEIGHT / 2) / WIDTH
    camera = bpy.data.objects.new('eye', lens)
    camera.location = (0, -AWAY * math.cos(level), AWAY * math.sin(level))
    camera.rotation_euler = (math.pi / 2 - level, 0, 0)
    scene.collection.objects.link(camera)
    scene.camera = camera

    r = scene.render
    r.engine = 'CYCLES'
    r.threads_mode, r.threads = 'FIXED', 2
    scene.cycles.device = 'CPU'
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 5
    scene.cycles.use_adaptive_sampling = True
    r.film_transparent = True
    r.resolution_x, r.resolution_y, r.resolution_percentage = round(WIDTH * fine), round(HEIGHT * fine), 100
    r.image_settings.file_format = 'OPEN_EXR'
    r.image_settings.color_mode = 'RGBA'
    r.image_settings.color_depth = '32'
    r.use_persistent_data = True
    skies = {True: sky(True), False: sky(False)}

    out = {}
    ground.visible_camera = False
    for name in ('sun', 'sky'):
        light.hide_render = name == 'sky'
        scene.world = skies[name == 'sky']
        # 日なたの芝は、金色に光っている。その照り返しが、おなかと顔を下から照らす
        paint.inputs['Base Color'].default_value = (0.46, 0.40, 0.085, 1) if name == 'sun' else (0.10, 0.17, 0.035, 1)
        out[name] = shoot(scene, samples)
    # 面の向き（空を向いた面の照り、夕日を向いたふちの光を、あとから筆で足すため）
    guide = bpy.data.materials.new('normal')
    guide.use_nodes = True
    tree = guide.node_tree
    tree.nodes.clear()
    where, scale, glow, end = (tree.nodes.new('ShaderNode' + n) for n in ('NewGeometry', 'VectorMath', 'Emission', 'OutputMaterial'))
    scale.operation = 'MULTIPLY_ADD'
    scale.inputs[1].default_value = scale.inputs[2].default_value = (0.5, 0.5, 0.5)
    tree.links.new(where.outputs['Normal'], scale.inputs[0])
    tree.links.new(scale.outputs[0], glow.inputs['Color'])
    tree.links.new(glow.outputs[0], end.inputs['Surface'])
    layer = scene.view_layers[0]
    layer.material_override, scene.cycles.use_denoising = guide, False
    light.hide_render, scene.world = True, skies[False]
    ground.hide_render = True
    out['normal'] = shoot(scene, 12)
    layer.material_override, scene.cycles.use_denoising = None, True
    ground.hide_render = False

    # 影だけ：亀をカメラから隠して、白い地面を写す（草を抜いたすきまにも、影がきちんとあるように）
    r.resolution_percentage = 50  # 影は、どのみちぼかすので、半分の細かさで足りる
    paint.inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1)
    ground.visible_camera = True
    for ob in animal:
        ob.visible_camera = False
    for name in ('sun', 'sky'):
        light.hide_render = name == 'sky'
        scene.world = skies[name == 'sky']
        dark = shoot(scene, 48)[..., :3].mean(2)
        out['fall_' + name] = np.clip(dark / np.percentile(dark, 99.5), 0, 1)

    # 目の位置（描いた絵の画素で）
    bpy.context.view_layer.update()
    seen = []
    for s in spots:
        p = hub.matrix_world @ Vector(s)
        q = camera.matrix_world.inverted() @ p
        x = -q.x / q.z * AWAY * UNIT + ANCHOR[0]
        y = q.y / q.z * AWAY * UNIT + ANCHOR[1]
        seen.append((x, y, -q.z))
    np.savez_compressed(target, eye=np.array(sorted(seen, key=lambda e: e[2])), fine=fine, **out)


if __name__ == '__main__':
    args = sys.argv[1:]
    main(int(args[0]), args[1], args[2], *(f(a) for f, a in zip((float, int), args[3:5])))
