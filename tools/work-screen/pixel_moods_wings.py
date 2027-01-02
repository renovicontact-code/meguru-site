"""手がない竜（ワイバーン）の、とちゅうのしぐさ。うでの代わりに、羽と体で気持ちを見せる。道具は持たない"""
import math

import numpy as np

from pixel_echo import DROP, RUN, SCENE, STRIDE, Dots, drops, line, pencil_row, puff, stand, star, thud
from pixel_mood_parts import HIDDEN, MARK, PETAL, PUFF, PUFF_S, SWEAT, TUNE, WING, Story, bubble, mark, wearing

WAVE = ((0, 0, 0), (7, 4, 0)), ((0, 0, 0), (3, 4, 1))           # 右の羽だけを、ふる（2 コマ）
FLAP = ((6, 4, 0), (6, 4, 0)), ((1, 4, 1), (1, 4, 1))           # 両方の羽を大きく広げて、はばたく（2 コマ）
FAN = (0, 7, -1), (1, 8, 3)                                     # 右の羽を顔の前に出して、あおぐ（2 コマ）
# しるしを置いてよいところ（いちばん上の段, 右はしの列）。セリフが、スマホのたて画面では頭の上、横長の画面では右どなりに出るので、そのうしろにかくれないように
VIEW = {scene: (HIDDEN[scene], right) for scene, right in {'walk': 54, 'muscle': 57, 'training': 54, 'running': 54, 'reading': 54, 'study': 59}.items()}


def pencil(d, x, y, dy=0, thick=False):
    """横向きのえんぴつ（11 マス）。(x, y) は真ん中、dy … 左のはしを上げるマス（- なら、右のはし）、thick … 机の上では、よく見えるように 2 マスの太さ"""
    path = line(x - 5, y - dy, x + 5, y + dy)
    body = dict(zip(path, pencil_row(11, 2)))
    if thick:
        body = {(i, j + 1): '#5a4a6a' if k == 0 else '#d9608c' if k > 8 else '#e8a33a' for k, (i, j) in enumerate(path)} | body
    rim = {(i + a, j + b): '#33243f' for i, j in body for a, b in ((0, 1), (-1, 0), (1, 0))}
    d.cells(rim | body, None)


def wind(d, k):
    """速く走るときの、風の線と、大きな土けむり（k 0〜3）"""
    for i, (x, y, size) in enumerate(((3, 11, 7), (2, 21, 8), (3, 35, 6))):
        x += (6 - k * 2 + i * 3) % 8
        d.cells({(x + n, y): '#ffffff' for n in range(size) if not d.a[y, x + n, 3]}, None)
    for x, y, size in ((13, 41, 3), (8, 40, 2), (4, 41, 1)):
        d.cells({(x - k + i, y - j): '#ffffff' for i in range(size) for j in range(size)}, None)


def spin(d, k, x, y, wide):
    """目がまわって、頭の上を回る 3 つの星（k 0〜3）。wide … 輪の半径"""
    for i in range(3):
        a = math.tau * (k / 4 + i) / 3
        star(d, round(x + wide * math.cos(a)), round(y + 4 * math.sin(a)), math.sin(a) > -.6)


def tip(d, head, x, eye, chin, hair, n):
    """頭だけの絵 head を、n マス（+ が右）かたむけて、d に重ねる。目と口の形がくずれないように、目と口の間・まゆの上・髪の上だけで、1 マスずつずらす"""
    size, side = abs(n), 1 if n > 0 else -1
    fall = np.zeros_like(head)
    for i in range(d.w):
        out = i - x if side > 0 else x - 1 - i                  # かたむく側への遠さ
        down = (size > 1 and out > 1) + (size > 2 and out > 7) - (size > 3 and out < -2)
        fall[:, i] = np.roll(head[:, i], down, 0)
    for j in range(d.h):
        go = (0, 0, 0, 0, 0) if j > chin else (0, 0, 1, 1, 2) if j >= eye - 3 else (0, 1, 1, 2, 3) if j > hair else (0, 1, 2, 3, 4)
        row = np.roll(fall[j], side * go[size], 0)
        on = row[:, 3] > 0
        d.a[j][on] = row[on]


class Wings(Story):
    def __init__(self, it):
        super().__init__(it)
        me, self.back = self.me, getattr(it.me, 'back', None)
        self.rise = getattr(me, 'rise', 0)
        # 羽の絵（2 コマ）と、つける場所。bare … 羽だけを外して描くときに変えるもの
        self.wing, self.root = next(((rows, (x, y)) for rows, x, y, kind in self.back if kind == 'w')) if self.back else (me.wing, (-21, -5))
        self.bare = {'back': tuple(item for item in self.back if item[3] != 'w')} if self.back else {'wing': [['.'], ['.']]}

    def figure(self, d, t=0, up=0, x=0, tilt=0, wings=None, front=None, look=False, eye='open', **more):
        """相棒を描く。up … 羽の高さ、tilt … 首をかしげる（-4〜4。+ が右）、x … 横のずれ
        wings … 左右の羽を別々に動かすとき：(高さ, 外へ広げるマス, コマ) を 2 つ（None なら描かない）、front … 右の羽を顔の前に出す：(コマ, 横, 縦)。縦は目の高さから"""
        me, at, body = self.me, self.X + x, []
        change = {'wing_up': up}
        if front and not wings:
            wings = (up, 0, t % 2), None
        if wings:
            plain = me.behind

            def behind(dd, px, top, k, look):
                def tail():
                    with wearing(me, **self.bare):
                        plain(dd, px, top, k, look)
                if look and not self.back:
                    tail()
                for side, one in zip((-1, 1), wings):
                    if one and not (look and side > 0):
                        rows, go = self.wing[one[2]], self.root[0] - one[1]
                        dd.put(rows, px + go if side < 0 else px - go - max(map(len, rows)), top + self.root[1] - one[0], me, flip=side > 0)
                if not look or self.back:
                    tail()
            change['behind'] = behind
        if tilt:
            hat = me.hat

            def split(dd, *place):          # 頭から先は、別の紙に描く
                body.append(dd.a)
                dd.a = np.zeros_like(dd.a)
                hat(dd, *place)
            change['hat'] = split
        with wearing(me, **change):
            top = stand(d, me, at, t, look, eye=eye, **more)
        if tilt:
            head, d.a = d.a, body[0]
            tip(d, head, at, top + me.eye_y, top + me.mouth[1] + 2, top + self.rise, tilt)
        if front:
            d.put(self.wing[front[0]], at + front[1], top + me.eye_y + front[2], me)
        return top

    def pose(self, eye='open', mouth='smile', hop=0, gaze=(0, 0), blush=0, signs=(), shade=12, **more):
        """1 コマ。signs … しるし・小物（名前, 番号 …）の列"""
        d = Dots(SCENE)
        with wearing(self.me, gaze=gaze, blush=blush):
            top = self.figure(d, hop=hop, eye=eye, mouth=mouth, **more)
        self.signs(d, top, signs, **more)
        d.shade(self.X, shade - hop // 2)
        return d

    def signs(self, d, top, signs, x=0, tilt=0, **more):
        """しるし・小物を、相棒の横のずれに合わせて描く。首をかしげたときは、角にかくれないように、その分だけ右へ"""
        self.X, self.lean = self.X + x, tilt
        for name, *at in signs:
            self.draw(d, top, name, *at)
        self.X -= x

    def over(self, n, eye='wide', mouth='o', hop=0, signs=(), **more):
        """ころん、と回っている 1 コマ。n … 90 度ずつの向き"""
        s, d = Dots(SCENE), Dots(SCENE)
        self.figure(s, eye=eye, mouth=mouth, **more)
        on = (s.a[..., :3] == (51, 36, 63)).all(2)          # ふちどりの色で、大きさをはかる
        (top, low), (left, right) = ((np.where(on.any(k))[0][0], np.where(on.any(k))[0][-1] + 1) for k in (1, 0))
        cut = np.rot90(s.a[top:low, left:right], -n)
        h, w = cut.shape[:2]
        y, x = d.ground - hop + 1 - h, self.X - w // 2
        d.a[y:y + h, x:x + w] = cut
        self.signs(d, y, signs)
        d.shade(self.X, 13 - hop // 2)
        return d

    def sign(self, d, top, rows, dx=0, dy=0, flip=False, left=False):
        """しるし（left … 頭の左上に）。角とくっつかないように、少しはなす。セリフにかくれるときは、相棒に重ならない、いちばん近い空きへ"""
        (sky, right), wide, high = self.view, max(map(len, rows)), len(rows)
        x, y = self.side - 10 + dx + max(0, -self.lean if left else self.lean) + (0 if rows is SWEAT else 2), top + self.up + dy
        far, on = right - self.X - wide, d.a[..., 3] > 0            # x と far は、体の真ん中からの遠さ

        def col(i):
            return self.X - i - wide if left else self.X + i
        if y - high < sky or x > far:
            _, x, y = min((math.hypot(i - x, j - y) + 2 * on[j - high:j + 2, col(i) - 1:col(i) + wide + 1].sum() + 1.2 * max(0, i - far), i, j) for i in range(x - 8, 59 - self.X - wide) for j in range(sky + high, sky + high + 16))
        mark(d, rows, col(x), y, flip)

    def draw(self, d, top, name, *at):
        X, me = self.X, self.me
        nx, ny, k = X, top + me.mouth[1] - 1, at[0] if at else 0
        if name == 'perch':                             # 頭のてっぺん（角と角の間）にとまった、ちょうちょ（k … 羽の向き、あとは、うく高さ）
            mark(d, WING[k], X - 2, top + self.rise - 3 - at[1])
        elif name == 'petal':                           # 花びら（k 0 右上から → 目と目の間を通って → 5 鼻の上。目にかからないように、鼻の上では、横のふちを描かない）
            dx, dy = ((16, -14), (13, -10), (14, -6), (9, -9), (3, -7), (1, 0))[k]
            mark(d, PETAL, nx + dx, ny + dy, edge=MARK['#'] if k < 5 else None)
            if k == 5:
                d.cells({(nx + i, ny + j): MARK['#'] for i, j in ((2, -3), (3, -3), (1, 1), (2, 1))}, None)
        elif name == 'bubble':                          # 鼻ちょうちん（目にかからないように、少し右下へ）
            bubble(d, nx + 1, ny + min(k, 3) - 1, k)
        elif name == 'huff':                            # ふぅ、と息（k 0〜2 で、はなれていく）
            mark(d, PUFF if k == 1 else PUFF_S, nx + (4, 7, 13)[k], ny + (4, 5, 3)[k], edge='#8ea4cc')
        elif name == 'spin':                            # 目がまわって、頭のまわりを回る星（k 0〜3）
            spin(d, k, X, np.where(d.a[:, X - 16:X + 16, 3].any(1))[0][0] - 2, 17)
        elif name == 'drops':                           # とびちる、あせ（k 0〜2）
            drops(d, k, X, top + me.eye_y - 6)
        elif name == 'spray':                           # ぶるぶるっと、ふりはらった水のつぶ（k 0 近く → 1 遠く）
            for side in (-1, 1):
                for x, y in ((15, -3), (20, 3), (21, 10)):
                    d.put(DROP, X + side * (x + 4 * k) - (side < 0), top + self.rise + y - 2 * k, MARK, flip=side < 0)
        elif name == 'tune':                            # ステージの ♪（右 1・左 -1、あとの番号で、ゆれる）
            self.sign(d, top, TUNE, at[1], -at[1], left=k < 0)
        elif name == 'stars':                           # 左右の星
            star(d, X - 25, top + k)
            star(d, X + 24, top + k)
        elif name == 'thud':                            # 着地の土けむり（k 0, 1）
            thud(d, k, X)
        elif name == 'wind':                            # 速く走るときの、風の線と、大きな土けむり（k 0〜3）
            wind(d, k)
        else:
            super().draw(d, top, name, *at)

    # -- おさんぽ（手がある相棒の pixel_moods_hands.py と同じお話を、羽で） --
    def walk(self, m):
        self.view = VIEW['walk']

        def pose(*face, look=True, **more):
            return self.pose(*face, **{'look': look, 'feet': ((-4, 0), (1, 0)), **more})

        m.mood('sneeze', still=True)                    # 花びらが鼻の上に → は、は… → くしゅん（羽が、ぶわっ）→ てへ
        m(240, pose)
        for i in range(5):
            m(170, pose, gaze=(1, -1 if i < 3 else 0), signs=(('petal', i),))
        m(460, pose, 'dot', 'flat', signs=(('petal', 5),))
        m(300, pose, 'doze', 'o', nod=-1, up=1, signs=(('petal', 5),))
        m(200, pose, 'doze', 'flat', signs=(('petal', 5),))
        m(480, pose, 'shut', 'yawn', nod=-2, up=3, signs=(('petal', 5),))
        m(110, pose, 'grit', 'wave', nod=3, low=1, wings=((7, 4, 0), None), signs=(('blow', 0),))
        m(110, pose, 'grit', 'wave', nod=3, low=1, t=1, wings=((5, 5, 1), None), signs=(('blow', 1),))
        m(280, pose, 'grit', 'flat', nod=2, up=2, signs=(('blow', 2),))
        m(560, pose, 'dot', 'flat', look=False)
        m(160, pose, 'shut', 'flat', look=False)
        for i in range(4):
            m(280, pose, 'happy', 'tongue', look=False, blush=1, t=1 - i % 2, tilt=1, signs=(('sweat',),))
        m(240, pose)

        m.mood('butterfly', still=True)                 # ちょうちょが、角と角の間にとまる → きらきら → いっしょに、ぱたぱた → 羽をふって見送る
        m(240, pose)
        for i, at in enumerate(((-26, -10), (-22, -15), (-17, -13), (-12, -18), (-6, -18))):
            m(170, pose, 'open' if i else 'wide', look=False, gaze=(-1, -1), signs=(('fly', i % 2, *at),))
        for i in range(2):
            m(200, pose, 'wide', 'o', look=False, gaze=(0, -1), signs=(('perch', i, 0),))
        for i in range(4):
            m(230, pose, 'spark', 'open', look=False, t=i // 2 % 2, blush=1, signs=(('perch', i % 2, 0),))
        for i in range(8):
            m(150, pose, 'happy', 'open', look=False, t=i % 2, hop=(2, 0)[i % 2], blush=1, wings=FLAP[1 - i % 2], signs=(('perch', i % 2, 1),))
        for i, at in enumerate(((5, -18), (11, -17), (18, -18), (24, -22))):
            m(170, pose, 'open', 'open', look=False, gaze=(1, -1), signs=(('fly', i % 2, *at),))
        for i in range(4):
            m(190, pose, 'happy', 'open', look=False, hop=i % 2, wings=WAVE[i % 2])
        m(240, pose)

        m.mood('hello', still=True)                     # あっ、と気づいて、こちらに羽をふる → ウインク
        m(260, pose)
        m(420, pose, 'wide', 'o', look=False, hop=1, up=2, signs=(('bang',),))
        for i in range(8):
            m(170, pose, 'happy', 'open', look=False, hop=i % 2, wings=WAVE[i % 2])
        for i in range(4):
            m(210, pose, ('open', 'happy'), 'open', look=False, blush=1, tilt=2, wings=((1, 2, 0), (5 - 2 * (i % 2), 4, i % 2)), signs=(('love', 2),))
        m(240, pose)

        def pace(k, eye='open', mouth='smile', turn=False, blush=0, up=0):
            """歩く 1 コマ（足は、ふだんの歩きと同じ。k は 0〜3 で 2 歩）。turn … 顔だけこちらへ"""
            with wearing(self.me, blush=blush, wing_up=up, side=0 if turn else self.me.side):
                return self.it.pace(Dots(SCENE), self.X, k * 2, eye, mouth)

        m.mood('peek', small=True)                      # 歩きながら、ちらっとこちらを見て、ほほえむ（ふだんの歩きの 3 まわり分）
        m(240, pace, 0)
        for i in range(1, 11):
            m(240, pace, i % 4, *(('open', 'smile') if i < 3 else ('happy', 'open')), True, blush=int(i > 2), up=2 * (i % 2) * (i > 2))
        m(240, pace, 3)

    # -- 筋トレ（スクワット） --
    def muscle(self, m):
        self.view = VIEW['muscle']

        def pose(*face, low=-3, **more):
            return self.pose(*face, **{'low': low, 'feet': ((-8, 0), (5, 0)), 'shade': 14, **more})

        m.mood('tired', gate=0)                         # はぁ、はぁ… → ふぅ → 羽で、ぱたぱたあおぐ → すっきり → よしっ
        m(200, pose, 'open', 'flat', low=-1)
        for i in range(4):
            m(230, pose, 'doze', 'pant', low=i % 2, up=-(i % 2), t=i % 2, signs=(('sweat',),))
        for i in range(3):
            m(200, pose, 'shut', 'o', low=1, up=-1, nod=1, signs=(('sweat',), ('huff', i)))
        m(420, pose, 'open', 'flat', low=0, gaze=(1, 1), front=FAN[1])
        for i in range(12):
            m(110, pose, 'happy', 'open', low=0, t=i % 2, front=FAN[i % 2])
        m(480, pose, 'spark', 'smile', low=-2, up=1, signs=(('stars', 2),))
        m(150, pose, 'grit', 'cat', low=2, up=0, knees=2)
        m(240, pose, 'happy', 'open', hop=2, t=1, up=5)
        m(420, pose, 'happy', 'open', up=2)
        m(220, pose, 'shut')

        m.mood('wobble', gate=10)                       # ふかくしゃがんで、ぷるぷる → ぐらっ → しりもち → きょとん → てへっ
        m(260, pose, 'grit', 'grit', low=4, knees=3, up=4, signs=(('drops', 0),))
        for i in range(8):
            m(80, pose, 'grit', 'grit', low=4, knees=3, up=3 + i % 2, t=i % 2, x=i % 2, signs=(('drops', 1 + i % 2),))
        m(150, pose, 'wide', 'o', low=3, knees=2, tilt=-2, x=-1, wings=((1, 3, 1), (7, 3, 0)))
        m(150, pose, 'wide', 'o', low=2, knees=1, tilt=3, x=1, wings=((7, 3, 0), (1, 3, 1)))
        m(90, pose, 'wide', 'o', low=1, sit=True, hop=3, tilt=2, wings=FLAP[0])
        m(110, pose, 'grit', 'wave', low=3, sit=True, t=1, wings=FLAP[1], signs=(('thud', 0),))
        m(260, pose, 'grit', 'wave', low=2, sit=True, up=-1, signs=(('thud', 1),))
        m(560, pose, 'dot', 'flat', low=2, sit=True, up=-1)
        m(380, pose, 'open', 'flat', low=2, sit=True, up=-1, tilt=-2, gaze=(-1, 0), signs=(('what', 0),))
        m(380, pose, 'open', 'flat', low=2, sit=True, up=-1, tilt=2, gaze=(1, 0), signs=(('what', 1),))
        for i in range(4):
            m(250, pose, 'happy', 'tongue', low=2, sit=True, t=i % 2, blush=2, tilt=1, signs=(('sweat',),))
        m(140, pose, 'open', 'smile', low=0, up=2)
        m(90, pose, 'open', 'flat', low=-1, up=1)
        m(90, pose, 'open', 'flat', low=1, up=2, knees=1)

        m.mood('proud', gate=14)                        # できた！ → 羽をぐんと広げて、えっへん → 片目で、ちらっ → ほめられたつもりで、てれる
        m(240, pose, 'happy', 'open', up=2)
        for i in range(4):
            m(200, pose, 'shut', 'cat', nod=-1, t=i % 2, wings=(((4, 5, 0),) * 2, ((5, 5, 1),) * 2)[i % 2], signs=(('stars', 0),) if i < 2 else ())
        m(360, pose, ('shut', 'open'), 'cat', nod=-1, wings=((4, 5, 0),) * 2)
        m(420, pose, 'shut', 'cat', nod=-1, wings=((4, 5, 0),) * 2)
        m(620, pose, ('shut', 'open'), 'cat', nod=-1, wings=((4, 5, 0),) * 2)
        m(160, pose, 'wide', 'flat', up=1)
        for i in range(6):
            m(170, pose, 'happy', 'wave', low=-2, blush=2, tilt=(-1, 1)[i // 2 % 2], t=i % 2, up=-1)
        m(300, pose, 'happy', 'open', up=2)

        m.mood('peek', gate=0, small=True)              # ちらっとこちらを見て、首をかしげて、にっこり
        m(420, pose)
        m(120, pose, 'shut')
        m(260, pose, tilt=2)
        for i in range(4):
            m(230, pose, 'happy', 'open', tilt=2, up=2, t=i % 2, blush=1)
        m(200, pose)

    # -- ジャンプトレーニング（1 回 620 ミリ秒。長さは 1240 の倍数にそろえる） --
    def training(self, m):
        self.view = VIEW['training']

        def pose(*face, low=0, **more):
            return self.pose(*face, **{'low': low, 'feet': ((-5, 0), (2, 0)), 'knees': max(0, low - 1), 'band': more.get('t', 0), **more})

        def over(*a, **more):
            return self.over(*a, band=0, **more)

        def leap(eye='open', top='happy', mouth='open'):
            """とんで、着地の前まで（500 ミリ秒）。top … いちばん高いところの目"""
            m(62, pose, eye, 'flat', low=3)
            m(62, pose, eye, 'open', low=-2, hop=3, up=3, signs=(('thud', 0),))
            m(62, pose, eye, 'open', low=-1, hop=7, up=3, t=1, signs=(('thud', 1),))
            m(190, pose, top, mouth, low=-1, hop=9, up=5)
            m(62, pose, top, mouth, low=-1, hop=7, up=4, t=1)
            m(62, pose, top, mouth, low=-1, hop=4)

        m.mood('tumble')                                # 着地で、つるっ → ころん、と 1 回転 → 目がまわる → ぶるぶるっ → てれる
        leap(top='open')
        m(120, pose, 'wide', 'o', low=2, tilt=3, x=2, wings=((7, 3, 0), (1, 3, 1)), signs=(('thud', 0),))
        m(90, over, 1, 'wide', 'o', hop=3, wings=(None, None))
        m(260, over, 2, 'wide', 'o', wings=((1, 0, 0), (1, 0, 0)))
        m(90, over, 3, 'grit', 'o', hop=2, wings=(None, None))
        m(180, pose, 'grit', 'wave', low=3, sit=True, t=1, wings=FLAP[1], signs=(('thud', 0),))
        for i in range(12):
            m(155, pose, f'swirl{i % 4}', 'wave', low=2, sit=True, up=-1, tilt=(-2, -1, 2, 1)[i % 4], signs=(('spin', i % 4),))
        for i in range(4):
            m(80, pose, 'grit', 'flat', low=2, sit=True, t=i % 2, tilt=(-2, 2)[i % 2], up=i % 2)
        m(300, pose, 'dot', 'flat', low=2, sit=True, up=-1)
        for i in range(4):
            m(230, pose, 'happy', 'tongue', low=2, sit=True, t=i % 2, blush=2, tilt=1, signs=(('sweat',),))
        m(196, pose, 'open', 'smile', low=1, up=2)
        m(124, pose, 'open', 'flat', low=3)

        m.mood('soar')                                  # ぐっとしゃがんで、高くとぶ → 羽をぱたぱた、空中で止まれた！ → きらきら → ふわふわ下りて、得意げ
        m(310, pose, 'grit', 'flat', low=4)
        m(62, pose, 'open', 'open', low=-2, hop=4, up=3, signs=(('thud', 0),))
        m(62, pose, 'open', 'open', low=-1, hop=8, up=4, t=1, signs=(('thud', 1),))
        m(186, pose, 'wide', 'o', hop=10, wings=FLAP[0])
        for i in range(10):
            m(124, pose, 'wide', 'o', hop=(9, 10)[i % 2], t=i % 2, wings=FLAP[1 - i % 2], gaze=(0, 1))
        for i in range(10):
            m(124, pose, 'spark', 'open', hop=(9, 10)[i % 2], t=i % 2, blush=1, wings=FLAP[1 - i % 2], feet=((-5, i % 2), (2, 1 - i % 2)), signs=(('stars', -3),) if i % 4 < 2 else ())
        for i, hop in enumerate((9, 10, 8, 7, 6, 4, 3, 2, 1, 0)):
            m(124, pose, 'happy', 'open', hop=hop, t=i % 2, blush=1, wings=FLAP[1 - i % 2])
        m(124, pose, 'shut', 'cat', low=2, t=1, up=1)
        m(372, pose, 'shut', 'cat', low=-1, wings=((4, 5, 0),) * 2, nod=-1)
        m(124, pose, 'open', 'flat', low=3)

        m.mood('hum')                                   # 目をとじて、♪ にのって左へ → にっこり、歌いながら右へ → ウインク
        for i in range(8):
            side, hum = (-1, 1)[i % 2], (('shut', 'smile'), ('happy', 'open'))[i % 2]
            wings = ((6, 3, 0), (0, 0, 1)) if side < 0 else ((0, 0, 1), (6, 3, 0))
            m(155, pose, *hum, hop=2, tilt=side, wings=wings, signs=(('tune', -side, 0),))
            m(155, pose, *hum, low=1, t=1, tilt=2 * side, x=side, wings=wings, signs=(('tune', -side, 0),))
        m(186, pose, 'happy', 'open', hop=3, t=1, blush=1, wings=FLAP[0], signs=(('tune', 1, 0),))
        for i in range(6):
            m(155, pose, ('open', 'happy'), 'open', low=i % 2, blush=1, tilt=2, wings=((1, 2, i % 2), (5, 4, i % 2)), signs=(('tune', 1, 1),))
        m(124, pose, 'open', 'flat', low=3)

        m.mood('peek', small=True)                      # とびながら、こちらに、にっこり → ウインク
        for top in ('happy', ('open', 'happy')):
            leap(top=top)
            m(120, pose, 'open', 'smile', low=2, t=1, signs=(('thud', 0),))

    # -- ランニング（足は止めない） --
    def running(self, m):
        self.view = VIEW['running']

        def run(k, eye='open', mouth='open', fly=0, dust=True, signs=(), **more):
            """走る 1 コマ（k は 4 コマで 2 歩）。fly … いつもより高くうく高さ"""
            d, hop = Dots(SCENE), RUN[k] + fly
            with wearing(self.me, gaze=more.pop('gaze', (0, 0)), blush=more.pop('blush', 0)):
                top = self.figure(d, **{'t': k // 2, 'look': True, 'hop': hop, 'feet': STRIDE[k], 'eye': eye, 'mouth': mouth, 'band': k % 2, **more})
            if dust:
                puff(d, k if fly else k + 4, self.X - 13)
            self.signs(d, top, signs, **more)
            d.shade(self.X, 13 - hop)
            return d

        m.mood('shake')                                 # へとへと（舌）→ ぶるぶるっと体をふって、あせをとばす → すっきり、さわやか
        for k in range(8):
            m(70, run, k % 4, 'doze', 'pant', signs=(('sweat',),))
        for k in range(8):
            m(70, run, k % 4, 'doze', 'pant', nod=1, up=-1, signs=(('sweat',),))
        for k in range(12):
            m(70, run, k % 4, 'grit', 'wave', look=False, tilt=(-2, 2)[k % 2], up=(0, 3)[k % 2], signs=(('spray', k % 4 // 2),))
        for k in range(12):
            m(70, run, k % 4, 'spark', 'open', up=2, blush=1, signs=(('stars', 0),) if k % 4 < 2 else ())
        for k in range(8):
            m(70, run, k % 4, 'happy', 'open', blush=1)

        m.mood('trip')                                  # つまずいて「！」→ 羽をばたばた、とんとんと持ちなおす → 目がまわる → てれる
        m(70, run, 0, 'wide', 'o', tilt=3, x=2, signs=(('bang',),))
        m(140, run, 1, 'wide', 'o', tilt=3, x=3, wings=((7, 4, 0), None), signs=(('bang',),))
        for k in range(2, 12):
            m(70, run, k % 4, 'wide', 'o', look=False, tilt=(3, 2, -2, -3)[k % 4], x=(2, 1, 0, 1)[k % 4], wings=FLAP[k % 2], fly=(1, 0)[k % 2])
        for k in range(16):
            m(70, run, k % 4, f'swirl{k % 4}', 'wave', look=False, tilt=(-1, -1, 1, 1)[k % 4])
        for k in range(16):
            m(70, run, k % 4, 'happy', 'tongue', look=False, blush=2, signs=(('sweat',),))

        m.mood('dash')                                  # きらきらの目で、羽を広げて、ぐん、と速く。足が地面からはなれて → にっこり
        for k in range(8):
            m(70, run, k % 4, 'spark', 'cat', tilt=1, up=1, x=k // 4)
        for k in range(28):
            m(70, run, k % 4, 'spark', 'open', fly=(3, 2, 1, 2)[k % 4], tilt=1, x=3, wings=(FLAP[k % 4 // 2][0], None), signs=(('wind', k % 4),))
        for k in range(12):
            m(70, run, k % 4, 'happy', 'open', look=False, fly=1, blush=1, x=1, wings=FLAP[k % 4 // 2])

        m.mood('peek', small=True)                      # 走りながら、こちらを見て、羽をふる
        for k in range(4):
            m(70, run, k % 4, 'open', 'smile', look=False)
        for k in range(24):
            m(70, run, k % 4, 'happy', 'open', look=False, blush=1, wings=WAVE[k % 4 // 2])
        for k in range(4):
            m(70, run, k % 4, 'happy', 'open', blush=1)

    # -- 読書（本は、書見台の上） --
    def reading(self, m):
        self.view = VIEW['reading']

        def read(eye='down', mouth='smile', rise=0, hop=0, t=0, up=0, gaze=(0, 0), blush=0, signs=(), **more):
            """読んでいる 1 コマ。rise … 本のかげから、顔を上げるマス（3 で、口まで見える）"""
            with wearing(self.me, gaze=gaze, blush=blush):
                return self.it.read(t, eye, None, -max(0, rise - 2), mouth, hop, up=up, draw=lambda d, *a, **k: self.figure(d, *a, **k, low=-min(2, rise), **more), extra=lambda d, top: self.signs(d, top, signs, **more))

        m.mood('doze', gate=8, night=3)                 # うとうと → 鼻ちょうちんがはじけて、羽がばさっ、と目がさめる → きょろきょろ → てへ
        m(90, read, 'down', 'smile', 1)                 # 本のかげから、顔を上げる（終わりは、下げる）とちゅう
        m(260, read, 'open', 'flat', 3)
        m(520, read, 'doze', 'flat', 3)
        m(460, read, 'shut', 'flat', 2, up=-1)
        m(180, read, 'doze', 'flat', 3)
        m(420, read, 'doze', 'flat', 3, tilt=1)
        m(460, read, 'shut', 'flat', 2, up=-1, tilt=1)
        for r, ms in ((1, 240), (2, 280), (3, 420), (4, 600), (3, 460), (4, 600), (3, 460), (4, 760)):
            big = r == 4
            m(ms, read, 'shut', 'flat', 1 if big else 2, 0, int(big), up=-1, tilt=2, signs=(('bubble', r), ('zed', big)))
        m(110, read, 'wide', 'o', 3, 2, wings=((4, 4, 0),) * 2, signs=(('bubble', 0), ('bang',)))
        m(480, read, 'wide', 'o', 3, up=3, signs=(('bang',),))
        m(260, read, 'wide', 'flat', 3, gaze=(-1, 0), tilt=-1)
        m(300, read, 'wide', 'flat', 3, gaze=(1, 0), tilt=1)
        for i in range(4):
            m(280, read, 'happy', 'tongue', 3, 0, 1 - i % 2, blush=2, tilt=1, signs=(('sweat',),))
        m(90, read, 'down', 'smile', 1)
        m(260, read)

        m.mood('laugh', gate=0)                         # くすっ → がまん → 大笑い（羽をばたばた）→ 羽の先で、なみだをふく
        m(300, read, 'wide', 'smile', 1)
        m(420, read, 'wide', 'flat', 3)
        for i in range(6):
            m(100, read, 'grit', 'cat', 3, 0, i % 2, blush=1, up=i % 2)
        for i in range(10):
            m(120, read, 'happy', 'laugh', 3, 1 - i % 2, i % 2, blush=1, tilt=(1, -1)[i % 2], wings=FLAP[i % 2], signs=(('drip', i % 4 // 2),))
        for i in range(4):
            m(200, read, 'happy', 'smile', 3, blush=1, front=(0, 3 + i % 2, 1))
        for i in range(4):
            m(230, read, 'happy', 'open', 3, 0, i % 2, blush=1, tilt=2, up=2, signs=(('note', i % 2),))
        m(90, read, 'down', 'smile', 1)
        m(240, read)

        m.mood('moved', gate=8)                         # じーん → ほろり → 羽の先でぬぐって、にっこり。ハートがうかぶ
        m(90, read, 'down', 'smile', 1)
        m(360, read, 'open', 'flat', 2)
        m(560, read, 'tear', 'flat', 3)
        for i in range(5):
            m(220, read, 'tear', 'wave', 3, 0, i % 2, signs=(('drip', i % 3),))
        for i in range(6):
            m(170, read, 'shut', 'wave', 3, front=(0, 3 + i % 2, i % 2))
        m(300, read, 'open', 'smile', 3, blush=1)
        for i in range(4):
            m(280, read, 'happy', 'open', 3, 0, i // 2, blush=1, tilt=-(i // 2), signs=(('love', i),))
        m(90, read, 'down', 'smile', 1)
        m(240, read)

        m.mood('peek', gate=0, small=True)              # 本のかげから、ちらっとこちらを見て、ほほえむ
        m(420, read, 'open', 'smile', 1)
        m(120, read, 'shut', 'smile', 2)
        m(320, read, 'open', 'smile', 3, tilt=2)
        for i in range(4):
            m(230, read, 'happy', 'open', 3, 0, i % 2, blush=1, tilt=2)
        m(90, read, 'down', 'smile', 1)
        m(200, read)

    # -- 勉強（えんぴつは、口にくわえて書く） --
    def study(self, m):
        me, X, self.view = self.me, self.X, VIEW['study']

        def desk(eye='open', mouth='flat', pen='bite', k=11, x=0, nod=0, hop=0, t=0, up=0, gaze=(0, 0), blush=0, signs=(), **more):
            """机の前の 1 コマ。pen … えんぴつ：write 書いている ／ bite 横向きにくわえている ／ left・right 左・右のはしを上げて ／ 数 ノートの上（0）から、ういている高さ ／ None 出さない"""
            def over(d, top):
                if pen in ('bite', 'left', 'right'):
                    pencil(d, X + x, top + me.mouth[1], {'left': 1, 'right': -1}.get(pen, 0))
                elif pen is not None and pen != 'write':
                    pencil(d, X - 1, d.ground - 14 - pen, pen % 2, True)
                self.signs(d, top, signs, x=x, **more)
            with wearing(me, gaze=gaze, blush=blush):
                return self.it.write(k, eye, mouth, nod, 0, hop, t, pen == 'write', up, x, lambda d, *a, **b: self.figure(d, *a, **b, **more), over)

        m.mood('hmm', gate=24)                          # えんぴつが止まる → 横にくわえて、もぐもぐ「？」 → 羽を あごに当てて、うーん → ぽん、と思いついて、書きはじめる
        m(240, desk, 'down', pen='write')
        m(460, desk, pen='write')
        for i in range(4):
            m(230, desk, pen=('left', 'bite')[i % 2], tilt=2, gaze=(1, -1), signs=(('what', 0),))
        for i in range(4):
            m(230, desk, pen=('right', 'bite')[i % 2], tilt=-2, gaze=(-1, -1), signs=(('what', 1),))
        for i in range(4):
            m(260, desk, 'shut', pen='bite', nod=i % 2, front=(0, 3, 4))
        m(160, desk, 'wide', 'flat', 'left', hop=1, up=4, signs=(('bang',),))
        for i in range(4):
            m(190, desk, 'spark', pen='bite', t=i % 2, up=3, blush=1)
        m(160, desk, 'happy', pen='bite', x=-2, blush=1)

        m.mood('yawn', gate=12, night=3)                # 大あくびで、くわえたえんぴつが、ぽろっ → 気づかずに書くまね → あれ？「！」 → あわててくわえて、てれる
        m(300, desk, 'doze', pen='write')
        m(460, desk, 'shut', pen='write', nod=1)
        m(200, desk, 'doze', pen='bite')
        m(90, desk, 'shut', 'o', 6)
        m(80, desk, 'shut', 'yawn', 3, nod=-1, up=2)
        m(80, desk, 'shut', 'gape', 0, nod=-1, up=3)
        m(80, desk, 'shut', 'gape', 1, nod=-1, up=3)
        for i in range(4):
            m(240, desk, 'shut', 'gape', 0, nod=-1, wings=((6, 3, 0),) * 2 if i % 2 else ((5, 3, 0),) * 2, signs=(('drip', i % 2),))
        m(140, desk, 'shut', 'yawn', 0, up=2, signs=(('drip', 1),))
        m(520, desk, 'doze', 'wave', 0, up=-1, tilt=1)
        for i in range(6):
            m(150, desk, 'down', 'smile', 0, x=i - 3, nod=1 + i % 2)
        m(420, desk, 'dot', 'flat', 0, x=2)
        m(340, desk, 'down', 'o', 0, x=-2, nod=1, signs=(('what', 0),))
        m(300, desk, 'wide', 'o', 0, up=4, hop=1, signs=(('bang',),))
        m(140, desk, 'grit', 'flat', 0, x=-5, nod=5)
        m(140, desk, 'grit', 'flat', 'left', x=-3, nod=2)
        for i in range(4):
            m(230, desk, 'happy', 'flat', 'bite', t=i % 2, blush=2, tilt=1, signs=(('sweat',),))
        m(160, desk, 'down', 'flat', 'bite', x=-2, nod=1)

        m.mood('stretch', gate=0)                       # 1 ページ書けた。うーん、と羽を大きくのばして、ぷるぷる → ふにゃ、と力がぬける → にっこり
        m(260, desk, 'happy', 'smile', 0)
        m(220, desk, 'shut', 'flat', 0, nod=1, up=-1)
        m(160, desk, 'shut', 'cat', 0, wings=((4, 3, 0),) * 2)
        for i in range(10):
            m(110, desk, 'grit', 'cat', 0, x=i % 2, nod=-1, wings=((8, 3, 0),) * 2)
        m(150, desk, 'shut', 'o', 0, wings=((2, 5, 1),) * 2)
        for i in range(3):
            m(230, desk, 'happy', 'wave', 0, nod=2, up=-3, t=1, blush=1, signs=(('huff', i),))
        for i in range(4):
            m(230, desk, 'happy', 'open', 0, t=i % 2, tilt=1, blush=1)
        m(260, desk, 'down', 'smile', 0, x=-3, nod=3)
        m(420, desk, 'spark', 'flat', 'bite', up=2)

        m.mood('peek', gate=12, small=True)             # えんぴつをくわえたまま、こちらを見て、首をかしげて、にっこり
        m(420, desk, pen='bite')
        m(120, desk, 'shut', pen='bite')
        for i in range(4):
            m(240, desk, 'happy', pen=('left', 'bite')[i % 2], tilt=2, blush=1, up=i % 2)
        m(200, desk, pen='bite')
