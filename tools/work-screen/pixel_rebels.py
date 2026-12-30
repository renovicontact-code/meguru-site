"""作業用画面の相棒の絵：反抗期の 12 タイプ。描き方と決まりは pixel_friends.py と同じ（1 文字が 1 マス）。

もとの絵（public/echo-art/rebel/<タイプ>-1.webp）を見たときに、同じ相棒だとわかる目印（角・耳・髪・色・しっぽ）だけを残して、たまごっちのように簡単にする。
反抗期らしく、目の上に、少しつり上がった眉をつける（brow）。"""
from pixel_friends import Friend, art


# ---- 森系 ----
class Kodachi(Friend):
    """枝の角と葉っぱの髪、木の肌、胸のハート"""
    pal = {'i': '#e8901e', 'G': '#74c83e', 'g': '#3f9432', 'L': '#bdec66', 'A': '#c08650', 'a': '#8c5a36', 'C': '#ffecd0', 'c': '#ffecd0', 'H': '#74492f', 'P': '#f3b79a', 'O': '#ff9d2b', 'q': '#ff9c80'}
    brow = '#6b3f28'
    seat = 2
    head = art("""
.......GGLLGG.......
.....GGGLLGGLGG.....
...GGLLGGGGLLLGGG...
..GGLLGGGGGGLGGGGG..
.GGGGGGGGGGGGGGLGGG.
.GGGgGGGGgGGGgGGGGG.
.GGgAgGGgAgGgAgGgGG.
.GgAAAgGAAAgAAAgAgG.
.gAAAAAgAAAAAAAAAAg.
.AAAAAAAAAAAAAAAAAA.
.AAAAAAAAAAAAAAAAAA.
.AACCCAAAAAAAACCCAA.
.CCCCCCCCCCCCCCCCCC.
..CCCCCCCCCCCCCCCC..
....CCCCCCCCCCCC....""")
    antler = [art("""
..LGG......
.LGGGG.....
GGGGGG.....
GgGGg..LG..
.gGg..LGGG.
...a..GGGg.
...aa..a...
....aaaa...
.....aaa...
......aa...
......aa..."""), art("""
...........
..LGG......
.LGGGG.....
GGGGGG.LG..
GgGGg.LGGG.
.gGa..GGGg.
...aa..a...
....aaaa...
.....aaa...
......aa...
......aa...""")]
    ear = art("""
...AA
..AAA
.AAPA
AAPPA
APPAA
.AAA.""")
    body = art("""
.gGLGGLGg.
gGGgGGgGGg
AAcOccOcAA
AAcOOOOcAA
AAccOOccAA
AAccccccAA
.AAccccAA.""")
    tail = [art("""
.LGG...
LGGGG..
GGGGg..
.gga...
...aa..
a...aa.
aa..aa.
.aaaa.."""), art("""
..LGG..
.LGGGG.
.GGGGg.
..gga..
...aa..
a...aa.
aa..aa.
.aaaa..""")]

    def behind(self, d, x, top, t, look):
        s = -1 if look else 1
        d.put(self.tail[t % 2], x + (5 if s > 0 else -12), self.base - 9, self, flip=s < 0)

    def hat(self, d, x, y, t, look):
        d.put(self.ear, x - 13, y + 7, self)
        d.put(self.ear, x + 8 - (1 if look else 0), y + 7, self, flip=True)
        d.put(self.antler[t % 2], x - 15, y - 8, self)
        d.put(self.antler[(t + 1) % 2], x + 4 - (1 if look else 0), y - 8, self, flip=True)


class Mushi(Friend):
    """くわがたの大きな角と、かたい羽"""
    pal = {'i': '#b5cc24', 'A': '#8cc540', 'a': '#53882c', 'L': '#cdee7c', 'C': '#f7efcf', 'c': '#f7efcf', 'd': '#dccb9c', 'H': '#57443c', 'q': '#f3cfa4', 'W': '#fffbe4'}
    brow = '#3f6a24'
    seat = 4
    crown = 1
    eye_y = 10
    mouth = (8, 13)
    cheek_y = 13
    head = art("""
.........AA.........
.......AALLAA.......
.....AAALLAAAAA.....
....AALLAAAAAAAA....
...AALLAAAAAAAAAA...
..AAALAAAAAAAAAAAA..
.AAAAAAAAAAAAAAAAAA.
.AAAAAAAAAAAAAAAAAA.
.AaaaAAAAAAAAAAaaaA.
.aCCCaaAAAAAAaaCCCa.
.CCCCCCaaAAaaCCCCCC.
.CCCCCCCCaaCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
..CCCCCCCCCCCCCCCC..
....CCCCCCCCCCCC....""")
    horn = art("""
....AAAW
..AAAa..
.AAAa...
.AAa..W.
AAAa.WW.
AAAaWW..
AAAaa...
AAAAa.W.
.AAAaWW.
.AAAAa..
..AAAAa.
...AAAAA""")
    cheek = art("""
AL..
AALL
.AAA
..AA""")
    body = art("""
ALAccccALA
AAAcddcAAA
.AAccccAA.
.HAcddcAH.
.AAccccAA.
AALcddcLAA
.AA.cc.AA.""")
    wing = [art("""
.......AA
.....AAAA
...AALAAA
..AALAAAA
.AALAAALA
.ALAAALAa
AALAALAa.
ALAALAa..
AAAAaa...
Aaa......"""), art("""
......AAA
...AAAAAA
.AALLAAAA
AALAAAAAA
ALAAAALLA
ALAAALAa.
AAAALAa..
AAALAa...
.aaaa....
.........""")]

    def behind(self, d, x, top, t, look):
        d.put(self.wing[t % 2], x - 14, top - 1, self)
        if not look:
            d.put(self.wing[t % 2], x + 5, top - 1, self, flip=True)

    def hat(self, d, x, y, t, look):
        d.put(self.cheek, x - 13, y + 8, self)
        d.put(self.cheek, x + 9, y + 8, self, flip=True)
        d.put(self.horn, x - 13, y - 10, self)
        d.put(self.horn, x + 5 - (1 if look else 0), y - 10, self, flip=True)


class Hana(Friend):
    """大きなピンクの花と、先がピンクの長い葉っぱの耳"""
    pal = {'i': '#2aa886', 'G': '#8ccc56', 'g': '#549a40', 'L': '#cbee8c', 'P': '#ff7ba4', 'p': '#ffc0d2', 'Y': '#ffcf3e', 'C': '#fff4e6', 'c': '#fff4e6', 'A': '#5aae5a', 'H': '#37894c', 'q': '#ff9fae'}
    brow = '#4f7d3a'
    fang = True
    head = art("""
.......GGLLGG.......
.....GGGLLGGGGG.....
...GGGGLGGGGGLGGG...
..GGGGLGGGGGGGLGGG..
.GGGGLGGGGGGGGGLGGG.
.GGGGGGGGGgPPgGGGGG.
.GGGgGGgGGCPPPgGgGG.
.GGgCgGCgCCCPPCgCgG.
.GgCCCgCCCCCCPCCCCg.
.gCCCCCCCCCCCCCCCCg.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
.CCCCCCCCCCCCCCCCCC.
..CCCCCCCCCCCCCCCC..
....CCCCCCCCCCCC....""")
    leaf = [art("""
......LL.
...LLGGG.
.LGGGGGg.
.gGGGGg..
...gGg...
....g...."""), art("""
.........
.LLLLL...
LGGGGGGL.
.gGGGGGg.
...ggGg..
....g....""")]
    flower = art("""
..PPP.PP.
.PPpPPPPP
.PpPPPpPP
PPPPYPPP.
PpPYYYPPP
PPPPYPPpP
.PPpPPPP.
..PPPpPP.
...PPP...""")
    ear = [art("""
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
..P...."""), art("""
....GGG
..GGGGG
.GGLGGG
GGLGGGg
GLGGGg.
GGGGPg.
PGGPP..
PPPPP..
.PPP...
..P....
.......""")]
    body = art("""
.AAAYYAAA.
.AAccccAA.
.AccccccA.
AAccccccAA
AAccccccAA
AAccccccAA
.AAccccAA.""")
    tail = [art("""
.....PP.
....PPPP
....PpPP
....gPPg
.....gg.
g....g..
gg..gg..
.gggg..."""), art("""
......PP
.....PPP
.....PpP
.....gPg
.....gg.
g....g..
gg..gg..
.gggg...""")]

    def behind(self, d, x, top, t, look):
        s = -1 if look else 1
        d.put(self.tail[t % 2], x + (6 if s > 0 else -14), self.base - 9, self, flip=s < 0)

    def hat(self, d, x, y, t, look):
        d.put(self.ear[t % 2], x - 15, y + 5, self)
        d.put(self.ear[t % 2], x + 8 - (1 if look else 0), y + 5, self, flip=True)
        d.put(self.leaf[t % 2], x - 2, y - 5, self)

    def front(self, d, x, y, t, look):
        d.put(self.flower, x - 12 + (1 if look else 0), y - 3, self)


# ---- 獣系 ----
class Moujuu(Friend):
    """黒い毛並みに、燃えるような赤いたてがみ"""
    pal = {'i': '#3f92f4', 'A': '#5a4b5c', 'a': '#43374a', 'R': '#ee4632', 'r': '#c02e34', 'O': '#ffa044', 'W': '#fff5ea', 'P': '#f3bcaa', 'H': '#fff5ea', 'q': '#ff938a'}
    brow = '#2c2030'
    four = True
    fang = True
    eye_y = 8
    head = art("""
....................
.....RRR..RR........
...RRROORRRRR.RR....
..RRROORRROORRRRRR..
.RRRRRRRRROORRRRRRR.
.RAARRRRRRRRRRAAARR.
.AAAAARRRRRRAAAAAAA.
AAAAAAARRRRAAAAAAAAA
AAAAAAAARRAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAWWWWAAAAAAAA
WAAWWWWWWWWWWWWWWAAW
.WWWWWWWWWWWWWWWWWW.
..WWWWWWWWWWWWWWWW..
....WWWWWWWWWWWW....""")
    flame = [art("""
...RR.......
..RRR..RR...
..ROR.RRR...
.RROORROR.R.
RRROORROORRR
.RRRRRRRRRRR"""), art("""
.....RR.....
...RRR...RR.
..RROR.RRR..
.RROORROR.RR
.RROORROORRR
RRRRRRRRRRRR""")]
    ear = art("""
.AAAA.
AAPPAA
APPPPA
APPPPA
AAPPAA
.AAAA.""")
    mane = art("""
..RR
.RRR
RROR
.ROR
RRRR
.ROR
RRRR
.RRR
..RR""")
    body = art("""
RRRWWWWRRR
RRWWRRWWRR
ARWRRRRWRA
AAWWRRWWAA
AAAWWWWAAA
AARAAAARAA
.AAAAAAAA.""")
    tail = [art("""
.O..O.....
OROROR....
ORRRRRR...
RRRRRRRR..
.RRRRRRR..
.RRRRRRAA.
..RRRRAAAA
...RRAAAAA
.....AAAA."""), art("""
..........
O.O..O....
ORROROR...
RRRRRRRR..
RRRRRRRR..
.RRRRRRAA.
.RRRRRAAAA
...RRAAAAA
.....AAAA.""")]
    trunk = art("""
..RRRRRAAAAA......
.RRRRAAAAAAAAAAAA.
ARRAAAAAAARAAAAAAA
AAAAAARAAARAAAAAAA
.WWWWWWWWWWWWWWWW.""")

    def behind(self, d, x, top, t, look):
        if look:
            d.put(self.tail[t % 2], x - 13, self.base - 10, self)
        else:
            d.put(self.tail[t % 2], x + 3, self.base - 10, self, flip=True)

    def hat(self, d, x, y, t, look):
        d.put(self.mane, x - 12, y + 7, self)
        d.put(self.mane, x + 8 - (1 if look else 0), y + 7, self, flip=True)
        d.put(self.flame[t % 2], x - 6, y - 4, self)
        d.put(self.ear, x - 12, y - 1, self)
        d.put(self.ear, x + 6 - (1 if look else 0), y - 1, self)


class Genjuu(Friend):
    """つばさのように広がる、紫と金の大きな耳"""
    pal = {'i': '#4c5ce0', 'A': '#fffaf6', 'a': '#ded6f0', 'W': '#fffaf6', 'V': '#b29cf2', 'B': '#86bdfb', 'Y': '#ffd98a', 'H': '#a48ee6', 'q': '#ffb4c4'}
    four = True
    head = art("""
....................
.......BB.VV........
......BBBVVV........
....AAABBVYVVAAA....
..AAAAABBYBYVAAAAA..
.AAAAAAABYBYAAAAAAA.
.AAAAAAAAYYAAAAAAAA.
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
.AAAAAAAAAAAAAAAAAA.
AAAAAAAAAAAAAAAAAAAA
..AAAAAAAAAAAAAAAA..
...A.AAAAAAAAAA.A...""")
    crest = [art("""
.YY.......
YYYY......
..YYB..VV.
..BBBBVVV.
...BBBVVV.
...BBBVV.."""), art("""
..........
.YYY......
YYYYB...VV
..BBBBVVV.
...BBBVVV.
...BBBVV..""")]
    ear = [art("""
.YYY...........
YYYYYY.........
Y..YYYVVV......
...YVVVVVVVA...
..YYVVBBVVVAAA.
..YVVBBBBVVVAAA
..YVVVBBVVVVAAA
...YVVVVVVVVAAA
...YYYVVVVVAAA.
.....YYYVVAA...
.......YYY....."""), art("""
...............
..YYY..........
YYYYYYVV.......
YY.YVVVVVVVA...
..YYVVBBVVVAAA.
..YVVBBBBVVVAAA
..YVVVBBVVVVAAA
..YYVVVVVVVVAAA
...YYYVVVVVAAA.
.....YYYYAAA...
...............""")]
    body = art("""
VBAAAAAABV
BVAAAAAAVB
AVVAAAAVVA
AAVAAAAVAA
AAAAAAAAAA
AAAAAAAAAA
.AAAAAAAA.""")
    trunk = art("""
..AAAAAAAAAA......
.AAAAAAAAAAAAAAAA.
AAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAA
.aaaaaaaaaaaaaaaa.""")
    tail = [art("""
....YYYY...
..YYVVVYY..
.YVVVVVVYY.
.YVVBBVVVY.
YVVBBBBVVAA
YVBBAABVVAA
YVVAAAAVAAA
.YVVAAAAAA.
..YYAAAA..."""), art("""
...YYYY....
.YYVVVYY...
YYVVVVVVY..
YVVBBVVVYY.
YVBBBBVVAA.
YVBAABVVAAA
YVVAAAVAAAA
.YVVAAAAAA.
..YYAAAA...""")]

    def behind(self, d, x, top, t, look):
        if look:
            d.put(self.tail[t % 2], x - 14, self.base - 10, self)
        else:
            d.put(self.tail[t % 2], x + 3, self.base - 10, self, flip=True)

    def hat(self, d, x, y, t, look):
        d.put(self.ear[t % 2], x - 20, y, self)
        d.put(self.ear[t % 2], x + (1 if look else 5), y, self, flip=True)
        d.put(self.crest[t % 2], x - 7, y - 4, self)


class Marumoko(Friend):
    """もこもこの、まるいピンクの体"""
    pal = {'i': '#22a898', 'A': '#fbbcbc', 'a': '#ea969c', 'L': '#ffdcd8', 'c': '#ffdcd8', 'H': '#ffdcd8', 'P': '#ffeee4', 'q': '#ff8a94'}
    brow = '#c06a74'
    body_x = -7
    eye_y = 8
    head = art("""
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
AAAAAALLLLLLLLAAAAAA
AAAALLLLLLLLLLLLAAAA
.AAAALLLLLLLLLLAAAA.
...AA.AALLLLAA.AA...""")
    ear = art("""
.A......
.AAA....
AAPAAA..
AAPPPAA.
AAPPPPAA
AAAPPPAA
.AAAAAA.""")
    body = art("""
..AA.LLLLLAA..
.AAALLLLLLAAA.
AAALLLLLLLLAAA
.AALLaLLaLLAA.
AAALLLLLLLLAAA
AAAALLLLLLAAAA
.AAA.AAAA.AAA.""")
    tail = [art("""
..AA..
.ALLA.
ALLAAA
AAAAAA
.AAAA."""), art("""
.AA...
ALLA..
ALAAA.
AAAAAA
.AAAA.""")]

    def behind(self, d, x, top, t, look):
        if look:
            d.put(self.tail[t % 2], x - 12, self.base - 7, self)
        else:
            d.put(self.tail[t % 2], x + 6, self.base - 7, self, flip=True)

    def hat(self, d, x, y, t, look):
        d.put(self.ear, x - 12, y - 4, self)
        d.put(self.ear, x + 4 - (1 if look else 0), y - 4, self, flip=True)


# ---- ドラゴン系 ----
class Ryujin(Friend):
    """太い金の角・胸の金のよろい・大きなつばさ"""
    pal = {'i': '#ffab24', 'R': '#f2502f', 'r': '#c8382c', 'A': '#f2502f', 'H': '#ffcb42', 'Y': '#ffcb42', 'y': '#e79a24', 'L': '#fff0a0', 'C': '#ffe9c8', 'c': '#ffe9c8', 'o': '#ffbe58', 'w': '#ff9b5c', 'q': '#ff9a80'}
    brow = '#8f2424'
    fang = True
    crown = 2
    eye_y = 7
    cheek_y = 11
    head = art("""
......RR.YY.RR......
....RRRRYYYYRRRR....
..RRRRRRYLYYRRRRRR..
.RRRRRRYYLYYYRRRRRR.
.RRRRRRRYYYYRRRRRRR.
RRRRRRRRRYYRRRRRRRRR
RRRRRRRRRYYRRRRRRRRR
RRRRRRRRRRRRRRRRRRRR
RRRRRRRRRRRRRRRRRRRR
RRRRRRRRRRRRRRRRRRRR
RRRRRRCCCCCCCCRRRRRR
.RRCCCCCCCCCCCCCCRR.
.RCCCCCCCCCCCCCCCCR.
..CCCCCCCCCCCCCCCC..
....CCCCCCCCCCCC....""")
    horn = art("""
...YY...
..YYY...
.YYYy...
.YYYy...
YYYYy...
YLYYYy..
YYLYYYY.
.YYLYYYY
..yYYYYY""")
    spike = art("""
YYy.
.YYy
YYy.""")
    body = art("""
.RYYYYYYR.
RRYLYYYYRR
RRRYLYYRRR
RRccYYccRR
RRccccccRR
RRccccccRR
.RRccccRR.""")
    wing = [art("""
R...........
RRR.........
RoRRR...RR..
RooRRRRRRRR.
RoooRwwRRRRR
RooowRwwwRRR
.oooowRwwwRR
.ooooowRwwRR
..oo.ooowwR.
..o...ooow..
.......oo..."""), art("""
............
............
RRRR....RR..
RooRRRRRRRR.
RooooRwRRRRR
RoooowRwwRRR
oooooowRwwRR
ooooooowRwRR
oo.oooooowR.
o...oo.ooo..
........o...""")]
    tail = [art("""
...Y.....
..YYY....
.YYYYY...
...R.....
R..RR....
RR..RR...
RRRRRR...
.RRRR...."""), art("""
....Y....
...YYY...
..YYYYY..
....R....
R...RR...
RR..RR...
RRRRRR...
.RRRR....""")]

    def behind(self, d, x, top, t, look):
        if look:
            d.put(self.tail[t % 2], x - 13, self.base - 8, self, flip=True)
            d.put(self.wing[t % 2], x - 16, top - 5, self)
        else:
            d.put(self.wing[t % 2], x - 17, top - 5, self)
            d.put(self.wing[t % 2], x + 5, top - 5, self, flip=True)
            d.put(self.tail[t % 2], x + 4, self.base - 8, self)

    def hat(self, d, x, y, t, look):
        d.put(self.horn, x - 12, y - 6, self)
        d.put(self.horn, x + 4, y - 6, self, flip=True)
        d.put(self.spike, x - 12, y + 7, self)
        d.put(self.spike, x + 8, y + 7, self, flip=True)


class Wyvern(Friend):
    """白くて長いたてがみと、うしろへ伸びる金の角。白い筋の入った大きなつばさ"""
    pal = {'i': '#ffb52e', 'R': '#dc3a3c', 'r': '#a82630', 'A': '#dc3a3c', 'H': '#ffcf5c', 'Y': '#ffcf5c', 'y': '#d99a30', 'W': '#fff6f2', 'w': '#e6d0d8', 'C': '#ffe8d0', 'c': '#ffe8d0', 'd': '#f0c6a4', 'o': '#ff8d62', 'q': '#ff9a90'}
    brow = '#7c1c28'
    handless = True
    seat = 2
    crown = 1
    eye_y = 8
    cheek_y = 11
    head = art("""
.......WW..WW.......
....WWWWWYYWWWWW....
...WWWWRRYYRRWWWW...
..WWWRRRRYYRRRRWWW..
.WWRRRRRRYYRRRRRRWW.
.WRRRRRRRRRRRRRRRRW.
WWRRRRRRRRRRRRRRRRWW
WRRRRRRRRRRRRRRRRRRW
WRRRRRRRRRRRRRRRRRRW
WRRRRRRRRRRRRRRRRRRW
WRRRRRRRRRRRRRRRRRRW
WRRRRRCCCCCCCCRRRRRW
.WRRCCCCCCCCCCCCRRW.
..RCCCCCCCCCCCCCCR..
....CCCCCCCCCCCC....""")
    horn = art("""
.Y......
YY......
YYy.....
YYy.....
.YYy....
.YYYy...
..YYYy..
..YYYYy.
...YYYYy
....YYYY""")
    mane = [art("""
....WWWW
..WWWWWW
.WWWwWWW
WWWwWWWW
W.WWWWwW
.WWWWwWW
WWWwWWWW
W.WWWWwW
.WWWWwWW
WWWWWWW.
W.WWWWW.
..WW.WW.
.....W.."""), art("""
....WWWW
..WWWWWW
WWWWwWWW
W.WwWWWW
.WWWWWwW
WWWWWwWW
W.WwWWWW
.WWWWWwW
WWWWWwWW
W.WWWWW.
.WWWWWW.
.W.WWW..
....W...""")]
    tuft = art("""
..W...W..W..
.WWW.WW.WWW.
WWwWWWWWWwWW
WWWWwWWwWWWW""")
    body = art("""
.RccccccR.
RRddddddRR
RRccccccRR
RRddddddRR
RRccccccRR
RRddddddRR
.RRccccRR.""")
    wing = [art("""
RR...........
RYRR.........
RoRRRR...YY..
RWoRRRRRRRR..
RWWooRoRRRRR.
RoWWoooRRRRRR
.ooWWooWoRRRR
.oooWWoWWoRRR
..ooooooWWRR.
..oo.ooooWR..
...o...ooo...
........o...."""), art("""
.............
.............
RRRR.....YY..
RYoRRRRRRRR..
RWWoRRRRRRRR.
RoWWooRooRRRR
oooWWooWooRRR
ooooWWoWWoRRR
oo.ooooooWWR.
o...oo.ooooR.
........ooo..
.........o...""")]
    tail = [art("""
WR......
RWRR....
.RWWR...
..RRR...
R..RR...
RR.RR...
RRRRR...
.RRR...."""), art("""
........
RWRR....
RRWWR...
.RRRR...
R..RR...
RR.RR...
RRRRR...
.RRR....""")]

    def behind(self, d, x, top, t, look):
        if look:
            d.put(self.tail[t % 2], x - 13, self.base - 8, self, flip=True)
            d.put(self.wing[t % 2], x - 20, top - 5 - self.wing_up, self)
        else:
            d.put(self.wing[t % 2], x - 21, top - 5 - self.wing_up, self)
            d.put(self.wing[t % 2], x + 8, top - 5 - self.wing_up, self, flip=True)
            d.put(self.tail[t % 2], x + 4, self.base - 8, self)

    def hat(self, d, x, y, t, look):
        d.put(self.mane[t % 2], x - 15, y + 3, self)
        d.put(self.mane[t % 2], x + 7 - (1 if look else 0), y + 3, self, flip=True)
        d.put(self.tuft, x - 6, y - 3, self)
        d.put(self.horn, x - 11, y - 8, self)
        d.put(self.horn, x + 3 - (1 if look else 0), y - 8, self, flip=True)


class Tsuno(Friend):
    """ひたいの青い水晶の角と、青いまだら"""
    pal = {'i': '#f2901e', 'A': '#f7f9ff', 'a': '#cbd8f0', 'W': '#fff3d6', 'c': '#fff3d6', 'B': '#74bffa', 'b': '#3f92e4', 'L': '#d2f2ff', 'Y': '#ffd584', 'H': '#ffd584', 'q': '#ffb0a8'}
    four = True
    fang = True
    crown = -4
    seat = 1
    head = art("""
....................
.......AAAAAA.......
....AABAAAAAABAA....
..AABBBAAAAAAABBAA..
.AABBBAAAAAAAABBBAA.
.AAABAAAAAAAAAABAAA.
.AAAAAAAAAAAAAAAAAA.
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AAAAAAAAAAAAAAAAAAAA
AABAAAAAAAAAAAAAAAAA
.BBAAAAAAAAAAAAAABB.
.AAAAAAAAAAAAAAAABA.
..AAAAAAAAAAAAAAAA..
....AAAAAAAAAAAA....""")
    crystal = art("""
...L..
...LB.
..LLB.
..LBb.
..LBb.
.LLBb.
.LBBb.
.LBBbb
LLBBbb
YLBBbY
.YYYY.""")
    fin = [art("""
Y.......
BBY.....
.BBBB...
YBBBBAA.
.YBBBAAA
YBBBAAA.
.YYBBA..
...YB..."""), art("""
........
YY......
.BBBY...
YBBBBAA.
YYBBBAAA
.BBBAAA.
YYBBBA..
...YB...""")]
    body = art("""
.AAccccAA.
.BAccccAB.
.AccccccA.
AAccccccAA
ABccccccBA
AAccccccAA
.AAccccAA.""")
    tail = [art("""
.BB.......
YBBB......
.BBBY.....
..BB......
..AA......
.bAAA.....
..AAAA..A.
.bAAAAAAA.
...AAAAA.."""), art("""
..........
..BB......
.YBBB.....
..BBBY....
..BBA.....
.bAAA.....
..AAAA..A.
.bAAAAAAA.
...AAAAA..""")]
    trunk = art("""
..AABBAAABBA......
.AABBBAAAABBAAAAA.
AAAABAAAAAAAAAAAAA
AAAAAAAABAAAAAAAAA
.WWWWWWWWWWWWWWWW.""")

    def behind(self, d, x, top, t, look):
        if look:
            d.put(self.tail[t % 2], x - 12, self.base - 9, self)
        else:
            d.put(self.tail[t % 2], x + 2, self.base - 9, self, flip=True)

    def hat(self, d, x, y, t, look):
        d.put(self.fin[t % 2], x - 15, y + 2, self)
        d.put(self.fin[t % 2], x + 7 - (2 if look else 0), y + 2, self, flip=True)

    def front(self, d, x, y, t, look):
        d.put(self.crystal, x - 3 + (2 if look else 0), y - 7, self)


# ---- 精霊系 ----
class Genso(Friend):
    """先がくるんとしたフードと、ひたいの 4 色の宝石。すそは、炎・水・風・木の色"""
    pal = {'i': '#2f94de', 'V': '#cdbbf5', 'v': '#a994e2', 'A': '#f8f3ff', 'B': '#a5e0fb', 'F': '#fffaf5', 'H': '#fffaf5', 'R': '#ff8a48', 'U': '#4aa8f8', 'G': '#5fd6a8', 'E': '#8fd24c', 'Y': '#ffd069', 'q': '#ffb0bc', 'D': '#f0483c'}
    crown = 4
    body_x = -9
    rest = (10, 6)
    eye_y = 13
    mouth = (8, 16)
    cheek_y = 16
    head = art("""
.......VVVVV........
.....VVAAAAVVV..VV..
....VAAAABAAAVVVVVV.
...VAAAABBAAAAVVVV..
...VAAAABBAAAAAVV...
..VAAAABBAAAAAAAV...
..VAAAAAAAAAAAAAAV..
.VAAAAAVVVVVVAAAAAV.
.VAABAVFFFFFFVVAAAV.
VAABBVFFFFFFFFVABAAV
VAABVFFFFFFFFFFVBBAV
VAAVFFFFFFFFFFFFVBAV
VAVFFFFFFFFFFFFFFVAV
VAVFFFFFFFFFFFFFFVAV
VVFFFFFFFFFFFFFFFFVV
.VFFFFFFFFFFFFFFFFV.
.VFFFFFFFFFFFFFFFFV.
..VFFFFFFFFFFFFFFV..
....FFFFFFFFFFFF....""")
    brim = art("""
...VV
..VAA
.VAAB
VAABB
VAABA
VVAAA
.VVVV""")
    gem = art("""
.G.
DYU
.E.""")
    body = art("""
.....AAAYYAAA.....
.....AAAYYAAA.....
....AAAAAAAAAA....
...AAUUAAAGGAAA...
.RRRUUUUAGGGGEEEE.
RRRRUUUUUGGGGGEEEE
.RR.RUU.UU.GG..EE.""")

    def hat(self, d, x, y, t, look):
        d.put(self.brim, x - 13, y + 9, self)
        d.put(self.brim, x + 8, y + 9, self, flip=True)

    def front(self, d, x, y, t, look):
        d.put(self.gem, x - 1 + (1 if look else 0), y + 9, self, edge=None)


class Kamen(Friend):
    """炎のように逆立つ、紺と白の髪。顔の半分をかくす、きつねの面"""
    pal = {'i': '#4d6af4', 'N': '#4656b8', 'n': '#333f92', 'W': '#eff1ff', 'V': '#b9c1f6', 'F': '#eee7ff', 'A': '#eee7ff', 'H': '#eee7ff', 'M': '#fff1d2', 'm': '#f0c878', 'Y': '#e2a63c', 'K': '#33243f', 'B': '#7fb4ff', 'b': '#dcecff', 'q': '#d9a4ec'}
    brow = '#4656b8'
    float = 3
    skin = 'N'
    crown = 7
    eyes = (4,)             # 右目は、お面の下
    cheeks = (2,)
    eye_y = 14
    mouth = (7, 17)
    cheek_y = 17
    head = art("""
.....NN.............
....NNN....NN.......
....NNW...NNN.......
...NNWWN..NWNN..N...
...NNWWNNNWWNN.NN...
...NNNWWNNWWNNNNN...
...NNNWWNNWWWNNNNN..
..NNWWWNNWWWNNWNNN..
.NNWWNNNWWNNNWWWNNN.
.NWWNNWWWWNWWWWNNNN.
NNWWWWWWWWWWWWWWWNNN
NWWWVWWWWVWWWWWWWWNN
NWWVFVWWVFVWWWWWWWWN
WWVFFFVVFFFVVVWWWWWW
WWFFFFFFFFFFFFFFFWWW
.WFFFFFFFFFFFFFFFFW.
.WFFFFFFFFFFFFFFFFW.
.WFFFFFFFFFFFFFFFFW.
..FFFFFFFFFFFFFFFF..
...FFFFFFFFFFFFFF...
.....FFFFFFFFFF.....""")
    lock = [art("""
..WW
.WWN
WWNN
WNN.
WWN.
.WWN
..WN
.WN."""), art("""
..WW
.WWN
WWNN
WWN.
.WN.
.WNN
WWN.
.W..""")]
    mask = art("""
MM.....MM
MKM...MKM
MKMMmMMKM
MMMmMMMMM
MMMmMMMMM
MMMMmMMMM
MKKMMMKKM
MMKKMKKMM
.MMMMMMM.
..MMMMM..
...MKM...""")
    body = [art("""
.NNNYYNNN.
NNNFBBFNNN
NNFFFFFFNN
NNFFFFFFNN
.NVFFFFVN.
..VVFFVN..
...VVVV...
.....VV..."""), art("""
.NNNYYNNN.
NNNFBBFNNN
NNFFFFFFNN
NNFFFFFFNN
.NVFFFFVN.
..NVFFVV..
...VVVV...
...VV.....""")]
    wisp = [art("""
.B..
.BB.
BbBB
BbbB
.BB."""), art("""
..B.
.BB.
BBbB
BbbB
.BB.""")]

    def hat(self, d, x, y, t, look):
        d.put(self.lock[t % 2], x - 13, y + 12, self)
        d.put(self.lock[t % 2], x + 9, y + 12, self, flip=True)
        d.put(self.wisp[t % 2], x - 17, y + 21 + t % 2, self)
        d.put(self.wisp[(t + 1) % 2], x + 13, y + 18 - t % 2, self)

    def front(self, d, x, y, t, look):
        d.put(self.mask, x + 1 + (1 if look else 0), y + 8, self)


class Hoshi(Friend):
    """星のもようの長い耳と、雲のような髪、金の輪"""
    pal = {'i': '#3f6ae6', 'W': '#fdfcff', 'V': '#ccd2fb', 'B': '#a8cffb', 'A': '#fdfcff', 'H': '#fdfcff', 'Y': '#ffcc52', 'U': '#3f8ce8', 'q': '#ffb4c8'}
    float = 3
    crown = 7
    eye_y = 15
    mouth = (8, 18)
    cheek_y = 18
    head = art("""
............VVV.....
..........VVWWVV....
.........VVWV.VV....
.....VVV.VWWVV......
....VWWVVVWWWVVV....
...VWWVVWWWWVVWWV...
..VWWVVWWWWWWVVWWV..
..VWWWWVWWWWVWWWWV..
..VWWWVWWWWWWVWWWV..
.VWWWVVWWWWWWVVWWWV.
.VWWVVWWWWWWWWVVWWV.
VVVVVWWWWWWWWWWVVVVV
VVWWWWWWWWWWWWWWWWVV
WWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWW
WWWWWWWWWWWWWWWWWWWW
.WWWWWWWWWWWWWWWWWW.
.WWWWWWWWWWWWWWWWWW.
..WWWWWWWWWWWWWWWW..
....WWWWWWWWWWWW....""")
    star = art("""
...Y...
..YYY..
YYYYYYY
..YYY..
...Y...""")
    ear = [art("""
....WWW
..WWWWW
.WWVWWW
.WVVVWW
WWVVBBW
WVBBBB.
WVBYBB.
WBYYYB.
WBBYBB.
.BBBB..
..BB..."""), art("""
...WWWW
.WWWWWW
WWVVWWW
WVVVBBW
WVBBBB.
WVBYBB.
WBYYYB.
WBBYBB.
.BBBB..
..BB...
.......""")]
    body = [art("""
.WYYUUYYW.
.WWWUUWWW.
.WWWWWWWW.
WWWWWWWWWW
WWWWWWWWWW
.VWWWWWWV.
..VVWWWV..
.....BVV.."""), art("""
.WYYUUYYW.
.WWWUUWWW.
.WWWWWWWW.
WWWWWWWWWW
WWWWWWWWWW
.VWWWWWWV.
..VWWWVV..
..VVB.....""")]
    ring = art("""
.......YYYYYYYY.......
...YYYY........YYYY...
.YY................YY.
Y....................Y""")

    ring_front = art("""
Y....................Y
.YY................YY.
...YYYY........YYYY...
.......YYYYYYYY.......""")

    def hat(self, d, x, y, t, look):
        d.put(self.ring, x - 11, y + t % 2, self, edge=None)
        d.put(self.ear[t % 2], x - 15, y + 11, self)
        d.put(self.ear[t % 2], x + 8 - (1 if look else 0), y + 11, self, flip=True)

    def front(self, d, x, y, t, look):
        d.put(self.ring_front, x - 11, y + 3 + t % 2, self, edge=None)
        d.put(self.star, x - 4 + (2 if look else 0), y + 9, self, edge=None)
        for i, (dx, dy) in enumerate(((-17, 8), (15, 6), (14, 25))):
            d.put(['.Y.', 'YYY', '.Y.'] if (t + i) % 2 else ['Y'], x + dx, y + dy, self, edge=None)


REBELS = {'kodachi': Kodachi, 'mushi': Mushi, 'hana': Hana, 'moujuu': Moujuu, 'genjuu': Genjuu, 'marumoko': Marumoko,
          'ryujin': Ryujin, 'hireshippo': Wyvern, 'tsuno': Tsuno, 'genso': Genso, 'kamen': Kamen, 'hoshi': Hoshi}
