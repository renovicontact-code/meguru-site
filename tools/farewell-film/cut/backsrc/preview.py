# my part in the finished garden as a film (half size), with the front view before it: python3 preview.py kind first last
import sys, subprocess, json; sys.dont_write_bytecode = True; F0 = __import__('os').environ['FILM'] + '/'
for p in ('world', 'front'): sys.path.insert(0, F0 + p)
sys.path.insert(0, '..'); from back_lib import *; import camera, world
kind, a, b = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); sc = .5; w = world.World(kind, sc, threads=1); B = Back(); idx = json.load(open(F0 + 'front/frames/%s.json' % kind))['frames']
out = HERE + 'preview_%s.mp4' % kind; p = subprocess.Popen(['nice', '-n', '14', 'ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '%dx%d' % (w.W, w.H), '-r', '30', '-i', '-', '-c:v', 'libx264', '-threads', '1', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
def front(n):
    m = idx.get(str(n))
    if m is None or n > 168: return None
    c = cv2.imread(F0 + 'front/frames/%s/%04d.png' % (kind, n), cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535; c = c[..., [2, 1, 0, 3]]; W, H = camera.size(kind, 1); L = np.zeros((H, W, 4), np.float32); x, y = m['x'], m['y']; h, q = c.shape[:2]; a0, b0, a1, b1 = max(x, 0), max(y, 0), min(x + q, W), min(y + h, H)
    if a1 > a0 and b1 > b0: L[b0:b1, a0:a1] = c[b0 - y:b1 - y, a0 - x:a1 - x]
    return cv2.resize(L, (w.W, w.H), interpolation=cv2.INTER_AREA)
th = []
for n in range(a, b + 1):
    t = n / 30; f = front(n); fl = (lambda img, n: B.layer('fly', n, camera, kind, sc, sky=img)) if n in B.fm and n >= 169 else None; fe = B.layer('feather', n, camera, kind, sc) if n in B.em else None; sh = B.shadow(n)
    near = [x for x in (f, fl if n < 219 else None, fe) if x is not None]; img = w.compose(n, far=fl if n >= 219 else None, near=near or None, shadows=[w.cover(t, *sh)] if sh else []); q = float(ease(14.25, 15., t)); img = img * (1 - q) + dec(np.array((7, 21, 15), np.float32) / 255) * q
    u = world.encode(img, seed=n); p.stdin.write(np.ascontiguousarray(u).tobytes()); th.append(cv2.resize(u, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA))
p.stdin.close(); p.wait(); np.save('pv_%s.npy' % kind, np.array(th)); print('ok', out, len(th))
