# front view and flight together in the real garden: python3 pair.py kind scale out.png ncol n n n  (first = first flight frame that is drawn)
import sys; sys.dont_write_bytecode = True; F0 = __import__('os').environ['FILM'] + '/'
for p in ('world', 'front'): sys.path.insert(0, F0 + p)
sys.path.insert(0, '..'); from back_lib import *; import camera, world, gc
kind, sc, out, nc = sys.argv[1], float(sys.argv[2]), sys.argv[3], int(sys.argv[4]); w = world.World(kind, sc, threads=1); B = Back(); cs = []
idx = json.load(open(F0 + 'front/frames/%s.json' % kind))['frames']
def front(n):
    m = idx.get(str(n)) if isinstance(idx, dict) else (idx[n] if n < len(idx) else None)
    if m is None: return None
    a = cv2.imread(F0 + 'front/frames/%s/%04d.png' % (kind, n), cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535; a = a[..., [2, 1, 0, 3]]; W, H = camera.size(kind, 1); L = np.zeros((H, W, 4), np.float32); x, y = m['x'], m['y']; h, q = a.shape[:2]
    a0, b0, a1, b1 = max(x, 0), max(y, 0), min(x + q, W), min(y + h, H)
    if a1 > a0 and b1 > b0: L[b0:b1, a0:a1] = a[b0 - y:b1 - y, a0 - x:a1 - x]
    return cv2.resize(L, (w.W, w.H), interpolation=cv2.INTER_AREA)
for n in map(int, sys.argv[5:]):
    f = front(n); b = B.layer('fly', n, camera, kind, sc); im = world.encode(w.compose(n, near=[x for x in (f, b) if x is not None]), seed=n)[..., ::-1].copy()
    cv2.putText(im, '%d %.2f %s%s' % (n, n / 30, 'F' if f is not None and f[..., 3].max() > .02 else '-', 'B' if b is not None and b[..., 3].max() > .02 else '-'), (8, 22), 0, .6, (20, 20, 20), 2, cv2.LINE_AA); cs.append(im)
while len(cs) % nc: cs.append(np.zeros_like(cs[0]))
cv2.imwrite(out, np.concatenate([np.concatenate(cs[i:i + nc], 1) for i in range(0, len(cs), nc)], 0)); print(cs[0].shape, len(cs))
