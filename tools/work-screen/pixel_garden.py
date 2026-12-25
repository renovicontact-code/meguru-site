"""作業用画面の背景（庭）のドット絵を描く。どれも横 320 ドットで、左右がつながる。
  python3 tools/work-screen/pixel_garden.py <出力フォルダ>
出力（<時> は TONES の名前。1 日を 15 の時間帯に分けた色ちがいで、形はどれも同じ）：
  garden-sky-<時>.png（空の色の移り変わり）・garden-far-<時>.png（遠くの山）・garden-mid-<時>.png（木と茂み）
  garden-ground-<時>.png（草地）・garden-cloud-<時>.png（雲。夜はなし）
  garden-stars-1/2.png（星）・garden-sun.png・garden-moon.png
時間帯の時刻と、そのあいだの混ぜ方は src/lib/work-sky.ts にある（隣り合う 2 枚を重ねて、少しずつ入れ替える）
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


# ---- 時間帯ごとの色 ----
# 夜の色（はじめに描いた色）。昼の色に、その時間帯の光の色をかけて、ほかの時間帯の色を作る
NIGHT = {
    'sky': ['#0a1330', '#0e1a3e', '#13224d', '#1a2c5e', '#24386f', '#334881', '#465a94', '#5f6ca4', '#7e7fb2', '#a093bd', '#c2a9c4'],
    'far': ['#5a6aa6', '#4c5b98', '#3f5290', '#354884'],
    'mid': ['#1a2d5a', '#223a6c', '#2f4f82', '#48709a'],
    'ground': ['#8fd0ac', '#5fae97', '#3f8a86', '#2f6d76', '#245565', '#1b4155', '#143146', '#0f2538'],
}
DAY = {
    'far': ['#8fbfd8', '#7db0cd', '#74ad9e', '#639d90'],
    'mid': ['#2d7350', '#3b8c5a', '#59a968', '#93cf80'],
    'ground': ['#d6ee8e', '#a9d96c', '#80c45a', '#62ad52', '#4c974c', '#3d8246', '#316e3f', '#285c38'],
}
# sky … 上から地平線への色。light … 昼の色にかける光。haze … 遠くほど混ざる空気の色と、その濃さ（遠くの山・木・草）
# night … 夜の色を混ぜる割合。cloud … 雲の明るいところ・地の色・影
TONES = {
    'midnight': dict(night=1, dim=.8, sky=['#060c22', '#0a1330', '#101c42', '#1b2a58', '#2e3d70', '#4b5487', '#6f6d9b']),
    'latenight': dict(night=1, dim=.86, sky=['#080f28', '#0d1737', '#15234c', '#223263', '#3a4679', '#5f6190', '#8a7ca6']),
    'predawn': dict(night=.8, light='#7f7fb8', haze='#8a7fb4', mix=(.35, .12, .04), sky=['#111b42', '#1d2a5a', '#303c74', '#4d4f8c', '#7a68a2', '#b088ae', '#e0a9ae'], cloud=['#8f7fb2', '#5f5c96', '#46487f']),
    'dawn': dict(night=.42, light='#b3a0c6', haze='#c9a3bd', mix=(.42, .16, .05), sky=['#2f4480', '#4a5b9a', '#7376b0', '#a78fbd', '#dba8b8', '#f7c3ac', '#ffdcae'], cloud=['#ffd2c4', '#d9a2bb', '#9d86b6']),
    'sunrise': dict(night=.12, light='#f3cdb4', haze='#ffd3ab', mix=(.42, .18, .06), sky=['#5b86c4', '#7f9fd2', '#a9b7d8', '#d5c6d2', '#f8d0b8', '#ffd99f', '#ffe9ad'], cloud=['#fff0d8', '#ffcdb0', '#dba3ae']),
    'morning': dict(light='#fdf3dc', haze='#e8f1ee', mix=(.34, .12, .03), sky=['#5fa6e2', '#7bb9ea', '#98caef', '#b6daf2', '#d3e8f0', '#ebf1e4', '#fbf3d2'], cloud=['#ffffff', '#f1f4f4', '#cfdde8']),
    'forenoon': dict(light='#ffffff', haze='#d9f0fa', mix=(.24, .08, .02), sky=['#3f93e0', '#57a4e7', '#73b6ed', '#91c7f1', '#afd8f4', '#ccE7f7', '#e6f5f8'], cloud=['#ffffff', '#eef6fb', '#c3dcee']),
    'noon': dict(light='#ffffff', haze='#c8eaf9', mix=(.18, .05, 0), sky=['#2482dc', '#3d95e4', '#5aa9eb', '#79bdf0', '#9acff4', '#bbe1f8', '#daf1fb'], cloud=['#ffffff', '#edf6fc', '#b9d8ee']),
    'afternoon': dict(light='#fff8e6', haze='#e3edec', mix=(.24, .07, .01), sky=['#3b8ad6', '#559cdd', '#72afe3', '#92c1e6', '#b3d2e6', '#d3e1df', '#eee9cf'], cloud=['#ffffff', '#f6f1e6', '#cfd8de']),
    'goldenhour': dict(light='#ffdca6', haze='#ffdc9f', mix=(.38, .15, .05), sky=['#5b8fc6', '#7ba2cb', '#a0b5ca', '#c8c6bd', '#ead0a2', '#fbd283', '#ffdf8e'], cloud=['#fff4d2', '#ffdca4', '#d9b194']),
    'sunset': dict(night=.1, light='#f3a77e', haze='#ff9f66', mix=(.45, .2, .07), sky=['#4b5f9f', '#7470a5', '#a87ca0', '#d98a8c', '#f79c6d', '#ffb45c', '#ffd27a'], cloud=['#ffd9a0', '#ff9f7a', '#b56c8b']),
    'afterglow': dict(night=.36, light='#c07a94', haze='#d8708a', mix=(.42, .18, .06), sky=['#2c3670', '#4a417f', '#74508d', '#a96392', '#d97a86', '#f49674', '#ffbd7c'], cloud=['#f59a8c', '#a55f8c', '#6a4a80']),
    'dusk': dict(night=.76, light='#8a6fa8', haze='#8d6a9f', mix=(.34, .12, .04), sky=['#141d4a', '#222a60', '#383a77', '#584d8c', '#84649c', '#b680a4', '#dfa0a6'], cloud=['#8d6f9f', '#5a4f8a', '#403e74']),
    'night': dict(night=1),
    'deepnight': dict(night=1, dim=.92),
}
CLOUDLESS = {'midnight', 'latenight', 'night', 'deepnight'}
rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], float)
to_hex = lambda c: '#%02x%02x%02x' % tuple(int(round(v)) for v in np.clip(c, 0, 255))


def spread(stops, count):
    """色の並びを count 色にのばす"""
    at = np.linspace(0, len(stops) - 1, count)
    cols = np.array([rgb(c) for c in stops])
    return [to_hex([np.interp(v, range(len(stops)), cols[:, k]) for k in range(3)]) for v in at]


def palette(name):
    tone = TONES[name]
    night, dim = tone.get('night', 0), tone.get('dim', 1)
    out = {'sky': spread(tone.get('sky', NIGHT['sky']), 11), 'cloud': tone.get('cloud')}
    if 'sky' not in tone and dim != 1:
        out['sky'] = [to_hex(rgb(c) * dim) for c in out['sky']]
    # 花と小石は、明るさだけをその時間帯の光に合わせる
    light = rgb(tone.get('light', '#ffffff')) / 255
    out['tint'] = lambda c: to_hex(rgb(c) * ((1 - night) * light + night * dim))
    for layer, mix in zip(('far', 'mid', 'ground'), tone.get('mix', (0, 0, 0))):
        out[layer] = []
        for day, dark in zip(DAY[layer], NIGHT[layer]):
            lit = rgb(day) * light
            lit = lit + (rgb(tone.get('haze', '#ffffff')) - lit) * mix
            out[layer].append(to_hex(lit * (1 - night) + rgb(dark) * dim * night))
    return out


def sky(ramp):
    """上は CSS の単色。地平線へ向かって明るくなるところだけを、点の混ぜ合わせで描く（横 4 ドットのくり返し）"""
    h = 132
    out = np.zeros((h, 4, 4), np.uint8)
    for y in range(h):
        v = (y / (h - 1)) ** 1.15 * (len(ramp) - 1)
        for x in range(4):
            i = int(v) + (1 if (v - int(v)) > BAYER[y % 4, x] else 0)
            out[y, x] = hexc(ramp[min(i, len(ramp) - 1)])
    return out


def far(cols4):
    h = 62
    out = blank(h)
    for parts, base, cols in [
        ([(2, 9, 0.4), (5, 5, 1.7), (9, 2, 0.2)], 24, cols4[:2]),
        ([(3, 7, 2.6), (4, 4, 0.9), (11, 1.5, 1.1)], 38, cols4[2:]),
    ]:
        for x in range(T):
            top = int(round(wave(x, parts, base)))
            for y in range(max(0, top), h):
                out[y, x] = hexc(cols[0] if y < top + 2 or (y < top + 5 and (x + y) % 2) else cols[1])
    return out


def mid(rng, cols4):
    h = 66
    out = blank(h)
    dark, base, lite, rim = map(hexc, cols4)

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


def ground(rng, cols8, tint):
    h = 34
    out = blank(h)
    band = [hexc(c) for c in cols8]
    lit = lambda c: hexc(tint(c))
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
            out[y + dy, (x + dx) % T] = lit(col)
        out[y, x] = lit(eye)
    # 小石
    for x in (44, 131, 205, 290):
        y = top + 6
        for dx in range(5):
            out[y, (x + dx) % T] = lit('#a7b4cf' if dx < 3 else '#7f8fb4')
            out[y + 1, (x + dx) % T] = lit('#66779f')
        for dx in range(1, 4):
            out[y - 1, (x + dx) % T] = lit('#ccd4e6')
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


def cloud(cols):
    """底の平らな雲。明るいところ・地の色・影の 3 色"""
    h = 92
    out = blank(h)
    lite, base, dark = map(hexc, cols)
    # x, 底の y, 大きさ
    for cx, floor, size in [(34, 30, 1.0), (92, 74, .62), (148, 22, .7), (196, 58, 1.12), (262, 34, .8), (300, 84, .55)]:
        puffs = [(-17, 4, 6), (-9, 7, 8.5), (1, 9, 11), (11, 6.5, 8.5), (19, 4, 5.5)]
        for x in range(int(-26 * size) - 1, int(27 * size) + 2):
            for y in range(int(-22 * size) - 1, 1):
                # いちばん手前のふくらみ（中心からの深さが最も大きいもの）で、光の当たり方を決める
                depth, px, py, r = max(((r * size - math.hypot(x - px * size, y + py * size), px * size, py * size, r * size) for px, py, r in puffs))
                if depth <= 0 or not 0 <= floor + y < h:
                    continue
                facing = (-(x - px) * .45 - (y + py)) / r + ((x + y) % 2) * .16
                col = dark if y > -3.4 * size + ((x + y) % 2) else lite if facing > .52 and y < -5 * size else base
                out[floor + y, (cx + x) % T] = col
    return out


def disc(size, cols, bite=None):
    """太陽と月。bite … 欠けたところの (x, y, 半径)"""
    out = np.zeros((size, size, 4), np.uint8)
    c = (size - 1) / 2
    r = size / 2
    for y in range(size):
        for x in range(size):
            d = math.hypot(x - c, y - c)
            if d > r - .2 or (bite and math.hypot(x - bite[0], y - bite[1]) < bite[2]):
                continue
            shade = (x - c + y - c) / r
            out[y, x] = hexc(cols[0] if shade < -.25 + ((x + y) % 2) * .2 else cols[1] if shade < .75 + ((x + y) % 2) * .2 else cols[2])
    return out


def main(dest):
    dest.mkdir(parents=True, exist_ok=True)
    for name in TONES:
        rng, color = random.Random(12), palette(name)
        pieces = {'sky': sky(color['sky']), 'far': far(color['far']), 'mid': mid(rng, color['mid']), 'ground': ground(rng, color['ground'], color['tint'])}
        if name not in CLOUDLESS:
            pieces['cloud'] = cloud(color['cloud'])
        for piece, px in pieces.items():
            Image.fromarray(px).save(dest / f'garden-{piece}-{name}.png', optimize=True)
        print(name, 'top', color['sky'][0], 'floor', color['ground'][7])
    for name, px in {
        'garden-stars-1': stars(rng, 34), 'garden-stars-2': stars(rng, 26),
        'garden-sun': disc(21, ('#fffbe0', '#ffeaa0', '#ffd27a')), 'garden-moon': disc(17, ('#fffdf0', '#f3ecd2', '#d5cdc4'), (12.4, 4.6, 7.6)),
    }.items():
        Image.fromarray(px).save(dest / f'{name}.png', optimize=True)


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else '.'))
