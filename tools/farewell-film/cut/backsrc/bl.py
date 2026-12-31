"""Thin Blender layer: meshes that are rewritten every frame, materials, evening light, camera with the anchor on a chosen pixel, EXR -> numpy."""
import bpy, os, sys, time, math
import numpy as np
from geo import *
import tex
WORK = __import__('os').environ['FILM'] + '/cut/backsrc/'

def start(threads=2):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import addon_utils; addon_utils.enable('cycles', default_set=True)
    S = bpy.context.scene; R = S.render; C = S.cycles
    R.engine = 'CYCLES'; C.device = 'CPU'; R.threads_mode = 'FIXED'; R.threads = threads
    R.film_transparent = True; R.fps = 30; R.resolution_percentage = 100; R.use_persistent_data = True
    C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'; C.denoising_input_passes = 'RGB_ALBEDO_NORMAL'; C.denoising_prefilter = 'ACCURATE'
    C.use_adaptive_sampling = True; C.adaptive_threshold = 0.02; C.adaptive_min_samples = 8
    C.max_bounces = 7; C.diffuse_bounces = 4; C.glossy_bounces = 2; C.transmission_bounces = 5; C.transparent_max_bounces = 24; C.volume_bounces = 0
    C.caustics_reflective = False; C.caustics_refractive = False; C.sample_clamp_indirect = 6.0; C.sample_clamp_direct = 0
    C.filter_width = 1.35 if hasattr(C, 'filter_width') else 1.5
    R.image_settings.file_format = 'OPEN_EXR'; R.image_settings.color_mode = 'RGBA'; R.image_settings.color_depth = '32'; R.image_settings.exr_codec = 'ZIP'
    S.view_settings.view_transform = 'Standard'
    S.frame_set(1)
    return S

def image(name, a, srgb=False):
    """a: (H,W,4) float, row 0 = v 0"""
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True)
    im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(a.astype(np.float32).ravel()); im.update(); return im

class Nodes:
    def __init__(self, mat):
        self.m = mat; mat.use_nodes = True; self.t = mat.node_tree; self.t.nodes.clear()
    def n(self, kind, **kw):
        x = self.t.nodes.new(kind)
        for k, v in kw.items(): setattr(x, k, v)
        return x
    def link(self, a, b): self.t.links.new(a, b)
    def put(self, sock, v):
        if hasattr(v, 'is_output') or isinstance(v, bpy.types.NodeSocket): self.link(v, sock)
        else: sock.default_value = v
    def math(self, op, a, b=0.0, c=None, clamp=False):
        x = self.n('ShaderNodeMath', operation=op, use_clamp=clamp); self.put(x.inputs[0], a); self.put(x.inputs[1], b)
        if c is not None: self.put(x.inputs[2], c)
        return x.outputs[0]
    def mix(self, f, a, b, blend='MIX'):
        x = self.n('ShaderNodeMix', data_type='RGBA', blend_type=blend, clamp_factor=True); self.put(x.inputs[0], f)
        self.put(x.inputs[6], a); self.put(x.inputs[7], b); return x.outputs[2]
    def scale(self, col, f):
        x = self.n('ShaderNodeVectorMath', operation='SCALE'); self.put(x.inputs[0], col); self.put(x.inputs[3], f); return x.outputs[0]
    def gamma(self, col, g):
        x = self.n('ShaderNodeGamma'); self.put(x.inputs[0], col); self.put(x.inputs[1], g); return x.outputs[0]
    def attr(self, name):
        x = self.n('ShaderNodeAttribute', attribute_name=name); return x
    def rgb(self, c): return (c[0], c[1], c[2], 1.0)
    def shader(self, kind, **kw):
        x = self.n(kind)
        for k, v in kw.items(): self.put(x.inputs[k.replace('_', ' ')], v)
        return x.outputs[0]
    def mixs(self, f, a, b):
        x = self.n('ShaderNodeMixShader'); self.put(x.inputs[0], f); self.link(a, x.inputs[1]); self.link(b, x.inputs[2]); return x.outputs[0]
    def out(self, s):
        o = self.n('ShaderNodeOutputMaterial'); self.link(s, o.inputs[0])

def feather_material(atlas, name='feather', trans=.62, sat=1.9, gloss=.05, ambient=.07):
    M = bpy.data.materials.new(name); N = Nodes(M)
    uv = N.n('ShaderNodeUVMap', uv_map='uv'); t = N.n('ShaderNodeTexImage', image=atlas, interpolation='Linear', extension='EXTEND'); N.link(uv.outputs[0], t.inputs[0])
    sep = N.n('ShaderNodeSeparateColor'); N.link(t.outputs[0], sep.inputs[0]); R, G, B = sep.outputs[0], sep.outputs[1], sep.outputs[2]
    a = N.attr('col'); base = a.outputs[0]; soft = a.outputs[3]    # alpha of the colour = how strongly barbs and shaft are drawn
    det = N.math('MULTIPLY_ADD', N.math('SUBTRACT', R, .5), N.math('MULTIPLY', soft, .56), 1.0)
    col = N.scale(base, det)
    cream = (*lin((255, 246, 232)), 1); rimc = (*lin((255, 238, 214)), 1)
    col = N.mix(N.math('MULTIPLY', B, .80), col, rimc); col = N.mix(N.math('MULTIPLY', G, N.math('MULTIPLY', soft, .88)), col, cream)
    tc = N.gamma(col, sat)
    d = N.shader('ShaderNodeBsdfDiffuse', Color=col); tr = N.shader('ShaderNodeBsdfTranslucent', Color=tc)
    s = N.mixs(trans, d, tr)
    if gloss > 0:
        g = N.shader('ShaderNodeBsdfAnisotropic', Color=(1, .97, .94, 1), Roughness=.42); s = N.mixs(gloss, s, g)
    if ambient > 0:                                        # light that wanders about inside the layered feathers (keeps their depths coloured, never black)
        em = N.n('ShaderNodeEmission'); N.link(tc, em.inputs[0]); em.inputs[1].default_value = ambient; ad = N.n('ShaderNodeAddShader'); N.link(s, ad.inputs[0]); N.link(em.outputs[0], ad.inputs[1]); s = ad.outputs[0]
    s = N.mixs(t.outputs[1], N.shader('ShaderNodeBsdfTransparent'), s)
    N.out(s); return M

def skin_material(scales, name='skin'):
    """white scaled skin: col = colour, uv in scales, attribute 'relief' = how strongly the scales show"""
    M = bpy.data.materials.new(name); N = Nodes(M)
    uv = N.n('ShaderNodeUVMap', uv_map='uv'); t = N.n('ShaderNodeTexImage', image=scales, interpolation='Linear', extension='REPEAT'); N.link(uv.outputs[0], t.inputs[0])
    sep = N.n('ShaderNodeSeparateColor'); N.link(t.outputs[0], sep.inputs[0]); R, G, B = sep.outputs[0], sep.outputs[1], sep.outputs[2]
    a = N.attr('col'); base = a.outputs[0]; rel = N.attr('relief').outputs[2]
    shade = N.math('MULTIPLY_ADD', N.math('SUBTRACT', R, .80), N.math('MULTIPLY', rel, .75), 1.0)
    col = N.scale(base, shade); col = N.mix(N.math('MULTIPLY', G, N.math('MULTIPLY', rel, .75)), col, (*lin((255, 244, 232)), 1))
    bump = N.n('ShaderNodeBump'); N.put(bump.inputs['Strength'], N.math('MULTIPLY', rel, .55)); bump.inputs['Distance'].default_value = .010; N.link(B, bump.inputs['Height'])
    d = N.n('ShaderNodeBsdfDiffuse'); N.link(col, d.inputs[0]); N.link(bump.outputs[0], d.inputs['Normal'])
    tr = N.n('ShaderNodeBsdfTranslucent'); N.link(N.gamma(col, 1.25), tr.inputs[0])
    g = N.n('ShaderNodeBsdfAnisotropic'); g.inputs['Roughness'].default_value = .38; N.link(bump.outputs[0], g.inputs['Normal'])
    sh = N.n('ShaderNodeBsdfSheen'); sh.inputs['Color'].default_value = (1, .95, .9, 1); sh.inputs['Roughness'].default_value = .35
    s = N.mixs(.10, d.outputs[0], tr.outputs[0]); s = N.mixs(.055, s, g.outputs[0]); s = N.mixs(.18, s, sh.outputs[0])
    N.out(s); return M

def pearl_material(name='horn'):
    M = bpy.data.materials.new(name); N = Nodes(M)
    a = N.attr('col'); d = N.shader('ShaderNodeBsdfDiffuse', Color=a.outputs[0]); tr = N.shader('ShaderNodeBsdfTranslucent', Color=a.outputs[0])
    g = N.shader('ShaderNodeBsdfAnisotropic', Color=(1, .96, .92, 1), Roughness=.26); s = N.mixs(.16, d, tr); s = N.mixs(.13, s, g); N.out(s); return M

class Mesh:
    def __init__(self, name, F, uv, col, mat, relief=None, nverts=None):
        self.nv = nverts; me = self.me = bpy.data.meshes.new(name); F = np.asarray(F, np.int32)
        me.vertices.add(self.nv); me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel())
        me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, 4, dtype=np.int32)); me.update(calc_edges=True)
        me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
        U = me.uv_layers.new(name='uv'); U.data.foreach_set('uv', np.asarray(uv, np.float32)[F.ravel()].ravel())
        a = me.attributes.new('col', 'FLOAT_COLOR', 'POINT'); c = np.asarray(col, np.float32)
        if c.shape[1] == 3: c = np.concatenate([c, np.ones((len(c), 1), np.float32)], 1)
        a.data.foreach_set('color', c.ravel())
        if relief is not None: r = me.attributes.new('relief', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.asarray(relief, np.float32))
        self.vel = me.attributes.new('velocity', 'FLOAT_VECTOR', 'POINT')
        me.materials.append(mat); self.ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(self.ob)
    def set(self, P, V=None):
        self.me.vertices.foreach_set('co', np.asarray(P, np.float32).ravel())
        a = self.me.attributes['velocity']; a.data.foreach_set('vector', (np.zeros((self.nv, 3), np.float32) if V is None else np.asarray(V, np.float32)).ravel())
        self.me.update(); self.me.update_tag()

def sun(direction, color, energy, angle=3.0, name='sun'):
    """direction = towards the sun"""
    from mathutils import Vector
    L = bpy.data.lights.new(name, 'SUN'); L.energy = energy; L.color = color; L.angle = rad(angle); o = bpy.data.objects.new(name, L)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector(-np.asarray(direction, float)).to_track_quat('-Z', 'Y'); bpy.context.scene.collection.objects.link(o); return o

def sky(fn, strength=1.0, H=128):
    """fn(d) -> linear rgb for directions d (n,3)"""
    v, u = np.meshgrid((np.arange(H) + .5) / H, (np.arange(2 * H) + .5) / (2 * H), indexing='ij'); el = (v - .5) * PI; th = (u - .5) * 2 * PI
    d = np.stack([-np.cos(th) * np.cos(el), np.sin(th) * np.cos(el), np.sin(el)], -1)
    c = fn(d.reshape(-1, 3)).reshape(H, 2 * H, 3); im = image('sky', np.concatenate([c, np.ones((H, 2 * H, 1))], -1))
    w = bpy.context.scene.world or bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear()
    e = t.nodes.new('ShaderNodeTexEnvironment'); e.image = im; b = t.nodes.new('ShaderNodeBackground'); b.inputs[1].default_value = strength; o = t.nodes.new('ShaderNodeOutputWorld')
    t.links.new(e.outputs[0], b.inputs[0]); t.links.new(b.outputs[0], o.inputs[0]); w.cycles.sampling_method = 'MANUAL' if hasattr(w.cycles, 'sampling_method') else 'AUTOMATIC'
    try: w.cycles.sample_map_resolution = 256
    except Exception: pass
    return im

def camera():
    c = bpy.data.cameras.new('cam'); o = bpy.data.objects.new('cam', c); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera = o; o.rotation_mode = 'QUATERNION'
    c.clip_start = .05; c.clip_end = 1000; return o

def look(cam, R_cam, pos, f_px, W, H, ax, ay, ortho=None):
    """R_cam columns: right, up, back (Blender camera axes). (ax, ay) = pixel (from the top left) that lies on the optical axis"""
    from mathutils import Matrix
    r = bpy.context.scene.render; r.resolution_x, r.resolution_y = int(W), int(H); c = cam.data; c.sensor_fit = 'HORIZONTAL'; c.sensor_width = 36.0
    M = np.eye(4); M[:3, :3] = R_cam; M[:3, 3] = pos; cam.matrix_world = Matrix(M.tolist())
    c.shift_x = (W / 2 - ax) / W; c.shift_y = (ay - H / 2) / W
    if ortho is None: c.type = 'PERSP'; c.lens = 36.0 * f_px / W
    else: c.type = 'ORTHO'; c.ortho_scale = W * ortho       # metres per pixel

def render(samples, path=None, blur=True, shutter=.5):
    S = bpy.context.scene; S.cycles.samples = samples; S.render.use_motion_blur = blur; S.render.motion_blur_shutter = shutter
    p = path or WORK + 'tmp_%d.exr' % os.getpid(); S.render.filepath = p
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    if path is None: os.remove(p)
    return a.reshape(h, w, 4)[::-1].copy()        # linear, premultiplied, row 0 = top

def enc(c):
    c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - .055)
def shoulder(a, start=.72, top=1.0, white=2.6):
    """soft roll-off of the highlights that keeps their hue (linear, premultiplied)"""
    al = np.maximum(a[..., 3:], 1e-4); c = np.maximum(a[..., :3] / al, 0); m = c.max(-1, keepdims=True); x = np.clip((m - start) / (white - start), 0, None)
    y = np.where(m > start, start + (top - start) * (1 - np.exp(-x * (white - start) / (top - start))), m); k = y / np.maximum(m, 1e-6); c2 = c * k
    over_ = np.clip((m - 1.0) / 2.5, 0, 1); c2 = c2 + (y - c2) * over_ * .45; return np.concatenate([c2 * a[..., 3:], a[..., 3:]], -1)
def over(rgba, bg):
    """linear premultiplied over linear background"""
    return rgba[..., :3] + bg * (1 - rgba[..., 3:])
def save(path, lin_rgb):
    import cv2; cv2.imwrite(path, (enc(lin_rgb)[..., ::-1] * 255 + .5).astype(np.uint8))
import cv2
def straight16(im):
    """linear premultiplied -> straight sRGB 16 bit; the colour is carried on into the transparent part so that no dark fringe can appear"""
    a = np.clip(im[..., 3:], 0, 1); acc = im[..., :3].copy(); w = a[..., 0].copy(); c = np.zeros_like(acc); done = a[..., 0] > .02; c[done] = acc[done] / a[done]
    for s in (1.5, 4, 12, 40):
        A = cv2.GaussianBlur(np.concatenate([acc, w[..., None]], -1), (0, 0), s); m = (~done) & (A[..., 3] > 1e-4); c[m] = A[m][:, :3] / A[m][:, 3:]; done |= m
    c[~done] = (.8, .7, .8); q = np.concatenate([enc(c), a], -1); return (np.clip(q, 0, 1) * 65535 + .5).astype(np.uint16)
