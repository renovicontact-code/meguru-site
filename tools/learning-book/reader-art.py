"""読む学びの書（src/archive/reader/）の、表紙のふち：革のへりと四すみの金具を、ひらいた本の絵から取り出して、一枚にまとめる。

読む本は、画面に合わせて形が変わるので、ひらいた本の絵はそのままでは使えない。四すみの金具と、そのあいだの革のへりに分けて、
どの大きさの本にも巻けるようにする（src/archive/reader/BookBinding.tsx）。斜めの左右のへりは、まっすぐに直す。
  public/echo-books/reader/<id>-<0|1|2>.webp   0＝きれいな本・1＝生命力 50％以下・2＝25％以下（元の絵は、ひらく演出と同じ三枚）
一枚の並び：すみ（CORNER）・へり（EDGE。くり返せる）・すみ。外がわの MARGIN は、金具が革からはみ出すぶんのあき。
革のへりの内がわには、紙の束の下に見える革（SHELF）が続き、その先は透明。まん中の SPINE には、金具のない背の側のかど（上・下）を置く。
数を変えたら、src/archive/reader/binding.ts の数も同じにする。

使い方（app/ で実行。chosen-opening-art.py と wear-art.py のあとに）：  python3 -I tools/learning-book/reader-art.py [本の id,…] [書き出す先]
必要なもの：opencv-python, numpy, Pillow
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

P = 'public/'
IDS = ['dragon'] + [f'{genre}-{n}' for genre in ('financial', 'human', 'relationship', 'experience') for n in (1, 2, 3)]
MARGIN, CORNER, EDGE, SPINE = 24, 300, 320, 100
SIZE = CORNER * 2 + EDGE
# 元の絵（1492×1138。どの本も同じ形）の、革の外がわの線：左右は少し斜め、上と下は水平
LEFT, RIGHT, TOP, BOTTOM = (lambda y: 48.6 - .0307 * y), (lambda y: 1422.1 + .05 * y), 34, 1102
# 革のへりの太さ（左右・上・下）と、その内がわに続く革の幅
SIDE, HEAD, FOOT, SHELF = 26, 22, 25, 74
# 金具の、本の内がわの線（元の絵の上で）。ここより内がわの、紙と小口は切りぬく
INNER = {
    'tl': [(300, 57), (262, 57), (252, 55), (245, 49), (216, 49), (214, 53), (200, 60), (190, 66), (180, 78), (172, 92), (160, 103), (148, 110), (135, 118), (122, 121), (112, 130), (100, 138), (88, 145), (78, 155), (70, 165), (66, 178), (63, 198), (64, 215), (65, 222), (65, 262)],
    'tr': [(1180, 56), (1200, 56), (1224, 56), (1235, 50), (1267, 56), (1272, 56), (1282, 62), (1287, 70), (1297, 82), (1307, 96), (1320, 107), (1335, 116), (1350, 120), (1361, 125), (1372, 140), (1385, 150), (1400, 162), (1407, 172), (1412, 185), (1414, 205), (1412, 215), (1411, 225), (1411, 262)],
    'bl': [(46, 860), (46, 904), (52, 916), (57, 935), (67, 947), (87, 962), (102, 975), (120, 987), (132, 1002), (145, 1015), (152, 1027), (165, 1042), (175, 1056), (187, 1064), (201, 1076), (300, 1077)],
    'br': [(1441, 860), (1441, 895), (1442, 904), (1445, 920), (1443, 940), (1435, 942), (1427, 957), (1410, 969), (1400, 977), (1395, 984), (1382, 990), (1372, 995), (1365, 1002), (1357, 1012), (1350, 1022), (1346, 1032), (1340, 1042), (1330, 1054), (1317, 1061), (1305, 1067), (1299, 1075), (1190, 1077)],
}


def source(book, wear):
    if wear: return f'{P}echo-books/wear/{book}-open-{wear}.webp'
    return f'{P}meguru/opening/book-open.webp' if book == 'dragon' else f'{P}echo-books/opening/{book}-open.webp'


def read(path):
    """不透明度をかけた色（ふちに、透明なところの色がにじまないように）"""
    art = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255
    art[..., :3] *= art[..., 3:]
    return art


def take(art, x, y):
    return cv2.remap(art, x.astype(np.float32), y.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))


def over(top, below):
    return top + below * (1 - top[..., 3:])


def ease(n):
    k = np.linspace(0, 1, n, dtype=np.float32)
    return k * k * (3 - 2 * k)


def tile(strip, join=90):
    """長い一本（長さの向きは 1 番目）から、つぎ目のない EDGE の長さを作る：終わりの join を、はじめの前の部分へとけこませる"""
    body = strip[join:join + EDGE].copy()
    k = ease(join)[:, None, None]
    body[-join:] = body[-join:] * (1 - k) + strip[:join] * k
    return body


def tubes(art):
    """革のへり（四つとも同じ向き：1 番目が長さ、2 番目が外がわの線からの深さ。深さ 0 の前に MARGIN のあき）"""
    along = np.arange(EDGE + 90, dtype=np.float32)
    depth = np.arange(CORNER, dtype=np.float32) - MARGIN
    def band(x, y, thick): return tile(take(art, x, y) * np.clip(thick - depth, 0, 1)[None, :, None])
    down, across = np.meshgrid(360 + along, depth, indexing='ij')
    right = np.meshgrid(860 + along, depth, indexing='ij')[0]
    return {
        'left': band(LEFT(down) + across, down, SIDE),
        'right': band(RIGHT(down) - across, down, SIDE),
        'bottom': band(right, BOTTOM - across, FOOT),
        # 上のへりは、紙の丸みで太さが変わるので、左のへりの革を、細くして使う
        'top': band(LEFT(down) + across * SIDE / HEAD, down, HEAD),
    }


def corner(art, name):
    """ひとすみの金具：革の外の線が、絵の外がわから MARGIN のところでまっすぐになるように、行ごとにずらす"""
    row, col = np.mgrid[0:CORNER, 0:CORNER].astype(np.float32)
    top, left = name[0] == 't', name[1] == 'l'
    y = TOP + row - MARGIN if top else BOTTOM + row - (CORNER - MARGIN)
    x = LEFT(y) + col - MARGIN if left else RIGHT(y) + col - (CORNER - MARGIN)
    high, wide = art.shape[:2]
    line = INNER[name]
    far = (-60 if left else wide + 60, -60 if top else high + 60)
    # 内がわの線をたどり、外がわを回って、閉じる（上のすみの線は、上のへり → 横のへり。下のすみは、横 → 下）
    ring = line + ([(far[0], line[-1][1]), far, (line[0][0], far[1])] if top else [(line[-1][0], far[1]), far, (far[0], line[0][1])])
    inside = np.zeros((high, wide), np.uint8)
    cv2.fillPoly(inside, [np.round(np.array(ring, np.float32) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    keep = take(inside.astype(np.float32) / 255, x, y)
    rows, cols = (row - MARGIN if top else CORNER - MARGIN - 1 - row), (col - MARGIN if left else CORNER - MARGIN - 1 - col)
    keep = np.maximum(keep, np.maximum(np.clip((HEAD if top else FOOT) - rows, 0, 1), np.clip(SIDE - cols, 0, 1)))
    # となりのへりとのつぎ目の 40 は、うすれて消える（下に敷いた革のへりへ、とけこむ）
    fade = np.ones(CORNER, np.float32); fade[-40:] = ease(40)[::-1]
    return take(art, x, y) * (keep * (fade[:, None] if top else fade[::-1, None]) * (fade[None, :] if left else fade[None, ::-1]))[..., None]


def leather(strip, rough):
    """紙の束の下に見える、平らな革（へりの内がわの色に、こまかいむら。rough：むらの強さ）"""
    tone = strip[:, MARGIN + SIDE - 12:MARGIN + SIDE - 3, :3].reshape(-1, 3).mean(0)
    # 影に入った革：ただ暗くすると灰色に見えるので、色をこくしながら暗くする
    tone = tone * (tone / tone.max()) ** .3 * .84
    rng = np.random.default_rng(7)
    # むらも、へりと同じ EDGE ごとにくり返す（四角の一枚を、ぐるりとつながるように、ぼかす）
    wave = np.fft.fftfreq(EDGE) * 2 * np.pi
    far = wave[:, None] ** 2 + wave[None, :] ** 2
    grain = np.zeros((EDGE, EDGE))
    for size, much in ((1.1, 1), (4, .8), (22, 1)):
        noise = np.fft.ifft2(np.fft.fft2(rng.standard_normal((EDGE, EDGE))) * np.exp(-far * size ** 2 / 2)).real
        grain += noise / noise.std() * much * rough
    at = (np.arange(SIZE) - CORNER) % EDGE
    grain = grain[at][:, at].astype(np.float32)
    return tone[None, None, :] * (1 + grain[..., None])


def sheet(book, wear):
    art = read(source(book, wear))
    tube = tubes(art)
    far = CORNER + EDGE
    at = np.arange(SIZE) - CORNER
    out = np.zeros((SIZE, SIZE, 4), np.float32)
    row, col = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    # 外がわの線からの深さ（かどは、金具のかどより大きい丸みにして、金具の外にはみ出さないように）
    radius = 64
    dx, dy = np.minimum(col, SIZE - 1 - col) - MARGIN, np.minimum(row, SIZE - 1 - row) - MARGIN
    bent = (dx < radius) & (dy < radius)
    deep = np.where(bent, radius - np.hypot(radius - dx, radius - dy), np.minimum(dx, dy))
    # 平らな革：へりの下から、SHELF の幅だけ。へりのきわは、くぼんで暗い
    flat = leather(tube['left'], .05 if wear else .018)
    shade = 1 - .3 * np.exp(-np.maximum(deep - SIDE + 2, 0) / 8)
    cover = np.clip(deep - 10, 0, 1) * np.clip((SIDE + SHELF - deep) / 12, 0, 1)
    out[..., :3] = flat * shade[..., None] * cover[..., None]
    out[..., 3] = cover
    # 四つのへり（すみの下まで続ける。すみでは、斜めに合わせる）
    for name in ('left', 'right', 'top', 'bottom'):
        strip = np.take(tube[name], at % EDGE, axis=0)
        whole = np.zeros_like(out)
        if name == 'left': whole[:, :CORNER] = strip
        elif name == 'right': whole[:, far:] = strip[:, ::-1]
        elif name == 'top': whole[:CORNER] = strip.transpose(1, 0, 2)
        else: whole[far:] = strip.transpose(1, 0, 2)[::-1]
        mine = np.clip((dy - dx if name in ('left', 'right') else dx - dy) + .5, 0, 1)
        # すみの金具のかどの外へは出ない
        mine = np.where(bent, mine * np.clip(deep + 1, 0, 1), mine)
        out = over(whole * mine[..., None], out)
    for name, (y, x) in {'tl': (0, 0), 'tr': (0, far), 'bl': (far, 0), 'br': (far, far)}.items():
        out[y:y + CORNER, x:x + CORNER] = over(corner(art, name), out[y:y + CORNER, x:x + CORNER])
    spine(out, tube['left'], flat)
    return out


def spine(out, tube, flat):
    """背の側（一枚ずつの本の左）の、金具のないかど：革のへりを、かどの丸みにそって曲げる。まん中のあいたところに、上のかど・下のかどを置く"""
    round_ = 40
    row, col = np.mgrid[0:SPINE, 0:SPINE].astype(np.float32)
    for index, (flip, thick) in enumerate(((False, HEAD), (True, FOOT))):
        x, y = col - MARGIN, (SPINE - 1 - row if flip else row) - MARGIN
        near = (x < round_) & (y < round_)
        angle = np.arctan2(round_ - y, round_ - x)                      # 0＝左のへり、90 度＝上のへり
        deep = np.where(near, round_ - np.hypot(round_ - x, round_ - y), np.minimum(x, y))
        side = np.where(near, angle / (np.pi / 2), np.where(x < y, 0, 1))  # 0＝左のへり … 1＝上（下）のへり
        along = np.where(near, angle * round_, np.where(x < y, round_ - y, round_ * np.pi / 2 + x - round_))
        across = deep * (SIDE / (SIDE + (thick - SIDE) * side))
        pipe = cv2.remap(np.concatenate([tube, tube, tube]), (across + MARGIN).astype(np.float32), (along + EDGE).astype(np.float32), cv2.INTER_LINEAR)
        cover = np.clip(deep - 10, 0, 1)
        bed = np.dstack([flat[:SPINE, :SPINE] * (1 - .3 * np.exp(-np.maximum(deep - SIDE + 2, 0) / 8))[..., None] * cover[..., None], cover])
        place = (slice(CORNER + 20, CORNER + 20 + SPINE), slice(CORNER + 20 + index * (SPINE + 20), CORNER + 20 + index * (SPINE + 20) + SPINE))
        # まっすぐなへりとのつぎ目の 20 は、うすれて消える（へりは、かどの下の 77 から始まる。page-turn.css の .is-half）
        fade = np.ones(SPINE, np.float32); fade[-20:] = ease(20)[::-1]
        # かどの丸みの外へは出ない。まっすぐなところは、革のでこぼこを、そのまま残す（へりと、輪郭がそろうように）
        rough = 1 + np.clip((np.maximum(x, y) - round_) / 12, 0, 1) * 6
        out[place] = over(pipe * np.clip(deep + rough, 0, 1)[..., None], bed) * (fade[None, :] * (fade[::-1, None] if flip else fade[:, None]))[..., None]


def save(out, path):
    alpha = out[..., 3:]
    color = np.where(alpha > 0, out[..., :3] / np.maximum(alpha, 1e-4), 0)
    image = Image.fromarray((np.concatenate([color, alpha], -1).clip(0, 1) * 255 + .5).astype(np.uint8), 'RGBA')
    image.save(path, 'WEBP', quality=82, alpha_quality=90, method=6)


if __name__ == '__main__':
    ids = [item for item in (sys.argv[1] if len(sys.argv) > 1 else '').split(',') if item] or IDS
    out = sys.argv[2] if len(sys.argv) > 2 else P + 'echo-books/reader/'
    os.makedirs(out, exist_ok=True)
    for book in ids:
        for wear in (0, 1, 2):
            path = os.path.join(out, f'{book}-{wear}.webp')
            save(sheet(book, wear), path)
            print(path, os.path.getsize(path))
