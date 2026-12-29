"""入会した日と同じ日にだけ、庭に出る飾り（1〜11か月・1〜5年の16種類）。

  python scenes.py <名前（m1〜m11・y1〜y5）> <出力.png> [倍率] [サンプル数]

飾りの数は、月の数・年の数と同じにしてある（3か月なら風船が3つ、5年ならケーキが5段）。
"""
import sys

sys.dont_write_bytecode = True
from pieces import *
import kit

POSTS = (172, 350, 520, 684, 850)   # 軒先でひもを留める場所（背景の絵の x）
EAVE = 696
LEFT, RIGHT = (252, 1096), (770, 1120)  # 相棒の左右の、開けた芝生


def eaves(drop=0.26, dy=0.0, depth=-0.22, posts=POSTS):
    return [sag(P(a, EAVE + dy, depth), P(b, EAVE + dy, depth), drop) for a, b in zip(posts, posts[1:])]


def whole(drop=0.26, dy=0.0, depth=-0.22):
    pts = []
    for s in eaves(drop, dy, depth):
        pts += s if not pts else s[1:]
    return pts


def bows(color, size=0.2, posts=POSTS):
    for x in posts:
        bow(P(x, EAVE + 2, -0.34), size, color)


def m1():  # 花の綱が1本
    for s in eaves(0.30):
        garland(s, ['rose', 'cream', 'coral', 'white'], 0.12, 0.10, 95, 11, 0.045)
    for x in POSTS:
        bloom('rose', P(x, EAVE, -0.36), 0.13, (0, -1, 0.1))
    basket(G(*RIGHT), 0.30, ['cream', 'rose', 'coral', 'white'])
    tuft(G(*RIGHT), 0.17)


def m2():  # まるい花の木が2本
    for s in eaves(0.24):
        bunting(s, ['sky', 'cream', 'sun', 'mint'], 8, 0.27)
    bows('cream', 0.17)
    for x, y in ((240, 1092), (790, 1100)):
        topiary(G(x, y), 0.80, ['sun', 'cream'], 'sky')
        tuft(G(x, y), 0.12)


def balloons(foot, spots, size=0.23, weight='gold'):
    foot = Vector(foot)
    gift(foot, 0.17, weight, 'cream', 0.5)
    tuft(foot, 0.12)
    with upright(foot):
        for dx, dy, h, c in spots:
            balloon(foot + Vector((dx, dy, h)), size * r(0.95, 1.05), c, foot + up * 0.2)


def m3():  # 風船が3つ
    for s in eaves(0.28):
        swag(s, 'cream', 0.15)
    bows('coral', 0.24)
    balloons(G(*RIGHT), [(-0.30, 0.0, 1.42, 'rose'), (0.27, -0.05, 1.56, 'sun'), (-0.02, 0.10, 1.90, 'sky')], 0.235, 'coral')
    meadow(248, 1090, ['white', 'coral', 'cream'], 16)


def m4():  # 提灯が4つ
    for s in eaves(0.12):
        garland(s, ['white'], 0.11, 0.06, 85, 4, 0.035)
    for x in (261, 435, 602, 767):
        lantern(P(x, EAVE + 8, -0.34), 0.29, '#f7cf93', 0.05)
    meadow(248, 1090, ['coral', 'sun', 'white'], 18)
    meadow(770, 1110, ['sun', 'white', 'coral'], 18)


def m5():  # 風鈴が5つ
    line(whole(0.05), 0.01, mat(ROPE))
    for i, (x, tint, strip) in enumerate(((225, '#bfe3ff', '#6f9df0'), (398, '#ffd3dc', '#f08aa0'), (560, '#c9f1dc', '#5fb98a'), (720, '#fff0b8', '#f0b13c'), (806, '#dccbff', '#a37fe0'))):
        chime(P(x, EAVE + 4, -0.36), 0.245, tint, strip, (0.05, 0.14, 0.06, 0.13, 0.05)[i], (0.3, -0.25, 0.2, -0.3, 0.25)[i])
    meadow(248, 1090, ['sky', 'white', 'lilac'], 20)
    meadow(770, 1112, ['white', 'sky', 'lilac'], 20)


def m6():  # 鉢植えが6つ
    for s in eaves(0.27):
        garland(s, ['sun', 'white', 'lilac', 'sky'], 0.11, 0.085, 85, 9, 0.04)
    pots = (((214, 1052), 0.27, ['lilac', 'white']), ((300, 1078), 0.31, ['sun', 'cream']), ((216, 1132), 0.34, ['rose', 'white']),
            ((690, 1080), 0.30, ['sky', 'white']), ((800, 1068), 0.30, ['coral', 'sun']), ((752, 1140), 0.35, ['cream', 'lilac']))
    for (x, y), s, kinds in pots:
        pot(G(x, y), s * 0.84, kinds, 18, r_color())


def r_color():
    return kit.rng.choice(('#c8744a', '#d08a5c', '#b9653f'))


def m7():  # 星が7つ
    for s in eaves(0.10):
        garland(s, ['cream'], 0.10, 0.055, 70, 5, 0.03)
    for i, x in enumerate((206, 290, 395, 478, 565, 650, 772)):
        star(P(x, EAVE + 6, -0.36), (0.21, 0.17, 0.23, 0.17, 0.20, 0.24, 0.21)[i], ('gold', 'cream', 'gold', 'sun', 'cream', 'gold', 'sun')[i], (0.16, 0.42, 0.10, 0.36, 0.12, 0.20, 0.14)[i], 0, (0.3, -0.3, 0.2, -0.2, 0.35, -0.25, 0.2)[i])
    meadow(248, 1090, ['sun', 'gold', 'white'], 20)
    meadow(770, 1112, ['gold', 'white', 'sun'], 20)


def m8():  # 睡蓮が8つ
    spots = ((262, 948, 'white'), (300, 930, 'rose'), (296, 972, 'rose'), (344, 950, 'white'), (352, 980, 'cream'), (392, 930, 'cream'), (404, 966, 'rose'), (440, 946, 'white'))
    for i, (x, y, c) in enumerate(spots):
        g = G(x, y)
        pad(g + Vector((0.09, 0.05, 0)), 0.155, i * 1.7)
        pad(g + Vector((-0.10, -0.04, 0)), 0.12, i * 2.3 + 1)
        lily(g, 0.145, c)
    for s in eaves(0.30):
        garland(s, ['white', 'cream', 'rose'], 0.11, 0.085, 85, 9, 0.04)
    bows('rose', 0.2)
    basket(G(*RIGHT), 0.29, ['white', 'rose', 'cream'])
    tuft(G(*RIGHT), 0.16)


def m9():  # 紙の花が9つ
    line(whole(0.06), 0.009, mat(ROPE))
    for i, (x, c) in enumerate(((198, 'rose'), (262, 'sun'), (322, 'mint'), (392, 'sky'), (470, 'coral'), (548, 'cream'), (622, 'lilac'), (716, 'rose'), (806, 'sun'))):
        a = P(x, EAVE + 3, -0.36)
        if i % 2:
            rosette(a, (0.0, 0.22, 0, 0.23, 0, 0.21, 0, 0.23)[i], c, 'cream' if c != 'cream' else 'coral', 0.10)
        else:
            pom(a, 0.19 + 0.02 * (i % 3), c, (0.05, 0, 0.12, 0, 0.16, 0, 0.13, 0, 0.06)[i])
    petals(262, 1100, ['rose', 'sun', 'mint', 'sky', 'lilac'], 30, 95, 50)
    petals(770, 1120, ['coral', 'sun', 'sky', 'lilac', 'rose'], 30, 100, 50)


def m10():  # かざぐるまが10本
    for s in eaves(0.22):
        bunting(s, ['rose', 'cream', 'mint', 'cream'], 7, 0.24)
    sets = (('rose', 'cream'), ('sky', 'white'), ('sun', 'cream'), ('mint', 'white'), ('coral', 'cream'), ('lilac', 'white'))
    for i, (x, y, h) in enumerate(((190, 1062, 0.78), (250, 1050, 0.98), (312, 1066, 0.72), (218, 1118, 0.64), (290, 1130, 0.84), (672, 1076, 0.72), (735, 1062, 0.96), (806, 1072, 0.78), (708, 1138, 0.60), (790, 1140, 0.84))):
        pinwheel(G(x, y), h, 0.195, sets[i % 6], r(0, 1.5), r(-0.06, 0.06))


def m11():  # 電球が11こ
    cord = whole(0.20, 2, -0.34)
    line(cord, 0.013, mat('#4b3c2c'))
    for i in range(11):
        p, _ = along(cord, (i + 0.5) / 11)
        bulb(p, 0.095, ('#ffdf9a', '#ffc98a', '#fff0c4')[i % 3], 0.03)
    for x in (172, 350, 520, 848):
        vine(x, ['white', 'cream', 'gold'])
    meadow(248, 1090, ['cream', 'white', 'gold'], 20)
    meadow(770, 1112, ['white', 'gold', 'cream'], 20)


def party(years, main, accent, cloth_color='#ecdcc0'):
    """記念の年の台：年の数だけ段のあるケーキと、年の数の贈りもの"""
    foot = G(776, 1116)
    with upright(foot):
        top = table(foot, 0.36, 0.50, cloth_color, main)
        cake(top, years, main, accent, 0.205 + 0.014 * years)
    tuft(foot, 0.40, 40)
    spots = ((228, 1112, 0.27, 0.5), (302, 1120, 0.22, 0.2), (268, 1068, 0.24, 0.9), (196, 1070, 0.21, 0.3), (330, 1072, 0.18, 1.0))
    colors = ((main, 'cream'), ('cream', main), (accent, 'cream'), ('white', accent), (main, 'white'))
    for (x, y, s, t), (a, b) in zip(spots[:years], colors):
        gift(G(x, y), s, a, b, t)
        tuft(G(x, y), s * 0.62, 18)


def y1():
    for s in eaves(0.32):
        garland(s, ['rose', 'cream', 'rose', 'white'], 0.12, 0.105, 100, 12, 0.05)
    bows('rose', 0.26)
    party(1, 'rose', 'coral')
    balloon(P(176, 742, -0.5), 0.25, 'rose', P(176, 860, -0.4))
    petals(500, 1180, ['rose', 'cream'], 34, 330, 46)


def y2():
    for s in eaves(0.24):
        bunting(s, ['sky', 'white', 'sun', 'white'], 8, 0.28)
    bows('sky', 0.24)
    for x in (172, 848):
        vine(x, ['sky', 'white'])
    party(2, 'sky', 'sun')
    petals(500, 1180, ['sky', 'white', 'sun'], 34, 330, 46)


def y3():
    for s in eaves(0.30):
        garland(s, ['coral', 'sun', 'white', 'cream'], 0.12, 0.10, 100, 12, 0.05)
    for x in (261, 435, 767):
        lantern(P(x, EAVE + 8, -0.44), 0.25, '#f5c07e', 0.06)
    for x in (172, 350, 520, 848):
        vine(x, ['coral', 'sun', 'white'])
    party(3, 'coral', 'sun')
    petals(500, 1180, ['coral', 'sun', 'cream'], 36, 330, 46)


def y4():
    for s in eaves(0.28):
        swag(s, 'white', 0.17)
    bows('lilac', 0.27)
    for i, (x, c) in enumerate(((261, 'lilac'), (435, 'rose'), (602, 'sky'), (767, 'lilac'))):
        pom(P(x, EAVE + 6, -0.42), 0.235, c, 0.10)
    for x in (172, 350, 520, 848):
        vine(x, ['lilac', 'white', 'rose'])
    party(4, 'lilac', 'rose')
    petals(500, 1180, ['lilac', 'white', 'rose'], 38, 330, 46)


def y5():
    for s in eaves(0.32):
        garland(s, ['gold', 'cream', 'rose', 'white', 'sun'], 0.13, 0.11, 115, 14, 0.055)
    for i, x in enumerate((261, 435, 602, 725, 806)):
        star(P(x, EAVE + 26, -0.46), (0.23, 0.21, 0.23, 0.19, 0.21)[i], 'gold', (0.14, 0.10, 0.12, 0.20, 0.08)[i], 0, (0.25, -0.2, 0.2, -0.25, 0.2)[i])
    for x in (172, 350, 520, 848):
        vine(x, ['gold', 'white', 'rose', 'cream'], blooms=12)
    # 小道の入り口を囲む、花のアーチ
    arch = [P(262 + math.cos(a) * 82, 790 - math.sin(a) * 92, -0.24) for a in (i / 40 * math.pi for i in range(41))]
    arch = [P(344, 872, -0.24), P(344, 830, -0.24)] + arch + [P(180, 830, -0.24), P(180, 872, -0.24)]
    garland(arch, ['cream', 'gold', 'rose', 'white'], 0.12, 0.09, 190, 24, 0.05)
    party(5, 'gold', 'rose', '#efdcb6')
    petals(500, 1180, ['gold', 'cream', 'rose'], 46, 330, 46)


if __name__ == '__main__':
    name, out = sys.argv[1], sys.argv[2]
    reset(sum(map(ord, name)) * 7)
    globals()[name]()
    render(out, float(sys.argv[3]) if len(sys.argv) > 3 else 1.25, int(sys.argv[4]) if len(sys.argv) > 4 else 36)
