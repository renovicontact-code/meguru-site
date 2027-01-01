"""弱ったときの学びの書（生命力 50％以下・25％以下）の、傷みの絵と凹凸を作る。

エコーの生命力が下がると、立体の学びの書（src/archive/book3d/）も傷む。古びた本の絵に、革のひび・はがれ・すり傷・金具のくすみ・水のしみ・ふちの欠けを重ねる。
同じ傷を凹凸にもしてあるので、ひびは本当にへこみ、はがれた革のふちには段がつく（形の傷み＝反った角・波うつページ・はみ出た紙は src/archive/book3d/shape.ts）。
  public/echo-books/wear/<id>-cover-<1|2>.webp・<id>-back-<1|2>.webp・<id>-spine-<1|2>.webp   傷んだ表紙・裏表紙・背
  public/echo-books/wear/front-<1|2>.webp・back-<1|2>.webp・spine-<1|2>.webp                   傷の凹凸（どの本も同じ。並びは solid-art.py の凹凸と同じで、右下は金具のくすみ）
  public/echo-books/wear/<id>-open-<1|2>.webp・<id>-inside-<1|2>.webp                          ひらいた本と、表紙の裏の見返し（しみ・破れたふち・しわ。2 には、消えかけた文字の跡）
1＝生命力 50％以下・2＝25％以下（1 の傷が、そのまま深く広がる）

使い方（app/ で実行。solid-art.py のあとに）：  python3 -I tools/learning-book/wear-art.py [本の id,…]
必要なもの：opencv-python, numpy, Pillow
"""
import functools
import importlib.util
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('solid_art', os.path.join(HERE, 'solid-art.py'))
S = importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
P, W, H, SX, SPINE_W, SOLID, blur, load = S.P, S.W, S.H, S.SX, S.SPINE_W, S.SOLID, S.blur, S.load
OUT = P + 'echo-books/wear/'
BACK_W = W - SX
step = lambda a, b, v: (lambda k: k * k * (3 - 2 * k))(np.clip((v - a) / (b - a), 0, 1))


def noise(w, h, cell, seed, octaves=3):
    """なめらかな乱れ（0〜1、まん中が 0.5）"""
    rng = np.random.default_rng(seed); out = np.zeros((h, w), np.float32); gain = 1
    for _ in range(octaves):
        a = rng.random((int(h / cell) + 4, int(w / cell) + 4), np.float32); big = cv2.resize(a, None, fx=cell, fy=cell, interpolation=cv2.INTER_CUBIC)
        y, x = int(rng.integers(0, max(1, int(cell)))), int(rng.integers(0, max(1, int(cell)))); out += gain * (big[y:y + h, x:x + w] - .5); gain *= .55; cell = max(2, cell / 2)
    return np.clip(.5 + out / 1.35, 0, 1)


def cells(w, h, size, seed, bend=5):
    """革のひびの網の目：いちばん近い点と二番目に近い点までの距離の差（ひびの上で 0）"""
    rng = np.random.default_rng(seed); gw, gh = int(w / size) + 5, int(h / size) + 5; px, py = rng.random((gh, gw)), rng.random((gh, gw))
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); x = x + bend * 2 * (noise(w, h, size * .8, seed + 1) - .5) * 2; y = y + bend * 2 * (noise(w, h, size * .8, seed + 2) - .5) * 2
    gx, gy = x / size + 2, y / size + 2; ix, iy = np.floor(gx).astype(int), np.floor(gy).astype(int); a = np.full((h, w), 9., np.float32); b = a.copy()
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx, cy = np.clip(ix + dx, 0, gw - 1), np.clip(iy + dy, 0, gh - 1); d = np.hypot(cx + px[cy, cx] - gx, cy + py[cy, cx] - gy).astype(np.float32); b = np.minimum(b, np.maximum(a, d)); a = np.minimum(a, d)
    return (b - a) * size


def scratches(w, h, count, seed):
    rng = np.random.default_rng(seed); out = np.zeros((h * 2, w * 2), np.uint8)
    for _ in range(count):
        x, y, a = rng.uniform(.04, .96) * w, rng.uniform(.04, .96) * h, rng.normal(.9, .5) * rng.choice([-1, 1]); long, turn = rng.uniform(26, 150), rng.normal(0, .006); level = int(rng.uniform(90, 255)); points = []
        for i in range(24): points.append((x * 2, y * 2)); x += np.cos(a) * long / 24; y += np.sin(a) * long / 24; a += turn * long / 24
        for i in range(23): cv2.line(out, tuple(int(v) for v in points[i]), tuple(int(v) for v in points[i + 1]), int(level * np.sin(np.pi * (i + 1) / 24) ** .5), 2 if rng.random() < .3 else 1, cv2.LINE_AA)
    return cv2.resize(out, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255


def damage(face, level):
    """傷（どの本も同じ場所）：ひび・はがれ・すり傷・くすみ・よごれ・しみ・欠け"""
    w = {'front': W, 'back': BACK_W, 'spine': SPINE_W}[face]; h = H; seed = {'front': 11, 'back': 47, 'spine': 83}[face]; y, x = np.mgrid[0:h, 0:w].astype(np.float32); hard = level - 1
    if face == 'spine':
        rim = np.minimum(y, h - y); side = np.minimum(x, w - x); m = .95 * np.exp(-rim / 60) + .5 * np.exp(-side / 16)
    else:
        left = SX if face == 'front' else 0; right = w if face == 'front' else BACK_W; hinge = np.abs(x - SX) if face == 'front' else BACK_W - x
        outer = (right - x) if face == 'front' else x
        rim = np.minimum(np.minimum(y, h - y), np.minimum(outer, np.maximum(1, np.abs(hinge)) + 22)); ox = right if face == 'front' else 0
        m = .5 * np.exp(-np.maximum(0, rim - 34) / 44) + sum(k * np.exp(-np.hypot(x - cx, y - cy) / r) for cx, cy, k, r in ((ox, h, 1.05, 190), (ox, 0, .85, 160), (left + 20, h, .5, 120), (left + 20, 0, .45, 120))) + .3 * np.exp(-np.abs(hinge) / 22)
    wide = noise(w, h, 210 if face != 'spine' else 120, seed)
    wear = np.clip(m + 1.35 * (wide - .5) + .24 + .2 * hard, 0, 1.6)
    # ひび：大きな網の目と、ひどく傷んだところだけの細かい網の目
    big, small = cells(w, h, 46, seed + 3, 7), cells(w, h, 19, seed + 5, 3)
    crack = np.exp(-(big / (1.7 + 1.1 * hard)) ** 2) * step(.42, .95, wear) + .72 * np.exp(-(small / (1.15 + .5 * hard)) ** 2) * step(.78, 1.25, wear + .1 * hard)
    crack = np.clip(crack * (.35 + .9 * noise(w, h, 34, seed + 7)), 0, 1)
    # 革の表がはがれて、毛羽だった下の革が見えるところ
    torn = wear + .95 * (noise(w, h, 40, seed + 8, 4) - .5) + .3 * (noise(w, h, 7, seed + 9, 2) - .5)
    peel = step(-.035, .035, torn - (1.32 - .24 * hard)); peel = np.maximum(peel, step(-.03, .03, .55 * crack + torn - (1.62 - .22 * hard)))
    cut = scratches(w, h, {'front': 26, 'back': 22, 'spine': 8}[face] + (30 if face != 'spine' else 9) * hard, seed + 12)
    tarnish = np.clip(step(.44 - .1 * hard, .74 - .06 * hard, noise(w, h, 60, seed + 13, 4)) * (.62 + .3 * hard) + (.12 + .16 * hard), 0, 1)
    grime = np.clip(.75 * step(.5, .85, noise(w, h, 120, seed + 14, 4)) + .55 * np.exp(-np.maximum(0, rim - 40) / 30), 0, 1) * (.75 + .4 * hard)
    # 水のしみ：乾いたふちが、輪になって濃く残る
    spot = noise(w, h, 260, seed + 15, 4) + ({'front': .34, 'back': .3, 'spine': .1}[face] * np.exp(-np.hypot(x - w * {'front': .84, 'back': .24, 'spine': .5}[face], y - h * .8) / (h * .22)))
    line = spot - (.74 - .06 * hard); stain = step(0, .02, line) * .28 + np.exp(-(line / .011) ** 2) * (.8 if hard else .5)
    # ふちの欠けと、金具のへこみ
    rng = np.random.default_rng(seed + 16); nick = np.zeros((h, w), np.float32); dent = np.zeros((h, w), np.float32)
    if face != 'spine':
        ox = w if face == 'front' else 0; inward = -1 if face == 'front' else 1
        for i in range(5 + 13 * hard):
            side = rng.choice(3, p=[.5, .25, .25]); r = rng.uniform(4, 7 + 7 * hard); d = rng.uniform(.1, .62) * r; along = rng.uniform(.05, .95)
            cx, cy = (ox - inward * d * -1 * -1, along * h) if side == 0 else (SX * (face == 'front') + 60 + along * (BACK_W - 120), -d if side == 1 else h + d)
            if side == 0: cx = ox + (d if face == 'front' else -d)
            rag = 1 + .5 * (noise(w, h, 6, seed + 40 + i, 2) - .5) * 2; nick = np.maximum(nick, step(r * rag + .8, r * rag - .8, np.hypot(x - cx, (y - cy) * rng.uniform(.55, 1))))
        for _ in range(8 + 16 * hard):
            side = rng.integers(0, 3); u = rng.uniform(.04, .96); t = rng.uniform(8, 30); cx, cy = (ox + inward * t, u * h) if side == 0 else (SX * (face == 'front') + u * BACK_W, t if side == 1 else h - t)
            r = rng.uniform(4, 9); dent = np.maximum(dent, rng.uniform(.4, 1) * np.exp(-(((x - cx) / r) ** 2 + ((y - cy) / (r * rng.uniform(.7, 1.6))) ** 2)))
    return dict(crack=crack, peel=peel, cut=cut, tarnish=tarnish, grime=grime, stain=np.clip(stain, 0, 1), nick=nick, dent=dent, fibre=noise(w, h, 5, seed + 20, 2))


def metal_of(name, w):
    """金具の場所（solid-art.py の凹凸の、右下）"""
    a = np.asarray(Image.open(SOLID + name).convert('L')).astype(np.float32); fw = a.shape[1] // 2; return cv2.resize(a[H:H + H // 2, fw:fw + fw // 2], (fw, H), interpolation=cv2.INTER_LINEAR)[:, :w] / 255


def hurt(im, metal, d, level, gentle, where=None):
    """傷の色を、絵に重ねる。gentle：もともと傷みの描いてある絵には、うすく"""
    hard = level - 1; k = gentle; rgb = im[..., :3].astype(np.float32).copy(); hide = 1 - metal; flat = (hide > .9) & (im[..., 3] > 240 if im.shape[2] > 3 else True)
    if where is not None: flat = flat & where
    base = np.median(rgb[flat], 0); lum = base @ [.299, .587, .114]; suede = .42 * (base + (255 - base) * .3) + .58 * np.array([188, 152, 114]) * (.62 + .5 * lum / 255); under = np.array([92, 62, 40], np.float32)
    on = lambda a: (a * hide)[..., None]
    grey = rgb @ np.array([.299, .587, .114], np.float32)
    rgb = rgb + (grey[..., None] - rgb) * (.1 + .16 * hard) * k                                       # 色あせ
    rgb *= 1 - (.30 * k * d['grime'] * (.5 + .5 * hide))[..., None] * np.array([.8, 1, 1.2], np.float32)     # 手あかと、ほこり
    rgb *= 1 - (.34 * d['stain'])[..., None] * np.array([.62, .9, 1.15], np.float32)                         # 水のしみ
    fibre = (.8 + .42 * d['fibre'])[..., None]; ragged = np.clip(d['peel'] - blur(d['peel'], 2.6), 0, 1); lip = np.clip(blur(d['peel'], 1.5) - d['peel'], 0, 1)
    rgb = rgb + (suede * fibre - rgb) * on(d['peel'] * .9)                                                   # はがれた革
    rgb = rgb + (under - rgb) * on(np.clip(ragged * 1.05, 0, .6)); rgb *= 1 - on(lip * .55)
    rgb = rgb + (under * .72 - rgb) * on(np.clip(d['crack'] * (.62 + .22 * hard), 0, .9))                    # ひび
    rgb = rgb + (suede * 1.08 - rgb) * on(d['cut'] * .55) ; rgb *= 1 - (d['cut'] * metal * .34)[..., None]   # すり傷
    dull = rgb * np.array([.56, .52, .46], np.float32) + np.array([20, 24, 17], np.float32); green = np.array([92, 116, 92], np.float32) * (.55 + .5 * d['fibre'][..., None])
    t = d['tarnish'] * metal; rgb = rgb + (dull - rgb) * (t * (.5 + .22 * hard))[..., None]                  # 金具のくすみ
    rgb = rgb + (green - rgb) * (metal * step(.72, .98, d['tarnish']) * step(.5, .7, d['fibre']) * (.2 + .3 * hard))[..., None]      # 緑青
    rgb *= 1 - (.3 * d['dent'] * metal)[..., None]
    out = np.clip(rgb, 0, 255)
    if im.shape[2] > 3: out = np.dstack([out, im[..., 3] * (1 - d['nick'])])
    return np.round(out).astype(np.uint8)


def spread_out(d):
    """背の傷を、背の絵と同じ並び（左＝地・右＝葉の段）へ。葉の段には、背のまん中の傷をそのまま使う"""
    at = (SPINE_W - S.LEAF_W) // 2; return {k: np.hstack([S.wide(v), v[:, at:at + S.LEAF_W]]) for k, v in d.items()}


def dig(face, level):
    d = damage(face, level); d = spread_out(d) if face == 'spine' else d; full = -2.1 * blur(d['peel'], .9) - 3.0 * blur(d['crack'], .8) - 1.3 * d['cut'] - 3.4 * d['dent'] + .5 * (d['fibre'] - .5) * d['peel'] * 2.4
    flat = np.zeros_like(full); return S.pack(flat, full.astype(np.float32), (d['tarnish'] * 255).astype(np.float32), OUT + f'{face}-{level}.webp')


# ---- ひらいた本（1492×1138。両ページ・ページの束・ふちの革と金具） ----

LEFT = [(196, 64), (300, 52), (430, 42), (560, 41), (640, 58), (700, 92), (738, 128), (741, 140), (741, 1062), (700, 1034), (640, 1008), (560, 994), (470, 990), (360, 997), (250, 1005), (160, 1008), (128, 960), (122, 930), (128, 800), (136, 560), (142, 300), (150, 122), (165, 100)]
RIGHT = [(742, 140), (744, 128), (790, 86), (850, 56), (930, 44), (1010, 42), (1110, 50), (1200, 62), (1290, 69), (1318, 92), (1340, 122), (1346, 250), (1354, 460), (1364, 700), (1374, 930), (1372, 960), (1352, 1002), (1240, 1003), (1130, 1000), (1020, 994), (930, 996), (850, 1012), (790, 1036), (742, 1064)]
# 四隅の金具（外側の形）と、その中の葉
CORNERS = [
    [(273, 33), (260, 19), (239, 20), (181, 18), (130, 13), (100, 17), (75, 27), (51, 45), (39, 70), (35, 100), (35, 145), (38, 181), (32, 208), (33, 224), (39, 236), (50, 217), (65, 199), (75, 172), (91, 154), (116, 127), (133, 118), (151, 110), (169, 94), (184, 70), (193, 62), (211, 54), (248, 47), (266, 38)],
    [(1210, 33), (1217, 24), (1232, 19), (1260, 20), (1305, 17), (1353, 15), (1390, 19), (1414, 29), (1432, 45), (1441, 70), (1443, 100), (1443, 151), (1441, 196), (1445, 211), (1441, 230), (1436, 239), (1426, 224), (1415, 208), (1402, 178), (1396, 165), (1377, 148), (1359, 130), (1335, 118), (1317, 106), (1302, 85), (1290, 65), (1275, 56), (1241, 47), (1220, 38)],
    [(18, 893), (30, 891), (41, 902), (50, 917), (65, 941), (88, 961), (100, 979), (121, 989), (133, 1004), (148, 1025), (154, 1044), (175, 1062), (196, 1071), (202, 1077), (196, 1086), (181, 1089), (145, 1087), (75, 1089), (48, 1083), (30, 1071), (18, 1050), (13, 1019), (15, 968), (16, 923), (15, 905)],
    [(1468, 893), (1474, 902), (1475, 920), (1477, 968), (1480, 1013), (1477, 1050), (1465, 1074), (1441, 1087), (1396, 1089), (1335, 1086), (1311, 1090), (1297, 1080), (1299, 1071), (1320, 1062), (1344, 1041), (1356, 1013), (1371, 992), (1393, 980), (1399, 973), (1426, 959), (1444, 926), (1459, 902)]]
LEAVES = [
    [(57, 100), (65, 70), (78, 51), (100, 39), (130, 33), (199, 38), (178, 54), (156, 72), (145, 88), (127, 94), (106, 118), (88, 139), (70, 154), (57, 173)],
    [(1285, 39), (1353, 36), (1386, 42), (1408, 60), (1418, 85), (1420, 121), (1419, 166), (1396, 145), (1377, 116), (1353, 103), (1329, 85), (1314, 60)],
    [(38, 932), (54, 953), (88, 983), (109, 998), (127, 1025), (151, 1062), (75, 1065), (51, 1053), (39, 1025), (36, 983)],
    [(1454, 938), (1461, 1013), (1450, 1044), (1429, 1060), (1402, 1065), (1347, 1063), (1371, 1025), (1396, 998), (1423, 974), (1441, 956)]]
OW, OH, IW = 1492, 1138, 740      # ひらいた本の絵の大きさと、見返し（左半分）の幅
# 紙の傷の場所（ひらいた本の絵の画素）。読む画面の傷んだ紙（reader-paper.py）も、同じところに同じ傷を置く
STAINS = ((1190, 250, 150, .8), (300, 880, 170, .9), (860, 900, 95, .5), (560, 190, 120, .6), (1010, 560, 200, .8))      # 水のしみ：まん中・半径・濃さ（1 は、はじめの三つ）
FOLDS = (((250, 60), (620, 470)), ((1360, 420), (980, 700)), ((800, 1000), (1120, 640)), ((130, 640), (520, 860)), ((880, 60), (1230, 330)), ((420, 420), (690, 640)))      # しわ（1 は、はじめの二つ）


@functools.lru_cache(None)
def spread():
    """ひらいた本の、両ページ・ふち（革と葉）・金具の場所。どの本も同じ形"""
    s = importlib.util.spec_from_file_location('opening_art', os.path.join(HERE, 'chosen-opening-art.py')); C = importlib.util.module_from_spec(s); s.loader.exec_module(C)
    src = C.Source(); rgb = np.ascontiguousarray(src.worn[..., :3]).astype(np.uint8); poly = np.zeros((OH, OW), np.uint8)
    for side in (LEFT, RIGHT): cv2.fillPoly(poly, [np.int32(side)], 255)
    gc = np.full((OH, OW), cv2.GC_BGD, np.uint8); gc[cv2.dilate(poly, np.ones((17, 17), np.uint8)) > 0] = cv2.GC_PR_BGD; gc[poly > 0] = cv2.GC_PR_FGD; gc[cv2.erode(poly, np.ones((21, 21), np.uint8)) > 0] = cv2.GC_FGD
    cv2.setRNGSeed(1); cv2.grabCut(rgb, gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
    page = cv2.medianBlur(((gc == 1) | (gc == 3)).astype(np.uint8) * 255, 7); corner, leaf = np.zeros((OH, OW), np.uint8), np.zeros((OH, OW), np.uint8)
    for a in CORNERS: cv2.fillPoly(corner, [np.int32(a)], 255)
    for a in LEAVES: cv2.fillPoly(leaf, [np.int32(a)], 255)
    page[cv2.erode(corner, np.ones((3, 3), np.uint8)) > 0] = 0; corner, leaf = blur(corner.astype(np.float32) / 255, 1), blur(leaf.astype(np.float32) / 255, 1); metal = np.clip(corner - leaf, 0, 1) * (page == 0)
    frame = np.clip(np.maximum(src.worn_masks[0], corner), 0, 1) * (page == 0); return page, frame.astype(np.float32), metal.astype(np.float32)


@functools.lru_cache(None)
def paper_damage(level, lining):
    """紙の傷：破れて下の紙が見えるところ（torn）・破れ目・しみ・点々・しわの明るさ・文字の跡。lining は見返し（文字の跡はない）。under は、二枚めの紙の破れ"""
    page, _, _ = spread(); hard = level - 1; seed = 131 if lining else 97; y, x = np.mgrid[0:OH, 0:OW].astype(np.float32); rim = cv2.distanceTransform(page, cv2.DIST_L2, 5); held = .2 + .8 * step(10, 170, np.abs(x - 741))      # とじ目の近くは、破れにくい

    def tear(seed, share):
        wide, mid, fine = noise(OW, OH, 150, seed, 2), noise(OW, OH, 34, seed + 1, 3), noise(OW, OH, 7, seed + 2, 2)
        # ふちの破れ：ところどころ深くかじれて、あとはけばだつだけ
        cut = rim - ((3 + 5 * hard) * (.5 + mid) + (46 + 78 * hard) * np.maximum(0, wide - (.66 - .08 * hard)) / .34 * (.5 + mid) * held + 9 * (fine - .5)) * share
        # 角のちぎれ（場所・外向きの傾き・深さ）
        corners = [((1340, 960), (.74, .67), 62), ((150, 150), (-.8, -.6), 34)] if not hard else [((1372, 975), (.72, .69), 205), ((170, 90), (-.66, -.75), 118), ((1330, 90), (.8, -.6), 66), ((130, 985), (-.75, .66), 92)]
        for (cx, cy), (nx, ny), far in corners: cut = np.minimum(cut, -((x - cx) * nx + (y - cy) * ny) - far * share + 26 * (noise(OW, OH, 60, seed + int(cx)) - .5) + 13 * (mid - .5) + 8 * (fine - .5) + 26)
        return cut, wide, mid, fine

    def edges(cut, mid): return step(.8, -.8, cut), np.exp(-np.maximum(0, cut) / (2.6 + 3.4 * mid)) * (cut > -.8), np.exp(-np.maximum(0, -cut) / 9) * step(.8, -.8, cut)
    cut, wide, mid, fine = tear(seed, 1); under = None
    if hard and not lining: low, _, low_mid, _ = tear(seed + 500, .56); under = edges(low, low_mid)
    if hard:      # 虫くいの穴
        for cx, cy, r in ((1105, 330, 15), (1138, 352, 8), (392, 742, 18), (356, 770, 7), (980, 806, 10)): cut = np.minimum(cut, np.hypot(x - cx, (y - cy) * 1.2) - r * (.7 + .7 * mid) - 4 * (fine - .5))
    torn, lip, shadow = edges(cut, mid)
    # 水のしみ：乾いたふちが輪になる。すみの手あかと、点々（しみ・かび）
    stain = np.zeros((OH, OW), np.float32)
    for k, (cx, cy, r, w) in enumerate(STAINS[:3 + 2 * hard]):
        e = np.hypot(x - cx, (y - cy) * 1.12) / r - 1 + 1.15 * (noise(OW, OH, 110, seed + 20 + k, 3) - .5); stain = np.maximum(stain, w * (step(.03, -.03, e) * .36 + np.exp(-(e / .022) ** 2) * .8 + .22 * np.exp(-np.maximum(0, -e) / .14) * (e < 0)))
    rng = np.random.default_rng(seed + 30); fox = np.zeros((OH, OW), np.float32)
    for _ in range(90 + 260 * hard):
        cx, cy = rng.uniform(130, 1360), rng.uniform(60, 1000); r = rng.gamma(2, 1.1) + .8
        if noise_at(wide, cx, cy) < rng.uniform(.25, .75): continue
        x0, x1, y0, y1 = int(max(0, cx - 4 * r)), int(min(OW, cx + 4 * r + 1)), int(max(0, cy - 4 * r)), int(min(OH, cy + 4 * r + 1)); fox[y0:y1, x0:x1] = np.maximum(fox[y0:y1, x0:x1], rng.uniform(.25, .85) * np.exp(-((x[y0:y1, x0:x1] - cx) ** 2 + (y[y0:y1, x0:x1] - cy) ** 2) / (r * r)))
    # しわと、湿気の波うち
    wavy = noise(OW, OH, 130, seed + 40, 2) * 34 + noise(OW, OH, 46, seed + 41, 2) * 10; fold = np.zeros((OH, OW), np.float32)
    for (ax, ay), (bx, by) in FOLDS[:2 + 4 * hard]:
        long = np.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / long, (by - ay) / long; along = (x - ax) * ux + (y - ay) * uy; off = (x - ax) * -uy + (y - ay) * ux + 26 * (noise(OW, OH, 90, seed + 50 + ax) - .5) + 7 * (mid - .5)
        fold += 3.4 * np.exp(-np.abs(off) / 5.5) * step(-10, 60, along) * step(long + 10, long - 90, along)
    height = blur(wavy * (.55 + .8 * hard) + fold * (.7 + .5 * hard) * 2.2, 1); light = np.clip((cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3) * -.62 + cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3) * -.62) / 8 * .17, -.3, .22)
    ink = np.zeros((OH, OW), np.float32)
    if hard and not lining:
        # 消えかけた文字の跡：行はページのふくらみに沿い、ところどころ、にじんで流れている
        top = np.array([np.argmax(page[:, c] > 0) if page[:, c].any() else 0 for c in range(OW)], np.float32); draw = np.zeros((OH, OW), np.uint8)
        for a, b in ((212, 672), (812, 1282)):
            bend = cv2.GaussianBlur(top[a - 40:b + 40].reshape(1, -1), (0, 0), 9)[0][40:-40]; bend = bend - bend.min()
            for row in range(118, 935, 37):
                at = a + (0 if rng.random() < .85 else 40); stop = b - (rng.uniform(60, 330) if rng.random() < .22 else rng.uniform(0, 14))
                while at < stop - 14:
                    w = rng.uniform(9, 17); at2 = min(stop, at + w); m = int(np.clip(at - a, 0, b - a - 1)); yy = int(row + bend[m])
                    for _ in range(rng.integers(2, 5)): cv2.line(draw, (int(rng.uniform(at, at2)), yy + int(rng.uniform(-8, 8))), (int(rng.uniform(at, at2)), yy + int(rng.uniform(-8, 8))), int(rng.uniform(120, 255)), 2, cv2.LINE_AA)
                    at = at2 + rng.uniform(3, 6)
        raw = draw.astype(np.float32) / 255; run = cv2.blur(raw, (3, 41)); faded = step(.3, .74, noise(OW, OH, 90, seed + 60, 3)); ink = (blur(raw, .9) * .55 * faded + run * 1.15 * step(.5, .8, noise(OW, OH, 120, seed + 61, 2))) * (cut > 10)
    return dict(torn=torn, lip=lip, shadow=shadow, under=under, stain=np.clip(stain, 0, 1), fox=np.clip(fox, 0, 1), light=light, ink=np.clip(ink, 0, 1), rim=rim, fibre=fine, mid=mid, wide=wide)


def noise_at(field, cx, cy):
    return float(field[int(min(OH - 1, cy)), int(min(OW - 1, cx))])


@functools.lru_cache(None)
def frame_damage(level):
    """ひらいた本のふち（革・葉・金具）の傷"""
    hard = level - 1; w, h, seed = OW, OH, 211; y, x = np.mgrid[0:h, 0:w].astype(np.float32); near = np.minimum.reduce([np.hypot(x - cx, y - cy) for cx, cy in ((40, 30), (1450, 30), (20, 1080), (1470, 1080))])
    wear = np.clip(.42 + .7 * np.exp(-near / 170) + 1.2 * (noise(w, h, 130, seed) - .5) + .24 * hard, 0, 1.6); big, small = cells(w, h, 34, seed + 3, 5), cells(w, h, 15, seed + 5, 3)
    crack = np.clip((np.exp(-(big / (1.6 + hard)) ** 2) * step(.4, .95, wear) + .7 * np.exp(-(small / (1.1 + .4 * hard)) ** 2) * step(.75, 1.2, wear)) * (.4 + .9 * noise(w, h, 30, seed + 7)), 0, 1)
    torn = wear + .95 * (noise(w, h, 34, seed + 8, 4) - .5) + .3 * (noise(w, h, 7, seed + 9, 2) - .5); peel = step(-.035, .035, torn - (1.24 - .28 * hard)); none = np.zeros((h, w), np.float32)
    return dict(crack=crack, peel=peel, cut=none, tarnish=np.clip(step(.44 - .1 * hard, .72 - .06 * hard, noise(w, h, 50, seed + 13, 4)) * (.62 + .3 * hard) + .12 + .16 * hard, 0, 1), grime=.6 * step(.4, .8, noise(w, h, 90, seed + 14, 3)) * (.75 + .4 * hard), stain=none, nick=none, dent=none, fibre=noise(w, h, 5, seed + 20, 2))


def opened(im, level, lining, gentle):
    """ひらいた本・見返しの絵に、紙の傷と、ふちの傷を重ねる"""
    hard = level - 1; w = im.shape[1]; half = lambda a: a[:, :w]; page, frame, metal = map(half, spread()); raw = paper_damage(level, lining); under = raw['under']; d = {k: half(v) for k, v in raw.items() if k != 'under'}; f = {k: half(v) for k, v in frame_damage(level).items()}
    on = blur((page > 0).astype(np.float32), .8)[..., None]; rgb = im[..., :3].astype(np.float32); soft = lambda a: a[..., None]
    sheet = rgb.copy(); grey = sheet @ np.array([.299, .587, .114], np.float32)
    if lining: sheet = sheet + (np.dstack([blur(sheet[..., c], 26) for c in range(3)]) - sheet) * soft(np.clip((.25 + .5 * hard) * step(.45, .75, d['wide']), 0, 1))      # 見返しの柄も、ところどころ消えている
    old = np.array([[.95, .915, .84], [.86, .80, .68]][hard], np.float32); burn = np.exp(-d['rim'] / (30 + 34 * hard)) * (.55 + .7 * d['mid'])
    sheet = sheet * old; sheet *= 1 - soft(burn * (.2 + .2 * hard)) * np.array([.55, .85, 1.15], np.float32); sheet *= 1 + soft(d['light']); sheet *= 1 + soft((d['fibre'] - .5) * .075)
    sheet *= 1 - soft(d['stain'] * (.26 + .14 * hard)) * np.array([.55, .85, 1.12], np.float32); sheet *= 1 - soft(d['fox'] * (.4 + .12 * hard)) * np.array([.62, .92, 1.15], np.float32)
    sheet = sheet + (np.array([84, 58, 36], np.float32) - sheet) * soft(d['ink'] * .5)
    # 破れたところ：下の紙（見返しは、下の板）が、かげの中に見える
    if lining: below = np.array([112, 86, 62], np.float32) * (.72 + .5 * d['fibre'][..., None]) * (.9 + .2 * d['mid'][..., None])
    else:
        next_page = blur3(rgb, 3) * old * (1 + soft((d['fibre'] - .5) * .1)); below = next_page * np.array([.83, .775, .69], np.float32) * (1 - soft(d['stain'] * .2))
        if under is not None:      # 二枚めも角がちぎれていて、その下に、もっと古い紙が見える
            hole, brim, dark = (half(v) for v in under); below = below + (np.array([226, 206, 170], np.float32) - below) * soft(np.clip(brim * .5, 0, 1)); below = below + (next_page * np.array([.62, .55, .46], np.float32) * (1 - soft(dark * .5)) - below) * soft(hole)
    below = below * (1 - soft(d['shadow'] * (.62 if lining else .56))); sheet = sheet + (np.array([240, 226, 196], np.float32) * (.9 + .14 * d['fibre'][..., None]) - sheet) * soft(np.clip(d['lip'] * .78, 0, 1))
    sheet = sheet + (below - sheet) * soft(d['torn'])
    # ページの束と、ふち
    stack = np.clip(1 - on[..., 0] - frame, 0, 1); grain = noise(OW, OH, 60, 301, 2)[:, :w]; rest = rgb * (1 - soft(stack * (.12 + .2 * hard)) * np.array([.8, 1, 1.2], np.float32)) * (1 - soft(stack * (.08 + .2 * hard) * step(.45, .85, grain)) * np.array([.85, 1, 1.1], np.float32))
    edge = hurt(np.dstack([rgb, im[..., 3]]), np.clip(metal, 0, 1), f, level, gentle, (frame > .9) & (metal < .1))[..., :3].astype(np.float32); rest = rest + (edge - rest) * soft(np.clip(frame, 0, 1))
    out = rest + (sheet - rest) * on; return np.round(np.clip(np.dstack([out, im[..., 3]]), 0, 255)).astype(np.uint8)


def blur3(a, s):
    return np.dstack([blur(np.ascontiguousarray(a[..., c]), s) for c in range(3)])


def make(i):
    sizes = []; relief = 'dragon-worn' if i == 'dragon' else i; gentle = .5 if i == 'dragon' else 1
    metals = metal_of(f'{relief}-front.webp', W), metal_of(f'{relief}-back.webp', BACK_W), metal_of('spine.webp', S.GROUND_W + S.LEAF_W)
    for level in (1, 2):
        for face, source, metal in zip(('front', 'back', 'spine'), (S.cover_path(i, True), f'echo-books/back/{i}-worn.webp', f'echo-books/solid/{i}-spine-worn.webp'), metals):
            im = np.asarray(Image.open(P + source).convert('RGBA')).astype(np.float32); path = OUT + f'{i}-{ {"front": "cover"}.get(face, face) }-{level}.webp'; d = damage(face, level); ground = None
            if face == 'spine': d = spread_out(d); ground = np.arange(im.shape[1])[None] < S.GROUND_W       # 革の色は、葉ではなく地から取る
            Image.fromarray(hurt(im, metal, d, level, gentle, ground)).save(path, quality=82, method=6); sizes.append(os.path.getsize(path) // 1024)
        for part, source, size in (('open', 'echo-archive/learning-book-open.webp' if i == 'dragon' else f'echo-books/opening/{i}-open-worn.webp', (OW, OH)), ('inside', 'echo-archive/learning-book-inside-worn.webp' if i == 'dragon' else f'echo-books/opening/{i}-inside-worn.webp', (IW, OH))):
            im = np.asarray(Image.open(P + source).convert('RGBA').resize(size, Image.LANCZOS)).astype(np.float32); path = OUT + f'{i}-{part}-{level}.webp'
            Image.fromarray(opened(im, level, part == 'inside', gentle)).save(path, quality=80, method=6); sizes.append(os.path.getsize(path) // 1024)
    return f'{i}: {sizes} KB'


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); cv2.setNumThreads(1)
    with ProcessPoolExecutor(4) as pool:
        packs = [pool.submit(dig, face, level) for face in ('front', 'back', 'spine') for level in (1, 2)]
        for line in pool.map(make, sys.argv[1].split(',') if len(sys.argv) > 1 else S.B.IDS): print(line, flush=True)
        print('凹凸', [p.result() for p in packs], 'KB')
