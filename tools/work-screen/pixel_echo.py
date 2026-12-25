"""作業用画面（src/components/WorkScreen.tsx）のドット絵を描く。
  python3 tools/work-screen/pixel_echo.py <出力フォルダ>
出力：echo-walk.png（横向きに歩くドラゴンのエコー。横 8 コマ × 縦 2 段。下の段は目をとじた顔）

物語の淡い色のドラゴンのエコー（白い体・虹色のたてがみと羽・クリーム色の角・琥珀色の目）を、
部品ごとの形（多角形・だ円）で決め、1 ドットずつの升目に落として塗る。ぼかしは使わない。
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

W, H, SS = 88, 72, 8
FRAMES = 8
GROUND = 68  # 足の裏がつく段

hexc = lambda s: tuple(int(s[i:i + 2], 16) for i in (1, 3, 5))
# 明るい・ふつう・影・ふち
BODY = ['#fffaf5', '#f4e6ea', '#d8c4dc', '#7d6a9c']
FAR = ['#e3d3e4', '#cdb9d6', '#b39fc6', '#6b5a8c']
BELLY = ['#fff0d8', '#f7e0c4', '#e2c3b4', '#a98aa0']
HORN = ['#fff3dc', '#ecd8bd', '#c9ab98', '#80667c']
FHORN = ['#dcc9bd', '#c4ada8', '#a58d98', '#6b5a7c']
PINK = ['#ffd3ea', '#f9b0d8', '#dd8cc4', '#8c5a98']
LAV = ['#dccbff', '#c2acf6', '#a188dc', '#6a559c']
MINT = ['#c9f7e6', '#9fe8d2', '#76c7bd', '#4f7f98']
SKY = ['#c9e8ff', '#a2d2fa', '#7eaee2', '#55709f']
YEL = ['#fff6c4', '#fde59a', '#e8c078', '#a07a78']


class Canvas:
    def __init__(self):
        self.px = np.zeros((H, W, 4), np.uint8)

    def part(self, draw, pal, outline=True, light=(0.45, -0.9)):
        im = Image.new('L', (W * SS, H * SS), 0)
        draw(ImageDraw.Draw(im))
        cov = np.asarray(im, np.float32).reshape(H, SS, W, SS).mean((1, 3)) / 255
        mask = cov >= 0.5
        if not mask.any():
            return mask
        # 形をぼかした高さの傾きから、光の当たる側・影の側を決めて 3 色で塗り分ける
        height = mask.astype(np.float32)
        for _ in range(5):
            p = np.pad(height, 1, mode='edge')
            height = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + p[1:-1, 1:-1] * 2) / 6
        gy, gx = np.gradient(height)
        lit = -(gx * light[0] + gy * light[1])
        tone = np.where(lit > 0.035, 0, np.where(lit < -0.075, 2, 1))
        cols = np.array([hexc(c) for c in pal], np.uint8)
        rgb = cols[tone]
        if outline:
            p = np.pad(mask, 1)
            inner = p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]
            rgb[mask & ~inner] = cols[3]
        self.px[mask, :3] = rgb[mask]
        self.px[mask, 3] = 255
        return mask

    def dots(self, points, color):
        for x, y in points:
            x, y = int(round(x)), int(round(y))
            if 0 <= x < W and 0 <= y < H:
                self.px[y, x] = (*hexc(color), 255)


S = lambda pts: [(x * SS, y * SS) for x, y in pts]


def ell(cx, cy, rx, ry, rot=0.0):
    pts = []
    for i in range(48):
        a = i / 48 * math.tau
        x, y = math.cos(a) * rx, math.sin(a) * ry
        pts.append((cx + x * math.cos(rot) - y * math.sin(rot), cy + x * math.sin(rot) + y * math.cos(rot)))
    return lambda d: d.polygon(S(pts), fill=255)


def stroke(points, widths):
    """太さの変わる線（足・しっぽ・首・角）"""
    def draw(d):
        n = 40
        pts = [bez(points, i / n) for i in range(n + 1)]
        for i, (x, y) in enumerate(pts):
            t = i / n * (len(widths) - 1)
            k = min(int(t), len(widths) - 2)
            r = widths[k] + (widths[k + 1] - widths[k]) * (t - k)
            d.ellipse([(x - r) * SS, (y - r) * SS, (x + r) * SS, (y + r) * SS], fill=255)
    return draw


def bez(points, t):
    pts = list(points)
    while len(pts) > 1:
        pts = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(pts, pts[1:])]
    return pts[0]


def leaf(x, y, length, width, angle, curl=0.0):
    """羽根・毛の房（根もとが (x,y)、先がとがる）"""
    ca, sa = math.cos(angle), math.sin(angle)
    left, right = [], []
    for i in range(13):
        t = i / 12
        w = width * math.sin(math.pi * min(1, 0.16 + t * 0.84)) ** 0.8
        bx, by = t * length, curl * t * t
        left.append((x + bx * ca - (by - w) * sa, y + bx * sa + (by - w) * ca))
        right.append((x + bx * ca - (by + w) * sa, y + bx * sa + (by + w) * ca))
    return lambda d: d.polygon(S(left + right[::-1]), fill=255)


def both(*draws):
    def draw(d):
        for one in draws:
            one(d)
    return draw


def leg_pose(phase):
    """phase 0..1：前半 5/8 は地面を後ろへ、残りで持ち上げて前へ。(足先の前後, 高さ)"""
    duty = 0.625
    reach = 5.0
    if phase < duty:
        return reach - 2 * reach * (phase / duty), 0.0
    s = (phase - duty) / (1 - duty)
    return -reach + 2 * reach * (0.5 - 0.5 * math.cos(math.pi * s)), 4.0 * math.sin(math.pi * s)


def draw_leg(c, hx, hy, phase, pal, front):
    dx, lift = leg_pose(phase)
    fx, fy = hx + dx, GROUND - 2.6 - lift
    knee = (hx + dx * 0.45 + (1.5 if front else -1.8), (hy + fy) / 2)
    c.part(both(stroke([(hx, hy), knee, (fx, fy)], [4.8, 4.0, 3.5] if front else [5.6, 4.2, 3.5]), ell(fx + 1.3, fy + 0.1, 4.7, 3.0)), pal)
    # 足の指のすじ
    if lift < 1:
        c.dots([(fx + 2.6, GROUND - 2), (fx + 4.4, GROUND - 2)], pal[3])


def draw(frame, blink):
    c = Canvas()
    t = frame / FRAMES
    bob = 0.9 * math.cos(2 * math.tau * t)          # 体は一歩ごとに上下
    head_bob = 0.9 * math.cos(2 * math.tau * (t - 0.10))
    sway = math.sin(math.tau * t)
    by = 48.5 + bob
    hx, hy = 65, 32.5 + head_bob

    # 足もとの影
    for y, x0, x1 in [(GROUND - 3, 24, 67), (GROUND - 2, 20, 71), (GROUND - 1, 18, 73), (GROUND, 20, 71), (GROUND + 1, 25, 66)]:
        c.px[y, x0:x1] = (10, 22, 44, 105)

    # しっぽ（奥から手前へ）
    tip = (11 + 1.6 * sway, 32 - 1.2 * sway)
    for (ox, ln, wd, ang, pal) in [(-1.5, 12, 3.2, -2.45, SKY), (-0.5, 16, 3.6, -1.95, LAV), (0.5, 16, 3.5, -1.45, PINK), (1.2, 12, 3.0, -0.95, YEL)]:
        c.part(leaf(tip[0] + ox, tip[1] + 1, ln, wd, ang + 0.10 * sway, 2.0), pal)
    c.part(stroke([(27, by + 1), (13, by + 11), (3.5 + sway, by - 3), (tip[0], tip[1])], [6.2, 4.8, 3.4, 2.6]), BODY)
    for (tx, ty, ln, pal) in [(22, -0.5, 8, PINK), (17, 0.8, 8, MINT), (12.5, -1.5, 7, SKY)]:
        c.part(leaf(tx, by + ty, ln, 2.3, -2.45 + 0.08 * sway, -1), pal)

    # 奥の羽
    wy = by - 7
    flap = 0.09 * math.cos(2 * math.tau * (t - 0.18))
    for (ln, wd, ang, pal) in [(23, 3.4, -1.86, SKY), (24, 3.4, -2.10, PINK)]:
        c.part(leaf(43, wy + 1, ln, wd, ang - flap, -2), pal)

    # 奥の足（後ろ足 → 前足）
    draw_leg(c, 31, by + 5, (t + 0.5) % 1, FAR, False)
    draw_leg(c, 53, by + 5, (t + 0.25) % 1, FAR, True)

    # 体と首
    c.part(both(ell(41, by, 18.5, 10.2, -0.06), stroke([(52, by - 1), (57, by - 6), (60, hy + 6)], [9.2, 8.4, 7.4])), BODY)
    c.part(stroke([(60.5, by + 5), (63.5, by - 1), (63.5, hy + 11)], [3.4, 3.7, 3.2]), BELLY)

    # 手前の足
    draw_leg(c, 28.5, by + 4, t, BODY, False)
    draw_leg(c, 55, by + 5, (t + 0.75) % 1, BODY, True)
    # 足のつけねの線を、体の色でなじませる
    c.part(ell(31, by + 1.5, 6.2, 5.6), BODY, outline=False)
    c.part(ell(54.5, by, 5.6, 6.0), BODY, outline=False)

    # 手前の羽：根もとは白、先へいくほど虹色
    for (ln, wd, ang, pal, curl) in [
        (30, 3.7, -2.08, PINK, -4), (30, 3.8, -2.34, LAV, -4), (28, 3.8, -2.60, SKY, -4),
        (24, 3.6, -2.86, MINT, -3), (19, 3.3, -3.12, YEL, -2.5),
    ]:
        c.part(leaf(46, wy, ln, wd, ang - flap, curl), pal)
    for (ln, wd, ang) in [(18, 3.2, -2.14), (17, 3.2, -2.48), (14, 3.0, -2.84)]:
        c.part(leaf(47, wy + 0.5, ln, wd, ang - flap, -2), BODY)
    c.part(ell(47, wy + 1.5, 4.6, 3.8, 0.5), BODY)

    # 首のうしろのたてがみ（下から上へ重ねる）
    ms = 0.10 * math.sin(math.tau * (t - 0.12))
    for (mx, my, ln, wd, ang, pal) in [
        (61, 13, 12, 3.4, 1.75, YEL), (59, 12, 14, 3.8, 2.02, MINT), (58, 10, 16, 4.1, 2.26, LAV),
        (58, 7, 17, 4.2, 2.50, PINK), (58, 4, 17, 4.2, 2.76, SKY), (58, 0, 16.5, 4.2, 3.02, LAV),
        (59, -4, 15.5, 4.0, 3.30, PINK), (60, -7, 14, 3.7, 3.62, MINT),
    ]:
        c.part(leaf(mx, hy + my, ln, wd, ang + ms, 2.2), pal)

    # 奥の角 → 頭 → 鼻先 → 手前の角（三日月形）
    c.part(stroke([(70, hy - 8), (79, hy - 13), (75, hy - 24), (68.5, hy - 23)], [3.0, 2.9, 2.2, 1.1]), FHORN)
    c.part(both(ell(66, hy, 12.6, 11.9), ell(74.5, hy + 5.0, 5.6, 4.9), ell(68, hy + 5, 8.5, 6.6)), BODY)
    c.part(stroke([(60, hy - 8), (48.5, hy - 13), (52, hy - 27), (62.5, hy - 24.5)], [4.2, 4.0, 2.9, 1.1]), HORN)
    c.dots([(61.5, hy - 24.5), (62.5, hy - 24.5)], HORN[1])
    c.dots([(69, hy - 23), (70, hy - 23)], FHORN[1])
    c.dots([(54, hy - 12), (55, hy - 11), (53, hy - 15), (54, hy - 14.6), (55, hy - 14), (54, hy - 18), (55, hy - 17.6)], HORN[2])

    # ほおの毛と前髪
    for (mx, my, ln, wd, ang, pal) in [(59.5, 5, 9, 2.7, 2.65, LAV), (60, 8, 9.5, 2.7, 2.25, PINK), (62, 10, 8, 2.4, 1.85, YEL)]:
        c.part(leaf(mx, hy + my, ln, wd, ang + ms, 1.0), pal)
    for (mx, my, ln, wd, ang, pal, curl) in [
        (66, -9, 13, 3.2, 3.30, SKY, -2), (64, -9.5, 12.5, 3.1, -0.10, MINT, 4.5),
        (62, -10, 12.5, 3.2, 0.30, PINK, 4.0), (61, -9, 10, 2.8, 0.92, YEL, 1.6),
    ]:
        c.part(leaf(mx, hy + my, ln, wd, ang + ms * 0.6, curl), pal)

    # 顔
    ex, ey = 71, round(hy + 1.4)
    lash, deep, amber, glow = '#43284a', '#7a3c1c', '#e8981c', '#ffd35c'
    R = range
    if blink:
        c.dots([(ex - 3, ey), (ex - 2, ey + 1), (ex - 1, ey + 2), (ex, ey + 2), (ex + 1, ey + 2), (ex + 2, ey + 1), (ex - 4, ey - 1)], lash)
    else:
        c.dots([(ex + i, ey + j) for i in R(-2, 3) for j in R(-3, 4) if not (abs(i) == 2 and j in (-3, 3))], amber)
        c.dots([(ex + i, ey - 4) for i in R(-1, 2)] + [(ex - 2, ey - 3), (ex + 2, ey - 3), (ex - 3, ey - 2), (ex - 3, ey - 1), (ex - 3, ey), (ex - 3, ey + 1), (ex - 4, ey - 3), (ex - 2, ey + 3)], lash)
        c.dots([(ex + i, ey + j) for i in (-1, 0, 1) for j in (-3, -2, -1, 0, 1)] + [(ex - 2, ey - 2), (ex + 2, ey - 2)], deep)
        c.dots([(ex, ey - 1), (ex, ey), (ex + 1, ey - 1), (ex + 1, ey), (ex, ey + 1)], lash)
        c.dots([(ex - 1, ey + 3), (ex, ey + 3), (ex + 1, ey + 3), (ex + 1, ey + 2), (ex, ey + 2)], glow)
        c.dots([(ex - 1, ey - 2), (ex - 1, ey - 3), (ex, ey - 3), (ex, ey - 2)], '#ffffff')
        c.dots([(ex + 1, ey + 1)], '#ffffff')
    c.dots([(78, round(hy + 3))], BODY[3])
    c.dots([(77, round(hy + 6)), (76, round(hy + 7)), (75, round(hy + 7)), (74, round(hy + 6))], '#8c5a78')
    c.dots([(66, round(hy + 7)), (67, round(hy + 7)), (68, round(hy + 7)), (66, round(hy + 8)), (67, round(hy + 8))], '#ffb9c9')
    return Image.fromarray(c.px)


def main(out):
    out.mkdir(parents=True, exist_ok=True)
    sheet = Image.new('RGBA', (W * FRAMES, H * 2))
    for row, blink in enumerate((False, True)):
        for f in range(FRAMES):
            sheet.paste(draw(f, blink), (f * W, row * H))
    sheet.save(out / 'echo-walk.png', optimize=True)
    print('echo-walk.png', sheet.size, 'colors', len(sheet.getcolors(65536)))


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else '.'))
