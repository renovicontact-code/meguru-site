"""python3 example.py KIND SCALE OUT.png n [n ...]    how the garden and the actors go together (reads the neighbours' parts, writes only OUT)"""
import os, sys, json, time
sys.dont_write_bytecode = True                                           # leaves the neighbours' folders untouched
HERE = os.path.dirname(os.path.abspath(__file__)); FILM = os.path.dirname(HERE)
for p in ('front', 'back', 'world'): sys.path.insert(0, os.path.join(FILM, p))
import numpy as np, cv2
import camera, world
cv2.setNumThreads(2)

kind, scale, out, frames = sys.argv[1], float(sys.argv[2]), sys.argv[3], [int(v) for v in sys.argv[4:]]
w = world.World(kind, scale, threads=2); F = B = None; pictures = []

def part(folder, n):
    """a layer of the flight or of the feather, laid on the output; and its description"""
    import back_lib; f = '%s/back/%s/%04d.json' % (FILM, folder, n)
    if not os.path.exists(f): print('not there yet:', f); return None, {}
    m = json.load(open(f)); a = back_lib.load('%s/back/%s' % (FILM, m['file']))
    return back_lib.place(a, m['ax'], m['ay'], m['ppa'], m['x'], m['y'], camera.window(kind, n / 30)[:3], w.W, w.H), m

for n in frames:
    t = n / camera.FPS; far, near, shadows = None, [], []
    if n <= 169:                                                         # the dragon seen from the front: its own shadow, a broad soft shade, then a crop at whole pixels
        if scale == 1:                                                   # the finished frames
            if F is None: from frames import Frames; F = Frames(kind)
            shadows = [F.shadow, (498, 1186, 180, 30, .55 * F.S['frames'].get(str(n), {}).get('strength', 0))]; near.append(F.load(n))
        else:                                                            # small: drawn on demand
            if F is None: from front import Front; F = Front(threads=2)
            shadows = [lambda img, n: F.cast(img, kind, n / camera.FPS, scale), (498, 1186, 180, 30, .55 * F.shadow_strength(t))]; near.append(F.on_screen(t, kind, scale))
    if 161 <= n <= 268:                                                  # the flight, later behind the leaves; in tall both views are in the picture at frames 168 and 169
        a, m = part('fly', n)
        if t < camera.TIMELINE['back']['behind_leaves_from']: near.append(a)
        else: far = a
    if n >= 282:                                                         # the feather, with its small shadow mask
        a, m = part('feather', n); near.append(a); s = m.get('shadow')
        if s: shadows = [w.cover(t, cv2.imread(FILM + '/back/' + s['file'], 0), s['x0'], s['y0'], s['ppa'])]
    c = time.process_time(); img = w.compose(n, far=far, near=near, shadows=shadows); u = world.encode(img, seed=n, threads=2); print('frame %d t %.2f  garden and assembly %.2f s cpu' % (n, t, time.process_time() - c), flush=True); pictures.append(u)
cv2.imwrite(out, np.concatenate(pictures, 1 if kind == 'tall' else 0)[..., ::-1])
