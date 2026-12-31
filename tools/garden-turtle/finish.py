"""描いた亀を、庭の絵と同じ筆づかいに仕上げて、日なた・日かげの2枚の絵にする。

  python3 finish.py <描いた.npz> <出力フォルダ> <right|left> <一歩の番号>

ページでは、「日かげ」の絵をいつも置き、その上に「日なた」の絵を、芝生のその場所の日当たり（light.json）の濃さで重ねる。
庭の絵では、パソコンで亀1匹が横45画素、スマホで70画素ほど。そこに合わせて、筆の太さ・線の太さ・ぼけを決めている
（庭の絵の1画素が、この絵の 7〜11 画素にあたる）。
"""
import json
import math
import sys
from pathlib import Path

import cv2
import numpy as np

WIDTH, HEIGHT, ANCHOR, UNIT, LENGTH = 720, 312, (462, 196), 338.0, 480
SLOPE = math.sin(math.radians(27))  # 見おろす角度（render.py の LEVEL）
SUNWARD = np.array([.80, .26, .55], np.float32) / 1.005  # 夕日のある方角（render.py の SUN の逆）
LUM = np.array([.299, .587, .114], np.float32)
F32 = np.float32
SOFT = 1.0  # 仕上げのぼかし（できあがりの絵の画素）


def encode(c):
    c = np.clip(c, 0, None)
    return np.where(c <= .0031308, c * 12.92, 1.055 * np.power(np.maximum(c, 1e-9), 1 / 2.4) - .055).astype(F32)


def ease(x, a=0.0, b=1.0):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, s):
    return cv2.GaussianBlur(a, (0, 0), s) if s > .05 else a


def grain(shape, size, seed, stretch=1.0):
    """なめらかなでたらめ模様（平均0、ばらつき1）。size は、できあがりの絵の画素"""
    n = np.random.default_rng(seed).normal(0, 1, shape).astype(F32)
    n = cv2.GaussianBlur(n, (0, 0), sigmaX=size * stretch, sigmaY=size)
    return (n - n.mean()) / n.std()


# ─── 筆 ───
def dab(img, radius, sharp=6.0):
    """平らな筆で塗ったような面にする（8つの向きの扇形のうち、なめらかな所の色を取る）"""
    n = int(math.ceil(radius))
    yy, xx = np.mgrid[-n:n + 1, -n:n + 1].astype(F32)
    dist, angle = np.hypot(xx, yy), np.arctan2(yy, xx)
    total, weight = np.zeros_like(img), np.zeros(img.shape[:2], F32)
    square = img * img
    for k in range(8):
        off = np.abs((angle - k * math.pi / 4 + math.pi) % math.tau - math.pi)
        kernel = np.exp(-(dist / radius) ** 2 * 1.2) * np.clip(1.25 - off / (math.pi / 5), 0, 1) * (dist <= radius + .3)
        kernel[n, n] = .6
        kernel /= kernel.sum()
        mean = cv2.filter2D(img, -1, kernel, borderType=cv2.BORDER_REFLECT)
        spread = np.sqrt(np.clip(cv2.filter2D(square, -1, kernel, borderType=cv2.BORDER_REFLECT) - mean * mean, 0, None).sum(2))
        w = (.02 / (.02 + spread)) ** sharp + 1e-9
        total += mean * w[..., None]
        weight += w
    return total / weight[..., None]


def flow(img, body, size):
    """絵の中の線にそった向き（筆を動かす向き）"""
    g = blur(img @ LUM, size * .35)
    gx, gy = cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)
    k = body
    xx, yy, xy = (blur(v * k, size) for v in (gx * gx, gy * gy, gx * gy))
    return .5 * np.arctan2(2 * xy, xx - yy) + math.pi / 2


def strokes(img, body, wide, long, seed, cover=2.2, keep=.05):
    """短い筆を、たくさん重ねて塗る。色が急に変わる所（うろこの境目・目）では、筆を止める"""
    rng = np.random.default_rng(seed)
    h, w = body.shape
    soft = blur(img * body[..., None], wide * .45) / np.maximum(blur(body, wide * .45), 1e-3)[..., None]
    way = flow(img, body, wide * 1.1)
    ys, xs = np.nonzero(body > .5)
    count = int(len(ys) / (wide * long * .8) * cover)
    pick = rng.permutation(len(ys))[:count]
    out, laid = soft.copy(), np.ones(body.shape, F32)
    over = 2
    order = pick[np.argsort(rng.random(len(pick)))]
    for i in order:
        y, x = int(ys[i]), int(xs[i])
        a = way[y, x] + rng.normal(0, .16)
        color = soft[y, x]
        dx, dy = math.cos(a), math.sin(a)
        reach = []
        for side in (-1, 1):  # 色が変わるまで、筆を伸ばす
            k, far = 0, long * rng.uniform(.35, .62)
            while k < far:
                u, v = int(x + side * dx * k), int(y + side * dy * k)
                if not (0 <= u < w and 0 <= v < h) or body[v, u] < .5 or np.abs(soft[v, u] - color).max() > keep * 1.8:
                    break
                k += 1.5
            reach.append(k)
        if sum(reach) < wide * .5:
            continue
        cx, cy = x + dx * (reach[1] - reach[0]) / 2, y + dy * (reach[1] - reach[0]) / 2
        half = (reach[0] + reach[1]) / 2 + wide * .30
        n = int(half + wide) + 3
        x0, y0 = int(cx) - n, int(cy) - n
        pts = []
        bend = rng.normal(0, .10)
        for s in np.linspace(-1, 1, 11):
            t = wide * .5 * (1 - abs(s) ** 3.2) ** .6 * (1 - .14 * s)
            pts.append((s * half, t + bend * half * (1 - s * s) * .5))
        for s in np.linspace(1, -1, 11):
            t = wide * .5 * (1 - abs(s) ** 3.2) ** .6 * (1 - .14 * s)
            pts.append((s * half, -t + bend * half * (1 - s * s) * .5))
        pts = np.array(pts) @ np.array([[dx, dy], [-dy, dx]]) + (cx - x0, cy - y0)
        tile = np.zeros((2 * n * over, 2 * n * over), np.uint8)
        cv2.fillPoly(tile, [np.round(pts * over).astype(np.int32)], 255, cv2.LINE_AA)
        tile = cv2.resize(tile, (2 * n, 2 * n), interpolation=cv2.INTER_AREA).astype(F32) / 255
        a0, b0, a1, b1 = max(0, x0), max(0, y0), min(w, x0 + 2 * n), min(h, y0 + 2 * n)
        t = tile[b0 - y0:b1 - y0, a0 - x0:a1 - x0, None] * .82
        tone = color * (1 + rng.normal(0, .035)) + rng.normal(0, .006, 3)
        out[b0:b1, a0:a1] = out[b0:b1, a0:a1] * (1 - t) + tone * t
    return out.astype(F32)


# ─── 芝 ───
def lawn(body, falls, fine, seed):
    """足もとの手前に生えている芝。体をさえぎる葉の形と、その葉にかかっている影（影ごとに1枚）を返す

    葉は、体のふちではなく地面に生やす。根もとが影の中にある葉は暗く、影の外にある葉は、本物の芝の明るさのまま見せる。
    根もとが足に隠れる葉は、足のうしろに生えている葉なので、足にはかぶせない（かぶせると、足先だけが離れて見える）。
    """
    rng = np.random.default_rng(seed)
    h, w = body.shape
    solid = cv2.dilate((body > .4).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    cols = np.nonzero((body[int(ANCHOR[1] * fine):] > .5).any(0))[0]
    foot = ANCHOR[1] + .345 * UNIT * SLOPE  # 手前の足が立つ所
    # 地面についている足の、いちばん下のふち（足のない所は 0）
    low = np.where(solid.any(0), h - 1 - np.argmax(solid[::-1], axis=0), 0) / fine
    low = np.where(low > foot - 16, low, 0)
    roots = []
    clump = grain((1, w), 9 * fine, seed + 1)[0]  # 株ごとに、生えぐあいが違う

    def grow(x, y, tall, wide, lean):
        i, j = int(np.clip(y * fine, 0, h - 1)), int(np.clip(x * fine, 0, w - 1))
        if not solid[i, j] and y > low[j]:
            roots.append((x, y, tall, wide, lean))

    for x in np.arange(cols[0] / fine - 30, cols[-1] / fine + 30, 1.25):
        dense = clump[int(np.clip(x * fine, 0, w - 1))]
        if rng.random() > .60 + .30 * dense:
            continue
        y = foot + 32 * rng.beta(1.5, 1.7) - 12
        tall = (rng.uniform(9, 20) if rng.random() < .78 - .10 * dense else rng.uniform(24, 44)) * (1 + (y - foot) / 90)
        grow(x + rng.uniform(-2, 2), y, tall, rng.uniform(6.5, 11.0), rng.normal(0, .55) * tall)
    # 影の手前のふちの葉。まっすぐな影のふちを、葉の形にくずす
    for x in np.arange(cols[0] / fine - 140, cols[-1] / fine + 20, 1.7):
        tall = rng.uniform(8, 19)
        grow(x, foot + rng.uniform(16, 29), tall, rng.uniform(5.5, 9.0), rng.normal(0, .5) * tall)
    # 足のすぐ手前の葉。足先を半分ほど隠して、芝の中に立たせる
    for x in np.arange(cols[0] / fine - 6, cols[-1] / fine + 6, 1.5):
        edge = low[int(np.clip(x * fine, 0, w - 1))]
        if edge and rng.random() < .62:
            tall = rng.uniform(9, 17) if rng.random() < .72 else rng.uniform(18, 30)
            grow(x + rng.uniform(-2, 2), edge + rng.uniform(1, 8), tall, rng.uniform(5.0, 8.5), rng.normal(0, .5) * tall)
    # 長い葉を、まばらに。庭の絵の芝と同じ、先がしなった細い葉（甲羅のふちに、少しかかる）
    x = cols[0] / fine + rng.uniform(5, 40)
    while x < cols[-1] / fine - 10:
        y, tall = foot + rng.uniform(0, 16), rng.uniform(46, 74)
        grow(x, y, tall, rng.uniform(6.0, 8.5), rng.choice((-1, 1)) * rng.uniform(.45, .95) * tall)
        x += rng.uniform(38, 105)
    roots.sort(key=lambda r: r[1])
    cover, shades = np.zeros((h, w), F32), [np.zeros((h, w), F32) for _ in falls]
    over = 2
    for x, y, tall, wide, lean in roots:
        x0, x1 = int((x - abs(lean) - wide) * fine), int((x + abs(lean) + wide) * fine) + 2
        y0, y1 = int((y - tall - 1) * fine), int((y + 2) * fine)
        if x0 < 0 or x1 >= w or y0 < 0 or y1 >= h:
            continue
        left, right = [], []
        for i in range(10):
            t = i / 9
            half = wide * .5 * (1 - t ** 1.5) * (.72 + .28 * min(1, t * 4)) + .25
            cx, cy = (x + lean * t ** 1.7) * fine - x0, (y - tall * (t - .16 * (tall > 45) * t ** 3)) * fine - y0
            left.append((cx - half * fine, cy))
            right.append((cx + half * fine, cy))
        tile = np.zeros(((y1 - y0) * over, (x1 - x0) * over), np.uint8)
        cv2.fillPoly(tile, [np.round(np.array(left + right[::-1]) * over).astype(np.int32)], 255, cv2.LINE_AA)
        t = cv2.resize(tile, (x1 - x0, y1 - y0), interpolation=cv2.INTER_AREA).astype(F32) / 255
        here = np.s_[y0:y1, x0:x1]
        up = np.linspace(1, 0, y1 - y0, dtype=F32)[:, None]  # 葉先ほど、影から出て明るい
        for m, fall in zip(shades, falls):
            value = float(fall[min(h - 1, int(y * fine)), min(w - 1, int(x * fine))])
            m[here] = m[here] * (1 - t) + value * (1 - .35 * up) * t
        cover[here] = 1 - (1 - cover[here]) * (1 - t)
    return cover, shades


def turf(fall, fine, seed, low, high):
    """影のふちを、芝の葉のタッチで塗りなおす（まっすぐな切り口にしない）"""
    rng = np.random.default_rng(seed)
    h, w = fall.shape
    out = blur(fall, 1.6 * fine)
    ys, xs = np.nonzero(cv2.dilate((out > .03).astype(np.uint8), np.ones((9, 9), np.uint8)))
    n = int(len(ys) / (fine * fine) / 26)
    pick = rng.integers(0, len(ys), n)
    pick = pick[np.argsort(ys[pick])]  # 奥の葉から手前の葉へ
    for i in pick:
        x, y = xs[i], ys[i]
        tall, wide = rng.uniform(low, high) * fine, rng.uniform(4, 7.5) * fine
        lean = rng.normal(0, .45) * tall
        value = float(out[min(h - 1, y), x])
        x0, y0 = int(x - abs(lean) - wide), int(y - tall - 2)
        x1, y1 = int(x + abs(lean) + wide) + 1, int(y + 3)
        a0, b0, a1, b1 = max(0, x0), max(0, y0), min(w, x1), min(h, y1)
        if a1 - a0 < 3 or b1 - b0 < 3:
            continue
        left, right = [], []
        for j in range(8):
            t = j / 7
            half = wide * .5 * (1 - t ** 1.6) + .3
            cx, cy = x + lean * t ** 1.7 - a0, y - tall * t - b0
            left.append((cx - half, cy))
            right.append((cx + half, cy))
        tile = np.zeros((b1 - b0, a1 - a0), np.uint8)
        cv2.fillPoly(tile, [np.round(np.array(left + right[::-1])).astype(np.int32)], 255, cv2.LINE_AA)
        t = tile.astype(F32) / 255 * .55
        out[b0:b1, a0:a1] = out[b0:b1, a0:a1] * (1 - t) + value * t
    return blur(out, .8 * fine)


# ─── 仕上げ ───
def tone(c, dark, mid, light, rich, share, knots=(.08, .38, .78)):
    """明るさごとの色あい。庭の絵の石・葉の、暗い所・中間・明るい所の色に寄せる"""
    low, half, high = knots
    y = (c @ LUM)[..., None]
    grey = c / np.maximum(y, 1e-3)
    pull = np.where(y < half, dark + (mid - dark) * ease(y, low, half), mid + (light - mid) * ease(y, half, high))
    share = share + (.40 - share) * ease(y, half, high)  # 明るい面ほど、光の色に染まる
    out = y * (grey * (1 - share) + pull * share)
    y = (out @ LUM)[..., None]
    out = y + (out - y) * rich
    return np.where(out > .80, .80 + .19 * np.tanh((out - .80) / .19), out)


def paint(c, body, seed, fine):
    fat = strokes(c, body, 8.5 * fine, 26 * fine, seed, 2.4, .050)
    thin = strokes(c, body, 4.6 * fine, 15 * fine, seed + 1, 2.2, .040)
    flat = dab(c, 4.2 * fine)
    out = fat * .30 + thin * .34 + flat * .36
    # 目・口・うろこの境目のような、細くて暗い線は、筆で消さない
    line = np.clip((blur(c @ LUM, 5 * fine) - c @ LUM) * 5.0, 0, 1)[..., None]
    out = out * (1 - .55 * line) + flat * .55 * line
    return out


def finish(source, folder, side, k):
    z = np.load(source)
    fine = float(z['fine'])
    seed = 100 * (side == 'left') + 10 * k
    body = np.clip(z['sky'][..., 3], 0, 1).astype(F32)
    bare = lambda p: p[..., :3] / np.maximum(body, 1e-3)[..., None] * (body > .002)[..., None]
    sky, sun = bare(z['sky']), bare(z['sun'])
    eye = z['eye'][0] * fine
    facing = bare(z['normal']) * 2 - 1  # 面の向き（x が右、y が奥、z が上）
    facing /= np.maximum(np.linalg.norm(facing, axis=2, keepdims=True), 1e-3)
    upward, sunward = facing[..., 2], facing @ SUNWARD

    # ── 光をまぜる。日かげは空の光だけ、日なたは夕日がまさる
    shade = encode(np.power(np.maximum(sky, 0), 1.22) * 1.02 * np.array([1.00, 1.00, .98]))  # 1.22乗：くぼみを、絵の岩と同じくらい深く
    lit = encode(sky * .34 * np.array([.92, .98, 1.10]) + sun * 2.30)
    shade = tone(shade, np.array([1.02, 1.04, .52]), np.array([1.03, 1.05, .62]), np.array([1.03, 1.05, .80]), 1.26, .26, (.08, .34, .62))
    lit = tone(lit, np.array([1.02, 1.04, .46]), np.array([1.10, 1.04, .46]), np.array([1.12, 1.00, .56]), 1.10, .24)

    # ── 筆のタッチ。りんかくの外まで色を伸ばしてから塗る（ふちに、にじみや光の輪を出さない）
    out = {}
    for name, c in (('shade', shade), ('sun', lit)):
        wide = c * body[..., None]
        reach = body.copy()
        fill = c.copy()
        for s in (1.5, 3, 6, 12, 24):
            soft = blur(wide, s * fine) / np.maximum(blur(reach, s * fine), 1e-4)[..., None]
            hole = ease(body, .25, .9)[..., None]
            fill = np.where((blur(reach, s * fine) > .02)[..., None] & (hole < 1) & (fill.sum(2, keepdims=True) == 0) | ((body[..., None] < .5) & (s == 1.5)), soft, fill)
        out[name] = paint(fill.astype(F32), body, seed + (5 if name == 'sun' else 0), fine)

    # ── りんかく：庭の絵の石と同じように、かげの側は少し暗く締め、日なたの側は夕日で細く光らせる
    wob = grain(body.shape, 5 * fine, seed + 3)
    inner = np.clip((1 - blur(body, 1.7 * fine)) * 2.0, 0, 1) * body
    gx, gy = cv2.Sobel(blur(body, 2.2 * fine), cv2.CV_32F, 1, 0), cv2.Sobel(blur(body, 2.2 * fine), cv2.CV_32F, 0, 1)
    size = np.maximum(np.hypot(gx, gy), 1e-6)
    face = (-gx * .80 + gy * .60) / size  # 1：右上を向いたふち
    core = inner * ease(-face, -.55, .6)
    out['shade'] *= 1 - (.36 * core * (1 + .2 * wob))[..., None] * np.array([.90, .92, 1.0])
    out['sun'] *= 1 - (.36 * core * (1 + .2 * wob))[..., None] * np.array([.85, .92, 1.0])
    # 日の当たる側のふちに、絵の具をひと筆。庭の岩の、上のふちの金色と同じ（ところどころ、かすれる）
    band = np.clip((1 - blur(body, 3.4 * fine)) * 2.0, 0, 1) * body * ease(face, .05, .75)
    dry = np.clip(.78 + .34 * grain(body.shape, 9 * fine, seed + 4, 1.8), 0, 1)
    glow = (band * dry * ease(sunward, -.1, .45))[..., None]
    out['sun'] = out['sun'] * (1 - glow * .74) + np.array([1.0, .87, .52]) * glow * .74
    out['shade'] = out['shade'] * (1 - glow * .24) + np.array([.80, .77, .70]) * glow * .24
    # 空を向いた面には、ひんやりした空の色が、うすく乗る（日かげの石の上の面が、藤色がかった灰色なのと同じ）
    cool = (blur(ease(upward, .50, .97) * body, 1.5 * fine) * np.clip(.80 + .25 * wob, 0, 1))[..., None] * body[..., None]
    out['shade'] = out['shade'] * (1 - cool * .12) + np.array([.57, .61, .60]) * cool * .12

    # ── 庭の絵は、画面の大きさに引き伸ばされて、少しやわらかい。それに合わせて、細かすぎる筆あとをならす（目だけは残す）
    yy, xx = np.mgrid[0:body.shape[0], 0:body.shape[1]].astype(F32)
    keep = np.exp(-((np.hypot(xx - eye[0], yy - eye[1]) / (13 * fine)) ** 4))[..., None]
    veil = np.maximum(blur(body, SOFT * fine), 1e-3)[..., None]
    for name, c in out.items():
        out[name] = c * keep + blur(c * body[..., None], SOFT * fine) / veil * (1 - keep)

    # ── 目：黒い瞳に、空の光をひとつ。小さく表示しても、生きて見える
    r = .0245 * 1.20 * UNIT * fine
    for name, power, tint in (('shade', .80, (.86, .92, .96)), ('sun', .95, (1.0, .97, .86))):
        spot = np.exp(-(((xx - eye[0] - r * .20) / (r * .21)) ** 2 + ((yy - eye[1] + r * .30) / (r * .20)) ** 2) ** 1.6) * power
        out[name] = out[name] * (1 - spot[..., None]) + np.array(tint) * spot[..., None]

    # ── 影：日かげでは、体の下の、やわらかい暗がり。日なたでは、左へ伸びる夕日の影
    under, cast = (cv2.resize(np.clip(1 - z['fall_' + name], 0, 1).astype(F32), body.shape[::-1], interpolation=cv2.INTER_LINEAR) for name in ('sky', 'sun'))
    # 絵の四角いふちに、うっすらでも暗さが残ると、芝の上に四角い線が見える。ふちの手前で、きれいに消す
    fade = np.minimum(ease(np.minimum(xx, body.shape[1] - 1 - xx) / fine, 0, 60), ease(np.minimum(yy, body.shape[0] - 1 - yy) / fine, 0, 34))
    under = turf(np.clip((under - .06) * 1.30, 0, 1) ** 1.25 * fade, fine, seed + 8, 8, 20) * .80
    # 夕日の来る側（右）には、暗がりをあまり広げない。日なたでは、そこは光の当たっている芝
    lee = (585 if side == 'right' else 645)
    under *= 1 - .62 * ease(xx / fine, lee - 35, lee + 30)
    # しっぽのような細いものの影は、芝の葉にまぎれて見えない（残すと、しみのように見える）
    r = int(9 * fine)
    cast = np.minimum(cast, blur(cv2.morphologyEx(cast, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))), 1.5 * fine))
    cast = turf(ease(cast, .20, .95) * fade, fine, seed + 9, 12, 30) * .64
    under, cast = (np.where(v < .006, 0, v) for v in (under, cast))

    # ── 足もと：手前の芝の葉の形に、体をぬく（ぬいた所から、本物の芝がのぞく）
    grass, (dim, dark) = lawn(body, (under, cast), fine, seed + 7)
    soft_edge = blur(body, .9 * fine)
    grass, dim, dark = (blur(v, 1.0 * fine) for v in (grass, dim, dark))  # 葉のふちは、絵の芝と同じくらい、やわらかく
    alpha = np.clip((soft_edge - .5 + .06 * wob * (soft_edge > .02)) * 1.9 + .5, 0, 1) * (1 - grass)
    # 葉に切りはなされて、ぽつんと浮いた小さな点（つめの先など）は消す
    count, isle, stats, _ = cv2.connectedComponentsWithStats((alpha > .02).astype(np.uint8), connectivity=8)
    alpha[np.isin(isle, [i for i in range(1, count) if stats[i, cv2.CC_STAT_AREA] < 40 * fine * fine])] = 0
    out['shade'] = lay(out['shade'], alpha, under * (1 - grass) + dim, (.055, .105, .030))
    out['sun'] = lay(out['sun'], alpha, cast * (1 - grass) + dark, (.095, .235, .080))

    for name, im in out.items():
        im = shrink(im, fine)
        cv2.imwrite(f'{folder}/{side}-{k}-{name}.png', (np.clip(im[..., [2, 1, 0, 3]], 0, 1) * 255 + .5).astype(np.uint8))


def lay(color, alpha, dark, ink):
    """影の上に体を重ねて、1枚の透明な絵にする"""
    a = alpha + (1 - alpha) * dark
    rgb = (color * alpha[..., None] + np.array(ink) * (dark * (1 - alpha))[..., None]) / np.maximum(a, 1e-4)[..., None]
    return np.dstack([rgb, a]).astype(F32)


def shrink(im, fine):
    pre = im.copy()
    pre[..., :3] *= pre[..., 3:]
    pre = cv2.resize(pre, (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA)
    pre[..., :3] /= np.maximum(pre[..., 3:], 1e-4)
    return pre


if __name__ == '__main__':
    source, folder, side, k = sys.argv[1:5]
    Path(folder).mkdir(parents=True, exist_ok=True)
    finish(source, folder, side, int(k))
    json.dump({'width': WIDTH, 'height': HEIGHT, 'anchor': ANCHOR, 'length': LENGTH, 'unit': UNIT}, open(Path(folder) / 'info.json', 'w'))
