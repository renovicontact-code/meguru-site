# finished full-size pictures with the garden of world/: python3 looks.py kind n n n   -> ../look/KIND_TIME.jpg
import sys, time; sys.dont_write_bytecode = True; sys.path.insert(0, '..'); sys.path.insert(0, __import__('os').environ['FILM'] + '/world'); from back_lib import *; import camera, world
kind = sys.argv[1]; w = world.World(kind, 1, threads=1); B = Back(); os.makedirs(HERE + 'look', exist_ok=True)
for n in map(int, sys.argv[2:]):
    t = n / 30; what = 'fly' if n < 270 else 'feather'; sh = B.shadow(n); fn = lambda img, n: B.layer(what, n, camera, kind, sky=img); far = 219 <= n < 270
    img = w.compose(n, far=fn if far else None, near=None if far else fn, shadows=[w.cover(t, *sh)] if sh else []); cv2.imwrite(HERE + 'look/%s_%05.2f.jpg' % (kind, t), world.encode(img, seed=n)[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 93]); print(n, round(t, 2), flush=True)
