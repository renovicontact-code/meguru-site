"""作業用画面の相棒の絵：思春期の 48 種類（12 タイプ × 4 つの資産）。描き方と決まりは pixel_friends.py と同じ（1 文字が 1 マス）。

もとの絵（public/echo-art/adolescent/<タイプ>-<資産>-1.webp）を見たときに、同じ相棒だとわかる目印（髪・耳・角・羽・しっぽ・服・持ちもの）だけを残して、たまごっちのように簡単にする。
形の似ている部品（顔の輪郭・羽・耳など）は共通にして、色と組み合わせ、その相棒だけの部品で描き分ける。"""
from pixel_friends import Friend, art


def put_on(base, *parts):
    """部品 (絵, x, y) を、下の絵に重ねて 1 枚にする"""
    rows = [list(row.ljust(max(map(len, base)), '.')) for row in base]
    for part, x, y in parts:
        for j, row in enumerate(part):
            for i, c in enumerate(row):
                if c != '.' and 0 <= y + j < len(rows) and 0 <= x + i < len(rows[0]):
                    rows[y + j][x + i] = c
    return [''.join(row) for row in rows]


def swap(rows, **to):
    """絵の中の文字（色）を入れかえる"""
    if isinstance(rows[0], list):
        return [swap(one, **to) for one in rows]
    return [''.join(to.get(c, c) for c in row) for row in rows]


def flap(rows, down=1):
    """羽・耳・しっぽの、もう 1 コマ（ぜんたいを 1 マス動かす）"""
    blank = '.' * max(map(len, rows))
    return [rows, [blank] * down + rows[:-down] if set(rows[-1]) <= {'.'} else [blank] * down + rows]


class Teen(Friend):
    """部品を、つける場所の表で持つ相棒。表の 1 行は (絵, x, y, つけかた)。x は体の真ん中から左はしまで
    つけかた … 1 左だけ・そのまま／ 2 左右の両方（右は裏返す）／ w 羽（前を向くと両方、横を向くと後ろ側だけ）／ t しっぽ（前を向くと右、横を向くと後ろ側）。'-' をつけると、ふちどりなし"""
    back = ()       # 体の後ろ。y は、羽は体の上から、しっぽは地面から
    top = ()        # 顔の後ろ（耳・角・髪）。y は、顔の絵の上から
    fore = ()       # 顔の前（花・飾り・お面）
    trot = (-20, True)
    grow = ()       # 頭のてっぺんからのびる髪や頭巾の先。(絵, x, y)。間にふちどりの線が入らないように、顔の絵とひとつにする
    rise = 0        # そのぶん、顔の絵が上へのびたマスの数

    def __init_subclass__(cls):
        if 'grow' not in cls.__dict__:
            return
        cls.rise = n = max(-y for _, _, y in cls.grow)
        cls.heads = []
        for t in (0, 1):
            tall = ['.' * 20] * (n + len(cls.head))
            for rows, x, y in cls.grow:
                rows = rows[t] if isinstance(rows[0], list) else rows
                assert x >= -10 and x + max(map(len, rows)) <= 10, cls
                tall = put_on(tall, (rows, x + 10, y + n))
            cls.heads.append(put_on(tall, (cls.head, 0, n)))
        cls.head = cls.heads[0]
        cls.eye_y += n
        cls.cheek_y += n
        cls.crown += n
        cls.mouth = (cls.mouth[0], cls.mouth[1] + n)

    def place(self, d, items, x, y, t, look, turn=0):
        for rows, dx, dy, kind in items:
            rows = rows[t % 2] if isinstance(rows[0], list) else rows
            wide = max(map(len, rows))
            edge = {} if '-' not in kind else {'edge': None}
            mirror = x - dx - wide - (1 if look else 0)
            up = self.wing_up if kind[0] == 'w' else 0
            if kind[0] == 't':
                d.put(rows, x - dx - wide if look else x + dx, self.base + dy, self, flip=look, **edge)
            elif kind[0] == 'w':
                d.put(rows, x + dx, y + dy - up, self, **edge)
                if not look:
                    d.put(rows, mirror, y + dy - up, self, flip=True, **edge)
            else:
                d.put(rows, x + dx + (turn if look else 0), y + dy, self, **edge)
                if kind[0] == '2':
                    d.put(rows, mirror + (turn if look else 0), y + dy, self, flip=True, **edge)

    def behind(self, d, x, top, t, look):
        self.place(d, self.back, x, top, t, look)

    def hat(self, d, x, y, t, look):
        if self.grow:
            self.head = self.heads[t % 2]
        self.place(d, self.top, x, y + self.rise, t, look)

    def front(self, d, x, y, t, look):
        self.place(d, self.fore, x, y + self.rise, t, look, 1)
        self.hold(d, x, y + self.rise, t, look)

    def hold(self, d, x, y, t, look):
        """体の前にかかえるものなど、つける場所の表では書けない部品"""


# ---- 共通の部品 ----
# 顔：FACE（肌の色だけ）・FUR（毛並み A に、口もとの W）・SCALE（うろこ A に、あごの C）
FACE = art("""
......CCCCCCCC......
....CCCCCCCCCCCC....
...CCCCCCCCCCCCCC...
..CCCCCCCCCCCCCCCC..
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
..CCCCCCCCCCCCCCCC..
....CCCCCCCCCCCC....""")
FUR = art("""
......AAAAAAAA......
....AAAAAAAAAAAA....
..AAAAAAAAAAAAAAAA..
.AAAAAAAAAAAAAAAAAA.
.AAAAAAAAAAAAAAAAAA.
.AAAAAAAAAAAAAAAAAA.
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAWWWWAAAAAAAA
WAAWWWWWWWWWWWWWWAAW
.WWWWWWWWWWWWWWWWWW.
..WWWWWWWWWWWWWWWW..
....WWWWWWWWWWWW....""")
SCALE = art("""
......AAAAAAAA......
...AAAAAAAAAAAAAA...
..AAAAAAAAAAAAAAAA..
.AAAAAAAAAAAAAAAAAA.
.AAAAAAAAAAAAAAAAAA.
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAACCCCCCCCAAAAAA
.AACCCCCCCCCCCCCCAA.
.ACCCCCCCCCCCCCCCCA.
..CCCCCCCCCCCCCCCC..
....CCCCCCCCCCCC....""")
# 前髪：LEAVES（葉や花びらの、とがった先）・SWEEP（真ん中から分けた髪）・SPIKY（逆立った毛）
LEAVES = art("""
......GGGLGGGG......
....GGGLLGGGGLGG....
...GGGLGGGGGGGLGG...
..GGGLGGGGGGGGGLGG..
.GGGLGGGGGGGGGGGLGG.
.GGGGGGGGGGGGGGGGGG.
.GGGgGGGGgGGGGgGGGG.
.GGg.gGGg.gGGg.gGGG.
.Gg...gg...gg...gGG.
.g................g.""")
SWEEP = art("""
......GGGGGGGG......
....GGGGLLGGGGGG....
...GGGLLGGGGGGLGG...
..GGLLGGGGGGLLGGGG..
.GGLGGGGGGgLGGGGGGG.
.GLGGGGGGg.gGGGGGGG.
.GGGGGGGg...gGGGGGG.
.GGGGGg......gGGGGG.
.GGGg..........gGGG.
.GGg............gGG.
.Gg..............gG.
.g................g.""")
SPIKY = art("""
...G...GG...G..G....
...GG.GGGG.GG.GG....
..GGGGGLGGGGLGGG....
...GGGLLGGGLLGGGG...
....gGGGGgGGGGgG....
.....gGGg.gGGg......
......gg...gg.......""")

EAR_CAT = art("""
.A......
.AAA....
AAPAA...
AAPPAA..
AAPPPAA.
.AAPPPAA
..AAAAAA""")
EAR_LEAF = art("""
GG.......
GLGGG....
.GLLGGGG.
.gGGLLGGG
..gGGGGGG
...gPPGGG
.....PPGg""")
EAR_DROOP = art("""
.....GG
...GGGG
..GGLGG
.GGLGGg
.GLGGGg
GGLGGg.
GGGGPg.
PGGPP..
PPPPP..
.PPP...
..P....""")

BODY = art("""
.AAccccAA.
.AccccccA.
AAccccccAA
AAccccccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
TAIL_FIN = art("""
.....Y...
....YYY..
...YYYYY.
.....Y...
A....AA..
AA..AAA..
AAAAAAA..
.AAAAA...""")
TAIL_PUFF = art("""
....TTTT..
..TTTTTTT.
.TTTUUTTTT
.TTUUUUTTT
TTTUUUUTTT
TTUUUUUTT.
TTUUUUTTT.
.TTUUTTT..
..TTTT....""")
# 羽：BAT（ドラゴンの膜の羽。V 骨・w 膜・x 膜の明るいところ）・FEATHER（鳥の羽）・FLY（ちょうの羽。V ふち・w 地・x もよう）・PETAL（花びらの羽）
BAT = [art("""
V...........
VVV.........
VwVVV...VV..
VxwVVVVVVVV.
VxxwVxwVVVVV
VxxwwVxwwVVV
.xxwwwVxwwVV
.xxwwwwVwwVV
..xx.wwwwwV.
..x...wwww..
.......ww..."""), art("""
............
............
VVVV....VV..
VxwVVVVVVVV.
VxxwwVxVVVVV
VxxwwwVxwVVV
xxxwwwwVwwVV
xxxwwwwwVwVV
xx.wwwwwwwV.
x...ww.www..
........w...""")]
FEATHER = [art("""
FF..........
FFFF........
fFFFFF......
.FFFFFFF....
fFfFFFFFFF..
.FFfFFfFFFFF
.fFFfFFfFFFF
..FFFfFFfFFF
..fFFFfFFFFF
....fFFFfFF.
......fFFF.."""), art("""
............
FFF.........
FFFFF.......
fFFFFFFF....
.FFfFFFFFF..
fFFFfFFfFFFF
.FFFFfFFfFFF
.fFFFFfFFfFF
..fFFFFfFFFF
....fFFFfFF.
......fFFF..""")]
# 首に巻くマフラー（R 地・r 影・Y 留め金）と、うしろになびく端
SCARF = art("""
RRR..........RRR
rRRRRRRYYRRRRRRr
..rrrrrYYrrrrr..""")
SCARF_END = [art("""
RR...
RRRR.
.rRRR
RRRRR
Rr..."""), art("""
.....
RRR..
.rRRR
RRRRR
.Rr..""")]
FLY = [art("""
VVV..........
VwwVV........
VwxwwVV......
VwwxxwwVV....
.VwwwxxwwVV..
.VwwwwwxwwwVV
..VwwwwwwwwwV
...VVwwwwwwwV
..VyyyywwwwVV
.VyyxyyyywVV.
.VyxxyyyyVV..
.VyyyyyVV....
..VVVVV......"""), art("""
.............
..VVV........
.VwwwVV......
.VwxwwwVV....
.VwwxxwwwVV..
..VwwwxxwwwVV
..VwwwwwwwwwV
...VVwwwwwwwV
...VyyyywwwVV
..VyyxyyyyVV.
..VyxyyyyV...
...VyyyVV....
....VVV......""")]
PETAL = [art("""
.PP..........
PPPPP........
PpppPPP......
PPpppppPP....
.PPpppppPPP..
PP.PPpppppPP.
PPPPPPpppppPP
PpppppPPPppPP
.PPpppppppPPP
..PPPPPppppP.
..PPppppPPP..
...PPPPPP....
.....PP......"""), art("""
.............
.PPPP........
.PppPPPP.....
.PPpppppPP...
P.PPpppppPPP.
PPPPPpppppPP.
PppPPPPpppPPP
PPpppppPPppPP
.PPPppppppPPP
...PPPPppppP.
...PppppPPP..
....PPPP.....
.............""")]


# ---- 森系：こだち ----
class KodachiFinancial(Teen):
    """葉っぱの耳と小枝、金貨のついた輪のしっぽ"""
    pal = {'i': '#e8901e', 'A': '#ecc78e', 'C': '#fff0d6', 'W': '#fff0d6', 'c': '#fff0d6', 'H': '#8c5a36', 'G': '#7cc84c', 'g': '#4d9a3a', 'L': '#c8ee84', 'P': '#ffb48e', 'a': '#a8703e', 'Y': '#ffc93c', 'y': '#f0a02c', 'q': '#ff9c80', 'T': '#c08a50'}
    seat = 1
    head = put_on(FUR, (art("""
.......T..T.......
......TT..TT......
.....T.T..T.T.....
......T....T......"""), 1, 1))
    twig = art("""
..GG.......
.GLGG...GG.
GGLGg..GLGG
.GGg.a.GGGg
...a.a..gg.
...aaa.a...
....aaaa...
.....aa....
.....aa....""")
    ring = art("""
....GG........
...GGaaaa.....
..aaYYaaaaG...
.aaYYYYa.aGG..
GaaaYY....aa..
Gaa........aa.
YYa.........a.
YYYa.......YY.
YYa.......YYYY
.aa.......aYY.
.GaYY....aa...
.aYYYY..aaa...
..aYYaaaaG....
....aaaaGG....""")
    body = put_on(swap(BODY), (art("""
.GG.PP.GG.
gGGGGGGGGg
.gG.YY.Gg.
...YYYY...
....YY...."""), 0, 0))
    back = ((flap(ring), 7, -15, 't'),)
    top = ((flap(EAR_LEAF), -18, 5, '2'), (twig, -6, -7, '1'))


class KodachiHuman(Teen):
    """綿の雲に乗った紺色の子。耳は綿のかたまり"""
    pal = {'i': '#f0a63a', 'A': '#41597f', 'a': '#2f4263', 'W': '#fff6ea', 'w': '#e2d8d4', 'c': '#fff6ea', 'H': '#41597f', 'G': '#a9d3b4', 'g': '#7fb394', 'L': '#d8f0d8', 'b': '#9a5a34', 'Y': '#ffd15c', 'q': '#f2a49c'}
    float = 1
    brow = '#26344f'
    head = put_on(FUR, (art("""
......G..GG.......
.....GGGGLGG......
....GGLLGGLGGG....
.....GGLGGGGg.....
......gGGgGg......
.......gg.g.......
.........Y........"""), 1, 0))
    tuft = art("""
...GG..
.GGLLG.
GGLGGGG
gGGLGGg""")
    cotton = art("""
..WWWW...
.WWWWWWW.
WWWwWWWWW
WWWWWWwWW
WWwWWWWWW
bWWWWWWbb
.bbWWWbb.
..bbbbb..""")
    body = [art("""
......AAWWWWWWAA......
...WWWAAWWWWWWAAWWW...
.WWWWWWWWWWWWWWWWWWWW.
WWWWwWWWWWWWWWWwWWWWWW
WWwwWWWWWwWWWWWWwwWWWW
WWWWWWwwWWWWWWwWWWWbWW
.wWWWWWWWWwwWWWWWWbbb.
...wwWWWwwWWWwwWWwwb..""")] * 2
    body_x = -11
    rest = (6, 7)
    grow = ((tuft, -4, -3),)
    top = ((cotton, -15, -4, '2'),)


class KodachiRelationship(Teen):
    """青い葉っぱの帽子とマント、桃色の花、光るハート"""
    pal = {'i': '#e8901e', 'A': '#ecd2ac', 'C': '#fff2de', 'W': '#fff2de', 'c': '#fff2de', 'H': '#8c5a36', 'G': '#6f9fd4', 'g': '#4570ac', 'L': '#b4d6f4', 'P': '#ffa9a0', 'Y': '#ffb52e', 'b': '#a8764a', 'd': '#7d5334', 'q': '#ff9c80'}
    crown = 0
    head = put_on(FUR, (art("""
......GGGGGGGG......
....GGGGLLGGGGGG....
..GGGGLLGGGGLLGGGG..
.GGGLLGGGGLLGGGGGGG.
.GGLGGGGLLGGGGGLLGG.
GGGGGLLLGGGGLLLGGGGG
gGGGGGGGGGGGGGGGGGGg
.gggggggggggggggggg."""), 0, 0))
    curl = art("""
.....GGG.
...GGLLGG
..GGLgg.G
.GGLGG...
GGLGGGG..""")
    flower = art("""
.PP.
PYYP
PYYP
.PP.""")
    ball = art("""
...bbbb..
.bbdbbGb.
bbGbbdbbb
bdbbGGbbb
bbbdbbbdb
bGbbbdbGb
.bbdbbbb.
..bbbbb..""")
    body = art("""
.GGYYYYGG.
GLGOYYOGLG
GGgcYYcgGG
GLgccccgLG
GGgccccgGG
gGgccccgGg
.gAccccAg.""")
    pal['O'] = '#ff9a3c'
    back = ((ball, 4, -9, 't'),)
    grow = ((curl, -2, -5),)
    top = ((flap(EAR_LEAF), -18, 6, '2'),)
    fore = ((flower, -11, 4, '1'), (flower, 7, 4, '1'))


class KodachiExperience(Teen):
    """岩のよろいの体に、燃えるような葉っぱのたてがみ"""
    pal = {'i': '#f0a024', 'A': '#8b94a8', 'a': '#646c82', 'W': '#f6f0e6', 'c': '#f6f0e6', 'H': '#4c5264', 'P': '#55627e', 'R': '#ff7a2c', 'r': '#d8481f', 'O': '#ffb052', 'M': '#8fae3a', 'B': '#4470b4', 'b': '#2f5290', 'L': '#8fb4e6', 'T': '#a88a68', 'q': '#f8a48c'}
    brow = '#3d4256'
    seat = 1
    head = put_on(FUR, (art("""
......RRORRR......
.....RRORRORR.....
....RRORRORRRR....
.....rRRORRRr.....
......rRORr.......
.......rRr........
........r........."""), 1, 0), (art("""
a..............a
aa............aa"""), 2, 6))
    mane = [art("""
......RR....RR...
.RR..RORR..RORR..
.RORRRORRRRRORR..
..RRORRRORRRORRRR
..RRRORRORRORRORR
.RRRRRORRORRORRR.
.rRRRRRRRRRRRRRr."""), art("""
.......RR....RR..
..RR..RORR..RORR.
..RORRRORRRRORR..
..RRORRRORRRORRR.
.RRRRORRORRORRORR
.RRRRRORRORRORRR.
.rRRRRRRRRRRRRRr.""")]
    cheek = art("""
..RR.
.RORR
RORRR
.RROR
RRORR
.RORR
RRRR.
.rR..""")
    ear = swap(EAR_CAT)
    leafy = art("""
...BBB...
..BBLBB..
.BBLBBBb.
BBLBBBbb.
BBBBBbb..
.BbTTb...
...TT....
....TT...
MM..TT...
.TTTTM...
..TTT....""")
    body = art("""
.aARWWRAa.
aAAWRRWAAa
aAWWORWWAa
AAaWOOWaAA
AaAWWWWAaA
MAaAWWAaAM
.aAA..AAa.""")
    back = ((flap(leafy), 4, -11, 't'),)
    grow = ((mane, -9, -5),)
    top = ((cheek, -13, 5, '2'), (ear, -13, -2, '2'))


# ---- 森系：むし ----
class MushiFinancial(Teen):
    """若葉の触角と、ふちが藤色の、みどりのちょうの羽"""
    pal = {'i': '#d6b01e', 'A': '#8cc540', 'a': '#53882c', 'G': '#7dbb3a', 'g': '#4a8428', 'L': '#cbea7c', 'C': '#fbf3cf', 'c': '#fbf3cf', 'H': '#57443c', 'V': '#c9a9e8', 'w': '#4aa37c', 'x': '#fff0b4', 'y': '#8fd0a0', 'Y': '#ffcf4a', 'q': '#f3c0a0'}
    brow = '#3f6a24'
    head = put_on(FACE, (LEAVES, 0, 0), (art("""
.......GLLG.......
.......GLLG.......
........LL........
........LL........"""), 1, 3))
    feeler = [art("""
.LLLL...
LGGGGG..
.gGg.GG.
......g.
......gg
.......g
.......g"""), art("""
........
.LLLL...
LGGGGGG.
.gGg..g.
......gg
.......g
.......g""")]
    collar = art("""
GG......
LGGG....
.gGGG...
..gGGg..""")
    body = art("""
gGAcYYcAGg
.GAccccAG.
.gAccccAg.
AgAAccAAgA
GGGAccAGGG
GgGGAAGGgG
.g.GggG.g.""")
    back = ((FLY, -20, -7, 'w'),)
    top = ((feeler, -9, -7, '2'), (collar, -14, 4, '2'))


class MushiHuman(Teen):
    """長くそりあがった 1 本角の、赤いかぶとむし"""
    pal = {'i': '#f0a420', 'A': '#d8402c', 'a': '#a02a24', 'G': '#e24a30', 'g': '#a62c26', 'L': '#ff8a5c', 'C': '#fbe9cc', 'c': '#fbe9cc', 'H': '#4a3a38', 'k': '#4a3a38', 'V': '#c83628', 'w': '#ec5a3c', 'x': '#ff9a6e', 'y': '#f3dfae', 'Y': '#ffd05a', 'q': '#f6a88a'}
    brow = '#7c2320'
    crown = 0
    seat = 2
    head = put_on(FACE, (LEAVES, 0, 0), (art("""
GG..............GG
gGG............GGg
.gGG..........GGg.
..gG..........Gg.."""), 1, 8))
    horn = art("""
.......GG
......GGg
G....GGg.
GG..GGg..
.GGGGg...
..GLGg...
..GLGg...
..GLGg...
.GGLGGg..""")
    spike = art("""
GG.....
.GGG...
..LGGG.
..gGLGG
...gGGG""")
    shell = [art("""
VVV..........
VwwVVV.......
.VxwwwVVV....
.VxxwwwwwVV..
..VxxwwwwwwVV
..VVxxwwwwwwV
...yVVxwwwwwV
..yyyyVVwwwVV
.yyxyyyyVVVV.
.yxxyyyyyy...
..yyyyy......"""), art("""
.............
VVVV.........
VwwwVVV......
.VxwwwwVVV...
..VxxwwwwwVV.
..VVxxwwwwwVV
..yyVVxwwwwwV
.yyyyyVVwwwVV
yyxyyyyyVVVV.
yyxxyyyyy....
.yyyyy.......""")]
    body = art("""
.GAAccAAG.
GGkccccKGG
gGkcRRckGg
AkkcRRckkA
AAkcYYckAA
GAAkYYkAAG
.GAA..AAG.""")
    pal['K'] = '#4a3a38'
    pal['R'] = '#e24a30'
    back = ((shell, -20, -6, 'w'),)
    top = ((spike, -14, 3, '2'),)
    fore = ((horn, -3, -8, '1'),)


class MushiRelationship(Teen):
    """すみれ色の花びらの髪と、先が光る触角、紺と桃色の羽"""
    pal = {'i': '#f0a024', 'A': '#8a78cc', 'a': '#5c4b9c', 'G': '#b49cec', 'g': '#7f66c6', 'L': '#e6dafc', 'C': '#fbeedd', 'c': '#fbeedd', 'H': '#4e3b4c', 'V': '#3f3a86', 'w': '#6353b4', 'x': '#ffd98a', 'y': '#ff9ec4', 'Y': '#ffd65c', 'P': '#ff8fc0', 'q': '#f8a8b8'}
    brow = '#53409a'
    seat = 1
    head = put_on(FACE, (LEAVES, 0, 0))
    feeler = [art("""
.YY.....
YYYY....
.YYg....
...gg...
....gg..
.....g..
.....gg.
......g."""), art("""
........
.YY.....
YYYY....
.YYgg...
....gg..
.....g..
.....gg.
......g.""")]
    petal = art("""
GG.....
LGGG...
.gGGGG.
..gLGGG
.GGGGgG
..gGGGg""")
    body = art("""
.GAAccAAG.
gGAcPPcAGg
.aAPPPPAa.
AaAcPPcAaA
AAacccca.A
GgAAccAAgG
.gGA..AGg.""")
    body[4] = 'AAaccccaAA'
    back = ((FLY, -20, -7, 'w'),)
    top = ((feeler, -9, -8, '2'), (petal, -14, 3, '2'))


class MushiExperience(Teen):
    """深紅の角と、花びらの羽、金のマイク"""
    pal = {'i': '#b7c024', 'A': '#e85a8c', 'a': '#b8326a', 'G': '#ff7eaa', 'g': '#d8477e', 'L': '#ffc0d6', 'C': '#fff0e6', 'c': '#fff0e6', 'H': '#6a4038', 'R': '#d8245c', 'r': '#a01848', 'P': '#ff9ec6', 'p': '#ffd6e6', 'Y': '#ffce56', 'y': '#e09a2c', 'q': '#ff9eb0'}
    seat = 1
    head = put_on(FACE, (LEAVES, 0, 0))
    horn = art("""
RR......
RRR.....
.RRR....
.RRR....
.rRRR...
..RLRR..
..rRLRR.
...rRRRR
....rrRR""")
    petal = art("""
GG....
LGGG..
.GLGGG
.gGGGG
GGGLGG
.gGGg.""")
    mic = art("""
.YYY
YyYY
YYYy
.YYH
..HH""")
    body = art("""
..GccccG..
.GGcPPcGG.
..AAccAA..
.GRAAAARG.
GLRGLLGRLG
GRLGRRGLRG
RR.GGGG.RR""")
    back = ((PETAL, -20, -7, 'w'),)
    top = ((horn, -12, -7, '2'), (petal, -13, 4, '2'))
    fore = ((mic, 8, 13, '1'),)


# ---- 森系：花 ----
class HanaFinancial(Teen):
    """すいせんの花の髪と、長くたれたオレンジの耳"""
    pal = {'i': '#22a088', 'A': '#ffb24a', 'G': '#ffd84e', 'g': '#f2a02c', 'L': '#fff2a4', 'C': '#fff6e4', 'c': '#fff6e4', 'P': '#ff8f3a', 'O': '#ff8a2c', 'Y': '#ffe680', 'H': '#f28a34', 'E': '#7cb84c', 'e': '#4f8c3a', 'y': '#e07a1c', 'q': '#ffa68c'}
    fang = True
    head = put_on(FACE, (LEAVES, 0, 0))
    flower = art("""
...YY.YY.
.YYYYYYYY
.YYOOOYY.
YYOyyyOYY
YYOyOyOYY
YYOyyyOYY
.YYOOOYY.
YYYYYYYY.
.YY.YY...""")
    swirl = art("""
...GGG...
..GLLGGG.
.GLGGGGGG
GGLGGG.gG
GLGGG....
GGGGGG...""")
    vine = art("""
....YY...
..YYOOYY.
..YOOOOY.
..YYOOYY.
....EY...
....EE...
.....EE..
E....EE..
EE..EE...
.EEEE....""")
    leaf = swap(EAR_DROOP)
    body = art("""
.EEYYYYEE.
.GGccccGG.
GGccccccGG
.AccccccA.
AAOccccOAA
AOAAccAAOA
.AOAAAAOA.""")
    back = ((flap(vine), 4, -10, 't'),)
    grow = ((swirl, -3, -5),)
    top = ((flap(leaf), -15, 5, '2'),)
    fore = ((flower, -13, -2, '1'),)


class HanaHuman(Teen):
    """青みどりの葉っぱの髪と、先が桃色の大きな葉の耳"""
    pal = {'i': '#22a088', 'A': '#3f9c84', 'G': '#4cb890', 'g': '#2c806c', 'L': '#a6e6b8', 'C': '#fff4e6', 'c': '#fff4e6', 'P': '#ffb8a4', 'p': '#ffe0d2', 'Y': '#ffcf4a', 'H': '#2f7f68', 'E': '#4c9a5c', 'q': '#ffa49c', 'h': '#8fe08c'}
    fang = True
    head = put_on(FACE, (LEAVES, 0, 0))
    ear = [art("""
.PP........
PpPPLL.....
PPPPGLLL...
.PPGGGGLLG.
..PGGgGGGGG
...gGGGgGGG
.....ggGGGg"""), art("""
...........
.PPP.......
PpPPGLL....
PPPGGGLLLG.
.PPGgGGGGGG
...gGGGgGGG
.....ggGGGg""")]
    flower = art("""
..PP.PP..
.PpPPPpP.
PPppYppPP
PPpYYYpPP
.PPpYpPP.
.PpPPPpP.
..PP.PP..""")
    tulip = art("""
..P.P.P..
.PpPpPpP.
.PpppppP.
.LPpppPL.
..LLLLL..
....E....
E...EE...
EE..EE...
.EEEE....""")
    crest = art("""
...LG....
.LGGGLG..
GGLGGGLGG""")
    body = art("""
.GLGGGGLG.
.gGhhhhGg.
.AchhhhcA.
AAcchhccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    back = ((flap(tulip), 4, -9, 't'),)
    grow = ((crest, -5, -2),)
    top = ((ear, -20, 2, '2'),)
    fore = ((flower, 3, -3, '1'),)


class HanaRelationship(Teen):
    """足もとまで長い桃色の髪と、ハートの形のつる"""
    pal = {'i': '#22a088', 'A': '#6aa65a', 'G': '#ffa9b4', 'g': '#ec7488', 'L': '#ffe0e2', 'C': '#fff4ea', 'c': '#fff4ea', 'P': '#ff7690', 'p': '#ffc4cc', 'Y': '#ffcf4a', 'H': '#4f8a48', 'E': '#5c9c4c', 'e': '#8cc46c', 'q': '#ff9ca4'}
    fang = True
    head = put_on(FACE, (SWEEP, 0, 0), (art("""
.......EE.....
.....EEeEEE...
....EEeEEEEE.."""), 4, 0))
    lock = [art("""
...GGG
..GGLG
.GGLGG
.GLGGg
GGLGG.
GLGGg.
GGGG..
gGGG..
.PGGG.
.PPGG.
..PPG.
.PPP..
PP...."""), art("""
...GGG
..GGLG
.GGLGG
.GLGGg
GGLGG.
GLGGg.
GGGG..
.GGGG.
.PGGG.
PPPG..
.PPP..
..PPP.
....PP""")]
    whisk = art("""
..GG....
.GG.....
GGG...GG
GLGG.GG.
.GLGGG..
..GLGGG.""")
    flower = art("""
.PP.PP.
PPpPpPP
PpYYYpP
.PYYYP.
PpYYYpP
PPpPpPP
.PP.PP.""")
    heart = art("""
.GG...GG.
GEEG.GEEG
E..EPE..E
E..PYP..E
E...P...E
.E.....E.
.EE...EE.
..E..EE..
....EE...
E..EE....
EEEE.....""")
    body = art("""
.EEPEEPEE.
.GeccccEG.
GGeccccEGG
AGccccccGA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    back = ((flap(heart), 10, -19, 't'),)
    grow = ((whisk, -5, -5),)
    top = ((lock, -14, 6, '2'),)
    fore = ((flower, -12, 0, '1'),)


class HanaExperience(Teen):
    """紫と青の花びらをかぶったような頭と、青い花のしっぽ、地図"""
    pal = {'i': '#22a088', 'A': '#4f8a56', 'G': '#6b62c8', 'g': '#473f9a', 'L': '#a9a4f0', 'C': '#fff4e6', 'c': '#fff4e6', 'P': '#3f9a86', 'H': '#37683f', 'E': '#4c8c4c', 'e': '#8cc46c', 'B': '#5a7ae0', 'b': '#9cb8ff', 'Y': '#ffcf4a', 'O': '#f0d8a4', 'q': '#ffa49c'}
    fang = True
    head = put_on(FACE, (art("""
......GGGGGGGG......
....GGLGGGGLGGGG....
..GGGLGGgGGGLGGGGG..
.GGGLGGgGGgGGLGGGGG.
.GGLGGgGGGGgGGLGGGG.
GGGGGgGGLLGGgGGGGGGG
GGGGgGGGLLGGGgGGGGGG
gGGg.gGGLLGGg.gGGGGg
.Eg...gGGGGg...gGgE.
.E.....gGGg.....gEE.
.........g.........."""), 0, 0))
    curl = art("""
..OOOO.
.OOOOOO
OOO..OO
OO.....
YOO....
.GGG...""")
    petal = [art("""
...GGGG
.GGLGGG
GGLGGGg
GPGGGg.
PPGGg..
PPPg...
.P....."""), art("""
....GGG
..GGLGG
.GGLGGg
GGPGGg.
GPPGg..
PPPg...
.PP....""")]
    flower = art("""
.B..B..B.
.BBbBbBB.
..bbYbb..
BBbYYYbBB
..bbYbb..
.BBbBbBB.
.B..E..B.
....EE...
E..EE....
EEEE.....""")
    body = art("""
.gGGYYGGg.
.EEcYYcEE.
.AccccccA.
AAccccccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    back = ((flap(flower), 4, -10, 't'),)
    top = ((petal, -14, 4, '2'), (curl, -3, -6, '1'))


# ---- 獣系：もうじゅう ----
class MoujuuFinancial(Teen):
    """4 本足の黒い獅子。赤と金のたてがみ、宝石のしっぽ、金のメダル"""
    pal = {'i': '#4fa4f6', 'A': '#54464e', 'a': '#3c3038', 'W': '#fff0e0', 'c': '#fff0e0', 'H': '#ffcb52', 'R': '#c8342c', 'r': '#8e2226', 'O': '#ffb03c', 'P': '#e8a898', 'Y': '#ffcf4a', 'T': '#ff9a2e', 'U': '#ffe08a', 'q': '#ff938a'}
    brow = '#2a1f26'
    four = True
    head = put_on(FUR, (art("""
......RRORRR........
....RRRORROORRR.....
..RRRORRRORRRORRR...
.RRRORRrRORRrRRORRR.
.RRrrRRr.RRr.RRrrRR.
.Rr...rr..r...r..rR."""), 0, 0))
    ear = art("""
.AAA..
AAPAA.
APPPAA
APPPPA
.APPAA
..AAA.""")
    flame = [art("""
....O....OO..
.O.RR.O.RR...
.RRRORRRRORR.
RRORRRORRRORR"""), art("""
.....O....OO.
..O.RR.O.RR..
.RRRORRRRORR.
RRORRRORRRORR""")]
    mane = [art("""
...RR
.ORRR
RRROR
.RRRR
ORRRO
RRORR
.RRRR
ORROR
.RRRR
..ORR"""), art("""
..ORR
.RRRR
ORROR
RRRRR
.RRRO
ORORR
RRRRR
.RROR
.ORRR
..RRR""")]
    body = art("""
RRRWWWWRRR
RRWYYYYWRR
ARWYUUYWRA
AAWYYYYWAA
RAAWYYWAAR
AARAAAARAA
.AAAAAAAA.""")
    trunk = art("""
..RAAAARAAAA......
.RRRAARRAAAAAAAAA.
ARAAARRAAAAAAAAAAA
AAAAARAARAAAAAAAAA
.WWWWWWWWWWWWWWWW.""")
    tail = flap(art("""
......TT..
....TTUTT.
...TTUUUTT
...TUUTUUT
...TTUUUTT
A...TTUTT.
RA...RRR..
RRA.RRR...
.AAAAR...."""))
    back = ((tail, 4, -10, 't'),)
    grow = ((flame, -7, -3),)
    top = ((mane, -13, 5, '2'), (ear, -12, -2, '2'))


class MoujuuHuman(Teen):
    """もじゃもじゃの大きな赤いたてがみに、葉っぱの冠、みどりのマント"""
    pal = {'i': '#36a0f0', 'A': '#6a5e62', 'a': '#4a4046', 'W': '#fff2e4', 'c': '#fff2e4', 'H': '#fff2e4', 'R': '#d8382c', 'r': '#96242a', 'L': '#ff6a4c', 'P': '#f6bca8', 'Y': '#ffcf4a', 'y': '#d89a2c', 'G': '#3f9c54', 'g': '#2a7040', 'E': '#58d06c', 'q': '#ff938a', 'K': '#54484e'}
    fang = True
    seat = 1
    head = put_on(FUR, (art("""
......RRRRRRRR......
....RLRRrRRRRLRR....
..RRRRrRRLRRrRRRRR..
.RRLRRRRRrRRRRRLRRR.
.RRRRrRRRRRRrRRRRRR.
.RRrRRR.rRRr.RRRrRR.
RRRRr....rr....rRRRR
RRr..............rRR
RR................RR
Rr................rR"""), 0, 0))
    curls = [art("""
......RRR..RRRR......
....RRLRRRRRRLRRR....
..RRRRRRrRRRrRRRRRR..
.RRLRrRRRRRRRRRrRLRR.
.RRRRRRRLRRRLRRRRRRR."""), art("""
.......RRRR..RRR.....
....RRRLRRRRRRLRRR...
..RRRRRRrRRRrRRRRRR..
.RRLRrRRRRRRRRRrRLRR.
.RRRRRRRLRRRLRRRRRRR.""")]
    fluff = [art("""
..RRR.
.RRLRR
RRRRRR
RLRRrR
RRRrRR
.RRRRL
RRLRRR
RRRRRr
RrRRLR
.RRRRR
RRLRRR
.RRRRR
..RRRR"""), art("""
...RRR
.RRRLR
RRLRRR
RRRRrR
.RRrRR
RRRRRL
RLRRRR
RRRRRr
.RrRLR
RRRRRR
RRLRRR
.RRRRR
...RRR""")]
    ear = art("""
.WWW.
WPPPW
WPPPW
WPPPW
.WWW.""")
    crown_leaf = art("""
Y..Y..Y..Y
YYYYEEYYYY
.YYEEEEYY.""")
    body = art("""
GGYYYYYYGG
GgGYEEYGgG
GGAcccccGG
gGAccccAGg
GGAccccAGG
GgAccccAgG
.gAAccAAg.""")
    body[2] = 'GGAccccAGG'
    tuft = art("""
....RRR..
...RRLRR.
..RRRRRRR
..RLRRrRR
...RRRRR.
...ARRR..
...A.....
A.AA.....
AAA......""")
    back = ((flap(tuft), 6, -10, 't'),)
    top = ((fluff, -15, 1, '2'), (curls, -11, -4, '1'))
    fore = ((ear, -12, -1, '2'), (crown_leaf, -5, 1, '1'))


class MoujuuRelationship(Teen):
    """青い炎の髪の、いなずまをまとった黒ねこ。銀のマントに水色の宝石"""
    pal = {'i': '#ffc02e', 'A': '#38426a', 'a': '#262e4e', 'W': '#fff2e2', 'c': '#fff2e2', 'H': '#38426a', 'G': '#2f7cf0', 'g': '#1f54b8', 'L': '#7fc4ff', 'P': '#e8b0a4', 'S': '#cfd6ea', 's': '#8f9ac0', 'U': '#4ae0ee', 'Z': '#9fe8ff', 'q': '#f29a94'}
    brow = '#182040'
    head = put_on(FUR, (art("""
.....GGLGGGGG.......
....GGLGGGLGGGG.....
...GGGLGGgGLGGGG....
...gGGGgGGgGGGgG....
....gGGg.gGGg.gg....
.....gg...gg........"""), 1, 0))
    flame = [art("""
......GG.....
..GG.GGG..G..
..GLGGLGGGG..
.GGLGGLGGLGG.
GGGLGGGGGLGGG"""), art("""
.......GG....
...GG.GGG..G.
..GLGGLGGGG..
.GGLGGLGGLGG.
GGGLGGGGGLGGG""")]
    ear = swap(EAR_CAT)
    fur = art("""
...AA
.AAAA
AAWAA
.AWWA
AAAWA
.AAAA
..AA.""")
    bolt = [art("""
..Z
.ZZ
ZZ.
.ZZ
.Z.
Z.."""), art("""
Z..
ZZ.
.ZZ
ZZ.
.Z.
..Z""")]
    body = art("""
SSSScSSSSS
AsSSUUSSsA
sAcSUUScAs
AAccSSccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    body[0] = 'SSSSccSSSS'
    tail = art("""
....AAA..
...AAGAA.
..AAGAAA.
..AAAAWW.
..AAAWWW.
...AAWW..
A...AAA..
AA.AAA...
.AAAA....""")
    back = ((flap(tail), 4, -10, 't'),)
    grow = ((flame, -7, -3),)
    top = ((fur, -13, 7, '2'), (ear, -13, -3, '2'), (bolt, -18, 5, '1-'), (bolt, 15, 9, '1-'), (bolt, -17, 17, '1-'))


class MoujuuExperience(Teen):
    """4 本足の紺のおおかみ。水色の毛と、耳の先のオレンジ、オレンジのマフラーと方位磁石"""
    pal = {'i': '#ffa62c', 'A': '#34507e', 'a': '#23385c', 'W': '#fff6ec', 'c': '#fff6ec', 'H': '#fff6ec', 'G': '#48c4f4', 'g': '#2888c8', 'L': '#a8ecff', 'P': '#f0b8a4', 'O': '#ff7e30', 'R': '#ff7e30', 'r': '#d85a1c', 'Y': '#ffcf5a', 'q': '#ff9e90'}
    brow = '#1c2c4a'
    four = True
    fang = True
    seat = 1
    head = put_on(FUR, (art("""
.....GGLGG.........
....GGLGGLGGG......
...GGLGGgGLGGG.....
....gGGgGGgGGG.....
.....gg.gGg.gg.....
.........g........."""), 1, 0))
    ear = art("""
O.......
OO......
OOO.....
APPA....
APPPA...
AAPPPA..
.AAPPPAA
.AAAAAAA""")
    tuft = [art("""
...G..GG....
..GG.GGG..G.
.GLGGGLGGGG.
GGLGGLGGGLGG"""), art("""
....G..GG...
..GG.GGG.G..
.GLGGGLGGGG.
GGLGGLGGGLGG""")]
    body = art("""
AAWWWWWWAA
AAWWYYWWAA
AWWYYYYWWA
AAWWYYWWAA
AGWWWWWWGA
AAWWWWWWAA
.AAWWWWAA.""")
    trunk = art("""
..AAAGAAAAAA......
.AAGAAAGAAAAAAAAA.
AAAAAGAAAAAAAAAAAA
AAAAAAAAAAAAAYYAAA
.WWWWWWWWWWWWWWWW.""")
    tail = flap(art("""
....WWW...
..GWWWWW..
.AGGWWWWW.
.AAGGWWWW.
.AAAGGWWW.
AAAAAGWW..
AAAAAAA...
.AAAAA...."""))
    back = ((tail, 4, -9, 't'),)
    grow = ((tuft, -6, -3),)
    top = ((SCARF_END, -13, 13, '1'), (ear, -13, -4, '2'))
    fore = ((SCARF, -8, 13, '1'),)


# ---- 獣系：げんじゅう ----
class GenjuuFinancial(Teen):
    """4 本足の、金のたてがみのペガサス。ひたいに小さな角と青い宝石"""
    pal = {'i': '#3f74e4', 'A': '#fffaf2', 'a': '#e4d8d0', 'W': '#fffaf2', 'c': '#fffaf2', 'H': '#f2bc50', 'G': '#ffdc84', 'g': '#e8ae4c', 'L': '#fff2c0', 'P': '#ffc4b8', 'F': '#ffffff', 'f': '#d8dcf0', 'Y': '#ffcf5a', 'y': '#e0a038', 'B': '#4aa8f8', 'T': '#ffdc84', 'q': '#ffb4b0'}
    four = True
    head = put_on(FUR, (SWEEP[:10], 0, 0))
    horn = art("""
..Y
.LY
.YY
LYy
YYY
YBY""")
    ear = art("""
.A...
.AA..
APAA.
APPA.
AAPPA
.AAAA""")
    lock = [art("""
...GGG
..GGLG
.GGLGG
GGLGGg
GLGGg.
GGLGG.
.GGLGG
GGLGGg
GLGGg.
GGGg..
.GG..."""), art("""
...GGG
..GGLG
.GGLGG
GGLGGg
.GLGGg
GGLGG.
GLGGg.
GGLGG.
.GGLGG
..GGGg
...GG.""")]
    body = art("""
.YYYBBYYY.
.AYYBBYYA.
AAAcBBcAAA
AAccccccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    trunk = art("""
..AAAAAAAAAY......
.AAAAAAAAAAYYAAAA.
AAAAAAAAAAAAYYAAAA
AAAAAAAAAAAAABAAAA
.aaaaaaaaaaaaaaaa.""")
    wing = FEATHER
    tail = flap(art("""
...GG.....
..GLGGG...
.GGLLGGG..
.GGGLLGGG.
..gGGLLGG.
G..gGGLGG.
GG..GLGG..
GGGGGGG...
.GGGG....."""))
    back = ((FEATHER, -19, -6, 'w'), (tail, 4, -10, 't'))
    top = ((lock, -14, 4, '2'), (ear, -10, -4, '2'))
    fore = ((horn, -2, -5, '1'),)


class GenjuuHuman(Teen):
    """長い長い虹色の耳と、虹色の大きなしっぽ、ひたいの赤い宝石"""
    pal = {'i': '#6a5ae0', 'A': '#fff6f6', 'a': '#e8d8e8', 'W': '#fff6f6', 'c': '#fff6f6', 'H': '#fff6f6', 'P': '#ff9cc4', 'Y': '#ffdf84', 'U': '#48d4dc', 'u': '#2a9cc4', 'V': '#b48cf4', 'R': '#ff5a4c', 'O': '#ffa86c', 'E': '#8ce4a8', 'q': '#ffa8b8'}
    seat = 2
    head = put_on(FUR, (art("""
......PPPPPPPP......
....PPPPPYYPPPPP....
..PPPPYYYRRYYYPPPP..
.OPPPOOYRRRROOPPPPO.
.OOP.OO.YRRY.OO.POO.
.O.......YY.......O."""), 0, 0), (art("""
P................P
PO..............OP
.OO............OO."""), 1, 10))
    ear_up = [art("""
..........YYYY.
........YYY..YY
.....PPPPYY....
...PPPUUPPP....
..PPUUUYUPP....
.PPUUYUUPP.....
.PUUUUUPP......
PPUUUPPP.......
PPUPPP........."""), art("""
.........YYYY..
.......YYY..YY.
.....PPPYYY....
...PPPUUPPP....
..PPUUUYUPP....
.PPUUYUUPP.....
.PUUUUUPP......
PPUUUPPP.......
PPUPPP.........""")]
    ear_down = [art("""
....PPPPP
..PPPVVPP
.PPUUUPP.
.PUUUPP..
PPUYUP...
PUUUUP...
PUUUPP...
PPUUP....
.YPPP....
.YYP.....
..YYY...."""), art("""
....PPPPP
..PPPVVPP
.PPUUUPP.
PPUUUPP..
PUYUUP...
PUUUPP...
PPUUP....
.PPUP....
.YPPP....
YYYP.....
.YY......""")]
    body = art("""
.OOPPPPOO.
.YOPVVPOY.
AVVccccVVA
AAccccccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    tail = art("""
.....PPP....
...PPPOOPP..
..PPOOYYOPP.
..POYYEEYOP.
.PPOYEUUEYPP
.POYEUUVUEOP
.POYEUVVUEYP
.PPOYEUVVUP.
A.POYEUVVPP.
AA.PYEUVPP..
.AAAEUVV....""")
    back = ((flap(tail), 4, -12, 't'),)
    top = ((ear_down, -16, -1, '1'), (ear_up, 0, -8, '1'))


class GenjuuRelationship(Teen):
    """藤色の小さな竜。月もようの、ちょうの羽と、くるんと巻いたしっぽ"""
    pal = {'i': '#6a56d4', 'A': '#d4bff2', 'a': '#a88cd8', 'W': '#fff2f0', 'C': '#fff2f0', 'c': '#fff2f0', 'H': '#b498e6', 'G': '#b28ee8', 'g': '#8a68cc', 'L': '#ecdcff', 'V': '#a480e0', 'w': '#a8d4f6', 'x': '#fff4b8', 'y': '#ffb8e0', 'Y': '#ffe6a0', 'q': '#ffa8c4'}
    fang = True
    eye_y = 8
    cheek_y = 11
    head = put_on(SCALE, (art("""
......GG.LL.GG......
.....GGLGLLGLGG.....
....GGLGGLLGGLGG....
.....gGGgLLgGGg.....
......gg.LL.gg......"""), 0, 0))
    horn = art("""
G.....
GG....
LGG...
.LGG..
.LGGG.
..LGGG""")
    frill = art("""
LG....
GLGG..
.gGGGG
LGGGGG
.gGGGG
..LGG.""")
    body = art("""
.AAccccAA.
.AccccccA.
AAcLLLLcAA
AAccccccAA
AAcLLLLcAA
AAccccccAA
.AAccccAA.""")
    curl = art("""
....AAAA..
...AALLAA.
..AA...AA.
..AA.A.AA.
...AAA.AL.
......AAA.
A....AAL..
AA.AAAA...
.AALAA....""")
    back = ((FLY, -20, -8, 'w'), (flap(curl), 4, -10, 't'))
    top = ((horn, -9, -5, '2'), (frill, -14, 4, '2'))


class GenjuuExperience(Teen):
    """4 本足の、白と青の九尾のきつね。しっぽの先は金色、赤いスカーフ"""
    pal = {'i': '#8068d8', 'A': '#f8fbff', 'a': '#c8d8f0', 'W': '#ffffff', 'c': '#ffffff', 'H': '#3a4a86', 'P': '#4a5a96', 'B': '#4a9cf4', 'b': '#2a68cc', 'L': '#b4dcff', 'Y': '#ffd880', 'R': '#ff6e52', 'r': '#d84a3c', 'q': '#ffb0b0'}
    seat = 1
    four = True
    fang = True
    eye_y = 9
    head = put_on(FUR, (art("""
.........LL.........
.......LLBBLL.......
.........BB.........
......LL.LL.LL......
.........BB........."""), 0, 0))
    ear = art("""
B.......
BB......
BPB.....
BPPB....
APPPA...
APPPPA..
AAPPPPA.
.AAAAAAA""")
    fan = flap(art("""
.......YY.....
.....YYYBB....
....YYBBBLL...
YYY..#BBBLLA..
YYYBB##BBLLA..
.YBBBBL#BLLAA.
..#BBBLL#LAAA.
YYY.#BBLLLAAAA
YYYBB##BLLLAAA
.YBBBBL##LLAAA
..#BBBBLL#AAAA
YYY.##BBLLAAAA
YYYBBBB##LLAAA
.YBBBBBLL#AAAA
..BBBBBBLLAAAA"""))
    body = art("""
.AAccccAA.
.ALccccLA.
AALccccLAA
ALccccccLA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    trunk = art("""
..AAAAAAAAAA......
.AALLAAAALAAAAAAA.
AAAAALAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAA
.aaaaaaaaaaaaaaaa.""")
    tail = [art("""
...YY....YY...
..YYBB..YYBB..
..YBBBL.BBBBL.
YY.LBBLLBBBL..
YYBBLBLABBL...
YBBBBLAALL.YY.
.LBBBLAAALBBYY
YY.LLAAAABBBBY
YBBBLAAAALLBB.
.BBBBAAAAAA...
..LLAAAAA....."""), art("""
..............
...YYB...YYB..
..YBBBL.YBBBL.
YY.LBBLLBBBL..
YYBBLBLABBL...
YBBBBLAALL.YYY
.LBBBLAAALBBBY
YY.LLAAAABBBB.
YBBBLAAAALLB..
.BBBBAAAAAA...
..LLAAAAA.....""")]
    trot = (-21, True)
    back = ((fan, -21, -9, 'w'),)
    top = ((ear, -13, -4, '2'), (SCARF_END, -14, 13, '1'))
    fore = ((SCARF, -8, 13, '1'),)


# ---- 獣系：まるもこ ----
MOKO = art("""
......AAA.AAA.......
....AALLAALLAAAA....
..AAALAAaALAAaLLAA..
.AALAAaAAAAaAAALAAA.
.ALAAaAAaaAAaAAAaAA.
AAAaaAAaAAAaAAaaAAAA
AAAAAAAAaaaAAAAAAAAA
.AAAAAAAAAAAAAAAAAA.
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
.AAAAAAAAAAAAAAAAAA.
AAAAAAWWWWWWWWAAAAAA
AAAAWWWWWWWWWWWWAAAA
.AAAAWWWWWWWWWWAAAA.
...AA.AAWWWWAA.AA...""")
MOKO_BODY = art("""
..AA.ccccAA...
.AAAccccccAAA.
AAAccccccccAAA
.AAccaccaccAA.
AAAccccccccAAA
AAAAccccccAAAA
.AAA.AAAA.AAA.""")
EAR_MOKO = art("""
.A.......
.AAA.....
AAPAA....
APPPAA...
AAPPPAA..
AAPPPPAA.
.AAPPPPAA
.AAAAPPAA
..AAAAAA.""")


class Moko(Teen):
    body_x = -7
    eye_y = 8
    head = MOKO
    body = MOKO_BODY


class MarumokoFinancial(Moko):
    """もこもこの桃色の子。大きな耳と、胸にかかえた金貨、金のくさり"""
    pal = {'i': '#3a7c80', 'A': '#f7b0b4', 'a': '#e08890', 'L': '#ffd6d4', 'W': '#fff2ee', 'c': '#fff2ee', 'H': '#fff2ee', 'P': '#ffe0da', 'Y': '#f2c050', 'y': '#c88a2c', 'T': '#f7b0b4', 'U': '#ffe2de', 'q': '#ff8a94'}
    brow = '#c06a74'
    head = put_on(MOKO, (art("""
Y..............Y
.YY..........YY.
...YYYYYYYYYY..."""), 2, 3))
    coin = art("""
.YYYY.
YyYYyY
YYyyYY
YyyyyY
YYyyYY
.YYYY.""")
    tail = put_on(TAIL_PUFF, (art("""
YY.....
..YYY..
.....YY"""), 2, 3))
    back = ((flap(tail), 5, -10, 't'),)
    top = ((EAR_MOKO, -13, -6, '2'),)

    def hold(self, d, x, y, t, look):
        d.put(self.coin, x - 3, y + 14, self)


class MarumokoHuman(Moko):
    """桃色と若草色がまじったもこもこ。葉っぱのようなしっぽと、胸のハート、スニーカー"""
    pal = {'i': '#22a088', 'A': '#ffe2d4', 'a': '#b8dcb8', 'L': '#ffb6ac', 'W': '#fffaf2', 'c': '#fffaf2', 'H': '#ff9c94', 'P': '#ff9c94', 'G': '#b4dcb4', 'g': '#8cc49c', 'R': '#ff8a88', 'T': '#ffc4b8', 'U': '#b4dcb4', 'q': '#ff9a98'}
    fang = True
    ear = put_on(EAR_MOKO, (art("""
.G.
.GGG
GG"""), 0, 0))
    body = put_on(MOKO_BODY, (art("""
G.........
.G......G.
...R..R...
...RRRR...
....RR...."""), 2, 0))
    puff = put_on(TAIL_PUFF, (art("""
GGG
GGG
.GG"""), 2, 5))
    puff = art("""
.GGG.....
GGGGG....
..gG.....
...g.....""") + puff
    back = ((flap(puff), 7, -15, 't'),)
    top = ((ear, -13, -6, '2'),)


class MarumokoRelationship(Moko):
    """ぜんぶ桃色。ハートの前髪と、ハートの形の大きなしっぽ、胸のハート"""
    pal = {'i': '#22a0a0', 'A': '#ffb0b4', 'a': '#e8848c', 'L': '#ffd0d0', 'W': '#ffe8e4', 'c': '#ffe8e4', 'H': '#ffe0dc', 'P': '#ffe8e0', 'R': '#ff6a90', 'r': '#ffb8dc', 'q': '#ff7c90'}
    ear = art("""
.AA.....
AAAAA...
APPPAA..
APPPPAA.
.APPPPAA
..AAAAAA""")
    curl = art("""
..aa..aa..
.aLLaaLLa.
.aLLLLLLa.
..aLLLLa..
...aLLa...
....aa....""")
    head = put_on(MOKO, (curl, 5, 0))
    heart = art("""
.RR.RR.
RrRRRRR
RrRRRRR
.RRRRR.
..RRR..
...R...""")
    tail = art("""
..AAA..AAA.
.AALLAALLAA
AALLLLLLLLA
AALLLLLLLLA
.AALLLLLLAA
.AAALLLLAA.
A.AAALLAA..
AA.AAAAA...
.AAAAAA....""")
    back = ((flap(tail), 6, -13, 't'),)
    top = ((ear, -13, -2, '2'),)

    def hold(self, d, x, y, t, look):
        d.put(self.heart, x - 4, y + 15, self)


class MarumokoExperience(Moko):
    """桃色と水色のもこもこ。ひたいのゴーグルと、なびくたくさんのしっぽ"""
    pal = {'i': '#22a0a0', 'A': '#fff0ee', 'a': '#a8d4f8', 'L': '#c8e6ff', 'W': '#fffaf6', 'c': '#fffaf6', 'H': '#ffb4b4', 'P': '#ffb0b0', 'O': '#f0a070', 'o': '#c87848', 'U': '#5a90e8', 'u': '#b8e4ff', 'B': '#a8d4f8', 'R': '#ffa8b4', 'q': '#ff9aa0'}
    fang = True
    ear = art("""
.R.......
.RRA.....
APRAA....
APPRAA...
AAPPPAA..
AAPPPPAA.
.AAPPPPAA
.AAAAPPAA
..AAAAAA.""")
    goggle = art("""
.OOOOO...OOOOO.
OOUUuOO.OOUUuOO
OUUuUUOOOUUuUUO
OUuUUUOOOUuUUUO
OOUUUOO.OOUUUOO
.OOOOO...OOOOO.""")
    tails = [art("""
...RR......
..RRAA..RR.
RR.RAABRRAA
RRA.AABBAA.
.RAABABBA.R
..AABBAABRR
RR.ABBABAA.
RRAABABBA..
..AABBAA...
.AABBAA....
AAAAA......"""), art("""
....RR.....
..RRAA...RR
RR.RAABRRA.
RRA.AABBAA.
.RAABABBA..
..AABBAABRR
RR.ABBABAAR
RRAABABBA..
..AABBAA...
.AABBAA....
AAAAA......""")]
    body = put_on(MOKO_BODY, (art("""
.a.aa.a.
a.aaaa.a
..a..a.."""), 3, 0))
    back = ((tails, 6, -13, 't'),)
    top = ((ear, -13, -6, '2'),)
    fore = ((goggle, -8, -1, '1'),)


# ---- ドラゴン系：りゅうじん ----
class RyujinFinancial(Teen):
    """紺むらさきの竜。水色に光る角とひれ、赤い髪、チャートのえがかれた青い羽"""
    pal = {'i': '#f4a62a', 'A': '#5a49b8', 'a': '#3f3290', 'C': '#fff0dc', 'c': '#fff0dc', 'H': '#ffc93c', 'U': '#58d8f4', 'u': '#2aa0dc', 'L': '#d4f8ff', 'R': '#f04038', 'r': '#b82430', 'V': '#ffc83e', 'w': '#2464d8', 'x': '#48c0f4', 'Y': '#ffd23e', 'G': '#3ce08a', 'q': '#ff9a90'}
    fang = True
    eye_y = 8
    cheek_y = 11
    head = put_on(SCALE, (art("""
Y................Y
YY..............YY
.YYY....YY....YYY.
...YY..YYYY..YY...
.....Y.YYYY.Y.....
.......Y..Y......."""), 1, 3))
    hair = [art("""
....RR......
.RR.RRR.RR..
.RRRRrRRRRR.
RRrRRRRrRRRR
RRRRrRRRRrRR
.rRRRRrRRRr."""), art("""
.....RR.....
..RR.RRR.RR.
.RRRRrRRRRR.
RRrRRRRrRRRR
RRRRrRRRRrRR
.rRRRRrRRRr.""")]
    horn = art("""
..L....
.LU....
.LUU...
LUU....
LUUU...
.LUUUU.
.uLUUUU
..uuUUU""")
    fin = [art("""
UU.....
LUUU...
.LLUUU.
UULLUUU
.uUUUUU
UUUUUu.
.uu...."""), art("""
.......
UUU....
LLUUUU.
.ULLUUU
UUUUUUU
uUUUUu.
.uu....""")]
    wing = [art("""
V...........
VVV.........
VxVVV...VV..
VxxxVVVVVVV.
VxYwxVwwVVVV
VxwYwwVwYwVV
.xwwYYwVYwVV
.xxwwwYYwVwV
..xx.wwGwwwV
..x...wwwwV.
.......ww..."""), art("""
............
............
VVVV....VV..
VxxVVVVVVVV.
VxYwxVwVVVVV
VxwYwwVwYwVV
xxwwYYwVYwVV
xxxwwwYYVwwV
xx.wwwwGwwwV
x...ww.wwww.
........w...""")]
    body = art("""
.AYccccYA.
AAYcGccYAA
AAcGGcGcAA
AAcGGGGcAA
AYYccccYYA
AAAccccAAA
.YAccccAY.""")
    tail = swap(TAIL_FIN, a='U')
    back = ((wing, -20, -8, 'w'), (flap(tail), 4, -9, 't'))
    grow = ((hair, -6, -4),)
    top = ((fin, -15, 5, '2'), (horn, -12, -5, '2'))


class RyujinHuman(Teen):
    """赤い竜の魔法使い。つばの広い紺の帽子と、炎の色の鳥の羽"""
    pal = {'i': '#f4a62a', 'A': '#dc3a34', 'a': '#a42430', 'C': '#ffe6c8', 'c': '#ffe6c8', 'H': '#ffc93c', 'N': '#3a3358', 'n': '#272242', 'M': '#5b5288', 'Y': '#ffb93c', 'O': '#ff7a2c', 'F': '#f0502c', 'f': '#ffb03c', 'R': '#c42c38', 'q': '#ff9a84'}
    brow = '#7c1c28'
    fang = True
    crown = -1
    seat = 4
    eye_y = 8
    cheek_y = 11
    head = SCALE
    hat_art = [art("""
............NNN.........
..........NNNNNNN.......
.........NNMNNNNNN......
........NNMNNn.nnN......
........NNMNNN..........
.......NNMNNNNN.........
.......NNYNNYNN.........
......NNYYYYYYNN........
......RRRRYYRRRR........
..NNNNNNRROORRNNNNNN....
NNNYNNNNNNNNNNNNNYNNNN..
nNNNYYNNNNNNNNNNYYNNNNN.
.nnnNNNNYYYYYYNNNNnnnnn.
....nnnnnnnnnnnnnnn.....""")] * 2
    ear = art("""
AA....
AAAA..
.AAAAA
AAAAAA
..AAAA""")
    cape = art("""
.NNNYYNNN.
NMNYOOYNMN
NNNcYYcNNN
NnAccccAnN
NAAccccAAN
.AAccccAA.
.AAccccAA.""")
    body = cape
    pal['b'] = '#8a5638'
    tail = art("""
......OO
.....OYO
....OYYO
.....OA.
A....AA.
AA..AAA.
AAAAAA..
.AAAA...""")
    back = ((FEATHER, -19, -6, 'w'), (flap(tail), 4, -9, 't'))
    top = ((ear, -13, 5, '2'),)
    fore = ((hat_art, -12, -10, '1'),)


class RyujinRelationship(Teen):
    """青い竜の雷忍者。白と黄色の逆立つ髪に黒いはちまき、背中に三つの太鼓"""
    pal = {'i': '#ffb52e', 'A': '#2f7ce0', 'a': '#1f54a8', 'C': '#d4ecff', 'c': '#2c2a44', 'H': '#ffc93c', 'G': '#fff6da', 'g': '#ffd23e', 'L': '#ffffff', 'K': '#2c2a44', 'k': '#45426a', 'Y': '#ffd23e', 'V': '#2458c0', 'w': '#2cb4ec', 'x': '#8ceaff', 'O': '#ff9a2c', 'o': '#d86c1c', 'D': '#fff2d2', 'R': '#d8402c', 'q': '#ff9c9c'}
    brow = '#16356c'
    crown = 0
    seat = 3
    eye_y = 8
    cheek_y = 11
    head = put_on(SCALE, (art("""
.....GGGgGGGgG......
...GGgGGgGGgGGGG....
..GGGgGGGGgGGgGGGG..
.GGgGGgGGgGGGgGGgGG.
.KKKKKKYYYYKKKKKKKK.
KKKKKKKYKKYKKKKKKKKK
KkkkkkkYYYYkkkkkkkkK"""), 0, 0))
    spiky = [art("""
....GG...GG......
.GG.GGg..GGg..GG.
.GGgGGGg.GGGgGGg.
..GGGgGGGGgGGGGg.
GG.GGgGGgGGGgGG.G
.GGGGgGGgGGgGGGGg"""), art("""
.....GG...GG.....
..GG.GGg..GGg.GG.
.GGgGGGg.GGGgGGg.
..GGGgGGGGgGGGGg.
GG.GGgGGgGGGgGG.G
.GGGGgGGgGGgGGGGg""")]
    mane = [art("""
...GG
.GGGg
GGgGG
..GGg
.GGgG
GGgGG
.GGGg
...GG"""), art("""
...GG
..GGg
.GgGG
GGGGg
..GgG
.GgGG
GGGGg
..GGG""")]
    knot = [art("""
KK..
KkKK
.KKK
KkK.
KK.."""), art("""
....
KKK.
KkKK
.KKK
.Kk.""")]
    drums = [art("""
................YYY...YYY..............
.............YYY...DDD...YYY...........
.........YYY..RRR.DDKDD.RRR..YYY.......
.......YY..RRR....DKDKD....RRR..YY.....
......DDD.R.......DDKDD.......R.DDD....
.....DDKDD.........DDD.........DDKDD...
.....DKDKD.....................DKDKD...
.....DDKDD.....................DDKDD...
......DDD.......................DDD....""")] * 2
    body = art("""
.KKYccYKK.
AKKKYYKKKA
AAKKKKKKAA
AAOOOOOOAA
AAKOooOKAA
AKKOKKOKKA
.KKO..OKK.""")
    tail = art("""
......YY.
.....YY..
....YYYY.
......YY.
A....AY..
AA..AAA..
AAAAAAA..
.AAAAA...""")
    back = ((BAT, -19, -5, 'w'), (flap(tail), 4, -9, 't'))
    grow = ((spiky, -9, -5),)
    top = ((drums, -19, -9, '1'), (mane, -13, 3, '2'), (knot, -14, 6, '1'))


class RyujinExperience(Teen):
    """暗い赤の竜。燃えるような赤い髪に、金の大きな角、赤いマフラー、チェスの駒"""
    pal = {'i': '#f4a62a', 'A': '#8c2c3c', 'a': '#641c2c', 'C': '#f0c8b0', 'c': '#f6dcc4', 'H': '#ffc34a', 'G': '#d8303a', 'g': '#981e2c', 'L': '#ff6a5a', 'Y': '#ffc34a', 'y': '#c8842a', 'K': '#3a2430', 'k': '#7a5668', 'V': '#e0a63a', 'w': '#6c1a30', 'x': '#c42c3c', 'R': '#d8303a', 'r': '#981e2c', 'U': '#ff4a4a', 'q': '#f08a7c'}
    brow = '#4c1220'
    eye_y = 8
    cheek_y = 11
    seat = 1
    head = put_on(SCALE, (art("""
......GGLGGGGG......
....GGLGGGgGLGGG....
..GGGLGGgGGGGLGGGG..
.GGGLGGgGGgGGGLGGGG.
.GGYYYYYYYYYYYYYYGG.
GGGgGGgGUUGgGGgGGGGG
GGg.gGg.UU.gGg.gGGGG
Gg...g.......g...gGG"""), 0, 0))
    horn = art("""
.Y......
YY......
YYY.....
YYYy....
.YYYy...
.YYYKK..
..YYKKK.
...KKKKK
....KKKK""")
    wild = [art("""
...GG
.GGLG
GGLGG
.GGGg
GGLGG
.GGLG
GGGGg
..GG."""), art("""
..GGG
.GLGG
GGGGg
.GLGG
GGGLG
.GGGg
.GGGG
...GG""")]
    flame = [art("""
.....GG.....
..GG.GGG.GG.
..GLGGLGGLG.
GGGLGGLGGLGG"""), art("""
......GG....
...GG.GGG.G.
..GLGGLGGLGG
GGGLGGLGGLGG""")]
    pawn = art("""
..kk..
.kLkK.
.kkkK.
..kK..
.YYYY.
..kK..
.kkkK.
YYYYYY""")
    body = art("""
.AYccccYA.
AAAYccYAAA
AAccYYccAA
AAccccccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    tail = TAIL_FIN
    back = ((BAT, -19, -9, 'w'), (flap(TAIL_FIN), 4, -9, 't'))
    grow = ((flame, -6, -3),)
    top = ((wild, -13, 4, '2'), (SCARF_END, -14, 13, '1'), (horn, -13, -7, '2'))
    fore = ((SCARF, -8, 13, '1'), (pawn, 13, 1, '1'))


# ---- ドラゴン系：ワイバーン ----
MANE_LONG = [art("""
....GGGG
..GGGLGG
.GGGLGGG
GGGgLGGG
G.GGGGgG
.GGLGgGG
GGLGGgGG
G.GGLGgG
.GGLGgGG
GGGGGGG.
G.GGgGG.
..GG.GG.
.....G.."""), art("""
....GGGG
..GGLGGG
GGGLgGGG
G.GgLGGG
.GGGGGgG
GGLGGgGG
G.GgLGGG
.GGLGGgG
GGLGGgGG
G.GGGGG.
.GGgGGG.
.G.GGG..
....G...""")]
TUFT = art("""
..G...G..G..
.GGG.GG.GGG.
GGLGGGLGGGLG
GGGLGGGLGGLG""")


class WyvernTeen(Teen):
    """長いたてがみと、大きな羽"""
    handless = True
    eye_y = 8
    cheek_y = 11
    seat = 1
    head = SCALE
    TOP = ((MANE_LONG, -15, 3, '2'),)
    CREST = ((TUFT, -6, -3),)
    body = art("""
.AccccccA.
AAddddddAA
AAccccccAA
AAddddddAA
AAccccccAA
AAddddddAA
.AAccccAA.""")


class HireshippoFinancial(WyvernTeen):
    """赤い面のような顔に、白いたてがみと黒い角。回路の光る青い羽"""
    pal = {'i': '#3cc4ec', 'A': '#4c3a58', 'a': '#33263e', 'C': '#ffe6d0', 'c': '#ffe6d0', 'd': '#f0c4a4', 'H': '#ffcf5c', 'R': '#e03c34', 'r': '#a42430', 'G': '#fff2f6', 'g': '#d8c4d8', 'L': '#ffffff', 'Y': '#ffcf5c', 'K': '#43304c', 'V': '#54406a', 'w': '#1f5cc8', 'x': '#3cd4f8', 'B': '#3cb4f8', 'b': '#a8ecff', 'q': '#ff9a88'}
    seat = 2
    brow = '#5c1820'
    head = put_on(swap(SCALE, A='R'), (art("""
KKK....YY....KKK
KKKK...YY...KKKK
.KKYY..YY..YYKK.
...YYY.YY.YYY...
.....Y.YY.Y....."""), 2, 1))
    horn = art("""
.K......
KK......
KKY.....
KKK.....
.KKK....
.KKKK...
..KKYKK.
..KKKKYK
...KKKKK""")
    wing = [art("""
YV...........
VYVV.........
VwVVVV...VV..
VxwwVVVVVVVV.
VwxwwVwwVVVVV
VwwxxxVwxwwVV
.wwwwxwVwxwVV
.xwwwxxwVxxVV
..xx.wwxwwwV.
..x...wwwww..
........ww...
............."""), art("""
.............
.............
VYVV.....VV..
VwVVVVVVVVV..
VxwwVwwVVVVV.
VwxwwVwxwVVVV
wwwxxxVwxwwVV
xwwwwxwVxxwVV
xx.wwxxwwwwV.
x...ww.wwww..
.........w...
.............""")]
    cubes = art("""
.....bb..
....bBBb.
....BBBB.
..bb.BB..
.bBB..R..
..B...RR.
R....RR..
RR..RR...
.RRRR....""")
    body = swap(WyvernTeen.body, A='R')
    back = ((wing, -21, -7, 'w'), (flap(cubes), 4, -10, 't'))
    grow = WyvernTeen.CREST
    top = (*WyvernTeen.TOP, (horn, -12, -8, '2'))
    skin = 'R'


class HireshippoHuman(WyvernTeen):
    """みどりと黄色の竜。みかんの断面のようなオレンジの羽と、りんご"""
    pal = {'i': '#22a898', 'A': '#e8d04a', 'a': '#8cac30', 'C': '#fff0d2', 'c': '#fff0d2', 'd': '#ecd2a0', 'H': '#f0a83c', 'E': '#8cc43c', 'e': '#5c9430', 'G': '#fffaf0', 'g': '#dcdcc4', 'L': '#ffffff', 'R': '#ec4a30', 'O': '#ff9a2c', 'V': '#a4cc3c', 'w': '#ff9a24', 'x': '#ffd87a', 'T': '#e8382c', 't': '#ff8a7c', 'q': '#ff9a78'}
    head = put_on(SCALE, (art("""
...RR......RR...
...RRR.EE.RRR...
...ERR.EE.RRE...
....ERREERRE....
.....EREERE.....
.......EE......."""), 2, 0))
    horn = art("""
OO.....
OOO....
.OOO...
.OOO...
.OOOO..
..OOOO.
..ROOOO
...RRRR""")
    apple = art("""
..eE.
.Te..
TTTTT
TtTTT
TTTTT
.TTT.""")
    body = swap(WyvernTeen.body, A='E')
    skin = 'E'
    tail = art("""
.....EE..
....EEEE.
...EEeE..
....eE...
E....EE..
EE..EEE..
EEEEEEE..
.EEEEE...""")
    back = ((BAT, -21, -7, 'w'), (flap(tail), 4, -9, 't'))
    grow = WyvernTeen.CREST
    top = (*WyvernTeen.TOP, (horn, -12, -7, '2'))
    fore = ((apple, -13, 9, '1'),)


class HireshippoRelationship(WyvernTeen):
    """はすの花びらのような桃色の羽とたてがみ、水晶の枝の角"""
    pal = {'i': '#22b098', 'A': '#b4e2cc', 'a': '#84bca4', 'C': '#fff6ee', 'c': '#fff6ee', 'd': '#e4e0d0', 'H': '#f0dcb0', 'G': '#ff9cbc', 'g': '#e86c98', 'L': '#ffd4e2', 'P': '#ff8cb4', 'p': '#ffd8e8', 'S': '#dce4f8', 's': '#a4b4e0', 'R': '#ff5c90', 'q': '#ffa0b0'}
    seat = 2
    head = put_on(SCALE, (art("""
......GGLLGG......
....GGLGLLGLGG....
..GGGLGGLLGGLGGG..
.GGGLGGg..gGGLGGG.
.GGgGg......gGgGG.
GGg............gGG
Gg..............gG
g................g"""), 1, 0))
    antler = art("""
S...S...
SS..S.S.
.SS.SSS.
..SSSs..
S..SSs..
SSSSs...
..sSSs..
...SSSs.
....sSSS""")
    tail = art("""
..RR.RR..
.RRRRRRR.
.RRRRRRR.
..RRRRR..
...RRR...
....RA...
A....AA..
AA..AAA..
AAAAAA...
.AAAA....""")
    back = ((PETAL, -21, -9, 'w'), (flap(tail), 5, -11, 't'))
    grow = WyvernTeen.CREST
    top = (*WyvernTeen.TOP, (antler, -13, -8, '2'))


class HireshippoExperience(WyvernTeen):
    """紺とみどりの竜。銀のたてがみに、葉の芽ぶいた枝の角、ほたるの光"""
    pal = {'i': '#b4d02c', 'A': '#2f6484', 'a': '#1f4460', 'C': '#e4f0d4', 'c': '#f0ecd0', 'd': '#c8d4ac', 'H': '#c8dc8c', 'G': '#eef4f2', 'g': '#b4c8cc', 'L': '#ffffff', 'E': '#6cb45c', 'T': '#a48a4c', 't': '#7c6434', 'F': '#c8ec4c', 'V': '#4c6cb4', 'w': '#2c5c7c', 'x': '#7cc49c', 'Y': '#f4ff8c', 'y': '#c8ec3c', 'q': '#f0b0a0'}
    seat = 3
    brow = '#143044'
    head = put_on(SCALE, (art("""
......EE......
.....EEEE.....
...E.EEEE.E...
...EE.EE.EE...
.......E......"""), 3, 1))
    horn = art("""
.FF......
FFFF.FF..
.FFt.FFF.
...tt.F..
F...tt...
FFF..TT..
.FFTTTT..
.....TTT.
......TTT
.......TT""")
    glow = [art("""
.Y.
YYY
.Y."""), art("""
...
.Y.
...""")]
    tail = art("""
.....y...
....yYy..
...yYYy..
....yy...
A....EA..
AA..EAA..
AAEEAAA..
.AAAAA...""")
    back = ((BAT, -21, -7, 'w'), (flap(tail), 4, -9, 't'))
    grow = WyvernTeen.CREST
    top = (*WyvernTeen.TOP, (horn, -13, -9, '2'), (glow, -20, 3, '1-'), (glow[::-1], 17, -2, '1-'))


# ---- ドラゴン系：つの ----
class TsunoFinancial(Teen):
    """白く長いたてがみの青い竜。ひたいに大きな水晶の角"""
    pal = {'i': '#f0a024', 'A': '#2f62dc', 'a': '#1f44a4', 'C': '#f2f8ff', 'W': '#f2f8ff', 'c': '#f2f8ff', 'H': '#ffd46c', 'G': '#f4faff', 'g': '#b8cce8', 'L': '#ffffff', 'Y': '#ffcb52', 'U': '#5ce0f8', 'u': '#28a8e4', 'B': '#d4faff', 'V': '#2f56d0', 'w': '#5c8cf0', 'x': '#c0e4ff', 'q': '#f8b0b8'}
    brow = '#163080'
    eye_y = 8
    cheek_y = 11
    crown = -2
    seat = 3
    head = put_on(SCALE, (art("""
......GGGGGGGG......
....GGLGGYYGGLGG....
...GGLGGYYYYGGLGG...
..GGLGgYY..YYgGLGG..
.GGLGgYY....YYgGLGG.
.GGgg..........ggGG.
.Gg..............gG."""), 0, 0))
    crystal = art("""
...B..
...BU.
..BUU.
..BUu.
..BUu.
.BUUu.
.BUUu.
.BUUuu
BUUUuu
YBUUuY
.YYYY.""")
    fin = art("""
Y......
YYY....
.YAAY..
YYAAAAY
..YAAAA
YYAAAA.
..YYY..""")
    body = art("""
.AYccccYA.
AAAccccAAA
AAccccccAA
AYccccccYA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    tail = art("""
.....B...
....BUB..
...BUUUB.
....BUB..
.....Y...
A....AA..
AA..AGG..
AAAAGG...
.AAAA....""")
    back = ((BAT, -20, -8, 'w'), (flap(tail), 4, -10, 't'))
    top = ((MANE_LONG, -15, 4, '2'), (fin, -14, 1, '2'))

    def hold(self, d, x, y, t, look):
        d.put(self.crystal, x - 3 + (2 if look else 0), y - 9, self)


class TsunoHuman(Teen):
    """クリーム色の赤ちゃんの竜。葉っぱのようにくるんとのびた、みどりの大きな角"""
    pal = {'i': '#f0901e', 'A': '#ffd8ae', 'a': '#e8ac80', 'W': '#fff2de', 'C': '#fff2de', 'c': '#fff2de', 'H': '#ffa894', 'G': '#4cb06c', 'g': '#2f8450', 'L': '#b4e07c', 'V': '#a4bc54', 'w': '#7cc46c', 'x': '#c8ec9c', 'q': '#ff9c88'}
    fang = True
    eye_y = 8
    cheek_y = 11
    head = put_on(SCALE, (art("""
.......LL.......
.....G.LG.G.....
....LGGLGGGL....
.....LG.GGL.....
......L..L......"""), 2, 0))
    horn = [art("""
LL.........
LLLG.......
.LGGG...LL.
.LLGGGGGGGL
..LLGgGGgGG
...LLGGgGGG
.....LLGGGG
........GGG"""), art("""
...........
LLL........
LLGGG...LL.
.LLGGGGGGGL
..LLGgGGgGG
...LLGGgGGG
.....LLGGGG
........GGG""")]
    ear = art("""
AA...
WAAA.
.WWAA
AAAAA""")
    wing = [art("""
L.......
LLL.L...
LxwLLL..
.xxwwLL.
..xxwwLL
...x.wwL"""), art("""
........
LLL.....
LxwLLLL.
xxxwwwLL
.x.xwwwL
......wL""")]
    body = art("""
.AAccccAA.
.AcLccLcA.
AAcGLLGcAA
AAccGGccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    tail = art("""
...LL....
..LGGL.L.
..LGgGGL.
...LGGL..
....LA...
A....AA..
AA..AAA..
AAAAAA...
.AAAA....""")
    back = ((wing, -15, -1, 'w'), (flap(tail), 4, -10, 't'))
    top = ((horn, -19, -5, '2'), (ear, -13, 7, '2'))


class TsunoRelationship(Teen):
    """桃色とすみれ色の竜。うず巻きの長い角に、桜の花、はすの花のしっぽ"""
    pal = {'i': '#f0901e', 'A': '#c4a4ec', 'a': '#9c7ccc', 'W': '#fff6f6', 'C': '#fff6f6', 'c': '#fff6f6', 'H': '#ffb4c4', 'G': '#ffa8d0', 'g': '#d87cb4', 'L': '#ffdcec', 'S': '#fff0e0', 's': '#ffb8b0', 'P': '#ff8cb4', 'p': '#ffd8e6', 'Y': '#ffd65c', 'F': '#ffb4d8', 'f': '#c89ce8', 'q': '#ff9cb4'}
    fang = True
    crown = -1
    seat = 2
    head = put_on(FACE, (LEAVES, 0, 0), (art("""
.Af..............fA.
AAA..............AAA"""), 0, 9))
    spiral = art("""
...S..
...SS.
..SSs.
..Sss.
.sSSS.
.SSss.
.ssSSS
SSSsss
SssSSS""")
    sakura = art("""
.P.P.
PPYPP
.PYP.
PP.PP""")
    tuft = art("""
GG...
LGGG.
.LGGG
GGGGG
.LGGA
GGGAA
.GAA.""")
    lotus = art("""
...P..P...
.P.PppP.P.
.PpPppPpP.
PPppPPppPP
.PpppppPP.
..PPYYPP..
....A.....
A...AA....
AA.AAA....
.AAAA.....""")
    body = art("""
.AGccccGA.
AAcLccLcAA
AAccLLccAA
AAcLccLcAA
AAccLLccAA
AAccccccAA
.AAccccAA.""")
    back = ((FEATHER, -19, -8, 'w'), (flap(lotus), 5, -11, 't'))
    top = ((tuft, -13, 4, '2'), (spiral, -3, -8, '1'))
    fore = ((sakura, -9, 0, '1'), (sakura, 4, 0, '1'))


class TsunoExperience(Teen):
    """紺の竜。三日月の刃のような大きな角と、オレンジのとげと羽"""
    pal = {'i': '#f0a024', 'A': '#24589c', 'a': '#183c70', 'C': '#ffe8bc', 'W': '#ffe8bc', 'c': '#ffe0a4', 'H': '#ffd06c', 'O': '#ff8a2c', 'o': '#d8641c', 'Y': '#ffcb52', 'y': '#d8982c', 'U': '#3cb4e0', 'B': '#2474bc', 'V': '#24508c', 'w': '#f07c24', 'x': '#ffb45c', 'q': '#f8a488'}
    brow = '#102c54'
    eye_y = 8
    cheek_y = 11
    crown = 0
    seat = 2
    head = put_on(SCALE, (art("""
......O..OO..O......
....OOYO.OO.OYOO....
.....OYYOOOOYYO.....
......OOYYYYOO......
........OYYO........
.........OO........."""), 0, 0))
    blade = art("""
......YYYYYY......
....YYBBBBYYYY....
...YBBUUBBUBYYYY..
..OBBUUUBUUUB.YYY.
..OBBBUUBBUB...YYY
.OOBBBBBBB......YY
.OOOBBBBB........Y
..OOBBBBBB........
..OOOBBBBBB.......""")
    spike = [art("""
YY......
.OOY....
YYOOOY..
..OOOOO.
YYYOOOOO
...OOOO.
.YYOOOOO
....YOO."""), art("""
........
YYOY....
..OOOY..
YYOOOOO.
..OOOOOO
YYYOOOO.
...OOOOO
..YYYOO.""")]
    body = art("""
.AAccccAA.
AAcddddcAA
AAccccccAA
AAcddddcAA
AAccccccAA
AAcddddcAA
.AAccccAA.""")
    pal['d'] = '#f4bc6c'
    tail = art("""
....YY...
...YUUY..
..YYUUYY.
...YYYY..
....YA...
A....AO..
AA..AAA..
AAAAAAO..
.AAAAA...""")
    back = ((BAT, -20, -6, 'w'), (flap(tail), 4, -10, 't'))
    grow = ((blade, -8, -8),)
    top = ((spike, -15, 3, '2'),)


# ---- 精霊系：げんそ ----
class GensoFinancial(Teen):
    """砂の魔法使い。しま模様のとんがり頭巾に青みどりの宝石、宝箱"""
    pal = {'i': '#f0a024', 'A': '#c89a62', 'a': '#9c7044', 'C': '#ffe8cc', 'c': '#ffe8cc', 'H': '#8a5a38', 'G': '#f0d8a8', 'g': '#c89a5c', 'L': '#fff2d4', 'U': '#2cc0ac', 'u': '#a4f0e0', 'Y': '#ffcf4a', 'B': '#a8703c', 'b': '#7c4c28', 'V': '#8c5cd0', 'q': '#ffa88c'}
    crown = -2
    seat = 3
    head = put_on(FACE, (art("""
......GGGGGGGG......
....GGGGGGGGGGGG....
...GGGLLGGGGLLGGG...
..GGLLGGGUUGGGLLGG..
.GGLGGGGUuUUGGGGLGG.
.GGGggggGUUGggggGGG.
GGGgBBBBgggBBBBBgGGG
GGgBBCCCBBCCCCBBBgGG
GGg..............gGG
GGg..............gGG
GGg..............gGG
.GGg............gGG.
.GGg............gGG."""), 0, 0))
    tip = [art("""
......GGG.........
....GGLLGGGG......
...GGLGGggGGGG....
..GGLGgggGGgGGG...
..GGGggGGGGG.gGG..
.GGGGGGGGgGGG.GU..
.GGgggGGGGGgGGuU..
GGGGGgggGGGGG.U...
gGGGGGGGGgggG.....""")] * 2
    chest = art("""
.BBBBB.
BYYYYYB
BBBUBBB
YYYYYYY
BbbUbbB
BBBBBBB""")
    cape = [art("""
....GG
...GGG
..GGLG
..GLGG
.GGLGg
.GLGGg
GGLGg.
GLGGg.
gggg.."""), art("""
....GG
...GGG
..GGLG
.GGLGG
.GLGGg
GGLGGg
GLGGg.
.GLGg.
..ggg.""")]
    body = art("""
GGLGUUGLGG
GgLGGGGLgG
GGgccccgGG
GLGccccGLG
AAGccccGAA
AAcccccBAA
.AAccccAA.""")
    back = ((cape, -11, -1, 'w'),)
    grow = ((tip, -8, -8),)

    def hold(self, d, x, y, t, look):
        d.put(self.chest, x - 3, y + 15, self)


class GensoHuman(Teen):
    """炎の子ども。燃えあがる髪と大きな炎のしっぽ、ひたいのむらさきの宝石"""
    pal = {'i': '#7a3ce0', 'A': '#ff6a2c', 'a': '#d83c1c', 'W': '#ffe2b0', 'C': '#ffe2b0', 'c': '#ffe2b0', 'H': '#ffc34a', 'R': '#f03c24', 'O': '#ff9a2c', 'Y': '#ffe06a', 'V': '#a064f4', 'v': '#e0c8ff', 'q': '#ff8a6c'}
    fang = True
    seat = 2
    head = put_on(FUR, (art("""
......RROORROO......
....RROOYYOORROO....
...RROYYOYYORRYOO...
..RROYOO..OYORROYO..
.RRROO.VVVV.OORROOR.
.RRO...VvVV...ORROR.
.RO.....VV.....OROO.
RO..............ORRO
R................ORR"""), 0, 0))
    flame = [art("""
..........R.......
....R....RR...R...
...RR...RROR.RR...
..RROR.RROORRRO.R.
R.RROORROYORROORR.
RRROYORROYOROYORRR
.RROYYOOYYOOYYOORR"""), art("""
.........R........
...R.....RR....R..
...RR...RROR..RR..
R.RROR.RROORRRRO..
RRRROORROYORROORR.
.RROYORROYOROYORRR
.RROYYOOYYOOYYOORR""")]
    lick = [art("""
R....
RR.R.
RORRR
.ROOR
RRYOR
.ROYO
RROOR
.RRRR
..RR."""), art("""
.R...
RR..R
.RRRR
RROOR
.ROYR
RROYO
.ROOR
..RRR
.RR..""")]
    tail = [art("""
.......R....
...R..RR....
...RR.ROR.R.
..RROROORRR.
.RROOYOYORR.
.ROOYYBYOOR.
RROYBBYYYORR
.ROYYBBYYOR.
RROOYBBYOORR
.RROYYYYOOR.
R.RROYYOORR.
RRROOYOORR..
.RRRRRRR...."""), art("""
....R.......
....RR..R...
.R.ROR.RR...
.RRROORORR..
.RROYOYOORR.
.ROOYBYYOOR.
RROYYYBBYORR
.ROYYBBYYOR.
RROOYBBYOORR
.RROYYYYOOR.
R.RROYYOORR.
RRROOYOORR..
.RRRRRRR....""")]
    pal['B'] = '#a8e8ff'
    body = art("""
.AAcVVcAA.
.AcvVVvcA.
AAccVVccAA
AAccccccAA
OAccccccAO
AAccccccAA
.AAccccAA.""")
    back = ((tail, 4, -14, 't'),)
    grow = ((flame, -9, -6),)
    top = ((lick, -13, 4, '2'),)


class GensoRelationship(Teen):
    """水の女の子。しずくの形の頭巾のような髪、真珠の飾り、渦まく水"""
    pal = {'i': '#2f8cec', 'A': '#8cc4f8', 'a': '#5a9ce0', 'C': '#fff4f2', 'c': '#ffffff', 'H': '#fff0ee', 'G': '#8ccaff', 'g': '#5aa0ec', 'L': '#d8f2ff', 'U': '#3c9cf4', 'P': '#fff6ea', 'Y': '#ffdc8c', 'R': '#ff9cc0', 'q': '#ffb0bc'}
    float = 3
    crown = -2
    seat = 3
    head = put_on(FACE, (art("""
......GGGGGGGG......
....GGGLLGGLLGGG....
...GGLLGGYYGGLLGG...
..GGLGGYPUUPYGGLGG..
.GGLGYPYGUUGYPYGLGG.
.GGGPYGGgUUgGGYPGGG.
GGLYGGGg....gGGGYLGG
GGLGGg........gGGLGG
GGLGg..........gGLGG
GLGGg..........gGGLG
GLGg............gGLG
.GGg............gGG.
.GLg............gLG.
..GG............GG.."""), 0, 0))
    drop = [art("""
.....LG...
....LGG...
...LLGGG..
..GLGGGGG.
.GLLGGGGGG
GGLGGGGGGG""")] * 2
    wave = [art("""
.LL..LGG.
LGGLLGGGG
LG..LGGgG
.LL.GGGgG
...LGGgGG
..LGGgGG.
.LGGGGG..
LGGgG....
LGGG..LL.
.LGGLLGG.
..GGGG..."""), art("""
..LL.LGG.
.LGGLGGGG
.LG.LGGgG
..LLGGGgG
...LGGgGG
..LGGgGG.
LLGGGGG..
LGGgG.LL.
.LGGLLGG.
..GGGGG..
.........""")]
    bubble = [art("""
.LL.
LPGG
LGGG
.GG."""), art("""
....
.LL.
.GG.
....""")]
    dress = art("""
..cYRRYc..
.ccYRRYcc.
.cccccccc.
LccccccccL
cLccLLccLc
cccLccLccc
GcLcccLccG
.GG.GG.GG.""")
    body = [dress, dress]
    back = ((wave, -18, -3, 'w'),)
    grow = ((drop, -5, -5),)
    top = ((bubble, -16, 0, '1-'), (bubble[::-1], 13, -3, '1-'))


class GensoExperience(Teen):
    """風の妖精。若草色の髪に白い花、とがった耳、すきとおった羽"""
    pal = {'i': '#26ac8c', 'A': '#c4e4b4', 'a': '#8cc08c', 'C': '#fff4ea', 'c': '#fff4ea', 'H': '#fff0e4', 'G': '#def0c4', 'g': '#a0cc98', 'L': '#fbfff0', 'W': '#ffffff', 'Y': '#ffd66a', 'E': '#5cae5c', 'V': '#8cd4b8', 'w': '#d4f6ea', 'x': '#ffffff', 'y': '#ecdcff', 'q': '#ffb0a8', 'B': '#b8f0dc'}
    float = 3
    head = put_on(FACE, (SWEEP, 0, 0))
    ear = art("""
CC.....
CCCC...
.CqCCC.
..CqqCC
...CCCC""")
    flower = art("""
.W.W.
WWYWW
.YYY.
WWYWW
.W.W.""")
    leaf = art("""
EE..
EEE.
.EEE
..EE""")
    wisp = [art("""
...GGGG..
.GGLLGGG.
GGLGGgGGG
.G.gGGLGG
...GGLGGG"""), art("""
..GGGG...
.GLLGGGG.
GGgGGLGGG
G..gGGLGG
...GGLGGG""")]
    lock = [art("""
..GGG
.GGLG
GGLGG
GLGGg
GGLG.
.GGLG
GGLGg
GGGg.
.GG.."""), art("""
..GGG
.GGLG
GGLGG
GLGGg
.GLGG
GGLGg
.GGLG
.GGGg
..GG.""")]
    dress = art("""
..EGYYGE..
.GEGccGEG.
.GGEGGEGG.
GgGGEEGGgG
GGgGGGGgGG
gGGgGGgGGg
.gGGccGGg.
...cc.cc..""")
    body = [dress, dress]
    back = ((FLY, -20, -9, 'w'),)
    grow = ((wisp, -5, -4),)
    top = ((lock, -13, 5, '2'), (ear, -16, 8, '2'))
    fore = ((leaf, -11, 1, '1'), (flower, -9, -1, '1'), (flower, 6, 1, '1'))


# ---- 精霊系：かめん ----
# きつねのお面（M 地・m 影・K 三日月・Y 金のふち）
class KamenFinancial(Teen):
    """白い髪に、紅い宝石の冠と、片目の三日月のお面。紅い水晶の羽と、宝の盾"""
    pal = {'i': '#e0406c', 'A': '#f4ecf6', 'a': '#ccbcd8', 'C': '#fff2f0', 'c': '#fff2f0', 'H': '#c42c50', 'G': '#f6f0fc', 'g': '#cdbfe2', 'L': '#ffffff', 'R': '#d8305c', 'r': '#96183c', 'P': '#ff88a4', 'Y': '#f0c060', 'M': '#fff8e8', 'm': '#e4cca4', 'K': '#a01c4c', 'B': '#3f74e4', 'q': '#ffa8b4'}
    crown = -2
    seat = 2
    head = put_on(FACE, (SWEEP, 0, 0), (art("""
.YYYYYY.
YMMMMMMY
YMKKMMMM
YMMKKMMM
YMMKKMMM
YMKKMMMM
YMMMMMMM
.YY..MMY
....YYY."""), 11, 1))
    tiara = art("""
....YY....
....RR....
.Y..RP..Y.
.RY.RP.YR.
YRRYRRYRRY
.YYYYYYYY.""")
    lock = [art("""
...GG
.GGGG
GGLGG
.GLGg
GGLGG
GLGGg
.GGg.
GGg.."""), art("""
...GG
..GGG
.GGLG
GGLGg
.GLGG
GGLGg
GGGg.
.Gg..""")]
    gem = [art("""
YY..........
YRYY........
.YRPYY..YY..
.YRRPPYYRPY.
..YRRPPYRRPY
YYYYRRRPYRRP
YRPPYYRRRYRR
.YRRPPYYRRYR
..YRRRPPYYRR
.YYYYRRRPPYY
YRPPPYYYRRRR
.YYRRRPPYYYY
...YYYYYY..."""), art("""
............
YYY.........
YRPYY...YY..
.YRRPYYYRPY.
.YRRRPPYRRPY
..YYRRRPYRRP
YYYYYYRRRYRR
YRPPPPYYRRYR
.YRRRRPPYYRR
..YYYRRRPPYY
.YYPPYYYRRRR
.YRRRRPPYYYY
..YYYYYYY...""")]
    shield = art("""
.YYYYY.
YRRYRRY
YRYYYRY
YRRYRRY
YBBYPPY
.YBYPY.
..YYY..""")
    body = art("""
.RRYRRYRR.
RYRccccRYR
RRYcRRcYRR
AArRccRrAA
AARrRRrRAA
AAARRRRAAA
.AAcrrcAA.""")
    back = ((gem, -19, -8, 'w'),)
    top = ((lock, -13, 5, '2'), (tiara, -5, -5, '1'))
    fore = ((shield, 5, 13, '1'),)


class KamenHuman(Teen):
    """紺とクリーム色の髪に、頭にななめにかぶった大きなきつねのお面。浮かぶ金の砂時計"""
    pal = {'i': '#f0a83c', 'A': '#2f3e74', 'a': '#1f2a54', 'C': '#fff0ea', 'c': '#fff0ea', 'H': '#fff0ea', 'G': '#2f4278', 'g': '#1f2c58', 'L': '#6c84c4', 'W': '#f6e6c4', 'M': '#fff4da', 'm': '#dcc094', 'K': '#3a4a9c', 'Y': '#f0b848', 'y': '#c08428', 'B': '#4a68d8', 'q': '#ffaca4'}
    float = 3
    crown = -2
    seat = 3
    head = put_on(FACE, (SWEEP, 0, 0))
    mask = art("""
...Y.............
..YMY.........Y..
..YKMY.......YMY.
.YMKKMY.....YMKY.
.YMKKMMYYYYYMKKY.
.YMKKMMMMMMMMKKY.
.YMMMMMMKKMMMMMY.
YMMMMMMKKMMMMMMMY
YMMMMMMKKMMMMMMMY
YMMMMMMMKKMMMMMMY
YMggMMMMMMMMggMMY
.YMgggMMMMgggMMY.
..YYMMMMMMMMYYY..
....YYYYYYYY.....""")
    lock = [art("""
...GG
.GGGG
GGLGG
.GLGg
WGLGG
WWGGg
.GWWg
GGWW.
.WW..
WW..."""), art("""
...GG
..GGG
.GGLG
GGLGg
.WLGG
GWWGg
GGWWg
.GGWW
..WW.
.WW..""")]
    glass = art("""
YYYYYYY
.YMMMY.
..YMY..
.YYYYY.
YYYYYYY""")
    ribbon = [art("""
....GG
...GGG
..WGG.
.WWG..
.GG...
GGW...
GW....
Y....."""), art("""
....GG
...GGG
..WGG.
.WWG..
WGG...
.GGW..
..GW..
...Y..""")]
    robe = art("""
.GGGYYGGG.
GYGGBBGGYG
HGYGYYGYGH
.GGYGGYGG.
..GGYYGG..""")
    body = [robe, robe]
    back = ((ribbon, -13, 1, 'w'),)
    top = ((lock, -13, 4, '2'),)

    def hold(self, d, x, y, t, look):
        d.put(self.mask, x - 8 + (1 if look else 0), y - 7, self)
        d.put(self.glass, x - 4, y + 17, self)


class KamenRelationship(Teen):
    """藤色の髪の騎士。むらさきの耳と三日月のきつねのお面、なびくリボン、剣"""
    pal = {'i': '#6a5af0', 'A': '#5c4a9c', 'a': '#40327a', 'C': '#fff0ee', 'c': '#ece6fa', 'H': '#3a3468', 'G': '#e2dafa', 'g': '#b4a4e4', 'L': '#ffffff', 'M': '#fff6e4', 'm': '#dcc8b0', 'K': '#5a48d8', 'Y': '#f0c464', 'V': '#7c5ce4', 'v': '#b8a4ff', 'P': '#ff9cd0', 'S': '#a8b4ff', 's': '#6c7cf0', 'q': '#ffacbc'}
    crown = -3
    seat = 2
    head = put_on(FACE, (SWEEP, 0, 0))
    mask = art("""
.Y..............Y.
YMY............YMY
YKMY..........YMKY
YKKMY........YMKKY
YKKKMYYYYYYYYMKKKY
YMKKMMMMMMMMMMKKMY
.YMMMMMMKKMMMMMMY.
.YMMMMMKKMMMMMMMY.
.YMMMMMKKMMMMMMMY.
.YMMMMMMKKMMMMMMY.
.YMMMMMMMMMMMMMMY.
.YMYYYYMMMMYYYYMY.
..Y....YMMY....Y..
........YY........""")
    lock = [art("""
....GGG
..GGGLG
.GGGLGG
GGgGLGg
G.GGLGG
.GGLGGg
GGGLGg.
GgGGG..
..GGg..
.GG...."""), art("""
....GGG
..GGGLG
.GGGLGG
.GgGLGg
GGGGLGG
G.GLGGg
.GGLGg.
GGgGG..
G.GGg..
...GG..""")]
    ribbon = [art("""
VVV.....
VvVVV...
...vVVV.
.VV..VVV
VVvVVVVV
VV.vVVV.
.YV....."""), art("""
.VVV....
VVvVVV..
VV..vVVV
.VVV.VVV
VVvVVVVV
.VV.VVV.
..VY....""")]
    sword = art("""
SS......
sSS.....
.sSS....
..sSS.Y.
...sSYY.
....YPY.
...YYYYY
......YY""")
    body = art("""
.AVcPPcVA.
YAVVPPVVAY
AAcYVVYcAA
HAAcYYcAAH
AAYYPPYYAA
AAAccccAAA
.AAY..YAA.""")
    body[6] = '.AAYAAYAA.'
    back = ((ribbon, -19, 0, 'w'),)
    top = ((lock, -15, 2, '2'),)
    fore = ((mask, -9, -7, '1'), (sword, -16, 13, '1'))


class KamenExperience(Teen):
    """4 本足の、藤色と紺のきつね。三日月のお面と青い房、虹色にひかる大きなしっぽ、鈴"""
    pal = {'i': '#4a5cf0', 'A': '#4a4092', 'a': '#332b6c', 'W': '#efe8fc', 'c': '#efe8fc', 'H': '#fff0ea', 'G': '#8a78e4', 'g': '#5c4cb4', 'L': '#c8b8ff', 'M': '#fff4dc', 'm': '#dcc094', 'K': '#3a48c4', 'Y': '#f0b848', 'R': '#e0503c', 'B': '#4a5ce8', 'T': '#f4eefc', 'U': '#c8ecff', 'P': '#ffd4ec', 'F': '#7cc8ff', 'f': '#e0f6ff', 'q': '#ffacb4'}
    four = True
    fang = True
    seat = 2
    head = put_on(swap(FUR, A='W'), (art("""
.....YYYYYYYYYY.....
...YYMMMMMMMMMMYY...
..YMMMMMMKKMMMMMMY..
.YMMMMMMKKMMMMMMMMY.
.YMMMMMMKKMMMMMMMMY.
.YMMMMMMMKKMMMMMMMY.
.YMMMMMMMMMMMMMMMMY.
.YMMYYYMMMMMMYYYMMY.
.YMY..CYMMMMYC..YMY.
.YMY..CYMMMMYC..YMY.
.YMMYYYMMMMMMYYYMMY.
..YYMMYYMMMMYYMMYY..
....YY..YYYY..YY...."""), 0, 0))
    pal['C'] = '#fff4dc'
    ear = art("""
.Y......
YMY.....
YKMY....
YKKMY...
YKKKMY..
YMKKKMY.
.YMKKKMY
..YMMMMM""")
    mane = [art("""
..GG...
.GGLG..
GGLGGWW
.GLGWWW
GGGWWLW
.GWWLWW
WWWLWWW
.WWWWWW
WWLWWWW
.WWWWW.
..WWW.."""), art("""
...GG..
..GLGG.
.GGLGWW
GGLGWWW
.GGWWLW
GGWWLWW
.WWLWWW
WWWWWWW
.WLWWWW
WWWWWW.
.WWW...""")]
    flick = [art("""
....GG......
.GG.GGG..GG.
.GLGGLGGGLG.
GGLGGLGGLGGG"""), art("""
.....GG.....
..GG.GGG.GG.
.GLGGLGGGLG.
GGLGGLGGLGGG""")]
    tassel = art("""
BB.BB
BBYBB
.BYB.
.BBB.
.BbB.
.BBB.""")
    pal['b'] = '#8c9cff'
    fire = [art("""
..F..
.FF..
.FfF.
FffF.
.FFF."""), art("""
...F.
..FF.
.FfF.
.FffF
.FFF.""")]
    body = art("""
.RRRYYRRR.
.AWWYYWWA.
AAWWWWWWAA
AAWWWWWWAA
AAAWWWWAAA
AAAWWWWAAA
.AAWWWWAA.""")
    trunk = art("""
..AAAAAAAAAR......
.AAUAAAAUAARAAAAA.
AAAAUAAAAUAARAAAAA
AAAAAAAAAAAAAYAAAA
.aaaaaaaaaaaaaaaa.""")
    tail = flap(art("""
....TTTTT...
..TTTPTTUTT.
.TTPTTUTTLTT
.TPTTUTTLTTT
TTPTTUTTLTT.
TTPTUTTLLTT.
.TTTTTLLGT..
..TTLLGGG...
A..GGGGA....
AA.AAAA.....
.AAAAA......"""))
    back = ((tail, 4, -12, 't'), (fire, -20, 1, '1-'))
    top = ((mane, -14, 3, '2'), (flick, -6, -3, '1'))

    def hold(self, d, x, y, t, look):
        dx = 1 if look else 0
        d.put(self.ear, x - 11 + dx, y - 5, self)
        d.put(self.ear, x + 3 - dx, y - 5, self, flip=True)
        d.put(self.tassel, x - 13 + dx, y + 2, self)


# ---- 精霊系：ほし ----
class HoshiFinancial(Teen):
    """白いふわふわの髪に、黒と金の角かぶと。宇宙のマントと、錠前の丸い盾"""
    pal = {'i': '#f0a024', 'A': '#3c3454', 'a': '#28223c', 'C': '#fff4f2', 'c': '#fff4f2', 'H': '#fff4f2', 'G': '#f6f2ff', 'g': '#c8c0e4', 'L': '#ffffff', 'K': '#362e4c', 'k': '#5c5280', 'Y': '#f0bc4c', 'y': '#b8802c', 'V': '#5434c0', 'v': '#8c5cf4', 'B': '#3c1f7c', 'S': '#d8c8ff', 'R': '#e0406c', 'q': '#ffb0a8'}
    brow = '#8c7cac'
    crown = -2
    seat = 2
    head = put_on(FACE, (art("""
......KKKKKKKK......
....KKKkkYYkkKKK....
..GGKKkkKYYKkkKKGG..
.GGGYKKKKYYKKKKYGGG.
.GLGGYYKKYYKKYYGGLG.
GGLGg..YYYYYY..gGLGG
GLGGg....YY....gGGLG
GGGg............gGGG
.Gg..............gG.
GGg..............gGG
GLG..............GLG
GGG..............GGG
.GG..............GG."""), 0, 0))
    horn = art("""
...YY...
.YKK....
YKK.....
YKK.....
YKKY....
.YKKY...
.YKKKYY.
..YKKKKK
...YYKKK""")
    fluff = [art("""
..GG.
.GGLG
GGLGG
.GLGG
GGLGg
.GGLG
GGLGg
.GGg."""), art("""
..GG.
GGGLG
.GLGG
GGLGG
.GLGg
GGGLG
.GLGg
..Gg.""")]
    cape = [art("""
YY..........
YKYY........
.YKKYYY.....
.YVKKKKYYYYY
..YVVKKKKKKK
..YVvVVKKKKK
.YBVVvVVVKKK
.YVVSVVvVVKK
YBVvVVVVVVVK
YVVVVBvVSVVV
YBvVBBVVVVVV
.YYBB.YBBVVV
...Y...YYBBB"""), art("""
............
YYY.........
YKKYYYY.....
.YKKKKKYYYYY
.YVVKKKKKKKK
YBVvVVKKKKKK
YVVVvVVVKKKK
.YBVSVVvVVKK
.YVVVVVVVVVK
YBVvVBvVSVVV
YVVVBBVVVVVV
YYBBYYBBBVVV
.YY...YYYBBB""")]
    gem = art("""
.R.
RRR
.R.""")
    shield = art("""
..YYYY..
.YyyyyY.
YyYYYYyY
YyYKKYyY
YyYKKYyY
YyYYKYyY
.YyyyyY.
..YYYY..""")
    body = art("""
KYKKRRKKYK
KKYYYYYYKK
AKKccccKKA
AAYccccYAA
AAKccccKAA
AAcYYYYcAA
.AAccccAA.""")
    back = ((cape, -19, -4, 'w'),)
    top = ((fluff, -13, 5, '2'), (horn, -11, -8, '2'), (gem, -2, -4, '1'))

    def hold(self, d, x, y, t, look):
        d.put(self.shield, x - 4, y + 14, self)


class HoshiHuman(Teen):
    """藤色がかった白い髪に、赤いひもと青い宝石。黒い衣と、銀河をえがく大きな筆"""
    pal = {'i': '#2f8cdc', 'A': '#403a5c', 'a': '#2a2542', 'C': '#fff6f4', 'c': '#fff6f4', 'H': '#fff6f4', 'G': '#ece6fa', 'g': '#b4a8dc', 'L': '#ffffff', 'K': '#403a5c', 'R': '#f0503c', 'r': '#b82c2c', 'U': '#3cc8c0', 'Y': '#e8b04c', 'W': '#e8dcc4', 'B': '#3c48c4', 'b': '#6a4ce0', 'S': '#8ce8ff', 'P': '#e08cf0', 'q': '#ffacac'}
    fang = True
    crown = -1
    seat = 2
    head = put_on(FACE, (SWEEP, 0, 0), (art("""
RR.........
RRRYUUYRRRR
..RYUUYRR..
R..YYYY..RR"""), 5, 2))
    curl = [art("""
....GGG..GG...
..GGGLGGGGLG..
.GGLGGgGGLGGG.
GGLGGgGGLGGgGG
GLGGGGGLGGGGLG"""), art("""
...GGG...GG...
..GGLGGGGGLG..
.GGLGgGGGLGGG.
GGLGGgGGLGGgGG
GLGGGGGLGGGGLG""")]
    lock = [art("""
...GGG
.GGGLG
GGLLGG
GLGGgG
.GGLGG
GGLGGg
GLGGg.
.GGGg.
gGGg..
.gg..."""), art("""
...GGG
..GGLG
.GLLGG
GGLGgG
GLGLGG
.GLGGg
GGLGg.
GLGGg.
.GGGg.
..gg..""")]
    brush = art("""
........................RR
......................RRRr
.................YKYRRRr..
..............KKKKK.......
...........YYKKK..........
......GGLYUUY.............
...LLGLLGYYY..............
..LLGGGGg.................
SbGGGgg...................
BBb.......................""")
    galaxy = [art("""
.........BBB
.......BBbBB
.....BBbSbB.
S..BBbPbBB..
BBBbSbbB....
BbPbbBB.....
.BBBB......."""), art("""
..........BB
.......BBBbB
.....BBbbSB.
...BBbSbBB..
SBBbPbbB....
BbSbbBB.....
.BBBB.......""")]
    body = art("""
WKKWccWKKW
KWKKWWKKWK
KKWRUURWKK
KKKRYYRKKK
WKKKRRKKKW
AAKKRRKKAA
.AAKccKAA.""")
    back = ((galaxy, 5, -7, 't'),)
    grow = ((curl, -7, -4),)
    top = ((lock, -14, 4, '2'),)

    def hold(self, d, x, y, t, look):
        d.put(self.brush, x - 16, y + 12, self)


class HoshiRelationship(Teen):
    """白い髪の姫。花の冠とひたいの星、みどりの帯、赤と青のこいがつくるハートの輪"""
    pal = {'i': '#2f8cdc', 'A': '#ffd8d8', 'a': '#f0acb0', 'C': '#fff6f2', 'c': '#ffffff', 'H': '#fff0ec', 'G': '#f4f0fa', 'g': '#c4c0dc', 'L': '#ffffff', 'Y': '#f4c85c', 'W': '#fffaf0', 'E': '#4cb48c', 'e': '#8cdcb8', 'P': '#ffa8a8', 'R': '#f05a50', 'r': '#ffb4a8', 'B': '#3c60d0', 'b': '#a8c4ff', 'k': '#33264a', 'q': '#ffb0b4'}
    float = 3
    crown = 0
    head = put_on(FACE, (SWEEP, 0, 0), (art("""
.Y.
YYY
.Y."""), 8, 5))
    flower = art("""
.W.W.
WWYWW
.YYY.
WWYWW
.W.W.""")
    band = art("""
Y..YY..Y
YYYYYYYY""")
    lock = [art("""
...GGG
.GGGLG
GGLLGG
GLGGgG
.GGLGG
eGLGGg
eEGGg.
.eEGg.
eEEg..
EE...."""), art("""
...GGG
..GGLG
.GLLGG
GGLGgG
GLGLGG
.GLGGg
eEGGg.
eEEGg.
.eEEg.
..EE..""")]
    red = art("""
.............RR..RR...
..........RRRRRRRRkRR.
.......RRRrrrrrrRRRRRR
.....RRRrrrr..R..RRR..
....RRrrr....RR.......
...RRrr...............
..RRrr................
..RRr.................
.RRrr.................
.RRr..................
.RRr..................
.RRr..................
.RRr..................
.RRrr.................
..RRr.................
..RRrr................
...RRr................
...RRrr...............
....RRrr..............
.....RRrr.............
......RRrrr...........
.......RRRrr..........""")
    dress = art("""
..cEYYEc..
.cHEYYEHc.
.ccEEEEcc.
AcccEEcccA
cAccEEccAc
AcAcccccAc
cPcPccPcPc
.PPPPPPPP.""")
    body = [dress, dress]
    top = ((lock, -14, 4, '2'),)
    fore = ((band, -4, -1, '1'), (flower, -9, -1, '1'), (flower, 4, -1, '1'))

    def behind(self, d, x, top, t, look):
        blue = swap(self.red, R='B', r='b')
        d.put(self.red, x - 21, top - 17, self)
        d.put(blue, x - 1, top - 17, self, flip=True)


class HoshiExperience(Teen):
    """獅子舞の頭巾。赤と金に、白いぽんぽんの耳、赤い髪、ひたいの星"""
    pal = {'i': '#3c5ce0', 'A': '#e03c34', 'a': '#a8242c', 'C': '#fff6f2', 'c': '#fff6f2', 'H': '#fff6f2', 'G': '#e03c34', 'g': '#a8242c', 'L': '#ff7c5c', 'W': '#fff6ea', 'w': '#e8d4cc', 'Y': '#ffc93c', 'y': '#d8902c', 'E': '#2c9c74', 'O': '#ff9a2c', 'K': '#3a2030', 'R': '#d83434', 'T': '#e03c34', 'q': '#ffa8a8'}
    fang = True
    crown = -3
    seat = 2
    head = put_on(FACE, (art("""
......GGGGGGGG......
....GGGGGGGGGGGG....
...GGGGGGGGGGGGGG...
..GGGGGGGGGGGGGGGG..
.GGGWWWWWWWWWWWWGGG.
.GWWWWwWWWWwWWWWWWG.
GGWwRRRRRRRRRRRRwWGG
GWWRRRgRRYYRgRRRRWWG
GWRRg...YYYY..gRRRWG
GWRg.....YY.....gRWG
GWR..............RWG
GWWR............RWWG
.GWR............RWG.
..GW............WG.."""), 0, 0))
    lion = art("""
......OYYO......
.....YYEEYY.....
..YYYGYEEYGYYY..
.YWWWYGYYGYWWWY.
.YWOKYGGGGYKOWY.
GGYYYGGYYGGYYYGG
GYGGGGYggYGGGGYG
GGYYYYGGGGYYYYGG""")
    pom = art("""
.WWWW.
WWwWWW
WwWWWW
WWWwWW
WWWWwW
.WWWW.""")
    bell = art("""
RR.RR
RRYRR
.YYY.
.YKY.""")
    train = art("""
......WWW..
.....WWwWW.
.....WWWWW.
......YTY..
.....TYTT..
....TTTYT..
A..TYTTT...
TTTTTTYT...
TYTTYTTT...
.TTYTTT....""")
    body = art("""
.GWWRRWWG.
.GGGRRGGG.
GYGGYYGGYG
WGGYYYYGGW
EEGGGGGGEE
EYEGYYGEYE
.EEWWWWEE.""")
    back = ((flap(train), 4, -11, 't'),)
    top = ((pom, -13, -4, '2'),)
    fore = ((lion, -8, -5, '1'), (bell, -3, 15, '1'))


TEENS = {'kodachi-financial': KodachiFinancial, 'kodachi-human': KodachiHuman, 'kodachi-relationship': KodachiRelationship, 'kodachi-experience': KodachiExperience,
         'mushi-financial': MushiFinancial, 'mushi-human': MushiHuman, 'mushi-relationship': MushiRelationship, 'mushi-experience': MushiExperience,
         'hana-financial': HanaFinancial, 'hana-human': HanaHuman, 'hana-relationship': HanaRelationship, 'hana-experience': HanaExperience,
         'moujuu-financial': MoujuuFinancial, 'moujuu-human': MoujuuHuman, 'moujuu-relationship': MoujuuRelationship, 'moujuu-experience': MoujuuExperience,
         'genjuu-financial': GenjuuFinancial, 'genjuu-human': GenjuuHuman, 'genjuu-relationship': GenjuuRelationship, 'genjuu-experience': GenjuuExperience,
         'marumoko-financial': MarumokoFinancial, 'marumoko-human': MarumokoHuman, 'marumoko-relationship': MarumokoRelationship, 'marumoko-experience': MarumokoExperience,
         'ryujin-financial': RyujinFinancial, 'ryujin-human': RyujinHuman, 'ryujin-relationship': RyujinRelationship, 'ryujin-experience': RyujinExperience,
         'hireshippo-financial': HireshippoFinancial, 'hireshippo-human': HireshippoHuman, 'hireshippo-relationship': HireshippoRelationship, 'hireshippo-experience': HireshippoExperience,
         'tsuno-financial': TsunoFinancial, 'tsuno-human': TsunoHuman, 'tsuno-relationship': TsunoRelationship, 'tsuno-experience': TsunoExperience,
         'genso-financial': GensoFinancial, 'genso-human': GensoHuman, 'genso-relationship': GensoRelationship, 'genso-experience': GensoExperience,
         'kamen-financial': KamenFinancial, 'kamen-human': KamenHuman, 'kamen-relationship': KamenRelationship, 'kamen-experience': KamenExperience,
         'hoshi-financial': HoshiFinancial, 'hoshi-human': HoshiHuman, 'hoshi-relationship': HoshiRelationship, 'hoshi-experience': HoshiExperience}
