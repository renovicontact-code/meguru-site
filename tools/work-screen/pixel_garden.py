"""作業用画面の背景（夜の庭）のドット絵を描く。どれも横 320 ドットで、左右がつながる。
  python3 tools/work-screen/pixel_garden.py <出力フォルダ>
出力：garden-far.png（遠くの山）・garden-mid.png（木と茂み）・garden-ground.png（草地）・garden-sky.png（空の色の移り変わり）・garden-stars-1/2.png（星）
"""
import math
import random
import sys
from pathlib import Path

import numpy as np
from PIL import Image

T = 320
hexc = lambda s: (*(int(s[i:i + 2], 16) for i in (1, 3, 5)), 255)
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16


def blank(h):
    return np.zeros((h, T, 4), np.uint8)


def wave(x, parts, base):
    return base + sum(a * math.sin(math.tau * (n * x / T) + p) for n, a, p in parts)


def sky():
    """上は CSS の単色。地平線へ向かって明るくなるところだけを、点の混ぜ合わせで描く（横 4 ドットのくり返し）"""
    ramp = ['#0a1330', '#0e1a3e', '#13224d', '#1a2c5e', '#24386f', '#334881', '#465a94', '#5f6ca4', '#7e7fb2', '#a093bd', '#c2a9c4']
    h = 132
    out = np.zeros((h, 4, 4), np.uint8)
    for y in range(h):
        v = (y / (h - 1)) ** 1.15 * (len(ramp) - 1)
        for x in range(4):
            i = int(v) + (1 if (v - int(v)) > BAYER[y % 4, x] else 0)
            out[y, x] = hexc(ramp[min(i, len(ramp) - 1)])
    return out


def far():
    h = 62
    out = blank(h)
    for parts, base, cols in [
        ([(2, 9, 0.4), (5, 5, 1.7), (9, 2, 0.2)], 24, ('#5a6aa6', '#4c5b98')),
        ([(3, 7, 2.6), (4, 4, 0.9), (11, 1.5, 1.1)], 38, ('#3f5290', '#354884')),
    ]:
        for x in range(T):
            top = int(round(wave(x, parts, base)))
            for y in range(max(0, top), h):
                out[y, x] = hexc(cols[0] if y < top + 2 or (y < top + 5 and (x + y) % 2) else cols[1])
    return out


def mid(rng):
    h = 66
    out = blank(h)
    dark, base, lite, rim = map(hexc, ('#1a2d5a', '#223a6c', '#2f4f82', '#48709a'))

    def blob(cx, cy, r, squash=0.85):
        for y in range(int(cy - r), int(cy + r) + 1):
            for x in range(int(cx - r), int(cx + r) + 1):
                dx, dy = x - cx, (y - cy) / squash
                d = math.hypot(dx, dy)
                if d > r - 0.2 or not 0 <= y < h:
                    continue
                shade = (dx * 0.35 - dy) / r + (0.16 if (x * 7 + y * 3) % 5 == 0 else 0)
                out[y, x % T] = rim if shade > 0.86 else lite if shade > 0.42 else base if shade > -0.35 else dark

    for tx, size in [(18, 1.0), (62, 0.78), (104, 1.12), (150, 0.7), (196, 0.95), (228, 1.18), (276, 0.82)]:
        ground, r = h, 11 * size
        ty = h - 24 * size - 6
        for y in range(int(ty), ground):
            for x in range(-1, 2):
                out[y, (tx + x) % T] = dark if x else base
        for ox, oy, k in [(-0.75, 0.25, 0.72), (0.78, 0.2, 0.74), (0, -0.55, 0.95), (0.05, 0.25, 0.8)]:
            blob(tx + ox * r, ty + oy * r, r * k)
    for bx in range(0, T, 13):
        blob(bx + rng.randint(-3, 3), h - 1 + rng.randint(-1, 2), rng.randint(7, 11), 0.8)
    return out


def ground(rng):
    h = 34
    out = blank(h)
    band = [hexc(c) for c in ('#8fd0ac', '#5fae97', '#3f8a86', '#2f6d76', '#245565', '#1b4155', '#143146', '#0f2538')]
    top = 6
    edges = [0, 1, 3, 6, 10, 15, 21, 99]
    for x in range(T):
        rise = 1 if (x * 5 % 17) < 6 else 0
        for y in range(top - rise, h):
            d = y - (top - rise)
            i = next(k for k, e in enumerate(edges) if d < e or e == 99)
            if i > 1 and d == edges[i - 1] and (x + y) % 2:
                i -= 1
            out[y, x] = band[min(i, 7)]
    # 草の葉
    for x in range(0, T, 1):
        if rng.random() < 0.30:
            tall = rng.choice([1, 2, 2, 3])
            for k in range(tall):
                out[top - 1 - k, x] = band[1 if k < tall - 1 else 0]
    for _ in range(70):
        x, y = rng.randrange(T), rng.randrange(top + 3, h - 14)
        out[y, x] = out[y - 1, (x + 1) % T] = band[1 if y < top + 8 else 2]
    # 花（エコーの虹色）
    for i, x in enumerate(range(9, T, 21)):
        x = (x + rng.randint(-6, 6)) % T
        col, eye = [('#f9b0d8', '#ffe7a0'), ('#c2acf6', '#ffe7a0'), ('#fde59a', '#e8a868'), ('#a2d2fa', '#fff6e0'), ('#fff4f0', '#f6c667')][i % 5]
        y = rng.choice([top - 4, top - 3, top + 1, top + 4])
        for k in range(1, 4):
            out[y + k, x] = band[2]
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            out[y + dy, (x + dx) % T] = hexc(col)
        out[y, x] = hexc(eye)
    # 小石
    for x in (44, 131, 205, 290):
        y = top + 6
        for dx in range(5):
            out[y, (x + dx) % T] = hexc('#a7b4cf' if dx < 3 else '#7f8fb4')
            out[y + 1, (x + dx) % T] = hexc('#66779f')
        for dx in range(1, 4):
            out[y - 1, (x + dx) % T] = hexc('#ccd4e6')
    return out


def stars(rng, count):
    w, h = 200, 150
    out = np.zeros((h, w, 4), np.uint8)
    for _ in range(count):
        x, y = rng.randrange(2, w - 2), rng.randrange(2, h - 2)
        col = hexc(rng.choice(['#ffffff', '#dfe7ff', '#ffe9b8', '#e6d5ff']))
        out[y, x] = col
        if rng.random() < 0.16:
            for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
                out[y + dy, x + dx] = (*col[:3], 120)
    return out


def main(dest):
    dest.mkdir(parents=True, exist_ok=True)
    rng = random.Random(12)
    for name, px in {
        'garden-sky': sky(), 'garden-far': far(), 'garden-mid': mid(rng), 'garden-ground': ground(rng),
        'garden-stars-1': stars(rng, 34), 'garden-stars-2': stars(rng, 26),
    }.items():
        Image.fromarray(px).save(dest / f'{name}.png', optimize=True)
        print(name, px.shape[1::-1])


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else '.'))
