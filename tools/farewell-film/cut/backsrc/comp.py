"""Composite over the garden painting (linear light)."""
import numpy as np, cv2, json
G3 = __import__('os').environ['FILM'] + '/garden/bg-3072.png'
_g = None
def dec(c): c = c.astype(np.float32); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def enc(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - .055)
def garden(k=1.0):
    """painting, linear, k px per art px (max 3)"""
    global _g
    if _g is None: _g = cv2.imread(G3)[..., ::-1]
    im = _g if k == 3 else cv2.resize(_g, (int(1024 * k), int(1536 * k)), interpolation=cv2.INTER_AREA); return dec(im / 255.)
def window(cx, cy, w, W, H, k=None):
    """crop of the painting: window w art px wide, W x H output; above the painting the top row is mirrored"""
    s = W / w; h = H / s; k = min(3.0, max(1.0, s)); g = garden(k); pad = int(400 * k); g = np.concatenate([g[1:pad + 1][::-1], g], 0)
    M = np.array([[k / s, 0, (cx - w / 2) * k + .5 * k / s - .5], [0, k / s, (cy - h / 2) * k + pad + .5 * k / s - .5]], np.float32)
    return cv2.warpAffine(g.astype(np.float32), M, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REFLECT), s
def put(bg, s, cx, cy, w, rgba, ax, ay, ppa, x, y):
    """rgba linear premultiplied, anchor pixel (ax, ay) on art point (x, y)"""
    H, W = bg.shape[:2]; h = H / s; r = s / ppa; ox = (x - (cx - w / 2)) * s - ax * r; oy = (y - (cy - h / 2)) * s - ay * r
    src = rgba
    if r < .75: src = cv2.resize(rgba, None, fx=r, fy=r, interpolation=cv2.INTER_AREA); r2 = 1.0
    else: r2 = r
    M = np.array([[r2, 0, ox + .5 * r2 - .5], [0, r2, oy + .5 * r2 - .5]], np.float32); l = cv2.warpAffine(src.astype(np.float32), M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    return l[..., :3] + bg * (1 - l[..., 3:])
def cam(fmt, t):
    import sys; sys.path.insert(0, __import__('os').environ['FILM'] + '/cut/backsrc'); from geo import pchip
    k = np.array(json.load(open(__import__('os').environ['FILM'] + '/timeline.json'))['camera'][fmt], float); return pchip(k[:, 0], k[:, 1:])(np.array(t))
def save(path, a): cv2.imwrite(path, (enc(a)[..., ::-1] * 255 + .5).astype(np.uint8))
