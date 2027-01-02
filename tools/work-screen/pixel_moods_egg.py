"""卵の、とちゅうのしぐさ。顔も手もないので、かたむき・はね・ふるえ・ふくらみと、小さなしるしだけで、中にいる子の気持ちを見せる。ひびは入れない"""
import math
from functools import lru_cache

import numpy as np

from pixel_echo import BAND, CUSHION, JUMP, SCENE, TOOL, Dots, book, drops, pencil_row, puff, star, thud
from pixel_friends import Egg as Shell
from pixel_mood_parts import BANG, LOVE, LOVE_S, NOTE, PUFF, PUFF_S, SWEAT, TUNE, WHAT, WING, ZED, ZED_S, Story, mark
from pixel_moods_wings import spin, wind

PAL = {**Shell.pal, **BAND}
BIG = 8                 # かたむけた絵は、いちど 8 倍にしてから回す


def shell(band):
    """卵の絵の、文字のマス目。band … はちまきをまいているか"""
    g = np.array([list(row) for row in Shell.shape])
    if band:
        for j, c in ((8, 'R'), (9, 'r')):
            g[j][g[j] != '.'] = c
    return g


def swelled(wide, tall, band=False):
    """のびちぢみした卵 {(x, y): 文字}。x は底の真ん中から、y は底から（-1 がいちばん下）。wide・tall … ふやす（- なら、へらす）列と行の数"""
    def change(g, n, places):
        for at in sorted(places[:abs(n)], reverse=True):
            g = np.insert(g, at, g[at], 0) if n > 0 else np.delete(g, at, 0)
        return g
    g = change(change(shell(band), tall, (13, 7, 18)).T, wide, (4, 13, 9)).T
    h, w = g.shape
    return {(i - w // 2, j - h): str(g[j, i]) for j in range(h) for i in range(w) if g[j, i] != '.'}


@lru_cache(None)
def big(band):
    """8 倍にした卵の絵。回したときに欠けないように、色を輪郭の外まで広げておく。ななめの線は、なめらかにつなぐ"""
    g = np.pad(shell(band), 3, constant_values='.')
    while (g == '.').any():
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            g = np.where(g == '.', np.roll(g, step, axis), g)
    while len(g) < (24 + 6) * BIG:
        p = np.pad(g, 1, mode='edge')
        up, down, left, right = p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]
        out = g.repeat(2, 0).repeat(2, 1)
        for (j, a, b), (i, e, f) in (((j, i) for j in ((0, up, down), (1, down, up)) for i in ((0, left, right), (1, right, left)))):
            out[j::2, i::2] = np.where((a == e) & (a != f) & (e != b), a, g)
        g = out
    return g


@lru_cache(None)
def turned(angle, band=False):
    """angle 度（+ が右）かたむけた卵 {(x, y): 文字}。x は丸いほうの真ん中から、y は地面から。90 度ずつなら、ふだんの絵をそのまま回す"""
    if angle % 90 == 0:
        n = angle // 90 % 4
        g = np.rot90(shell(band), -n)
        return {(i - (9, 11, 9, 13)[n], j - len(g)): str(c) for (j, i), c in np.ndenumerate(g) if c != '.'}
    g, c, s = big(band), math.cos(math.radians(angle)), math.sin(math.radians(angle))
    y, x = np.mgrid[-18:19, -18:19]
    shapes = []
    for oy in (0, .25, .5, .75):                # 輪郭のはしが長くそろう、いちばん形のいい置きかたをさがす
        for ox in (0, .25, .5, .75):
            u, v = c * (x + ox) + s * (y + oy), c * (y + oy) - s * (x + ox)
            on = (u / 9.1) ** 2 + (v / np.where(v < 0, 13.5, 10.5)) ** 2 <= 1
            ends = [on[np.where(on.any(1))[0][k]].sum() for k in (0, -1)] + [on[:, np.where(on.any(0))[0][k]].sum() for k in (0, -1)]
            shapes.append((min(ends), sum(min(e, 5) for e in ends), -len(shapes), ox, oy, on))
    *_, ox, oy, on = max(shapes, key=lambda one: one[:3])
    out = {}
    for j, i in zip(*np.where(on)):
        votes = {}
        for k in range(16):                     # 1 マスの中の 16 か所で、いちばん多い色（細い線は、消えないように少しひいき）
            px, py = x[j, i] + ox + (k % 4 + .5) / 4 - .5, y[j, i] + oy + (k // 4 + .5) / 4 - .5
            at = (min(len(g) - 1, max(0, int((c * py - s * px + 13.5 + 3) * BIG))), min(g.shape[1] - 1, max(0, int((c * px + s * py + 9 + 3) * BIG))))
            votes[str(g[at])] = votes.get(str(g[at]), 0) + (1.3 if g[at] == 'z' else 1)
        out[int(x[j, i]), int(y[j, i])] = max(votes, key=votes.get)
    low = max(j for _, j in out) + 1
    return {(i, j - low): c for (i, j), c in out.items()}


def quill(d, x, y, way):
    """うかんでいるえんぴつ（6 マス）。(x, y) は真ん中、way … おしり（ピンク）の向き（0 右から、45 度ずつ上へまわる）"""
    dx, dy = ((1, 0), (1, -1), (0, -1), (-1, -1), (-1, 0), (-1, 1), (0, 1), (1, 1))[way % 8]
    d.cells({(x + (i - 2) * dx, y + (i - 2) * dy): c for i, c in enumerate(pencil_row(6))})


class Egg(Story):
    def __init__(self, it):
        self.it, self.X, self.tip, self.side = it, it.X, it.X, {}       # tip … いま描いた卵の、てっぺんの横の位置、side … 右はし {段: 横の位置}

    def egg(self, d, hop=0, x=0, lean=0, angle=0, wide=0, tall=0, slide=9, band=None, bump=0):
        """卵を 1 つ描いて、てっぺんの高さを返す。lean … 上のほうだけを横へずらすマス（小さなかたむき）
        angle … 大きなかたむき（度）。起き上がりこぼしのように、底がころがる（slide … ころがりの大きさ。None なら、真ん中で回る）
        wide・tall … ふくらみ・のびちぢみ、band … はちまき（0・1 で、はしがゆれる）、bump … 中から押されて、ふくらむ側（-1 左 ／ 1 右）"""
        cells = dict(turned(angle, band is not None) if angle else swelled(wide, tall, band is not None))
        high = -min(j for _, j in cells)
        if lean:
            cells = {(i + round(lean * -j / high - .01), j): c for (i, j), c in cells.items()}
        if slide is None:
            go = -(min(i for i, _ in cells) + max(i for i, _ in cells) + 1) // 2
        else:
            go = round(math.radians(angle) * slide)
        at, base = self.X + x + go, d.ground - hop
        if bump:
            for j in range(-15, -10):
                side = max((i * bump, i) for i, k in cells if k == j)[1]
                cells[side + bump, j] = cells[side, j]
        d.cells({(at + i, base + j): PAL[c] for (i, j), c in cells.items()})
        if band is not None:
            left, row = min(c for c, k in cells.items() if k == 'R')
            c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
            for j in (0, 1):
                for i in range(5):
                    u, v = -1 - i, (i + band + j) % 2 + (i // 2) * j
                    d.dot(at + left + round(c * u - s * v), base + row + round(s * u + c * v), BAND['Rr'[j]])
        ends = [i for i, j in cells if j == -high]
        self.tip = at + (min(ends) + max(ends) + 1) // 2
        self.side = {base + j: max(at + i for i, k in cells if k == j) for j in {j for _, j in cells}}
        return base - high

    def pose(self, hop=0, x=0, angle=0, signs=(), **more):
        """地面の上の 1 コマ"""
        d = Dots(SCENE)
        top = self.egg(d, hop, x, angle=angle, **more)
        for name, *at in signs:
            self.draw(d, top, name, *at)
        d.shade(self.X + x + round(math.radians(angle) * (more.get('slide', 9) or 0)), max(4, 9 + round(abs(math.sin(math.radians(angle))) * 4) - hop // 3))
        return d

    def sign(self, d, top, rows, dx=0, dy=0, flip=False):
        """しるしを、てっぺんの右に。かたむいた卵には、くっつかないように、よける"""
        y = top + 3 + dy
        mark(d, rows, max(self.tip + 8 + dx, 4 + max(self.side.get(j, 0) for j in range(y - len(rows), y + 2))), y, flip)

    def draw(self, d, top, name, *at):
        k, X, tip = at[0] if at else 0, self.X, self.tip
        if name == 'bang':                              # ！
            self.sign(d, top, BANG)
        elif name == 'sweat':                           # あせ（k … いつもより下げるマス）
            self.sign(d, top, SWEAT, 2, 3 + k)
        elif name in ('what', 'note', 'tune'):          # ？ ／ ♪ ／ ステージの ♪（k で、ゆれる）
            self.sign(d, top, {'what': WHAT, 'note': NOTE, 'tune': TUNE}[name], k % 2, -(k % 2))
        elif name == 'zed':                             # ぐうぐう（k … 大きいほう）
            self.sign(d, top, ZED if k else ZED_S, 3, -2 if k else 1)
        elif name == 'love':                            # ハート（k 0 小さい → 1, 2, 3 うかんでいく）
            self.sign(d, top, *((LOVE_S, 3, 0) if k == 0 else (LOVE, 1, 2 - 2 * k)))
        elif name == 'light':                           # うれしいときの、きらきら（k でまたたく）
            self.it.lights(d, X, max(16, top + 10), k)
        elif name == 'knock':                           # 中から、コツン（k … -1 左 ／ 1 右）
            for dx, dy in ((13, -3), (15, 0), (13, 3)):
                d.cells({(X + k * (dx + i) - (k < 0), top + 11 + dy + (i if dy > 0 else -i if dy < 0 else 0)): '#ffffff' for i in range(4)}, None)
        elif name in ('fly', 'perch'):                  # ちょうちょ（k … 羽の向き。fly … 立っているときのてっぺんからの位置、perch … てっぺんにとまっている）
            dx, dy = at[1:] if name == 'fly' else (tip - X, top - d.ground + 23)
            mark(d, WING[k], X - 2 + dx, d.ground - 24 + dy)
        elif name == 'steam':                           # ふぅ、と湯気（k 0〜2 で、のぼっていく）
            for side in (-1, 1):
                mark(d, PUFF if k == 1 else PUFF_S, tip + side * (9 + 2 * k) - (3 if side < 0 else 0), top + 2 - 3 * k, side < 0, '#8ea4cc')
        elif name == 'spin':                            # 目がまわる星（k 0〜3）
            spin(d, k, tip, top - 4, 12)
        elif name == 'star':                            # 左右の大きな星（k 0, 1 で、またたく）
            for x, y in ((X - 17, 4), (X + 16, 1)) if k == 0 else ((X - 19, 9), (X + 17, 10)):
                star(d, x, top + y)
        elif name == 'drops':                           # とびちる、あせ（k 0〜2）
            drops(d, k, X + 2, top - 1)
        elif name == 'thud':                            # 着地の土けむり（k 0, 1）
            thud(d, k, X)
        elif name == 'stone':                           # 小石（k … 横の位置、あとは高さ）
            d.put(['.gg.', 'gSgg', 'gggg'], k, d.ground - 3 - at[1], TOOL)
        elif name == 'wind':                            # 速くころがるときの、風の線と土けむり（k 0〜3）
            wind(d, k)
        else:
            raise KeyError(name)

    # -- おさんぽ --
    def walk(self, m):
        pose = self.pose

        m.mood('knock', still=True)                     # 中から、コツ。コツコツ → ふるふる → ぴょこん！ → うれしくて、ぴょんぴょん
        m(420, pose)
        for side, rest in ((1, 460), (1, 110), (1, 420), (-1, 110), (-1, 460)):
            m(100, pose, x=side, bump=side, signs=(('knock', side),))
            m(rest, pose)
        for i in range(10):
            m(70, pose, x=(1, -1)[i % 2])
        m(170, pose, wide=2, tall=-2)
        m(60, pose, hop=3, wide=-2, tall=2)
        m(80, pose, hop=6)
        m(150, pose, hop=7, signs=(('light', 0),))
        m(80, pose, hop=6, signs=(('light', 1),))
        m(60, pose, hop=2, wide=-2, tall=2)
        m(120, pose, wide=2, tall=-2, signs=(('thud', 0),))
        for i in range(6):
            m(130, pose, hop=(4, 0)[i % 2], lean=(-2, 0, 2, 0)[i % 4], signs=(('light', i + 2),))
        m(260, pose)

        m.mood('butterfly', still=True)                 # ちょうちょが、てっぺんにとまる → びっくりさせないように、じっと。とくん → とんでいくのを、かたむいて見送る
        m(260, pose)
        for i, at in enumerate(((-27, 3), (-22, -3), (-16, 0), (-10, -4), (-4, -3))):
            m(170, pose, lean=-1 if i > 1 else 0, signs=(('fly', i % 2, *at),))
        for i in range(3):
            m(260, pose, signs=(('perch', i % 2),))
        for i in range(2):
            m(110, pose, wide=2, tall=1, signs=(('perch', 0),))
            m(120, pose, signs=(('perch', 1),))
            m(110, pose, wide=2, tall=1, signs=(('perch', 1), ('love', 0)))
            m(360, pose, signs=(('perch', 0), ('love', 0)))
        for i, at in enumerate(((6, -4), (12, -6), (18, -4), (24, -8))):
            m(180, pose, angle=(0, 5, 10, 15)[i], signs=(('fly', i % 2, *at),))
        m(720, pose, angle=20)
        for angle, ms in ((10, 90), (0, 80), (-10, 120), (0, 80), (5, 110)):
            m(ms, pose, angle=angle)
        for i in range(4):
            m(130, pose, hop=(3, 0)[i % 2], signs=(('light', i),))
        m(260, pose)

        m.mood('beat', still=True)                      # とくん、とくん。胸の音が大きくなって、ハートがうかぶ → うっとり、ゆれる
        m(420, pose)
        for i in range(3):
            sign = ((), (('love', 0),), (('love', 1),))[i]
            m(100, pose, wide=2, tall=1, signs=sign)
            m(120, pose, signs=sign)
            m(100, pose, wide=2, tall=1, signs=sign)
            m(560, pose, signs=sign)
        for i, angle in enumerate((5, 10, 5, 0, -5, -10, -5, 0) * 2):
            m(140, pose, angle=angle, signs=(('love', 2 if i < 8 else 3),) if i < 14 else ())
        m(260, pose)

    # -- 筋トレ（腹筋） --
    def muscle(self, m):
        def pose(*args, **more):
            return self.pose(*args, **{'slide': 1.6, **more})

        def lie(x=0, angle=90, **more):
            """横になっている（ふだんの腹筋と同じところ）"""
            return pose(x=x, angle=angle, **more)

        m.mood('flop', gate=0)                          # ごろん → 起き上がれない。ぷるぷる、ごろん → ぷるぷる、ごろん → じっとして…… → ぴょん！
        m(260, pose)
        for angle, ms in ((20, 90), (50, 80)):
            m(ms, pose, angle=angle)
        m(460, lie)
        for tries in (70, 50):
            m(130, lie, angle=80)
            for i in range(6):
                m(80, lie, i % 2, tries, signs=(('drops', i % 2),))
            m(70, lie, angle=80)
            m(130, lie, 1, 90, signs=(('thud', 0),))
            m(330, lie)
        for i in range(3):
            m(300, lie, signs=(('steam', i),))
        for i in range(8):
            m(70, lie, i % 2)
        m(80, pose, hop=5, angle=50)
        m(80, pose, hop=10, angle=20)
        m(150, pose, hop=12, signs=(('light', 0),))
        m(70, pose, hop=5, wide=-2, tall=2, signs=(('light', 1),))
        m(130, pose, wide=2, tall=-2, signs=(('thud', 0),))
        for i in range(4):
            m(130, pose, hop=(3, 0)[i % 2], signs=(('light', i + 2),))
        m(260, pose)

        m.mood('tired', gate=7)                         # ふう、ふう、と大きく息をして、湯気 → ぶるぶるっ → よしっ、とはねる
        m(260, pose)
        for i in range(3):
            m(260, pose, wide=0, tall=1, signs=(('sweat', 7),))
            for k in range(3):
                m(150, pose, wide=2, tall=-1, signs=(('sweat', 6), ('steam', k)))
        for i in range(8):
            m(70, pose, x=(1, -1)[i % 2], signs=(('drops', i % 3),))
        m(300, pose)
        m(160, pose, wide=2, tall=-2)
        m(70, pose, hop=6, wide=-2, tall=2)
        m(160, pose, hop=9, signs=(('light', 0),))
        m(70, pose, hop=4, signs=(('light', 1),))
        m(120, pose, wide=2, tall=-2, signs=(('thud', 0),))
        m(420, pose, signs=(('light', 2),))

        m.mood('proud', gate=14)                        # できた！ くるっと 1 回転 → ぐんと胸をはって、きらきら → ほめられたつもりで、もじもじ
        m(170, pose, wide=2, tall=-2)
        for i, hop in enumerate((5, 10, 14, 14, 12, 12, 11, 6)):        # 真ん中が、なめらかな山をえがく高さ
            m(75, pose, hop, angle=45 * i, slide=None, signs=(('light', i),))
        m(130, pose, wide=2, tall=-2, signs=(('thud', 0),))
        m(160, pose)
        for i in range(3):
            m(220, pose, angle=-10, tall=0, signs=(('star', 0),))
            m(260, pose, angle=-15, signs=(('star', 1),))
        m(200, pose)
        for i in range(6):
            m(130, pose, lean=(1, -1)[i % 2], signs=(('love', 1),))
        m(300, pose)

    # -- ジャンプトレーニング（長さは 1240 の倍数にそろえる） --
    def training(self, m):
        def pose(*args, **more):
            return self.pose(*args, **{'band': 0, **more})

        m.mood('wobble')                                # 着地で、ぐらっ「！」→ ぐらん、ぐらん、と起き上がりこぼしのように → ぴたっ → ほっとして、小さくはねる
        m(62, pose)
        m(62, pose, band=1)
        for k in range(2, 8):
            m(62, pose, JUMP[k], band=k % 2, signs=(('thud', k - 2),) if k < 4 else ())
        for i, (angle, ms) in enumerate(((20, 80), (35, 170), (20, 80), (-10, 80), (-30, 160), (-10, 80), (10, 80), (25, 150), (10, 80), (-10, 80), (-20, 140), (-5, 90), (10, 150), (-5, 124))):
            m(ms, pose, angle=angle, band=int(angle < 0), signs=(('bang',),) if i < 2 else ())
        m(300, pose)
        m(260, pose, wide=0, tall=1, signs=(('steam', 0),))
        for k in (1, 2):
            m(200, pose, wide=2, tall=-1, signs=(('steam', k),))
        for i in range(4):
            m(124, pose, (3, 0)[i % 2], signs=(('light', i),))
        m(224, pose)

        m.mood('soar')                                  # ぐっとちぢんで、高くとぶ → ふわふわ、ういている（きらきら）→ 羽のように、ひらひら下りる → 得意げ
        m(310, pose, wide=2, tall=-2)
        m(62, pose, 5, wide=-2, tall=2, signs=(('thud', 0),))
        m(62, pose, 10, wide=-2, tall=2, band=1, signs=(('thud', 1),))
        m(62, pose, 13)
        for i in range(16):
            m(124, pose, (13, 14, 14, 13)[i % 4], lean=(0, 1, 2, 1, 0, -1, -2, -1)[i % 8], band=i % 2, signs=(('light', i % 8),))
        for hop, angle, ms in ((12, 5, 186), (11, 10, 186), (8, 5, 155), (5, -5, 155), (3, -10, 155), (1, -5, 155)):
            m(ms, pose, hop, 0, angle, band=int(angle < 0))
        m(124, pose, wide=2, tall=-2, signs=(('thud', 0),))
        for i in range(4):
            m(217, pose, angle=(-10, -15)[i % 2], signs=(('star', i % 2),))
        m(248, pose, angle=-5, band=1)
        m(248, pose)

        m.mood('hum')                                   # ♪ にのって、右へ左へ、ぴょこ、ぴょこ → くるっと 1 回転
        for i in range(8):
            side = (1, -1)[i % 2]
            m(155, pose, 3, angle=5 * side, band=0, signs=(('tune', i % 2),))
            m(155, pose, 0, angle=15 * side, band=1, signs=(('tune', i % 2),))
        m(124, pose, wide=2, tall=-2)
        for i, hop in enumerate((4, 8, 12, 11, 10, 10, 10, 5)):
            m(62, pose, hop, angle=45 * i, slide=None, band=i % 2, signs=(('light', i),))
        m(124, pose, wide=2, tall=-2, signs=(('thud', 0),))
        m(372, pose, 0, signs=(('light', 1),))
        m(124, pose, 0, signs=(('light', 3),))

    # -- ランニング（ころころ、ころがる） --
    def running(self, m):
        X = self.X

        def roll(k, hop=0, x=0, signs=(), turn=None, flat=(), dust=True):
            """ころがる 1 コマ（k は 8 コマで 1 回転）"""
            d = Dots(SCENE)
            self.egg(d, hop, x, angle=45 * (k % 8 if turn is None else turn), slide=None)
            if dust:
                puff(d, k, X - 13)
            self.tip, self.side = X + x + 6, {}         # 回っているあいだは、しるしを動かさない
            for name, *at in signs:
                self.draw(d, d.ground - 25 - min(hop, 8), name, *at)
            d.shade(X + x, 10 - hop // 3)
            return d

        m.mood('bump')                                  # 小石で、ぽーん「！」→ 空中で、くるくる → ぽて、ぽて、と着地 → また、ころころ
        for k in range(5):
            m(70, roll, k, k % 2, signs=(('stone', 58 - 3 * k - k // 3, 0),))
        for i, hop in enumerate((3, 7, 8, 8, 10, 12, 11, 9, 9, 9, 6, 2)):
            m(70, roll, 5 + i, hop, signs=(('stone', 42 - 3 * i - i // 3, (0, 2, 3, 2)[i] if i < 4 else 0),) + ((('bang',),) if 1 <= i <= 7 else ()), dust=False)
        m(130, self.pose, wide=2, tall=-2, signs=(('thud', 0),))
        for i in range(16):
            m(70, self.pose, (3, 5, 3, 0, 3, 5, 3, 0)[i % 8], lean=(1, 1, 1, 0, -1, -1, -1, 0)[i % 8], signs=(('sweat',),))
        for k in range(8):
            m(70, roll, k, k % 2)

        m.mood('dash')                                  # ぐるぐるっと、ものすごい速さで → ぴょーん、と回って → また、ころころ
        for k in range(4):
            m(70, roll, k, k % 2)
        for k in range(28):
            m(70, roll, k % 4, k % 2, 3, signs=(('wind', k % 4),), turn=2 * k % 8, dust=False)
        for i, hop in enumerate((4, 8, 11, 10, 9, 9, 9, 5)):
            m(70, roll, i, hop, 2, signs=(('light', i),), dust=False)
        for k in range(8):
            m(70, roll, k, k % 2)

        m.mood('dizzy', still=True)                     # 回りすぎて、ふらふら。星がくるくる → はっ「！」→ ぶるぶるっ
        for i in range(18):
            m(130, self.pose, angle=(10, 20, 25, 10, -10, -20, -25, -10)[i % 8], signs=(('spin', i % 4),))
        m(260, self.pose)
        m(70, self.pose, hop=4, wide=-2, tall=2, signs=(('bang',),))
        m(130, self.pose, hop=6, signs=(('bang',),))
        m(70, self.pose, hop=3, signs=(('bang',),))
        m(260, self.pose, signs=(('bang',),))
        for i in range(8):
            m(70, self.pose, x=(1, -1)[i % 2])
        m(240, self.pose)

    # -- 読書（本は、目の前にうかんでいる） --
    def reading(self, m):
        def read(hop=0, x=0, angle=0, up=0, signs=(), **more):
            """up … うかんでいる本を、いつもより何マス上げるか"""
            d = Dots(SCENE)
            d.put(CUSHION, self.X - 18, d.ground - 4, TOOL)
            d.ground -= 3
            top = self.egg(d, hop, x, angle=angle, **{'slide': 5, **more})
            book(d, self.X, d.ground - 9 - up)
            d.ground += 3
            for name, *at in signs:
                self.draw(d, top, name, *at)
            d.shade(self.X, 20)
            return d

        m.mood('doze', gate=8, night=3)                 # うとうと、かたむいて → はっ、ともどる → また、かたむいて、ぐうぐう。本も下がる → 「！」ぴょん
        m(420, read)
        for angle, ms in ((5, 420), (10, 520), (0, 260), (5, 360), (10, 420), (15, 520)):
            m(ms, read, angle=angle)
        for i in range(6):
            m(600, read, angle=(20, 25)[i % 2], up=-1 - (i > 0), signs=(('zed', i % 2),))
        m(70, read, 5, wide=-2, tall=2, up=5, signs=(('bang',),))
        m(150, read, 7, up=7, signs=(('bang',),))
        m(70, read, 4, up=6, signs=(('bang',),))
        m(360, read, up=3, signs=(('bang',),))
        for i in range(8):
            m(70, read, x=(1, -1)[i % 2])
        m(420, read, signs=(('sweat',),))
        m(300, read)

        m.mood('laugh', gate=0)                         # ぷぷっ、とふるえて → こらえきれずに、大笑い。本もいっしょにはずむ → ころっ、とかたむいて、ひいひい → ふう
        m(360, read)
        for i in range(8):
            m(70, read, x=(1, -1)[i % 2])
        m(240, read, wide=2, tall=-1)
        for i in range(12):
            m(110, read, (4, 0)[i % 2], angle=(-10, -5, 10, 5)[i % 4], up=(0, 3)[i % 2], signs=(('note', i // 2 % 2),))
        for i in range(8):
            m(90, read, angle=(20, 25)[i % 2], signs=(('drops', i % 3),))
        m(160, read, angle=10)
        for k in range(3):
            m(200, read, wide=2, tall=-1, signs=(('steam', k),))
        m(300, read)

        m.mood('moved', gate=8)                         # じーん、とくん → 本を、ぎゅっとだきよせて、うっとりゆれる。ハートがうかぶ
        m(420, read)
        for i in range(2):
            sign = (('love', 0),) if i else ()
            m(100, read, wide=2, tall=1, signs=sign)
            m(120, read, signs=sign)
            m(100, read, wide=2, tall=1, signs=sign)
            m(480, read, signs=sign)
        for i, angle in enumerate((5, 10, 5, 0, -5, -10, -5, 0) * 2):
            m(160, read, angle=angle, up=3, signs=(('love', 1 + i // 6),))
        m(140, read, up=2)
        m(300, read)

    # -- 勉強（えんぴつは、ひとりでに書く） --
    def study(self, m):
        def desk(hop=0, x=0, angle=0, pen=('write', 12), signs=(), **more):
            """pen … えんぴつ：('write', 書いているところ) ／ (横, 縦, 向き) うかんでいる ／ ('lie', 高さ) ノートに落ちている"""
            d = Dots(SCENE)
            d.ground -= 8
            top = self.egg(d, hop, x, angle=angle, **{'slide': 5, **more})
            d.ground += 8
            self.it.desk(d, 11, pen[1] if pen[0] == 'write' else None)
            if pen[0] == 'lie':
                quill(d, self.X + 3, d.ground - 14 - pen[1], -(pen[1] % 2))
            elif pen[0] != 'write':
                quill(d, self.X + pen[0], d.ground - pen[1], pen[2])
            for name, *at in signs:
                self.draw(d, top, name, *at)
            return d

        m.mood('hmm', gate=24)                          # えんぴつが止まる → かしげて「？」 → えんぴつのおしりで、頭をこりこり → ぽん「！」 → 書きはじめる
        m(300, desk)
        m(260, desk, pen=(13, 19, 1))
        for i in range(4):
            m(260, desk, angle=(10, 15)[i % 2], pen=(17, 20 + i % 2, 1), signs=(('what', i % 2),))
        m(140, desk, pen=(14, 28, 3))
        for i in range(8):
            m(120, desk, angle=-10, pen=(7 + i % 2, 35 - i % 2, 5))
        m(300, desk, angle=-5, pen=(12, 30, 3))
        m(70, desk, 4, wide=-2, tall=2, pen=(16, 27, 2), signs=(('bang',),))
        m(150, desk, 6, pen=(16, 29, 2), signs=(('bang',),))
        m(70, desk, 3, pen=(16, 27, 2), signs=(('bang',),))
        m(420, desk, pen=(15, 24, 2), signs=(('light', 1),))
        m(120, desk, pen=(8, 21, 1))
        m(120, desk, pen=(0, 18, 1))

        m.mood('doze', gate=12, night=3)                # うとうと → えんぴつが、ぽろっ → ぐうぐう → はっ「！」 → あわてて書きはじめる
        m(360, desk)
        m(420, desk, angle=5)
        m(420, desk, angle=10, pen=(11, 16, 1))
        m(240, desk, pen=(11, 18, 1))
        m(380, desk, angle=5, pen=(11, 17, 1))
        m(420, desk, angle=10, pen=(11, 16, 0))
        m(80, desk, angle=15, pen=(8, 17, -1))
        for lift in (0, 1, 0):
            m(80, desk, angle=15, pen=('lie', lift))
        m(420, desk, angle=15, pen=('lie', 0))
        for i in range(6):
            m(600, desk, angle=(20, 25)[i % 2], pen=('lie', 0), signs=(('zed', i % 2),))
        m(70, desk, 4, wide=-2, tall=2, pen=('lie', 3), signs=(('bang',),))
        m(150, desk, 7, pen=('lie', 5), signs=(('bang',),))
        m(70, desk, 3, pen=('lie', 2), signs=(('bang',),))
        m(260, desk, pen=('lie', 0), signs=(('bang',),))
        for i in range(8):
            m(70, desk, x=(1, -1)[i % 2], pen=(12, 20, 1))
        m(340, desk, pen=(4, 18, 1), signs=(('sweat',),))
        m(140, desk, pen=(-2, 17, 1), signs=(('sweat',),))

        m.mood('glad', gate=0)                          # 書けた！ えんぴつが、くるくる → 卵も、ぴょんぴょん → えんぴつが頭の上をとびこえて、ハート
        m(260, desk)
        m(120, desk, pen=(13, 20, 1))
        for i in range(8):
            m(75, desk, (0, 2, 4, 2)[i % 4], pen=(18, 24, 1 - i))
        for i in range(4):
            m(130, desk, (4, 0)[i % 2], lean=(-2, 0, 2, 0)[i], pen=(18, (22, 26)[i % 2], 1), signs=(('light', i),))
        for x, y, way in ((15, 31, 2), (9, 36, 3), (0, 38, 4), (-9, 36, 5), (-15, 30, 6)):
            m(90, desk, pen=(x, y, way))
        for i in range(8):
            m(150, desk, angle=(-5, -10, -5, 0)[i % 4], pen=(-17, 26 + i % 2, 3), signs=(('love', i // 4 * 2),))
        for x, y, way in ((-14, 24, 2), (-9, 20, 1)):
            m(120, desk, pen=(x, y, way))
