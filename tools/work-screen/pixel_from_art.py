"""作業用画面（スリープモード）に出てくる相棒のドット絵を、元のイラストを切り分けて動かして作る。
角の太さ・頭と体のバランス・手足の長さが元のイラストと同じになるように、形は手で描かない（道具だけ描く）。
  python3 -I tools/work-screen/pixel_from_art.py <オフの時のイラストのフォルダ> <public> [first forest animal dragon spirit egg]
出力（public/work-screen/<相棒>/。はじめのドラゴンは public/work-screen/ の直下）：
  echo-walk.png … 88 × 72 ドット × 8 コマ × 2 段（下の段は目を閉じている）
  echo-turn.png … 同じ大きさ × 5 コマ（こちらを向いた笑顔。5 コマ目は影だけ）
  scene-<場面>-echo.png・scene-<場面>-smile.png … 128 × 88 ドットのコマを横に並べたもの
  heart.png（はじめのドラゴンのときだけ。笑顔のときに飛び出すハート）
どれも 1 ドットを D × D に分けた細かさで描く（表示の大きさは変わらない）。コマの数と見せる長さは src/lib/work-scenes.ts
作り直したら pixel_thumbs.py も実行する
"""
import math
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from art_rig import D, Art, Cell, about, render, scale, shift, spin  # noqa: E402

TAU = math.tau
WALK = (88, 72, 68)    # 横・縦・足のつく段
SCENE = (128, 88, 84)
G = SCENE[2]
X = 64
RAW = PUBLIC = None


def raw(name): return Art.open(RAW / f'{name}.png')
def usual(name, width): return Art.open(PUBLIC / f'{name}.webp', width)


# ---- 道具 ----
STEEL, STEEL_L, STEEL_D = '#c3cde2', '#f6f9ff', '#4a5478'
INK = '#3f2f5c'


def barbell(p, x, y, half=43):
    """x・y … バーの真ん中"""
    p.box(x - half, y - .9, x + half, y + .9, STEEL, STEEL_D, .5)
    p.line([(x - half + 1, y - .35), (x + half - 1, y - .35)], STEEL_L, .4)
    for s in (-1, 1):
        for a, b, h, col, hi in ((half - 14, half - 10, 8.5, '#ff7ab8', '#ffc0dd'), (half - 10, half - 6, 8.5, '#a88cf0', '#d8caff'), (half - 6, half - 3, 6, '#5fd6c4', '#bdf5ea')):
            x0, x1 = sorted((x + s * a, x + s * b))
            p.box(x0, y - h, x1, y + h, col, INK, .6)
            p.line([(x0 + 1, y - h + 1.2), (x0 + 1, y + h - 1.6)], hi, .7)


def rope(p, t, lh, rh, front, low, high):
    """縄。t 0 で足の下、.5 で頭の上。lh・rh … にぎっているところ"""
    a = TAU * t
    if (math.sin(a) < 0) != front:
        return
    cx, hy = (lh[0] + rh[0]) / 2, (lh[1] + rh[1]) / 2
    mid = hy + ((low - hy) if math.cos(a) > 0 else (hy - high)) * math.cos(a)
    w = (rh[0] - lh[0]) / 2 + 13 + 14 * abs(math.sin(a))
    ctl = np.array([lh, (cx - w, hy * .25 + mid * .75), (cx - w * .62, mid * 1.05 - hy * .05), (cx, mid), (cx + w * .62, mid * 1.05 - hy * .05), (cx + w, hy * .25 + mid * .75), rh], float)
    pts, n = [], len(ctl) - 1
    for i in range(121):
        q = ctl.copy()
        for r in range(n):
            q = q[:-1] + (q[1:] - q[:-1]) * (i / 120)
        pts.append((q[0][0], min(q[0][1], G + .4)))
    p.line(pts, '#5a3a86', 2.1)
    for i in range(0, 120, 10):
        p.line(pts[i:i + 11], ('#ffe36e', '#ff9fd6', '#8ff0ff')[(i // 10) % 3], 1.25)


def handle(p, at, side):
    x, y = at
    p.box(min(x, x + side * 6), y - 1.2, max(x, x + side * 6), y + 1.2, '#f0685f', '#6e2a45', .5)
    p.box(min(x + side * 4.4, x + side * 6), y - 1.2, max(x + side * 4.4, x + side * 6), y + 1.2, '#ffd166', '#6e2a45', .5)


def sweat(p, pts):
    for x, y in pts:
        p.poly([(x, y - 2.6), (x + 1.5, y), (x + 1, y + 1.4), (x, y + 1.8), (x - 1, y + 1.4), (x - 1.5, y)], '#8fd4ff', '#3f7fc0', .4)


def star(p, x, y, r, col='#fff0a8'):
    p.poly([(x, y - r), (x + r * .25, y - r * .25), (x + r, y), (x + r * .25, y + r * .25), (x, y + r), (x - r * .25, y + r * .25), (x - r, y), (x - r * .25, y - r * .25)], col)


def cushion(p, half=33):
    p.disc(X, G - .8, half, 5.6, '#8f74d8', '#4a3587', .7)
    p.disc(X, G - 2.6, half - 1.6, 4.6, '#b9a4f4')
    p.disc(X - 4, G - 3.4, half - 9, 2.8, '#cfbfff')
    for i in range(-half + 4, half - 2, 5):
        y = G + 1.9 * math.sqrt(max(0, 1 - (i / half) ** 2)) + .8
        p.disc(X + i, y, .9, .8, '#ffe08a')


def desk(p):
    top = G - 22
    p.box(X - 57, top + 5, X + 57, G + 1, '#b97c4b', '#54342e', .8)
    p.box(X - 54, top + 8.5, X + 54, G - 1.5, '#a86d42')
    for s in (-1, 1):
        x = X + s * 33
        p.box(x - 18, top + 10, x + 18, G - 4, '#c98b56', '#6b4030', .7)
        p.line([(x - 16.6, top + 11.4), (x + 16.6, top + 11.4)], '#e6b07a', .7)
        p.disc(x, top + 14.6, 2.6, 1.3, '#ffd166', '#8a5a2a', .5)
    p.box(X - 61, top, X + 61, top + 6, '#dba066', '#54342e', .8)
    p.line([(X - 60, top + 1.2), (X + 60, top + 1.2)], '#ffd9a0', .9)
    p.line([(X - 60, top + 4.6), (X + 60, top + 4.6)], '#b97c4b', .9)
    # 電気スタンド
    p.disc(X - 48, top - .4, 7, 2.2, '#7ab8f0', '#3a5590', .6)
    p.line([(X - 48, top - 1), (X - 55, top - 12), (X - 46, top - 24)], '#3a5590', 2.5)
    p.line([(X - 48, top - 1), (X - 55, top - 12), (X - 46, top - 24)], '#a8d4ff', 1.3)
    p.poly([(X - 49, top - 28), (X - 41, top - 27), (X - 34, top - 17), (X - 47, top - 18.5)], '#ff8fb8', '#8a2f5c', .6)
    p.poly([(X - 47, top - 26.5), (X - 44, top - 26), (X - 43, top - 19), (X - 45.5, top - 19)], '#ffc4da')
    p.line([(X - 46, top - 17.6), (X - 35, top - 16.4)], '#fff3b0', 1.1)
    # 積んだ本
    for i, (w, col, hi, dx) in enumerate(((12, '#5fd6c4', '#b6f3e8', 0), (11, '#ff8fb8', '#ffc9de', 1), (12, '#7ab8f0', '#c4e2ff', -1), (10, '#ffd166', '#fff0b8', 1))):
        y = top - 4 * i
        p.box(X + 46 + dx - w, y - 4, X + 46 + dx + w, y, col, INK, .5)
        p.line([(X + 47 + dx - w, y - 3), (X + 40 + dx + w, y - 3)], hi, .6)
        p.box(X + 46 + dx + w - 4, y - 3.2, X + 46 + dx + w - .5, y - .8, '#fffdf4')


def notebook(p, write):
    top = G - 22
    for s in (-1, 1):
        p.poly([(X, top - 1), (X + s * 21, top - 2.6), (X + s * 24, top + 3.6), (X, top + 4.6)], '#fffaf0', '#8a7462', .5)
    for k in (0, 1.9):
        p.line([(X - 19, top + k - .4), (X - 5, top + k)], '#9db0d8', .55)
    if write > .03:
        p.line([(X + 4, top), (X + 4 + 14 * write, top - .6)], '#5a70c0', .7)


def pencil(p, x, y):
    p.line([(x, y), (x + 6, y - 13)], '#7a4a26', 2.6)
    p.line([(x + .7, y - 1.6), (x + 5.6, y - 12)], '#ffd166', 1.6)
    p.line([(x + 5.7, y - 12.2), (x + 6.2, y - 13.4)], '#ff8fb8', 2.0)
    p.disc(x, y, .7, .7, '#3c2a40')


def bulb(p, x, y):
    for a in range(8):
        c, s = math.cos(a * TAU / 8), math.sin(a * TAU / 8)
        if s < .8:
            p.line([(x + 7.6 * c, y + 7.6 * s), (x + 9.8 * c, y + 9.8 * s)], '#ffe98a', .9)
    p.disc(x, y, 5, 5, '#ffe27a', '#a8742a', .6)
    p.disc(x - 1.5, y - 1.6, 1.7, 1.7, '#fffbe0')
    p.box(x - 2, y + 4.2, x + 2, y + 7.4, '#c3cde2', '#4a5478', .5)


def turning(p, page, t):
    """めくれていくページ。page … (のどの上, 右ページの外の上, 左ページの外の上, もち上がる高さ, 紙の丈)（丈のほとんどは表紙のかげになる）"""
    (sx, sy), (rx, ry), (lx, ly), up, deep = page
    a = math.pi * t
    half = (rx - lx) / 2
    ox, oy = (rx + lx) / 2 + half * math.cos(a), ry + (ly - ry) * t - up * math.sin(a)
    mx, my = (sx + ox) / 2 + half * .10 * math.sin(a), (sy + oy) / 2 - up * .22 * math.sin(a)
    p.poly([(sx, sy), (mx, my), (ox, oy), (ox, oy + deep), (mx, my + deep), (sx, sy + deep)], '#fffaf0' if t < .5 else '#f0e2c6', '#8a7462', .55)
    for f in (.16, .30, .44):
        at = lambda u, v: (sx + (mx - sx) * u, sy + (my - sy) * u + deep * v) if u <= 1 else (mx + (ox - mx) * (u - 1), my + (oy - my) * (u - 1) + deep * v)
        p.line([at(.3, f), at(1, f), at(1.75, f)], '#c9b48e', .45)


# ---- 相棒 ----
class Pal:
    """正面の絵（open・smile。腕を外したもの）と、腕（arms）・本を読む絵・横向きの歩きと走り"""
    k = .0535           # src の 1 画素が何ドットか
    lift = (60, -75)    # バーベルをにぎった手の、肩からの高さ（下げたとき・上げたとき。src）
    slide = (0, 0)      # そのとき、腕ごと動かす高さ（src）
    seat = 5            # 読書のとき、床からの高さ（ドット）
    read_k = None
    desk_y = 0          # 勉強のとき、机の向こうで体を持ち上げるドット
    face = 'smile'

    def arm(self, cell, side, dy=None, flip=True, move=(0, 0), rim=.22, at=None, rot=0.0, art=None):
        """腕を置く。dy … 手の高さ（肩から。src）。at … 手をここ（ドット）に置く。戻り値は、手の位置（ドット）"""
        a, shoulder, grip = self.arms[side]
        sx = -1 if flip and (at is not None or self.flips[side]) else 1
        vx, vy = (grip[0] - shoulder[0]) * sx, grip[1] - shoulder[1]
        if at is not None:
            k = self.k
            m = shift(*at) @ spin(rot) @ scale(k * sx, k) @ shift(-grip[0], -grip[1])
            cell.put(a, m, rim, free=True)
            return at
        turn = rot
        if dy is not None:
            r = math.hypot(vx, vy)
            y = max(-r * .96, min(r * .96, dy))
            turn += math.atan2(y, math.copysign(math.sqrt(r * r - y * y), vx)) - math.atan2(vy, vx)
            turn = (turn + math.pi) % TAU - math.pi
        m = about(shoulder, turn, sx, 1, move)
        if rim is not None:
            cell.put(a, m, rim)
        return cell.at(grip, m)

    def grip(self, cell, side, dy): return self.arm(cell, side, dy, rim=None)

    def front(self, cell, face, up=0.0, squash=0.0, band=False, x=None, sway=0.0, rot=0.0):
        """正面の体（腕なし）。up … 跳ねた高さ、squash … しゃがみ（どちらもドット）"""
        art = self.look(face, band)
        tall = (self.base[1] - self.top) * self.k
        cell.place(self.base, (cell.w / 2 + self.dx if x is None else x, cell.ground - up), rot, 1 + .5 * squash / tall, 1 - squash / tall)
        cell.put(art.bend(*self.sway(sway)) if sway else art)
        return cell

    def look(self, face, band=False):
        key = (face, band)
        if key not in self.cache:
            art = self.smile if face == 'smile' else self.open if face == 'open' else self.open.lids(self.eyes, face, self.lash)
            self.cache[key] = art.ribbon(self.brow) if band else art
        return self.cache[key]

    def sway(self, t): return []

    dx = 0
    top = 0
    lash = 1.26     # まつげの長さ（目の幅の何倍か）

    # 筋トレ：バーベルを、おなかの前からあごの下まで、ぐっと引き上げる
    def muscle(self):
        #        高さ しゃがみ 顔 汗
        lift = [(0, 0, 'open', 0), (.04, 1, 'open', 0), (0, 3.4, 'shut', 0), (.25, 2.4, 'shut', 0), (.62, .8, 'shut', 1), (.92, -.6, 'shut', 2),
                (1, -1.2, 'shut', 3), (.97, -.9, 'shut', 4), (1, -1.2, 'shut', 5), (1.02, -1.2, 'smile', 0), (.8, -.4, 'smile', 0), (.45, .8, 'open', 0), (.12, 2, 'open', 0), (0, .8, 'open', 0)]

        def cell(up, crouch, face, drops=0, hop=0):
            c = Cell(*SCENE, self.k)
            self.front(c, face, hop, crouch, sway=.5 * up)
            dy = self.lift[0] + (self.lift[1] - self.lift[0]) * up
            move = (0, self.slide[0] + (self.slide[1] - self.slide[0]) * up)
            l, r = (self.arm(c, side, dy, move=move, rim=None) for side in (0, 1))
            c.draw(lambda p: barbell(p, X, (l[1] + r[1]) / 2))
            self.arm(c, 0, dy, move=move)
            self.arm(c, 1, dy, move=move)
            if drops:
                y = c.at((0, self.eyes[0][1]))[1]
                c.draw(lambda p: sweat(p, [(X - 27 - drops * 1.6, y - 10 + drops * 2.2), (X + 27 + drops * 1.6, y - 7 + drops * 2)]))
            return c.shadow(30)
        return [cell(*pose) for pose in lift], [cell(1, -1, 'smile', 0, hop) for hop in (0, 2, 4, 2)]

    # トレーニング：縄跳び
    def training(self):
        def cell(k, smile=None):
            t = k / 10
            up = max(0, 7.5 * math.cos(TAU * t)) if smile is None else smile
            c = Cell(*SCENE, self.k)
            face = 'smile' if smile is not None or k in (4, 5) else self.jump_face
            back = len(c.layers)
            self.front(c, face, up, 2.2 if up == 0 and smile is None else 0, True, sway=math.cos(TAU * t) if smile is None else .6)
            dy = self.hold if smile is None else self.cheer
            l, r = self.grip(c, 0, dy), self.grip(c, 1, dy)
            if smile is None:
                hl, hr = (l[0] - 5.5, l[1]), (r[0] + 5.5, r[1])
                high = max(3, c.at((0, self.top))[1] - 5) if up == 0 else 3
                c.draw(lambda p: rope(p, t, hl, hr, False, G, high))
                c.layers.insert(back, c.layers.pop())
                c.draw(lambda p: (handle(p, l, -1), handle(p, r, 1)))
            self.arm(c, 0, dy)
            self.arm(c, 1, dy)
            if smile is None:
                c.draw(lambda p: rope(p, t, hl, hr, True, G, high))
            return c.shadow(24 - up * .8)
        return [cell(k) for k in range(10)], [cell(0, hop) for hop in (0, 3, 6, 3)]

    jump_face = 'open'
    hold = -5       # 縄をにぎった手の、肩からの高さ（src）
    cheer = -60     # 笑顔で手を上げたとき

    # 読書：クッションに座って（足のないものは浮かんで）、本を読む
    def reading(self):
        art = {face: self.book if face == 'open' else self.book.lids(self.book_eyes, face, self.lash) for face in ('open', 'shut', 'smile')}

        def cell(face, i, turn=None, hop=0):
            c = Cell(*SCENE, self.read_k or self.k)
            c.draw(cushion)
            wave = math.sin(TAU * i / 8)
            c.place(self.book_base, (X + self.book_dx, G - self.seat - hop), 0, 1 - .004 * wave, 1 + .008 * wave)
            c.put(art[face].bend(*self.book_sway(wave)))
            if turn is not None:
                c.draw(lambda p: turning(p, self.page, turn), src=True)
                for poly in self.over_page:
                    c.put(art[face].cut(poly))
            return c.shadow(30)
        cells = [cell('shut' if i == 4 else 'open', i) for i in range(8)]
        cells += [cell('open', i, t) for i, t in enumerate((.08, .26, .43, .66, .90))]
        cells += [cell('open', 5 + i) for i in range(3)]
        return cells, [cell('smile', s, None, h) for s, h in ((-2, 0), (0, 2), (2, 3), (0, 1))]

    book_dx = 0
    over_page = ()

    def book_sway(self, t): return []

    # 勉強：机に向かって、ノートに書く
    def study(self):
        top = G - 22

        def cell(face, write, idea=0, hop=0, rest=False):
            c = Cell(*SCENE, self.k)
            self.front(c, face, hop + self.desk_y, 0, sway=.3 * math.sin(TAU * write))
            c.wipe(G - 6).draw(desk)
            c.draw(lambda p: notebook(p, write))
            self.arm(c, 0, flip=self.study_flip[0], at=(X - self.study_x, top - 1.6 - hop * .5), rot=self.study_rot[0])
            if rest:
                self.arm(c, 1, flip=self.study_flip[1], at=(X + 15, top - 1.6 - hop * .5), rot=self.study_rot[1])
            else:
                x, y = X + 4.5 + 13.5 * write, top - (1 if round(write * 11) % 2 else 0)
                c.draw(lambda p: pencil(p, x, y))
                self.arm(c, 1, flip=self.study_flip[1], at=(x + 4.5, y - 3.2), rot=self.study_rot[1])
            if idea:
                y = max(11, c.at((0, self.top))[1] + 8) - idea
                c.draw(lambda p: bulb(p, X + 45, y))
            return c.shadow(58)
        cells = [cell('shut' if k == 7 else 'down', k / 11) for k in range(12)]
        cells += [cell('open', 1), cell('smile', 1, 1), cell('smile', 1, 2), cell('smile', 1, 2)]
        return cells, [cell('smile', 1, 0, h, True) for h in (0, 1, 2, 1)]

    study_flip = (False, False)
    study_rot = (0, 0)
    study_x = 15        # 左手を置くところ（真ん中からのドット）

    def running(self):
        cells = [self.stride(Cell(*SCENE, self.k), k / 8, 'open', True).shadow(27) for k in range(8)]
        return cells, [self.stand(SCENE, True, hop) for hop in (0, 2, 4, 2)]

    def stand(self, size, band, hop=0, face='smile', sway=.6):
        c = Cell(*size, self.k)
        self.front(c, face, hop, 0, band, sway=sway)
        for s in (0, 1):
            self.arm(c, s, flip=False, rim=.15)
        return c.shadow(27 - hop) if size == SCENE else c

    def walking(self):
        return [self.stride(Cell(*WALK, self.k), k / 8, face, False).shadow(26) for face in ('open', 'shut') for k in range(8)]

    def turning(self):
        cells = [self.stand(WALK, False, 0, face, sway) for face, sway in (('shut', 0), ('open', 0), ('smile', -.8), ('smile', .8))]
        return cells + [Cell(*WALK, self.k).shadow(26)]


def step(p, reach, lift):
    """足の運び。p 0〜.5 は地面について後ろへ、.5〜1 は持ち上げて前へ"""
    p %= 1
    if p < .5:
        return reach * (1 - 4 * p), 0.0
    q = (p - .5) * 2
    return reach * (2 * q * q * (3 - 2 * q) - 1), lift * math.sin(math.pi * q)


class Forest(Pal):
    dx, base, top = 2, (580, 1200), 0
    lift = (75, -70)
    seat = 3

    def __init__(self):
        self.cache = {}
        art, smile = usual('echo-art/infant/forest-1', 1254), usual('echo-art/infant/forest-smile', 1254)
        left = [(384, 905), (430, 893), (510, 915), (535, 935), (543, 970), (532, 1008), (500, 1028), (470, 1040), (420, 1038), (382, 1000)]
        right = [(576, 945), (620, 918), (700, 905), (775, 925), (808, 985), (770, 1040), (690, 1055), (612, 1036), (572, 1002)]
        self.arms = [(art.cut(left), (432, 950), (505, 975)), (art.cut(right), (752, 960), (600, 985))]
        self.flips = (True, True)
        self.open, self.smile = art.heal(left, right), smile.heal(left, right)
        lash = '#4a2a1c'
        self.eyes = [(445, 632, 66, 80, .05, lash), (728, 692, 70, 80, .05, lash)]
        self.brow = [(262, 520), (380, 470), (520, 462), (660, 480), (800, 520), (905, 600)]
        self.desk_y = 15
        self.study_rot = (.05, -.05)
        self.book, self.book_base = raw('forest_76-100_09'), (580, 1205)
        self.book_eyes = [(446, 624, 60, 74, 0, lash), (683, 675, 64, 76, 0, lash)]
        self.page = ((540, 925), (750, 822), (336, 846), 60, 150)
        self.over_page = [[(262, 940), (516, 1000), (577, 1000), (828, 940), (800, 1100), (545, 1155), (295, 1092)], [(262, 850), (330, 850), (345, 940), (262, 945)], [(752, 850), (850, 850), (850, 945), (760, 940)]]
        # 横向き
        side = raw('forest_76-100_04').drop([(975, 380), (1254, 380), (1254, 640), (988, 640)])
        head = [(200, 0), (985, 0), (985, 700), (900, 790), (800, 800), (690, 775), (640, 800), (600, 800), (560, 850), (480, 880), (360, 880), (280, 800), (230, 600)]
        arm = [(655, 880), (720, 858), (800, 875), (818, 920), (803, 965), (740, 980), (680, 965), (648, 920)]
        near, far = [(545, 1140), (610, 1125), (700, 1120), (722, 1180), (690, 1225), (550, 1215)], [(700, 1125), (745, 1125), (800, 1130), (805, 1190), (700, 1192)]
        self.side_head = {'open': side.cut(head)}
        self.side_head['shut'] = self.side_head['open'].lids([(845, 545, 74, 92, -.1, lash)])
        self.side_arm, self.near, self.far = side.cut(arm), side.cut(near), side.drop(near).cut(far)
        self.side_body = side.drop(head).drop(near, far).heal(arm)

    def sway(self, t):
        return [((690, 330), (690, 60), (26 * t, 0), [(300, 0), (1254, 0), (1254, 330), (600, 330), (300, 250)]), ((820, 1040), (1180, 850), (0, -26 * t), [(800, 760), (1254, 720), (1254, 1150), (800, 1130)])]

    def book_sway(self, t):
        return [((655, 300), (655, 60), (14 * t, 0), [(300, 0), (1254, 0), (1254, 290), (600, 290), (300, 230)])]

    def stride(self, c, t, face, run):
        s = math.sin(TAU * t)
        reach, lift = (8, 5) if run else (4, 2.4)
        up = 2.2 + (2.6 if run else .9) * abs(s)
        lean = .12 if run else .02
        x, g = c.w / 2 + 2, c.ground
        for art, foot, phase, dx, dy, rim in ((self.far, (750, 1190), .5, 2.6, -.6, 0), (self.near, (636, 1215), 0, -2.6, 0, .2)):
            fx, fy = step(t + phase, reach, lift)
            hip = (x + dx * .7, g - up - 3)
            foot_at = (x + dx + fx, g - fy + dy)
            c.draw(lambda p: (p.line([hip, (foot_at[0] - .8, foot_at[1] - 5)], '#56701c', 6.4), p.line([hip, (foot_at[0] - .8, foot_at[1] - 5)], '#b5d63f' if rim else '#93b52f', 5.2)))
            c.put(art, shift(*foot_at) @ spin(-.5 * fy / lift + (.25 if run and fx < 0 else 0)) @ scale(self.k, self.k) @ shift(-foot[0], -foot[1]), rim, free=True)
        c.place((690, 1200), (x, g - up), lean)
        c.put(self.side_body.bend(((520, 1040), (150, 820), (-20 if run else 0, 34 * s - (30 if run else 0)), [(0, 640), (560, 900), (560, 1200), (0, 1200)])))
        c.put(self.side_arm, about((690, 895), (.75 if run else .32) * s), .2)
        head = self.side_head[face]
        if run:
            head = head.ribbon([(470, 470), (640, 430), (800, 415), (935, 440)])
            c.draw(lambda p: tails(p, (478, 470), t), src=True)
        c.put(head.bend(((560, 470), (430, 860), (-(40 if run else 10) - 16 * s, -(30 if run else 0)), [(180, 440), (660, 440), (640, 900), (180, 900)]),
                        ((680, 290), (680, 60), (-18 * s - (30 if run else 0), 0), [(200, 0), (985, 0), (985, 290), (200, 290)])), about((690, 800), -lean * .5, move=(0, -10 * (s > .5))))
        return c


def tails(p, at, t, size=1.0):
    """ヘッドバンドのはし。後ろへなびく（src の座標）"""
    for k, (a, ln) in enumerate(((.16, 170), (-.18, 140))):
        w = .22 * math.sin(TAU * t + k)
        x, y = at
        x1, y1 = x - ln * .55 * size, y + ln * (a + w * .5) * size
        x2, y2 = x - ln * size, y + ln * (a * 1.4 - w) * size
        h = 17 * size
        p.poly([(x, y - h * .6), (x1, y1 - h), (x2, y2 - h), (x2 + 20 * size, y2), (x2, y2 + h), (x1, y1 + h), (x, y + h * .6)], '#f0508a' if k == 0 else '#d03c74', '#a82a5c', .55)


class Animal(Pal):
    dx, base, top, k = 0, (640, 1125), 20, .0565
    hold = -20
    lift = (34, -78)

    def __init__(self):
        self.cache = {}
        art = raw('animal_76-100_03')
        paw = [(790, 742), (838, 742), (880, 775), (895, 830), (880, 885), (850, 925), (780, 940), (742, 890), (768, 815)]
        leg = [(612, 850), (680, 830), (735, 880), (748, 1000), (755, 1080), (745, 1135), (630, 1140), (618, 1060), (630, 960)]
        self.arms = [(art.cut(paw).move(about((700, 850), 0, -1, 1)), (640, 915), (582, 800)), (art.cut(paw), (770, 915), (826, 800))]
        self.flips = (False, False)
        self.open = art.heal(paw).heal(leg)
        lash = '#4a2a22'
        self.eyes = [(709, 508, 76, 74, .15, lash), (912, 612, 66, 74, .3, lash)]
        self.smile = self.open.lids(self.eyes, 'smile')
        self.brow = [(560, 400), (690, 385), (820, 385), (940, 440), (1020, 520)]
        self.desk_y = 16
        self.study_rot = (1.2, -1.2)
        self.book, self.book_base = raw('animal_76-100_09'), (760, 1160)
        self.read_k, self.book_dx, self.seat = .054, 4, 1
        self.book_eyes = [(747, 583, 78, 82, .1, lash), (958, 622, 54, 68, .1, lash)]
        self.page = ((972, 878), (1215, 735), (585, 815), 60, 150)
        self.over_page = [[(544, 903), (912, 991), (930, 962), (1005, 962), (1012, 980), (1318, 822), (1202, 1061), (982, 1160), (875, 1160), (480, 1148)], [(585, 720), (735, 720), (745, 830), (590, 840)]]
        # 横向き：4 本の足で立つ絵の体に、目を開けた顔をのせる
        body, face = raw('animal_76-100_10'), raw('animal_76-100_05')
        old = [(515, 520), (480, 380), (600, 60), (1335, 40), (1335, 1178), (935, 1178), (932, 850), (880, 800), (700, 740), (600, 690), (555, 620)]
        head = [(455, 440), (455, 300), (560, 140), (700, 0), (1335, 0), (1335, 600), (1215, 690), (1130, 700), (1098, 780), (1085, 850), (960, 850), (840, 872), (760, 862), (680, 805), (600, 772), (530, 720), (522, 600), (560, 560)]
        self.head = {'open': face.cut(head)}
        self.head['shut'] = self.head['open'].lids([(758, 660, 84, 80, .15, lash), (996, 728, 64, 78, .2, lash)])
        legs = [([(335, 850), (400, 830), (470, 850), (480, 930), (455, 1000), (472, 1060), (330, 1065), (325, 1000)], (405, 880)),
                ([(500, 915), (560, 905), (600, 930), (606, 1050), (505, 1050)], (555, 925)),
                ([(612, 890), (680, 880), (740, 910), (735, 1000), (752, 1070), (600, 1075), (615, 990)], (680, 910)),
                ([(765, 890), (840, 880), (890, 900), (900, 990), (930, 1020), (930, 1060), (770, 1060), (775, 980)], (840, 910))]
        self.legs = [(body.cut(poly), hip) for poly, hip in legs]
        self.torso = body.drop(old).drop([(300, 960), (960, 960), (960, 1178), (300, 1178)], [(478, 905), (606, 905), (606, 1100), (478, 1100)])

    def sway(self, t):
        return [((420, 900), (200, 420), (26 * t, 16 * t), [(0, 300), (440, 300), (440, 1150), (0, 1150)]), ((840, 260), (960, 20), (0, 22 * t), [(600, 0), (1010, 0), (1010, 300), (600, 300)]), ((1040, 420), (1300, 220), (-10 * t, 20 * t), [(1010, 150), (1335, 150), (1335, 660), (1010, 660)])]

    def book_sway(self, t):
        return [((420, 700), (200, 200), (20 * t, 10 * t), [(0, 100), (440, 100), (440, 860), (0, 860)])]

    def stride(self, c, t, face, run):
        s = math.sin(TAU * t)
        x, g = c.w / 2 + 1, c.ground
        up = 1.5 + (3.6 * max(0, math.sin(TAU * t + .4)) if run else .8 * abs(s))
        pitch = .06 * math.cos(TAU * t) if run else .012 * s
        swing = .62 if run else .30
        c.place((640, 1070), (x, g - up), pitch)
        phases = (.08, .58, .5, 0) if not run else (.55, .66, .05, .16)
        order = (1, 3, 0, 2)

        def leg(i):
            art, hip = self.legs[i]
            fx, fy = step(t + phases[i], swing, 1)
            c.put(art.shade(.90) if i in (1, 3) else art, about(hip, -fx, 1, 1 - .16 * fy), .18 if i in (0, 2) else 0)
        for i in order[:2]:
            leg(i)
        c.put(self.torso.bend(((420, 760), (150, 420), (-(46 if run else 0) - 10 * s, 30 * s + (50 if run else 0)), [(0, 100), (520, 100), (520, 640), (330, 900), (0, 950)])))
        for i in order[2:]:
            leg(i)
        head = self.head[face]
        m = about((700, 800), -pitch * .6, move=(24, -2 + (14 * s if run else 7 * s)))
        if run:
            head = head.ribbon([(600, 520), (700, 470), (820, 440), (960, 440), (1075, 490), (1120, 560)])
            q = m @ np.array([612, 515, 1.])
            c.draw(lambda p: tails(p, (q[0], q[1]), t), src=True)
        c.put(head.bend(((720, 420), (760, 40), (-(50 if run else 0) - 12 * s, 0), [(440, 0), (900, 0), (900, 420), (440, 440)]), ((1080, 480), (1260, 240), (-(40 if run else 0) - 10 * s, 0), [(1040, 200), (1335, 200), (1335, 680), (1040, 680)])), m)
        return c


class Dragon(Pal):
    dx, base, top = 0, (600, 1215), 20
    k = .0545
    lash = 1.14
    lift = (70, -80)
    seat = 3

    def __init__(self):
        self.cache = {}
        art, smile = usual('echo-art/infant/dragon-1', 1254), usual('echo-art/infant/dragon-smile', 1254)
        left = [(296, 830), (320, 785), (400, 765), (470, 775), (490, 820), (470, 890), (420, 935), (350, 950), (298, 910)]
        right = [(560, 850), (590, 800), (650, 760), (720, 760), (780, 810), (782, 880), (745, 950), (690, 972), (640, 950), (600, 900)]
        self.arms = [(art.cut(left), (480, 815), (375, 862)), (art.cut(right), (745, 830), (630, 868))]
        self.flips = (False, True)
        self.open, self.smile = art.heal(left, right), smile.heal(left, right)
        lash = '#3a1410'
        self.eyes = [(476, 473, 88, 94, .1, lash), (812, 592, 88, 94, .1, lash)]
        self.brow = [(330, 330), (440, 292), (560, 275), (690, 280), (820, 320), (935, 410)]
        self.desk_y = 17
        self.study_rot = (0, .1)
        self.book, self.book_base = raw('dragon_76-100_09'), (600, 1225)
        self.book_eyes = [(500, 482, 86, 92, .1, lash), (798, 584, 84, 92, .1, lash)]
        self.page = ((586, 880), (800, 722), (372, 736), 55, 170)
        self.over_page = [[(306, 772), (541, 886), (560, 880), (612, 880), (625, 886), (855, 772), (900, 800), (900, 960), (800, 998), (581, 1064), (358, 998), (270, 960), (270, 800)]]
        side = raw('dragon_76-100_04').drop([(940, 190), (1254, 190), (1254, 430), (985, 425), (960, 385)])
        near = [(395, 1010), (415, 945), (500, 912), (590, 925), (640, 1000), (635, 1066), (690, 1085), (702, 1190), (540, 1200), (440, 1185), (400, 1110)]
        far = [(760, 935), (830, 950), (862, 1020), (850, 1062), (960, 1062), (960, 1190), (790, 1190), (690, 1190), (735, 1085)]
        self.near, self.far = side.cut(near), side.drop(near).cut(far)
        self.side = {'open': side.drop(far).heal(near)}
        self.side['shut'] = self.side['open'].lids([(785, 440, 82, 84, .1, lash)])

    def sway(self, t):
        return [((1000, 1050), (1130, 900), (0, 24 * t), [(960, 860), (1254, 860), (1254, 1200), (960, 1200)]), ((420, 760), (130, 800), (0, 34 * t), [(60, 600), (440, 600), (440, 890), (60, 890)]), ((830, 800), (1140, 820), (0, 34 * t), [(840, 660), (1190, 660), (1190, 900), (840, 900)])]

    def book_sway(self, t):
        return [((1000, 1050), (1130, 900), (0, 14 * t), [(960, 830), (1254, 830), (1254, 1200), (960, 1200)])]

    def stride(self, c, t, face, run):
        s = math.sin(TAU * t)
        x, g = c.w / 2 - 1, c.ground
        reach, lift = (4.6, 4.6) if run else (3.2, 2.4)
        up = 2.6 + (2.6 if run else .9) * abs(s)
        lean = .10 if run else .015 * s
        c.place((600, 1180), (x, g - up), lean)
        body = self.side[face]
        flap = s * (60 if run else 24)
        for art, foot, phase, rim in ((self.far, (830, 1172), .5, 0), (self.near, (600, 1196), 0, .3)):
            fx, fy = step(t + phase, reach, lift)
            hx, hy = c.at(foot)
            m = shift(hx + fx + (0 if rim else -4), g - fy - (0 if rim else .7)) @ spin(-.4 * fy / lift) @ scale(self.k, self.k) @ shift(-foot[0], -foot[1])
            if rim:
                c.put(body.ribbon([(520, 372), (620, 330), (720, 318), (812, 352)]) .bend(*self.side_bend(s, flap, run)) if run else body.bend(*self.side_bend(s, flap, run)))
                if run:
                    c.draw(lambda p: tails(p, (512, 378), t, 1.0), src=True)
            c.put(art, m, rim, free=True)
        return c

    def side_bend(self, s, flap, run):
        return [((520, 740), (160, 800), (0, flap - (30 if run else 0)), [(100, 600), (540, 600), (540, 880), (100, 880)]), ((800, 760), (1010, 830), (0, flap), [(780, 640), (1100, 640), (1100, 900), (870, 900)]),
                ((400, 1100), (170, 900), (0, 26 * s - (40 if run else 0)), [(60, 820), (400, 960), (400, 1200), (60, 1200)])]


class Spirit(Pal):
    dx, base, top = 0, (640, 1225), 30
    k = .0545
    lash = 1.55
    lift = (95, 70)
    slide = (46, -30)
    hold = 10
    seat = 6

    def __init__(self):
        self.cache = {}
        art, smile = usual('echo-art/infant/spirit-1', 1254), usual('echo-art/infant/spirit-smile', 1254)
        left = [(402, 770), (425, 725), (480, 708), (535, 722), (548, 770), (535, 820), (490, 862), (430, 862), (405, 825)]
        right = [(638, 790), (665, 760), (720, 762), (770, 800), (786, 860), (770, 912), (725, 920), (670, 890), (645, 840)]
        self.arms = [(art.cut(left), (520, 745), (440, 815)), (art.cut(right), (670, 790), (740, 880))]
        self.flips = (False, False)
        self.open, self.smile = art.heal(left, right), smile.heal(left, right)
        lash = '#3b2a6e'
        self.eyes = [(496, 612, 62, 76, .05, lash), (745, 664, 64, 76, .1, lash)]
        self.brow = [(318, 452), (430, 440), (560, 446), (700, 478), (840, 530), (950, 610)]
        self.desk_y = 14
        self.book, self.book_base = raw('spirit_76-100_09'), (620, 1235)
        self.book_eyes = [(503, 632, 62, 72, .05, lash), (723, 660, 62, 72, .1, lash)]
        self.page = ((590, 895), (960, 775), (262, 740), 55, 170)
        self.over_page = [[(180, 780), (561, 940), (612, 940), (1010, 812), (891, 1031), (577, 1096), (297, 1025)], [(318, 655), (465, 655), (465, 768), (318, 768)], [(742, 705), (852, 705), (852, 798), (742, 798)]]

    def sway(self, t):
        return [((640, 900), (660, 1220), (44 * t, 0), [(380, 880), (1200, 880), (1200, 1254), (380, 1254)]), ((640, 300), (560, 60), (24 * t, 0), [(420, 0), (860, 0), (860, 300), (420, 300)])]

    def book_sway(self, t):
        return [((640, 300), (560, 60), (18 * t, 0), [(420, 0), (860, 0), (860, 300), (420, 300)])]

    def float(self, t, run=False): return 3.4 + (2.0 if run else 1.5) * math.sin(TAU * t)

    def front(self, cell, face, up=0.0, squash=0.0, band=False, x=None, sway=0.0, rot=0.0):
        return super().front(cell, face, up + 2.4, squash, band, x, sway, rot)

    def stride(self, c, t, face, run):
        s = math.sin(TAU * t)
        art = self.look(face, run)
        c.k = self.k if run else .0522
        c.place((640, 640), (c.w / 2 + (4 if run else 1), c.ground - (32.5 if run else 31.2) - self.float(t, run)), (.24 if run else .10) + .02 * s)
        back = -120 if run else -46
        c.put(art.bend(((620, 780), (640, 1220), (back - 40 * s, -20 if run else 0), [(120, 560), (400, 700), (1254, 700), (1254, 1254), (120, 1254)]), ((640, 300), (560, 60), (-(50 if run else 16) + 14 * s, 0), [(420, 0), (860, 0), (860, 300), (420, 300)])))
        for i in (0, 1):
            self.arm(c, i, rot=(.35 if run else .12) * s * (1 if i else -1), rim=.12)
        if run:
            c.draw(lambda p: [p.line([(X - 52 + i * 5 - (t * 24 + i * 9) % 18, G - 14 - i * 13), (X - 44 + i * 5 - (t * 24 + i * 9) % 18, G - 14 - i * 13)], '#ffffff', .8) for i in range(4)])
        return c


class First(Pal):
    dx, base, top = 0, (640, 1075), 0
    k = .0560
    lash = 1.6
    lift = (122, 98)
    slide = (22, -46)
    seat = 4
    study_flip = (True, True)
    study_rot = (.77, -.7)
    study_x = 12
    jump_face = 'open'

    def __init__(self):
        self.cache = {}
        name = 'meguru/assets/illustrations/dragon-vitality-'
        art, smile, egg = usual(name + '76-99', 1351), usual(name + '76-99-smile', 1351), usual(name + '100-egg', 1351)
        self.spread, self.spread_smile = art, smile
        # 卵を抱いた絵から、卵を外して、腕だけを使う
        hug = [(480, 520), (560, 440), (600, 455), (740, 455), (790, 480), (860, 540), (862, 690), (790, 725), (740, 730), (600, 730), (490, 700)]
        chest = [(592, 440), (755, 440), (752, 560), (765, 640), (752, 740), (600, 740), (596, 640), (588, 560)]
        plain = egg.drop(hug)
        plain = Art(egg.cut(hug).px * 0).over(art.cut(chest, feather=4)).over(plain)
        left = [(484, 560), (520, 505), (560, 500), (566, 560), (562, 610), (606, 615), (616, 655), (608, 695), (560, 705), (500, 690), (482, 630)]
        right = [(782, 520), (812, 505), (852, 560), (860, 630), (845, 690), (790, 715), (740, 710), (730, 660), (745, 620), (785, 615), (788, 570)]
        self.arms = [(egg.cut(left), (530, 530), (580, 655)), (egg.cut(right), (825, 540), (765, 665))]
        self.flips = (False, False)
        self.open = plain
        lash = '#3a1c22'
        self.eyes = [(641, 316, 54, 44, .1, lash), (786, 356, 46, 44, .1, lash)]
        self.smile = plain.lids(self.eyes, 'smile', self.lash)
        self.brow = [(560, 232), (640, 212), (720, 222), (800, 250), (862, 300)]
        self.desk_y = -6
        self.book, self.book_base = raw('first_76-99_09'), (680, 1150)
        self.book_eyes = [(649, 447, 56, 46, .1, lash), (808, 466, 44, 44, .1, lash)]
        self.page = ((738, 782), (1010, 640), (440, 690), 60, 170)
        self.over_page = [[(376, 705), (691, 780), (705, 786), (815, 786), (826, 786), (1094, 678), (1060, 860), (1001, 1022), (700, 1048), (400, 990)], [(436, 632), (600, 632), (600, 712), (436, 712)]]
        # 横向き：伏せた絵の体に、立った絵の足をつける
        low, high = raw('first_76-99_07'), raw('first_76-99_08')
        gone = ([(1115, 400), (1351, 400), (1351, 700), (1130, 700)], [(604, 868), (680, 850), (745, 900), (790, 960), (870, 985), (870, 1164), (600, 1164)], [(800, 960), (870, 905), (905, 890), (960, 930), (1100, 960), (1100, 1100), (850, 1100)],
                [(290, 940), (345, 900), (400, 960), (480, 975), (640, 955), (650, 1100), (290, 1100)])
        self.side = {'open': low.drop(*gone)}
        self.side['shut'] = self.side['open'].lids([(860, 545, 84, 56, .05, lash), (1025, 500, 34, 48, .25, lash)], wide=1.4)
        fore = high.cut([(405, 700), (500, 680), (520, 760), (530, 850), (565, 900), (635, 920), (640, 990), (480, 1000), (450, 900), (420, 800)])
        hind = high.cut([(185, 770), (240, 700), (370, 680), (395, 800), (335, 870), (372, 900), (375, 965), (175, 975), (172, 900)])
        self.legs = [(hind, (290, 745), (395, 880)), (hind, (290, 745), (545, 880)), (fore, (475, 740), (690, 890)), (fore, (475, 740), (850, 880))]

    def look(self, face, band=False):
        key = (face, band)
        if key not in self.cache:
            art = super().look(face)
            self.cache[key] = art.ribbon(self.brow, width=34) if band else art
        return self.cache[key]

    WINGS = ([(0, 0), (440, 0), (440, 420), (380, 700), (0, 700)], [(920, 0), (1351, 0), (1351, 700), (940, 700)])

    def sway(self, t):
        return [((430, 420), (60, 120), (0, 46 * t), self.WINGS[0]), ((930, 420), (1300, 120), (0, 46 * t), self.WINGS[1]), ((800, 1000), (1060, 760), (0, 30 * t), [(780, 690), (1150, 690), (1150, 1100), (780, 1100)])]

    def book_sway(self, t):
        return [((400, 450), (60, 120), (0, 24 * t), [(0, 0), (400, 0), (400, 460), (0, 600)]), ((960, 420), (1300, 120), (0, 24 * t), [(960, 0), (1351, 0), (1351, 600), (960, 560)])]

    # 縄跳びと、こちらを向いた笑顔は、両手を広げた、いつもの絵のまま
    def training(self):
        art = {'open': self.spread.ribbon(self.brow, width=34), 'smile': self.spread_smile.ribbon([(565, 200), (650, 178), (735, 180), (830, 215), (880, 260)], width=34)}

        def cell(k, smile=None):
            t = k / 10
            up = max(0, 7.5 * math.cos(TAU * t)) if smile is None else smile
            c = Cell(*SCENE, self.k)
            face = 'smile' if smile is not None or k in (4, 5) else 'open'
            squash = 2.2 if up == 0 and smile is None else 0
            c.place(self.base, (X, G - up), 0, 1 + squash / 120, 1 - squash / 60)
            l, r = (c.at((425, 440)), c.at((868, 545))) if face == 'open' else (c.at((425, 440)), c.at((868, 555)))
            hl, hr = (l[0] - 5.5, l[1]), (r[0] + 5.5, r[1])
            if smile is None:
                c.draw(lambda p: rope(p, t, hl, hr, False, G, 3))
            c.put(art[face].bend(*self.sway(math.cos(TAU * t) if smile is None else .8)))
            if smile is None:
                c.draw(lambda p: (handle(p, l, -1), handle(p, r, 1)))
                c.draw(lambda p: rope(p, t, hl, hr, True, G, 3))
            return c.shadow(26 - up * .8)
        return [cell(k) for k in range(10)], [cell(0, hop) for hop in (0, 3, 6, 3)]

    def stand(self, size, band, hop=0, face='smile', sway=.6):
        c = Cell(*size, self.k if size == SCENE else .0545)
        art = self.spread_smile if face == 'smile' else self.spread if face == 'open' else self.spread.lids(self.eyes, face, self.lash)
        if band:
            art = art.ribbon([(565, 200), (650, 178), (735, 180), (830, 215), (880, 260)], width=34)
        c.place(self.base, (c.w / 2, c.ground - hop)).put(art.bend(*self.sway(sway)))
        return c.shadow(27 - hop) if size == SCENE else c

    def stride(self, c, t, face, run):
        s = math.sin(TAU * t)
        x, g = c.w / 2 - 1, c.ground
        up = 3.4 * max(0, math.sin(TAU * t + .4)) if run else .7 * abs(s)
        pitch = .05 * math.cos(TAU * t) if run else .01 * s
        swing = .60 if run else .28
        c.place((600, 1120), (x, g - up), pitch)
        phases = (.08, .58, .5, 0) if not run else (.55, .66, .05, .16)

        def leg(i):
            art, hip, to = self.legs[i]
            fx, fy = step(t + phases[i], swing, 1)
            c.put(art.shade(.88) if i in (1, 3) else art, shift(to[0] - hip[0], to[1] - hip[1]) @ about(hip, -fx, 1, 1 - .16 * fy), .16 if i in (0, 2) else 0)
        leg(1)
        leg(3)
        body = self.side[face]
        if run:
            body = body.ribbon([(660, 470), (760, 415), (880, 395), (1000, 420), (1050, 455)], width=40)
        c.put(body.bend(((560, 760), (220, 700), (-(20 if run else 0), (46 if run else 16) * s), [(130, 520), (560, 520), (600, 800), (130, 880)]), ((110, 800), (300, 300), (-(60 if run else 10) - 16 * s, 20 * s), [(20, 220), (440, 220), (440, 510), (170, 620), (20, 900)]),
                        ((720, 700), (560, 560), (-(40 if run else 0), 12 * s), [(480, 340), (640, 340), (700, 850), (480, 850)])))
        if run:
            c.draw(lambda p: tails(p, (668, 470), t), src=True)
        leg(0)
        leg(2)
        return c


# ---- 卵 ----
class Egg:
    k = .0402

    def __init__(self):
        self.art = usual('meguru/scene6/assets/egg', 768)
        a = self.art.px[..., 3]
        ys, xs = np.nonzero(a > .5)
        self.box = xs.min(), ys.min(), xs.max(), ys.max()
        self.mid = (self.box[0] + self.box[2]) / 2, (self.box[1] + self.box[3]) / 2
        t = np.linspace(0, TAU, 90)
        edge = a > .5
        self.rim = [(float(xs[i]), float(ys[i])) for i in {int(np.argmax(xs * math.cos(v) + ys * math.sin(v))) for v in t}] if edge.any() else []
        x0, y0, x1, y1 = self.box
        at = lambda u, v: (x0 + (x1 - x0) * u, y0 + (y1 - y0) * v)
        self.banded = self.art.ribbon([at(.06, .30), at(.3, .335), at(.5, .345), at(.7, .335), at(.94, .30)], width=64)
        self.glad = Art(np.clip(self.art.px * np.array([1.08, 1.06, 1.05, 1], np.float32), 0, 1))
        self.glad.px[..., :3] = np.minimum(self.glad.px[..., :3], self.glad.px[..., 3:])

    def put(self, c, x, base, turn=0.0, sx=1.0, sy=1.0, art=None):
        c.place(self.mid, (x, 0), turn, sx, sy)
        low = max(c.at(p)[1] for p in self.rim)
        c.place(self.mid, (x, base - low), turn, sx, sy)
        return c.put(art or self.art)

    def lights(self, c, x, y, t):
        def fn(p):
            for dx, dy, ph in ((-22, -8, 0), (22, -18, .33), (19, 8, .66), (-19, 12, .5)):
                q = (t + ph) % 1
                if q < .5:
                    star(p, x + dx, y + dy, .8 + 2.4 * math.sin(math.pi * q / .5))
        c.draw(fn)

    def walking(self):
        cells = []
        for row in (0, 1):
            for f in range(8):
                t, c = f / 8, Cell(*WALK, self.k)
                up = 5.5 * max(0.0, math.sin(2 * TAU * t))
                land = up == 0 and f % 4 == 0
                self.put(c, 44, WALK[2] - up, .20 * math.cos(2 * TAU * t) if up else -.05, 1.06 if land else 1, .94 if land else 1)
                self.lights(c, 44, WALK[2] - 20 - up * .5, t + .25 * row)
                cells.append(c.shadow(17 - up * .7))
        return cells

    def turning(self):
        cells = []
        for a, t in ((0, .5), (.08, .2), (-.16, 0), (.16, .5)):
            c = Cell(*WALK, self.k)
            self.put(c, 44, WALK[2], a, art=self.glad)
            self.lights(c, 44, WALK[2] - 20, t)
            cells.append(c)
        return cells + [Cell(*WALK, self.k).shadow(17)]

    def smiles(self, extra=None, half=18, art=None):
        cells = []
        for hop, a, t in ((0, -.12, 0), (2, 0, .25), (4, .12, .5), (2, 0, .75)):
            c = Cell(*SCENE, self.k)
            self.put(c, X, G - hop, a, art=art or self.glad)
            self.lights(c, X, G - 20 - hop, t)
            if extra:
                extra(c, hop)
            cells.append(c.shadow(half))
        return cells

    def muscle(self):
        poses = [(0, 0, 0), (0, 1, 0), (0, 3, 0), (.18, 1, 0), (.52, 0, 1), (.84, 0, 2), (1, 0, 3), (1.02, 0, 4), (1, 0, 5), (1.02, 0, 0), (.8, 0, 0), (.45, 1, 0), (.12, 2, 0), (0, 1, 0)]
        cells = []
        for i, (up, crouch, drops) in enumerate(poses):
            c = Cell(*SCENE, self.k)
            push = 1 - .05 * crouch + .07 * min(1, up)
            jump = 5 * max(0.0, math.sin(math.pi * min(1, up))) if up < 1 else 0
            self.put(c, X, G - jump, 0, 2 - push if push < 1 else 1 - .03 * up, push, self.glad if 9 <= i <= 10 else None)
            y = c.at((self.mid[0], self.box[1]))[1] - 2 - 14 * min(1, up)
            c.draw(lambda p: barbell(p, X, y))
            if up > .3:
                self.lights(c, X, G - 26, up * .37 + drops * .13)
            if drops:
                c.draw(lambda p: sweat(p, [(X - 21 - drops * 1.5, G - 34 + drops * 2.2), (X + 21 + drops * 1.5, G - 31 + drops * 1.8)]))
            cells.append(c.shadow(21))
        return cells, self.smiles(lambda c, hop: c.draw(lambda p: barbell(p, X, G - 54 - hop)), 21)

    def training(self):
        cells = []
        for k in range(10):
            t, c = k / 10, Cell(*SCENE, self.k)
            up = max(0, 8 * math.cos(TAU * t))
            squash = .93 if up == 0 else 1
            l, r = (X - 24, G - 21 - up), (X + 24, G - 21 - up)
            hl, hr = (l[0] - 5.5, l[1]), (r[0] + 5.5, r[1])
            c.draw(lambda p: rope(p, t, hl, hr, False, G, 14))
            self.put(c, X, G - up, .06 * math.sin(TAU * t), 2 - squash, squash, self.banded)
            c.draw(lambda p: (handle(p, l, -1), handle(p, r, 1)))
            c.draw(lambda p: rope(p, t, hl, hr, True, G, 14))
            cells.append(c.shadow(17 - up * .6))
        return cells, self.smiles(art=self.banded)

    def running(self):
        cells = []
        for f in range(8):
            c = Cell(*SCENE, self.k)
            up = 2.5 * abs(math.sin(f / 8 * TAU))
            self.put(c, X, G - up, f / 8 * TAU)
            c.draw(lambda p: [p.line([(X + dx - (f * 2 + i) % 4, G - 8 - i * 11 + (f + i) % 2), (X + dx + ln - (f * 2 + i) % 4, G - 8 - i * 11 + (f + i) % 2)], '#ffffff', .8) for i, (dx, ln) in enumerate(((-30, 9), (-35, 6), (-28, 7)))])
            cells.append(c.shadow(18 - up))
        return cells, self.smiles()

    def reading(self):
        page = ((X, G - 17.5), (X + 20, G - 21.5), (X - 20, G - 21.5), 7, 10)

        def cell(sway, turn=None, hop=0, glad=False, t=0.0):
            c = Cell(*SCENE, self.k)
            c.draw(cushion)
            self.put(c, X, G - 4 - hop, .05 * sway, art=self.glad if glad else None)
            self.lights(c, X, G - 30 - hop, t)

            def book(p):
                y = G - 11
                for s in (-1, 1):
                    p.poly([(X + s, y - 6), (X + s * 11, y - 11.5), (X + s * 21, y - 10.5), (X + s * 21, y - 7), (X, y - 3)], '#fffaf0', '#8a7462', .5)
                if turn is not None:
                    turning(p, page, turn)
                for s in (-1, 1):
                    p.poly([(X, y - 6), (X + s * 23, y - 9.5), (X + s * 23, y + 7), (X, y + 10)], '#7ab8f0', '#3a5590', .7)
                    p.poly([(X + s * 4, y - 3), (X + s * 19.5, y - 5.6), (X + s * 19.5, y + 3.8), (X + s * 4, y + 6)], '#a88cf0', '#d8caff', .5)
                p.box(X - 1.8, y - 6.4, X + 1.8, y + 10.2, '#ffd166', '#8a5a2a', .5)
                star(p, X + 12, y, 3.2)
                star(p, X - 12, y, 3.2)
            c.draw(book)
            return c.shadow(30)
        cells = [cell(math.sin(TAU * i / 8), None, 0, False, i / 8) for i in range(8)]
        cells += [cell(math.sin(TAU * i / 8), v, 0, False, i / 8) for i, v in enumerate((.08, .26, .43, .66, .90))]
        cells += [cell(math.sin(TAU * (5 + i) / 8), None, 0, False, (5 + i) / 8) for i in range(3)]
        return cells, [cell(a, None, h, True, t) for a, h, t in ((-1.6, 0, 0), (0, 2, .25), (1.6, 3, .5), (0, 1, .75))]

    def study(self):
        top = G - 22

        def cell(write, sway=0.0, idea=0, hop=0, glad=False, rest=False):
            c = Cell(*SCENE, self.k)
            self.put(c, X, G - 17 - hop, .05 * sway, art=self.glad if glad else None)
            c.draw(desk)
            c.draw(lambda p: notebook(p, write))
            if not rest:
                x, y = X + 4.5 + 13.5 * write, top - (1 if round(write * 11) % 2 else 0)
                c.draw(lambda p: (pencil(p, x, y), star(p, x + 10, y - 10, 2)))
            if idea:
                c.draw(lambda p: bulb(p, X + 30, G - 58 - idea))
            return c.shadow(58)
        cells = [cell(k / 11, math.sin(TAU * k / 6)) for k in range(12)]
        cells += [cell(1), cell(1, 0, 1, 2, True), cell(1, 1, 2, 3, True), cell(1, -1, 2, 0, True)]
        return cells, [cell(1, a, 0, h, True, True) for a, h in ((-2, 0), (0, 2), (2, 3), (0, 1))]


PALS = {'first': First, 'forest': Forest, 'animal': Animal, 'dragon': Dragon, 'spirit': Spirit, 'egg': Egg}


def save(path, cells):
    """色数が 256 までなので、パレット形式で小さくしまう"""
    px = np.concatenate(cells, 1) if isinstance(cells, list) else cells
    flat = px.reshape(-1, 4)
    key = flat.astype(np.uint32) @ np.array([1 << 24, 1 << 16, 1 << 8, 1], np.uint32)
    colors, idx = np.unique(key, return_inverse=True)
    rgba = np.stack([(colors >> s) & 255 for s in (24, 16, 8, 0)], -1).astype(np.uint8)
    im = Image.fromarray(idx.reshape(px.shape[:2]).astype(np.uint8), 'P')
    im.putpalette(rgba[:, :3].tobytes())
    im.save(path, optimize=True, transparency=bytes(rgba[:, 3]))


def heart():
    rows = ['.##.##.', '#ab#aa#', '#aaaaa#', '#aaaac#', '.#aac#.', '..#c#..', '...#...']
    cols = {'#': (140, 90, 152, 255), 'a': (255, 159, 196, 255), 'b': (255, 255, 255, 255), 'c': (232, 122, 168, 255), '.': (0, 0, 0, 0)}
    return Image.fromarray(np.array([[cols[ch] for ch in row] for row in rows], np.uint8))


def make(job):
    global RAW, PUBLIC
    RAW, PUBLIC, name, scene = job
    me = PALS[name]()
    out = PUBLIC / 'work-screen' / ('' if name == 'first' else name)
    out.mkdir(parents=True, exist_ok=True)
    if scene == 'walk':
        px, _ = render(me.walking() + me.turning())
        save(out / 'echo-walk.png', np.concatenate([np.concatenate(px[:8], 1), np.concatenate(px[8:16], 1)], 0))
        save(out / 'echo-turn.png', px[16:])
        if name == 'first':
            heart().save(out / 'heart.png', optimize=True)
    else:
        cells, smile = getattr(me, scene)()
        px, _ = render(cells + smile)
        save(out / f'scene-{scene}-echo.png', px[:len(cells)])
        save(out / f'scene-{scene}-smile.png', px[len(cells):])
    return f'{name} {scene}'


if __name__ == '__main__':
    names = sys.argv[3:] or list(PALS)
    jobs = [(Path(sys.argv[1]), Path(sys.argv[2]), name, scene) for name in names for scene in ('walk', 'muscle', 'training', 'running', 'reading', 'study')]
    with ProcessPoolExecutor(4) as pool:
        for done in pool.map(make, jobs):
            print(done, flush=True)
