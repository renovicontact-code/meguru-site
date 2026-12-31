"""立体の学びの書（src/archive/book3d/）の素材を作る。

表紙の絵（12 冊と、最初の竜の本。きれい・古びた）から、次のものを書き出す。
  public/echo-books/back/<id>[-worn].webp      裏表紙の絵（地は back-cover-art.py が作る。紋章を小さく置く）
  public/echo-books/solid/<id>-front.webp      表紙の凹凸（灰色 1 枚に、左上＝横の傾き・右上＝縦の傾き・左下＝高さ・右下＝金具の場所。下の段は半分の大きさ）
  public/echo-books/solid/<id>-back.webp       裏表紙の凹凸（同じ並び）
  public/echo-books/solid/<id>-spine[-worn].webp   背の絵（まっすぐ伸ばしたもの）
  public/echo-books/solid/spine.webp           背の凹凸（どの本も同じ）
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
SPINE_W = 258               # 背をまっすぐ伸ばした幅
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


def dome(mask, r, h):
    """ふちの丸い盛り上がり：ふちから r px で、高さ h まで上がる"""
    big = cv2.resize(mask, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)      # ふちをなめらかに測る
    d = cv2.resize(cv2.distanceTransform((big > 128).astype(np.uint8), cv2.DIST_L2, 5), (mask.shape[1], mask.shape[0]), interpolation=cv2.INTER_AREA) / 2
    k = np.clip(d / r, 0, 1); return h * np.sqrt(np.clip(1 - (1 - k) ** 2, 0, 1))


def relief(im, em, fr, wing, small=False, rough=False):
    """高さ（大きな形）と、細かい彫りまで入れた高さ"""
    lum = lab(im)[..., 0]; metal = np.maximum(em, fr)
    if rough: lum = blur(lum, 1.6)                  # 汚れの粒まで彫らない
    big = dome(fr, 10, 7.5) + dome(wing, 7, 3.4)
    big = np.maximum(big, dome(em, 6 if small else 12, 5.5 if small else 10.5))
    fine = lambda s: np.clip((lum - blur(lum, s)) / (blur(lum, s) + 40), -.32, .32)
    cut = np.where(metal > 100, 7.5 * fine(2.2), 9.5 * fine(4.5) + 5 * fine(11)) * (.62 if rough else 1)
    edge = blur((im[..., 3] > 200).astype(np.float32), 2.5)                      # 絵の外との境では、彫りを消す
    cut = cut * np.clip(edge * 2 - 1, 0, 1)
    big = blur(big, .9)
    swell = blur(dome(em, 16 if small else 46, 2.6 if small else 7.5) + dome(fr, 24, 3), 3)      # 金具の面の、ゆるい丸み（光の濃淡が出る）
    return blur(big, 2) + swell * .4, big + swell + blur(cut, .7), blur(metal.astype(np.float32), .6)


def pack(big, full, metal, path):
    h, w = big.shape
    nx, ny = cv2.Sobel(full, cv2.CV_32F, 1, 0, ksize=3) / 8, cv2.Sobel(full, cv2.CV_32F, 0, 1, ksize=3) / 8
    tone = lambda a: np.clip(a / NORMAL_RANGE * 127 + 128, 0, 255)
    hw, hh = w // 2, h // 2; half = lambda a: cv2.resize(a, (hw, hh), interpolation=cv2.INTER_AREA)
    out = np.full((h + hh, w * 2), 128, np.float32); out[:h, :w] = tone(nx); out[:h, w:] = tone(ny)
    out[h:, :w] = 0; out[h:, w:] = 0; out[h:h + hh, :hw] = half(big) / HEIGHT_RANGE * 255; out[h:h + hh, w:w + hw] = half(metal)
    Image.fromarray(np.clip(np.round(out), 0, 255).astype(np.uint8)).convert('RGB').save(path, quality=80, method=6)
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


LEAF_BOX = (6, 326, 72, 612)      # 背の葉（絵の中の場所）
def spine_layout():
    """背の葉を置く場所：帯と帯のあいだの真ん中。絵では横からの見た目で細いので、横に広げる"""
    x0, y0, x1, y1 = LEAF_BOX; w, h = int((x1 - x0) * 1.62), int((y1 - y0) * 1.06); mid = (BANDS[2][1] + BANDS[3][0]) // 2
    return (SPINE_W - w) // 2, mid - h // 2, w, h


def scales(a):
    """背に敷く鱗：表紙の真ん中の、羽根のかからないところだけを使う。つぎ目は、帯の下に隠れる"""
    top, tall = 286, 330; out = np.zeros((H, SPINE_W) + a.shape[2:], a.dtype); src = a[top:top + tall, 262:262 + SPINE_W]
    mids = [0] + [(x + y) // 2 for x, y in BANDS[1:-1]] + [H]
    for u, v in zip(mids, mids[1:]):
        for y in range(u, v, tall): out[y:min(v, y + tall)] = src[:min(v, y + tall) - y]
    return out


def spine_art(im, plain, wing, fr, worn, low_leaf=False):
    """背の絵：鱗の地を背の色にそめて敷き、葉を置き、帯を金具の色にする"""
    rgb = im[..., :3]; col = np.zeros((H, SPINE_W, 3), np.float32)
    bare = np.zeros((H, W), bool)
    for a, b in ((60, 108), (170, 256), (686, 824), (880, 940)): bare[a:b, 14:66] = True
    bare &= (fr < 60) & (wing < 60); tone = np.median(rgb[bare], 0)
    if np.isnan(tone).any(): tone = np.median(rgb[300:640, 20:60].reshape(-1, 3), 0)
    ground = scales(plain); low = np.dstack([blur(ground[..., c], 34) for c in range(3)])
    detail = np.clip(ground / np.maximum(low, 1), .55, 1.6); col[:] = tone * detail
    x0, y0, x1, y1 = LEAF_BOX; X, Y, w, h = spine_layout()
    if low_leaf: y0, y1 = y0 + 30, y1 + 30
    leaf = wing[y0:y1, x0:x1].astype(np.float32); leaf[:, :2] = 0
    if leaf.max() > 100:
        cut = cv2.resize(rgb[y0:y1, x0:x1] * leaf[..., None] / 255, (w, h), interpolation=cv2.INTER_CUBIC); a = np.clip(cv2.resize(leaf, (w, h), interpolation=cv2.INTER_LINEAR) / 255, 0, 1)
        sh = np.zeros((H, SPINE_W), np.float32); sh[Y + 4:Y + 4 + h, X:X + w] = a; col *= 1 - .3 * blur(sh, 4)[..., None]
        col[Y:Y + h, X:X + w] = col[Y:Y + h, X:X + w] * (1 - a[..., None]) + np.clip(cut, 0, 255)
    gold = np.median(rgb[fr > 200], 0)
    for a, b in BANDS:
        t = np.clip((np.arange(H) - a) / (b - a), 0, 1); on = blur(((np.arange(H) >= a) & (np.arange(H) < b)).astype(np.float32).reshape(-1, 1), 1)[..., None]
        line = 1 - .32 * (np.exp(-((t - .2) / .035) ** 2) + np.exp(-((t - .8) / .035) ** 2))
        around = blur(((np.arange(H) >= a - 1) & (np.arange(H) < b + 5)).astype(np.float32).reshape(-1, 1), 4)[..., None]
        col = col * (1 - .4 * around * (1 - on)); col = col * (1 - on) + gold * line[:, None, None] * on
    if worn: col *= (1 - .16 * np.clip(cv2.resize(np.random.default_rng(7).normal(size=(40, 11)).astype(np.float32), (SPINE_W, H), interpolation=cv2.INTER_CUBIC), 0, 1.5))[..., None]
    return np.clip(col, 0, 255)


def spine_relief(im, plain, wing):
    ground = scales(plain); X, Y, w, h = spine_layout(); x0, y0, x1, y1 = LEAF_BOX
    lum = lab(ground)[..., 0]; full = np.clip((lum - blur(lum, 4.5)) / (blur(lum, 4.5) + 40), -.32, .32) * 9.5
    leaf = np.zeros((H, SPINE_W), np.uint8); cut = wing[y0:y1, x0:x1].copy(); cut[:, :2] = 0; leaf[Y:Y + h, X:X + w] = cv2.resize(cut, (w, h), interpolation=cv2.INTER_LINEAR)
    ll = cv2.resize(lab(im)[y0:y1, x0:x1, 0], (w, h), interpolation=cv2.INTER_CUBIC); vein = np.zeros((H, SPINE_W), np.float32); vein[Y:Y + h, X:X + w] = np.clip((ll - blur(ll, 5)) / (blur(ll, 5) + 40), -.3, .3) * 9
    on = leaf > 128; big = dome(leaf, 7, 3.4); full = np.where(on, vein * np.clip(big / 3, 0, 1), full); metal = np.zeros((H, SPINE_W), np.float32); y = np.arange(H, dtype=np.float32)
    for a, b in BANDS:
        t = (y - a) / (b - a); up = 9 * np.sqrt(np.clip(1 - np.abs(2 * t - 1) ** 3.2, 0, 1)); groove = -1.6 * (np.exp(-((t - .2) / .04) ** 2) + np.exp(-((t - .8) / .04) ** 2))
        inside = (t >= 0) & (t <= 1); big[inside] = up[inside, None]; full[inside] = groove[inside, None]; metal[inside] = 255
    big = blur(big, .9); return big, big + blur(full, .7), blur(metal, .6)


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
        Image.fromarray(np.round(spine_art(im, plain, wing, fr, worn, i == 'dragon' and worn)).astype(np.uint8)).save(SOLID + f'{i}-spine{"-worn" if worn else ""}.webp', quality=84, method=6)
        if not worn or i == 'dragon':
            size = pack(*relief(im, em, fr, wing, rough=worn), SOLID + f'{name}-front.webp')
            flip = lambda a: pad(a[:, SX:][:, ::-1]); back = pad(art)
            fr2 = flip(fr); fr2[:, W - SX - 6:] = np.where(fr2[:, W - SX - 7:W - SX - 6] > 128, 255, 0)
            size2 = pack(*[a[:, :W - SX] for a in relief(back, pad(mark), fr2, flip(wing), small=True, rough=worn)], SOLID + f'{name}-back.webp')
            out.append(f'{name}: 表 {size} KB・裏 {size2} KB')
        if i == 'financial-2' and not worn: pack(*spine_relief(im, plain, wing), SOLID + 'spine.webp')
    return ' / '.join(out)


if __name__ == '__main__':
    os.makedirs(SOLID, exist_ok=True); os.makedirs(B.OUT, exist_ok=True); cv2.setNumThreads(1)
    with ProcessPoolExecutor(4) as pool:
        for line in pool.map(make, sys.argv[1].split(',') if len(sys.argv) > 1 else B.IDS): print(line, flush=True)
