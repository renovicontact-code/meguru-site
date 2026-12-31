"""弱ったときの学びの書（生命力 50％以下・25％以下）の、傷みの絵と凹凸を作る。

エコーの生命力が下がると、立体の学びの書（src/archive/book3d/）も傷む。古びた本の絵に、革のひび・はがれ・すり傷・金具のくすみ・水のしみ・ふちの欠けを重ねる。
同じ傷を凹凸にもしてあるので、ひびは本当にへこみ、はがれた革のふちには段がつく（形の傷み＝反った角・波うつページ・はみ出た紙は src/archive/book3d/shape.ts）。
  public/echo-books/wear/<id>-cover-<1|2>.webp・<id>-back-<1|2>.webp・<id>-spine-<1|2>.webp   傷んだ表紙・裏表紙・背
  public/echo-books/wear/front-<1|2>.webp・back-<1|2>.webp・spine-<1|2>.webp                   傷の凹凸（どの本も同じ。並びは solid-art.py の凹凸と同じで、右下は金具のくすみ）
1＝生命力 50％以下・2＝25％以下（1 の傷が、そのまま深く広がる）

使い方（app/ で実行。solid-art.py のあとに）：  python3 -I tools/learning-book/wear-art.py [本の id,…]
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


def hurt(im, metal, d, level, gentle):
    """傷の色を、絵に重ねる。gentle：もともと傷みの描いてある絵には、うすく"""
    hard = level - 1; k = gentle; rgb = im[..., :3].astype(np.float32).copy(); hide = 1 - metal; flat = (hide > .9) & (im[..., 3] > 240 if im.shape[2] > 3 else True)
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


def dig(face, level):
    d = damage(face, level); full = -2.1 * blur(d['peel'], .9) - 3.0 * blur(d['crack'], .8) - 1.3 * d['cut'] - 3.4 * d['dent'] + .5 * (d['fibre'] - .5) * d['peel'] * 2.4
    flat = np.zeros_like(full); return S.pack(flat, full.astype(np.float32), (d['tarnish'] * 255).astype(np.float32), OUT + f'{face}-{level}.webp')


def make(i):
    sizes = []; relief = 'dragon-worn' if i == 'dragon' else i; gentle = .5 if i == 'dragon' else 1
    metals = metal_of(f'{relief}-front.webp', W), metal_of(f'{relief}-back.webp', BACK_W), metal_of('spine.webp', SPINE_W)
    for level in (1, 2):
        for face, source, metal in zip(('front', 'back', 'spine'), (S.cover_path(i, True), f'echo-books/back/{i}-worn.webp', f'echo-books/solid/{i}-spine-worn.webp'), metals):
            im = np.asarray(Image.open(P + source).convert('RGB' if face == 'spine' else 'RGBA')).astype(np.float32); path = OUT + f'{i}-{ {"front": "cover"}.get(face, face) }-{level}.webp'
            Image.fromarray(hurt(im, metal, damage(face, level), level, gentle)).save(path, quality=82, method=6); sizes.append(os.path.getsize(path) // 1024)
    return f'{i}: {sizes} KB'


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); cv2.setNumThreads(1)
    with ProcessPoolExecutor(4) as pool:
        packs = [pool.submit(dig, face, level) for face in ('front', 'back', 'spine') for level in (1, 2)]
        for line in pool.map(make, sys.argv[1].split(',') if len(sys.argv) > 1 else S.B.IDS): print(line, flush=True)
        print('凹凸', [p.result() for p in packs], 'KB')
