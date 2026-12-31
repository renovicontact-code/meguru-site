"""亀の明るさ・色の濃さ・線のくっきり具合を、庭の絵の石・岩・葉とくらべる（画面に出るときの大きさで）。

  python3 match.py <亀の絵のフォルダ> [向き] [一歩]
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

from compose import ASSETS, garden, length_at, light_at, load, place

folder = sys.argv[1]
side = sys.argv[2] if len(sys.argv) > 2 else 'right'
step = int(sys.argv[3]) if len(sys.argv) > 3 else 0
info = json.load(open(Path(folder) / 'info.json'))


def report(name, im, mask):
    rgb = im[..., ::-1]
    lum = rgb @ np.array([.299, .587, .114], np.float32)
    top, low = rgb.max(2), rgb.min(2)
    rich = (top - low) / np.maximum(top, .02)
    gx, gy = cv2.Sobel(lum, cv2.CV_32F, 1, 0, scale=1 / 8), cv2.Sobel(lum, cv2.CV_32F, 0, 1, scale=1 / 8)
    fine = np.abs(lum - cv2.GaussianBlur(lum, (0, 0), 1.2))
    line = np.hypot(gx, gy)
    p = lambda a, q: np.percentile(a[mask], q)
    mean = rgb[mask].mean(0)
    print(f'{name:16s} 明るさ {p(lum, 5):.2f} {p(lum, 25):.2f} {p(lum, 50):.2f} {p(lum, 75):.2f} {p(lum, 95):.2f}  濃さ {p(rich, 25):.2f} {p(rich, 50):.2f} {p(rich, 75):.2f}  '
          f'線 {p(line, 50) * 100:.1f} {p(line, 80) * 100:.1f} {p(line, 95) * 100:.1f}  細かさ {fine[mask].mean() * 1000:.1f}  平均 #' + ''.join('%02x' % round(v * 255) for v in mean))


for view, spots in (('pc', [(300, 1128), (650, 1150)]), ('phone', [(560, 1300), (430, 1365)])):
    canvas, scale, _ = garden(view)
    print('──', view)
    box = lambda x0, y0, x1, y1: (np.s_[int(y0 * scale):int(y1 * scale), int(x0 * scale):int(x1 * scale)])
    for name, b in (('池の石（手前）', (270, 978, 470, 1000)), ('飛び石', (30, 1040, 150, 1078)), ('岩（右）', (885, 1138, 975, 1172)), ('岩（下）', (760, 1450, 880, 1530)), ('葉（右）', (950, 1105, 1020, 1160)), ('芝（暗い）', (300, 1118, 420, 1138)), ('芝（明るい）', (560, 1140, 680, 1160))):
        im = canvas[box(*b)]
        report(name, im, np.ones(im.shape[:2], bool))
    shade, sun = load(folder, side, step)
    for (x, y), light in zip(spots, (0, 1)):
        c = canvas.copy()
        place(c, shade, info, x, y, scale, 1)
        place(c, sun, info, x, y, scale, light)
        only = np.zeros(c.shape[:2] + (3,), np.float32)
        solid = shade.copy()
        solid[..., :3] = 255
        solid[..., 3] = np.where(shade[..., 3] > 235, 255, 0)
        solid[int(info['anchor'][1]) + 30:, :, 3] = 0
        place(only, solid, info, x, y, scale, 1)
        report('亀 ' + ('日なた' if light else '日かげ'), c, only[..., 0] > .9)
