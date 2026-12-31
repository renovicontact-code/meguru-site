"""庭を横切る亀の形。長さの単位は「甲羅の長さ＝1」。x が前、y が左、z が上、芝生が z=0。

池にいる亀（イシガメの仲間）の骨組みどおりに作る：
  ・甲羅のうろこは、まん中に5枚、左右に4枚ずつ、ふちに25枚
  ・歩く順は「左前 → 右後ろ → 右前 → 左後ろ」。1本ずつ動かし、いつも3本の足が芝生についている
"""
import math
import os

import numpy as np

from form import F32, ball, carve, ease, egg, join, mix, noise, normals, path, ring, skin, stick, turn, unit, vec, weave

FINE = 0.0032 * float(os.environ.get('ROUGH', 1))  # 頭・足の網の目の細かさ（できあがりの絵の1ピクセルくらい）


def srgb(code):
    c = np.array([int(code.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(F32)


def tint(a, b, t):
    return a + (b - a) * np.clip(t, 0, 1)[..., None]


C = {name: srgb(code) for name, code in {
    'seam': '#20230f', 'deep': '#36481f', 'green': '#54792f', 'moss': '#768f38', 'gold': '#c6a148', 'worn': '#d8c48a', 'earth': '#6d5a32',
    'skin': '#69703c', 'dark': '#424a26', 'pale': '#c0b270', 'line': '#eadb90', 'belly': '#c8a552', 'blot': '#4a3b1f',
    'claw': '#c4b083', 'iris': '#c99a36', 'pupil': '#0d0c08', 'mouth': '#26230f',
}.items()}


# ─── 甲羅 ───
def spline(points, n=400):
    """点をなめらかにつないだ線（横から見た甲羅の形）"""
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        t = np.linspace(0, 1, n // (len(p) - 3), endpoint=i == len(p) - 3)[:, None]
        a, b, c, d = p[i - 1:i + 3]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    out = np.vstack(out)
    return np.maximum.accumulate(out[:, 0]), out[:, 1]


DOME = 0.300  # ふちから、いちばん高い所まで
RIM = 0.160   # 芝生から、甲羅のふちまで
SIDE = spline([(0, 1), (.20, .975), (.40, .895), (.58, .765), (.73, .600), (.84, .415), (.91, .245), (.96, .115), (1, 0)])
FRONT = spline([(0, 1), (.20, .965), (.40, .865), (.58, .715), (.73, .555), (.84, .420), (.92, .318), (.97, .262), (1, .235)])
REAR = spline([(0, 1), (.20, .985), (.40, .925), (.58, .800), (.73, .620), (.84, .425), (.92, .275), (.97, .185), (1, .130)])


def outline(phi):
    """上から見た甲羅のりんかく（中心からの長さ）"""
    c, s = np.cos(phi), np.sin(phi)
    wide = 0.388 * (1 - 0.055 * c)
    r = (np.abs(c / 0.5) ** 2.25 + np.abs(s / wide) ** 2.25) ** (-1 / 2.25)
    off = (phi + math.pi) % math.tau - math.pi
    r = r * (1 - 0.030 * np.exp(-(off / 0.17) ** 2))  # 首の上は、少しへこむ
    back = (phi % math.tau) - math.pi
    return r * (1 - 0.018 * np.exp(-(back / 0.05) ** 2))


def height(rho, phi):
    c = np.cos(phi)
    front, rear = ease(c, 0.25, 0.95), ease(-c, 0.25, 0.95)
    h = np.interp(rho, *SIDE) * (1 - front - rear) + np.interp(rho, *FRONT) * front + np.interp(rho, *REAR) * rear
    return h * DOME


def shell_point(x, y):
    """上から見た位置（x, y）の、甲羅の上の点"""
    phi, k = np.arctan2(y, x), np.hypot(x, y)
    rho = k / outline(phi)
    return np.stack([x - 0.03 * (1 - rho ** 2), y, RIM + height(rho, phi)], -1).astype(F32)


ZIG = [(.402, .150), (.262, .116), (.165, .174), (.068, .116), (-.028, .182), (-.122, .114), (-.205, .167), (-.285, .094), (-.392, .172)]  # 背中のうろこの、横のぎざぎざ
BORDER = lambda phi: 0.872 - 0.022 * np.cos(phi) ** 2  # ふちのうろこの内がわ
CROSS = [((.165, .174), .185), ((-.028, .182), -.030), ((-.205, .167), -.238)]  # 横のうろこの境目（始まり、行き着く x）


def on_border(x):
    """ふちのうろこの内がわの線の上で、x がこの値になる向き"""
    phi = np.linspace(0, math.pi, 4000)
    return float(np.interp(-x, -(BORDER(phi) * outline(phi) * np.cos(phi)), phi))


def rim_marks():
    """ふちのうろこの境目の向き（首の上の小さな1枚と、左右に12枚ずつ）"""
    phi = np.linspace(0, math.pi, 6000)
    r = outline(phi)
    xy = np.stack([r * np.cos(phi), r * np.sin(phi)], -1)
    road = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(xy, axis=0), axis=1))])
    first = 0.030
    share = np.cumsum([0, 1.22, 1.16, 1.10, 1.04, 1.06, 1.06, 1.04, 1.0, .94, .86, .80, .72])  # 横のうろこの境目が、ふちのうろこのまん中に来る（本物の亀と同じ）
    return np.interp(first + (road[-1] - first) * share / share[-1], road, phi)  # 13本：首の横から、しっぽの上まで


def seams():
    """うろこの境目の線（上から見た点の並び）"""
    lines = []
    for side in (1, -1):
        lines.append([(x, y * side) for x, y in ZIG])
        for (x, y), goal in CROSS:
            phi = on_border(goal)
            r = BORDER(phi) * outline(phi)
            end = (r * math.cos(phi), r * math.sin(phi))
            bow = ((x + end[0]) / 2 + 0.010, (y + end[1]) / 2)
            lines.append([(x, y * side), (bow[0], bow[1] * side), (end[0], end[1] * side)])
        for phi in rim_marks():
            inner, outer = BORDER(phi) * outline(phi), outline(phi)
            slant = phi + 0.018
            lines.append([(inner * math.cos(phi), side * inner * math.sin(phi)), (outer * math.cos(slant) * 1.0, side * outer * math.sin(slant))])
    for i in (1, 3, 5, 7):
        x, y = ZIG[i]
        lines.append([(x, y), (x + 0.013, y * 0.4), (x + 0.013, -y * 0.4), (x, -y)])
    phi = np.linspace(0, math.tau, 400)
    r = BORDER(phi) * outline(phi)
    lines.append(list(zip(r * np.cos(phi), r * np.sin(phi))))
    points = []
    for line in lines:
        line = np.array(line, float)
        for a, b in zip(line, line[1:]):
            n = max(2, int(np.linalg.norm(b - a) / 0.0008))
            points.append(a + (b - a) * np.linspace(0, 1, n)[:, None])
    p = np.vstack(points)
    # ほんの少しゆらす（定規で引いたような線にしない）
    p = p + 0.0045 * np.stack([noise(np.c_[p, p[:, :1] * 0], 11, 5, 2), noise(np.c_[p, p[:, :1] * 0], 11, 9, 2)], -1)
    return shell_point(p[:, 0], p[:, 1])


def nearest(points, targets, chunk=6000):
    out = np.empty(len(points), F32)
    for i in range(0, len(points), chunk):
        q = points[i:i + chunk]
        d = (q * q).sum(1)[:, None] + (targets * targets).sum(1)[None] - 2 * q @ targets.T
        out[i:i + chunk] = np.sqrt(np.maximum(d.min(1), 0))
    return out


def carapace():
    turns, rows = 960, 300
    phi = np.arange(turns) / turns * math.tau
    t = np.linspace(0, 1, rows)
    rho = 1 - (1 - t) ** 1.55
    P, R = np.meshgrid(phi, rho)
    k = outline(P)
    x, y = R * k * np.cos(P), R * k * np.sin(P)
    marks = rim_marks()
    half = np.abs((P + math.pi) % math.tau - math.pi)
    # 後ろのふちは、うろこ1枚ごとに少しだけ張り出す
    tooth = np.min(np.abs(half[..., None] - marks), -1) / 0.13
    grow = 1 + 0.022 * ease(-np.cos(P), 0.2, 0.8) * ease(R, 0.86, 1) * (ease(tooth) - 0.6)
    worn_rim = 0.006 * noise(np.stack([np.cos(P) * 3, np.sin(P) * 3, P * 0], -1), 4.1, 3, 3) * ease(R, 0.9, 1)
    x, y = x * (grow + worn_rim), y * (grow + worn_rim)
    v = np.stack([x - 0.03 * (1 - R ** 2), y, RIM + height(R, P)], -1).astype(F32)
    flat = v.reshape(-1, 3)
    faces = weave(rows, turns)
    n = normals(flat, faces)
    n[:turns] = (0, 0, 1)

    border = BORDER(P)
    d = nearest(flat, seams()).reshape(P.shape)
    zx, zy = np.array(ZIG)[::-1].T
    back = np.interp(x, zx, zy)
    ids = np.zeros(P.shape, int)
    lateral = np.abs(y)
    cut = [np.interp(lateral, [a[1], BORDER(on_border(g)) * outline(np.array(on_border(g))) * math.sin(on_border(g))], [a[0], g]) for a, g in CROSS]
    ids[:] = 10 + sum((x < c).astype(int) for c in cut) + 4 * (y < 0)
    spine = lateral < back
    ids[spine] = 1 + sum((x[spine] < ZIG[i][0]).astype(int) for i in (1, 3, 5, 7))
    edge = R > border
    ids[edge] = 30 + np.searchsorted(marks, half[edge]) + 20 * (y[edge] < 0)
    # うろこの「年輪」の中心は、背中のうろこは少し後ろ、横のうろこは少し上
    core = np.zeros(P.shape + (3,), F32)
    shade, warm = np.zeros(P.shape, F32), np.zeros(P.shape, F32)
    rng = np.random.default_rng(12)
    for s in np.unique(ids):
        here = ids == s
        mx, my = x[here].mean(), y[here].mean()
        if s < 10:
            mx, my = mx - 0.018, 0.0
        elif s < 30:
            my *= 0.90
            mx -= 0.010
        core[here] = shell_point(np.array(mx), np.array(my))
        shade[here], warm[here] = rng.uniform(-1, 1), rng.uniform(-1, 1)
    away = np.linalg.norm(v - core, axis=-1)
    q = d / np.maximum(d + away * 0.82, 1e-6)  # 境目で0、年輪の中心で1

    rough, soft = noise(v, 26, 1, 3), noise(v, 7, 2, 2)
    out = v - core
    way = np.arctan2(out[..., 1], out[..., 0])  # 年輪の中心から見た向き。金色は、外へ広がる筆のすじにする
    fan = noise(np.stack([np.cos(way) * 2.2, np.sin(way) * 2.2, ids * 3.7], -1), 1.0, 14, 2)
    groove = np.exp(-(d / 0.0080) ** 2)
    swell = ease(q, 0.0, 0.40)
    rings = np.sin(q ** 0.85 * math.tau * 4.2 + soft * 1.1) * ease(q, 0.03, 0.12) * (1 - ease(q, 0.55, 0.85)) * np.where(edge, 0.35, 1)
    keel = np.exp(-(y / 0.020) ** 2) * (1 - ease(R, 0.70, 0.86))
    lift = -0.0100 * groove * np.where(edge & (np.abs(R - border) > .012), 0.62, 1) + 0.0170 * swell * np.where(edge, 0.45, 1) + 0.0012 * rings + 0.0060 * keel + 0.0016 * rough
    v = v + n.reshape(v.shape) * lift[..., None]

    # 色：境目は濃い緑、まん中へ行くほど苔色から金色へ（サロンの印の亀と同じ、緑と金）
    c = tint(C['deep'], C['green'], ease(q + 0.05 * soft, 0.00, 0.20))
    c = tint(c, C['moss'], ease(q + 0.10 * soft, 0.12, 0.45) * 0.90)
    c = tint(c, C['gold'], ease(q + 0.26 * fan + 0.06 * soft, 0.30, 0.95) * np.where(edge, 0.26, 0.56))
    c = tint(c, C['earth'], ease(noise(v, 5.2, 21, 2), 0.05, 0.75) * 0.34)
    c = tint(c, C['gold'], edge * ease(R, 0.945, 0.990) * 0.62 * (0.75 + 0.25 * soft))
    c = c * (1 + 0.17 * shade + 0.10 * rough - 0.08 * np.clip(rings, 0, 1))[..., None]
    c = c * (1 + 0.10 * warm[..., None] * vec(1, 0.1, -0.7))
    rub = np.exp(-((d - 0.0130) / 0.0055) ** 2) * ease(noise(v, 15, 31, 2), 0.0, 0.55) * 0.40  # 境目の角と、ふちは、すれて明るい
    rub = np.maximum(rub, ease(R, 0.978, 1.0) * ease(noise(v, 12, 41, 2), -0.35, 0.45) * 0.60)
    c = tint(c, C['worn'], rub)
    faint = 1 - 0.45 * edge * ease(R - border, 0.004, 0.030)  # ふちのうろこの間は、あっさりと
    c = tint(c, C['seam'], np.exp(-(d / 0.0062) ** 2) * (0.42 + 0.26 * noise(v, 9, 51, 2)) * faint)  # 線の濃さは、筆のように変わる
    # ふちの下がわ：厚みをつけて、内がわへ折り返す
    lip = [(1.000, -0.012, 0.0), (0.992, -0.026, 0.3), (0.970, -0.036, 0.7), (0.930, -0.036, 1.0), (0.860, -0.022, 1.0), (0.700, 0.02, 1.0)]
    last, tip = v[-1], c[-1]
    under, under_c = [], []
    for k, drop, dim in lip:
        p = last * vec(k, k, 1) + vec(0, 0, drop)
        under.append(p)
        under_c.append(tint(tip * 0.9, C['belly'] * 0.55, np.full(turns, dim)))
    v = np.concatenate([v, np.array(under, F32)])
    c = np.concatenate([c, np.array(under_c, F32)])
    return v.reshape(-1, 3), weave(rows + len(lip), turns), np.clip(c, 0.002, 1).reshape(-1, 3)


def plastron():
    """腹の甲羅。横から、ふちの下にわずかに見える"""
    turns = 260
    phi = np.arange(turns) / turns * math.tau
    c, s = np.cos(phi), np.sin(phi)
    r = (np.abs(c / 0.445) ** 2.6 + np.abs(s / 0.300) ** 2.6) ** (-1 / 2.6)
    rows = [(0.0, .080), (.5, .080), (.80, .082), (.92, .088), (.985, .102), (1.03, .126), (1.10, .156), (1.10, .19)]
    dip = ease(np.abs(c), .55, .90)  # 前と後ろは低い（首・しっぽの通り道）
    reach = lambda k: (k - dip * max(0, k - .96)) * r
    v = np.array([np.stack([reach(k) * c, reach(k) * s, z - dip * max(0, z - .092)], -1) for k, z in rows], F32)
    n = noise(v, 9, 8, 2)
    color = tint(C['belly'], C['blot'], ease(n, -0.05, 0.35) * 0.8)
    return v.reshape(-1, 3), weave(len(rows), turns)[:, ::-1], color.reshape(-1, 3)


# ─── 頭と首 ───
HEAD = 1.20  # 頭の大きさ（子どもの亀のように、少しだけ大きい。小さく表示しても顔が分かる）
EYE = vec(0.031, 0.0470, 0.0135)
EYE_R = 0.0245
GAZE = vec(.24, 1.0, -.04)  # 少し前を見ている


def head_frame(pose):
    """頭の向き（左右、上下）と、頭の中心"""
    frame = turn('z', pose['look']) @ turn('y', -pose['nod'])
    return frame, vec(0.668, 0, 0.352) + vec(*pose['reach'])


def head(pose):
    frame, at = head_frame(pose)
    local = lambda p: ((p - at) @ frame) / HEAD
    nape = at + frame @ (vec(-0.050, 0, -0.012) * HEAD)
    neck = [vec(0.27, 0, 0.150), vec(0.42, 0, 0.152), vec(0.505, 0.0, 0.196) + 0.2 * vec(*pose['reach']), vec(0.565, 0.0, 0.268) + 0.6 * vec(*pose['reach']), nape]
    thick = [0.085, 0.080, 0.073, 0.066, 0.060]
    smile = [vec(.1070, 0, -.0195), vec(.095, .022, -.0240), vec(.070, .0375, -.0240), vec(.038, .0480, -.0235), vec(.006, .0545, -.0175), vec(-.020, .0590, -.0060)]

    def parts(p):
        q = local(p)
        m = q * vec(1, 0, 1) + np.abs(q[..., 1:2]) * vec(0, 1, 0)  # 左右は同じ形
        d = egg(q, vec(-.014, 0, .006), (.080, .063, .050))
        d = join(d, egg(q, vec(.050, 0, -.001), (.052, .043, .040)), .034)
        d = join(d, egg(q, vec(.086, 0, -.007), (.0195, .024, .0235)), .018)
        d = join(d, egg(q, vec(.022, 0, -.034), (.072, .047, .0215)), .012)
        d = join(d, egg(m, vec(-.034, .038, -.014), (.044, .027, .033)), .024)
        d = join(d, path(m, [vec(-.014, .040, .030), vec(.012, .0395, .0385), vec(.040, .0365, .0385), vec(.064, .029, .0290)], [.0105, .0110, .0105, .0090])[0], .016)
        d = carve(d, ball(m, EYE + vec(0, .010, 0), EYE_R + .001), .006)
        e = m - EYE
        lids = np.maximum(ball(m, EYE, EYE_R * 1.10), EYE_R * .50 - e @ vec(-.26, 0, .966))  # 上まぶた。目じりのほうが、少し下がる（おだやかな目）
        lids = np.minimum(lids, np.maximum(ball(m, EYE, EYE_R * 1.08), EYE_R * .66 + e[..., 2]))
        d = join(d, np.maximum(lids, .028 - m[..., 1]), .0045)
        way, _, _ = path(m, smile, [0] * len(smile))
        d = d + .0060 * np.exp(-(way / .0040) ** 2)
        d = d + .0045 * np.exp(-(ball(m, vec(.1035, .0080, .0030), 0) / .0036) ** 2)
        d = d + .0026 * np.exp(-(ball(m, vec(-.044, .064, .000), 0) / .0150) ** 2)
        return d * HEAD, way

    def field(p):
        d, _ = parts(p)
        tube, t, _ = path(p, neck, thick)
        folds = .0024 * np.sin(t * 34 + 5 * np.sin(p[..., 1] * 26) + 4 * np.sin(p[..., 2] * 21)) * ease(t, .28, .45) * (1 - ease(t, .62, .86))
        collar = path(p, [vec(.28, 0, .150), vec(.415, 0, .152)], [.100, .088])[0]
        return join(join(tube + folds, collar, .02), d, .034)

    v, f = skin(field, (0.26, -0.16, 0.03), at + vec(0.16, 0.16, 0.11), FINE * 0.9)
    q = local(v)
    m = q * vec(1, 0, 1) + np.abs(q[:, 1:2]) * vec(0, 1, 0)
    d, way = parts(v)
    tube, t, off = path(v, neck, thick)
    on_head = ease(-(d - tube), -.03, .02)
    up = off @ vec(0, 0, 1) / np.maximum(np.linalg.norm(off, axis=1), 1e-6)  # 首の上がわ 1、下がわ -1
    grain, soft = noise(v, 60, 4, 2), noise(v, 14, 6, 2)
    c = tint(C['skin'], C['dark'], ease(up * .7 + soft * .5, .1, .9) * .50)
    c = tint(c, C['pale'], ease(-up + soft * .3, .10, .90) * .80)
    # 首の黄色いすじ（頭の後ろから甲羅の中へ、横に3本ずつ）
    lines = np.zeros(len(v), F32)
    for where, wide in ((.50, .12), (.06, .13), (-.38, .13)):
        lines = np.maximum(lines, np.exp(-((up - where - .05 * soft) / wide) ** 2))
    c = tint(c, C['line'], lines * (1 - on_head) * .78 * ease(t, .1, .35))
    top = tint(C['skin'], C['dark'], ease(q[:, 2], .018, .056) * .50)
    face = tint(top, C['pale'], ease(-q[:, 2] + .004 + .008 * soft, -.012, .020) * .85)
    for a, b, wide in ((vec(.004, .062, .022), vec(-.085, .060, .026), .0058), (vec(-.022, .064, -.006), vec(-.085, .062, -.010), .0062), (vec(.094, .022, .012), vec(.054, .040, .020), .0045)):
        face = tint(face, C['line'], np.exp(-(stick(m, a, b, 0, 0)[0] / (wide * 1.9)) ** 2) * .80)  # 目の後ろと、鼻先のすじ
    c = tint(c, face, on_head)
    c = tint(c, C['mouth'], np.exp(-(way / .0036) ** 2) * on_head * .85)
    c = tint(c, C['mouth'], np.exp(-(ball(m, vec(.1035, .0080, .0030), 0) / .0040) ** 2) * .85)
    gap = ball(m, EYE + unit(GAZE) * .004, 0)
    c = tint(c, C['line'], np.exp(-((gap - EYE_R * 1.22) / .0060) ** 2) * ease(m[:, 1], .030, .045) * .62)  # 目のまわりは明るく（遠くからも、目が目に見える）
    c = tint(c, C['mouth'], np.exp(-((gap - EYE_R * .93) / .0030) ** 2) * ease(m[:, 1], .034, .046) * .75)
    c = c * (1 + .10 * grain[:, None])
    return v, f, np.clip(c, .002, 1)


def eyes(pose):
    """目玉。まぶたの中で、少しだけ前と下を見ている"""
    frame, at = head_frame(pose)
    turns, rows = 72, 40
    a, b = np.meshgrid(np.arange(turns) / turns * math.tau, np.linspace(0, math.pi, rows))
    out = []
    for side in (1, -1):
        look = unit(GAZE * vec(1, side, 1))
        x = unit(np.cross(look, vec(0, 0, 1)))
        y = np.cross(look, x)
        n = np.cos(b)[..., None] * look + (np.sin(b) * np.cos(a))[..., None] * x + (np.sin(b) * np.sin(a))[..., None] * y
        p = (EYE * vec(1, side, 1) + n * EYE_R) * HEAD
        angle = np.degrees(b)
        c = tint(C['pupil'], C['iris'], ease(angle, 38, 45) * .62)
        c = tint(c, C['pupil'] * 1.5, ease(angle, 52, 60))
        c = tint(c, C['pupil'] * 2, np.exp(-((n @ vec(0, 0, 1)) / .12) ** 2) * ease(angle, 30, 36) * .6)  # 目を横切る、うすい黒いすじ
        faces = weave(rows, turns)
        out.append(((at + p @ frame.T).reshape(-1, 3).astype(F32), faces if side < 0 else faces, c.reshape(-1, 3)))
    spots = [at + frame @ ((EYE * vec(1, s, 1) + unit(GAZE * vec(1, s, 1)) * EYE_R) * HEAD) for s in (1, -1)]
    return out, spots


# ─── 足としっぽ ───
def toes(at, way, count, spread, long, size):
    """足の指と、つめの、始まりと終わり"""
    out = []
    side = unit(np.cross(vec(0, 0, 1), way))
    for i in range(count):
        a = math.radians(spread) * (2 * i / (count - 1) - 1)
        d = unit(way * math.cos(a) + side * math.sin(a))
        k = long * (1 - .12 * abs(2 * i / (count - 1) - 1))
        out.append((at + d * k * .35, at + d * k + vec(0, 0, -.004), d, size))
    return out


def limb(points, radii, foot, toe, flat, plan, seed):
    """足1本。もどり値は、皮ふと、つめ"""
    low = np.minimum.reduce([p - r - .05 for p, r in zip(points, radii)] + [foot - vec(.13, .13, .02)])
    high = np.maximum.reduce([p + r + .05 for p, r in zip(points, radii)] + [foot + vec(.13, .13, .06)])
    side = unit(np.cross(vec(0, 0, 1), toe))
    frame = np.stack([toe, side, np.cross(toe, side)], 1)
    fingers = toes(foot + vec(0, 0, .012), toe, *plan)

    def field(p):
        d, t, _ = path(p, points, radii)
        cells = noise(p, 34, seed, 1)
        d = d - .0028 * np.abs(cells) * ease(t, .4, .7)
        sole = egg(p, foot + toe * flat[0] * .30 + vec(0, 0, flat[2] * .92), flat, frame)
        d = join(d, sole, .034)
        for a, b, _, size in fingers:
            d = join(d, stick(p, a, b, size, size * .74)[0], .012)
        return d

    v, f = skin(field, low, high, FINE)
    _, t, _ = path(v, points, radii)
    n = normals(v, f)
    grain, soft, cells = noise(v, 60, seed, 2), noise(v, 12, seed + 3, 2), noise(v, 34, seed, 1)
    c = tint(C['skin'], C['dark'], ease(soft, -.2, .7) * .50)
    c = tint(c, C['pale'], ease(-n[:, 2] + .3 * soft, .15, .9) * .55)
    _, _, off = path(v, points, radii)
    ahead, out = off @ unit(vec(1, 0, .25)), off @ vec(0, np.sign(foot[1]), 0)
    round_ = np.arctan2(out, ahead)  # 足のまわりの向き（0 が前、π/2 が外がわ）
    for where, wide in ((.35, .16), (1.15, .15), (1.95, .14)):
        line_ = np.exp(-((round_ - where - .12 * soft) / wide) ** 2)
        c = tint(c, C['line'], line_ * ease(t, .30, .55) * (1 - ease(t, .90, .99)) * .50)  # 足の外がわにも、細い黄色のすじ
    c = c * (1 + .10 * grain + .10 * (np.abs(cells) - .25))[:, None]
    claws = lambda p: np.minimum.reduce([stick(p, b - d * .004, b + d * s * 1.75 + vec(0, 0, -s * .50), s * .62, s * .10)[0] for _, b, d, s in fingers])
    cv, cf = skin(claws, foot - vec(.15, .15, .03), foot + vec(.15, .15, .06), FINE * .72)
    cc = tint(C['claw'], C['blot'], ease(noise(cv, 40, seed, 1), -.4, .9) * .45)
    return [(v, f, np.clip(c, .002, 1)), (cv, cf, cc)]


def legs(pose, body):
    out = []
    for name, (dx, lift, tilt) in pose['feet'].items():
        side, front = (1 if name[0] == 'l' else -1), name[1] == 'f'
        s = vec(1, side, 1)
        push = vec(.115 * tilt, 0, .045 * tilt)  # けり出す足は、かかとが上がり、足首が前へ出る
        if front:
            foot = vec(.425 + dx, .342, .004 + lift)
            root, wrist = body(vec(.300, .180, .150) * s) * s, foot + vec(-.020, -.014, .054) + push * .6
            joint = mix(root, wrist, .55) + vec(.004 - .10 * dx, .022, .006)
            toe = unit(vec(math.cos(.26), math.sin(.26), -math.tan(tilt)))
            made = limb([root * s, joint * s, wrist * s], [.074, .061, .048], foot * s, toe * s, (.058, .050, .024), (5, 40, .070, .0150), 3)
        else:
            foot = vec(-.318 + dx, .352, .004 + lift)
            root, ankle = body(vec(-.250, .170, .150) * s) * s, foot + vec(-.040, -.016, .060) + push
            joint = mix(root, ankle, .50) + vec(.052, .030, .010)
            toe = unit(vec(math.cos(.42), math.sin(.42), -math.tan(tilt)))
            made = limb([root * s, joint * s, ankle * s], [.086, .070, .051], foot * s, toe * s, (.072, .053, .023), (4, 34, .084, .0150), 4)
        out += made
    return out


def nape(body):
    """首と前足のつけ根の、たるんだ皮ふ（甲羅の前の口を、内がわからふさぐ）"""
    arc = [vec(.12, .290, .150), vec(.27, .258, .158), vec(.395, .170, .166), vec(.448, .055, .170), vec(.448, -.055, .170), vec(.395, -.170, .166), vec(.27, -.258, .158), vec(.12, -.290, .150)]
    arc = [body(p) for p in arc]
    fat = [.034, .044, .052, .054, .054, .052, .044, .034]

    def field(p):
        d, t, _ = path(p, arc, fat)
        return d + .0045 * np.sin(t * 120 + 3 * noise(p, 16, 61, 1))

    v, f = skin(field, (.05, -.38, .07), (.54, .38, .27), FINE * 1.3)
    c = tint(C['skin'], C['dark'], ease(noise(v, 13, 62, 2), -.3, .6) * .5)
    c = tint(c, C['pale'], ease(noise(v, 9, 63, 2), 0, .7) * .35)
    return v, f, c


def tail(pose, body):
    sway = pose['sway']
    points = [vec(-.38, 0, .150), vec(-.490, .10 * sway, .122), vec(-.565, .45 * sway, .086), vec(-.640, sway, .066)]
    points = [body(p) for p in points]
    radii = [.044, .027, .015, .005]
    v, f = skin(lambda p: path(p, points, radii)[0] - .0014 * np.sin(p[..., 0] * 330), (-.68, -.12, .03), (-.34, .12, .25), FINE)
    c = tint(C['skin'], C['dark'], ease(noise(v, 14, 12, 2), -.3, .6) * .55)
    return v, f, c


# ─── 歩き方 ───
SWING = 0.25   # 1歩（足4本ぶん）のうち、1本の足が浮いている割合
STRIDE = 0.240  # 足が前後に動く幅
ORDER = ('lf', 'rh', 'rf', 'lh')
HIDE = 0.018    # 向こうがわの前足は、着いたとき、これより前へ出さない（つま先だけが首の下からのぞくと、あごひげに見えるため）


def step(k, near=-1):
    """k 番目（0〜3）の一歩の姿勢。near は、こちらから見える体の側（左がわなら 1、右がわなら -1）"""
    t = k * SWING + SWING * 0.60  # いま浮いている足が、少し前へ出たところ
    feet = {}
    for i, name in enumerate(ORDER):
        phase = (t - i * SWING) % 1.0
        if phase < SWING:
            s = phase / SWING
            feet[name] = (STRIDE * (float(ease(np.array(s))) - 0.5), 0.050 * math.sin(math.pi * s) ** 0.8, 0.42)
        else:
            s = (phase - SWING) / (1 - SWING)
            late = max(0, s - 0.55) / 0.45
            ahead = STRIDE * (0.5 - s)
            if name[1] == 'f' and (1 if name[0] == 'l' else -1) != near:
                ahead = min(ahead, HIDE)
            feet[name] = (ahead, 0.010 * late, 0.42 * late)
    up = ORDER[k]
    side, fore = (1 if up[0] == 'l' else -1), (1 if up[1] == 'f' else -1)
    # 浮いている足のほうへ、体がほんの少し傾く。首はそのぶん、つり合いをとる
    return {
        'feet': feet, 'roll': -0.020 * side, 'pitch': 0.012 * fore, 'bob': (0.000, 0.004, 0.001, 0.005)[k],
        'look': near * 0.09 + (-0.04, 0.03, 0.05, -0.02)[k], 'nod': (0.07, 0.11, 0.04, 0.09)[k],
        'reach': ((0.012, 0, 0.004), (-0.004, 0, -0.006), (0.008, 0, 0.000), (-0.010, 0, -0.003))[k],
        'sway': (0.030, -0.012, -0.030, 0.014)[k],
    }


def build(k, near=-1):
    """k 番目の姿勢の亀。もどり値は、部品（点、面、色、種類）の並びと、目の位置"""
    pose = step(k, near)
    tilt = turn('x', pose['roll']) @ turn('y', -pose['pitch'])
    body = lambda p: (np.asarray(p, F32) - vec(0, 0, .18)) @ tilt.T + vec(0, 0, .18 + pose['bob'])
    out = []
    for kind, (v, f, c) in (('shell', carapace()), ('belly', plastron()), ('skin', head(pose))):
        out.append((body(v), f, c, kind))
    balls, spots = eyes(pose)
    out += [(body(v), f, c, 'eye') for v, f, c in balls]
    out += [(v, f, c, 'claw' if i % 2 else 'skin') for i, (v, f, c) in enumerate(legs(pose, body))]
    out.append((*tail(pose, body), 'skin'))
    out.append((*nape(body), 'skin'))
    # 甲羅の中の暗がり（足のつけ根の、すきまの奥）
    turns, rows = 60, 30
    a, b = np.meshgrid(np.arange(turns) / turns * math.tau, np.linspace(0, math.pi, rows))
    core = np.stack([np.cos(b), np.sin(b) * np.cos(a), np.sin(b) * np.sin(a)], -1) * vec(.40, .285, .060) + vec(0, 0, .165)
    out.append((body(core.reshape(-1, 3).astype(F32)), weave(rows, turns), np.tile(C['dark'] * .6, (turns * rows, 1)), 'skin'))
    return out, [body(s) for s in spots]
