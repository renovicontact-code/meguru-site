"""Renders every frame of the front view into frames/ (about 5 minutes per format with 2 threads on a free machine).

    nice -n 12 python3 render.py wide            # frames/wide/0000.png ... and frames/wide.json
    nice -n 12 python3 render.py tall
    nice -n 12 python3 render.py shadow          # frames/shadow/0000.png ... and frames/shadow.json
    nice -n 12 python3 render.py wide 110 172    # only these frames (the list is brought up to date)

Needed again only when timeline.json (camera, front) or something in this folder changes.
Pictures: 16-bit RGBA, linear light, premultiplied alpha, 65535 = 1.0, cut to the part that is not empty.
Read them with frames.py (it also knows where each one belongs)."""
import os
for k, v in (('OPENBLAS_NUM_THREADS', '1'), ('OMP_NUM_THREADS', '2')): os.environ.setdefault(k, v)
import hashlib, json, sys, time
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'world'))
from front import Front
import camera
OUT = os.path.join(HERE, 'frames')


def keep_11_bits(v):
    """the last digits of bright values are only noise for the packer: 11 significant bits stay (error below 1/2000)"""
    e = np.floor(np.log2(np.maximum(v, 1))); s = np.exp2(np.maximum(e - 10, 0)); return np.minimum(np.round(v / s) * s, 65535).astype(np.uint16)


def write(path, a):
    tmp = path + '.tmp.png'; cv2.imwrite(tmp, a, [cv2.IMWRITE_PNG_COMPRESSION, 4, cv2.IMWRITE_PNG_STRATEGY, cv2.IMWRITE_PNG_STRATEGY_FILTERED]); os.replace(tmp, path)


def main():
    kind = sys.argv[1]; F = Front(threads=2); d = os.path.join(OUT, kind); os.makedirs(d, exist_ok=True); lst = os.path.join(OUT, kind + '.json')
    try: J = json.load(open(lst))
    except Exception: J = dict(frames={})
    a, b = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, 172)
    if len(sys.argv) <= 3: J = dict(frames={})
    J['timeline_md5'] = hashlib.md5(open(os.path.join(HERE, '..', 'timeline.json'), 'rb').read()).hexdigest(); t0 = time.time(); size = 0
    for f in range(a, b + 1):
        t = f / 30.; p = os.path.join(d, '%04d.png' % f)
        if kind == 'shadow':
            if F.shadow_strength(t) < .003: J['frames'].pop(str(f), None); continue
            sun, sky, x0, y0 = F.shadow(t, 1.); write(p, np.dstack([np.zeros_like(sun), sky, sun]).__mul__(255).__add__(.5).astype(np.uint8)); J.update(x0=x0, y0=y0, px_per_art=1., channels='B 0, G share of the sky light taken away, R share of the sunlight taken away; 255 = all'); J['frames'][str(f)] = dict(strength=round(F.shadow_strength(t), 4)); size += os.path.getsize(p); continue
        r, sx, sy = F.on_screen(t, kind); W, H = camera.SIZE[kind]; ys, xs = np.nonzero(r[..., 3] > .0008); inside = False
        if len(ys):
            y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; r = r[y0:y1, x0:x1]; sx += int(x0); sy += int(y0); inside = sx < W and sy < H and sx + r.shape[1] > 0 and sy + r.shape[0] > 0
        if not inside: J['frames'].pop(str(f), None); print(f, 'out of the picture', flush=True); continue
        write(p, keep_11_bits(np.clip(r, 0, 1) * 65535)[..., [2, 1, 0, 3]]); size += os.path.getsize(p); cx, cy, s = F.path(t)
        J['frames'][str(f)] = dict(x=sx, y=sy, w=int(r.shape[1]), h=int(r.shape[0]), chest=[round(float(v), 1) for v in camera.to_screen(kind, t, cx, cy)], subframes=F.last['nsub'], moves_px=F.last['move'])
        if f % 10 == 0: print(f, '%.0f s' % (time.time() - t0), '%.0f MB' % (size / 1e6), flush=True)
    J.update(format=kind, fps=30, first=min(map(int, J['frames'])), last=max(map(int, J['frames'])))
    if kind != 'shadow': J['picture'] = list(camera.SIZE[kind])
    json.dump(J, open(lst, 'w'), indent=0); print('ready', len(J['frames']), 'frames', J['first'], '-', J['last'], '%.0f s' % (time.time() - t0), '%.0f MB' % (size / 1e6), flush=True)


if __name__ == '__main__': main()
