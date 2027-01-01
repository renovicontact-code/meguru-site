"""立体の学びの書（src/archive/book3d/）の素材を作る。

表紙の絵（12 冊と、最初の竜の本。きれい・古びた）から、次のものを書き出す。
  public/echo-books/back/<id>[-worn].webp      裏表紙の絵（地は back-cover-art.py が作る。紋章を小さく置く）
  public/echo-books/solid/<id>-front.webp      表紙の凹凸（灰色 1 枚に、左上＝横の傾き・右上＝縦の傾き・左下＝高さ・右下＝金具の場所。下の段は半分の大きさ）
  public/echo-books/solid/<id>-back.webp       裏表紙の凹凸（同じ並び）
  public/echo-books/solid/<id>-spine[-worn].webp   背の絵（まっすぐ伸ばしたもの）。左の 320px＝鱗の地と帯・右の 126px＝葉だけ（まわりは透ける）
  public/echo-books/solid/spine.webp           背の凹凸（どの本も同じ。左右の分けかたは背の絵と同じ）
背の絵を地と葉に分けてあるのは、本の厚みが会員ごとに違うため：背の幅に合わせて、地は真ん中を使い、葉は形を保ったまま大きさを変えて置く（src/archive/book3d/ridge.ts）。
きれいな本と古びた本は、同じ線画なので凹凸を共有する（最初の竜の本だけは絵が違うので、dragon-worn を別に作る）。

凹凸の作り方：金具（枠・隅の金具・紋章）と羽根の形を取り出して、ふちの丸い盛り上がりにし、鱗や葉脈の細かい彫りは、絵の明るさの細かい変化から足す。
金具の形は、色で見分けやすい experience-2（紫に金）、羽根の形は financial-2（濃い緑に黄緑）から取り、ほかの本へは線画どうしを重ねて写す。

使い方（app/ で実行。13 冊で 1 分半ほど）：  python3 -I tools/learning-book/solid-art.py [本の id,…]
必要なもの：opencv-python, numpy, Pillow
"""
import importlib.util
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('back_cover_art', os.path.join(HERE, 'back-cover-art.py'))
B = importlib.util.module_from_spec(spec); spec.loader.exec_module(B)
P, W, H, load, keep, fill_holes = B.P, B.W, B.H, B.load, B.keep, B.fill_holes
SOLID = P + 'echo-books/solid/'
SX = 74                     # 背と表紙の板のさかい（絵の左から）
SPINE_W = 258               # 背をまっすぐ伸ばした幅（196 ページの本）
GROUND_W = 320              # 背の絵の、地の幅（もっと厚くなっても足りるように）
LEAF_W = 126                # 背の絵の、葉の段の幅（葉と、その影）
COIN = (399, 407, 94)
EMBLEM_BOX = (128, 190, 665, 705)
NORMAL_RANGE = 1.6          # 傾きを 0〜255 に入れるときの幅（±）
HEIGHT_RANGE = 24.0         # 高さ（表紙の絵の px）を 0〜255 に入れるときの幅
# 背の金具（帯）の上下の位置
BANDS = [(4, 50), (118, 160), (266, 304), (637, 675), (832, 870), (948, 993)]
YY, XX = np.mgrid[0:H, 0:W].astype(np.float32)
disc = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)


def cover_path(i, worn):
    if i == 'dragon': return 'echo-archive/learning-book-front-worn.webp' if worn else 'meguru/opening/book-cover.webp'
    return f'echo-books/opening/{i}-cover{"-worn" if worn else ""}.webp'


def lab(im): return cv2.cvtColor(im[..., :3].astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32) - np.array([0, 128, 128], np.float32)


def edges(im):
    """線画の強さ（本ごとの色のちがいをならしたもの）"""
    g = lab(im); e = np.zeros((H, W), np.float32)
    for c in range(3):
        k = blur(g[..., c], 1); e += np.hypot(cv2.Sobel(k, cv2.CV_32F, 1, 0), cv2.Sobel(k, cv2.CV_32F, 0, 1))
    e *= im[..., 3] > 200
    return blur(e / (blur(e, 25) + 1), 1.2)


def metal_by_colour(im, warm):
    """金具：地や羽根より黄みの強いところ"""
    m = ((lab(im)[..., 2] > warm) & (im[..., 3] > 128)).astype(np.uint8) * 255
    m = cv2.morphologyEx(cv2.morphologyEx(m, cv2.MORPH_CLOSE, disc(3)), cv2.MORPH_OPEN, disc(3))
    return fill_holes(keep(m, 500), 120)


def split_metal(m, box=EMBLEM_BOX, coin=COIN):
    place = np.zeros((H, W), np.uint8); cv2.rectangle(place, box[:2], box[2:], 255, -1)
    emblem = cv2.bitwise_and(m, place); cv2.circle(emblem, coin[:2], coin[2], 255, -1)
    frame = cv2.bitwise_and(m, cv2.bitwise_not(place))
    for a, b in ((0, 42), (955, H)): frame[a:b] = cv2.morphologyEx(frame[a:b], cv2.MORPH_CLOSE, disc(13))      # 上下の枠の、色の薄いすじ
    return keep(emblem, 500), frame


def wings_of_template(im, metal):
    """羽根（隅の葉と、背の葉も）：濃い緑の鱗と、明るい葉を切り分ける"""
    rgb = im[..., :3].astype(np.uint8); hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV).astype(int); s, v = hsv[..., 1], hsv[..., 2]
    inside = (im[..., 3] > 200) & (metal < 128)
    don = np.zeros((H, W), np.uint8); cv2.fillPoly(don, [B.DONOR], 255); pol = np.zeros((H, W), np.uint8); cv2.fillPoly(pol, [B.POLY], 255)
    gc = np.full((H, W), cv2.GC_BGD, np.uint8); gc[inside] = cv2.GC_PR_FGD; gc[inside & (pol > 0)] = cv2.GC_PR_BGD; gc[inside & (don > 0)] = cv2.GC_BGD
    gc[((v > 150) & (s < 230) & inside & (don == 0)) | ((v > 205) & (s < 110) & inside)] = cv2.GC_FGD
    flat = rgb.copy(); flat[metal >= 128] = np.median(rgb[(don > 0) & (metal < 128)], 0)
    cv2.setRNGSeed(1); cv2.grabCut(flat, gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    w = (((gc == 1) | (gc == 3)) & inside).astype(np.uint8) * 255
    return fill_holes(keep(cv2.morphologyEx(cv2.morphologyEx(w, cv2.MORPH_CLOSE, disc(3)), cv2.MORPH_OPEN, disc(5)), 700), 400)


def carry(source, target, masks, near):
    """線画どうしを重ねて、source の形を target へ写す（全体の位置合わせのあと、場所ごとの小さなずれも合わせる）"""
    ref, e = edges(source), edges(target); w = np.eye(2, 3, dtype=np.float32); near = cv2.dilate(near, np.ones((7, 7), np.uint8))
    for s in (9, 3): _, w = cv2.findTransformECC(ref, e, w, cv2.MOTION_AFFINE, (3, 120, 1e-6), near, s)
    inv = cv2.invertAffineTransform(w); r = cv2.warpAffine(ref, inv, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
    d = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); d.setFinestScale(0); d.setPatchSize(12); d.setPatchStride(4)
    d.setVariationalRefinementIterations(8); d.setVariationalRefinementAlpha(40)
    q = lambda a: np.clip(a * 55, 0, 255).astype(np.uint8)
    f = d.calc(q(e), q(r), None); f = np.dstack([blur(cv2.medianBlur(f[..., k], 5), 3) for k in (0, 1)])
    x, y = XX + f[..., 0], YY + f[..., 1]
    mx, my = inv[0, 0] * x + inv[0, 1] * y + inv[0, 2], inv[1, 0] * x + inv[1, 1] * y + inv[1, 2]
    return [cv2.remap(m, mx.astype(np.float32), my.astype(np.float32), cv2.INTER_LINEAR) for m in masks]


def straighten(f):
    """枠のまっすぐなところの、小さなでこぼこをならす"""
    f = f.copy(); x, y = slice(250, 560), slice(200, 800)
    for a, b in ((0, 42), (955, H)): f[a:b, x] = np.median(f[a:b, x], 1).astype(np.uint8)[:, None]
    for a, b in ((82, 106), (742, W)): f[y, a:b] = np.median(f[y, a:b], 0).astype(np.uint8)[None]
    return f


_templates = None
def shapes(i, worn):
    """その本の、紋章・枠・羽根の形（0〜255）"""
    global _templates
    im = load(cover_path(i, worn))
    if _templates is None:
        gold = load(cover_path('experience-2', False)); leaf = load(cover_path('financial-2', False))
        em, fr = split_metal(metal_by_colour(gold, 9)); m = cv2.bitwise_or(em, fr)
        wing = wings_of_template(leaf, carry(gold, leaf, [m], m)[0]); _templates = (gold, em, fr, leaf, wing)
    gold, em, fr, leaf, wing = _templates; m = cv2.bitwise_or(em, fr)
    if i == 'dragon' and worn:                     # 汚れと欠けが多いので、紋章と枠は色から、羽根は背の葉だけ
        near, lf = carry(gold, im, [fr], m)[0], carry(leaf, im, [wing], m)[0]; lf[:, SX:] = 0
        return im, B.dragon_worn_emblem(), cv2.bitwise_and(metal_by_colour(im, 19), cv2.dilate(near, disc(25))), lf
    em2, fr2 = carry(gold, im, [em, fr], m)
    lf = carry(leaf, im, [wing], m)[0]
    fr2 = straighten(fr2)
    if i == 'dragon': em2 = cv2.bitwise_or(em2, B.dragon_emblem())
    return im, em2, fr2, np.where((em2 > 90) | (fr2 > 90), 0, lf).astype(np.uint8)


def dragon_form(im, em):
    """竜の本の紋章の、凹凸に使う形：お手本からはみ出したところと、金具のすきまにのぞく桃色の革を、金具から外す（革まで金属にすると、くずのように光る）"""
    own = B.dragon_emblem(); more = cv2.morphologyEx(cv2.bitwise_and(em, cv2.bitwise_not(own)), cv2.MORPH_OPEN, disc(5))      # 白い照りで抜けた穴を、お手本から足す
    m = cv2.morphologyEx(cv2.bitwise_or(own, more), cv2.MORPH_CLOSE, disc(5)); g = lab(im)
    pink = ((blur(g[..., 2], .8) < 20) & (blur(g[..., 1], .8) > 7)).astype(np.uint8) * 255
    return cv2.morphologyEx(cv2.bitwise_and(m, cv2.bitwise_not(pink)), cv2.MORPH_OPEN, disc(7))


def tidy(mask):
    """形のふちの、画素のぎざぎざをならす（ふちが波うっていると、立てた壁が、ななめから見てほつれて見える）"""
    big = blur(cv2.resize(mask, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC).astype(np.float32), 6.4)
    return np.round(cv2.resize(np.clip((big - 127.5) * 4 + 127.5, 0, 255), (mask.shape[1], mask.shape[0]), interpolation=cv2.INTER_AREA)).astype(np.uint8)


def inward(mask):
    """形のふちから内側への長さ（px）。絵のはしも、ふちとみなす"""
    big = cv2.copyMakeBorder(cv2.resize(mask, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC), 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)      # ふちをなめらかに測る
    return cv2.resize(cv2.distanceTransform((big > 128).astype(np.uint8), cv2.DIST_L2, 5)[1:-1, 1:-1], (mask.shape[1], mask.shape[0]), interpolation=cv2.INTER_AREA) / 2


def dome(mask, r, h, foot=0):
    """ふちの丸い盛り上がり：ふちから foot px 入ったところから、r px で、高さ h まで上がる"""
    k = np.clip((inward(mask) - foot) / r, 0, 1); return h * np.sqrt(np.clip(1 - (1 - k) ** 2, 0, 1))


def relief(im, em, fr, wing, small=False, rough=False, seam=slice(SX, SX + 2)):
    """板の形に使う高さ（大きな形）と、光の計算に使う、細かい彫りまで入れた高さ"""
    # 板のふち（絵の外と、背とのさかい）でも、枠は丸く落とす。ふちまで高いままだと、板の横に、色も向きもおかしな壁が立つ
    board = np.where(im[..., 3] > 200, 255, 0).astype(np.uint8); board[:, seam] = 0
    fr = np.where(board > 0, np.where((inward(board) < 7) & (cv2.dilate(fr, disc(15)) > 128), 255, fr), 0).astype(np.uint8)
    em, fr, wing = tidy(em), tidy(fr), tidy(wing); lum = lab(im)[..., 0]; metal = np.maximum(em, fr)
    if rough: lum = blur(lum, 1.6)                  # 汚れの粒まで彫らない
    big = dome(fr, 10, 7.5) + dome(wing, 7, 3.4)
    big = np.maximum(big, dome(em, 6 if small else 12, 5.5 if small else 10.5))
    fine = lambda s: np.clip((lum - blur(lum, s)) / (blur(lum, s) + 40), -.32, .32)
    cut = np.where(metal > 100, 7.5 * fine(2.2), 9.5 * fine(4.5) + 5 * fine(11)) * (.62 if rough else 1)
    edge = blur((im[..., 3] > 200).astype(np.float32), 2.5)                      # 絵の外との境では、彫りを消す
    cut = cut * np.clip(edge * 2 - 1, 0, 1)
    big = blur(big, .9)
    swell = blur(dome(em, 16 if small else 46, 2.6 if small else 7.5) + dome(fr, 24, 3), 3)      # 金具の面の、ゆるい丸み（光の濃淡が出る）
    # 板の壁は、金具や羽根の内側に、升目（2.7px）で追える坂で立てる。形のふちから立てると、すそに地の革がのぼって、ふちがほつれて見える
    up = dome(fr, 11, 7.5, 2.6) + dome(wing, 8, 3.4, 1.6)
    up = np.maximum(up, dome(em, 7 if small else 13, 5.5 if small else 10.5, 1.8 if small else 2.8))
    return blur(up, 1.7 if small else 2.3) + swell * .4, big + swell + blur(cut, .7), blur(metal.astype(np.float32), .6)


def pack(big, full, metal, path, clear=None):
    """clear：透けぐあい（0〜1）。背の、葉の段だけで使う"""
    h, w = big.shape
    nx, ny = cv2.Sobel(full, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(full, cv2.CV_32F, 0, 1, ksize=3) / 8
    tone = lambda a: np.clip(a / NORMAL_RANGE * 127 + 128, 0, 255)
    hw, hh = w // 2, h // 2; half = lambda a: cv2.resize(a, (hw, hh), interpolation=cv2.INTER_AREA)
    out = np.full((h + hh, w * 2), 128, np.float32); out[:h, :w] = tone(nx); out[:h, w:] = tone(ny)
    out[h:, :w] = 0; out[h:, w:] = 0; out[h:h + hh, :hw] = half(big) / HEIGHT_RANGE * 255; out[h:h + hh, w:w + hw] = half(metal)
    sheet = Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8)).convert('RGB')
    if clear is not None:
        a = np.zeros((h + hh, w * 2), np.float32); a[:h, :w] = a[:h, w:] = clear; a[h:, :hw] = a[h:, w:w + hw] = half(clear); sheet.putalpha(Image.fromarray(np.round(a * 255).astype(np.uint8)))
    sheet.save(path, quality=80, method=6)
    return os.path.getsize(path) // 1024


def back_art(im, plain, em):
    """裏表紙：背を切り落として左右を返し、紋章を小さくして真ん中に置く。紋章の形も返す"""
    x0 = SX; out = np.dstack([plain, im[..., 3]])[:, x0:][:, ::-1].copy(); out[:, -8:] = out[:, -9:-8]
    ys, xs = np.where(em > 128); y0, y1, l, r = ys.min() - 8, ys.max() + 10, xs.min() - 8, xs.max() + 9
    solid = fill_holes(np.where(em > 110, 255, 0).astype(np.uint8), 260)
    a = blur(solid.astype(np.float32), .8)[y0:y1, l:r] / 255; w, h = int((r - l) * B.MARK), int((y1 - y0) * B.MARK)
    cut = cv2.resize(im[y0:y1, l:r, :3] * a[..., None], (w, h), interpolation=cv2.INTER_AREA); a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
    x, y = W - (l + r) // 2 - w // 2, 446 - h // 2
    shade = np.zeros(out.shape[:2], np.float32); shade[y + 4:y + 4 + h, x:x + w] = a; out[..., :3] *= 1 - .42 * blur(shade, 4)[..., None]
    out[y:y + h, x:x + w, :3] = out[y:y + h, x:x + w, :3] * (1 - a[..., None]) + cut
    mark = np.zeros(out.shape[:2], np.float32); mark[y:y + h, x:x + w] = a * 255
    return np.clip(out, 0, 255), mark.astype(np.uint8)


def pad(a):
    """裏表紙の形を、表紙と同じ大きさの升へ（右の余りは 0）"""
    return np.pad(a, ((0, 0), (0, W - a.shape[1])) + ((0, 0),) * (a.ndim - 2))


LEAF_BOX = (2, 316, 84, 624)      # 背の葉を切り抜くところ（表紙の絵の中。古びた竜の本だけは、30px 下）
LEAF_AT = (42, 469)               # お手本（financial-2）の、葉のまん中
LEAF_GROW = (1.62, 1.06)          # 絵では横からの見た目で細いので、背では横に広げる
LEAF_MID = 470                    # 背の上での、葉のまん中の高さ（帯と帯のあいだ）
# 古びた竜の本の葉（絵がちがい、汚れで色から切れないので、手でなぞった。LEAF_BOX の左上から。x, y を交互に）
DRAGON_WORN_LEAF = np.float32("""49.5 14.5 51.6 20 53.6 27 55.6 34 57.4 41 58.7 50 59 58 58.7 66 59 70.5 60.2 71 60.8 76 62.1 82 63 90 62.6 100 61 109 59 116.5 57.6 122 61 123 62.4 125 63.7 131 64.6 138 64.6 145 63.6 153 61.8 161 60 168 59 172.5 60.2 175 60.5 182
60.2 190 59.6 199 58.3 208 56 217 52.5 225 48.8 232.5 46.4 240 45.4 248 45.3 257 46.2 266 48 273 49.9 279.5 49.6 282 47.4 279 44.4 272 40 263.5 35 254.5 29 246 23.2 238 19 229 16.7 220 15.6 211 15.6 203.5 13.4 196 11.7 188 10.8 179 10.7 170
10.6 160 10.6 150 11 143.5 13.5 146 16.3 149 16 140 15.3 130 14.9 121 14.6 112 15.2 104 16.6 96 18.4 88 20.2 81 21.2 79 22.6 83 23.8 89 24.9 91 26.6 83 29 75 31.5 68 34.5 63 38 56 41.5 48.5 45 40 46.8 33 47.8 25""".split()).reshape(-1, 2)
wide = lambda a: np.pad(a, ((0, 0), ((GROUND_W - SPINE_W) // 2,) * 2), 'reflect')      # むらや傷は、左右を折り返して広げる


def leaf_shape(im):
    """背の葉の切り抜き（0〜255。4 倍の大きさ）：お手本の羽根の形のまわりで、革と葉の色のちがいから切る"""
    x0, y0, x1, y1 = LEAF_BOX; k = 4; wing = _templates[4]; big = lambda a: cv2.resize(a, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
    near = (big(wing[y0:y1, x0:x1]) > 128).astype(np.uint8) * 255; x = np.arange(near.shape[1]) / k + x0
    gc = np.full(near.shape, cv2.GC_BGD, np.uint8); gc[cv2.dilate(near, disc(8 * k + 1)) > 0] = cv2.GC_PR_BGD; gc[near > 0] = cv2.GC_PR_FGD; gc[cv2.erode(near, disc(7 * k + 1)) > 0] = cv2.GC_FGD; gc[:, (x > 76) | (x < 4)] = cv2.GC_BGD
    cv2.setRNGSeed(1); cv2.grabCut(big(im[y0:y1, x0:x1, :3].astype(np.uint8)), gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    cut = cv2.morphologyEx(((gc == 1) | (gc == 3)).astype(np.uint8) * 255, cv2.MORPH_OPEN, disc(5)); return cv2.morphologyEx(fill_holes(keep(cut, 4000), 3000), cv2.MORPH_CLOSE, disc(5))


_leaf = None
def leaf_place(shape):
    """お手本の葉へ重ねる変換。凹凸はどの本も同じ 1 枚なので、描かれた葉のほうを、少しだけ伸ばして合わせる"""
    global _leaf
    if _leaf is None: _leaf = leaf_shape(_templates[3])
    soft = lambda m: blur(m.astype(np.float32) / 255, 6); _, m = cv2.findTransformECC(soft(_leaf), soft(shape), np.eye(2, 3, dtype=np.float32), cv2.MOTION_AFFINE, (3, 200, 1e-7), None, 5); return m


def leaf_piece(im, shape, place, low=0):
    """背の葉の段（LEAF_W×H）：形（0〜1）と、葉の絵"""
    x0, y0, x1, y1 = LEAF_BOX; k = 4; big = cv2.resize(np.clip(im[y0 + low:y1 + low, x0:x1, :3], 0, 255), None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC); cut = blur(shape.astype(np.float32), 1.4) / 255
    h, w = shape.shape; fit = lambda a: cv2.warpAffine(a, place, (w, h), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
    size = round(w / k * LEAF_GROW[0]), round(h / k * LEAF_GROW[1]); X, Y = round(LEAF_W / 2 - (LEAF_AT[0] - x0) * LEAF_GROW[0]), round(LEAF_MID - (LEAF_AT[1] - y0) * LEAF_GROW[1]); left, right = max(0, X), min(LEAF_W, X + size[0])

    def lay(a):
        a = cv2.resize(fit(a), size, interpolation=cv2.INTER_AREA); out = np.zeros((H, LEAF_W) + a.shape[2:], np.float32); out[Y:Y + size[1], left:right] = a[:, left - X:right - X]; return out
    a = np.clip(lay(cut), 0, 1); return a, np.clip(lay(big * cut[..., None]) / np.maximum(a, 1e-3)[..., None], 0, 255)


def scales(a):
    """背に敷く鱗：表紙の真ん中の、羽根のかからないところだけを使う。つぎ目は、帯の下に隠れる"""
    out = np.zeros((H, GROUND_W) + a.shape[2:], a.dtype); mids = [0] + [(x + y) // 2 for x, y in BANDS[1:-1]] + [H]
    for u, v in zip(mids, mids[1:]): out[u:v] = a[286:286 + v - u, 236:236 + GROUND_W]
    return out


def spine_art(im, plain, leaf, wing, fr, worn):
    """背の絵：鱗の地を背の色にそめて敷き、帯を金具の色にする。葉（leaf_piece）は、影といっしょに右の段へ分けておく"""
    rgb = im[..., :3]; col = np.zeros((H, GROUND_W, 3), np.float32)
    bare = np.zeros((H, W), bool)
    for a, b in ((60, 108), (170, 256), (686, 824), (880, 940)): bare[a:b, 14:66] = True
    bare &= (fr < 60) & (wing < 60); tone = np.median(rgb[bare], 0)
    if np.isnan(tone).any(): tone = np.median(rgb[300:640, 20:60].reshape(-1, 3), 0)
    ground = scales(plain); under = np.dstack([blur(ground[..., c], 34) for c in range(3)])
    detail = np.clip(ground / np.maximum(under, 1), .55, 1.6); col[:] = tone * detail
    gold = np.median(rgb[fr > 200], 0)
    if not worn:
        # きれいな本の帯は、表紙に描かれた帯の、つやでもかげでもない濃い金で（金具ぜんたいのまん中の色では、描かれたつやが混ざって、うすい肌色になる）
        band = np.concatenate([rgb[a + 8:b - 8, 18:60].reshape(-1, 3) for a, b in BANDS]); order = np.argsort(lab(band[None])[0, :, 0]); gold = band[order[len(band) // 5:len(band) * 9 // 20]].mean(0)
    for a, b in BANDS:
        t = np.clip((np.arange(H) - a) / (b - a), 0, 1); on = blur(((np.arange(H) >= a) & (np.arange(H) < b)).astype(np.float32).reshape(-1, 1), 1)[..., None]
        line = 1 - .32 * (np.exp(-((t - .2) / .035) ** 2) + np.exp(-((t - .8) / .035) ** 2))
        around = blur(((np.arange(H) >= a - 1) & (np.arange(H) < b + 5)).astype(np.float32).reshape(-1, 1), 4)[..., None]
        col = col * (1 - .4 * around * (1 - on)); col = col * (1 - on) + gold * line[:, None, None] * on
    age = np.ones((H, SPINE_W), np.float32)
    if worn: age -= .16 * np.clip(cv2.resize(np.random.default_rng(7).normal(size=(40, 11)).astype(np.float32), (SPINE_W, H), interpolation=cv2.INTER_CUBIC), 0, 1.5)
    # 葉の段：葉の色と、下に落ちるかげ（黒を、うすく）
    cut, tint = leaf; part = (SPINE_W - LEAF_W) // 2; tint = tint * age[:, part:part + LEAF_W, None]
    shade = .3 * blur(np.roll(cut, 4, 0), 4); all_ = cut + shade * (1 - cut); right = np.dstack([tint * (cut / np.maximum(all_, 1e-3))[..., None], all_ * 255])
    left = np.dstack([col * wide(age)[..., None], np.full((H, GROUND_W), 255, np.float32)])
    return np.clip(np.hstack([left, right]), 0, 255)


def spine_relief(plain, leaf):
    """背の凹凸（大きな形・彫りまで入れた高さ・金具・葉の段の透けぐあい）。並びは背の絵と同じ"""
    ground = scales(plain); lum = lab(ground)[..., 0]; full = np.clip((lum - blur(lum, 4.5)) / (blur(lum, 4.5) + 40), -.32, .32) * 9.5
    big, metal, y = np.zeros((H, GROUND_W), np.float32), np.zeros((H, GROUND_W), np.float32), np.arange(H, dtype=np.float32)
    for a, b in BANDS:
        t = (y - a) / (b - a); up = 9 * np.sqrt(np.clip(1 - np.abs(2 * t - 1) ** 3.2, 0, 1)); groove = -1.6 * (np.exp(-((t - .2) / .04) ** 2) + np.exp(-((t - .8) / .04) ** 2))
        inside = (t >= 0) & (t <= 1); big[inside] = up[inside, None]; full[inside] = groove[inside, None]; metal[inside] = 255
    # 葉：ふちの丸い盛り上がりと、葉脈の彫り
    cut, tint = leaf; rise = dome(np.round(cut * 255).astype(np.uint8), 7, 3.4); tone = lab(tint)[..., 0] * cut
    vein = np.clip((tone - blur(tone, 5)) / (blur(tone, 5) + 40), -.3, .3) * 9 * np.clip(rise / 3, 0, 1); rise = blur(rise, .9)
    big = np.hstack([blur(big, .9), rise]); clear = np.hstack([np.ones((H, GROUND_W), np.float32), np.clip(blur((cut > .5).astype(np.float32), .8) * 1.6 - .3, 0, 1)])
    return big, big + np.hstack([blur(full, .7), blur(vein, .7)]), np.hstack([blur(metal, .6), np.zeros((H, LEAF_W), np.float32)]), clear


def make(i):
    out = []
    for worn in (False, True):
        name = i + ('-worn' if worn else '')
        if worn and i != 'dragon': im = load(cover_path(i, True))        # 形は、きれいな本と同じ
        else: im, em, fr, wing = shapes(i, worn)
        if i == 'dragon' and worn: plain = B.erase_patches(im[..., :3], em, B.POLY + B.DRAGON_WORN_SHIFT, B.DONOR + B.DRAGON_WORN_SHIFT, pad=12, shadow=(3, 12))
        else: plain = B.erase_lattice(im[..., :3], em)
        art, mark = back_art(im, plain, em)
        Image.fromarray(np.round(art).astype(np.uint8)).save(P + f'echo-books/back/{name}.webp', quality=86, method=6)
        if i == 'dragon' and worn: shape, low = cv2.fillPoly(np.zeros((1232, 328), np.uint8), [np.int32(DRAGON_WORN_LEAF * 64)], 255, cv2.LINE_AA, 4), 30
        elif not worn: shape, low = leaf_shape(im), 0       # 古びた本の葉も、形はきれいな本と同じ
        leaf = leaf_piece(im, shape, leaf_place(shape), low)
        Image.fromarray(np.round(spine_art(im, plain, leaf, wing, fr, worn)).astype(np.uint8)).save(SOLID + f'{i}-spine{"-worn" if worn else ""}.webp', quality=84, method=6)
        if not worn or i == 'dragon':
            size = pack(*relief(im, em if worn or i != 'dragon' else dragon_form(im, em), fr, wing, rough=worn), SOLID + f'{name}-front.webp')
            flip = lambda a: pad(a[:, SX:][:, ::-1]); back = pad(art)
            fr2 = flip(fr); fr2[:, W - SX - 6:] = np.where(fr2[:, W - SX - 7:W - SX - 6] > 128, 255, 0)
            size2 = pack(*[a[:, :W - SX] for a in relief(back, pad(mark), fr2, flip(wing), small=True, rough=worn, seam=slice(0, 0))], SOLID + f'{name}-back.webp')
            out.append(f'{name}: 表 {size} KB・裏 {size2} KB')
        if i == 'financial-2' and not worn: big, full, metal, clear = spine_relief(plain, leaf); pack(big, full, metal, SOLID + 'spine.webp', clear)
    return ' / '.join(out)


if __name__ == '__main__':
    os.makedirs(SOLID, exist_ok=True); os.makedirs(B.OUT, exist_ok=True); cv2.setNumThreads(1)
    with ProcessPoolExecutor(4) as pool:
        for line in pool.map(make, sys.argv[1].split(',') if len(sys.argv) > 1 else B.IDS): print(line, flush=True)
