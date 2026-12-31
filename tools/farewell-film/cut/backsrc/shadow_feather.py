"""Shadow of the feather on the lawn (numpy + cv2): the real outline thrown along the evening sun, softer and weaker with height."""
import numpy as np, cv2; from geo import *; import fall as FA
S = FA.SUN; KX, KY = S[0] / S[2], S[1] / S[2]                  # a point at height h throws its shadow to  (x - h KX, y - h KY)
Z0 = FA.EYE - (FA.Y1 - FA.HOR) * FA.D0 / FA.FOCAL + FA.ground()          # height of the grass tops where it lands
def ground_art(X, Y): return FA.CX + X * FA.FOCAL / Y, FA.HOR + (FA.EYE - Z0) * FA.FOCAL / Y
def shadow(t, k=4.0):
    """-> dict(mask float32 0..1 (k px per art px), x0, y0 (art px of its top left corner), ellipse) or None while the shadow is out of reach"""
    P = FA.body(t) + FA.anchor(t); m = FA.model(); n = m.n; nq = m.nq; h = np.clip(P[:, 2] - Z0, 0, None); hm = float(np.median(h[:m.nv * nq * 2]))
    if hm > 1.25: return None
    X, Y = P[:, 0] - h * KX, P[:, 1] - h * KY
    if Y.min() < 1.2: return None
    ax, ay = ground_art(X, Y); st = .62 * np.exp(-hm / .30) ; soft = (.006 + .15 * hm) * FA.FOCAL / FA.D0        # penumbra in art px
    pad = 3.2 * soft + 3; x0, y0 = np.floor(ax.min() - pad), np.floor(ay.min() - pad); W, H = int((ax.max() + pad - x0) * k) + 1, int((ay.max() + pad - y0) * k) + 1; q = np.stack([(ax - x0) * k, (ay - y0) * k], -1)
    if W * H > 4e6: return None
    acc = np.zeros((H, W), np.float32); i = np.arange(n * nq * 2).reshape(n, nq, 2); hv = h[:n * nq * 2].reshape(n, nq, 2).mean((1, 2)) if hm < .06 else None
    def draw(sel, weight):
        a = np.zeros((H, W), np.uint8); f = np.stack([i[sel][:, :-1, 0], i[sel][:, :-1, 1], i[sel][:, 1:, 1], i[sel][:, 1:, 0]], -1).reshape(-1, 4); pt = np.round(q[f] * 16).astype(np.int32)
        for p in pt: cv2.fillConvexPoly(a, p, 255, cv2.LINE_AA, 4)
        return a.astype(np.float32) / 255 * weight
    vane = np.arange(n) < m.nv
    if hv is None:
        acc = draw(vane, 1.0) + draw(~vane, .35) * 1.0; acc = np.minimum(acc, 1); s = soft * k; acc = cv2.GaussianBlur(acc, (0, 0), max(s, .8), sigmaY=max(s * .62, .6))
    else:                                                   # close to the lawn: parts that touch it have a crisp shadow, the raised ends a soft one
        out = np.ones((H, W), np.float32)
        for lo, hi in ((-1, .010), (.010, .022), (.022, .040), (.040, 9)):
            sel = (hv >= lo) & (hv < hi)
            if sel.any(): a = np.minimum(draw(vane & sel, 1.) + draw(~vane & sel, .3), 1); s = (.0022 + .16 * float(hv[sel].mean())) * FA.FOCAL / FA.D0 * k; out *= 1 - cv2.GaussianBlur(a, (0, 0), max(s, .7), sigmaY=max(s * .7, .6)) * (1 - .5 * min(1, float(hv[sel].mean()) / .08))
        acc = 1 - out
        # darkness between the blades directly under it
        b = np.minimum(draw(vane, 1.), 1); g = cv2.GaussianBlur(b, (0, 0), 3.4 * k, sigmaY=1.9 * k); acc = 1 - (1 - acc) * (1 - .45 * g)
    mask = acc * st; w = mask.sum() + 1e-9; yy, xx = np.mgrid[0:H, 0:W]; mx, my = (mask * xx).sum() / w, (mask * yy).sum() / w; c = np.array([[(mask * (xx - mx) ** 2).sum(), (mask * (xx - mx) * (yy - my)).sum()], [0, (mask * (yy - my) ** 2).sum()]]) / w; c[1, 0] = c[0, 1]; ev, vec = np.linalg.eigh(c)
    return dict(mask=mask, x0=float(x0), y0=float(y0), k=k, height=hm, strength=float(mask.max()), cx=float(x0 + (mx + .5) / k), cy=float(y0 + (my + .5) / k), rx=float(2 * np.sqrt(ev[1]) / k), ry=float(2 * np.sqrt(ev[0]) / k), angle=float(np.rad2deg(np.arctan2(vec[1, 1], vec[0, 1]))), blur=float(soft))
if __name__ == '__main__':
    import comp, time; cells = []
    for t in (12.6, 12.8, 12.95, 13.05, 13.13, 13.2, 13.33, 13.45, 13.8):
        a = time.time(); s = shadow(t)
        if s is None: print(t, None); continue
        print('%.2f h %.3f strength %.2f at (%.0f, %.0f) r %.1f x %.1f angle %.0f  %s %.2fs' % (t, s['height'], s['strength'], s['cx'], s['cy'], s['rx'], s['ry'], s['angle'], s['mask'].shape, time.time() - a))
        bg, sc = comp.window(490, 1175, 300, 600, 300); M = np.array([[sc / s['k'], 0, (s['x0'] - 340) * sc], [0, sc / s['k'], (s['y0'] - 1100) * sc]], np.float32); m = cv2.warpAffine(s['mask'], M, (600, 300), flags=cv2.INTER_AREA); cells.append(bg * (1 - m[..., None] * np.array((.92, .88, .70))))
    while len(cells) % 3: cells.append(np.zeros_like(cells[0]))
    comp.save('t_shadow.png', np.concatenate([np.concatenate(cells[i:i + 3], 1) for i in range(0, len(cells), 3)], 0))
