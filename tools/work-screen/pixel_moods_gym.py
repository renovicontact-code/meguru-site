"""手がある相棒の、とちゅうのしぐさ（筋トレ・トレーニング）。"""
import math

import numpy as np

from pixel_echo import DROP, SCENE, SKIP, TOOL, Dots, arm, art, barbell, cord, rope, stand, star, thud
from pixel_mood_parts import SIGN, SWEAT, TUNE, mark, wearing

# 曲げたうで（右うで。左は裏返す）：力こぶ（ふつう → むきっ）・ひじを張って、手をひたいへ
FLEX = (art("""
.....HH
.....HH
.....AA
.....AA
.....AA
.AA..AA
AAAAAAA
.AAAAA."""), art("""
.....HH
.....HH
..A..AA
.AAA.AA
AWAA.AA
AAAAAAA
AAAAAAA
.AAAAA."""))
ELBOW = art("""
.HH......
.HHA.....
..AAA....
...AAA...
....AAA..
.....AAA.
...AAAAA.
..AAAA...""")
# 「ふぅ」の息（もこもこと、ふくらみながら流れていく）
BREATH = (art("""
.WW
WWW"""), art("""
..WW...
.WWWWW.
WWWWWWW
.WWWWW."""), art("""
..WWW...
.WWWWWW.
WWWWWWWW
.WW.WWW."""))
TWINKLE = art("""
..Y..
..W..
YWWWY
..W..
..Y..""")


def rock(d, me, top, n):
    """頭を横へゆらす。上へいくほど大きくずらす（目と口のある段は、まとめて動かして、顔をくずさない）"""
    chin, brow = top + len(me.head) - 1, top + me.eye_y - 5
    a = d.a.copy()
    for y in range(min(chin, d.h)):
        d.a[y] = np.roll(a[y], round(n * .6) if y >= brow else n, 0)


class Gym:
    def bench(self, eye='open', mouth='smile', left=None, right=None, low=0, nod=0, hop=0, t=0, sway=0, tilt=0, look=False, gaze=(0, 0), blush=0, signs=()):
        """床のバーベルの前に立つ 1 コマ。棒は床においたまま、いつも体の手前
        left・right … 手（None 棒をにぎる ／ (横, 縦) 手の位置 ／ 'flex0'・'flex1' 力こぶ ／ 'brow0'〜 ひたいをぬぐう）、sway … 体だけを横へずらす、tilt … 首をかしげる"""
        me, x = self.me, self.X + sway
        d = Dots(SCENE)
        if gaze[1] > 0:                                 # 下を見ても、目が棒にかくれないところまで
            nod = min(nod, len(me.head) - me.neck - me.eye_y - 3 - low)
        with wearing(me, gaze=gaze, blush=blush, tilt=tilt):
            top = stand(d, me, x, t, look, hop - me.float, low, ((-6, 0), (3, 0)), eye=eye, mouth=mouth, nod=nod, bare=True)
        base = d.ground - hop
        body = base - 8 + low
        barbell(d, d.ground - 5, self.X)
        pal = {'A': me.pal[me.skin], 'H': me.pal[me.paw], 'W': '#ffffff'}
        for s, hand in ((-1, left), (1, right)):
            if hand is None:
                arm(d, me, s, x, body, (self.X + (-9 if s < 0 else 7), d.ground - 5))
            elif isinstance(hand, tuple):
                arm(d, me, s, x, body, (x + hand[0], base + hand[1]), 2)
            else:
                rows, at = (FLEX[int(hand[-1])], 6) if hand[:-1] == 'flex' else (ELBOW, 3 + int(hand[-1]))
                d.put(rows, x + at if s > 0 else x - at - len(rows[0]), body - 4, pal, flip=s < 0)
        d.top = top
        with wearing(self, X=x):
            for name, *at in signs:
                self.draw(d, top, name, *at)
        d.shade(self.X, 22)
        return d

    def jump(self, k=None, eye='open', mouth='open', hop=0, high=0, low=0, turn=None, path=None, hands=((-11, -6), (9, -6)), feet=((-4, 0), (1, 0)), nod=0, t=0, flap=0, lean=0, tilt=0, gaze=(0, 0), blush=0, fast=False, signs=()):
        """なわとびの 1 コマ。k … ふだんの動きの番号（高さ・なわの向きを合わせる）、turn … なわの向き、path … まわっていないときの、なわの通る点（体の真ん中・足もとから）
        high … 二重とびの高さ（10 で、いちばん上。背の高い相棒は、絵の上へはみ出さない高さまで）、lean … 頭を横へゆらす（マス）、tilt … 首をかしげる、fast … なわの残像"""
        me, x = self.me, self.X
        if k is not None:
            hop, low, turn, t, flap = SKIP[k], int(k in (4, 5)), k / 10, k // 5, k % 2
        if high:
            hop = round(min(9, self.tall - 4) * high / 10)
        d, who = Dots(SCENE), Dots(SCENE)
        base = d.ground - hop - me.float
        place = [(x + hands[0][0], base + hands[0][1] + 1), (x + hands[1][0] + 1, base + hands[1][1] + 1)]
        over = place[0][1] - 3 if high else 28
        with wearing(me, gaze=gaze, blush=blush, tilt=tilt):
            top = stand(who, me, x, t, False, hop, low, feet, hands, eye, mouth, flap, nod=nod)
        if lean:
            rock(who, me, top, lean)
        ropes = [] if turn is None else [turn % 1, (turn + .5) % 1] if fast else [turn % 1]
        for one in ropes:
            rope(d, one, place, False, over)
        on = who.a[..., 3] > 0
        d.a[on] = who.a[on]
        for s, (px, py) in zip((-1, 1), place):
            d.put(['RR'], px + (-2 if s < 0 else 1), py, TOOL)
        for one in ropes:
            rope(d, one, place, True, over)
        if path:                                        # まわっていないなわは、床の光と体の色にまぎれないように、黄色だけで
            cord(d, [place[0], *((x + px, base + py) for px, py in path), place[1]], ('#ffd83d',))
        d.top = top
        for name, *at in signs:
            self.draw(d, top, name, *at)
        d.shade(self.X, 12 - hop // 2)
        return d

    @property
    def tall(self):
        """立っているときの、絵のいちばん上の段"""
        d = Dots(SCENE)
        stand(d, self.me, self.X)
        return int(np.nonzero(d.a[..., 3].any(1))[0][0])

    def beside(self, low, high):
        """立っているとき、地面から low〜high の高さで、耳・角・羽のすぐ外側（体の真ん中から横へ）"""
        d = Dots(SCENE)
        stand(d, self.me, self.X)
        on = np.nonzero(d.a[d.ground - high:d.ground - low, :, 3].any(0))[0]
        return max(self.X - int(on[0]), int(on[-1]) - self.X) + 2 if len(on) else 0

    def free(self, rows, dx, dy, *pics):
        """しるしを置くところ（左下のマス）。頭の右上から、どの絵でも耳・角・羽に重ならない、いちばん近い空き。
        セリフにかくれる上の 5 段はなるべくさけ、スマホのたて画面で切れる右はしへは出さない"""
        x, y, wide, high = self.X - 10 + self.side + dx, pics[0].top + self.up + dy, max(map(len, rows)), len(rows)
        on = np.max([d.a[..., 3] for d in pics], 0)
        for _, left, low in sorted((math.hypot(i, j) + 9 * (y + j - high < 4), x + i, y + j) for i in range(-9, 10) for j in range(-12, 13)):
            if left + wide <= 60 and low - high >= 1 and not on[low - high:low + 2, left - 1:left + wide + 1].any():
                return left, low
        raise ValueError('しるしを置くところがない')

    def wet(self, *pics):
        """こめかみの、あせ。代わるがわる見せる姿勢の、どれでも同じところに"""
        return (('sweat', *self.free(SWEAT, -2, 4, *pics)),)

    def song(self, k, out=0, up=0):
        """♪ の場所（左下のマス）。頭のゆれる側を、のぼっていく（k 0〜19。はじめの 10 は右、あとの 10 は左）"""
        i = k % 10
        dx = 19 + (i // 3) % 2 + out
        return self.X + dx if k < 10 else self.X - dx - 5, SCENE[2] - 18 - i - up

    def draw(self, d, top, name, *at):
        X, me = self.X, self.me
        k = at[0] if at else 0
        if name in ('bang', 'what', 'love'):            # ！ ／ ？ ／ ハート（k で、上下にゆれる）
            mark(d, SIGN[name], *self.free(SIGN[name], 0, -k, d))
        elif name == 'sweat':                           # あせ（at … 場所）
            mark(d, SWEAT, *at)
        elif name == 'dust':                            # バーベルを置いたときの、床の土けむり（k 0 → 1）
            for s in (-1, 1):
                for dx, dy in ((0, 0), (1, 0), (0, -1), (3, 0)) if k == 0 else ((1, -1), (4, -1)):
                    d.dot(X + s * (24 + dx) - (1 if s < 0 else 0), d.ground - 1 + dy, '#ffffff' if k == 0 else '#dfe3ee')
        elif name == 'phew':                            # 「ふぅ」の息（k 0 → 2）。横を向いたとき
            dx, dy = ((8, 1), (11, 0), (14, -4))[k]
            mark(d, BREATH[k], X + dx, top + me.mouth[1] + dy)
        elif name == 'flick':                           # 手ではらった、あせのつぶ（k 0, 1）
            for dx, dy in ((13, -16), (17, -13)):
                mark(d, art('.B\nBB'), X + dx + k * 2, d.ground + dy - k)
        elif name == 'pull':                            # 力いっぱいの、あせ（k 0〜2）
            far = max(15, self.beside(20, 27))
            for s in (-1, 1):
                d.put(DROP, X + s * (far + k) - 1, d.ground - 24 + k, TOOL, flip=s < 0, edge=None)
        elif name == 'tap':                             # つんつん、と おもりをつつく
            for dx, dy in ((15, -11), (17, -12), (18, -10)):
                d.dot(X + dx - 4, d.ground + dy, '#ffffff')
        elif name == 'shine':                           # 力こぶの、きらり（k 0, 1）
            for s in (-1, 1):
                if k == 0:
                    mark(d, TWINKLE, X + s * 15 - 2 - (1 if s < 0 else 0), d.ground - 13, edge=None)
                else:
                    star(d, X + s * 16 - (1 if s < 0 else 0), d.ground - 17, False)
        elif name == 'burst':                           # 二重とびの、まわりの星（k で、かわるがわる光る）
            for i, (dx, dy) in enumerate(((-25, -30), (24, -32), (-23, -16), (23, -18))):
                star(d, X + dx, d.ground + dy, (i + k) % 2 == 0)
        elif name == 'land':                            # 着地の土けむり（k 0 → 2）
            thud(d, k, X)
        elif name == 'note':                            # ♪（k … 場所の番号、あとの 2 つは、耳や羽をよける分）
            mark(d, TUNE, *self.song(*at))
        else:
            super().draw(d, top, name, *at)

    # -- 筋トレ --
    def muscle(self, m):
        bench, C = self.bench, self.cheek()

        def cheeks(tilt=0):
            return {'left': (tilt - 11, C - tilt), 'right': (tilt + 8, C + tilt), 'tilt': tilt}

        m.mood('tired', gate=13)                        # どすん → はぁはぁ → ひたいをぬぐって「ふぅ」→ こぶしをにぎって「よしっ」
        m(110, bench, 'grit', 'flat', low=2, signs=(('dust', 0),))
        m(130, bench, 'grit', 'flat', low=1, signs=(('dust', 1),))
        wet = self.wet(bench('shut', 'yawn'), bench('shut', 'flat', low=1, t=1))
        for i in range(3):
            m(260, bench, 'shut', 'yawn', blush=1, signs=wet)
            m(240, bench, 'shut', 'flat', low=1, blush=1, t=1, signs=wet)
        for i in range(4):
            m(150, bench, 'shut', 'flat', right=('brow0', 'brow2')[i % 2], nod=1, blush=1)
        m(90, bench, 'shut', 'flat', right=(11, -11), blush=1, signs=(('flick', 0),))
        m(110, bench, 'shut', 'flat', right=(11, -9), blush=1, signs=(('flick', 1),))
        for i, ms in enumerate((220, 260, 320)):
            m(ms, bench, 'shut', 'o', look=True, signs=(('phew', i),))
        m(520, bench, 'happy', 'smile')
        for i in range(2):
            m(150, bench, 'spark', 'smile', (-9, -6), (7, -6), low=1)
            m(190 if i == 0 else 620, bench, 'spark', 'open', (-10, -8), (8, -8), blush=1)
        for i in range(2):
            m(190, bench, 'happy', 'open', (-13, -11), (11, -11), hop=2, t=1, blush=1)
            m(170 if i == 0 else 480, bench, 'happy', 'open', (-13, -9), (11, -9), blush=1)
        m(220, bench, low=1)

        m.mood('stuck', gate=3)                         # ぐぐぐ…と力んでも、びくともしない →「？」とのぞく → 照れて、ぺろっ → にぎり直す
        m(160, bench, 'grit', 'flat', low=2)
        for i in range(6):
            m(80, bench, 'grit', 'grit', low=1, sway=(0, 1, 0, -1)[i % 4], blush=1, signs=(('pull', i % 3),))
        for i in range(9):
            m(70, bench, 'grit', 'wave', sway=(0, 1, 0, -1)[i % 4], blush=2, t=i % 2, signs=(('pull', i % 3),))
        m(320, bench, 'shut', 'yawn', blush=2)
        m(480, bench, 'wide', 'flat', tilt=-1, signs=(('what', 0),))
        m(440, bench, 'open', 'flat', (-9, -5), (7, -5), sway=-4, tilt=-1, gaze=(-1, 0), signs=(('what', 1),))
        m(440, bench, 'open', 'flat', (-9, -5), (7, -5), sway=4, tilt=1, gaze=(1, 0))
        for i in range(4):
            m(130, bench, 'open', 'flat', (-9, -5), (11, -8) if i % 2 else (8, -7), nod=1, sway=4, gaze=(1, 1), signs=(('tap',),) if i % 2 else ())
        m(360, bench, 'wide', 'o')
        wet = self.wet(*(bench('happy', 'tongue', None, 'brow3', sway=i, tilt=1) for i in (0, 1)))
        for i in range(3):
            m(330, bench, 'happy', 'tongue', None, 'brow3', sway=i % 2, tilt=1, blush=1, signs=wet)
        m(240, bench, 'open', 'flat', low=1)
        m(300, bench, 'grit', 'flat', low=2)

        m.mood('proud')                                 # むきっ、むきっ → 得意げ → 片目でちらっ → ほめられたつもりで、照れる
        m(240, bench)
        for i in range(2):
            m(170, bench, 'shut', 'smile', 'flex0', 'flex0')
            m(110, bench, 'shut', 'smile', 'flex1', 'flex1', nod=-1, hop=1, signs=(('shine', 0),))
            m(330, bench, 'shut', 'smile', 'flex1', 'flex1', nod=-1, signs=(('shine', 1),))
        m(640, bench, 'shut', 'cat', 'flex1', 'flex1', nod=-1)
        m(620, bench, ('shut', 'open'), 'cat', 'flex1', 'flex1', nod=-1)
        m(200, bench, 'shut', 'cat', 'flex1', 'flex1', nod=-1)
        m(620, bench, ('shut', 'open'), 'cat', 'flex1', 'flex1', nod=-1)
        for i in range(5):
            m(230, bench, 'happy', 'wave', sway=-1 if i % 2 else 1, t=i % 2, blush=2, signs=(('love', i % 2),), **cheeks(-1 if i % 2 else 1))
        m(420, bench, 'happy', 'smile', blush=2, **cheeks())
        m(240, bench)

        m.mood('peek', small=True)                      # こちらを見て、にっこり
        m(240, bench)
        m(120, bench, 'shut')
        for i in range(4):
            m(180, bench, 'happy', 'open', None, (11, -11 if i % 2 else -9), tilt=-1, blush=1)
        m(520, bench, 'happy', 'smile', nod=1, blush=1)
        m(240, bench)

    # -- トレーニング（なわとび。1 回 620 ミリ秒。しぐさの長さは 1240 の倍数にして、床の光と拍をそろえる） --
    def training(self, m):
        jump, beat = self.jump, 62
        mid, up, high = ((-11, -6), (9, -6)), ((-12, -8), (10, -8)), ((-13, -10), (11, -10))
        trip, under = ((-6, -2), (-4, -1), (4, -1), (6, -2)), ((-5, 0), (4, 0))         # 足にひっかかったなわ ／ 足でふんづけているなわ

        m.mood('caught', gate=9)                        # なわが足にひっかかる → 引っぱっても、びくともしない → 足もとを見ると、自分でふんづけている → あっ → 照れわらい → ほどけた！
        m(beat * 2, jump, None, 'wide', 'o', hop=2, path=trip, signs=(('bang',),))
        m(beat * 2, jump, None, 'wide', 'o', hop=3, path=trip, hands=high, lean=3, t=1, flap=1, signs=(('bang',),))
        m(beat * 2, jump, None, 'wide', 'o', low=1, path=trip, hands=((-13, -8), (11, -11)), lean=-2, signs=(('bang',),))
        m(beat * 5, jump, None, 'wide', 'flat', path=under, hands=mid, flap=1)
        for i in range(3):
            m(beat * 3, jump, None, 'grit', 'flat', low=1, path=under, hands=high, blush=1, t=1)
            m(beat * 2, jump, None, 'grit', 'flat', path=under, hands=up, blush=1, flap=1)
        m(beat * 8, jump, None, 'open', 'flat', path=under, hands=up, nod=2, gaze=(0, 1))
        m(beat * 4, jump, None, 'wide', 'o', path=under, hands=mid, flap=1)
        wet = self.wet(*(jump(None, 'happy', 'tongue', path=under, hands=mid, tilt=-i, t=i, flap=i) for i in (0, 1)))
        for i in range(4):
            m(beat * 6, jump, None, 'happy', 'tongue', path=under, hands=mid, blush=1, tilt=-(i % 2), t=i % 2, flap=i % 2, signs=wet)
        m(beat * 3, jump, None, 'happy', 'open', turn=.95, hop=3, hands=high, t=1)
        m(beat * 14, jump, None, 'open', 'smile', turn=.93)
        m(beat, jump, None, 'open', 'open', turn=.85, hop=2, flap=1)

        m.mood('double', gate=5)                        # ぐっとかがんで、高く二重とび → きらきらの目で着地 → 得意げ
        m(beat, jump, 5, 'open', 'open', tilt=0, blush=1)
        m(beat * 4, jump, None, 'shut', 'flat', turn=.57, low=3, t=1)
        m(beat, jump, None, 'open', 'open', turn=.8, high=4, signs=(('land', 0),))
        m(beat, jump, None, 'spark', 'open', turn=.95, high=8, flap=1, signs=(('land', 1),))
        for i in range(10):
            m(beat, jump, None, 'spark', 'open', turn=(.15, .35, .55, .75, .95)[i % 5], high=(9, 10, 10, 10, 9)[i % 5], t=i % 5 // 3, flap=i % 5 % 2, blush=1, fast=True, signs=(('burst', i % 5 // 2 % 2),))
        m(beat, jump, None, 'spark', 'open', turn=.15, high=7, blush=1)
        m(beat, jump, None, 'spark', 'open', turn=.35, high=3, blush=1)
        m(beat, jump, None, 'spark', 'open', turn=0, low=3, blush=1, signs=(('land', 0),))
        m(beat * 2, jump, None, 'spark', 'open', turn=0, low=1, blush=1, flap=1, signs=(('land', 1),))
        for i in range(3):
            m(beat * 3, jump, None, 'spark', 'open', turn=0, hop=2, blush=1, t=1, hands=((-13, -9), (11, -9)))
            m(beat * 3, jump, None, 'spark', 'open', turn=0, blush=1, hands=((-13, -7), (11, -7)), flap=1)
        m(beat * 16, jump, None, 'shut', 'cat', turn=0, nod=-1, hands=((-9, -5), (7, -5)))
        m(beat * 3, jump, None, 'open', 'smile', turn=.25)
        m(beat, jump, 4, 'open', 'open', tilt=0, blush=1)

        def wink(times):
            """とび上がるたびに、こちらへウインク"""
            for i in range(10 * times):
                k = (5 + i) % 10
                shut = k in (8, 9, 0, 1, 2, 3)
                m(beat, jump, k, ('open', 'happy') if shut else 'open', 'open', tilt=int(shut), blush=1)

        m.mood('hum', gate=5)                           # 目をとじて、♪ にのって右へ → にっこり、歌いながら左へ → ウインク
        sway = [s * n for s in (1, -1) for n in (0, 1, 2, 3, 3, 3, 3, 2, 1, 0)]
        shots = [jump((5 + i) % 10, 'shut', 'smile', lean=s).a[..., 3] for i, s in enumerate(sway)]

        def clear(far):
            """♪ が 20 コマとも、耳・羽に重ならないか（far … 横・上へよける分）"""
            return not any(shot[y - 5:y + 2, x - 1:x + 6].any() for shot, (x, y) in zip(shots, (self.song(i, *far) for i in range(20))))

        far = next(filter(clear, sorted(((i, j) for i in range(4) for j in range(12)), key=lambda q: math.hypot(*q))), (0, 0))
        for i in range(60):
            m(beat, jump, (5 + i) % 10, *(('shut', 'smile') if i % 20 < 10 else ('happy', 'open')), lean=sway[i % 20], signs=(('note', i % 20, *far),))
        wink(2)

        m.mood('peek', gate=5, small=True)              # とびながら、こちらを見て、ぱちっ、ぱちっ
        wink(2)
