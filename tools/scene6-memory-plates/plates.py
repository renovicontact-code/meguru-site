"""Build the six landscape picture-book plates for the scene 6 flashback.

Each plate starts from the original portrait painting (1024x1536): light clean-up of
the baked-in grid noise, a crop around the moment, content-aware widening to the
spread's shape (1.297:1) with Echo/egg/book protected, then a gentle common grade.

Run from an empty working folder (it writes raw-<plate>.png there), then run finish.py:
    python3 tools/scene6-memory-plates/plates.py && python3 tools/scene6-memory-plates/finish.py
Needs numpy, opencv-python and Pillow.
"""
import os, sys, time
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
from multiprocessing import Pool
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from seams import widen

# the original portrait paintings (kept out of public/: only the finished plates are served)
SRC = os.path.join(HERE, 'originals') + os.sep
RATIO = 1.297
OUT_W, OUT_H = 1440, 1110

PLATES = {
    # name: (file, y0, y1, x0, x1, denoise h, protect ellipses in full-image coords (cx, cy, rx, ry))
    'sky':     ('memory-valley-flight.png', 0.08, 0.80, 0.0, 1.0, 3, [(0.5, 0.36, 0.2, 0.1), (0.62, 0.38, 0.09, 0.07), (0.3, 0.3, 0.16, 0.12)]),
    'branch':  ('memory-flight.webp',        0.0, 0.68, 0.0, 1.0, 3, [(0.5, 0.33, 0.3, 0.27), (0.48, 0.56, 0.14, 0.1), (0.8, 0.38, 0.22, 0.09)]),
    'fall':    ('memory-accident.webp',     0.12, 0.80, 0.0, 1.0, 3, [(0.72, 0.5, 0.18, 0.13), (0.55, 0.55, 0.26, 0.12), (0.12, 0.47, 0.08, 0.08)]),
    'shelter': ('memory-egg-shelter.webp',  0.17, 0.87, 0.0, 1.0, 3, [(0.42, 0.55, 0.3, 0.22), (0.33, 0.72, 0.3, 0.08)]),
    'time':    ('memory-time-passing.webp', 0.12, 0.90, 0.0, 1.0, 6, [(0.5, 0.7, 0.42, 0.14)]),
    'book':    ('memory-book-discovery.webp', 0.28, 0.92, 0.12, 1.0, 3, [(0.66, 0.585, 0.06, 0.035)]),
}


def ellipse_mask(W, H, ellipses):
    m = Image.new('L', (W, H), 0)
    d = ImageDraw.Draw(m)
    for (cx, cy, rx, ry) in ellipses:
        d.ellipse([(cx - rx) * W, (cy - ry) * H, (cx + rx) * W, (cy + ry) * H], fill=255)
    a = np.asarray(m).astype(np.float32) / 255
    return cv2.GaussianBlur(a, (0, 0), 6)


def build(key):
    f, y0, y1, x0, x1, h, ell = PLATES[key]
    t = time.time()
    im = np.asarray(Image.open(SRC + f).convert('RGB'))
    H, W = im.shape[:2]
    # the originals carry a faint printed grid; non-local means takes it out without softening edges much
    im = cv2.fastNlMeansDenoisingColored(np.ascontiguousarray(im), None, h, h, 5, 17)
    prot_full = ellipse_mask(W, H, ell)
    ya, yb, xa, xb = int(y0 * H), int(y1 * H), int(x0 * W), int(x1 * W)
    crop = np.ascontiguousarray(im[ya:yb, xa:xb])
    prot = np.ascontiguousarray(prot_full[ya:yb, xa:xb])
    ch, cw = crop.shape[:2]
    extra = int(round(ch * RATIO)) - cw
    wide = widen(crop, extra, prot) if extra > 0 else crop
    out = Image.fromarray(wide).resize((OUT_W, OUT_H), Image.LANCZOS)
    out.save(f'raw-{key}.png')
    print(key, crop.shape, '->', wide.shape, '%.1fs' % (time.time() - t), flush=True)
    return key


if __name__ == '__main__':
    keys = sys.argv[1:] or list(PLATES)
    with Pool(4) as p:
        p.map(build, keys)
