"""Blender scene of the flight: one call per film frame."""
import sys; sys.path.insert(0, __import__('os').environ['FILM'] + '/cut/backsrc')
from bl import *; from dragon import *; import flight as FL
FILL, FILLC = 2.8, (1.0, .93, .95)
class Flight:
    def __init__(self, threads=2, sun_e=7.0, sky_e=1.0):
        self.S = start(threads); self.d = Dragon(); fe, sk, ho = self.d.static()
        self.atlas = image('atlas', tex.atlas_map()); self.scales = image('scales', tex.scale_map())
        self.mf, self.ms, self.mh = feather_material(self.atlas), skin_material(self.scales), pearl_material()
        self.f = Mesh('feathers', fe['F'], fe['uv'], fe['col'], self.mf, nverts=fe['nverts']); self.s = Mesh('skin', sk['F'], sk['uv'], sk['col'], self.ms, relief=sk['relief'], nverts=sk['nverts'])
        self.h = Mesh('horns', ho['F'], ho['uv'], ho['col'], self.mh, nverts=ho['nverts'])
        self.sun = sun(FL.SUN, (1.0, .91, .78), sun_e, 3.5); self.rim = sun(norm(np.array((.80, .46, .38))), (1.0, .80, .56), 4.0, 5.0, 'rim'); self.fill = sun((0, -.6, -.8), FILLC, 0., 110., 'fill'); self.sky = sky(FL.sky_fn, sky_e); self.cam = camera()
    def verts(self, t):
        st, v = FL.state(t); P = self.d.build(st); return [p + st['offset'] for p in P], v
    def pose(self, t, blur=True):
        P, (L, cam, E, b, D) = self.verts(t); V = [None] * 3
        if blur:
            h = 1 / 240; A, va = self.verts(t - h); B, vb = self.verts(t + h); ds = (np.log(FL.span(t + h)) - np.log(FL.span(t - h))) / (2 * h)
            # motion as the eye sees it: in camera axes (the camera follows the anchor), plus the change of size
            V = [((q @ vb[1].T - p @ va[1].T) / (2 * h) + ds * (c @ cam.T) * np.array((1, 1, 0))) @ cam for p, q, c in zip(A, B, P)]
        for m, p, v in zip((self.f, self.s, self.h), P, V): m.set(p, v)
        self.P = P; self.V = V; self.viewdata = (L, cam, E, b, D); return P
    def crop(self, ppa, margin=10, limit=None):
        """projection of all points -> crop size, anchor pixel (from the top left), focal length in pixels"""
        L, cam, E, b, D = self.viewdata; t = self.t; f = FL.span(t) * ppa * D / SPAN; X = np.concatenate(self.P); Vv = np.concatenate(self.V) if self.V[0] is not None else 0 * X
        q = []
        for k in (-.5, .5):
            c = (X + Vv * k * .55 / 30) @ cam.T; z = c[:, 2] + D; q.append(np.stack([c[:, 0] / z * f, -c[:, 1] / z * f], -1))
        q = np.concatenate(q); lo, hi = np.floor(q.min(0) - margin), np.ceil(q.max(0) + margin)
        if limit is not None: lo = np.maximum(lo, limit[0]); hi = np.minimum(hi, limit[1])
        W, H = (hi - lo).astype(int); return int(W), int(H), -lo[0], -lo[1], f
    def frame(self, t, ppa, samples, blur=True, shutter=.5, margin=10, limit=None):
        self.t = t; self.pose(t, blur); from mathutils import Vector; self.sun.rotation_quaternion = Vector(-FL.sun_dir(t)).to_track_quat('-Z', 'Y'); W, H, ax, ay, f = self.crop(ppa, margin, limit); L, cam, E, b, D = self.viewdata
        # while she is over our heads the bright garden lights her belly a little from below (pearl, not brown)
        self.fill.data.energy = float(FILL * (1 - smooth(t, 5.95, 6.50))); self.fill.rotation_quaternion = Vector(-norm(-L * .75 - cam[1] * .55 - cam[0] * .25)).to_track_quat('-Z', 'Y')
        Rc = np.stack([cam[0], cam[1], -L], 1); look(self.cam, Rc, -L * D, f, W, H, ax, ay); return render(samples, blur=blur, shutter=shutter), (ax, ay)
