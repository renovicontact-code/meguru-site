"""卵から生まれたあとに選ぶ学びの書（12 冊）の、学びのページを開くときの演出（物語の本がひらく動き）で使う絵を作る。

もとにするのは、ユーザーからもらった 12 冊の正面の表紙（本の正面イラスト_Aデザイン_全12枚.zip の PNG）。
物語の本（public/meguru/opening/）と同じ形・同じ大きさの絵を、本ごとに 6 枚ずつ作る。

  <id>-cover.webp        正面の表紙（左の 9.556％は背）。もらった表紙を、絵のある範囲で切りぬいて物語の表紙の大きさへ。
  <id>-cover-worn.webp   古びた正面の表紙（生命力 51％未満）。
      斜めに置いた本の絵（public/echo-books/<id>.webp と <id>-worn.webp。同じ位置に描かれた、きれいな本と古びた本）
      から、きれいな色 → 古びた色の対応表（色の立方体）を作って正面の表紙にかけ、
      古びた絵だけにあるしみ（対応表で説明できない差）を、表と背の四隅を合わせて正面へ写す。
  <id>-open.webp         ひらいた本。物語のひらいた本（book-open.webp）の、ふちの革・四隅の葉の飾り・金の縁を、
                         その本の表紙の色（背の革・隅の葉・金具）に塗りかえる。紙はそのまま。
  <id>-inside.webp       表紙の裏の見返し（book-inside.webp）。ひらいた本と同じ塗りかえに、見返しの紙をその本の色の淡い色に。
  <id>-open-worn.webp    古びたひらいた本（public/echo-archive/learning-book-open.webp）の、ふちの革・葉の飾り・縁を、
                         その本の古びた色（上の対応表にかけた色）に塗りかえる。
  <id>-inside-worn.webp  古びた見返し。古びたひらいた本に、見返しとひらいた本の明るさの比をかけて、見返しの柄を写す
                         （tools/learning-book/worn-opening-art.py と同じ作り方）。
  src/lib/chosen-book-edges.ts  表紙の板の厚みに塗る色（本ごと、きれい・古びた。古びた竜の本の分も）。

使い方（app/ で実行）：
  python3 -I tools/learning-book/chosen-opening-art.py <表紙の zip か、PNG の入ったフォルダ> [出力先] [本の id,…]
  出力先を省くと public/echo-books/opening/ に書き出す。3 つめに本の id をカンマ区切りで渡すと、その本だけ作る。
  PNG のファイル名には、本の色の名前（若葉・苔緑…）か本の id（financial-1…）が入っていること。
必要なもの：opencv-python, numpy, Pillow
"""
import io
import os
import sys
import unicodedata
import zipfile

import cv2
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(HERE, '..', '..', 'public')
OPENING = os.path.join(PUBLIC, 'meguru', 'opening')
ARCHIVE = os.path.join(PUBLIC, 'echo-archive')
BOOKS = os.path.join(PUBLIC, 'echo-books')

# 本の id と、もらった PNG のファイル名に入っている色の名前
NAMES = {
    'financial-1': '若葉', 'financial-2': '苔緑', 'financial-3': '花のアイボリー',
    'human-1': 'バニラクリーム', 'human-2': 'アプリコット', 'human-3': '琥珀',
    'relationship-1': '朱赤', 'relationship-2': '深紅', 'relationship-3': '角の金',
    'experience-1': '氷水色', 'experience-2': '藤紫', 'experience-3': '真珠白',
}

COVER_SIZE = (1036, 1329)   # 物語の表紙（book-cover.webp）と同じ大きさで作業する
COVER_OUT = (777, 997)      # 書き出す大きさ（古びた竜の本の表紙と同じ）
SPINE = 0.09556             # 表紙の左の、背の幅

# 表紙（作業の大きさ）の上で色を拾う場所：背の革、背の上の金具、左上の隅の葉
LEATHER_BOX = (25, 75, 80, 150)     # x0, x1, y0, y1
TRIM_BOX = (25, 75, 12, 48)
LEAF_POLY = [[130, 45], [240, 40], [195, 120], [130, 150]]

# 斜めに置いた本の絵（640×736）の上の、表と背の四隅（左上・右上・右下・左下）
ANGLED_FACE = [[80, 45], [545, 20], [625, 608], [115, 648]]
ANGLED_SPINE = [[14, 72], [80, 45], [115, 648], [48, 700]]

LUT_N = 24


# ---- 色の変換（Lab は L 0〜100、a・b はおよそ −127〜127） ----

def to_lab(rgb):
    x = np.asarray(rgb, np.float32) / 255
    return cv2.cvtColor(x.reshape(-1, 1, 3), cv2.COLOR_RGB2LAB).reshape(x.shape)


def to_rgb(lab):
    x = np.asarray(lab, np.float32)
    return (cv2.cvtColor(x.reshape(-1, 1, 3), cv2.COLOR_LAB2RGB).reshape(x.shape) * 255).clip(0, 255)


def hsv(rgb):
    x = cv2.cvtColor(np.ascontiguousarray(rgb[..., :3]).astype(np.uint8), cv2.COLOR_RGB2HSV_FULL).astype(np.float32)
    return x[..., 0] * 360 / 256, x[..., 1] / 255, x[..., 2] / 255


def read_rgba(path, size=None):
    image = Image.open(path).convert('RGBA')
    if size and image.size != size:
        image = image.resize(size, Image.BICUBIC)
    return np.asarray(image).astype(np.float32)


def save_webp(rgba, path, size=None, quality=82):
    image = Image.fromarray(np.asarray(rgba).clip(0, 255).astype(np.uint8), 'RGBA')
    if size and image.size != size:
        image = image.resize(size, Image.LANCZOS)
    image.save(path, 'WEBP', quality=quality, method=6)


# ---- もらった表紙を読む ----

def load_fronts(source):
    """zip かフォルダから、本の id ごとの PNG を読む。"""
    found = {}

    def take(name, data):
        # Mac でつくった zip の __MACOSX/._〜 や隠しファイルは飛ばす。濁点などは合成した形（NFC）にそろえてから名前を見る
        base = unicodedata.normalize('NFC', os.path.basename(name))
        if '__MACOSX' in name or base.startswith('.') or not base.lower().endswith('.png'):
            return
        for book, label in NAMES.items():
            if label in base or book in base:
                found[book] = Image.open(io.BytesIO(data)).convert('RGBA')

    if zipfile.is_zipfile(source):
        # 名前の文字コードの印のない zip は、まず UTF-8（Mac の Finder）、だめなら Shift_JIS（日本語の Windows）として読む
        for encoding in ('utf-8', 'cp932'):
            try:
                archive = zipfile.ZipFile(source, metadata_encoding=encoding)
            except UnicodeDecodeError:
                continue
            with archive:
                for info in archive.infolist():
                    if not info.is_dir():
                        take(info.filename, archive.read(info))
            break
    else:
        for name in sorted(os.listdir(source)):
            with open(os.path.join(source, name), 'rb') as handle:
                take(name, handle.read())
    missing = [book for book in NAMES if book not in found]
    if missing:
        raise SystemExit('表紙が見つかりません：' + '、'.join(NAMES[book] for book in missing))
    return found


def fit_front(image):
    """絵のある範囲（アルファ）で切りぬいて、物語の表紙と同じ大きさにする。"""
    alpha = np.asarray(image)[..., 3]
    ys, xs = np.nonzero(alpha > 8)
    crop = image.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    return np.asarray(crop.resize(COVER_SIZE, Image.LANCZOS)).astype(np.float32)


def palette(front):
    """表紙から、背の革・金具・隅の葉（濃いところと淡いところ）の色を拾う。"""
    lab = to_lab(front[..., :3])

    def box(rect):
        x0, x1, y0, y1 = rect
        return lab[y0:y1, x0:x1].reshape(-1, 3)

    leather = np.median(box(LEATHER_BOX), 0)
    trim = np.median(box(TRIM_BOX), 0)
    mask = np.zeros(lab.shape[:2], np.uint8)
    cv2.fillPoly(mask, [np.int32(LEAF_POLY)], 1)
    leaf = lab[mask > 0]
    leaf = leaf[np.linalg.norm(leaf - trim, axis=1) > 18]
    order = np.argsort(leaf[:, 0])
    n = len(order)
    dark = leaf[order[int(n * .1):int(n * .35)]].mean(0)
    light = leaf[order[int(n * .65):int(n * .9)]].mean(0)
    return {'leather': leather, 'trim': trim, 'dark': dark, 'light': light}


# ---- きれいな色 → 古びた色の対応表 ----

def build_lut(clean, worn):
    a, b = clean.astype(np.float64), worn.astype(np.float64)
    m = (a[..., 3] > 250) & (b[..., 3] > 250)
    src, dst = a[..., :3][m], b[..., :3][m]
    idx = np.clip((src / 255 * (LUT_N - 1)).round().astype(int), 0, LUT_N - 1)
    flat = idx[:, 0] * LUT_N * LUT_N + idx[:, 1] * LUT_N + idx[:, 2]
    count = np.bincount(flat, minlength=LUT_N ** 3).astype(float)
    lut = np.zeros((LUT_N ** 3, 3))
    for c in range(3):
        lut[:, c] = np.bincount(flat, weights=dst[:, c], minlength=LUT_N ** 3)
    have = count > 0
    lut[have] /= count[have][:, None]
    lut = lut.reshape(LUT_N, LUT_N, LUT_N, 3)
    have = have.reshape(LUT_N, LUT_N, LUT_N).astype(float)
    # 絵に出てこない色の升は、となりの升の値で外へ向かって埋める
    while have.min() == 0:
        acc = np.zeros_like(lut)
        weight = np.zeros_like(have)
        for axis in range(3):
            for step in (-1, 1):
                shifted = np.roll(have, step, axis=axis)
                values = np.roll(lut * have[..., None], step, axis=axis)
                edge = [slice(None)] * 3
                edge[axis] = 0 if step == 1 else LUT_N - 1
                shifted[tuple(edge)] = 0
                values[tuple(edge)] = 0
                acc += values
                weight += shifted
        new = (have == 0) & (weight > 0)
        lut[new] = acc[new] / weight[new][:, None]
        have[new] = 1
    # となりの升と少し混ぜて、なめらかにする
    for axis in range(3):
        before = np.concatenate([lut.take([0], axis=axis), lut.take(range(LUT_N - 1), axis=axis)], axis=axis)
        after = np.concatenate([lut.take(range(1, LUT_N), axis=axis), lut.take([LUT_N - 1], axis=axis)], axis=axis)
        lut = 0.5 * lut + 0.25 * before + 0.25 * after
    return lut


def apply_lut(rgb, lut):
    p = np.clip(np.asarray(rgb, np.float64) / 255 * (LUT_N - 1), 0, LUT_N - 1 - 1e-9)
    i0 = np.floor(p).astype(int)
    f = p - i0
    i1 = np.minimum(i0 + 1, LUT_N - 1)
    out = np.zeros(p.shape)
    for dr in (0, 1):
        for dg in (0, 1):
            for db in (0, 1):
                r = i1[..., 0] if dr else i0[..., 0]
                g = i1[..., 1] if dg else i0[..., 1]
                b = i1[..., 2] if db else i0[..., 2]
                w = (f[..., 0] if dr else 1 - f[..., 0]) * (f[..., 1] if dg else 1 - f[..., 1]) * (f[..., 2] if db else 1 - f[..., 2])
                out += lut[r, g, b] * w[..., None]
    return out.clip(0, 255).astype(np.float32)


def lut_lab(lab_color, lut):
    rgb = to_rgb(np.float32(lab_color).reshape(1, 1, 3))
    return to_lab(apply_lut(rgb, lut)).reshape(3)


# ---- 古びた正面の表紙 ----

def worn_cover(front, clean_angled, worn_angled, lut):
    w, h = COVER_SIZE
    sp = round(w * SPINE)
    base = front.copy()
    base[..., :3] = apply_lut(front[..., :3], lut)
    # 対応表で説明できない差（しみ・すれ）を、斜めの絵からぼかして拾う
    predicted = apply_lut(clean_angled[..., :3], lut)
    inside = ((clean_angled[..., 3] > 250) & (worn_angled[..., 3] > 250)).astype(np.float32)
    residual = (worn_angled[..., :3] - predicted) * inside[..., None]
    residual = cv2.GaussianBlur(residual, (0, 0), 5) / np.maximum(cv2.GaussianBlur(inside, (0, 0), 5), 1e-3)[..., None]
    stains = np.zeros((h, w, 3), np.float32)
    for src, dst in ((ANGLED_FACE, [[sp, 0], [w, 0], [w, h], [sp, h]]), (ANGLED_SPINE, [[0, 0], [sp, 0], [sp, h], [0, h]])):
        matrix = cv2.getPerspectiveTransform(np.float32(src), np.float32(dst))
        warped = cv2.warpPerspective(residual, matrix, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        x0, x1 = int(min(p[0] for p in dst)), int(max(p[0] for p in dst))
        stains[:, x0:x1] = warped[:, x0:x1]
    base[..., :3] = (base[..., :3] + stains).clip(0, 255)
    return base


# ---- ひらいた本・見返しの塗りかえ ----

def soft(mask, grow=0, blur=1.2):
    m = mask.astype(np.uint8)
    if grow:
        m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * grow + 1, 2 * grow + 1)))
    return cv2.GaussianBlur(m.astype(np.float32), (0, 0), blur) if blur else m.astype(np.float32)


def retint(lab, weight, src, dst, lightness=1.0):
    """src の色で描かれた部分を dst の色に。明るさの陰影は残し、色みは src の向きの濃さの割合で dst へ移す。"""
    src = np.float32(src)
    dst = np.float32(dst)
    src_chroma = max(float(np.hypot(src[1], src[2])), 1e-3)
    unit = src[1:] / src_chroma
    along = (lab[..., 1] * unit[0] + lab[..., 2] * unit[1]) / src_chroma
    rel = np.clip(along, 0, 2.2)
    new = np.empty_like(lab)
    new[..., 0] = dst[0] + (lab[..., 0] - src[0]) * lightness
    new[..., 1] = dst[1] * rel
    new[..., 2] = dst[2] * rel
    new[..., 0] = new[..., 0].clip(0, 100)
    return lab + (new - lab) * weight[..., None]


def gem_tint(lab, weight, src_dark, src_light, dst_dark, dst_light, lightness=1.0, by_hue=True):
    """四隅の葉の飾り：濃い色 → 淡い色の移りを、その本の葉の濃い色 → 淡い色に移す。
    きれいな本の葉は紫 → 水色と色相で移るので色相で、古びた本の葉は色がくすんでいるので明るさで、どこが濃い側かを決める。"""
    def angle(c):
        return np.degrees(np.arctan2(c[..., 2], c[..., 1])) % 360

    def turn(a, b):
        # a から b への色相の回り（−180〜180 度。0 度と 360 度のつなぎ目をまたいでも同じ向き）
        return (b - a + 180) % 360 - 180

    if by_hue:
        a_dark = float(angle(np.float32(src_dark)))
        span = float(turn(a_dark, float(angle(np.float32(src_light)))))
        t = np.clip(turn(a_dark, angle(lab)) / span, 0, 1).astype(np.float32)
        # 色の薄い（灰色に近い）ところは色相があてにならないので、まわりの色の濃いところの値をならして使う
        chroma = np.hypot(lab[..., 1], lab[..., 2]) * weight
        t = cv2.GaussianBlur(t * chroma, (0, 0), 3) / np.maximum(cv2.GaussianBlur(chroma, (0, 0), 3), 1e-3)
    else:
        t = np.clip((lab[..., 0] - src_dark[0]) / max(float(src_light[0] - src_dark[0]), 1e-3), 0, 1).astype(np.float32)
    t = t[..., None]
    src = np.float32(src_dark) * (1 - t) + np.float32(src_light) * t
    dst = np.float32(dst_dark) * (1 - t) + np.float32(dst_light) * t
    src_chroma = np.maximum(np.hypot(src[..., 1], src[..., 2]), 1e-3)
    rel = np.clip(np.hypot(lab[..., 1], lab[..., 2]) / src_chroma, 0, 2.2)
    new = np.empty_like(lab)
    new[..., 0] = (dst[..., 0] + (lab[..., 0] - src[..., 0]) * lightness).clip(0, 100)
    new[..., 1] = dst[..., 1] * rel
    new[..., 2] = dst[..., 2] * rel
    return lab + (new - lab) * weight[..., None]


def lightness_for(src, dst):
    # 暗い色へ塗りかえるときは、陰影の幅を少し狭めて、黒くつぶれないようにする
    return float(np.clip(0.45 + 0.55 * dst[0] / max(src[0], 1), 0.7, 1.0))


def clean_regions(rgba):
    """物語のひらいた本（見返し）の、ふちの革・葉の飾り・金の縁。"""
    h, s, v = hsv(rgba)
    alive = rgba[..., 3] > 10
    leather = alive & ((h >= 285) | (h < 10)) & (s > 0.07)
    gem = alive & (h >= 150) & (h < 285) & (s > 0.08)
    gold = alive & (h >= 15) & (h < 62) & (s > 0.38)
    return leather, gem, gold


def endpaper_region(inside, opened):
    """見返しの紙（物語のひらいた本と絵がちがうところ）。"""
    width = inside.shape[1]
    diff = (np.abs(inside[..., :3] - opened[:, :width, :3]).max(-1) > 8).astype(np.uint8)
    # 圧縮のちらつき（細い点や線）は落としてから、紙の中の小さなすき間をつなぐ
    diff = cv2.morphologyEx(diff, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    diff = cv2.morphologyEx(diff, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_RECT, (25, 25)))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(diff)
    biggest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    region = (labels == biggest).astype(np.uint8)
    # 見返しの上の細い帯は、鱗の線しか物語のひらいた本とちがわないので、上で落ちてしまう。
    # 紙の範囲（左右）の、上の革までの紙の色のところを足す
    ys, xs = np.nonzero(region)
    top, left, right = ys.min(), xs.min(), xs.max()
    leather, gem, gold = clean_regions(inside)
    lightness = to_lab(inside[..., :3])[..., 0]
    _, sat, _ = hsv(inside)
    paperlike = (inside[..., 3] > 200) & ~leather & ~gem & ~gold & (lightness > 80) & (sat < 0.25)
    strip = np.zeros_like(region)
    strip[:top + 12, left:right + 1] = 1
    region = region | (paperlike & (strip > 0)).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(region)
    region = (labels == 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    region = cv2.morphologyEx(region, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    # 柄の目の中の穴もふさぐ
    contours, _ = cv2.findContours(region, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    filled = np.zeros_like(region)
    cv2.drawContours(filled, contours, -1, 1, cv2.FILLED)
    return filled.astype(bool)


class Source:
    """塗りかえのもとになる、物語の本の絵と、その色。"""

    def __init__(self):
        self.opened = read_rgba(os.path.join(OPENING, 'book-open.webp'))
        self.inside = read_rgba(os.path.join(OPENING, 'book-inside.webp'))
        h, w = self.opened.shape[:2]
        self.worn = read_rgba(os.path.join(ARCHIVE, 'learning-book-open.webp'), (w, h))
        self.worn_size = Image.open(os.path.join(ARCHIVE, 'learning-book-open.webp')).size

        self.lab_open = to_lab(self.opened[..., :3])
        self.lab_inside = to_lab(self.inside[..., :3])
        self.lab_worn = to_lab(self.worn[..., :3])
        leather, gem, gold = clean_regions(self.opened)
        self.open_masks = (soft(leather), soft(gem), soft(gold))
        i_leather, i_gem, i_gold = clean_regions(self.inside)
        paper = endpaper_region(self.inside, self.opened)
        self.paper = paper
        # 見返しの紙の中の、柄の金の線と紋章（色の濃いところ）は金具と同じ扱い
        paper_lab = self.lab_inside
        chroma = np.hypot(paper_lab[..., 1], paper_lab[..., 2])
        golden = paper & (np.degrees(np.arctan2(paper_lab[..., 2], paper_lab[..., 1])) % 360 > 40) \
            & (np.degrees(np.arctan2(paper_lab[..., 2], paper_lab[..., 1])) % 360 < 110) & (chroma > 14)
        edge = ~paper
        self.inside_masks = (soft(i_leather & edge), soft(i_gem & edge), soft((i_gold & edge) | golden))
        pale = paper & ~golden & (chroma < 14)
        self.paper_color = np.median(self.lab_inside[pale], 0)
        self.paper_weight = soft(paper & ~golden, blur=0.8) * np.clip((22 - chroma) / 8, 0, 1)

        self.leather = np.median(self.lab_open[leather], 0)
        self.gold = np.median(self.lab_open[gold], 0)
        g = self.lab_open[gem]
        ang = np.degrees(np.arctan2(g[:, 2], g[:, 1])) % 360
        self.gem_dark = g[ang >= np.percentile(ang, 80)].mean(0)
        self.gem_light = g[ang <= np.percentile(ang, 20)].mean(0)

        # 古びたひらいた本：きれいな本の場所を手がかりに、色で分ける
        wh, ws, wv = hsv(self.worn)
        alive = self.worn[..., 3] > 10
        tan = (wh >= 20) & (wh < 48)
        bronze = alive & tan & (ws > 0.38) & (cv2.dilate(gold.astype(np.uint8), np.ones((17, 17), np.uint8)) > 0)
        # 古びた葉は、きれいな本の葉より大きく形もちがう。古びた絵の金の縁に囲まれたところを、そのまま葉とする
        corner = cv2.dilate((gem | gold).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (61, 61))) > 0
        frame = (alive & tan & (ws > 0.3) & corner).astype(np.uint8)
        frame = cv2.morphologyEx(frame, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) > 0
        count, labels = cv2.connectedComponents((alive & ~frame & corner).astype(np.uint8), connectivity=4)
        seed = cv2.erode(gem.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) > 0
        hits = np.bincount(labels[seed], minlength=count)
        hits[0] = 0
        leaves = np.nonzero(hits > 200)[0]
        if len(leaves) != 4:
            raise SystemExit(f'古びたひらいた本の四すみの葉が見つからない（{len(leaves)} か所）')
        w_gem = np.isin(labels, leaves) & ~bronze & ~(tan & (ws > 0.22)) & (wv > 0.35)
        near_edge = cv2.dilate(leather.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))) > 0
        w_leather = alive & near_edge & ~w_gem & ~bronze & ((wh >= 330) | (wh < 21)) & (ws > 0.12)
        self.worn_masks = (soft(w_leather), soft(w_gem), soft(bronze))
        self.worn_leather = np.median(self.lab_worn[w_leather], 0)
        self.worn_gold = np.median(self.lab_worn[bronze], 0)
        self.worn_page = np.median(self.lab_worn[300:700, 300:600].reshape(-1, 3), 0)
        # 古びた葉はくすんだ桃色・藤色・薄茶がまじるので、明るさで濃い側と淡い側を拾う（表紙の葉と同じ拾い方）
        g = self.lab_worn[w_gem]
        order = np.argsort(g[:, 0])
        n = len(order)
        self.worn_gem_dark = g[order[int(n * .1):int(n * .35)]].mean(0)
        self.worn_gem_light = g[order[int(n * .65):int(n * .9)]].mean(0)


def paint(lab, masks, src, pal, paper=None, gem_by_hue=True):
    """ふちの革・葉の飾り・金具（と見返しの紙）を、その本の色に塗りかえる。"""
    leather_w, gem_w, gold_w = masks
    out = retint(lab, leather_w, src['leather'], pal['leather'], lightness_for(src['leather'], pal['leather']))
    out = gem_tint(out, gem_w, src['gem_dark'], src['gem_light'], pal['dark'], pal['light'],
                   lightness_for(src['gem_dark'], pal['dark']), gem_by_hue)
    out = retint(out, gold_w, src['gold'], pal['trim'], 1.0)
    if paper is not None:
        weight, paper_src, paper_dst = paper
        shift = np.float32(paper_dst) - np.float32(paper_src)
        out = out + shift[None, None, :] * weight[..., None]
    return out


def endpaper_color(src_paper, pal):
    # 見返しの紙は、背の革の色みの、ごく淡い色（明るさはもとの見返しのまま）
    leather = np.float32(pal['leather'])
    chroma = float(np.hypot(leather[1], leather[2]))
    want = float(np.clip(chroma * 0.25, 6.0, 9.0))
    unit = leather[1:] / max(chroma, 1e-3)
    return np.float32([src_paper[0], unit[0] * want, unit[1] * want])


EDGE_CREAM = (251, 227, 194)   # 表紙の板の厚み（.opening-cover-edge）の、紙側の色（物語の本と同じ）
EDGES_TS = os.path.join(HERE, '..', '..', 'src', 'lib', 'chosen-book-edges.ts')


def hex_color(lab):
    r, g, b = to_rgb(np.float32(lab).reshape(1, 1, 3)).reshape(3).round().astype(int)
    return f'#{r:02x}{g:02x}{b:02x}'


def edge_gradient(leather, paper=None, lut=None):
    """表紙の板の厚みの色（紙側 → 革の明るいところ → 暗いところ）。物語の本の桃色の帯と同じ並び。"""
    leather = np.float32(leather)
    paper = to_lab(np.float32(EDGE_CREAM).reshape(1, 1, 3)).reshape(3) if paper is None else np.float32(paper)
    shades = [np.float32([np.clip(leather[0] + d, 5, 97), leather[1], leather[2]]) for d in (12, 2, -10)]
    if lut is not None:
        # 古びた本：革は古びかたの表で写す。紙側は表で写すと暗い茶色になるので、古びたページの色をそのまま使う
        shades = [lut_lab(c, lut) for c in shades]
    a, b, c, d = (hex_color(x) for x in [paper] + shades)
    return f'linear-gradient(90deg, {a}, {b} 30%, {c} 70%, {d})'


def write_edges(edges):
    lines = [
        '// tools/learning-book/chosen-opening-art.py が書き出す（手で直さない）。',
        '// 学びの書がひらくとき、表紙の板の厚み（.opening-cover-edge）に塗る色。本の革の色に合わせる。',
        'export const CHOSEN_BOOK_EDGES: Record<string, { intact: string; worn: string }> = {',
    ]
    for book in NAMES:
        lines.append(f"  '{book}': {{ intact: '{edges[book][0]}', worn: '{edges[book][1]}' }},")
    lines += ['}', f"export const DRAGON_WORN_BOOK_EDGE = '{edges['dragon-worn']}'", '']
    with open(EDGES_TS, 'w', encoding='utf-8') as handle:
        handle.write('\n'.join(lines))


def make_book(book, front, src, out_dir):
    pal = palette(front)
    clean_angled = read_rgba(os.path.join(BOOKS, f'{book}.webp'))
    worn_angled = read_rgba(os.path.join(BOOKS, f'{book}-worn.webp'))
    lut = build_lut(clean_angled, worn_angled)

    save_webp(front, os.path.join(out_dir, f'{book}-cover.webp'), COVER_OUT, 84)
    save_webp(worn_cover(front, clean_angled, worn_angled, lut), os.path.join(out_dir, f'{book}-cover-worn.webp'), COVER_OUT, 84)

    clean_src = {'leather': src.leather, 'gold': src.gold, 'gem_dark': src.gem_dark, 'gem_light': src.gem_light}
    opened = paint(src.lab_open, src.open_masks, clean_src, pal)
    save_webp(np.dstack([to_rgb(opened), src.opened[..., 3]]), os.path.join(out_dir, f'{book}-open.webp'), None, 82)

    paper_dst = endpaper_color(src.paper_color, pal)
    inside = paint(src.lab_inside, src.inside_masks, clean_src, pal, (src.paper_weight, src.paper_color, paper_dst))
    inside_rgb = to_rgb(inside)
    save_webp(np.dstack([inside_rgb, src.inside[..., 3]]), os.path.join(out_dir, f'{book}-inside.webp'), None, 82)

    worn_pal = {key: lut_lab(pal[key], lut) for key in ('leather', 'trim', 'dark', 'light')}
    worn_src = {'leather': src.worn_leather, 'gold': src.worn_gold, 'gem_dark': src.worn_gem_dark, 'gem_light': src.worn_gem_light}
    worn = paint(src.lab_worn, src.worn_masks, worn_src, worn_pal, gem_by_hue=False)
    worn_rgb = to_rgb(worn)
    save_webp(np.dstack([worn_rgb, src.worn[..., 3]]), os.path.join(out_dir, f'{book}-open-worn.webp'), src.worn_size, 82)

    # 古びた見返し：古びたひらいた本に、見返しとひらいた本の明るさの比をかけて柄を写す
    width = src.inside.shape[1]
    opened_rgb = to_rgb(opened)
    ratio = np.clip((inside_rgb + 8) / (opened_rgb[:, :width] + 8), 0.35, 1.8)
    # 見返しの紙のところだけ写す（ふちの革・葉・金具は、古びたひらいた本のまま）
    paper = soft(src.paper, grow=2, blur=1.5)[..., None]
    ratio = 1 + (ratio - 1) * paper
    worn_inside = (worn_rgb[:, :width] * ratio).clip(0, 255)
    save_webp(np.dstack([worn_inside, src.inside[..., 3]]), os.path.join(out_dir, f'{book}-inside-worn.webp'), None, 82)
    return edge_gradient(pal['leather']), edge_gradient(pal['leather'], src.worn_page, lut)


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    out_dir = sys.argv[2] if len(sys.argv) > 2 else os.path.join(BOOKS, 'opening')
    os.makedirs(out_dir, exist_ok=True)
    fronts = load_fronts(sys.argv[1])
    books = sys.argv[3].split(',') if len(sys.argv) > 3 else list(NAMES)
    src = Source()
    edges = {}
    for book in books:
        edges[book] = make_book(book, fit_front(fronts[book]), src, out_dir)
        print(book, 'ok')
    # 古びた竜の本の板の厚みも、古びた革の色に（紙側は古びたページの色）
    edges['dragon-worn'] = edge_gradient(src.worn_leather, src.worn_page)
    if all(book in edges for book in NAMES):
        write_edges(edges)
    else:
        print('一部の本だけ作ったので、src/lib/chosen-book-edges.ts は書きかえない：', edges)


if __name__ == '__main__':
    main()
