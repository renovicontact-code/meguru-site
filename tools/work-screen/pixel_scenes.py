"""作業用画面の、場面ごとのエコー（筋トレ・トレーニング・ランニング・読書・勉強）のドット絵を描く。
  python3 tools/work-screen/pixel_scenes.py <出力フォルダ>
出力：scene-<場面>-echo.png（動きのコマを横に並べたもの）・scene-<場面>-smile.png（トップページに戻るときの笑顔。横 4 コマ）
コマの大きさは横 CW × 縦 CH。足もと（床につく段）は下から 4 ドット目で、歩くエコー（pixel_echo.py）とそろえる。
コマの数と 1 周の長さは src/lib/work-scenes.ts にも書く
"""
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

import pixel_echo as e
from pixel_echo import BELLY, BODY, FAR, LAV, MINT, PINK, SKY, YEL, Canvas, both, ell, hexc, leaf, stroke

CW, CH = 128, 88
G = CH - 4  # 足の裏がつく段
X = CW / 2
e.W, e.H, e.GROUND = CW, CH, G

STEEL = ['#f2f6ff', '#c3cde2', '#8d9abb', '#4a5478']
WOOD = ['#d9a066', '#b97c4b', '#8f5a3a', '#54342e']
RED = ['#ff9d8f', '#f0685f', '#c44652', '#6e2a45']
PAPER = ['#fffdf4', '#f4ead2', '#dcc9a8', '#8a7462']


def box(x0, y0, x1, y1):
    return lambda d: d.rectangle([x0 * e.SS, y0 * e.SS, x1 * e.SS - 1, y1 * e.SS - 1], fill=255)


def poly(*pts):
    return lambda d: d.polygon(e.S(pts), fill=255)


def shadow(c, half, x=X):
    """足もとの影。half … 横幅の半分"""
    for y, k in [(G - 3, .80), (G - 2, .94), (G - 1, 1), (G, .94), (G + 1, .76)]:
        a, b = int(round(x - half * k)), int(round(x + half * k))
        row = c.px[y, a:b]
        row[row[:, 3] == 0] = (10, 22, 44, 105)


def drops(c, pts):
    """汗のしずく"""
    for x, y in pts:
        c.dots([(x, y - 1), (x - 1, y), (x, y), (x + 1, y), (x - 1, y + 1), (x, y + 1), (x + 1, y + 1)], '#8fd4ff')
        c.dots([(x - 1, y)], '#ffffff')


def wings(c, y, flap=0.0, size=1.0):
    """背中の羽（左右に広がる。体より奥）"""
    for s in (-1, 1):
        ang = lambda a: a if s > 0 else math.pi - a
        for ln, wd, a, pal in [(21, 3.6, .42, YEL), (25, 3.8, .12, MINT), (28, 4.0, -.20, SKY), (29, 4.0, -.52, LAV), (27, 3.8, -.84, PINK)]:
            c.part(leaf(X + s * 8, y, ln * size, wd, ang(a - flap), -3 * s), pal)


def tail(c, y, sway=0.0, side=1):
    """横からのぞくしっぽ。先は虹色の毛の房"""
    tip = (X + side * (29 + 1.5 * sway), y - 12 - 1.5 * abs(sway))
    for ox, ln, wd, a, pal in [(1.5, 10, 2.9, -.55, SKY), (.5, 13, 3.2, -1.05, LAV), (-.5, 13, 3.2, -1.62, PINK), (-1.2, 10, 2.8, -2.2, YEL)]:
        c.part(leaf(tip[0] + ox * side, tip[1] + 1, ln, wd, (a if side > 0 else math.pi - a) + .12 * sway, 1.5 * side), pal)
    c.part(stroke([(X + side * 6, y + 3), (X + side * 22, y + 8), (X + side * 31, y - 1), tip], [4.6, 4.2, 3.2, 2.4]), BODY)


def feet(c, y=0.0, spread=7.5, pal=BODY):
    for s in (-1, 1):
        c.part(both(stroke([(X + s * 6, G - 11 - y), (X + s * spread, G - 3 - y)], [5.2, 4.2]), ell(X + s * (spread + .6), G - 2.4 - y, 5.4, 3.0)), pal)
        c.dots([(X + s * (spread + .6) + i, G - 1.6 - y) for i in (-2, 1)], pal[3])


def torso(c, y=0.0):
    c.part(ell(X, G - 14 - y, 12.6, 12), BODY)
    c.part(ell(X, G - 12.4 - y, 7.6, 8.8), BELLY, outline=False)


def arm(c, side, paw, elbow, y=0.0, pal=BODY):
    c.part(both(stroke([(X + side * 9.5, G - 19 - y), elbow, paw], [4.0, 3.5, 3.2]), ell(paw[0], paw[1], 3.8, 3.5)), pal)


# ---- 筋トレ：バーベルを胸から頭の上へ持ち上げる ----
def barbell(c, y, bend=0.0):
    c.part(box(X - 43, y - 1, X + 43, y + 2), STEEL)
    for s in (-1, 1):
        at = lambda a, b: (min(X + s * a, X + s * b), max(X + s * a, X + s * b))
        yy = y + bend
        for a, b, half, pal in [(29, 33, 8, PINK), (33, 37, 8, LAV), (37, 40, 5.5, MINT)]:
            x0, x1 = at(a, b)
            c.part(box(x0, yy - half + .5, x1, yy + half + .5), pal)
        x0, x1 = at(40, 43)
        c.part(box(x0, yy - 1.5, x1, yy + 2.5), STEEL)


# 持ち上げる高さ（0 で胸、1 で頭の上）・しゃがみ（ドット）・顔・汗
LIFT = [
    (0, 0, 'open', 0), (0, 1, 'open', 0), (0, 3, 'effort', 0), (.18, 1, 'effort', 0), (.52, 0, 'effort', 1), (.84, 0, 'effort', 2),
    (1, 0, 'effort', 3), (1.02, 0, 'effort', 4), (1, 0, 'effort', 5), (1.02, 0, 'happy', 0), (.8, 0, 'happy', 0), (.45, 1, 'open', 0), (.12, 2, 'open', 0), (0, 1, 'open', 0),
]


def lift_cell(up, crouch, face, sweat, hop=0):
    c = Canvas()
    bar = G - 27 - 39 * up + crouch - hop
    wings(c, G - 21 + crouch - hop, .10 * up)
    tail(c, G - 13 - hop, .6 * up)
    feet(c, hop, 9)
    torso(c, hop - crouch)
    e.draw_front_head(c, X, G - 36 + crouch - hop, face)
    if up < .3:
        # 胸の前：バーはあごの下。前足は下からバーをにぎる
        barbell(c, bar + 4)
        for s in (-1, 1):
            arm(c, s, (X + s * 17, bar + 5), (X + s * 17, G - 13 + crouch - hop), hop - crouch)
    else:
        barbell(c, bar, .4 if up >= 1 else 0)
        for s in (-1, 1):
            arm(c, s, (X + s * 24, bar + 1.5), (X + s * 25, (G - 19 + bar) / 2 + 4), hop - crouch)
    if sweat:
        drops(c, [(X - 21 - sweat * 1.5, G - 45 + sweat * 2.4 - hop), (X + 21 + sweat * 1.5, G - 42 + sweat * 2.0 - hop)])
    shadow(c, 27)
    return c


def muscle():
    return [lift_cell(*pose) for pose in LIFT], [lift_cell(1, 0, 'smile', 0, hop) for hop in (0, 2, 4, 2)]


# ---- トレーニング：縄跳び ----
def rope(c, t, y, front):
    """t 0..1 で一周。0 で足の下、0.5 で頭の上。front … 手前（足もと側）を通っているところ"""
    a = math.tau * t
    hand_y = G - 21 - y
    low, high = G - 1, G - 71
    mid_y = hand_y + ((low - hand_y) * math.cos(a) if math.cos(a) > 0 else (hand_y - high) * math.cos(a))
    near = math.sin(a) < 0  # 前まわし：頭の上から、手前を通って足の下へ
    if near != front:
        return
    w = 42 + 16 * abs(math.sin(a))
    pts = [e.bez([(X - 27, hand_y), (X - w, hand_y * .25 + mid_y * .75), (X - 28, mid_y * 1.06 - hand_y * .06), (X, mid_y), (X + 28, mid_y * 1.06 - hand_y * .06), (X + w, hand_y * .25 + mid_y * .75), (X + 27, hand_y)], i / 200) for i in range(201)]
    cols = ['#ffe36e', '#ff9fd6', '#8ff0ff']
    for i, (x, yy) in enumerate(pts):
        yy = min(yy, G)
        c.dots([(x, yy), (x, yy + 1), (x + 1, yy), (x + 1, yy + 1)], cols[(i // 11) % 3])


def band(c, x, hy, pal):
    """正面の顔につけるヘッドバンド"""
    for dy, half, col in ((-7, 10, pal[0]), (-6, 11, pal[1]), (-5, 12, pal[2])):
        c.dots([(x + i, hy + dy) for i in range(-half, half + 1)], col)
    c.dots([(x + i, hy - 6) for i in (-1, 0, 1)] + [(x, hy - 7), (x, hy - 5)], '#fff2a8')


def jump_cell(k, n, face, smile_hop=None):
    c = Canvas()
    t = k / n
    # 縄が足の下（t=0）を通るときにいちばん高く跳ぶ
    y = max(0, 7 * math.cos(math.tau * t)) if smile_hop is None else smile_hop
    squash = 1.6 if y == 0 and smile_hop is None else 0
    if smile_hop is None:
        rope(c, t, y, False)
    wings(c, G - 21 - y + squash, .22 * math.cos(math.tau * t))
    tail(c, G - 13 - y, math.cos(math.tau * t))
    feet(c, y, 6.5)
    torso(c, y - squash)
    e.draw_front_head(c, X, G - 36 - y + squash, face)
    # ヘッドバンド
    band(c, X, round(G - 35 - y + squash), ['#ff7ab8', '#ff4f9a', '#c93280'])
    for s in (-1, 1):
        paw = (X + s * 24, G - 21 - y) if smile_hop is None else (X + s * 23, G - 34 - y)
        arm(c, s, paw, (X + s * 18, G - 13 - y), y)
        if smile_hop is None:
            c.part(box(*sorted((paw[0] + s * 2, paw[0] + s * 6))[:1], paw[1] - 1.5, max(paw[0] + s * 2, paw[0] + s * 6), paw[1] + 1.5), RED)
    if smile_hop is None:
        rope(c, t, y, True)
    shadow(c, 20 - y * .7)
    return c


def training():
    n = 10
    return [jump_cell(k, n, 'happy' if k not in (4, 5) else 'smile') for k in range(n)], [jump_cell(0, n, 'smile', hop) for hop in (0, 3, 6, 3)]


# ---- 読書：クッションに座って、本を読む ----
def cushion(c):
    c.part(ell(X, G - 2, 31, 5.6), LAV)
    c.dots([(X + i, G + 1) for i in range(-26, 27, 4)], YEL[1])


def big_book(c, y, turn=None):
    """両手で開いた本。表紙がこちら。turn 0..1 … 上からのぞくページがめくれていく"""
    c.part(poly((X - 21, y - 9), (X - 1, y - 6.5), (X - 1, y - 9.5), (X - 20, y - 12)), PAPER, outline=False)
    c.part(poly((X + 21, y - 9), (X + 1, y - 6.5), (X + 1, y - 9.5), (X + 20, y - 12)), PAPER, outline=False)
    if turn is not None:
        a = math.pi * turn
        x1, y1 = X + 18 * math.cos(a), y - 11 - 8 * math.sin(a)
        c.part(poly((X, y - 5), (X, y - 11), ((X + x1) / 2, y1 - 2 * math.sin(a)), (x1, y1), (x1, y1 + 7), ((X + x1) / 2, y1 + 6)), PAPER)
    for s in (-1, 1):
        c.part(poly((X + s * 1, y - 7), (X + s * 22, y - 10), (X + s * 22, y + 7), (X + s * 1, y + 10)), SKY)
        c.part(poly((X + s * 5, y - 3), (X + s * 18, y - 5), (X + s * 18, y + 3), (X + s * 5, y + 5)), LAV, outline=False)
    c.part(box(X - 2, y - 7.5, X + 2, y + 10.5), YEL)
    star = [(0, -2), (-1, -1), (0, -1), (1, -1), (-2, 0), (-1, 0), (0, 0), (1, 0), (2, 0), (-1, 1), (0, 1), (1, 1), (0, 2)]
    c.dots([(int(X) + 11 + i, round(y) - 1 + j) for i, j in star], '#fff0a8')


def read_cell(face, turn=None, look=0, breath=0.0, sway=0.0, hop=0):
    c = Canvas()
    tail(c, G - 14 - hop, sway)
    cushion(c)
    wings(c, G - 20 - breath - hop, -.35 + .04 * sway, .86)
    torso(c, hop)
    e.draw_front_head(c, X, G - 37 - breath - hop, face, look)
    # 前に投げ出した後ろ足
    for s in (-1, 1):
        c.part(ell(X + s * 13, G - 4.5 - hop, 6.4, 4.6), BODY)
        c.part(ell(X + s * 14, G - 4.0 - hop, 3.0, 2.4), PINK, outline=False)
    by = G - 14 - hop
    big_book(c, by, turn)
    for s in (-1, 1):
        c.part(ell(X + s * 21, by + 2, 3.8, 4.2), BODY)
        c.dots([(X + s * 20, by + 1), (X + s * 20, by + 3)], BODY[3])
    shadow(c, 33)
    return c


def reading():
    looks = [('down', 0), ('down', 0), ('down', 0), ('down', 0), ('down-shut', 0), ('down', 0), ('down', 0), ('down', 0)]
    cells = [read_cell(f, None, l, .5 + .5 * math.sin(math.tau * i / 8), math.sin(math.tau * i / 8)) for i, (f, l) in enumerate(looks)]
    cells += [read_cell('down', t, 0, .5, math.sin(math.tau * i / 8)) for i, t in enumerate((.12, .32, .5, .7, .9))]
    cells += [read_cell('down', None, 0, .5 + .5 * math.sin(math.tau * i / 3), math.sin(math.tau * (5 + i) / 8)) for i in range(3)]
    return cells, [read_cell('smile', None, 0, 0, s, h) for s, h in ((0, 0), (.6, 2), (1, 3), (.6, 1))]


# ---- 勉強：机に向かって、ノートに書く ----
def desk(c):
    """机と、その上の物（ノート・電気スタンド・本・マグカップ）"""
    top = G - 22
    c.part(box(X - 58, top + 5, X + 58, G + 1), WOOD)
    c.part(box(X - 54, top + 9, X + 54, G - 2), [WOOD[1], WOOD[1], WOOD[2], WOOD[2]])
    for s in (-1, 1):
        c.part(box(X + s * 34 - 17, top + 11, X + s * 34 + 17, G - 4), WOOD)
        c.part(box(X + s * 34 - 3, top + 15, X + s * 34 + 3, top + 17), YEL)
    c.part(box(X - 61, top, X + 61, top + 6), ['#efbd7f', '#dba066', '#b97c4b', '#54342e'])
    # 電気スタンド
    c.part(ell(X - 47, top, 6.5, 2.4), SKY)
    c.part(stroke([(X - 47, top - 1), (X - 55, top - 13), (X - 45, top - 24)], [1.2, 1.2, 1.2]), SKY)
    c.part(poly((X - 47, top - 28), (X - 40, top - 27), (X - 33, top - 16), (X - 47, top - 19)), PINK)
    c.dots([(X - 39 + i, top - 16 - (4 - i) // 4) for i in range(-5, 5)], '#fff3b0')
    # 積んだ本とマグカップ
    for i, (w, pal, dx) in enumerate([(12, MINT, 0), (11, PINK, 1), (12, SKY, -1), (10, YEL, 1)]):
        c.part(box(X + 45 + dx - w, top - 4 - 4 * i, X + 45 + dx + w, top - 4 * i + 1), pal)
        c.part(box(X + 45 + dx + w - 3, top - 3 - 4 * i, X + 45 + dx + w - 1, top - 4 * i), PAPER, outline=False)


def pencil(c, x, y, tilt=0.0):
    c.part(stroke([(x, y), (x + 5 + tilt, y - 12)], [1.3, 1.6]), YEL)
    c.dots([(x, y), (x, y + 1)], '#3c2a40')
    c.dots([(x + 5 + tilt, y - 13), (x + 6 + tilt, y - 13), (x + 5 + tilt, y - 14)], '#ff8fb8')


def study_cell(face, write, look=0, hop=0, idea=0, raise_paw=False):
    """write 0..1 … 行の左から右へ"""
    c = Canvas()
    top = G - 22
    wings(c, G - 24 - hop, -.05, .9)
    torso(c, 6 + hop)
    e.draw_front_head(c, X, G - 43 - hop, face, look)
    desk(c)
    # ノート
    for s in (-1, 1):
        c.part(poly((X, top - 1), (X + s * 21, top - 2.5), (X + s * 24, top + 3.5), (X, top + 4.5)), PAPER)
    for k in (0, 2):
        c.dots([(X - 19 + i, top + k) for i in range(0, 15) if i % 5 != 4], '#9db0d8')
    n = int(round(14 * write))
    c.dots([(X + 4 + i, top) for i in range(n) if i % 5 != 4], '#6a7fc0')
    c.part(ell(X - 14, top - 1.5, 4.4, 3.4), BODY)
    if raise_paw:
        c.part(ell(X + 18, top - 1.5, 4.4, 3.4), BODY)
    else:
        px = X + 5 + 13 * write
        py = top - .5 - (1 if int(write * 14) % 2 else 0)
        pencil(c, px, py)
        c.part(ell(px + 5, py - 3.5, 4.5, 3.8), BODY)
        c.dots([(px + 3, py - 2), (px + 3, py - 4)], BODY[3])
    if idea:
        bx, by = X + 32, G - 58 - idea
        c.part(ell(bx, by, 5, 5), ['#fffbd8', '#ffe98a', '#ffcf5c', '#b98a3a'])
        c.part(box(bx - 2, by + 4, bx + 3, by + 8), STEEL)
        c.dots([(bx - 9, by), (bx - 8, by), (bx + 8, by), (bx + 9, by), (bx, by - 9), (bx, by - 8), (bx - 6, by - 6), (bx - 7, by - 7), (bx + 6, by - 6), (bx + 7, by - 7)], '#ffe98a')
    shadow(c, 56)
    return c


def study():
    n = 12
    cells = [study_cell('down-shut' if k == 7 else 'down', k / (n - 1)) for k in range(n)]
    cells += [study_cell('open', 1, 0), study_cell('happy', 1, 0, 0, 1), study_cell('happy', 1, 0, 0, 2), study_cell('happy', 1, 0, 0, 2)]
    return cells, [study_cell('smile', 1, 0, h, 0, True) for h in (0, 1, 2, 1)]


# ---- ランニング：横向きに走る ----
def run_leg(c, hx, hy, p, pal, front, base):
    dx = 12.5 * math.cos(math.tau * p)
    lift = max(0.0, -9.0 * math.sin(math.tau * p))
    fx, fy = hx + dx + (2 if front else -1), min(G - 2.6 - lift - base * .55, G - 2.6)
    knee = (hx + dx * .5 + (3.0 if front else -3.0), (hy + fy) / 2 + (0 if front else 1))
    tilt = -.5 * math.cos(math.tau * p) if lift else 0
    c.part(both(stroke([(hx, hy), knee, (fx, fy)], [4.8, 4.0, 3.3] if front else [5.8, 4.4, 3.3]), ell(fx + 1.3, fy + .1, 4.7, 2.9, tilt)), pal)


def run_cell(t, face):
    c = Canvas()
    ox, oy = 21, G - e_ground
    air = 4.2 * max(0, math.sin(math.tau * (t + .05)))  # 体が宙に浮くところ
    pitch = 1.8 * math.cos(math.tau * t)
    by = 47.5 + oy - air
    hx, hy = 67 + ox, 34 + oy - air - pitch * .6
    sway = math.sin(math.tau * t)
    # しっぽは後ろへまっすぐ流れる
    tip = (9 + ox, by - 9 - 2.5 * sway)
    for oy2, ln, wd, a, pal in [(2, 12, 3.0, 2.86, YEL), (1, 15, 3.4, 3.04, PINK), (-.5, 16, 3.5, 3.24, LAV), (-1.5, 13, 3.1, 3.46, SKY)]:
        c.part(leaf(tip[0] + 1, tip[1] + oy2, ln, wd, a - .10 * sway, -2), pal)
    c.part(stroke([(28 + ox, by + 1), (20 + ox, by - 1), (15 + ox, by - 9 + sway), tip], [6.4, 4.8, 3.4, 2.6]), BODY)
    # 奥の羽（後ろへ流れる）
    flap = .16 * math.sin(math.tau * t)
    for ln, wd, a, pal in [(24, 3.4, -2.42, SKY), (25, 3.4, -2.66, PINK)]:
        c.part(leaf(43 + ox, by - 6, ln, wd, a - flap, -2), pal)
    run_leg(c, 31 + ox, by + 5, (t + .58) % 1, FAR, False, air)
    run_leg(c, 54 + ox, by + 5, (t + .12) % 1, FAR, True, air)
    c.part(both(ell(41 + ox, by, 19, 9.8, -.05 - pitch * .025), stroke([(52 + ox, by - 1), (58 + ox, by - 6), (hx - 5, hy + 6)], [9.2, 8.4, 7.4])), BODY)
    c.part(stroke([(60.5 + ox, by + 4), (64 + ox, by - 1), (hx - 1.5, hy + 11)], [3.2, 3.6, 3.1]), BELLY)
    run_leg(c, 28.5 + ox, by + 4, (t + .46) % 1, BODY, False, air)
    run_leg(c, 56 + ox, by + 4, t, BODY, True, air)
    c.part(ell(31 + ox, by + 1.2, 6.4, 5.6), BODY, outline=False)
    c.part(ell(55 + ox, by, 5.6, 5.8), BODY, outline=False)
    for ln, wd, a, pal, curl in [(30, 3.7, -2.50, PINK, -4), (31, 3.8, -2.72, LAV, -4), (30, 3.8, -2.94, SKY, -4), (25, 3.6, -3.14, MINT, -3), (19, 3.3, -3.34, YEL, -2.5)]:
        c.part(leaf(46 + ox, by - 6, ln, wd, a - flap, curl), pal)
    for ln, wd, a in [(18, 3.2, -2.56), (17, 3.2, -2.84), (14, 3.0, -3.10)]:
        c.part(leaf(47 + ox, by - 5.5, ln, wd, a - flap, -2), BODY)
    c.part(ell(47 + ox, by - 4.5, 4.6, 3.6, .3), BODY)
    head_at(c, hx, hy, .16 + .08 * math.sin(math.tau * t), face)
    shadow(c, 25 - air * 1.4, 46 + ox)
    return c


def head_at(c, hx, hy, ms, face):
    """pixel_echo の横顔（hx=65 で描かれている）を、横にずらして重ねる"""
    side = Canvas()
    e.draw_side_head(side, 65, hy, ms, face == 'closed')
    y = round(hy)
    # ヘッドバンド（おでこから後ろへ流れる）
    for x0, x1, dy, col in [(56, 77, -5, '#ff8a7a'), (56, 78, -4, '#ef5a5a'), (57, 78, -3, '#b93a52')]:
        side.dots([(x, y + dy + (1 if x > 70 else 0)) for x in range(x0, x1)], col)
    for k, dy in ((0, -4), (1, -2)):
        side.part(leaf(56, y + dy, 13 - 3 * k, 1.9, math.pi - .12 + .30 * k + ms * .8, 2), RED)
    shift = int(round(hx - 65))
    moved = np.roll(side.px, shift, axis=1)
    m = moved[..., 3] > 0
    c.px[m] = moved[m]


e_ground = 68  # pixel_echo.py の足もとの段（歩くエコーの座標のもと）


def run_smile(hop, sway):
    """立ち止まって、こちらを向いた笑顔"""
    e.GROUND = e_ground
    side, hx, hy, _ = e.draw_body(0, stand=True, sway=sway)
    e.draw_front_head(side, 63, hy, 'smile')
    e.GROUND = G
    band(side, 63, round(hy + 1), RED)
    c = Canvas()
    moved = np.roll(side.px, (G - e_ground - hop, 17), axis=(0, 1))
    m = moved[..., 3] > 0
    c.px[m] = moved[m]
    shadow(c, 25 - hop, 45 + 17)
    return c


def running():
    n = 8
    return [run_cell(k / n, 'open') for k in range(n)], [run_smile(hop, sway) for hop, sway in ((0, -1), (2, .2), (4, 1.2), (2, .2))]


SCENES = {'muscle': muscle, 'training': training, 'running': running, 'reading': reading, 'study': study}


def strip(cells):
    out = Image.new('RGBA', (CW * len(cells), CH))
    for i, cell in enumerate(cells):
        out.paste(Image.fromarray(cell.px), (i * CW, 0))
    return out


def main(out, only=None):
    out.mkdir(parents=True, exist_ok=True)
    for name, make in SCENES.items():
        if only and name not in only:
            continue
        cells, smile = make()
        strip(cells).save(out / f'scene-{name}-echo.png', optimize=True)
        if smile:
            strip(smile).save(out / f'scene-{name}-smile.png', optimize=True)
        print(name, len(cells), 'コマ', (out / f'scene-{name}-echo.png').stat().st_size)


if __name__ == '__main__':
    main(Path(sys.argv[1] if len(sys.argv) > 1 else '.'), sys.argv[2:])
