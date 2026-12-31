"""python3 overlap.py    from which frame on may the flying dragon lie behind the leaves of the big tree, without leaves popping up in front of it?
Reads the flight (back/), writes nothing.  Run it again when all flight frames are there, or when the path in timeline.json changes"""
import os, sys
sys.dont_write_bytecode = True; os.environ.setdefault('OMP_NUM_THREADS', '1'); HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(os.path.dirname(HERE), 'back')]
import cv2; cv2.setNumThreads(1)
import camera, world, back_lib
now = camera.TIMELINE['back']['behind_leaves_from']; B = back_lib.Back(); fr = sorted(B.fm); gaps = [n for n in range(fr[0], fr[-1] + 1) if n not in B.fm]; print('flight frames %d .. %d%s' % (fr[0], fr[-1], ', still missing: %s' % gaps if gaps else ''))
for kind in camera.SIZE:
    w = world.World(kind, .5); o = {}
    for n in fr: a, ax, ay, m = B.fly(n); L = back_lib.place(a, ax, ay, m['ppa'], m['x'], m['y'], camera.window(kind, n / camera.FPS)[:3], w.W, w.H)[..., 3]; o[n] = 4 * float((L * w.canopy(n / camera.FPS)[..., 3]).sum())
    k = next((n for n in fr if n - 1 in o and o[n] < 60 and o[n - 1] < 60), None); at = next((n for n in fr if n / camera.FPS >= now), None)
    print('%-5s timeline.json changes at %.2f s (frame %s): %s;  first invisible change: %s' % (kind, now, at, 'nothing to be seen' if at in o and o[at] < 60 else 'LEAVES POP UP, %d px of overlap' % o.get(at, -1), 'frame %d = %.3f s' % (k, k / camera.FPS) if k else 'none'))
