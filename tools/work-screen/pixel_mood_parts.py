"""とちゅうのしぐさ（pixel_moods.py）の部品：頭の横に出すしるし・小物と、お話をコマにまとめる道具。"""
import contextlib
import math

import numpy as np
from PIL import Image

from pixel_echo import SCENE, Dots, art, rgb, stand
from pixel_friends import EYES

COLUMNS = 16            # 絵の横に並べるコマの数

# ---- 頭の横に出す、しるし ----
MARK = {'#': '#3a2b45', 'Y': '#ffd65a', 'W': '#ffffff', 'P': '#ff7fb6', 'p': '#ffb3d2', 'B': '#8fd8ff', 'b': '#c9efff', 'V': '#a98af2', 'G': '#b7c4d6', 'O': '#ff9f4a'}
BANG = art("""
YYY
YYY
YYY
.Y.
...
.Y.
.Y.""")
WHAT = art("""
.YYY.
YY.YY
...YY
..YY.
..YY.
.....
..YY.""")
NOTE = art("""
..PPP
..P.P
..P..
PPP..
PPP..""")
TUNE = [row.replace('P', 'Y') for row in NOTE]                  # ステージの上の ♪（うしろの光の輪がピンクなので、黄色）
LOVE = art("""
.PP.PP.
PWPPPPP
PPPPPPP
.PPPPP.
..PPP..
...P...""")
LOVE_S = art("""
P.P
PPP
.P.""")
ZED = art("""
WWWWW
...W.
..W..
.W...
WWWWW""")
ZED_S = art("""
WWWW
..W.
.W..
WWWW""")
SWEAT = art("""
..B
.BB
BBB
BWB
.B.""")
PUFF = art("""
.WWW..
WWWWWW
WWWWWW
.WWWW.""")
PUFF_S = art("""
.WW
WWW""")
WING = (art("""
VV.VV
VPVPV
.VPV.
VV.VV"""), art("""
.V.V.
.VPV.
.VPV.
.V.V."""))
PETAL = art("""
.PP
PpP
PP.""")
SIGN = {'bang': BANG, 'what': WHAT, 'note': NOTE, 'love': LOVE, 'small': LOVE_S, 'zed': ZED, 'snore': ZED_S, 'sweat': SWEAT}
# スマホのたて画面で、セリフの吹き出しにかくれる、いちばん上の段の数（WorkScreen.css の --head を変えたら、ここも変える：50 − --head ÷ 2）
HIDDEN = {'walk': 10, 'muscle': 3, 'training': 2, 'running': 8, 'reading': 6, 'study': 1}


def mark(d, rows, x, y, flip=False, edge=MARK['#']):
    """しるし。(x, y) は左下のマス。ふちどりも入れて、絵のはしの 1 マス内側までにおさめる"""
    wide = max(map(len, rows))
    left, top = min(max(round(x), 2), d.w - 2 - wide), max(round(y) - len(rows) + 1, 2)
    if rows in (ZED, ZED_S):                                    # Z のすき間から、うしろの本の色が見えないように、ふちの色でうめておく
        d.cells({(left + i, top + j): edge for j in range(len(rows)) for i in range(-1, wide + 1)}, None)
    d.put(rows, left, top, MARK, flip=flip, edge=edge)


def bubble(d, x, y, r):
    """鼻ちょうちん。(x, y) は鼻の先、r は半径（0 なら、はじけたところ）"""
    if r <= 0:
        for dx, dy in ((4, -4), (7, -1), (6, 4), (1, -5), (2, 4)):
            d.dot(x + dx, y + dy, '#c9efff')
        return
    cx, cy = x + r + 1, y
    for j in range(-r, r + 1):
        for i in range(-r, r + 1):
            far = math.hypot(i, j)
            if far <= r + .35:
                d.dot(cx + i, cy + j, '#6fa9d6' if far > r - .65 else '#dff6ff')
    if r > 1:
        d.dot(cx - r // 2, cy - r // 2, '#ffffff')


# ---- お話 ----
class Reel:
    """1 つの場面の、しぐさ全部。同じ引数で描く絵は、1 回だけ置く"""

    def __init__(self):
        self.cells, self.at, self.moods = [], {}, []

    def mood(self, name, gate=0, **more):
        """ここから、次のしぐさ。gate … ふだんの動きの何番目の区切りからはじめ、そこへもどるか（work-scenes.ts の steps の番号）"""
        self.moods.append({'name': name, 'gate': gate, **more, 'steps': []})

    def __call__(self, ms, draw, *args, **more):
        key = repr((draw.__name__, args, sorted(more.items(), key=lambda item: item[0])))
        if key not in self.at:
            self.at[key] = len(self.cells)
            self.cells.append(draw(*args, **more))
        self.moods[-1]['steps'].append([self.at[key], ms])

    def sheet(self):
        blank = np.zeros_like(self.cells[0].a)
        full = self.cells + [None] * (-len(self.cells) % COLUMNS)
        rows = [np.concatenate([d.a if d else blank for d in full[i:i + COLUMNS]], 1) for i in range(0, len(full), COLUMNS)]
        return Image.fromarray(np.concatenate(rows, 0))


@contextlib.contextmanager
def wearing(me, **more):
    """描く間だけ、相棒の目の向き（gaze）・ほっぺの赤さ（blush）・羽の高さ（wing_up）などを変える"""
    old = {k: getattr(me, k) for k in more}
    for k, v in more.items():
        setattr(me, k, v)
    try:
        yield me
    finally:
        for k, v in old.items():
            setattr(me, k, v)


def free_side(me):
    """しるしを出す場所（頭の絵の左上から）。角・耳・帽子にかくれない、右上のいちばん近いところ"""
    d = Dots(SCENE)
    top = stand(d, me, 32, bare=me.handless)
    best = None
    for dy in range(-9, 8):
        for dx in range(19, 31):
            box = d.a[max(0, top + dy - 7):max(0, top + dy + 1), 22 + dx - 1:22 + dx + 7, 3]
            if 22 + dx + 7 > d.w or top + dy - 7 < 0 or box.any():
                continue
            far = math.hypot(dx - 20, (dy + 1) * 1.1)
            if best is None or far < best[0]:
                best = (far, dx, dy)
    return best[1:] if best else (24, 0)


def dim_eyes(me):
    """暗い毛の相棒の、目の描きかえ（Friend.dim）。ほかの相棒は、なし
    線だけの目（とじた目など）… 明るい線が、すぐ下の白い顔にまぎれるので、線の下に毛が残る、いちばん低いところまで上げる（はちまきにかくれない高さまで）
    うずまき … 白い顔にかかるところも、まわりを毛の色にする ／ ぽかんの目 … 下に、瞳の色を入れる"""
    def dark(x, y):
        c = me.head[y][x:x + 1] if 0 <= y < len(me.head) else ''
        return c in me.pal and np.dot(rgb(me.pal[c]), (.3, .59, .11)) < 100
    if not all(dark(x + i, me.eye_y + j) for x in me.eyes for i in (0, 1) for j in (0, 1)):
        return {}
    out = {'dot': (['##', '##', 'ii'], 0, False), **{f'swirl{k}': (EYES[f'swirl{k}'], 1, True) for k in range(4)}}
    for kind, eyes in {'shut': me.eyes, 'happy': me.eyes, 'left': me.eyes[:1], 'right': me.eyes[-1:]}.items():
        line = [(x - 1 + i, me.eye_y + j) for x in eyes for j, row in enumerate(EYES[kind]) for i, c in enumerate(row) if c == '#']
        most = min(y for _, y in line) - me.eye_y + 1
        clear = [sum(2 * dark(x, y - up) + dark(x, y - up + 1) for x, y in line) / len(line) / 3 for up in range(most + 1)]
        out[kind] = EYES[kind], next(up for up, part in enumerate(clear) if part >= min(.95, max(clear))), False
    return out


class Story:
    """相棒 1 匹ぶんのお話。場面の名前のメソッド（walk・muscle・training・running・reading・study）が、Reel にしぐさを足す
    しるしを頭の横に置く sign(d, top, 絵, 横のずれ, 縦のずれ) は、体のつくりごとに書く"""

    def __init__(self, it):
        self.it, self.me, self.X = it, it.me, it.X
        self.me.lit, self.me.dim = True, dim_eyes(self.me)
        self.side, self.up = free_side(self.me)

    def cheek(self):
        """ほっぺに手をあてるときの、手の高さ（足もとから）"""
        me = self.me
        return -8 + me.neck - len(me.head) + me.cheek_y - 1

    def draw(self, d, top, name, *at):
        """しるし・小物を 1 つ描く。top … 頭の絵の上の高さ、at … 小物ごとの番号（大きさ・動きのコマなど）"""
        X, me = self.X, self.me
        nx, ny = X, top + me.mouth[1] - 1               # 鼻の先
        k = at[0] if at else 0
        if name == 'bang':                              # ！
            self.sign(d, top, BANG)
        elif name == 'what':                            # ？（k で、上下にゆれる）
            self.sign(d, top, WHAT, 0, -k)
        elif name == 'zed':                             # ぐうぐう（k … 大きいほう）
            self.sign(d, top, ZED if k else ZED_S, 1 if k else 0, -2 if k else 1)
        elif name == 'sweat':                           # あせ
            self.sign(d, top, SWEAT, -2, 4)
        elif name == 'note':                            # ♪（k で、ゆれる）
            self.sign(d, top, NOTE, k % 2, -(k % 2))
        elif name == 'love':                            # ハート（k 0 小さい → 1, 2, 3 うかんでいく）
            self.sign(d, top, LOVE_S if k == 0 else LOVE, 0, 2 - k)
        elif name == 'drip':                            # ほほをつたう涙（k 0〜2）
            for x in (me.eyes[0], me.eyes[-1] + 1):
                d.cells({(X - 10 + x, top + me.eye_y + 3 + k % 3 + j): '#8fd8ff' for j in (0, 1)}, None)
        elif name == 'petal':                           # 花びら（k 0 右上から → 4 → 5 鼻の上）。横向きのとき
            dx, dy = ((16, -14), (13, -9), (14, -5), (9, -5), (6, -3), (me.side, 0))[k]
            mark(d, PETAL, nx - 1 + dx, ny + dy)
        elif name == 'blow':                            # くしゃみで、とんでいく花びらと、息（k 0〜2）
            mark(d, PETAL, nx + 10 + k * 6, ny - 1 - k * 4)
            mark(d, PUFF if k == 1 else PUFF_S, nx + 7 + k * 3, ny + 4, edge=None)
        elif name == 'fly':                             # ちょうちょ（k … 羽の向き、あとの 2 つは鼻からの位置）
            mark(d, WING[k], nx - 2 + at[1], ny + at[2])
        else:
            raise KeyError(name)
