"""一冊の学びの書を読む画面（src/archive/reader/）の、傷んだ紙の絵を作る（生命力 50％以下・25％以下）。

ひらく演出のさいごに見える傷んだ本（wear-art.py の <id>-open-<1|2>.webp）と同じ紙を、まっすぐな一ページの形に組みなおす。
しみ・しわ・点々・虫くいの穴は、演出の絵と同じところにある（傷の場所は wear-art.py のもの）。だから、ひらいた本が、そのまま読む本になる。
大きさは binding.ts の OPEN_ART（紙のあるところ）に合わせてある。どの本の紙も同じなので、本の姿を増やしても、作りなおさなくてよい。
  public/echo-books/reader/paper-<1|2>-<left|right>.webp   紙。破れたふちと穴は、本当に抜けている
  public/echo-books/reader/stain-<1|2>-<left|right>.webp   その上に重ねる、水のしみ・点々・しわ。つぎの紙には、左右の絵を入れかえ、裏がえして使う（しみは、紙の裏まで通っている）
  public/echo-books/reader/under-<1|2>-<left|right>.webp   破れ目の下に見える紙と、そこに落ちるかげ（2 では、もう一枚も破れていて、その下は、もっと古い）
1＝生命力 50％以下・2＝25％以下

使い方（app/ で実行。wear-art.py の傷を変えたら）：  python3 -I tools/learning-book/reader-paper.py [書き出す先]
必要なもの：opencv-python, numpy, Pillow
"""
import importlib.util
import os
import sys

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('wear_art', os.path.join(HERE, 'wear-art.py'))
A = importlib.util.module_from_spec(spec); spec.loader.exec_module(A)
step, blur, noise, OW, OH = A.step, A.blur, A.noise, A.OW, A.OH
OUT = A.P + 'echo-books/reader/'

W, H = 880, 1372                       # 一ページの絵
TOP, TALL, FOLD, WIDE = 60, 1012, 742, 649     # ひらいた本の絵の中で、一ページにあたるところ（上・高さ・とじ目・幅）
SEED = 97                              # wear-art.py の paper_damage と同じ傷
# 角のちぎれ：角・外向きの傾き・深さ（ひらいた本の絵と同じ。まっすぐな紙の角に置きなおしてある）
CORNERS = {1: [((1, 1), (-34, -43), (.74, .67), 62), ((0, 0), (20, 60), (-.8, -.6), 34)],
           2: [((1, 1), (-2, -28), (.72, .69), 205), ((0, 0), (20, 26), (-.66, -.75), 118), ((1, 0), (4, 12), (.8, -.6), 66), ((0, 1), (4, -18), (-.75, .66), 92)]}
soft = lambda a: a[..., None]


class Side:
    """左か右の一ページ。at は、ひらいた本の絵の大きさで作ったものを、一ページの絵の細かさで読む"""

    def __init__(self, name):
        self.name, self.right = name, name == 'right'; self.left = FOLD if self.right else FOLD - WIDE
        y, x = np.mgrid[0:H, 0:W].astype(np.float32); self.x = self.left + (x + .5) * WIDE / W - .5; self.y = TOP + (y + .5) * TALL / H - .5
        outer = self.left + WIDE - self.x if self.right else self.x - self.left
        self.rim = np.minimum(np.minimum(outer, self.y - TOP), TOP + TALL - self.y)      # とじ目のほかの、三つのふちまで
        self.held = .2 + .8 * step(10, 170, np.abs(self.x - 741))

    def at(self, field): return cv2.remap(field.astype(np.float32), self.x, self.y, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)


def tear(side, level, seed, share):
    """破れ目までの距離（外が負）。ふちは、ところどころ深くかじれて、あとはけばだつだけ。細かさだけ、一ページの絵に合わせて足す"""
    hard = level - 1; wide, mid, fine = side.at(noise(OW, OH, 150, seed, 2)), side.at(noise(OW, OH, 34, seed + 1, 3)), side.at(noise(OW, OH, 7, seed + 2, 2)); finer = noise(W, H, 4, seed + 3, 2)
    cut = side.rim - ((3 + 5 * hard) * (.5 + mid) + (36 + 88 * hard) * np.maximum(0, wide - (.66 - .08 * hard)) / .34 * (.5 + mid) * side.held + 9 * (fine - .5) + 2.4 * (finer - .5)) * share
    for (far_x, low), (dx, dy), (nx, ny), far in CORNERS[level]:
        if bool(far_x) != side.right: continue
        cx, cy = (FOLD + WIDE if far_x else FOLD - WIDE) + dx, TOP + TALL * low + dy; film = {(1, 1): 1340 if level == 1 else 1372, (0, 0): 150 if level == 1 else 170, (1, 0): 1330, (0, 1): 130}[(far_x, low)]
        cut = np.minimum(cut, -((side.x - cx) * nx + (side.y - cy) * ny) - far * share + 26 * (side.at(noise(OW, OH, 60, seed + film)) - .5) + 13 * (mid - .5) + 8 * (fine - .5) + 2.4 * (finer - .5) + 26)
    return cut, mid, fine, wide


def holes(side, level):
    """ひらいた本の絵の、ふちにつながっていない穴（虫くいなど）までの距離。同じところに、同じ形であける"""
    d = A.paper_damage(level, False); page, _, _ = A.spread(); torn = ((d['torn'] > .5) & (page > 0)).astype(np.uint8); count, names = cv2.connectedComponents(torn, connectivity=8); hole = np.zeros((OH, OW), np.uint8)
    for k in range(1, count):
        one = names == k
        if d['rim'][one].min() > 4 and one.sum() > 12: hole[one] = 1
    return side.at(blur(cv2.distanceTransform(1 - hole, cv2.DIST_L2, 5) - cv2.distanceTransform(hole, cv2.DIST_L2, 5), .7)) if hole.any() else np.full((H, W), 99, np.float32)


def edges(cut, mid): return step(.5, -.5, cut), np.exp(-np.maximum(0, cut) / (2.6 + 3.4 * mid)) * (cut > -.8), np.exp(-np.maximum(0, -cut) / 9) * step(.5, -.5, cut)


def plain(side):
    """傷のない古い紙。色のうつりかわりは、ひらいた本の絵から（とじ目のかげは、読む画面が描くので取る）。紙の目は、一ページの絵の細かさで"""
    page, _, _ = A.spread(); rgb = np.asarray(Image.open(A.P + 'echo-archive/learning-book-open.webp').convert('RGB').resize((OW, OH), Image.LANCZOS)).astype(np.float32)
    inside = cv2.erode(page, np.ones((33, 33), np.uint8)); inside[:, :FOLD - 1 if side.right else 0] = 0; inside[:, FOLD:] *= side.right; inside[:, FOLD - 96:FOLD + 96] = 0; inside = (inside > 0).astype(np.float32)
    def spread_to(sigma): return np.dstack([blur(rgb[..., c] * inside, sigma) for c in range(3)]), blur(inside, sigma)
    near, far = spread_to(26), spread_to(150); trust = step(.02, .2, near[1]); low = near[0] / soft(np.maximum(near[1], 1e-4)) * soft(trust) + far[0] / soft(np.maximum(far[1], 1e-4)) * soft(1 - trust)
    low = np.dstack([side.at(blur(low[..., c].astype(np.float32), 8)) for c in range(3)])
    # 紙の目：絵の中ほどの目を、つぎ目なく折りかえして敷き、細い繊維を足す
    x0, x1 = (850, 1290) if side.right else (200, 640); part = rgb[150:950, x0:x1]; part = part - A.blur3(part, 9); tile = cv2.resize(part, None, fx=W / WIDE, fy=H / TALL, interpolation=cv2.INTER_CUBIC)
    grain = np.pad(tile, ((0, max(0, H - tile.shape[0])), (0, max(0, W - tile.shape[1])), (0, 0)), 'symmetric')[:H, :W]
    rng = np.random.default_rng(SEED + 70 + side.right); hair = np.zeros((H * 2, W * 2), np.float32)
    for _ in range(5200):
        x, y, a, turn = rng.uniform(0, W * 2), rng.uniform(0, H * 2), rng.uniform(0, 6.283), rng.normal(0, .09); points = []
        for _ in range(int(rng.uniform(5, 15))): points.append((x, y)); x += np.cos(a) * 4; y += np.sin(a) * 4; a += turn
        cv2.polylines(hair, [np.int32(np.round(points))], False, float(rng.choice([-1, 1]) * rng.uniform(.3, 1)), 1, cv2.LINE_8)
    hair = cv2.resize(blur(hair, .8), (W, H), interpolation=cv2.INTER_AREA)
    return low + grain * .9 + soft(hair) * np.array([11, 12, 13], np.float32) + soft(noise(W, H, 2, SEED + 75, 2) - .5) * 7


def lit(height):
    """左上からの光で見た、でこぼこの明るさ"""
    height = blur(height, 1); return np.clip((cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3) + cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3)) * -.62 / 8 * .17, -.3, .22)


def page_art(side, level):
    hard = level - 1; old = np.array([[.95, .915, .84], [.86, .80, .68]][hard], np.float32); cut, mid, fine, wide = tear(side, level, SEED, 1); base = plain(side)
    cut = np.minimum(cut, holes(side, level) + 1.8 * (noise(W, H, 4, SEED + 9, 2) - .5)); torn, lip, _ = edges(cut, mid)
    wavy = noise(OW, OH, 130, SEED + 40, 2) * 34 + noise(OW, OH, 46, SEED + 41, 2) * 10; burn = np.exp(-np.maximum(0, side.rim) / (30 + 34 * hard)) * (.55 + .7 * mid)
    sheet = base * old; sheet *= 1 - soft(burn * (.2 + .2 * hard)) * np.array([.55, .85, 1.15], np.float32); sheet *= 1 + soft(side.at(lit(wavy * (.55 + .8 * hard)))); sheet *= 1 + soft((fine - .5) * .075)
    paper = np.clip(sheet, 0, 255).copy(); sheet = sheet + (np.array([240, 226, 196], np.float32) * (.9 + .14 * soft(fine)) - sheet) * soft(np.clip(lip * .78, 0, 1))

    # しみ・点々・しわ：紙の色に掛ける倍率にしてから、重ねれば同じ色になる、うすい色に直す
    stain = np.zeros((H, W), np.float32); y, x = np.mgrid[0:OH, 0:OW].astype(np.float32)
    for k, (cx, cy, r, w) in enumerate(A.STAINS[:3 + 2 * hard]):
        e = np.hypot(side.x - cx, (side.y - cy) * 1.12) / r - 1 + 1.15 * (side.at(noise(OW, OH, 110, SEED + 20 + k, 3)) - .5); stain = np.maximum(stain, w * (step(.03, -.03, e) * .36 + np.exp(-(e / .022) ** 2) * .8 + .22 * np.exp(-np.maximum(0, -e) / .14) * (e < 0)))
    fold = np.zeros((OH, OW), np.float32); mid_open = noise(OW, OH, 34, SEED + 1, 3)
    for (ax, ay), (bx, by) in A.FOLDS[:2 + 4 * hard]:
        long = np.hypot(bx - ax, by - ay); ux, uy = (bx - ax) / long, (by - ay) / long; along = (x - ax) * ux + (y - ay) * uy; off = (x - ax) * -uy + (y - ay) * ux + 26 * (noise(OW, OH, 90, SEED + 50 + ax) - .5) + 7 * (mid_open - .5)
        fold += 3.4 * np.exp(-np.abs(off) / 5.5) * step(-10, 60, along) * step(long + 10, long - 90, along)
    fox = side.at(A.paper_damage(level, False)['fox'])
    times = (1 - soft(np.clip(stain, 0, 1) * (.26 + .14 * hard)) * np.array([.55, .85, 1.12], np.float32)) * (1 - soft(np.clip(fox, 0, 1) * (.4 + .12 * hard)) * np.array([.62, .92, 1.15], np.float32)) * (1 + soft(side.at(lit(fold * (.7 + .5 * hard) * 2.2))))
    thick = np.max(np.where(times < 1, 1 - times, paper * (times - 1) / np.maximum(255 - paper, 6)), 2); thick = np.where(thick < .012, 0, thick); mark = paper + paper * (times - 1) / soft(np.maximum(thick, .012))

    # 背景と型抜きの両方に同じ絵を使うので、ふちのなめらかさは二度かかる：平方根にしておく
    save(np.dstack([sheet, np.sqrt(np.clip(1 - torn, 0, 1)) * 255]), f'paper-{level}-{side.name}', 80)
    save(np.dstack([mark, thick * 255]), f'stain-{level}-{side.name}', 74, (660, 1029))
    next_page = A.blur3(base, 3) * old * (1 + soft((fine - .5) * .1)); below = next_page * np.array([.83, .775, .69], np.float32) * (1 - soft(np.clip(stain, 0, 1) * .2))
    if hard:      # もう一枚も角がちぎれていて、その下に、もっと古い紙が見える
        low_cut, low_mid, _, _ = tear(side, level, SEED + 500, .56); hole, brim, dark = edges(low_cut, low_mid)
        below = below + (np.array([226, 206, 170], np.float32) - below) * soft(np.clip(brim * .5, 0, 1)); below = below + (next_page * np.array([.62, .55, .46], np.float32) * (1 - soft(dark * .5)) - below) * soft(hole)
    # 上の紙のかげは、ここに落とす（めくる紙には、ついていかない）。上の紙の下まで、かげを続けておく
    below = below * (1 - soft(np.exp(-np.maximum(0, -cut - .5) / 9) * .58))
    save(below, f'under-{level}-{side.name}', 72, (440, 686))


def save(a, name, quality, size=None):
    image = Image.fromarray(np.round(np.clip(a, 0, 255)).astype(np.uint8)); image = image.resize(size, Image.LANCZOS) if size else image
    path = os.path.join(out, name + '.webp'); image.save(path, 'WEBP', quality=quality, method=6, alpha_quality=90); print(f'{name}: {os.path.getsize(path) // 1024} KB', flush=True)


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else OUT; os.makedirs(out, exist_ok=True)
    for name in ('right', 'left'):
        for level in (1, 2): page_art(Side(name), level)
