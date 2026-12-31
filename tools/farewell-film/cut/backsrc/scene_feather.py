"""Blender scene of the falling feather, its shadow and its frames."""
import sys; sys.path.insert(0, __import__('os').environ['FILM'] + '/cut/backsrc')
from bl import *; import fall as FA, cv2
import flight as FL
def sky_feather(d):
    """the garden in the evening round the feather: glowing sky over the mountains, lilac dusk on our side, sunlit lawn below"""
    z = d[:, 2]; s = FL.sky_fn(d); lawn = np.array((.26, .27, .085)); w = smooth(z, -.10, .05)[:, None]; return lawn * (1 - w) + s * 1.12 * w
def barb_material(solid=False):
    M = bpy.data.materials.new('barb'); N = Nodes(M); a = N.attr('col'); base = a.outputs[0]; op = a.outputs[3]; gl = N.attr('gl').outputs[2]
    tc = N.gamma(base, 1.45); d = N.shader('ShaderNodeBsdfDiffuse', Color=base); tr = N.shader('ShaderNodeBsdfTranslucent', Color=tc); s = N.mixs(.50, d, tr)
    g = N.shader('ShaderNodeBsdfAnisotropic', Color=(1, .96, .90, 1), Roughness=.34); s = N.mixs(.085, s, g)
    em = N.n('ShaderNodeEmission'); N.link(tc, em.inputs[0]); em.inputs[1].default_value = .05; ad = N.n('ShaderNodeAddShader'); N.link(s, ad.inputs[0]); N.link(em.outputs[0], ad.inputs[1]); s = ad.outputs[0]
    # the light that runs along it: strongest on barbs that face the sun
    fr = N.n('ShaderNodeNewGeometry'); dt = N.n('ShaderNodeVectorMath', operation='DOT_PRODUCT'); N.link(fr.outputs['Normal'], dt.inputs[0]); dt.inputs[1].default_value = tuple(norm(FA.SUN + np.array((0, -.55, .55)))); k = N.math('POWER', N.math('ABSOLUTE', dt.outputs['Value']), 5.0)
    e2 = N.n('ShaderNodeEmission'); e2.inputs[0].default_value = (1.0, .90, .72, 1); N.link(N.math('MULTIPLY', gl, N.math('MULTIPLY_ADD', k, 1.5, .28)), e2.inputs[1]); ad = N.n('ShaderNodeAddShader'); N.link(s, ad.inputs[0]); N.link(e2.outputs[0], ad.inputs[1]); s = ad.outputs[0]
    N.out(s if solid else N.mixs(op, N.shader('ShaderNodeBsdfTransparent'), s)); return M
class FeatherScene:
    def __init__(self, threads=2, sun_e=5.2):
        self.S = start(threads); C = self.S.cycles; C.transparent_max_bounces = 16; C.max_bounces = 4; C.diffuse_bounces = 2; C.glossy_bounces = 1; C.transmission_bounces = 3; m = self.m = FA.model(); st = m.static(); self.parts = []
        # vanes and shaft are solid (fast), only the down is half transparent
        i0, i1, n = m.nv * m.nq * 2, m.n * m.nq * 2, st['nverts']; solid = np.r_[0:i0, i1:n]; down = np.r_[i0:i1]
        for name, idx, sol in (('feather', solid, True), ('down', down, False)):
            mp = np.full(n, -1); mp[idx] = np.arange(len(idx)); F = mp[st['F']]; F = F[(F >= 0).all(1)]; me = Mesh(name, F, np.zeros((len(idx), 2)), st['col'][idx], barb_material(sol), nverts=len(idx)); self.parts.append((me, idx, me.me.attributes.new('gl', 'FLOAT', 'POINT').name))
        self.sun = sun(FA.SUN, (1.0, .83, .60), sun_e, 2.5); self.back = sun(FL.sun_dir(9.), (1.0, .88, .72), 2.6, 5.0, 'back'); self.sky = sky(sky_feather, 1.0); self.cam = camera()
        # the lawn: only to bounce light and to darken the parts that touch it; not visible itself
        z = FA.EYE - (FA.Y1 - FA.HOR) * FA.D0 / FA.FOCAL + FA.ground() - .012; x = (FA.X1 - FA.CX) * FA.D0 / FA.FOCAL; g = 1.6; V = np.array([(x - g, FA.D0 - g, z), (x + g, FA.D0 - g, z), (x + g, FA.D0 + g, z), (x - g, FA.D0 + g, z)]); M = bpy.data.materials.new('lawn'); N = Nodes(M); N.out(N.shader('ShaderNodeBsdfDiffuse', Color=(.20, .235, .055, 1)))
        self.lawn = Mesh('lawn', [[0, 1, 2, 3]], np.zeros((4, 2)), np.ones((4, 3)), M, nverts=4); self.lawn.set(V); self.lawn.ob.visible_camera = False
    def points(self, t, clock=None): return FA.body(t, clock), FA.view(t)
    def frame(self, t, ppa, samples, blur=True, margin=9):
        P, (L, cam, D) = self.points(t); V = None
        if blur:
            h = 1 / 300; A, va = self.points(t - h); B, vb = self.points(t + h); V = ((B @ vb[1].T - A @ va[1].T) / (2 * h)) @ cam
        p, k = FA.glint(t); s = self.m.sall; w = (np.exp(-((s - p) / .085) ** 2) * k).astype(np.float32); a = FA.anchor(t)
        for me, idx, g in self.parts: me.me.attributes[g].data.foreach_set('value', w[idx]); me.set(P[idx], None if V is None else V[idx]); me.ob.location = tuple(a)
        self.back.data.energy = float(lerp(2.6, .25, smooth(FA.path(t)[1], 420, 1000)))
        f = FA.TL['length'] * ppa * D / FA.LEN; q = []
        for e in (-.5, .5):
            c = (P + (0 if V is None else V * e * .55 / 30)) @ cam.T; z = c[:, 2] + D; q.append(np.stack([c[:, 0] / z * f, -c[:, 1] / z * f], -1))
        q = np.concatenate(q); lo, hi = np.floor(q.min(0) - margin), np.ceil(q.max(0) + margin); W, H = (hi - lo).astype(int); ax, ay = -lo; off = np.array((0, 0, FA.EYE)); look(self.cam, np.stack([cam[0], cam[1], -L], 1), off, f, W, H, ax, ay); return render(samples, blur=blur), (float(ax), float(ay))
