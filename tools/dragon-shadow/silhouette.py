"""竜の影の形を描く（トップページの庭を、1年に1度だけ横切る影。src/lib/dragon-shadow.ts）。

  python3 -I tools/dragon-shadow/silhouette.py [確かめる絵.png]

真上から見た、翼をひろげた最初の竜の形。シーン8の見送りの映像と同じ、羽根の翼・三日月の角・尾の先の羽根。
はばたきで翼だけを動かすので、1枚の絵の赤に体、緑に右の翼（左の翼は、裏返して使う）を入れる。
単位はメートル。原点は両肩のまんなか、+v が頭の向き、+u が右の翼の向き。
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parents[2] / 'public/meguru/assets/dragon-shadow.webp'
SIZE, FINE = 512, 4
# それぞれの絵に入っている範囲（u0, u1, v0, v1）。dragon-shadow.ts の BODY・WING と同じ
BODY = (-1.7, 1.7, -3.5, 1.9)
WING = (-0.1, 2.9, -1.5, 1.2)
SOFT = 0.026  # ふちのぼけ（m）。太陽の大きさのぶん、影のふちはやわらかい


def bezier(points, steps=40):
    out = []
    for i in range(steps + 1):
        p = [np.array(q, float) for q in points]
        t = i / steps
        while len(p) > 1:
            p = [a * (1 - t) + b * t for a, b in zip(p, p[1:])]
        out.append(tuple(p[0]))
    return out


def stroke(path, widths):
    """だんだん細くなる帯（首・尾・角）"""
    path = np.array(path)
    along = np.linspace(0, 1, len(path))
    wide = np.interp(along, np.linspace(0, 1, len(widths)), widths)
    way = np.gradient(path, axis=0)
    way /= np.linalg.norm(way, axis=1, keepdims=True) + 1e-9
    side = np.stack([-way[:, 1], way[:, 0]], 1) * wide[:, None]
    return [tuple(p) for p in path + side] + [tuple(p) for p in (path - side)[::-1]]


def feather(root, tip, wide, bend=0.0, full=0.62):
    """1枚の羽根：付け根が細く、先に近いところがいちばん広く、先は丸い"""
    root, tip = np.array(root, float), np.array(tip, float)
    way = tip - root
    side = np.array([-way[1], way[0]]) / (np.linalg.norm(way) + 1e-9)
    left, right = [], []
    for t in np.linspace(0, 1, 36):
        w = wide * (0.42 + 0.58 * math.sin(min(1, t / full) * math.pi / 2)) * math.sqrt(max(0, 1 - max(0, (t - full) / (1 - full)) ** 2.4))
        centre = root + way * t + side * bend * t * t
        left.append(tuple(centre + side * w))
        right.append(tuple(centre - side * w))
    return left + right[::-1]


def canvas(box):
    image = Image.new('L', (SIZE * FINE, SIZE * FINE))
    draw = ImageDraw.Draw(image)
    u0, u1, v0, v1 = box
    to = lambda p: ((p[0] - u0) / (u1 - u0) * SIZE * FINE, (v1 - p[1]) / (v1 - v0) * SIZE * FINE)
    return image, lambda polygon: draw.polygon([to(p) for p in polygon], fill=255)


def finish(image, box):
    u0, u1, v0, v1 = box
    # 縦と横で 1m のピクセル数がちがうので、ぼけの幅もそれぞれに合わせる
    wide, tall = SIZE * FINE / (u1 - u0), SIZE * FINE / (v1 - v0)
    return image.filter(ImageFilter.GaussianBlur((SOFT * wide, SOFT * tall))).resize((SIZE, SIZE), Image.LANCZOS)


def ellipse(cx, cy, rx, ry, steps=64):
    return [(cx + rx * math.cos(a), cy + ry * math.sin(a)) for a in np.linspace(0, math.tau, steps)]


def body():
    image, fill = canvas(BODY)
    # 尾：ゆるい S の字で、だんだん細く。両わきに小さな羽根
    tail = bezier([(0, -0.62), (-0.02, -1.25), (-0.42, -1.7), (0.10, -2.15), (0.16, -2.66)], 60)
    fill(stroke(tail, [0.25, 0.19, 0.145, 0.11, 0.085, 0.07]))
    for i in range(8, 54, 6):
        x, y = tail[i]
        a, b = tail[i - 2], tail[i + 2]
        way = np.array(b) - np.array(a)
        way /= np.linalg.norm(way)
        side = np.array([-way[1], way[0]])
        long = 0.30 - 0.0026 * i
        for s in (-1, 1):
            fill(feather((x, y), np.array((x, y)) + way * long * 0.9 + side * s * long * 0.62, 0.045))
    # 尾の先の、扇の形の羽根
    end = np.array(tail[-1])
    for angle, long, wide in ((-46, 0.50, 0.075), (-25, 0.68, 0.095), (-3, 0.80, 0.105), (19, 0.70, 0.095), (42, 0.50, 0.075)):
        a = math.radians(-86 + angle)
        fill(feather(end + np.array((0, 0.10)), end + np.array((math.cos(a), math.sin(a))) * long, wide, bend=0.05 * angle / 46))
    # 胴。飛んでいるあいだ、足はおなかの下にたたんでいるので、うしろ足のふくらみだけが見える
    fill(ellipse(0, -0.12, 0.34, 0.74))
    for s in (-1, 1):
        fill(ellipse(s * 0.20, -0.52, 0.18, 0.30))
    # 首と頭。鼻先は丸く、少し細い
    fill(stroke([(0, 0.34), (0, 0.62), (0, 0.96)], [0.25, 0.155, 0.17]))
    fill(ellipse(0, 1.10, 0.27, 0.27))
    fill(ellipse(0, 1.38, 0.17, 0.24))
    for s in (-1, 1):
        # 三日月の角
        fill(stroke(bezier([(s * 0.14, 1.08), (s * 0.56, 1.02), (s * 0.74, 1.40), (s * 0.44, 1.80)], 30), [0.10, 0.098, 0.080, 0.050, 0.010]))
        # 耳のうしろから首へ流れる、たてがみ
        for y, out, back, wide in ((1.02, 0.50, 0.74, 0.062), (0.90, 0.46, 0.56, 0.062), (0.76, 0.40, 0.40, 0.058), (0.62, 0.36, 0.24, 0.056)):
            fill(feather((s * 0.08, y), (s * out, back), wide, bend=-s * 0.04))
    return finish(image, BODY)


def wing():
    image, fill = canvas(WING)
    # 腕：肩から、手首で前へ折れる
    arm = bezier([(0.0, 0.16), (0.42, 0.46), (0.86, 0.74), (1.18, 0.70)], 40)
    fill(stroke(arm, [0.24, 0.185, 0.15, 0.125, 0.11]))
    wrist = np.array(arm[-1])
    # 腕にならぶ羽根：後ろへそろって並び、うしろのふちが、ゆるく波うつ
    for i in range(10):
        k = i / 9
        root = np.array(arm[int(3 + k * 35)])
        a = math.radians(-98 + 27 * k)
        fill(feather(root, root + np.array((math.cos(a), math.sin(a))) * (1.02 + 0.30 * math.sin(k * math.pi * 0.72)), 0.098, bend=0.02, full=0.80))
    # おおいの羽根：付け根のすきまをふさぐ
    for i in range(15):
        k = i / 14
        root = np.array(arm[int(1 + k * 38)])
        a = math.radians(-95 + 42 * k)
        fill(feather(root, root + np.array((math.cos(a), math.sin(a))) * 0.74, 0.12))
    # 手首から先の、長い羽根：指のように1枚ずつ離れ、先は後ろへしなる
    for i in range(8):
        k = i / 7
        a = math.radians(-64 + 66 * k)
        long = 1.18 + 0.40 * math.sin(k * math.pi * 0.62) - 0.10 * max(0, k - 0.75) * 4
        root = wrist + np.array((-0.20 + 0.20 * k, -0.02 + 0.03 * k))
        fill(feather(root, root + np.array((math.cos(a), math.sin(a))) * long, 0.088 - 0.012 * k, bend=-(0.05 + 0.15 * k), full=0.66))
    # 手首のすぐ外：羽根の付け根をまとめる
    fill(ellipse(wrist[0] + 0.12, wrist[1] - 0.10, 0.30, 0.20))
    return finish(image, WING)


def main():
    red, green = body(), wing()
    Image.merge('RGB', (red, green, Image.new('L', red.size))).save(OUT, 'WEBP', lossless=True, quality=100, method=6)
    print(OUT.name, OUT.stat().st_size)
    if len(sys.argv) > 1:
        # 翼をひろげた姿に組み立てて、形を確かめる
        px = 130
        size = (int(6.2 * px), int(5.6 * px))
        yy, xx = np.mgrid[0:size[1], 0:size[0]]
        u, v = (xx - size[0] / 2) / px, 2.0 - yy / px

        def read(image, box, u, v):
            a = np.asarray(image, np.float32) / 255
            x = (u - box[0]) / (box[1] - box[0]) * (SIZE - 1)
            y = (box[3] - v) / (box[3] - box[2]) * (SIZE - 1)
            inside = (x >= 0) & (x < SIZE - 1) & (y >= 0) & (y < SIZE - 1)
            return np.where(inside, a[np.clip(y, 0, SIZE - 1).astype(int), np.clip(x, 0, SIZE - 1).astype(int)], 0)

        shade = np.maximum(np.maximum(read(red, BODY, u, v), read(green, WING, u, v)), read(green, WING, -u, v))
        Image.fromarray((235 - 200 * shade).astype(np.uint8)).save(sys.argv[1])


main()
