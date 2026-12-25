"""シーン7「卵を受け取った」ときの、画面いっぱいの横長の絵を描く。

庭の学び舎の朝・卵を渡し終えたドラゴン・受け取った両手と卵を、光と花びらでひとつの絵にまとめる。
主役（ドラゴンの顔・卵・両手）は中央の縦長の範囲に収めてあるので、スマホの縦画面で左右を切り抜いても絵になる。

  python3 tools/egg-receive/paint.py [出力.webp] [確認用の絵.png]
"""
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'public/meguru'
W, H = 2880, 1620
CX = W / 2
EGG = dict(cx=CX, cy=1046, h=488)          # 卵（中心と高さ）
DRAGON = dict(w=1720, face=(CX + 44, 424)) # ドラゴン（幅と、顔の中心を置く場所。両手の肉球が中央の縦長の範囲に収まる位置）
FACE_AT = (0.545, 0.268)                   # 元の絵の中での、顔の中心
rng = np.random.default_rng(7)


def read(path):
    im = cv2.imread(str(ROOT / path), cv2.IMREAD_UNCHANGED).astype(np.float32) / 255
    return im


def blur(im, s):
    return cv2.GaussianBlur(im, (0, 0), s) if s > 0 else im


def screen(base, light):
    return 1 - (1 - base) * (1 - np.clip(light, 0, 1))


def over(base, rgb, a):
    a = a[..., None] if a.ndim == 2 else a
    return base * (1 - a) + rgb * a


def bgr(r, g, b):
    return np.array([b, g, r], np.float32) / 255


yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def radial(cx, cy, rx, ry, power=2.0):
    d = np.sqrt(((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2)
    return np.exp(-(d ** power) * 2.2)


def place(im, m):
    """透明つきの絵を、行列 m で画面に置く（透明のふちに色がにじまないよう、色に透明度を掛けてから動かす）"""
    pre = im.copy()
    pre[..., :3] *= im[..., 3:]
    out = cv2.warpAffine(pre, np.float32(m), (W, H), flags=cv2.INTER_CUBIC, borderValue=0)
    out = np.clip(out, 0, 1)
    a = out[..., 3]
    return np.where(a[..., None] > 1e-4, out[..., :3] / np.maximum(a[..., None], 1e-4), 0).clip(0, 1), a


# ───── 庭 ─────
def garden():
    g = read('assets/morning-garden.png')[..., :3]
    top = 372
    crop = g[top:top + 576]
    big = cv2.resize(crop, (W, H), interpolation=cv2.INTER_CUBIC)
    big = np.clip(big, 0, 1)
    # 奥行き：学び舎はうっすら、足もとの芝は強めにぼかして、手前の主役を浮かせる
    near = np.clip((yy - H * .55) / (H * .45), 0, 1)[..., None]
    soft = blur(big, 7) * (1 - near) + blur(big, 20) * near
    # 手前の左右に、ぼけた紫陽花の茂み
    for box, x, y, s, flip in (((0, 1240, 330, 1536), -170, 1010, 2.75, False), ((744, 1330, 1024, 1536), 2230, 1090, 2.7, False)):
        x0, y0, x1, y1 = box
        f = cv2.resize(g[y0:y1, x0:x1], None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC)
        fh, fw = f.shape[:2]
        fy, fx = np.mgrid[0:fh, 0:fw].astype(np.float32)
        side = fx / fw if x > W / 2 else 1 - fx / fw
        mask = np.clip((side - .12) / .5, 0, 1) * np.clip(fy / fh / .5, 0, 1)
        mask = blur((mask ** 1.1).astype(np.float32), 22)
        f = blur(np.clip(f, 0, 1), 9)
        X0, Y0 = max(x, 0), y
        X1, Y1 = min(x + fw, W), min(y + fh, H)
        sub = (slice(Y0 - y, Y1 - y), slice(X0 - x, X1 - x))
        soft[Y0:Y1, X0:X1] = over(soft[Y0:Y1, X0:X1], f[sub], mask[sub])
    return soft


def grade_garden(im):
    # 朝の金色の光を満たす。奥は明るくかすませて、下と左右は少し沈める
    lum = im.mean(2, keepdims=True)
    im = lum + (im - lum) * .92
    im = im ** .86 * np.array([.94, 1.0, 1.06], np.float32) + .02
    haze = radial(CX, 430, 1500, 900, 1.7)[..., None]
    im = over(im, np.broadcast_to(bgr(255, 238, 196), im.shape), haze * .58)
    edge = np.clip(np.abs(xx - CX) / CX, 0, 1) ** 2.4 * .20 + np.clip((yy - H * .6) / (H * .4), 0, 1) ** 1.6 * .14
    return im * (1 - edge[..., None] * np.array([.55, .8, 1.0], np.float32))


def rays():
    """木もれ日のように、奥から放射状にひろがる光"""
    ang = np.arctan2(yy - 300, xx - CX)
    acc = np.zeros((H, W), np.float32)
    for _ in range(26):
        a0, width, power = rng.uniform(-np.pi, np.pi), rng.uniform(.014, .055), rng.uniform(.3, 1)
        d = np.angle(np.exp(1j * (ang - a0))).astype(np.float32)
        acc += power * np.exp(-(d / width) ** 2)
    dist = np.hypot(xx - CX, yy - 300)
    acc *= np.clip(dist / 380, 0, 1) * np.exp(-(dist / 1500) ** 2)
    return blur(acc, 6)


# ───── ドラゴン ─────
def dragon():
    d = read('scene7/assets/dragon-after-egg.png')
    s = DRAGON['w'] / d.shape[1]
    fx, fy = FACE_AT[0] * d.shape[1], FACE_AT[1] * d.shape[0]
    return place(d, [[s, 0, DRAGON['face'][0] - fx * s], [0, s, DRAGON['face'][1] - fy * s]])


# ───── 両手 ─────
HAND_BOX = (420, 380, 1120, 1024)
HAND_EGG = np.float32([[0.3737, 0.0004, 619.0], [0.0002, 0.3718, 403.2]])  # 元の絵の中での、卵の位置


def hands():
    src = cv2.imread(str(ROOT / 'act4/assets/illustrations/03-receive.webp'))[..., :3]
    x0, y0, x1, y1 = HAND_BOX
    c = src[y0:y1, x0:x1].copy()
    h, w = c.shape[:2]
    q = lambda pts: np.int32([((x / 1.4545) + 440 - x0, (y / 1.4545) + 360 - y0) for x, y in pts])
    left = q([(75, 255), (110, 255), (150, 300), (190, 190), (240, 110), (280, 115), (330, 100), (352, 122), (300, 250), (270, 400), (330, 540), (460, 600), (450, 680), (400, 760), (330, 966), (30, 966), (90, 840), (165, 700), (100, 590), (78, 520), (85, 460), (65, 390), (80, 330)])
    right = q([(840, 255), (800, 255), (765, 280), (720, 180), (665, 110), (630, 120), (590, 100), (570, 130), (630, 220), (670, 350), (640, 480), (560, 590), (470, 600), (480, 690), (530, 780), (580, 966), (870, 966), (820, 840), (755, 700), (830, 590), (835, 460), (845, 390), (828, 320)])
    m = HAND_EGG.copy()
    m[:, 2] -= [x0, y0]
    egg_a = cv2.warpAffine(cv2.imread(str(ROOT / 'scene6/assets/egg.webp'), cv2.IMREAD_UNCHANGED)[..., 3], m, (w, h))
    mark = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    for poly in (left, right):
        cv2.fillPoly(mark, [poly], cv2.GC_PR_FGD)
    mark[egg_a > 128] = cv2.GC_FGD
    cv2.setRNGSeed(1)
    cv2.grabCut(c, mark, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
    cut = np.where((mark == 1) | (mark == 3), 255, 0).astype(np.uint8)
    _, lab, st, _ = cv2.connectedComponentsWithStats(cut)
    cut = np.where(lab == 1 + np.argmax(st[1:, 4]), 255, 0).astype(np.uint8)
    # 左の指先と卵のすき間に残る、紙の色の三角を外す
    cut[:int(150 / 1.4), int(338 / 1.4):int(420 / 1.4)][egg_a[:int(150 / 1.4), int(338 / 1.4):int(420 / 1.4)] < 128] = 0
    # ざらついた切り口をなめらかに：輪郭の線をならす（指先は少しだけ、腕は大きく）
    edge = max(cv2.findContours(cut, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0], key=len)[:, 0].astype(np.float32)
    def ease(sigma):
        k = cv2.getGaussianKernel(int(sigma * 6) | 1, sigma)[:, 0]
        r = len(k) // 2
        ring = np.vstack([edge[-r:], edge, edge[:r]])
        return np.stack([np.convolve(ring[:, i], k, 'valid') for i in (0, 1)], 1)
    arm = np.clip((edge[:, 1:] / h - .58) / .16, 0, 1) * (edge[:, 1:] < h - 3) * (np.abs(edge[:, 1:] - h) > 24)
    line_ = ease(3.2) * (1 - arm) + ease(15) * arm
    line_[edge[:, 1] >= h - 24, 1] = edge[edge[:, 1] >= h - 24, 1]
    a = np.zeros((h * 4, w * 4), np.uint8)
    cv2.fillPoly(a, [np.int32(line_ * 4)], 255, cv2.LINE_AA)
    a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
    a = np.clip((blur(a, 1.0) - .42) / .5, 0, 1)
    # 切り口をならして少し広がったところには、内側の色をのばして入れる
    inside = cv2.erode(cut, np.ones((7, 7), np.uint8))
    c = cv2.inpaint(c, np.where((a > 0) & (inside == 0), 255, 0).astype(np.uint8), 4, cv2.INPAINT_TELEA)

    # 鉛筆の目をならして、明るさだけを取り出し、朝の光の肌の色に塗り直す
    lum = cv2.cvtColor(c, cv2.COLOR_BGR2GRAY)
    smooth = lum
    for _ in range(4):
        smooth = cv2.bilateralFilter(smooth, 9, 26, 5)
    line = np.clip((smooth.astype(np.float32) - blur(lum.astype(np.float32), 1.1)) / 255, 0, 1)
    L = smooth.astype(np.float32) / 255
    gy = np.mgrid[0:h, 0:w][0].astype(np.float32) / h
    calm = np.clip((gy - .60) / .14, 0, 1)                # 腕のすじは、やわらかくならす
    L = L * (1 - calm) + cv2.bilateralFilter(L, 0, .22, 9) * calm
    line = line * (1 - calm)
    L -= np.clip((gy - .66) / .34, 0, 1) * .16          # 腕の下のほうは、紙に溶けて白くなっているぶんを戻す
    stops = np.float32([.20, .38, .52, .64, .76, .90])
    tones = np.float32([[112, 54, 48], [176, 98, 80], [224, 150, 120], [246, 190, 158], [255, 218, 190], [255, 242, 222]]) / 255
    rgb = np.stack([np.interp(L, stops, tones[:, i]) for i in range(3)], -1).astype(np.float32)
    rgb -= line[..., None] * np.float32([.5, .75, .8])
    return np.dstack([np.clip(rgb, 0, 1)[..., ::-1], a]).astype(np.float32), m


def star(canvas, x, y, r, power, tint):
    """きらめき（十字の光）"""
    R = int(r * 4)
    X0, X1, Y0, Y1 = max(0, int(x) - R), min(W, int(x) + R), max(0, int(y) - R), min(H, int(y) + R)
    if X1 <= X0 or Y1 <= Y0:
        return
    dy, dx = yy[Y0:Y1, X0:X1] - y, xx[Y0:Y1, X0:X1] - x
    g = np.exp(-(dx / (r * 1.5)) ** 2) * np.exp(-(dy / (r * .1)) ** 2) + np.exp(-(dy / (r * 1.5)) ** 2) * np.exp(-(dx / (r * .1)) ** 2)
    g += .55 * np.exp(-((dx ** 2 + dy ** 2) / (r * .42) ** 2))
    canvas[Y0:Y1, X0:X1] += (g * power)[..., None] * tint


def petal(size, tilt, turn, tone):
    n = int(size * 3)
    v, u = np.mgrid[0:n, 0:n].astype(np.float32)
    u, v = (u - n / 2) / size, (v - n / 2) / size
    c, s = np.cos(turn), np.sin(turn)
    p, q = (u * c + v * s), (-u * s + v * c) / tilt
    t = np.clip((p + 1) / 2, 0, 1)
    half = .62 * np.sin(np.pi * t ** .8) ** .8
    notch = np.where(p > .72, np.abs(q) * 1.1 - .02, 1)
    a = np.clip((half - np.abs(q)) * size / 1.6, 0, 1) * ((p > -1) & (p < 1)) * np.clip((notch - (p - .72)) * size / 2 + 1, 0, 1)
    shade = (.80 + .26 * t - .16 * np.abs(q) + .10 * np.clip(q, -1, 1))[..., None]
    return np.clip(tone * shade, 0, 1).astype(np.float32), a.astype(np.float32)


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'scene7/assets/egg-receive-garden.webp'
    gold, warm = bgr(255, 226, 150), bgr(255, 243, 214)
    im = grade_garden(garden())
    im = screen(im, rays()[..., None] * bgr(255, 232, 176) * .52)
    im = screen(im, radial(CX, 430, 980, 700, 1.6)[..., None] * warm * .74)

    # ドラゴン。背中からの光でふちが金色に光り、下からは卵の虹色が照り返す
    d, da = dragon()
    im = screen(im, blur(da, 46)[..., None] * bgr(255, 240, 200) * .46)
    inner = np.clip(da - blur(da, 9), 0, 1)
    up = radial(EGG['cx'], EGG['cy'] - 40, 640, 520, 2.0)[..., None]
    d = d * (1 - np.clip((yy - 560) / 900, 0, 1)[..., None] * np.float32([.06, .12, .14]))
    d = screen(d, inner[..., None] * bgr(255, 228, 160) * .9)
    d = screen(d, up * bgr(255, 214, 190) * .26)
    im = over(im, d, da)

    # 卵のうしろの光
    im = screen(im, radial(EGG['cx'], EGG['cy'], 440, 480, 1.8)[..., None] * bgr(255, 240, 190) * .74)
    halo = np.exp(-((np.hypot((xx - EGG['cx']) / 1.0, (yy - EGG['cy']) / 1.12) - 338) / 42) ** 2)
    hue = (np.arctan2(yy - EGG['cy'], xx - EGG['cx']) / (2 * np.pi) + .62) % 1
    rainbow = cv2.cvtColor(np.dstack([hue * 360, np.full_like(hue, .42), np.ones_like(hue)]).astype(np.float32), cv2.COLOR_HSV2BGR)
    im = screen(im, halo[..., None] * rainbow * .34)

    # 両手と卵
    hand, m = hands()
    egg = read('scene6/assets/egg.webp')
    s = EGG['h'] / egg.shape[0]
    E = np.float32([[s, 0, EGG['cx'] - egg.shape[1] * s / 2], [0, s, EGG['cy'] - EGG['h'] / 2]])
    full = lambda A: np.vstack([A, [0, 0, 1]])
    T = (full(E) @ np.linalg.inv(full(m)))[:2]
    hc, ha = place(hand, T)
    ec, ea = place(egg, E)
    contact = blur(ea, 20) * (1 - ea)
    hc = hc * (1 - contact[..., None] * np.float32([.52, .42, .26]))                     # 卵のかげ
    hc = screen(hc, (np.clip(ha - blur(ha, 8), 0, 1) * np.clip(1.15 - yy / H, 0, 1))[..., None] * bgr(255, 222, 160) * 1.1)
    near_egg = radial(EGG['cx'], EGG['cy'] - 60, 370, 370, 2.2)[..., None]
    hc = screen(hc, near_egg * rainbow * .13)
    rim = np.clip(ha - blur(ha, 2.2), 0, 1) * 1.7
    hc = over(hc, np.broadcast_to(bgr(158, 84, 66), hc.shape), np.clip(rim, 0, 1) * .62)
    hc = hc * (1 - np.clip((yy - H * .8) / (H * .2), 0, 1)[..., None] * np.float32([.20, .16, .09]))
    im = over(im, im * .72, blur(ha, 22) * (1 - ha) * .55)
    im = over(im, hc, ha)
    im = over(im, ec, ea)
    im = screen(im, (blur(ea, 26) * .30)[..., None] * bgr(255, 238, 200) * .55)

    # ドラゴンの手から卵へ流れる、光のリボン
    light = np.zeros((H, W, 3), np.float32)
    for side, phase in ((-1, 0.0), (1, .5)):
        t = np.linspace(0, 1, 900)
        x = CX + side * (300 + 170 * np.sin(np.pi * t ** .8) - 150 * t)
        y = 640 + 560 * t + 26 * np.sin(5 * t + phase * 6)
        strand = np.zeros((H, W), np.float32)
        pts = np.int32(np.stack([x, y], 1) * 8)
        for i in range(0, len(pts) - 1):
            cv2.line(strand, tuple(map(int, pts[i])), tuple(map(int, pts[i + 1])), float(np.sin(np.pi * t[i]) ** 1.2), 5, cv2.LINE_AA, 3)
        light += (blur(strand, 2.4) * 1.3 + blur(strand, 14) * 2.6)[..., None] * gold * .6
        for _ in range(46):
            i = rng.integers(20, 880)
            star(light, x[i] + rng.normal(0, 26), y[i] + rng.normal(0, 22), rng.uniform(4, 15), rng.uniform(.4, 1), warm)

    # 光の粒（奥はやわらかい玉、手前はきらめき）
    dots = np.zeros((H, W, 3), np.float32)
    tints = [bgr(255, 236, 180), bgr(255, 214, 226), bgr(206, 232, 255), bgr(226, 214, 255), bgr(255, 250, 232)]
    for _ in range(84):
        x, y, r = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(8, 34)
        cv2.circle(dots, (int(x), int(y)), int(r), (tints[rng.integers(5)] * rng.uniform(.10, .30)).tolist(), -1, cv2.LINE_AA)
    clear = 1 - np.clip(da * .8 + ha + ea, 0, 1)
    light += blur(dots, 3) * (.25 + .75 * clear[..., None])
    for _ in range(70):
        star(light, rng.uniform(0, W), rng.uniform(0, H * .92), rng.uniform(4, 16), rng.uniform(.25, .85), tints[rng.integers(5)])
    im = screen(im, light)

    # 花びら（顔と卵にはかからないように）
    keep = np.clip(blur((np.hypot((xx - DRAGON['face'][0]) / 300, (yy - DRAGON['face'][1]) / 280) < 1).astype(np.float32) + (ea > .5), 12), 0, 1)
    tones = [bgr(255, 190, 206), bgr(255, 208, 214), bgr(250, 176, 200), bgr(206, 200, 250), bgr(255, 226, 214)]
    placed = 0
    while placed < 46:
        x, y = rng.uniform(-20, W + 20), rng.uniform(-20, H + 20)
        if keep[int(np.clip(y, 0, H - 1)), int(np.clip(x, 0, W - 1))] > .02:
            continue
        depth = rng.random()
        size = 13 + 15 * depth + (26 if depth > .93 else 0)
        p, a = petal(size, rng.uniform(.45, .95), rng.uniform(0, 2 * np.pi), tones[rng.integers(5)])
        soft = 0 if .25 < depth < .93 else (2.2 if depth <= .25 else 7)
        if soft:
            a = blur(a, soft)
        n = p.shape[0]
        X, Y = int(x - n / 2), int(y - n / 2)
        x0, y0, x1, y1 = max(X, 0), max(Y, 0), min(X + n, W), min(Y + n, H)
        if x1 <= x0 or y1 <= y0:
            continue
        sub = (slice(y0 - Y, y1 - Y), slice(x0 - X, x1 - X))
        im[y0:y1, x0:x1] = over(im[y0:y1, x0:x1], p[sub], a[sub] * (.92 if depth > .25 else .7))
        placed += 1

    # 全体の仕上げ：明るいところをにじませ、色を少し持ち上げる
    bloom = blur(np.clip(im - .74, 0, 1), 26)
    im = screen(im, bloom * .8)
    lum = im.mean(2, keepdims=True)
    im = np.clip(lum + (im - lum) * 1.07, 0, 1)
    im = np.clip(im + rng.normal(0, .006, (H, W, 1)).astype(np.float32), 0, 1)
    img = (im * 255 + .5).astype(np.uint8)
    cv2.imwrite(str(out), img, [cv2.IMWRITE_WEBP_QUALITY, 88])
    if len(sys.argv) > 2:
        small = cv2.resize(img, (1440, 810), interpolation=cv2.INTER_AREA)
        cw = round(H * 390 / 844)
        tall = cv2.resize(img[:, int(CX - cw / 2):int(CX + cw / 2)], (round(810 * 390 / 844), 810), interpolation=cv2.INTER_AREA)
        cv2.imwrite(sys.argv[2], np.hstack([small, np.full((810, 12, 3), 255, np.uint8), tall]))
    print(out, out.stat().st_size // 1024, 'KB')


main()
