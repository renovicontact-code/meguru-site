"""last retouch of two layers: a tiny group of white specks in the tree behind the house that looked like a small face, and remnants of the painted midday sky between the leaves of the big tree"""
import numpy as np, cv2

def land(P, box=(0, 280), K=3, at=(319.7, 577.5), R=21):
    """P: colour of the land layer (linear).  The specks are filled softly from the dark leaves around them, with the grain of the leaves beside them"""
    P = P.copy(); cx, cy = int((at[0] - box[0]) * K), int((at[1] - box[1]) * K); s = np.s_[cy - 40:cy + 40, cx - 40:cx + 40]; q = P[s].copy(); L = q @ np.array([.2126, .7152, .0722], np.float32)
    yy, xx = np.mgrid[-40:40, -40:40]; near = np.hypot(xx, yy) < R; base = np.median(L[near]); m = ((L > base * 1.55) | (q[..., 2] > 1.25 * np.maximum(q[..., 1], 1e-4))) & near; m = cv2.dilate(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) > 0
    f = q.copy(); f[m] = np.median(q[near & ~m], 0)
    for _ in range(900): f[m] = cv2.blur(f, (3, 3))[m]                      # soft membrane between the edges of the gap
    donor = P[cy - 40 + 46:cy + 40 + 46, cx - 40 - 52:cx + 40 - 52]; g = donor / np.maximum(cv2.GaussianBlur(donor, (0, 0), 7), 1e-4); g = np.clip(g, .72, 1.35)
    w = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.2)[..., None]; P[s] = q * (1 - w) + f * (1 + (g - 1) * .55) * w; return P, int(m.sum())

def canopy(P):
    """no blue that exceeds red and green: such spots are bits of the painted blue sky, and the film's sky behind the leaves is pale and warm"""
    e = np.maximum(P[..., 0], P[..., 1]); d = P[..., 2] - e * 1.04; Q = P.copy(); hit = d > 0; Q[..., 2] = np.where(hit, e * 1.04 + d * .12, P[..., 2]); return Q, int((d > .02).sum())

if __name__ == '__main__':
    A = __import__('os').environ['FILM'] + '/world/assets/'
    for n, f in (('land', land), ('canopy', canopy)): v = np.load(A + n + '.npy'); r, k = f(v[..., :3].astype(np.float32)); v[..., :3] = r.astype(np.float16); np.save(A + n + '.npy', v); print(n, 'changed px', k)
