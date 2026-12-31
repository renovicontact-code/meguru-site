"""描いた亀を、庭の絵の上に、画面に出るときの大きさで置いて確かめる。

  python3 compose.py <亀の絵のフォルダ> <出力.png> <pc|hd|phone> [拡大=1] [向き] [一歩] [置く所 x,x,...] [足もとの y]

ブラウザーと同じ手順で重ねる：日かげの絵をそのまま置き、日なたの絵を、その場所の日当たり（0〜1）の濃さで重ねる。
日当たりは、亀の左はしから右はしまでの5か所で読む（mask-image の linear-gradient と同じ）。光のすじのふちに来た日は、頭だけが日なたに入る。
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent.parent / 'public/meguru/assets'
VIEWS = {  # 画面の幅・高さ・細かさ、足もとの高さ（庭の絵の y）、使われる背景
    'pc': (1440, 900, 2, 1128, 3072), 'hd': (1920, 1080, 1, 1140, 2048), 'phone': (390, 844, 3, 1365, 2048),
}


def cover(w, h):
    return max(w / 1024, h / 1536)


def light_at(grid, x, y):
    g = np.asarray(grid['light'], np.float32).reshape(grid['rows'], grid['cols'])
    u, v = x / 1024 * grid['cols'] - .5, y / 1536 * grid['rows'] - .5
    u, v = np.clip(u, 0, grid['cols'] - 1.001), np.clip(v, 0, grid['rows'] - 1.001)
    i, j = int(v), int(u)
    a, b = v - i, u - j
    return float((g[i, j] * (1 - b) + g[i, j + 1] * b) * (1 - a) + (g[i + 1, j] * (1 - b) + g[i + 1, j + 1] * b) * a)


def stops_at(grid, info, x, y):
    """日なたの絵を、どの濃さで重ねるか（絵の左はしから右はしまで、同じ間隔で5か所）"""
    k = length_at(y) / info['length']
    return [light_at(grid, x + (info['width'] * i / 4 - info['anchor'][0]) * k, y) for i in range(5)]


def length_at(y):
    """その奥行きでの、亀の長さ（庭の絵の画素）。0.24m、目の高さ 2.3m"""
    return 0.24 * (y - 700) / 2.3


def place(canvas, sprite, info, x, y, scale, strength):
    """canvas は細かさ scale（庭の絵1画素あたりの画素数）の背景。sprite を (x, y) に置く"""
    k = length_at(y) / info['length'] * scale
    h, w = sprite.shape[:2]
    m = np.array([[k, 0, x * scale - info['anchor'][0] * k], [0, k, y * scale - info['anchor'][1] * k]], np.float32)
    pre = sprite.astype(np.float32) / 255
    pre[..., :3] *= pre[..., 3:]
    pre *= np.interp(np.arange(w), np.linspace(0, w, len(strength)), strength).astype(np.float32)[None, :, None] if np.ndim(strength) else strength
    over = 4  # 縮めるときに、ぎざぎざにならないよう、4倍で置いてから平均する
    x0, y0 = int(np.floor(m[0, 2])) - 2, int(np.floor(m[1, 2])) - 2
    tw, th = int(np.ceil(w * k)) + 5, int(np.ceil(h * k)) + 5
    n = m.copy()
    n[:, 2] -= (x0, y0)
    n = n * over
    n[:, 2] += (over - 1) / 2 * 0
    big = cv2.warpAffine(pre, n, (tw * over, th * over), flags=cv2.INTER_AREA if k * over < 1 else cv2.INTER_LINEAR)
    tile = cv2.resize(big, (tw, th), interpolation=cv2.INTER_AREA)
    H, W = canvas.shape[:2]
    a0, b0, a1, b1 = max(0, x0), max(0, y0), min(W, x0 + tw), min(H, y0 + th)
    if a1 <= a0 or b1 <= b0:
        return
    t = tile[b0 - y0:b1 - y0, a0 - x0:a1 - x0]
    canvas[b0:b1, a0:a1] = canvas[b0:b1, a0:a1] * (1 - t[..., 3:]) + t[..., :3]


def load(folder, side, k):
    folder = Path(folder)
    return [cv2.imread(str(folder / f'{side}-{k}-{name}.png'), cv2.IMREAD_UNCHANGED) for name in ('shade', 'sun')]


def garden(view):
    w, h, ratio, feet, width = VIEWS[view]
    scale = cover(w, h) * ratio
    im = cv2.imread(str(ASSETS / f'morning-garden-{width}.webp')).astype(np.float32) / 255
    return cv2.resize(im, (round(1024 * scale), round(1536 * scale)), interpolation=cv2.INTER_AREA if scale * 1024 < width else cv2.INTER_CUBIC), scale, feet


if __name__ == '__main__':
    folder, target, view = sys.argv[1:4]
    zoom = float(sys.argv[4]) if len(sys.argv) > 4 else 1
    side = sys.argv[5] if len(sys.argv) > 5 else 'right'
    step = int(sys.argv[6]) if len(sys.argv) > 6 else 0
    info = json.load(open(Path(folder) / 'info.json'))
    grid = json.load(open(HERE.parent / 'out/light.json'))
    canvas, scale, feet = garden(view)
    xs = [float(v) for v in sys.argv[7].split(',')] if len(sys.argv) > 7 else [60, 200, 340, 480, 620, 760, 900]
    if len(sys.argv) > 8:
        feet = float(sys.argv[8])
    for i, x in enumerate(xs):
        shade, sun = load(folder, side, (step + i) % 4)
        light = stops_at(grid, info, x, feet)
        place(canvas, shade, info, x, feet, scale, 1)
        place(canvas, sun, info, x, feet, scale, light)
        print(f'x={x:.0f}', ' '.join(f'{v:.2f}' for v in light))
    size = length_at(feet)
    y0, y1 = int((feet - size * 1.1) * scale), int((feet + size * .75) * scale)
    out = canvas[y0:y1, max(0, int((min(xs) - size * 1.4) * scale)):int((max(xs) + size * 1.2) * scale)]
    if zoom != 1:
        out = cv2.resize(out, None, fx=zoom, fy=zoom, interpolation=cv2.INTER_CUBIC)
    cv2.imwrite(target, (np.clip(out, 0, 1) * 255 + .5).astype(np.uint8))
    print(out.shape, 'turtle', round(size * scale), 'device px,', round(size * scale / VIEWS[view][2], 1), 'css px')
