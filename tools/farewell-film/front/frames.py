"""Reads the finished frames of the front view and lays them on the garden.

    import sys; sys.path.insert(0, __import__('os').environ['FILM'] + '/front')
    from frames import Frames
    D = Frames('wide')                     # or 'tall'
    D.first, D.last                        # frames in which the dragon is in the picture (t = frame / 30)
    D.put(picture, f)                      # shadow on the lawn + dragon, in place; picture = full background of that frame, linear light, H x W x 3 float32
    D.shadow(picture, f)                   # only the shadow (put petals, grass and wind between shadow and dragon if you like)
    D.over(picture, f)                     # only the dragon
    rgba, x, y = D.load(f)                 # premultiplied linear float32 and the place of its top left pixel in the picture (whole px, may be negative);
                                           # after D.last: one empty pixel, so it may be called for any frame
    D.strength(f)                          # 1 while it hovers, 0 when it is far up: for an extra soft shade on the grass
"""
import json, os, sys
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'frames')
if os.path.join(HERE, '..', 'world') not in sys.path: sys.path.append(os.path.join(HERE, '..', 'world'))


def _ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Frames:
    def __init__(self, fmt='wide'):
        self.fmt = fmt; self.J = json.load(open(os.path.join(OUT, fmt + '.json'))); self.first, self.last = self.J['first'], self.J['last']; self.size = tuple(self.J['picture'])
        try: self.S = json.load(open(os.path.join(OUT, 'shadow.json')))
        except Exception: self.S = None

    def load(self, f):
        i = self.J['frames'].get(str(int(f)))
        if i is None: return np.zeros((1, 1, 4), np.float32), 0, 0
        a = cv2.imread(os.path.join(OUT, self.fmt, '%04d.png' % f), cv2.IMREAD_UNCHANGED); return a[..., [2, 1, 0, 3]].astype(np.float32) / 65535, i['x'], i['y']

    def over(self, picture, f):
        """the dragon over the picture (linear light, in place)"""
        r, x, y = self.load(f)
        H, W = picture.shape[:2]; h, w = r.shape[:2]; a, b, c, d = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
        if c > a and d > b: o = r[b - y:d - y, a - x:c - x]; p = picture[b:d, a:c]; p *= 1 - o[..., 3:]; p += o[..., :3]
        return picture

    def shadow(self, picture, f):
        """the shadow on the lawn (linear light, in place): takes away sunlight only where the grass is sunlit, and a little of the light of the sky right below"""
        if self.S is None or str(int(f)) not in self.S['frames']: return picture
        import camera
        t = f / 30.; H, W = picture.shape[:2]; cx, cy, w, h = camera.window(self.fmt, t); k = W / w; m = cv2.imread(os.path.join(OUT, 'shadow', '%04d.png' % f)).astype(np.float32) / 255
        M = np.array([[k, 0, (self.S['x0'] - cx + w / 2) * k + .5 * k - .5], [0, k, (self.S['y0'] - cy + h / 2) * k + .5 * k - .5]]); m = cv2.warpAffine(m, M, (W, H), flags=cv2.INTER_LINEAR); ys = np.nonzero(m.max((1, 2)) > .002)[0]
        if len(ys) == 0: return picture
        r = slice(ys[0], ys[-1] + 1); p = picture[r]; sun, sky = m[r][..., 2:3], m[r][..., 1:2]; L = cv2.GaussianBlur(p @ np.array([.30, .60, .10], np.float32), (0, 0), 1.1 * k + .3); lit = _ss(.045, .20, L)[..., None]
        p *= 1 - sun * (lit * np.array([.62, .57, .42], np.float32) + (1 - lit) * .10); p *= 1 - sky * np.array([.76, .70, .63], np.float32); return picture

    def strength(self, f): return self.S['frames'].get(str(int(f)), {}).get('strength', 0.) if self.S else 0.

    def put(self, picture, f): self.shadow(picture, f); return self.over(picture, f)
