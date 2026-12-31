"""できあがった亀を、一覧（sheet.png）と、庭に置いたところの絵にする。

  python3 show.py <亀の絵のフォルダ> <出力フォルダ>

  sheet.png        … 4つの一歩 × 右向き・左向き × 日なた・日かげ（芝に置いて、拡大）
  sheet-plain.png  … 同じものを、絵だけで（灰色の上に、重ねずに1枚ずつ）
  pc.png / phone.png           … 画面に出るときの大きさ（等倍）。上が、置く前。下が、置いたところ
  pc-close.png / phone-close.png … その拡大（4倍）
  year-pc.png / year-phone.png … 1年の道のり。ひと月ごとの亀を、1枚に並べたもの（等倍）。上が1年目、下が2年目
  page-pc.png / page-pad.png … いまのトップページの画面（パソコン・タブレット）に重ねたところ。上か左が、置く前
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

from compose import ASSETS, HERE, VIEWS, cover, garden, length_at, place, stops_at

GRID = json.load(open(HERE.parent / 'out/light.json'))
SHOTS = HERE.parent.parent  # いまのトップページの画面（top-pc.png など）


def load(folder, side, k):
    found = {p.stem: p for p in Path(folder).glob(f'{side}-{k}-*') if p.suffix in ('.webp', '.png')}
    return [cv2.imread(str(found[f'{side}-{k}-{name}']), cv2.IMREAD_UNCHANGED) for name in ('shade', 'sun')]


def over(back, im, strength=1.0):
    im = im.astype(np.float32) / 255
    a = im[..., 3:] * strength
    return back * (1 - a) + im[..., :3] * a


def save(path, im):
    cv2.imwrite(str(path), (np.clip(im, 0, 1) * 255 + .5).astype(np.uint8))


def label(im, text, x=14, y=30, size=.62):
    ink = np.zeros(im.shape[:2], np.uint8)
    cv2.putText(ink, text, (x, y), cv2.FONT_HERSHEY_SIMPLEX, size, 255, 1, cv2.LINE_AA)
    a = ink.astype(np.float32)[..., None] / 255 * .85
    im[:] = im * (1 - a) + a


def sheet(folder, out, info):
    paint = cv2.imread(str(ASSETS / 'morning-garden-3072.webp')).astype(np.float32) / 255
    w, h, (ax, ay) = info['width'], info['height'], info['anchor']

    def bed(x, y, k=10.7):  # パソコンで出る大きさ（庭の絵の1画素＝この絵の10.7画素）の芝
        x0, y0 = int((x - ax / k) * 3), int((y - ay / k) * 3)
        return cv2.resize(paint[y0:y0 + int(h / k * 3), x0:x0 + int(w / k * 3)], (w, h), interpolation=cv2.INTER_CUBIC)

    rows, plain = [], []
    for side in ('right', 'left'):
        pair = [load(folder, side, k) for k in range(4)]
        for name, spot, light in (('sun', (655, 1150), 1), ('shade', (360, 1128), 0)):
            row = []
            for k, (shade, sun) in enumerate(pair):
                c = over(over(bed(*spot), shade), sun, light).copy()
                label(c, f'{side} {k}  {name}')
                row.append(c)
            rows.append(np.hstack(row))
            plain.append(np.hstack([over(np.full((h, w, 3), .62, np.float32), p[light]) for p in pair]))
    for name, r in (('sheet', rows), ('sheet-plain', plain)):
        save(out / f'{name}.png', cv2.resize(np.vstack(r), None, fx=.75, fy=.75, interpolation=cv2.INTER_AREA))


def strips(folder, out, info):
    for view, y, spots, band in (
        ('pc', 1128, [(42, 'right', 0), (180, 'left', 1), (330, 'right', 2), (470, 'left', 3), (590, 'right', 1), (700, 'left', 2), (812, 'right', 3)], (1072, 1180)),
        ('phone', 1365, [(328, 'right', 1), (430, 'left', 0), (530, 'right', 3), (640, 'left', 2), (770, 'right', 0)], (1296, 1420)),
    ):
        canvas, scale, _ = garden(view)
        before = canvas.copy()
        for x, side, k in spots:
            shade, sun = load(folder, side, k)
            place(canvas, shade, info, x, y, scale, 1)
            place(canvas, sun, info, x, y, scale, stops_at(GRID, info, x, y))
        w = VIEWS[view][0] * VIEWS[view][2]
        x0 = (canvas.shape[1] - w) // 2
        y0, y1 = (int(v * scale) for v in band)
        crop = lambda im: im[y0:y1, x0:x0 + w]
        save(out / f'{view}.png', np.vstack([crop(before), crop(canvas)]))
        tiles = []
        size = length_at(y) * scale
        for x, _, _ in spots:
            cx, cy, a, b = int(x * scale), int((y - 6) * scale), int(size * .95), int(size * .55)
            cx = min(max(cx, a), canvas.shape[1] - a)
            tiles.append(cv2.resize(canvas[cy - b:cy + b, cx - a:cx + a], None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC))
        if len(tiles) % 2:
            tiles.append(np.zeros_like(tiles[0]))
        save(out / f'{view}-close.png', np.vstack([np.hstack(tiles[i:i + 2]) for i in range(0, len(tiles), 2)]))


def year(folder, out, info):
    """入会した日から、ひと月ごとに記念日まで。本当の道すじ（path-spots.json：src/lib/garden-turtle.ts が出した、ひと月ごとの [x, y, 何番目の一歩]）で、
    すじの中・外・ふち・岩の手前の、どこにいても絵になじむかを見る"""
    walks = {size: walk['spots'] for size, walk in json.load(open(HERE / 'path-spots.json')).items()}
    for view, size, up, down in (('pc', '1440x900', 58, 14), ('phone', '390x844', 76, 30)):
        w = VIEWS[view][0] * VIEWS[view][2]
        rows = []
        for sides in (('right',), ('left',)):
            # 電話の画面では、ひと月ごとの亀が重なるので、2枚に分ける
            for part in ((0, 1),) if view == 'pc' else ((0,), (1,)):
                canvas, scale, _ = garden(view)
                spots = [(i, *s) for i, s in enumerate(walks[size]) if i % 2 in part]
                for i, x, y, k in sorted(spots, key=lambda s: s[2]):
                    k = k if sides[0] == 'right' else (len(walks[size]) - 1 - i) % 4
                    shade, sun = load(folder, sides[0], k)
                    place(canvas, shade, info, x, y, scale, 1)
                    place(canvas, sun, info, x, y, scale, stops_at(GRID, info, x, y))
                ys = [s[1] for s in walks[size]]
                x0 = (canvas.shape[1] - w) // 2
                rows.append(canvas[int((min(ys) - up) * scale):int((max(ys) + down) * scale), x0:x0 + w])
        save(out / f'year-{view}.png', np.vstack(rows))


def page(folder, out, info):
    """いまのトップページの画面（細かさ1）に、亀を1匹だけ重ねる"""
    for view, shot, w, h, top, spots in (('pc', 'top-pc.png', 1440, 900, -779.9, [(300, 1128, 'right', 0)]), ('pad', 'top-pad.png', 820, 1180, -24, [(330, 1290, 'right', 2)])):
        path = SHOTS / shot
        if not path.exists():
            continue
        before = cv2.imread(str(path)).astype(np.float32) / 255
        scale = cover(w, h)
        left = (w - 1024 * scale) / 2
        after = before.copy()
        for x, y, side, k in spots:
            shade, sun = load(folder, side, k)
            light = stops_at(GRID, info, x, y)
            full = np.zeros((round(1536 * scale), round(1024 * scale), 3), np.float32)
            ox, oy = int(round(-left)), int(round(-top))
            full[oy:oy + h, ox:ox + w] = after[:full.shape[0] - oy, :full.shape[1] - ox]
            place(full, shade, info, x, y, scale, 1)
            place(full, sun, info, x, y, scale, light)
            after = full[oy:oy + h, ox:ox + w].copy()
        save(out / f'page-{view}.png', np.hstack([before, after]) if w < h else np.vstack([before[h // 2:], after[h // 2:]]))


if __name__ == '__main__':
    folder, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    info = json.load(open(folder / 'info.json'))
    sheet(folder, out, info)
    strips(folder, out, info)
    year(folder, out, info)
    page(folder, out, info)
