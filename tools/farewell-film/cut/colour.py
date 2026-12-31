"""colour of the flight -> colour of the front view.  OkLab, linear light in, linear light out."""
import numpy as np
_M1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], np.float32)
_M2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]], np.float32)
_I1, _I2 = np.linalg.inv(_M1).astype(np.float32), np.linalg.inv(_M2).astype(np.float32)
def oklab(c): return np.cbrt(np.maximum(c @ _M1.T, 0)) @ _M2.T
def unlab(l): q = l @ _I2.T; return np.maximum((q * q * q) @ _I1.T, 0).astype(np.float32)
def match(rgba, k=1.0, sat=.62, lift=.045, a0=.030, b0=.016, glow=.35):
    """premultiplied linear RGBA of the flight -> the palette of the front view.  k: how much of it.  Strong colours are held back more than weak ones; where light shines through a feather (bright and coloured) more of the colour stays"""
    a = rgba[..., 3:]; m = a[..., 0] > 1e-3; out = rgba.copy(); c = rgba[m][:, :3] / a[m]; q = oklab(c); C0 = np.hypot(q[:, 1], q[:, 2]); keep = sat + glow * (1 - sat) * np.clip((q[:, 0] - .80) / .14, 0, 1) * np.clip((C0 - .04) / .06, 0, 1)
    n = q.copy(); n[:, 1] = a0 + (q[:, 1] - .052) * keep; n[:, 2] = b0 + (q[:, 2] + .015) * keep; L = q[:, 0]; n[:, 0] = L + lift * np.clip((1.0 - L) / .25, 0, 1) * np.clip((L - .2) / .3, 0, 1)
    out[m, :3] = unlab(q + (n - q) * k) * a[m]; return out
