"""作業用画面の相棒（たまごっちのようなドット絵）の、動きのコマを作る。

    python3 tools/work-screen/pixel_echo.py <絵のフォルダ（public）> [相棒の名前 …]

絵は pixel_friends.py（はじめのドラゴン・卵・幼児期）・pixel_rebels.py（反抗期）・pixel_adolescents.py（思春期。名前は <タイプ>-<資産>）。1 マスは、背景のドットの 2 × 2 個分。
このファイルか、上の 3 つのどれかを直したら、とちゅうのしぐさ（pixel_moods.py）も、かならず作り直す（忘れると、しぐさのあいだだけ、前の姿にもどってしまう）"""
import math
import os
import sys

import numpy as np
from PIL import Image

from pixel_friends import BROW_RISE, EDGE, EYE_RISE, EYES, HEART, HEART_PAL, MOUTH_RISE, MOUTHS, Egg, art
from pixel_friends import FRIENDS as INFANTS
from pixel_rebels import REBELS
from pixel_adolescents import TEENS

FRIENDS = {**INFANTS, **REBELS, **TEENS}

CELL = 4                 # 1 マスを、画像の何ピクセルにするか
WALK = (44, 36, 34)      # 幅・高さ・地面（マス）
SCENE = (64, 44, 42)


def rgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


class Dots:
    """マス目の紙"""

    def __init__(self, size):
        self.w, self.h, self.ground = size
        self.a = np.zeros((self.h, self.w, 4), np.uint8)

    def dot(self, x, y, color):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[y, x] = (*rgb(color), 255)

    def cells(self, cells, edge=EDGE):
        """{(x, y): 色} を置く。edge があれば、上下左右にふちをつける"""
        if edge:
            for x, y in cells:
                for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if q not in cells:
                        self.dot(*q, edge)
        for (x, y), c in cells.items():
            self.dot(x, y, c)

    def put(self, rows, x, y, pal, flip=False, edge=EDGE):
        pal = getattr(pal, 'pal', pal)
        wide = max(map(len, rows))
        out = {}
        for j, row in enumerate(rows):
            row = row.ljust(wide, '.')
            for i, c in enumerate(row[::-1] if flip else row):
                if c != '.':
                    out[x + i, y + j] = EDGE if c == '#' else pal[c]
        self.cells(out, edge)

    def shade(self, x, half):
        """地面の影（ほかの絵の下に敷く）"""
        for j, cut in ((0, 0), (1, 2)):
            for i in range(x - half + cut, x + half - cut):
                if 0 <= i < self.w and self.ground + j < self.h and not self.a[self.ground + j, i, 3]:
                    self.a[self.ground + j, i] = (20, 34, 40, 105)

    def image(self):
        return self.a.repeat(CELL, 0).repeat(CELL, 1)


def line(x0, y0, x1, y1):
    """マス目の線"""
    n = max(abs(x1 - x0), abs(y1 - y0), 1)
    return [(round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)) for i in range(n + 1)]


BAND = {'R': '#ff5a78', 'r': '#d63a62'}
FOOT = art("""
AAA
HHH""")


def brighten(d, bare, rows, x, y):
    """線だけの目 rows のうち、暗い毛の上のマスを、明るい線にする。bare … 目を描く前の絵"""
    for j, row in enumerate(rows):
        for i, c in enumerate(row):
            if c == '#' and 0 <= x + i < d.w and 0 <= y + j < d.h:
                *skin, seen = bare[y + j, x + i].tolist()
                if seen and np.dot(skin, (.3, .59, .11)) < 100:
                    d.a[y + j, x + i, :3] = [round(v * .28 + 255 * .72) for v in skin]


def face(d, me, x, y, look, eye, mouth, band=False):
    """目・口・ほっぺ。(x, y) は顔の絵の左上。eye は目の名前か、(左, 右) の組（ウインクなど）。首をかしげている（me.tilt）ときは、右と左を 1 マスずつ上下にずらす。band … はちまきをまいているか"""
    go = me.side if look else 0
    pal = {'W': '#ffffff', 'm': '#ff7a86', 't': '#9a3450', 'B': '#8fd8ff', 'i': me.pal['i']}
    for cx in me.cheeks:                        # ほっぺは、大きな目のふちが欠けないように、先に描く
        at, cy = x + cx + go - (1 if look and cx > 9 else 0), y + me.cheek_y + (me.tilt if cx > 9 else -me.tilt)
        red = ('', '#ff8fa8', '#ff6484')[me.blush] or me.pal['q']
        for i in range(-1, 3) if me.blush else (0, 1):
            d.dot(at + i, cy, red)
            if me.blush and i in (0, 1):
                d.dot(at + i, cy - 1, red)
    for i, ex in enumerate(me.eyes):
        ex, ey = ex + me.tilt, y + me.eye_y + (me.tilt if i else -me.tilt)
        kind = {'grit': ('left', 'right')[i]}.get(eye, eye) if isinstance(eye, str) else eye[i if len(me.eyes) > 1 else -1]
        rows, rise, lid = me.dim.get(kind) or (EYES[kind], 0 if band else EYE_RISE.get(kind, 0), False)
        near = 1 if look and i else 0           # 横を向くと、奥の目が少し寄る
        dx, dy = me.gaze if len(rows[0]) == 2 else (0, 0)
        at = x + ex + go - near - (len(rows[0]) - 2) // 2 + dx, ey + dy - rise
        if lid:
            d.put(['f' * len(row) for row in rows], *at, {'f': me.pal[me.head[me.eye_y][me.eyes[0]]]}, edge=None)
        bare = d.a.copy()
        d.put(rows, *at, pal, edge=None)
        if me.lit and not set(''.join(rows)) - set('.#'):
            brighten(d, bare, rows, *at)
        if me.brow and kind in BROW_RISE:       # 眉は、外側が高い
            for k, up in ((-1, 2), (0, 2), (1, 1)):
                d.dot(x + ex + go - near + (k if i == 0 else 1 - k), ey - up - BROW_RISE[kind], me.brow)
    rows = MOUTHS[mouth]
    mx, my = x + me.mouth[0] + go - (len(rows[0]) - 4) // 2, y + me.mouth[1] - MOUTH_RISE.get(mouth, 0)
    d.put(rows, mx, my, pal, edge=None)
    if me.fang and mouth in ('smile', 'open'):
        d.dot(mx + (0 if mouth == 'smile' else 1), my + 1, '#ffffff')


def headband(d, me, x, y, band):
    cells = {(x + i, y + me.eye_y - 4 + j): BAND['Rr'[j]] for i in range(1, 19) for j in (0, 1)}
    d.cells(cells)
    for j, k in enumerate((-1, 1)):         # うしろの結び目が、はためく
        for i in range(4):
            d.dot(x - 1 - i, y + me.eye_y - 4 + (i + band + j) % 2 + (i // 2) * j, BAND['Rr'[j]])


def thorns(a):
    """ふちどりの上に 1 マスだけ立っている点と、どこにもくっついていない、ふちどりの点の (段, 列)"""
    wall = np.pad(a, ((1, 1), (1, 1), (0, 0)))
    full, rim = wall[..., 3] > 0, (wall == (*rgb(EDGE), 255)).all(-1)
    near = lambda m: sum(np.roll(m, *way).astype(int) for way in ((1, 0), (-1, 0), (1, 1), (-1, 1)))
    return set(zip(*(v.tolist() for v in np.nonzero((rim & (near(full) < 2) & (near(rim) == near(full)))[1:-1, 1:-1]))))


def put_head(d, me, x, y, t, look, eye, mouth, band=None):
    """耳・角もいっしょに、頭をのせる。(x, y) は、頭の真ん中と、いちばん上の段
    首をかしげる（me.tilt）ときは、別の紙に描いてから、右と左を上下に・上の段ほど横へずらして重ねる（目と口は、形がくずれないように、あとから描く）"""
    def lay(draw):
        if not me.tilt:
            draw(d)
            return
        paper, moved = Dots((d.w, d.h, d.ground)), {}
        draw(paper)
        thorn = thorns(paper.a)
        for j, i in zip(*np.nonzero(paper.a[..., 3])):
            far = 0 if x - 3 <= i <= x + 1 else 1 if x - 11 <= i <= x + 9 else 2
            row = j + far * (me.tilt if i > x else -me.tilt)
            to = i + me.tilt * max(0, 1 + (y + me.eye_y + 3 - row) // 7)
            if 0 <= row < d.h and 0 <= to < d.w:
                moved[row, to] = j, i
        bent = np.zeros_like(paper.a)
        for at, old in moved.items():
            bent[at] = paper.a[old]
        for at in thorns(bent):                 # ずらしたときにできた、ふちどりのとげや、はなれた点（1 マス）は、とる
            if moved[at] not in thorn:
                bent[at] = 0
        on = bent[..., 3] > 0
        d.a[on] = bent[on]

    def bones(p):
        me.hat(p, x, y, t, look)
        p.put(me.head, x - 10, y, me)
        me.front(p, x, y, t, look)
    lay(bones)
    face(d, me, x - 10, y, look, eye, mouth, band is not None)
    if band is not None:
        lay(lambda p: headband(p, me, x - 10, y, band))


def arm(d, me, s, x, top, hand, wide=0):
    """うで。肩から手まで、2 マスの太さ"""
    sx, sy = x + (-5 - wide if s < 0 else 4 + wide), top + 2
    hx, hy = hand
    cells = {}
    for px, py in line(sx, sy, hx, hy):
        for q in ((px, py), (px + 1, py), (px, py + 1), (px + 1, py + 1)):
            cells[q] = me.pal[me.skin]
    for q in ((hx, hy), (hx + 1, hy), (hx, hy + 1), (hx + 1, hy + 1)):
        cells[q] = me.pal[me.paw]
    d.cells(cells)


def hang(me, swing=0, up=0):
    """うでを下ろしたときの、左右の手の位置。swing … 前後にふるずれ"""
    rx, ry = me.rest
    return (-rx + swing, -ry - up), (rx - 2 + swing, -ry - up)


def stand(d, me, x, t=0, look=False, hop=0, low=0, feet=((-4, 0), (1, 0)), hands=None, eye='open', mouth='smile', band=None, over=False, hold=None, nod=0, sit=False, paws=False, bare=False, knees=0):
    """立っている（すわっている）相棒を描く。
    hop … 地面からの高さ、low … 腰を落とす高さ、feet … 左右の足の (横の位置, 上げる高さ)、hands … 左右の手の位置（体の真ん中・足もとから）
    over … うでを顔の前に描くか、hold … 体と顔の間に描くもの、nod … 顔を下げる高さ、paws … 手の先だけを描く（うでは持ちものの後ろ）、bare … うでを描かない
    low がマイナスなら、足をのばして背すじをのばす。knees … しゃがんだときの、ひざの出る幅"""
    if me.handless:
        bare, paws = True, False
    base = d.ground - hop - me.float
    me.base = base
    body = me.body[t % 2] if isinstance(me.body[0], list) else me.body
    ghost = me.float > 0
    top = base - 8 + low
    head_y = top + me.neck - len(me.head) + nod
    me.behind(d, x, top, t, look)
    if ghost:
        d.put(body, x + me.body_x, base - 8 + low, me)
    else:
        if not sit:
            for fx, up in feet:
                d.put(FOOT, x + fx, base - 2 - up, me)
                if low < 0:         # のばした足
                    d.put(['AAA'] * (1 - low), x + fx, base - 2 - up + low, me)
        d.put(body[:len(body) - low] if low else body, x + me.body_x, top, me)
        if knees:                   # 外に開いた、ひざ
            for fx, side in ((x - 5 - knees, False), (x + 5, True)):
                d.put(['.' + 'A' * knees, 'A' * (knees + 1), 'A' * (knees + 1)], fx - (0 if side else 1), base - 4, me, flip=side)
        if not sit:
            for fx, up in feet:
                d.put(FOOT, x + fx, base - 2 - up, me)
        else:
            d.put(['HHH', 'HHH'], x - 6, base - 2, me)
            d.put(['HHH', 'HHH'], x + 3, base - 2, me)
    hands = hands or hang(me)
    place = [(x + hx, base + hy) for hx, hy in hands]

    def arms():
        if bare:
            return
        for s, p in zip((-1, 1), place):
            arm(d, me, s, x, top, p, 2 if over else 0)
    if hold and not over:
        hold(d, place)
    if not over:
        arms()
    put_head(d, me, x, head_y, t, look, eye, mouth, band)
    if over:
        if hold:
            hold(d, place)
        if paws:
            for hx, hy in place:
                d.cells({(hx + i, hy + j): me.pal[me.paw] for i in (0, 1) for j in (0, 1)})
        else:
            arms()
    return head_y


TRUNK = art("""
..AAAAAAAAAA..
.AAAAAAAAAAAA.
AAAAAAAAAAAAAA
AAAAAAAAAAAAAA
.WWWWWWWWWWWW.""")
LEG = art("""
AAA
AAA
WWW""")


def crawl(d, me, x, t=0, hop=0, legs=(0, 0, 0, 0), lift=(0, 0, 0, 0), eye='open', mouth='smile', band=None, nod=0):
    """4 本足の相棒（右向き）。legs … うしろ足 2 本・前足 2 本の、横のずれ"""
    base = d.ground - hop
    me.base = base - 1
    top = base - 8
    d.put(me.tail[t % 2], x + me.trot[0], base - 13, me, flip=me.trot[1])
    if hasattr(me, 'wing'):
        d.put(me.wing[t % 2], x - 13, base - 22, me)
    far = {**me.pal, 'A': me.pal.get('a', me.pal.get('w')), 'W': me.pal.get('a', me.pal.get('w'))}
    for i, at in ((1, -7), (3, 2)):             # 奥の足
        d.put(LEG, x + at + legs[i], base - 3 - lift[i], far)
    d.put(me.trunk or TRUNK, x - 12, top, me)
    for i, at in ((0, -11), (2, -2)):           # 手前の足
        d.put(LEG, x + at + legs[i], base - 3 - lift[i], me)
    if hasattr(me, 'wing'):
        d.put(me.wing[t % 2], x - 17, base - 19, me)
    head_y = base - 6 - len(me.head) + nod
    put_head(d, me, x + 5, head_y, t, True, eye, mouth, band)
    return head_y


def egg(d, x, t=0, hop=0, turn=0, lean=0, band=None):
    """卵。turn … 90 度ずつの向き、lean … 上のほうを横へずらすマスの数（かたむき）"""
    rows = Egg.shape
    grid = [list(r) for r in rows]
    for _ in range(turn % 4):
        grid = [list(r) for r in zip(*grid[::-1])]
    h, w = len(grid), len(grid[0])
    base = d.ground - hop
    cells = {}
    for j, row in enumerate(grid):
        slip = round(lean * (1 - j / h))
        for i, c in enumerate(row):
            if c != '.':
                cells[x - w // 2 + i + slip, base - h + j] = Egg.pal[c]
    if band is not None:
        for (cx, cy) in list(cells):
            if cy - (base - h) in (8, 9):
                cells[cx, cy] = BAND['Rr'[cy - (base - h) - 8]]
        left = min(cx for cx, cy in cells if cy == base - h + 8)
    d.cells(cells)
    if band is not None:
        for j in (0, 1):
            for i in range(5):
                d.dot(left - 1 - i, base - h + 8 + (i + band + j) % 2 + (i // 2) * j, BAND['Rr'[j]])
    return base - h


# ---- 道具 ----
TOOL = {'P': '#ff7fb6', 'p': '#d9568f', 'V': '#a98af2', 'v': '#7c5fd0', 'T': '#7fe6cc', 'S': '#e6ecf6', 's': '#a5b0c8', 'Y': '#ffd65a', 'y': '#f0a83c', 'C': '#fff9ea', 'c': '#e3d5bd', 'B': '#79c4fa', 'b': '#4a90dc',
        'D': '#d28f56', 'd': '#a86a3c', 'E': '#e8ae74', 'W': '#ffffff', 'R': '#ff6b78', 'g': '#8f98ae'}
STAR = art("""
.Y.
YWY
.Y.""")
BOOK = art("""
CCCCCCC.CCCCCCC
BBBBBBBbBBBBBBB
BBBYBBBbBBBYBBB
BBYYYBBbBBYYYBB
BBBYBBBbBBBYBBB
BBBBBBBbBBBBBBB
BBBBBBBbBBBBBBB""")
CUSHION = art("""
....VVVVVVVVVVVVVVVVVVVVVVVVVVVV....
.VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV.
VVYVVVYVVVYVVVYVVVYVVVYVVVYVVVYVVVYV
.vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv.""")
DESK = ['E' * 58, 'D' * 58, '.' + 'd' * 56 + '.'] + ['.' + 'D' * 4 + 'E' * 16 + 'D' * 16 + 'E' * 16 + 'D' * 4 + '.'] * 2 + \
       ['.' + 'D' * 4 + 'E' * 7 + 'YY' + 'E' * 7 + 'D' * 16 + 'E' * 7 + 'YY' + 'E' * 7 + 'D' * 4 + '.'] + ['.' + 'D' * 4 + 'E' * 16 + 'D' * 16 + 'E' * 16 + 'D' * 4 + '.'] * 2 + ['.' + 'D' * 56 + '.', '.' + 'd' * 56 + '.']
LAMP = art("""
...PPP..
..PPPPP.
.PPPPPPP
..b.YYYY
.b......
b.......
.b......
..b.....
.BBB....""")
BOOKS = art("""
.YYYYYYYC
BBBBBBBC.
.PPPPPPPC
TTTTTTTTC""")
NOTE = art("""
CCCCCCCCcCCCCCCCC
CCCCCCCCcCCCCCCCC""")
BULB = art("""
.YYY.
YWYYY
YYYYY
.YYY.
.sss.""")
DROP = art("""
.B
BB""")


def pencil_row(n, end=1):
    """n マスのえんぴつの色（しんの先から。end … 消しゴムのマスの数）"""
    return '#5a4a6a', *['#ffd65a'] * (n - 1 - end), *['#ff8cb4'] * end


def star(d, x, y, big=True):
    d.put(STAR if big else ['Y'], x - (1 if big else 0), y - (1 if big else 0), TOOL, edge=None)


def barbell(d, y, x=32):
    bar = {(x + i, y): TOOL['S'] for i in range(-24, 24)}
    d.cells(bar)
    for s in (-1, 1):
        for at, wide, half, c in ((16, 3, 4, 'P'), (19, 2, 3, 'V'), (21, 2, 1, 'T')):
            left = x + at if s > 0 else x - at - wide
            d.cells({(left + i, y + j): TOOL[c if j < half - 1 else {'P': 'p', 'V': 'v'}.get(c, c)] for i in range(wide) for j in range(-half, half + 1)})


def cord(d, pts, colors=('#ff8cc0', '#ff8cc0', '#8fe0ff', '#8fe0ff', '#ffe07a', '#ffe07a')):
    """なわの色の線。pts … 通る点の列"""
    n, seen = 0, set()
    for p, q in zip(pts, pts[1:]):
        for c in line(*p, *q):
            if c not in seen:
                seen.add(c)
                d.dot(*c, colors[n % len(colors)])
                n += 1


def rope(d, turn, hands, front, over=28):
    """なわ。turn … 0 で足の下、0.5 で頭の上（over … 頭の上を通るときの、手からの高さ）。前にあるときと後ろにあるときで、分けて描く"""
    a = math.tau * turn
    if (math.sin(a) < 0) != front:
        return
    (lx, ly), (rx, ry) = hands
    cx, half = (lx + rx) / 2, (rx - lx) / 2
    reach = (d.ground - ly) if math.cos(a) > 0 else over
    pts = []
    for i in range(41):
        u = math.pi * i / 40
        wide = half + (3 + 5 * abs(math.sin(a))) * math.sin(u) ** .6
        pts.append((round(cx - math.cos(u) * wide), round(ly + math.sin(u) ** .8 * reach * math.cos(a))))
    cord(d, pts)


def book(d, x, y, page=None):
    """こちらに表紙を向けて、立てて持った本。page … めくっている途中（0 右 → 4 左）"""
    d.put(BOOK, x - 7, y, TOOL)
    if page is not None:
        dx, up = ((5, 2), (3, 4), (0, 5), (-3, 4), (-5, 2))[page]
        d.cells({c: TOOL['C'] for px, py in line(x, y - 1, x + dx, y - up) for c in ((px, py), (px, py - 1))})


def drops(d, n, x, y):
    for s in (-1, 1):
        d.put(DROP, x + s * (15 + n) - 1, y + (n % 3), TOOL, flip=s < 0, edge=None)


def puff(d, k, x):
    """けった足もとの土けむり"""
    for i in range(3):
        a = (k + i * 3) % 8
        if a < 5:
            c = '#ffffff' if a < 2 else '#e6eee0'
            for q in ((0, 0), (1, 0), (0, -1), (1, -1)) if a < 3 else ((0, -1),):
                d.dot(x - a * 2 - i + q[0], d.ground - 1 - a // 2 - i % 2 + q[1], c)


# ---- 場面ごとの動き ----
SKIP = (6, 5, 2, 0, 0, 0, 0, 0, 2, 5)       # なわとびで、とんでいる高さ（10 コマで 1 回）
RUN = (0, 2, 3, 1)                          # 走るときに、体がはねる高さ（4 コマで 2 歩）
STRIDE = ((-7, 1), (3, 0)), ((-6, 2), (2, 0)), ((-3, 0), (0, 2)), ((-5, 0), (3, 1))     # そのときの、左右の足


class Show:
    X = 32
    BOB = (0, 0, 1, 1, 0, 0, 1, 1)

    def __init__(self, me):
        self.me = me

    def pace(self, d, x, k, eye='open', mouth='smile'):
        """歩く 1 コマを、x のところに描く（k は 0〜7 で 2 歩。1 コマ 120 ミリ秒で、地面の流れに合う）"""
        up = self.BOB[k]
        if self.me.four:
            legs, lift = (((2, -1, -1, 2), (0, 0, 0, 0)), ((0, 0, 0, 0), (0, 1, 1, 0)), ((-1, 2, 2, -1), (0, 0, 0, 0)), ((0, 0, 0, 0), (1, 0, 0, 1)))[k // 2]
            crawl(d, self.me, x, k // 4, up, legs, tuple(v - up if not v else v for v in lift), eye, mouth)
        else:
            feet = (((-6, 0), (2, 0)), ((-3, -up), (0, 1)), ((-6, 0), (2, 0)), ((-4, 1), (-1, -up)))[k // 2]
            swing = (2, 0, -2, 0)[k // 2]
            stand(d, self.me, x, k // 4, True, up, 0, feet, hang(self.me, swing), eye, mouth)
        d.shade(x, 12 - up)
        return d

    def walking(self):
        """2 段。下の段は目をつぶった絵"""
        return [self.pace(Dots(WALK), 22, k, eye) for eye in ('open', 'shut') for k in range(8)]

    def turning(self):
        def cell(t, **more):
            d = Dots(WALK)
            stand(d, self.me, 22, t, **more)
            return d
        up = ((-13, -11), (11, -11))
        low = ((-13, -8), (11, -8))
        shadow = Dots(WALK)
        shadow.shade(22, 12)
        return [cell(0, look=True), cell(0), cell(0, hands=up, eye='happy', mouth='open', over=True), cell(1, hands=low, eye='happy', mouth='open', over=True), shadow]

    def smiles(self, band=None, extra=None, **more):
        """うでを上げて、にっこり（4 コマ）"""
        out = []
        for i, (hop, hands) in enumerate(((0, ((-13, -8), (11, -8))), (3, ((-13, -12), (11, -12))), (0, ((-13, -8), (11, -8))), (3, ((-13, -12), (11, -12))))):
            d = Dots(SCENE)
            top = stand(d, self.me, self.X, i % 2, hop=hop, hands=hands, eye='happy', mouth='open', band=band, over=True, **more)
            if extra:
                extra(d, i, top)
            d.shade(self.X, 12 - hop // 2)
            out.append(d)
        return out

    def lift(self, d, at, slip=0, k=0, eye='open', mouth='smile', low=0, hop=0):
        """バーベル。棒と手は、いつも体と顔の手前にある（後ろを通すと、首を貫通して見える）。うでは短く見えるように、頭の後ろに隠す。
        at … floor 床（ひざの前）／ face 顔の前を通りすぎるところ ／ brow ひたいの前（目と口は見える）／ top 頭のてっぺん、slip … そこからのずれ（下が +）"""
        me, x = self.me, self.X
        if at == 'floor':
            hop -= me.float     # 浮いている相棒も、床のバーベルには下りてきて手を届かせる
        base = d.ground - hop - me.float
        body = base - 8 + low
        head = body + me.neck - len(me.head)
        y = {'floor': base - 5, 'face': head + me.eye_y + 3, 'brow': head + me.eye_y - 3, 'top': head + me.crown}[at] + slip
        floor = at == 'floor'
        hands = [(x - 9, y), (x + 7, y)] if floor else [(x - 14, y), (x + 12, y)]

        def arms():
            for s, hand in zip((-1, 1), hands):
                arm(d, me, s, x, body, hand)
        back = me.behind

        def behind(*a):
            back(*a)
            if not floor:
                arms()
        me.behind = behind
        stand(d, me, x, k % 2, hop=hop, low=low, feet=((-6, 0), (3, 0)), bare=True, eye=eye, mouth=mouth)
        me.behind = back
        barbell(d, y)
        if floor:
            arms()
        else:
            for hx, hy in hands:
                d.cells({(hx + i, hy + j): me.pal[me.paw] for i in (0, 1) for j in (0, 1)})
        d.shade(x, 22 if floor else 13)

    def muscle(self):
        hard = {'eye': 'grit', 'mouth': 'grit'}
        plan = (('floor', {}), ('floor', {'low': 1}), ('floor', {'low': 2, 'eye': 'grit', 'mouth': 'flat'}), ('floor', {'slip': -2, 'low': 1, **hard, 'k': 1}), ('face', {'low': 1, **hard}), ('brow', {'low': 1, **hard, 'k': 1}), ('brow', {'slip': 1, 'low': 2, **hard}),
                ('brow', {'slip': -2, 'low': 1, **hard, 'k': 1}), ('top', {'low': 1, **hard}), ('top', {'eye': 'happy', 'mouth': 'open', 'hop': 1}), ('brow', {}), ('face', {}), ('floor', {'slip': -2, 'low': 1}), ('floor', {'low': 1}))
        out = []
        for i, (at, more) in enumerate(plan):
            d = Dots(SCENE)
            self.lift(d, at, **more)
            if 3 <= i <= 8:
                drops(d, i % 3, self.X, d.ground - (24 if at in ('floor', 'face') else 11))
            if i == 9:
                star(d, self.X - 24, d.ground - 32)
                star(d, self.X + 23, d.ground - 32)
            out.append(d)
        smile = []
        for i in range(4):
            d = Dots(SCENE)
            self.lift(d, 'top', 0, i, 'happy', 'open', hop=2 * (i % 2))
            smile.append(d)
        return out, smile

    def skip(self, k, eye=None, mouth='open', hop=None, turn=None, hands=None, nod=0, extra=None, look=False):
        """なわとびの 1 コマ（k は 10 コマで 1 回。0 で、なわが足の下を通る）。turn … なわの向き（書かなければ、k に合わせる）"""
        k %= 10
        hop = SKIP[k] if hop is None else hop
        turn = k / 10 if turn is None else turn
        d = Dots(SCENE)
        base = d.ground - hop - self.me.float
        hands = hands or ((-11, -6), (9, -6))
        place = [(self.X + hands[0][0], base + hands[0][1] + 1), (self.X + hands[1][0] + 1, base + hands[1][1] + 1)]
        rope(d, turn, place, False)
        top = stand(d, self.me, self.X, (k // 5) % 2, look, hop, 1 if k in (4, 5) else 0, ((-4, 0), (1, 0)), hands, eye or ('happy' if k in (4, 5, 6) else 'open'), mouth, k % 2, nod=nod)
        for s, (px, py) in zip((-1, 1), place):
            d.put(['RR'], px + (-2 if s < 0 else 1), py, TOOL)
        rope(d, turn, place, True)
        if extra:
            extra(d, top)
        d.shade(self.X, 12 - hop // 2)
        return d

    def training(self):
        return [self.skip(k) for k in range(10)], self.smiles(0)

    def run(self, k, eye='open', mouth='open', look=True, hands=None, nod=0, hop=None, over=False, extra=None, legs=None):
        """走る 1 コマ（k は 8 コマで 2 歩ずつ）。legs … 足の形（書かなければ、k に合わせる。2 本足は stand の feet、4 本足は crawl の legs）"""
        d, step = Dots(SCENE), k % 4
        hop = RUN[step] if hop is None else hop
        x = self.X
        if self.me.four:
            legs = legs or ((2, 3, -2, -1), (0, 1, 0, 1), (-3, -2, 3, 4), (-1, 0, 1, 2))[step]
            top = crawl(d, self.me, x, k // 2 % 2, hop, legs, (0, 0, 0, 0), eye, mouth, k % 2, nod)
        else:
            feet = legs or STRIDE[step]
            swing = (3, 1, -3, -1)[step]
            top = stand(d, self.me, x, k // 2, look, hop, 0, feet, hands or hang(self.me, swing, 1), eye, mouth, k % 2, over, nod=nod)
        if not self.me.float:
            puff(d, k, x - 13)
        if extra:
            extra(d, top)
        d.shade(x, 13 - hop)
        return d

    def running(self):
        return [self.run(k) for k in range(8)], self.smiles(0)

    def read(self, t=0, eye='down', page=None, nod=0, mouth='smile', hop=0, shine=False, hands=None, extra=None, reach=0, drop=0):
        """本を読む 1 コマ。hands … 左右の手（書かなければ、本を持つ）、reach … 本のうしろから、顔へのばすうで（1 右 ／ 2 両方）、drop … 本を下げるマス（口が見える）、extra(d, top) … 上に重ねる絵（top は、頭の絵の上の高さ）"""
        d = Dots(SCENE)
        d.put(CUSHION, self.X - 18, d.ground - 4, TOOL)
        d.ground -= 3
        at = -4 + self.me.float + drop
        where = d.ground - hop - self.me.float + at - 2

        def hold(dd, place):
            for s, hand in ((1, place[1]), (-1, place[0]))[:reach]:
                arm(dd, self.me, s, self.X, self.me.base - 8, hand, 2)
            book(dd, self.X, where, page)
        top = stand(d, self.me, self.X, t, hop=hop, hands=hands or ((-9, at), (7, at)), eye=eye, mouth=mouth, nod=nod, sit=True, over=True, paws=True, hold=hold)
        d.ground += 3
        if shine:
            star(d, self.X + 16, d.ground - 24, t == 0)
        if extra:
            extra(d, top)
        d.shade(self.X, 20)
        return d

    def reading(self):
        cells = [self.read(k // 4, 'shut' if k == 4 else 'down', nod=1 if 2 <= k < 6 else 0) for k in range(8)]
        cells += [self.read(0, page=k) for k in range(5)]
        cells += [self.read(k // 2, 'open' if k == 1 else 'down', shine=k > 0) for k in range(3)]
        return cells, [self.read(i % 2, 'happy', None, 0, 'open', 2 * (i % 2)) for i in range(4)]

    def desk(self, d, wrote, pen, bulb=0, extra=None):
        """机と、その上のもの。wrote … ノートに書いた長さ、pen … えんぴつの先の x（なければ、描かない）"""
        g = d.ground
        d.a[g - 11:] = 0
        d.put(DESK, self.X - 29, g - 10, TOOL)
        d.put(LAMP, self.X - 28, g - 20, TOOL)
        d.put(BOOKS, self.X + 18, g - 15, TOOL)
        d.put(NOTE, self.X - 8, g - 13, TOOL)
        for i in range(wrote):
            d.dot(self.X - 6 + i + (1 if i > 5 else 0), g - 12, '#8b7fae')
        if pen is not None:
            tip = self.X - 6 + pen
            d.cells({(tip + i, g - 13 - i): c for i, c in enumerate(pencil_row(5))})
        if extra:
            extra(tip if pen is not None else None)
        if bulb:
            d.put(BULB, self.X + 14, g - 36 - bulb, TOOL)
            for dx, dy in ((-3, 2), (7, 2), (2, -3), (-1, -2), (5, -2)):
                d.dot(self.X + 14 + dx, g - 36 - bulb + dy, '#ffe68a')
        d.shade(self.X, 30)

    def write(self, k=11, eye='down', mouth='smile', nod=0, bulb=0, hop=0, t=0, write=True, cheer=False, hands=None, extra=None, behind=False):
        """机に向かう 1 コマ。k … ノートに書いた長さ、write … えんぴつを持っているか、cheer … うでを上げる
        hands … 左右の手（書けば、うでを顔の前に描く。机の上の手は描かない）、behind … うでを頭のうしろに描いて、手だけをのぞかせる（高く上げるとき。うでが長く見えないように）、extra(d, top) … 上に重ねる絵"""
        me, d = self.me, Dots(SCENE)
        sink = 12 - me.float - me.seat
        d.ground -= sink
        tip = min(k, 11)
        up = cheer or bool(hands)
        top = stand(d, me, self.X, t, hop=hop, hands=hands or (((-13, -9), (11, -9)) if cheer else ((-7, -3), (5, -3))), eye=eye, mouth=mouth, nod=nod, over=up and not behind)
        d.ground += sink

        def paws(at):
            for px in ([] if up else [self.X - 10]) + ([at + 2] if at is not None else []):
                d.cells({(px + i, d.ground - 13 - (px != self.X - 10) + j): me.pal[me.paw] for i in (0, 1, 2) for j in (0, 1)})
        self.desk(d, tip, tip + (k % 2) if write else None, bulb, paws)
        if extra:
            extra(d, top)
        return d

    def study(self):
        cells = [self.write(k, 'shut' if k == 7 else 'down', nod=1 if k % 4 < 2 else 0, t=k // 6) for k in range(12)]
        cells += [self.write(11, 'open'), self.write(11, 'open', 'open', bulb=1, hop=1, write=False, cheer=True), self.write(11, 'happy', 'open', bulb=2, hop=2, t=1, write=False, cheer=True), self.write(11, 'happy', 'smile', t=0)]
        return cells, [self.write(11, 'happy', 'open', hop=2 * (i % 2), t=i % 2, write=False, cheer=True) for i in range(4)]


def thud(d, k, x):
    """とび上がる・着地するときの、左右の土けむり。k … 0 → 2 で消えていく"""
    for s in (-1, 1):
        for i in range(3 - k):
            for q in ((0, 0), (0, -1)) if k < 2 else ((0, 0),):
                d.dot(x + s * (12 + k * 2 + i * 2) + q[0], d.ground - 1 - (i + k) % 2 + q[1], '#ffffff' if k == 0 else '#d8d4ee')


# 手がない相棒の、筋トレ（スクワット・腹筋）とジャンプトレーニング。コマの順番と長さは src/lib/work-scenes.ts の HANDS_FREE_ACTS
JUMP = (0, 0, 3, 7, 9, 9, 8, 4, 0, 0)       # とんでいる高さ。10 コマで 1 回（.62 秒、床の光と同じ拍）


class Winged(Show):
    """手がない竜。うでの代わりに羽を上げて喜び、道具を持たずに体をきたえる"""

    def pose(self, d, t=0, up=0, x=0, **more):
        self.me.wing_up = up
        top = stand(d, self.me, d.w // 2 + x, t, **more)
        self.me.wing_up = 0
        return top

    def turning(self):
        def cell(t, **more):
            d = Dots(WALK)
            self.pose(d, t, **more)
            return d
        shadow = Dots(WALK)
        shadow.shade(22, 12)
        return [cell(0, look=True), cell(0), cell(0, up=4, eye='happy', mouth='open'), cell(1, up=1, eye='happy', mouth='open'), shadow]

    def smiles(self, band=None, extra=None, **more):
        """羽をぱたぱたさせて、にっこり（4 コマ）"""
        out = []
        for i in range(4):
            d, hop = Dots(SCENE), 3 * (i % 2)
            self.pose(d, i % 2, 4 if i % 2 else 1, hop=hop, eye='happy', mouth='open', band=band, **more)
            d.shade(self.X, 12 - hop // 2)
            out.append(d)
        return out

    def muscle(self):
        """スクワット。足は床につけたまま、羽でバランスをとって、深くしゃがんで立ち上がる"""
        hard, wide = {'eye': 'grit', 'mouth': 'grit'}, ((-8, 0), (5, 0))
        plan = (({'low': -3}, 0), ({'low': -1, 'mouth': 'flat'}, 1), ({'low': 1, 'mouth': 'flat', 'knees': 1}, 2), ({'low': 3, 'mouth': 'flat', 'knees': 2}, 3), ({'low': 3, **hard, 'knees': 2, 't': 1}, 3), ({'low': 1, **hard, 'knees': 1}, 2), ({'low': -1, **hard}, 1),
                ({'low': -3, 'mouth': 'open'}, 0), ({'low': 4, **hard, 'knees': 3}, 4), ({'low': 4, **hard, 'knees': 3, 't': 1}, 3), ({'low': 2, **hard, 'knees': 2, 't': 1}, 3), ({'low': -3, 'eye': 'happy', 'mouth': 'open', 'hop': 2, 't': 1}, 5), ({'low': -3, 'eye': 'happy', 'mouth': 'open'}, 2), ({'low': -3, 'eye': 'shut'}, 0))
        out = []
        for i, (more, up) in enumerate(plan):
            d = Dots(SCENE)
            self.pose(d, up=up, feet=wide, **more)
            if i in (4, 5, 8, 9, 10):
                drops(d, i % 3, self.X, d.ground - 27 + more['low'])
            if i == 11:
                star(d, self.X - 24, d.ground - 30)
                star(d, self.X + 23, d.ground - 30)
            d.shade(self.X, 14)
            out.append(d)
        return out, self.smiles()

    def training(self):
        """ジャンプトレーニング。1 回目は足をそろえて、2 回目は羽と足を大きく開いて、高くとぶ"""
        out = []
        for k in range(20):
            d, step, big = Dots(SCENE), k % 10, k >= 10
            hop = JUMP[step]
            low = {0: 3, 1: 1, 2: -2, 8: 2, 9: 3}.get(step, -1 if hop else 0)
            feet = ((-8, 0), (5, 0)) if big and 3 <= step <= 6 else ((-5, 0), (2, 0))
            happy = big and 3 <= step <= 7
            self.pose(d, 1 if step in (3, 4, 8) else 0, (5 if big else 3) if 2 <= step <= 6 else 0, hop=hop, low=low, feet=feet, knees=2 if low == 3 else 1 if low == 2 else 0, eye='happy' if happy else 'open', mouth='open' if hop or happy else 'flat', band=k % 2)
            if step in (2, 3):
                thud(d, step - 2, self.X)
            if step in (8, 9):
                thud(d, step - 8, self.X)
            if big and step in (4, 5):
                star(d, self.X - 25, d.ground - 30)
                star(d, self.X + 24, d.ground - 30)
            d.shade(self.X, 13 - hop // 2)
            out.append(d)
        return out, self.smiles(0)

    def read(self, t=0, eye='down', page=None, nod=0, mouth='smile', hop=0, shine=False, up=0, draw=None, extra=None):
        """本は、書見台に立てて読む（1 コマ）。draw … 相棒の描きかた（書かなければ pose）、extra(d, top) … 上に重ねる絵"""
        d = Dots(SCENE)
        d.put(CUSHION, self.X - 18, d.ground - 4, TOOL)
        d.ground -= 3
        top = (draw or self.pose)(d, t, up, hop=hop, eye=eye, mouth=mouth, nod=nod, sit=True)
        book(d, self.X, d.ground - 8, page)
        d.put(['D' * 17, '.' + 'd' * 15 + '.'], self.X - 8, d.ground - 1, TOOL)
        d.ground += 3
        if shine:
            star(d, self.X + 16, d.ground - 24, t == 0)
        if extra:
            extra(d, top)
        d.shade(self.X, 20)
        return d

    def reading(self):
        cells = [self.read(k // 4, 'shut' if k == 4 else 'down', nod=1 if 2 <= k < 6 else 0) for k in range(8)]
        cells += [self.read(k % 2, page=k, up=1) for k in range(5)]
        cells += [self.read(k // 2, 'open' if k == 1 else 'down', shine=k > 0) for k in range(3)]
        return cells, [self.read(i % 2, 'happy', None, 0, 'open', 2 * (i % 2), up=3 * (i % 2)) for i in range(4)]

    def write(self, k=11, eye='down', mouth='flat', nod=0, bulb=0, hop=0, t=0, write=True, up=0, sway=0, draw=None, extra=None):
        """えんぴつを口にくわえて、体をゆらしながら書く 1 コマ。write … 書いているか（いなければ、えんぴつは描かない）、sway … 書いていないときの、体の横のずれ
        draw … 相棒の描きかた（書かなければ pose）、extra(d, top) … 上に重ねる絵"""
        me, d = self.me, Dots(SCENE)
        sink = 12 - me.float - me.seat
        tip = min(k, 11) + (k % 2 if write else 0)
        sway = round((tip - 5.5) / 2) if write else sway
        d.ground -= sink
        head = (draw or self.pose)(d, t, up, sway, hop=hop, eye=eye, mouth=mouth, nod=nod)
        d.ground += sink
        self.desk(d, min(k, 11), None, bulb)
        if write:
            (mx, my), (nx, ny) = (self.X + sway - 1, head + me.mouth[1] + 1), (self.X - 6 + tip, d.ground - 13)
            path = line(nx, ny, mx, my)
            d.cells(dict(zip(path, pencil_row(len(path)))))
        if extra:
            extra(d, head)
        return d

    def study(self):
        cells = [self.write(k, 'shut' if k == 7 else 'down', nod=1 if k % 4 < 2 else 0, t=k // 6) for k in range(12)]
        cells += [self.write(11, 'open'), self.write(11, 'open', 'open', bulb=1, hop=1, write=False, up=2), self.write(11, 'happy', 'open', bulb=2, hop=2, t=1, write=False, up=4), self.write(11, 'happy', 'smile', write=False)]
        return cells, [self.write(11, 'happy', 'open', hop=2 * (i % 2), t=i % 2, write=False, up=4 * (i % 2)) for i in range(4)]


class Roll(Show):
    """卵。手足がないので、はねる・ゆれる・転がる。本とえんぴつは、ひとりでに宙に浮く"""

    def lights(self, d, x, y, k):
        for i, (dx, dy) in enumerate(((-15, -9), (14, -14), (15, 2), (-14, 5))):
            a = (k + i * 2) % 8
            if a < 3:
                star(d, x + dx, y + dy, a == 1)

    def walking(self):
        out = []
        for row in (0, 1):
            for k in range(8):
                d, up = Dots(WALK), (0, 2, 3, 1)[k % 4]
                egg(d, 22, hop=up, lean=(0, 2, 2, 0, 0, -2, -2, 0)[k])
                self.lights(d, 22, 20, k + 4 * row)
                d.shade(22, 9 - up // 2)
                out.append(d)
        return out

    def turning(self):
        out = []
        for i, lean in enumerate((0, 0, -3, 3)):
            d = Dots(WALK)
            egg(d, 22, lean=lean)
            self.lights(d, 22, 20, i * 3)
            out.append(d)
        d = Dots(WALK)
        d.shade(22, 9)
        return out + [d]

    def smiles(self, band=None, extra=None, **more):
        out = []
        for i, (hop, lean) in enumerate(((0, -3), (3, 0), (0, 3), (3, 0))):
            d = Dots(SCENE)
            top = egg(d, self.X, hop=hop, lean=lean, band=band)
            self.lights(d, self.X, 28, i * 2)
            if extra:
                extra(d, i, top)
            d.shade(self.X, 9 - hop // 2)
            out.append(d)
        return out

    def muscle(self):
        """腹筋。ころんと横になって、道具を使わずに起き上がる"""
        plan = (('up', 0), ('up', 2), ('up', 5), ('lie', 0), ('lie', 1), ('up', 5), ('up', 2), ('up', 0), ('lie', 0), ('lie', 1), ('up', 6), ('up', 0), ('up', 0), ('up', -1))
        out = []
        for i, (how, lean) in enumerate(plan):
            d, hop = Dots(SCENE), 3 if i == 11 else 0
            if how == 'lie':
                egg(d, self.X + 4 + lean, turn=1)
            else:
                egg(d, self.X + (1 if lean > 2 else 0), hop=hop, lean=lean)
            if i in (4, 5, 8, 9, 10):
                drops(d, i % 3, self.X + 2, d.ground - 25)
            if i in (11, 12):
                self.lights(d, self.X, 28, i)
            d.shade(self.X + (3 if how == 'lie' else 0), 13 if how == 'lie' else 9 - hop // 2)
            out.append(d)
        return out, self.smiles()

    def training(self):
        """ジャンプトレーニング。1 回目はまっすぐ、2 回目は体をひねって、高くとぶ"""
        out = []
        for k in range(20):
            d, step, big = Dots(SCENE), k % 10, k >= 10
            hop = JUMP[step]
            egg(d, self.X, hop=hop, lean=(0, 0, 0, -2, -3, 0, 3, 2, 0, 0)[step] if big else 0, band=k % 2)
            if step in (2, 3):
                thud(d, step - 2, self.X)
            if step in (8, 9):
                thud(d, step - 8, self.X)
            if big and step in (4, 5, 6):
                self.lights(d, self.X, 26, step)
            d.shade(self.X, 9 - hop // 3)
            out.append(d)
        return out, self.smiles(0)

    def running(self):
        """ころころ転がる"""
        out = []
        for k in range(8):
            d = Dots(SCENE)
            egg(d, self.X, turn=k // 2, hop=k % 2)
            puff(d, k, self.X - 13)
            d.shade(self.X, 10)
            out.append(d)
        return out, self.smiles()

    def reading(self):
        def cell(lean, page=None, hop=0, k=0):
            d = Dots(SCENE)
            d.put(CUSHION, self.X - 18, d.ground - 4, TOOL)
            d.ground -= 3
            egg(d, self.X, hop=hop, lean=lean)
            book(d, self.X, d.ground - 9 - hop, page)
            d.ground += 3
            self.lights(d, self.X, 24, k)
            d.shade(self.X, 20)
            return d
        cells = [cell((0, 0, 1, 1, 0, 0, -1, -1)[k], k=k) for k in range(8)] + [cell(0, k, k=k) for k in range(5)] + [cell(0, k=k + 5) for k in range(3)]
        return cells, [cell(lean, None, hop, i * 2) for i, (lean, hop) in enumerate(((-2, 0), (0, 2), (2, 0), (0, 2)))]

    def study(self):
        def cell(k, lean=0, bulb=0, hop=0, write=True):
            d = Dots(SCENE)
            d.ground -= 8
            egg(d, self.X, hop=hop, lean=lean)
            d.ground += 8
            tip = min(k, 11)
            self.desk(d, tip, tip + k % 2 if write else None, bulb)
            return d
        cells = [cell(k, (0, 0, 1, 1, 0, 0, -1, -1)[k % 8]) for k in range(12)] + [cell(11), cell(11, 0, 1, 1), cell(11, 1, 2, 2), cell(11)]
        return cells, [cell(11, lean, 0, hop, False) for lean, hop in ((-2, 0), (0, 2), (2, 0), (0, 2))]


NAMES = (*FRIENDS, 'egg')
ACTS = ('muscle', 'training', 'running', 'reading', 'study')


def show(name):
    if name == 'egg':
        return Roll(None)
    me = FRIENDS[name]()
    return (Winged if me.handless else Show)(me)


def strip(cells, columns=None):
    columns = columns or len(cells)
    rows = [np.concatenate([d.image() for d in cells[i:i + columns]], 1) for i in range(0, len(cells), columns)]
    return Image.fromarray(np.concatenate(rows, 0))


def main():
    for name in sys.argv[2:] or NAMES:
        folder = os.path.join(sys.argv[1], 'work-screen', '' if name == 'first' else name)
        os.makedirs(folder, exist_ok=True)
        it = show(name)
        sheets = {'echo-walk': strip(it.walking(), 8), 'echo-turn': strip(it.turning())}
        for scene in ACTS:
            cells, smile = getattr(it, scene)()
            sheets[f'scene-{scene}-echo'], sheets[f'scene-{scene}-smile'] = strip(cells), strip(smile)
        if name == 'first':
            heart = Image.new('RGBA', (len(HEART[0]), len(HEART)))
            heart.putdata([(*rgb(HEART_PAL[c]), 255) if c != '.' else (0, 0, 0, 0) for row in HEART for c in row])
            heart.save(os.path.join(folder, 'heart.png'), optimize=True)
        for file, image in sheets.items():
            image.quantize(255, method=Image.Quantize.FASTOCTREE).save(os.path.join(folder, file + '.png'), optimize=True)


if __name__ == '__main__':
    main()
