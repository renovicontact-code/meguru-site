"""Proof pictures from the finished frames (frames/), laid on the still garden painting.

    python3 proof.py sheet            # sheet.png (wide) and sheet-tall.png: every 4th frame
    python3 proof.py stills           # still-*.png: full size
    python3 proof.py film wide|tall   # preview-wide.mp4 / preview-tall.mp4 (half size, 0 ... 5.73 s)
"""
import os
for k, v in (('OPENBLAS_NUM_THREADS', '1'), ('OMP_NUM_THREADS', '2')): os.environ.setdefault(k, v)
import subprocess, sys
import numpy as np, cv2
cv2.setNumThreads(2)
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'world'))
from frames import Frames
import camera
_L = np.where(np.arange(256) / 255. <= .04045, np.arange(256) / 255. / 12.92, ((np.arange(256) / 255. + .055) / 1.055) ** 2.4).astype(np.float32)
_BG = None


def garden(fmt, t):
    """the painting through the film camera, without wind or depth (linear light)"""
    global _BG
    if _BG is None: _BG = _L[cv2.imread(__import__('os').environ['FILM'] + '/garden/bg-3072.png')[..., ::-1]]
    W, H = camera.SIZE[fmt]; cx, cy, w, h = camera.window(fmt, t); k = W / w / 3.; M = np.array([[k, 0, W / 2 - cx * 3 * k + .5 * k - .5], [0, k, H / 2 - cy * 3 * k + .5 * k - .5]]); return cv2.warpAffine(_BG, M, (W, H), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def picture(D, f):
    p = np.maximum(garden(D.fmt, f / 30.), 0); D.put(p, f); return p


def show(p):
    p = np.clip(p, 0, 1); return (np.where(p <= .0031308, p * 12.92, 1.055 * np.power(np.maximum(p, 1e-8), 1 / 2.4) - .055) * 255 + .5).astype(np.uint8)[..., ::-1]


def small(a, k): return cv2.resize(a, None, fx=k, fy=k, interpolation=cv2.INTER_AREA).copy()


if __name__ == '__main__':
    what = sys.argv[1]
    if what == 'sheet':
        for fmt, name, k, cols in (('wide', 'sheet.png', .30, 6), ('tall', 'sheet-tall.png', .27, 11)):
            D = Frames(fmt); ims = []
            for f in range(0, D.last + 5, 4): a = small(show(picture(D, f)), k); cv2.putText(a, '%d  %.2f s' % (f, f / 30.), (6, 18), 0, .5, (0, 0, 0), 3); cv2.putText(a, '%d  %.2f s' % (f, f / 30.), (6, 18), 0, .5, (255, 255, 255), 1); ims.append(a)
            while len(ims) % cols: ims.append(np.zeros_like(ims[0]))
            cv2.imwrite(os.path.join(HERE, name), np.concatenate([np.concatenate(ims[i:i + cols], 1) for i in range(0, len(ims), cols)])); print(name, len(ims))
    elif what == 'stills':
        for fmt, times in (('wide', (.6, 1.2, 2.7, 3.5, 4.0, 4.7, 5.1)), ('tall', (1.0, 2.7, 4.7, 5.1))):
            D = Frames(fmt)
            for t in times: f = int(round(t * 30)); cv2.imwrite(os.path.join(HERE, 'still-%s-%.2f.png' % (fmt, t)), show(picture(D, f)), [cv2.IMWRITE_PNG_COMPRESSION, 5]); print(fmt, t, 'frame', f)
    else:
        fmt = sys.argv[2]; D = Frames(fmt); W, H = camera.SIZE[fmt]; w, h = W // 2, H // 2
        p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', '%dx%d' % (w, h), '-r', '30', '-i', '-', '-threads', '2', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', os.path.join(HERE, 'preview-%s.mp4' % fmt)], stdin=subprocess.PIPE)
        for f in range(0, 173): p.stdin.write(small(show(picture(D, f)), .5).tobytes())
        p.stdin.close(); print('film', fmt, p.wait())
