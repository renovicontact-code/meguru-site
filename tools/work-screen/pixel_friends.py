"""作業用画面の相棒の絵。たまごっちのような、大きな粒のドット絵。

1 文字が 1 マス。色は、それぞれの相棒の色の表から選ぶ（'.' は、何もないところ）。
ふちどりは、置いたときに自動でつく。まわしたり、のばしたりはせず、部品を 1 マス単位で動かして、ポーズと動きを作る。"""

EDGE = '#33243f'


def art(text):
    return [row for row in text.strip('\n').split('\n')]


# ---- 顔。目は 2 × 3 マス ----
EYES = {
    'open': art("""
W#
##
ii"""),
    'shut': art("""
....
#..#
.##."""),
    'happy': art("""
.##.
#..#
...."""),
    'left': art("""
##..
..##
##.."""),
    'right': art("""
..##
##..
..##"""),
    'down': art("""
..
##
ii"""),
    # ここから下は、とちゅうのしぐさ（pixel_moods.py）の目
    'wide': art("""
W#
##
##
ii"""),                # びっくり
    'spark': art("""
####
#W##
###W
#ii#"""),              # きらきら
    'tear': art("""
W#
#W
BB"""),                # うるうる
    'half': art("""
####
.##.
.ii."""),              # ねむい
    'doze': art("""
....
####
.ii."""),              # もっとねむい
    'dot': art("""
..
##
##"""),                # ぽかん
    'swirl': art("""
.###
#..#
#.##
.#.."""),              # 目がまわる
}
EYES['swirl0'] = EYES['swirl']
for turn in (1, 2, 3):          # 'swirl0'〜'swirl3' … うずまきを、90 度ずつまわした目（続けて見せると、ぐるぐるまわる）
    EYES[f'swirl{turn}'] = [''.join(column) for column in zip(*EYES[f'swirl{turn - 1}'][::-1])]
# 大きな目を、いつもより何マス上から描くか（はちまきをまいているときは、そのふちにつながって、黒めがねに見えるので、上げない）
EYE_RISE = {'wide': 1, 'spark': 1, 'swirl0': 1, 'swirl1': 1, 'swirl2': 1, 'swirl3': 1}
# 眉を、いつもより何マス上げるか（ここにない目では、眉を描かない。ねむい目・うるうるの目・ぽかんの目は、つり上がった眉があると、怒って見える）
BROW_RISE = {'open': 0, 'down': 0, 'wide': 1, 'spark': 2}
MOUTHS = {
    'smile': art("""
#..#
.##."""),
    'open': art("""
####
#mm#
.##."""),
    'cat': art("""
#.#.#
.#.#."""),
    'flat': art("""
.##."""),
    'grit': art("""
.##.
#..#"""),
    # ここから下は、とちゅうのしぐさの口
    'o': art("""
.##.
#mm#
.##."""),
    'yawn': art("""
.##.
#mm#
#mm#
.##."""),
    'laugh': art("""
######
#mmmm#
.#mm#.
..##.."""),
    'wave': art("""
#.#.
.#.#"""),              # 照れ・困り
    'tongue': art("""
#..#
.##m
..mm"""),              # ぺろっ
    'pant': art("""
####
#mm#
.mm."""),              # はぁはぁ（舌を出す）
    'gape': art("""
..##..
.#tt#.
#tttt#
#mmmm#
.####."""),            # 大あくび（t … のどのおく）
}
# 口を、いつもより何マス上から描くか
MOUTH_RISE = {'gape': 1}


class Friend:
    """2 本足の相棒。部品の絵と、つける場所（顔の左上から）を持つ"""
    skin = 'A'          # うで・足の色
    paw = 'H'
    eyes = (4, 13)      # 顔の絵の中で、左目・右目の左上の x
    eye_y = 9
    mouth = (8, 12)
    cheeks = (2, 15)    # ほっぺの左上の x
    cheek_y = 12
    side = 3            # 横を向いたとき、目と口を右へ寄せるマスの数
    neck = 2            # 顔のいちばん下が、体にかぶさるマスの数
    fang = False
    crown = -1          # バーベルを持ち上げきる高さ（顔の絵のいちばん上から）
    float = 0           # 浮いている高さ
    four = False        # 4 本足で歩くか
    handless = False    # 手がないか（前足が羽になっている竜）。うでを描かず、道具も持たない
    wing_up = 0         # 羽を持ち上げる高さ（描く間だけ変える）
    gaze = (0, 0)       # 目を向ける先（描く間だけ変える）
    blush = 0           # ほっぺの赤さ。0 いつも ／ 1 照れ ／ 2 まっ赤（描く間だけ変える）
    tilt = 0            # 首をかしげる向き。1 右へ ／ -1 左へ（描く間だけ変える）
    lit = False         # 線だけの目（とじた目など）を、暗い毛の上では、明るい線で描くか（とちゅうのしぐさで使う）
    dim = {}            # 暗い毛の相棒の、目の描きかえ {目の名前: (絵, 何マス上から描くか, まわりを毛の色にするか)}（とちゅうのしぐさで使う。pixel_mood_parts.py の dim_eyes）
    seat = 0            # 机に向かうとき、低くすわるマスの数（角の先が、絵の上へはみ出さないように）
    body_x = -5         # 体の絵の左はし（体の真ん中から）
    rest = (7, 4)       # うでを下ろしているときの、手の位置（体の真ん中から横へ・地面から上へ）
    brow = None         # つり上がった眉の色（なければ、描かない）
    trunk = None        # 4 本足で歩くときの胴（なければ、共通の形）
    trot = (-20, False) # 4 本足で歩くときの、しっぽの位置と、左右を返すか

    def behind(self, d, x, top, t, look): pass

    def hat(self, d, x, y, t, look): pass

    def front(self, d, x, y, t, look): pass


class Forest(Friend):
    pal = {'i': '#6f9a2e', 'G': '#8fcf4a', 'g': '#5a9e38', 'L': '#c4ec78', 'C': '#fff3dc', 'A': '#8fcf4a', 'H': '#7a5540', 'P': '#f6b9a4', 'W': '#ffffff', 'Y': '#ffc93c', 'c': '#fff3dc', 'q': '#ff9c94'}
    head = art("""
.......GGGGGG.......
.....GGLLGGGGGG.....
...GGGLLGGGGLLGGG...
..GGGGGGGGGGGLLGGG..
.GGGGGGGGGGGGGGGGGG.
.GGGgGGGGGGGGGGgGGG.
.GGgCgGGGggGGGgCgGG.
.GgCCCgGgCCgGgCCCgG.
.gCCCCCgCCCCgCCCCCg.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
..CCCCCCCCCCCCCCCC..
....CCCCCCCCCCCC....""")
    ear = art("""
...GG
..GGG
.GGGg
GGGPg
GGPPg
GGPg.
GGgg.
.gg..""")
    sprout = [art("""
.LLL.........
GLLLL...GGGG.
GGLLLG.GLLLGG
.GGGGGGLLLGGG
...GGGgGGGGG.
......g......
......g......"""), art("""
.........GGG.
.LLLL...GLLGG
GLLLLG.GLLLGG
GGLLGGGLLGGG.
.GGGGGgGGG...
......g......
......g......""")]
    flower = art("""
.WW.
WYYW
WYYW
.WW.""")
    body = art("""
..WWYYWW..
.AAccccAA.
.AccccccA.
AAccccccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    tail = [art("""
......GG
.....GGG
.....Gg.
......g.
g....gg.
gg..gg..
.gggg..."""), art("""
.......G
.....GGG
.....GG.
.....g..
g....g..
gg..gg..
.gggg...""")]

    def behind(self, d, x, top, t, look):
        s = -1 if look else 1
        d.put(self.tail[t % 2], x + (5 if s > 0 else -13), self.base - 7, self, flip=s < 0)

    def hat(self, d, x, y, t, look):
        d.put(self.ear, x - 14, y + 4 + t % 2, self)
        d.put(self.ear, x + 9 - (1 if look else 0), y + 4 + t % 2, self, flip=True)
        d.put(self.sprout[t % 2], x - 6, y - 6, self)

    def front(self, d, x, y, t, look):
        d.put(self.flower, x - 8 + (1 if look else 0), y + 1, self)


class Animal(Friend):
    pal = {'i': '#e08a24', 'A': '#fbd9a0', 'a': '#f0b46c', 'O': '#f0a052', 'W': '#fffaf0', 'P': '#f8a8a0', 'Y': '#ffc23c', 'H': '#fffaf0', 'c': '#fffaf0', 'q': '#ffa294'}
    four = True
    trot = (-21, False)
    eye_y = 8
    head = art("""
........AAA.........
.......AAAAA........
....AAAAAAAAAAAA....
..AAAAAAAAAAAAAAAA..
.AAAAAAAAYAAAAAAAAA.
.AAAAAAAYYYAAAAAAAA.
.AAAAAAAAYAAAAAAAAA.
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAWWWWAAAAAAAA
WAAAWWWWWWWWWWWWAAAW
WWWWWWWWWWWWWWWWWWWW
.WWWWWWWWWWWWWWWWWW.
..WWWWWWWWWWWWWWWW..
....WWWWWWWWWWWW....""")
    ear = art("""
..aa.....
.aaAa....
.aAPAa...
aAPPPAa..
aAPPPPAa.
aAPPPPAAa
aAPPPPPAa
.aAPPPPAa
.aAAPPAAa
..aAAAAA.""")
    body = art("""
.WWWWWWWW.
AWWWWWWWWA
AAWWWWWWAA
AAccccccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    tail = [art("""
...WWWW...
.WWWWWOO..
WWWWOOOOO.
WWOOOOOOO.
WOOOOOOOOO
.OOOOOOOOO
.OOOOOOOO.
..OOOOOO..
....OOOO.."""), art("""
..........
..WWWWW...
.WWWWOOO..
WWWOOOOOO.
WWOOOOOOO.
WOOOOOOOOO
.OOOOOOOOO
..OOOOOOO.
....OOOO..""")]

    def behind(self, d, x, top, t, look):
        if look:
            d.put(self.tail[t % 2], x - 13, self.base - 10, self)
        else:
            d.put(self.tail[t % 2], x + 3, self.base - 10, self, flip=True)

    def hat(self, d, x, y, t, look):
        d.put(self.ear, x - 13, y - 6, self)
        d.put(self.ear, x + 4 - (1 if look else 0), y - 6, self, flip=True)


class Dragon(Friend):
    pal = {'i': '#ffb02e', 'R': '#ee5540', 'r': '#c93a34', 'A': '#ee5540', 'H': '#ffc83e', 'Y': '#ffcf48', 'y': '#e89a2c', 'C': '#ffe8c4', 'c': '#ffe8c4', 'w': '#ffb9a0', 'q': '#ff9a86'}
    fang = True
    crown = 1
    eye_y = 7
    cheek_y = 11
    head = art("""
......RRRRRRRR......
...RRRRRRYYRRRRRR...
..RRRRRRRYYRRRRRRR..
.RRRRRRRRYYRRRRRRRR.
.RRRRRRRRyyRRRRRRRR.
RRRRRRRRRRRRRRRRRRRR
RRRRRRRRRRRRRRRRRRRR
RRRRRRRRRRRRRRRRRRRR
RRRRRRRRRRRRRRRRRRRR
RRRRRRRRRRRRRRRRRRRR
RRRRRRCCCCCCCCRRRRRR
.RRCCCCCCCCCCCCCCRR.
.RCCCCCCCCCCCCCCCCR.
..CCCCCCCCCCCCCCCC..
....CCCCCCCCCCCC....""")
    horn = art("""
.YY...
YYY...
YYYY..
yYYYY.
.yYYYY
..yyYY""")
    spike = art("""
YYy
.Yy""")
    body = art("""
..RccccR..
.RRccccRR.
.RccccccR.
RRccccccRR
RRccccccRR
RRccccccRR
.RRccccRR.""")
    wing = [art("""
R......
RRR....
RwRRR..
RwwRwR.
.wwwwRR
..w.wwR"""), art("""
.......
RRR....
RwRRRR.
RwwRwwR
wwwwwwR
.w..w..""")]
    tail = [art("""
.....Y..
....YYY.
.....R..
R....RR.
RR..RRR.
RRRRRRR.
.RRRRR.."""), art("""
......Y.
.....YYY
......R.
R....RR.
RR..RRR.
RRRRRRR.
.RRRRR..""")]

    def behind(self, d, x, top, t, look):
        if look:
            d.put(self.tail[t % 2], x - 11, self.base - 7, self, flip=True)
            d.put(self.wing[t % 2], x - 11, top - 1, self)
        else:
            d.put(self.tail[t % 2], x + 3, self.base - 7, self)
            d.put(self.wing[t % 2], x - 12, top - 1, self)
            d.put(self.wing[t % 2], x + 5, top - 1, self, flip=True)

    def hat(self, d, x, y, t, look):
        d.put(self.horn, x - 11, y - 4, self)
        d.put(self.horn, x + 5, y - 4, self, flip=True)
        d.put(self.spike, x - 12, y + 7, self)
        d.put(self.spike, x + 9, y + 7, self, flip=True)


class Spirit(Friend):
    pal = {'i': '#5b7cf0', 'V': '#cdbcf6', 'v': '#a894e4', 'L': '#f3f0ff', 'B': '#c2e4fc', 'A': '#dcd0fb', 'H': '#dcd0fb', 'Y': '#ffcf5a', 'W': '#ffffff', 'c': '#f3f0ff', 'q': '#ffb0d4'}
    float = 3
    crown = 5
    eye_y = 13
    mouth = (8, 16)
    cheek_y = 16
    head = art("""
.....VVVV...........
...VVVVVVV..........
...VV..BVVV.........
...V...BVVVV........
.......VVVVVV.......
......VVVVVVVV......
.....VVVVVVBBVV.....
....VVVVVVVVVBVV....
...VVVVVVVVVVVVVV...
..VVVVVVVVVVVVVVVV..
.VVVVLLLLLLLLLLVVVV.
VVVLLLLLLLLLLLLLLVVV
VVLLLLLLLLLLLLLLLLVV
.VLLLLLLLLLLLLLLLLV.
.VLLLLLLLLLLLLLLLLV.
.LLLLLLLLLLLLLLLLLL.
.LLLLLLLLLLLLLLLLLL.
..LLLLLLLLLLLLLLLL..
....LLLLLLLLLLLL....""")
    body = [art("""
.LLLYYLLL.
.LLYBBYLL.
.LLLYYLLL.
..LLLLLL..
..VLLLLL..
...VLLLL..
....VVLL..
.....VV..."""), art("""
.LLLYYLLL.
.LLYBBYLL.
.LLLYYLLL.
..LLLLLL..
..LLLLLV..
..LLLLV...
..LLVV....
...VV.....""")]
    halo_back = art("""
.....YYYYYYYY.....
..YYY........YYY..
.Y..............Y.""")
    halo = art("""
Y................Y
Y................Y
.YY............YY.
...YYYYYYYYYYYY...""")

    def hat(self, d, x, y, t, look):
        d.put(self.halo_back, x - 9, y + 2, self, edge=None)

    def front(self, d, x, y, t, look):
        d.put(self.halo, x - 9, y + 5, self, edge=None)
        d.put(['.W.', 'WYW', '.W.'] if t % 2 else ['.Y.', 'YWY', '.Y.'], x + 6, y + 6, self, edge=None)


class First(Friend):
    pal = {'i': '#f0a020', 'W': '#fff6f2', 'w': '#ecd8dc', 'A': '#fff6f2', 'H': '#f8a8a4', 'N': '#ecd6b8', 'n': '#c9a98c', 'P': '#ffa6cc', 'B': '#94d0fa', 'V': '#c4a8f6', 'Y': '#ffdf78', 'M': '#9ae6c4', 'c': '#ffeccc', 'q': '#ffaaa8', 'o': '#ffb52c', 'b': '#4a9cf0', 'k': '#ff7a94', 'e': '#4cc08c'}
    four = True
    trot = (-20, True)
    fang = True
    head = art("""
......PPPYYBB.......
.....PPPYYYBBVV.....
...WPPPPYYBBBVVWW...
..WWWPPPYYBBWVVWWW..
.WWWWWPPYYBWWVWWWWW.
.WWWWWWWYYWWWWWWWWW.
WWWWWWWWYWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWW
.WWWWWWWWWWWWWWWWWW.
..WWWWWWWWWWWWWWWW..
....WWWWWWWWWWWW....""")
    eye_y = 7
    mouth = (8, 10)
    cheek_y = 10
    horn = art("""
..NNNN
.NNN..
NNN...
NNN...
nNNN..
.nNNN.
..nnNN""")
    mane = art("""
..PPP
PPPPP
.PPPP
..VVV
VVVVV
.VVVV
..BBB
BBBBB
.BBBB
..BB.""")
    body = art("""
.VVBBBBPP.
.WWWccWWW.
.WcobccWW.
WWckecccWW
WWccccccWW
WWccccccWW
.WWccccWW.""")
    wing = [art("""
.PP..........
PPPP.........
PPPPP..VV....
.PPPW.VVVV...
VVVWWWVVVVV..
VVVVWWWVVVWW.
.VVVWWWWWWWWW
BBBWWWWWWWWWW
BBBBWWWWWWWWW
.BBBWWWWWWWWW
..YYYWWWWWWWW
..YYYYWWWWWW.
....MMMWWWW..
.....MMMMW..."""), art("""
.............
.............
.PPPP........
PPPPPP.VVV...
PPPPWWVVVVV..
.VVVWWWVVVWW.
VVVVWWWWWWWWW
VVVWWWWWWWWWW
BBBBWWWWWWWWW
BBBWWWWWWWWWW
.YYYYWWWWWWWW
..YYYYWWWWWW.
...MMMMWWWW..
.....MMMMW...""")]
    tail = [art("""
.......PP
......PPV
......PVV
......VVB
.......BB
W......W.
WW....WW.
.WWWWWW..
..WWWW..."""), art("""
........P
.......PP
......PPV
......VVB
......VBB
W......W.
WW....WW.
.WWWWWW..
..WWWW...""")]

    def behind(self, d, x, top, t, look):
        d.put(self.tail[t % 2], x + 3, self.base - 9, self)
        d.put(self.wing[t % 2], x - 21, top - 9, self)
        d.put(self.wing[t % 2], x + 8, top - 9, self, flip=True)

    def hat(self, d, x, y, t, look):
        d.put(self.mane, x - 13, y + 1, self)
        d.put(self.mane, x + 8 - (1 if look else 0), y + 2, self, flip=True)
        d.put(self.horn, x - 9, y - 6, self)
        d.put(self.horn, x + 3, y - 6, self, flip=True)


# 笑顔のときに飛び出すハート（これだけは、背景と同じ細かさ）
HEART = art("""
.##.##.
#PW#PP#
#PPPPP#
#PPPPp#
.#PPp#.
..#p#..
...#...""")
HEART_PAL = {'#': '#8c5a98', 'P': '#ff9fc4', 'p': '#e87aa8', 'W': '#ffffff'}


# ---- 卵 ----
class Egg:
    pal = {'O': '#ff9c4c', 'Y': '#ffd84e', 'P': '#ff86b4', 'V': '#b07cf0', 'B': '#58aaf4', 'T': '#50d4c4', 'G': '#7cd66c', 'S': '#7a6cec', 'M': '#e88ce0', 'z': '#fff2c0', 'W': '#ffffff'}
    shape = art("""
.......OOOP.......
.....OOOOOPPP.....
....OWWOOOzPPP....
...YWWOOOzPPPPV...
...YWYOOOzPPPzV...
..YYYYYOOzPzzVVV..
..YYYYzzzzzVVVVV..
.GzYYzYYGGzVVVVVV.
.GGzzYYGGGzVVVVBB.
.GGGzYGGGzVVVVBBz.
GGGGzGGGTzVVBzzzBB
GTTTTzGGTTzzzBBBBB
TTTTTTzzTTzBBBBTTT
TTTTBBBBzzBBBTTTTT
zTTBBBBBBzBBTTTGGz
VzzBBBBBSSzTTGGGzS
VVVzzBBSSSzTGGGzSS
VVVVVzzSSSzGGzzSSS
.MVVVVVzSSzzzSSSS.
.MMVVVVVzzzSSSSVV.
..MMMVVVVzSSSVVV..
...MMMMVVzSVVVM...
.....MMMMzVMM.....
.......MMMM.......""")


FRIENDS = {'first': First, 'forest': Forest, 'animal': Animal, 'dragon': Dragon, 'spirit': Spirit}
