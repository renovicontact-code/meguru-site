"""作業用画面の月（garden-moon.png）：満ち欠けの 30 枚を横に並べた 1 枚の絵を書き出す。
0 が新月、15 が満月、また新月へもどる（並びと枚数は src/lib/sky-almanac.ts の MOON_FRAMES とそろえる）。
日本から南の空を見た向きなので、満ちていくときは右側、欠けていくときは左側が光る。
使い方: python3 -I tools/work-screen/pixel_moon.py public/work-screen
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

SIZE, FRAMES, FINE = 17, 30, 8
LIGHT, MIDDLE, SHADE = '#fffdf0', '#f3ecd2', '#d5cdc4'
# 月の海（# のところ）。左上に雨の海と嵐の大洋、右上に晴れの海・静かの海、右端に危難の海
SEAS = '''
.................
.................
......###........
....#####..##....
...######.####...
...#####.#####...
..####.#..####.#.
..###......####..
..###.......###..
..####......##...
..####.......#...
...##.##.........
....#..##........
.................
.................
.................
.................
'''.split()
SEA = {LIGHT: '#ebe4cf', MIDDLE: '#dcd3bd', SHADE: '#c3bab2'}


def hexc(value, alpha=255):
    return (*(int(value[i:i + 2], 16) for i in (1, 3, 5)), alpha)


def outline(index):
    """細い月の、光っているふち：円のふちに沿って、途切れない 1 点幅の線（両はしは、細いほど短い）"""
    c, thin = (SIZE - 1) / 2, min(index, FRAMES - index)
    edge = [max(x for x in range(SIZE) if math.hypot(x - c, y - c) <= SIZE / 2 - .2) for y in range(SIZE)]
    cells = set()
    for y in range(SIZE):
        if abs(y - c) > 3 + thin:
            continue
        # となりの、極に近い行のふちまで、横につなぐ
        nearer = y - 1 if y < c else y + 1 if y > c else y
        cells |= {(x, y) for x in range(min(edge[y], edge[nearer] + 1 if 0 <= nearer < SIZE else edge[y]), edge[y] + 1)}
    return cells if index < FRAMES / 2 else {(SIZE - 1 - x, y) for x, y in cells}


def frame(index):
    out = np.zeros((SIZE, SIZE, 4), np.uint8)
    if index == 0:
        return out
    c, r = (SIZE - 1) / 2, SIZE / 2
    phase = 2 * math.pi * index / FRAMES
    # 欠けぎわ：円の中の横の位置を -1〜1 で見て、満ちるときは右から光り、欠けるときは左に光が残る
    edge, waxing = math.cos(phase), index <= FRAMES / 2
    full = 1 - abs(index - FRAMES / 2) / (FRAMES / 2)
    rim = outline(index) if full < .34 else ()
    for y in range(SIZE):
        for x in range(SIZE):
            if math.hypot(x - c, y - c) > r - .2:
                continue
            lit = 0
            for fy in range(FINE):
                for fx in range(FINE):
                    px, py = (x - .5 + (fx + .5) / FINE - c) / r, (y - .5 + (fy + .5) / FINE - c) / r
                    half = math.sqrt(max(0, 1 - py * py))
                    lit += (px if waxing else -px) > edge * half
            if (x, y) in rim or lit > FINE * FINE * .42 and (full >= .34 or 1 < y < SIZE - 2):
                shade = (x - c + y - c) / r
                color = LIGHT if shade < -.25 + ((x + y) % 2) * .2 else MIDDLE if shade < .75 + ((x + y) % 2) * .2 else SHADE
                out[y, x] = hexc(SEA[color] if SEAS[y][x] == '#' else color)
            elif index != FRAMES / 2:
                # 影の側も、細い月のときほど、地球の照り返しでうっすら見える
                out[y, x] = hexc('#8fa0c8', int(12 + 26 * (1 - full)))
    return out


def main(dest):
    Image.fromarray(np.concatenate([frame(i) for i in range(FRAMES)], axis=1)).save(dest / 'garden-moon.png', optimize=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
