"""手がある相棒の、とちゅうのしぐさ（おさんぽ・ランニング・読書・勉強）。筋トレとトレーニングは pixel_moods_gym.py"""
import math

import numpy as np

from pixel_echo import EDGE, SCENE, Dots, crawl, pencil_row, rgb, stand, star
from pixel_mood_parts import HIDDEN, MARK, PETAL, PUFF, PUFF_S, SIGN, SWEAT, WING, Story, art, bubble, mark, wearing
from pixel_moods_gym import Gym

THING = {'S': '#b9bccb', 's': '#8f93a8', 'Y': '#ffe28a', 'O': '#ffb648'}
TOWEL = art("""
YYYYYY
OYYYYO
YYYYYY
OYYYYO
Y.YY.Y"""), art("""
YYYYYY
OYYYYO
YYYYYY
OYYYYO
.Y..Y.""")
PEBBLE = art("""
.SS.
SSss""")
HIT = art("""
Y..Y..Y
.Y...Y.""")
PENCIL = pencil_row(6)


def under(d, cells):
    """何も描いていないマスだけに置く（相棒のうしろ）。絵のはしの 1 マスは、あけておく"""
    for (x, y), c in cells.items():
        if 0 < x < d.w - 1 and 0 < y < d.h and not d.a[y, x, 3]:
            d.dot(x, y, c)


def moved(sign, dx=0, up=0, name=None):
    """しるしを、少しずらす・とりかえる"""
    return sign[0], name or sign[1], sign[2] + dx, sign[3] - up


class Hands(Gym, Story):
    warm = False                                        # ちょうちょを、黄色の羽にするか

    def at(self, scene, name, *pics, near=(13, -6), more=(0, 0)):
        """しるしと、置くところ（左下のマス）。目の高さの真ん中から near のあたりで、どの絵でも相棒に重ならず、スマホのたて画面で
        吹き出しのうしろ（横は 49 の列まで）にも、画面の外にも出ない、いちばん近い空き。more … しるしが動く分（右へ、上へ）"""
        wide, high, low = max(map(len, SIGN[name])) + more[0], len(SIGN[name]) + more[1], HIDDEN[scene]
        on = np.max([d.a[..., 3] for d in pics], 0) == 255
        x0, y0 = pics[0].eye[0] + near[0], pics[0].eye[1] + near[1]

        def cost(spot):
            x, y = spot
            tight, loose = on[y - high:y + 2, x - 1:x + wide + 1].sum(), on[y - high:y + 2, x - 2:x + wide + 2].sum()
            return math.hypot(x - x0, y - y0) + 3 * tight + .4 * loose
        return 'sign', name, *min(((x, y) for x in range(x0 - 8, 61 - wide) for y in range(high + 1, y0 + 9) if y - high >= low or x > 49), key=cost)

    def damp(self, scene, *pics):
        """こめかみの、あせ（頭といっしょに動く。目の高さの真ん中から数えたマス）"""
        _, _, x, y = self.at(scene, 'sweat', *pics, near=(11, -3))
        return 'damp', x - pics[0].eye[0], y - pics[0].eye[1]

    def bow(self, most, *pics, least=0, rim=False):
        """顔（体）を下げる高さ。most から least まで順に、頭といっしょに動く持ちものや、長い髪の先が、絵の下で切れないものをえらぶ
        pics … その高さだけ下げた絵、rim … いちばん下の段に、ふちどりが出るのも、さける"""
        def cut(n):
            last = np.array([pic(n).a[-1] for pic in pics])
            return ((last[..., 3] == 255) & (rim | (last[..., :3] != rgb(EDGE)).any(-1))).sum()
        rest = cut(least)
        return next(n for n in range(most, least - 1, -1) if n == least or cut(n) <= rest)

    def draw(self, d, top, name, *at):
        X, me, g = self.X, self.me, d.ground
        tail = X - 8 * me.four                          # 相棒のうしろ（4 本足は、しっぽの分だけ遠く）
        k = at[0] if at else 0
        if name == 'sign':                              # しるし（at … 種類と、左下のマス）。体がはねても、いっしょにはねない
            mark(d, SIGN[k], *at[1:])
        elif name == 'damp':                            # あせ（こめかみで、頭といっしょに動く）
            mark(d, SWEAT, X + k, top + me.eye_y + at[1])
        elif name == 'petal' and k == 5:                # 鼻の上にのった花びら（目と目の間に、ちょうど入る）
            mark(d, PETAL, X + me.side - 2, top + me.mouth[1] - 2)
        elif name == 'fly':                             # ちょうちょ。吹き出しのうしろへは、入らない。むらさきの相棒のそばでは、まぎれないように、黄色の羽
            x, y = X - 2 + at[1], top + me.mouth[1] - 1 + at[2]
            rows = [row.translate({ord('V'): 'Y', ord('P'): 'O'}) for row in WING[k]] if self.warm else WING[k]
            mark(d, rows, x, y if x > 49 else max(y, HIDDEN['walk'] + len(rows)))
        elif name == 'bubble':                          # 鼻ちょうちん（すきとおっていて、うしろの目が見える）
            bare = d.a.copy()
            bubble(d, X, top + me.mouth[1] - (k < 3), k)
            glass = (bare[..., 3] == 255) & (d.a == (*rgb('#dff6ff'), 255)).all(-1)
            d.a[glass] = (bare[glass] * .45 + d.a[glass] * .55).astype(np.uint8)
        elif name == 'breath':                          # はぁはぁ（k 0〜3 … 口の前を、はなれていく）
            mark(d, PUFF_S if k in (0, 3) else PUFF, X + 10 + k * 2, top + me.mouth[1] + 1 - k // 2, edge=None)
        elif name == 'spray':                           # とびちる汗（k 0〜3 … 外へ）
            for s in (-1, 1):
                for i, (dx, dy) in enumerate(((12, 2), (13, -3), (10, -7))):
                    x, y = X + s * (dx + k * 2 + i % 2) - (s < 0), top + me.eye_y + dy - k // 2 + (k > 2) * 2
                    d.cells({(x, y): '#8fd8ff', (x, y + 1): '#8fd8ff'}, None)
        elif name == 'stars':                           # きらきら（k 0, 1 … 交代に光る）
            for i, (dx, dy) in enumerate(((-15, -1), (14, -5), (17, 5), (-12, -8))):
                star(d, X + dx, top + me.eye_y + dy, (i + k) % 2 == 0)
        elif name == 'pebble':                          # 道の小石（k … 体の真ん中から）
            d.put(PEBBLE, X + k, g - 2, THING, edge='#5d5f72')
        elif name == 'hit':                             # こつん、とぶつかったところ
            d.put(HIT, X + k, g - 5, MARK, edge=None)
        elif name == 'towel':                           # 汗をふくタオル（k と、あとの 1 つ … 右手の位置。手は、タオルの上）。4 本足は、持てない
            if not me.four:
                x, y = X + k, me.base + at[1]
                d.put(TOWEL[(k + at[1]) % 2], x - 2, y - 3, THING)
                d.cells({(x + i, y + j): me.pal[me.paw] for i in (0, 1) for j in (0, 1)})
        elif name == 'wind':                            # ぐんと速いときの、うしろへ流れる線（k 0〜3）
            for i, (dx, up, long) in enumerate(((-17, 26, 8), (-20, 17, 11), (-16, 9, 7), (-22, 22, 6))):
                x = tail + dx - (k * 3 + i * 5) % 9
                under(d, {(x - j, g - up): '#ffffff' for j in range(long)})
        elif name == 'tears':                           # 目じりの、なみだ（k 0 小さい ／ 1 たまった ／ 2 こぼれる）
            y = top + me.eye_y + 1
            for s, x in ((-1, X - 10 + me.eyes[0] - 3), (1, X - 10 + me.eyes[-1] + 4)):
                for i, j in ((0, 1),) if k == 0 else ((0, 1), (0, 0) if s > 0 else (1, 0), (1, 1)) if k == 1 else ((0, 1), (1, 1), (0, 2), (1, 2), (0, 0) if s > 0 else (1, 0)):
                    d.dot(x + i, y + j, '#6cc4f7')
                if k:
                    d.dot(x + (s < 0), y + 1, '#d8f3ff')
        elif name == 'pencil':                          # ノートの上に置いた、えんぴつ
            d.cells({(X - 5 + i, g - 13): c for i, c in enumerate(PENCIL)})
        elif name == 'pen':                             # 右手に持ち上げた、えんぴつ（k と、あとの 1 つ … 右手の位置）
            x, y = X + k, me.base + at[1]
            d.cells({(x + 1 + i, y - i): c for i, c in enumerate(PENCIL[1:])})
            d.cells({(x + i, y + j): me.pal[me.paw] for i in (0, 1) for j in (0, 1)})
        elif name == 'paw':                             # 机の上の、左手（ふだんの絵と同じところ）
            d.cells({(X - 10 + i, g - 13 + j): me.pal[me.paw] for i in (0, 1, 2) for j in (0, 1)})
        elif name == 'pat':                             # ぺちぺち、と手があたったところ（k 1 のとき。机にはかけない）
            for dx, dy in ((0, -3), (2, -1), (2, 1), (0, 3)) if k else ():
                for s in (-1, 1):
                    for far in (0, 1):
                        y = me.base - 7 + dy + (far if dy > 0 else -far)
                        if y < g - 12:
                            d.dot(X + s * (12 + dx + far) - (s < 0), y, '#ffc83d')
        elif name == 'huff':                            # ふぅ、と息（k 0〜2 … はなれていく）
            mark(d, (PUFF_S, PUFF, PUFF_S)[k], X + 9 + k * 3, top + me.mouth[1] + 1 - k, edge=None)
        elif name == 'smoke':                           # 大きな土けむり（k 0〜3）
            for i in range(4):
                a = (k + i * 2) % 8
                r = (2, 3, 3, 2, 2, 1, 1, 0)[a]
                cx, cy = tail - 13 - a * 2 - i, g - me.float - 2 - a // 2 - i % 2
                under(d, {(cx + u, cy + v): '#ffffff' if a < 3 else '#e6eee0' for u in range(-r, r + 1) for v in range(-r, r + 1) if u * u + v * v <= r * r + 1 and cy + v < g})
        else:
            super().draw(d, top, name, *at)

    # -- おさんぽ（紙は、ほかの場面と同じ大きさ。still … しぐさのあいだ、庭も止める。4 本足の相棒は、4 本足のまま） --
    def walk(self, m):
        it, me, X = self.it, self.me, self.X

        def pose(eye='open', mouth='smile', look=True, up=False, nod=0, hop=0, t=0, low=0, tilt=0, gaze=(0, 0), blush=0, hands=None, signs=()):
            """look … 進むほう（右）を見る。書かなければ、こちらへ顔を向ける、up … 4 本足の相棒が、うしろ足で立つ（手を使うとき）"""
            d, four = Dots(SCENE), me.four and not up
            with wearing(me, gaze=gaze, blush=blush, tilt=tilt, side=me.side if look else 0):
                if four:
                    top = crawl(d, me, X, t, hop, eye=eye, mouth=mouth, nod=nod)
                else:
                    top = stand(d, me, X, t, look, hop, low, hands=hands, eye=eye, mouth=mouth, over=bool(hands), nod=nod)
            with wearing(self, X=X + 5 * four):
                for name, *at in signs:
                    self.draw(d, top, name, *at)
            d.shade(X, 12 - hop)
            d.eye = X + 5 * four, top + me.eye_y
            return d

        low = self.bow(1, *(lambda n, t=t: pose('grit', 'wave', low=n, t=t) for t in (0, 1)))
        deep = self.bow(3, *(lambda n, t=t: pose('grit', 'wave', nod=n, low=low, t=t) for t in (0, 1)))
        lean = self.bow(0, *(lambda n, t=t: pose('happy', 'tongue', look=False, nod=n, t=t, tilt=-1) for t in (0, 1)), least=-2)
        m.mood('sneeze', still=True)                    # 花びらが鼻の上に → は、は… → くしゅん → てへ
        m(240, pose)
        for i in range(5):
            m(170, pose, gaze=(1, -1 if i < 3 else 0), signs=(('petal', i),))
        m(460, pose, 'dot', 'flat', signs=(('petal', 5),))
        m(300, pose, 'half', 'o', nod=-1, signs=(('petal', 5),))
        m(200, pose, 'half', 'flat', signs=(('petal', 5),))
        m(480, pose, 'shut', 'yawn', nod=-2, signs=(('petal', 5),))
        for i in (0, 1):
            m(110, pose, 'grit', 'wave', nod=deep, low=low, t=i, signs=(('blow', i),))
        m(280, pose, 'grit', 'flat', nod=min(2, deep + low), signs=(('blow', 2),))
        m(560, pose, 'dot', 'flat', look=False)
        m(160, pose, 'shut', 'flat', look=False)
        damp = self.damp('walk', *(pose('happy', 'tongue', look=False, nod=lean, t=i, tilt=-1) for i in (0, 1)))
        for i in range(4):
            m(280, pose, 'happy', 'tongue', look=False, nod=lean, blush=1, t=i % 2, tilt=-1, signs=(damp,))
        m(240, pose)

        m.mood('butterfly', still=True)                 # ちょうちょを目で追う → 手をのばすと、とまる → きらきら → 手をふって見送る
        paw = {'hands': ((-9, -4), (11, -11)), 'look': False, 'up': True}
        rest = (13, -2)                                 # 手の上（鼻からの位置）
        spot = pose(**paw).a[me.base - 16:me.base - 11, X + 10:X + 17].reshape(-1, 4)
        spot = spot[(spot[:, 3] > 0) & (spot[:, :3] != rgb(EDGE)).any(1), :3].astype(float)       # ちょうちょがとまるところの色（ふちどりは、のぞく）
        violet, yellow = (np.linalg.norm(spot - rgb(MARK[c]), axis=1).mean() if len(spot) > 2 else 255 for c in 'VY')
        self.warm = violet < min(120, yellow)
        m(240, pose)
        for i, at in enumerate(((-27, -12), (-22, -17), (-16, -13), (-10, -19), (-3, -17), (4, -20), (9, -16))):
            m(170, pose, 'open' if i else 'wide', 'smile', gaze=((-1, -1, -1, -1, 0, 1, 1)[i], -1), signs=(('fly', i % 2, *at),), **(paw if i > 4 else {'look': False, 'up': True}))
        for i in range(2):
            m(200, pose, 'wide', 'flat', gaze=(1, 0), signs=(('fly', i, *rest),), **paw)
        for i in range(5):
            m(230, pose, 'spark', 'open', t=i // 2 % 2, blush=1, signs=(('fly', i % 2, *rest),), **paw)
        m(520, pose, 'happy', 'smile', blush=1, signs=(('fly', 1, *rest),), **paw)
        for i, at in enumerate(((16, -9), (14, -15), (20, -13), (24, -20), (27, -26))):
            m(170, pose, 'open', 'open', gaze=(1, -1), signs=(('fly', i % 2, *at),), **paw)
        for i in range(4):
            m(190, pose, 'happy', 'open', False, True, hop=i % 2, hands=((-9, -4), (11, -11 if i % 2 else -8)))
        m(240, pose)

        m.mood('hello', still=True)                     # あっ、と気づいて、こちらに手をふる → ウインク
        m(260, pose)
        m(420, pose, 'wide', 'o', False, True, hop=1, signs=(self.at('walk', 'bang', pose('wide', 'o', False, True, hop=1)),))
        for i in range(8):
            m(170, pose, 'happy', 'open', False, True, hop=i % 2, t=i % 2, hands=((-9, -4), (11, -11 if i % 2 else -8)))
        wink = {'look': False, 'up': True, 'hands': ((-9, -4), (11, -11))}
        m(820, pose, ('open', 'happy'), 'open', blush=1, signs=(self.at('walk', 'love', pose(**wink)),), **wink)
        m(240, pose)

        def pace(k, eye='open', mouth='smile', turn=False, blush=0):
            """歩く 1 コマ（足は、ふだんの歩きと同じ。k は 0〜3 で 2 歩）。turn … 顔だけこちらへ"""
            with wearing(me, blush=blush, side=0 if turn else me.side):
                return it.pace(Dots(SCENE), X, k * 2, eye, mouth)

        m.mood('peek', small=True)                      # 歩きながら、ちらっとこちらを見て、ほほえむ（ふだんの歩きの 3 まわり分）
        m(240, pace, 0)
        for i in range(1, 11):
            m(240, pace, i % 4, *(('open', 'smile') if i < 3 else ('happy', 'open')), True, blush=int(i > 2))
        m(240, pace, 3)

    # -- ランニング（4 本足の相棒は、4 本足のまま。足はいつも動かして、庭の流れに合わせる） --
    def running(self, m):
        it, me = self.it, self.me

        def go(k, eye='open', mouth='open', turn=False, nod=0, tilt=0, dx=0, hop=None, gaze=(0, 0), blush=0, hands=None, legs=None, signs=(), behind=False):
            """k … 足（0〜3 で 2 歩）、turn … 顔だけこちらへ、dx … 体が前へ出るマス、legs … 足の形（2 本足のとき、4 本足のとき）、behind … うでを頭のうしろに描いて、手だけをのぞかせる"""
            def extra(d, top):
                with wearing(self, X=self.X + dx + 5 * me.four):
                    d.eye = self.X, top + me.eye_y
                    for name, *at in signs:
                        self.draw(d, top, name, *at)
            with wearing(me, gaze=gaze, blush=blush, tilt=tilt, side=0 if turn else me.side), wearing(it, X=it.X + dx):
                return it.run(k, eye, mouth, hands=hands, nod=nod, hop=hop, over=bool(hands) and not behind, extra=extra, legs=legs[me.four] if legs else None)

        deep = self.bow(2, lambda n: go(0, 'shut', 'pant', nod=n))
        sway = self.bow(1, *(lambda n, k=k, s=s: go(k, 'grit', 'flat', nod=n, tilt=s) for k in range(4) for s in (-1, 1)), least=-2)
        m.mood('wipe')                                  # はぁはぁ → タオルで汗をふく（4 本足は、ぺろっ）→ ぷるぷるっ → さわやかな笑顔
        damp = self.damp('running', *(go(i, 'shut', 'open', hop=0) for i in range(4)))
        for i in range(12):
            m(70, go, i % 4, 'shut', 'pant' if i % 4 < 2 else 'open', nod=deep - i % 4 // 2, blush=1, signs=(damp, ('breath', i % 4)))
        for i in range(12):
            at = ((7, -10), (8, -9), (8, -8), (7, -9))[i % 4]
            m(80, go, i % 4, 'shut', 'tongue' if me.four else 'smile', True, nod=min(1, deep), blush=1, hands=((-9, -5), at), signs=(('towel', *at),))
        for i in range(12):
            m(60, go, i % 4, 'grit', 'flat', nod=sway, tilt=1 - i % 2 * 2, signs=(('spray', i % 4),))
        for i in range(20):
            m(70, go, i % 4, 'happy', 'open', True, blush=1, signs=(('stars', i // 2 % 2),))

        m.mood('trip')                                  # 小石につまずく → ばたばた → 目がまわる → てへっ
        for i in range(4):
            m(70, go, i, 'happy', 'smile', signs=(('pebble', 19 - i * 3),))
        trip = {'nod': deep, 'dx': 1, 'hop': 0, 'legs': (((-7, 1), (2, 0)), (-3, -2, 0, 1))}, {'nod': 1, 'dx': 3, 'hop': 4, 'hands': ((-15, -17), (13, -17)), 'behind': True, 'legs': (((-8, 3), (-3, 2)), (-4, -3, -2, 0))}
        bang = self.at('running', 'bang', *(go(i, 'wide', 'o', **trip[i]) for i in (0, 1)))
        m(110, go, 0, 'wide', 'o', signs=(('pebble', 5), ('hit', 11), bang), **trip[0])
        m(110, go, 1, 'wide', 'yawn', signs=(('pebble', -2), bang), **trip[1])
        for i in range(12):
            m(70, go, i % 4, 'wide', 'yawn', nod=min(0, sway), dx=4, tilt=1 if i % 4 < 2 else -1, hop=(0, 3, 0, 3)[i % 4], hands=((-15, -17), (13, -9)) if i % 2 else ((-15, -9), (13, -17)), behind=True, legs=(((-3, 0), (4, 4)) if i % 4 < 2 else ((-6, 4), (1, 0)), (-3, -1, 1, 3) if i % 2 else (2, 3, -3, -2)))
        for i in range(16):
            m(80, go, i % 4, f'swirl{i % 4}', 'wave', True, nod=sway, tilt=1 if i % 4 < 2 else -1, dx=2)
        oops = {'turn': True, 'hands': ((-15, -16), (7, -5)), 'behind': True}
        damp = self.damp('running', *(go(i, 'open', 'tongue', hop=0, **oops) for i in range(4)))
        for i in range(20):
            m(70, go, i % 4, ('open', 'happy'), 'tongue', blush=1, signs=(damp,), **oops)

        m.mood('dash')                                  # きらっ → ぐんと速く → ばんざい → にっこり
        for i, ms in enumerate((110, 110, 90, 70)):
            m(ms, go, i, 'spark', 'smile', dx=(0, 1, 2, 4)[i])
        for i in range(24):
            m(50, go, i % 4, 'spark', 'open', dx=6, signs=(('wind', i % 4), ('smoke', i % 4)))
        free = int(np.nonzero((go(0, hop=0).a[..., 3] == 255).any(1))[0][0]) - HIDDEN['running']
        high = max(3, min(6, free))                     # 背の高い相棒は、吹き出しにぶつからない高さまで
        for i in range(16):
            m(70, go, i % 4, 'happy', 'laugh', dx=3, hop=(0, high * 2 // 3, high, high // 3)[i % 4], hands=((-15, -17), (13, -17)) if 0 < i % 4 < 3 else ((-14, -14), (12, -14)), behind=True)
        for i in range(12):
            m(70, go, i % 4, 'happy', 'open', True, blush=1)

        m.mood('peek', small=True)                      # こちらを見て、手をふる（4 本足は、顔だけ）
        for i in range(8):
            m(70, go, i % 4, 'open', 'smile', True)
        for i in range(20):
            m(70, go, i % 4, 'happy', 'open', True, blush=1, hands=((-9, -5), (11, -11 if i % 4 < 2 else -8)))
        for i in range(4):
            m(70, go, i % 4, 'happy', 'open', True, blush=1)

    # -- 読書 --
    def reading(self, m):
        it, me, X = self.it, self.me, self.X
        tops = []
        it.read(extra=lambda d, top: tops.append(top))
        deep = max(0, tops[0] + me.mouth[1] - 30)       # 口の低い相棒は、本を下げるときに、もう少し下げる

        def read(eye='down', mouth='smile', nod=0, hop=0, t=0, drop=0, tilt=0, gaze=(0, 0), blush=0, wipe=None, signs=()):
            """drop … 本を下げるマス（顔が、下まで見える）、wipe … 涙をふく（1 右手で目を ／ 2 両手でほっぺを。こすっているところ 0・1）"""
            drop += deep * (drop > 0)

            def extra(d, top):
                d.eye = X, top + me.eye_y
                for name, *at in signs:
                    self.draw(d, top, name, *at)
            paws, k = wipe or (0, 0)
            if paws and len(me.eyes) < 2:               # 片目の相棒の右手は、お面に当たってしまう
                paws = 2
            y = self.cheek() + nod
            hands = (None, ((-9, -4 + me.float + drop), (5 + k, y - k)), ((-9, y + 1 + k), (7, y + 1 + k)))[paws]
            with wearing(me, gaze=gaze, blush=blush, tilt=tilt):
                return it.read(t, eye, None, nod, mouth, hop, hands=hands, extra=extra, reach=paws, drop=drop)

        low, lean = (self.bow(n, lambda k: read('shut', 'flat', k, drop=2, tilt=tilt), rim=True) for n, tilt in ((3, 0), (2, -1)))
        m.mood('doze', gate=8, night=3)                 # うとうと → 本が下がって、ぐうぐう → 鼻ちょうちんがはじけて、目がさめる → きょろきょろ → てへ
        m(560, read, 'half', 'flat', 1)
        m(460, read, 'doze', 'flat', 2, drop=1)
        m(220, read, 'half', 'flat', 1)
        m(560, read, 'doze', 'flat', 2, drop=1)
        m(420, read, 'shut', 'flat', low, drop=2)
        zed = self.at('reading', 'zed', *(read('shut', 'smile', lean, 0, i, 2, -1) for i in (0, 1)), more=(1, 3))
        for r, ms in ((1, 240), (2, 280), (3, 400), (4, 600), (3, 440), (4, 600), (3, 440), (4, 700)):
            big = r == 4
            m(ms, read, 'shut', 'smile', lean, 0, int(big), 2, -1, signs=(('bubble', r), moved(zed, 1, 3) if big else moved(zed, name='snore')))
        bang = self.at('reading', 'bang', *(read('wide', 'o', hop=i) for i in (0, 2)))
        m(110, read, 'wide', 'o', 0, 2, drop=1, signs=(('bubble', 0), bang))
        m(500, read, 'wide', 'o', drop=1, signs=(bang,))
        m(250, read, 'wide', 'flat', drop=1, gaze=(-1, 0))
        m(290, read, 'wide', 'flat', drop=1, gaze=(1, 0))
        m(560, read, 'open', 'wave', drop=1, blush=1, signs=(self.damp('reading', read()),))
        for i in range(4):
            m(230, read, 'happy', 'tongue', t=i % 2, drop=1, tilt=-1, blush=1)
        m(240, read)

        m.mood('laugh', gate=0)                         # くすっ → がまん → 大笑い → 涙をふく
        m(300, read, nod=1)
        m(460, read, 'wide', 'flat')
        for i in range(6):
            m(100, read, 'grit', 'cat', i % 2, 0, i % 2, 1, blush=1)
        for i in range(12):
            m(110, read, 'happy', 'laugh', i % 2, 1 - i % 2, i % 2, 2, blush=1, signs=(('tears', i % 4 // 2),))
        for i in range(4):
            m(180, read, 'happy', 'smile', drop=2, blush=1, wipe=(1, i % 2))
        note = self.at('reading', 'note', *(read('happy', 'open', i, 0, i, 1) for i in (0, 1)), more=(1, 1))
        for i in range(4):
            m(240, read, 'happy', 'open', i % 2, 0, i % 2, 1, blush=1, signs=(moved(note, i % 2, i % 2),))
        m(240, read)

        m.mood('moved', gate=8)                         # じーん → ほろり → 両手で涙をふく → にっこり。ハートがうかぶ
        m(380, read, 'open', 'flat')
        m(560, read, 'tear', 'flat', drop=1)
        for i in range(6):
            m(190, read, 'tear', 'wave', i % 2, 0, 0, 2, signs=(('drip', i % 3),))
        for i in range(4):
            m(180, read, 'shut', 'wave', drop=2, wipe=(2, i % 2))
        love = self.at('reading', 'love', *(read('happy', 'smile', 0, 0, i, 1) for i in (0, 1)), more=(0, 3))
        for i in range(4):
            m(270, read, 'happy', 'smile', 0, 0, i // 2, 1, blush=1, signs=(moved(love, 0, i) if i else moved(love, 2, 1, 'small'),))
        m(240, read)

        m.mood('peek', small=True)                      # 本を下げて、ちらっとこちらを見て、ほほえむ
        m(520, read, 'open', 'smile', drop=1)
        m(140, read, 'shut', 'smile', drop=1)
        m(560, read, 'open', 'smile', drop=1)
        for i in range(4):
            m(230, read, 'happy', 'open', i % 2, drop=1, blush=1)

    # -- 勉強（はじめと終わりは、行の書きはじめと同じ絵。ノートは白いまま） --
    def study(self, m):
        it, me = self.it, self.me
        rest = (-9, -1)                                 # 左のうでを、机に置いたまま
        chin = 4 - me.seat - me.neck + len(me.head) - me.mouth[1]      # 口がノートにかくれずに、しずめるマス
        low = max(1, chin)                              # 机につっぷすときに、しずむマス

        def desk(eye='down', mouth='smile', nod=0, hop=0, t=0, gaze=(0, 0), blush=0, tilt=0, sag=0, hands=None, pen=True, signs=(), behind=False):
            """sag … 机のほうへ、体がしずむマス、pen … えんぴつ。True 書いている ／ False ノートの上に置く ／ None 右手に持ち上げる、behind … うでを頭のうしろに描いて、手だけをのぞかせる"""
            if hands and hands[0] == rest:
                signs = (('paw',), *signs)
            if pen is not True:
                signs = (('pencil',) if pen is False else ('pen', *hands[1]), *signs)

            def extra(d, top):
                d.eye = it.X, top + me.eye_y
                for name, *at in signs:
                    self.draw(d, top, name, *at)
            for more in range(5):                       # 角や耳の先が、絵の上へ出るときは、その分だけ低くすわる
                with wearing(me, gaze=gaze, blush=blush, tilt=tilt, seat=me.seat + sag + more, mouth=(me.mouth[0], me.mouth[1] - (sag > max(0, chin)))):
                    d = it.write(0, eye, mouth, nod, 0, hop, t, pen is True, False, hands, extra, **({'behind': True} if behind else {}))
                if not d.a[0, :, 3].any():
                    return d

        m.mood('hmm', gate=24)                          # えんぴつが止まる →「？」と首をかしげる → えんぴつを持ったまま、ほっぺに手 → ひらめいて、書きはじめる
        m(260, desk, nod=1)
        m(420, desk, 'open', 'flat')
        m(180, desk, 'open', 'flat', tilt=-1, gaze=(1, -1))
        what = self.at('study', 'what', desk('open', 'flat', tilt=-1), more=(0, 1))
        for i in range(4):
            m(240, desk, 'open', 'flat', tilt=-1, gaze=(1, -1), signs=(moved(what, 0, i % 2),))
        m(130, desk, 'shut', 'flat')
        m(620, desk, 'open', 'wave', tilt=1, gaze=(-1, -1), hands=(rest, (8, -7)), pen=None)
        for i in range(4):
            m(300, desk, 'shut', 'wave', nod=i % 2, tilt=1, hands=(rest, (8, -7 + i % 2)), pen=None)
        bang = self.at('study', 'bang', *(desk('wide', 'o', hop=i, hands=(rest, (11, -10)), pen=None) for i in (0, 2)))
        m(140, desk, 'wide', 'o', hop=2, hands=(rest, (10, -9)), pen=None, signs=(bang,))
        m(150, desk, 'spark', 'open', hop=1, hands=(rest, (11, -10)), pen=None, signs=(bang,))
        m(620, desk, 'spark', 'open', hands=(rest, (10, -9)), pen=None, signs=(bang,))
        m(460, desk, 'happy', 'smile', blush=1)
        m(200, desk, nod=1)

        m.mood('yawn', gate=12, night=3)                # うとうと → ふぁ〜（なみだ）→ はっ → ほっぺを ぺちぺち → きりっ
        m(380, desk, nod=1)
        m(420, desk, 'half', 'flat', nod=1)
        m(460, desk, 'doze', 'flat', nod=2)
        m(260, desk, 'half', 'flat', nod=1)
        m(240, desk, 'half', 'o')
        m(150, desk, 'shut', 'yawn', nod=-1, pen=False)
        for i in range(4):
            m(260, desk, 'shut', 'gape', nod=i % 2 - 2, pen=False, signs=(('tears', i // 2),))
        m(150, desk, 'shut', 'yawn', nod=-1, pen=False, signs=(('tears', 1),))
        m(560, desk, 'half', 'wave', nod=1, pen=False, signs=(('tears', 0),))
        m(320, desk, 'wide', 'flat', pen=False)
        for i in range(8):
            m(110, desk, 'grit', 'o' if i % 2 else 'flat', blush=2, hands=((-10, -8), (7, -8)) if i % 2 else ((-13, -10), (11, -10)), pen=False, signs=(('pat', i % 2),))
        for i in range(6):
            m(180, desk, 'spark', 'smile', hop=int(i == 0), blush=1, hands=((-11, -5), (9, -5)), pen=False, signs=(('stars', i % 2),))
        m(200, desk, nod=1)

        m.mood('stretch')                               # えんぴつを置いて、のび〜 → ふにゃ、と机につっぷして、にっこり
        m(260, desk, nod=1)
        m(320, desk, 'open', 'flat')
        m(260, desk, 'shut', 'flat', nod=1, pen=False)
        m(150, desk, 'shut', 'flat', sag=1, hands=((-13, -7), (11, -7)), pen=False)
        for i in range(8):
            m(110, desk, 'grit', 'wave', hop=1, hands=((-15, -17 + i % 2), (13, -16 - i % 2)), pen=False, behind=True)
        m(440, desk, 'shut', 'open', hop=1, hands=((-15, -17), (13, -17)), pen=False, behind=True)
        m(100, desk, 'shut', 'o', sag=low // 3, hands=((-13, -8), (11, -8)), pen=False)
        m(100, desk, 'shut', 'o', sag=low - 1, pen=False, signs=(('huff', 0),))
        for i in range(6):
            m(360, desk, 'happy', 'smile', sag=low - i % 2, tilt=-1, blush=1, pen=False, signs=(('huff', 1 + i),) if i < 2 else ())
        m(180, desk, 'open', 'smile', sag=low // 2, pen=False)
        m(200, desk, nod=1)

        m.mood('peek', small=True)                      # こちらを見て、にっこり
        m(420, desk, 'open', 'smile')
        m(130, desk, 'shut', 'smile')
        m(420, desk, 'open', 'smile')
        for i in range(4):
            m(240, desk, 'happy', 'open', nod=i % 2, blush=1)
