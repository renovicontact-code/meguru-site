"""描いた飾りを、背景の絵に塗りこむ。

  python3 finish.py <描いた.png> <出力先のフォルダ/名前> <塗りこんだ絵.png> <ZenMaruGothic-Black.ttf>

名前は m1〜m11・y1〜y5。案内板の文字（1ヶ月〜5年）は、その飾りを使う月ごとに sign-<月数> として出力する。
どの絵も、パソコンの画面用（-3072.webp）と、スマホ用（-2048.webp）の2つの大きさで出す。
書体は Zen Maru Gothic（SIL Open Font License、github.com/google/fonts）。

飾りだけの透明な絵ではなく、「飾りを塗りこんだ背景」のうち、変わった所だけを切り抜いて出力する。
背景と同じ縦横比で、画面では背景の真上に重ねるので、影も手前の芝も、背景の絵の色のまま混ざって見える。

位置や太さの数字は、もとの背景の絵（1024×1536）のピクセルで書いてある。実際には K 倍の大きさで、飾りのある高さ（TOP〜BOTTOM）だけを塗る。
"""
import json
import math
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'public/meguru/assets'
K = 3
TOP, BOTTOM = 600, 1240
W, H = 1024 * K, (BOTTOM - TOP) * K
SIZES = ((3072, 80), (2048, 80))  # 出力する幅と、WebP の品質
LUM = np.array([0.114, 0.587, 0.299], np.float32)  # BGR


def blur(a, s):
    """s は、もとの背景の絵のピクセルでのぼかしの幅。大きなぼかしは、縮めた絵でかけて時間を節約する"""
    s *= K
    if s < 12:
        return cv2.GaussianBlur(a, (0, 0), s)
    n = int(s // 6)
    small = cv2.resize(a, (a.shape[1] // n, a.shape[0] // n), interpolation=cv2.INTER_AREA)
    return cv2.resize(cv2.GaussianBlur(small, (0, 0), s / n), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)


def smooth(a, low, high):
    t = np.clip((a - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def brush(img, radius=3, sharp=7.0):
    """筆で塗ったような面にする（向きの違う8つの扇形のうち、いちばんなめらかな所の色を取る）"""
    n = radius * 2 + 1
    yy, xx = np.mgrid[-radius:radius + 1, -radius:radius + 1].astype(np.float32)
    dist, angle = np.hypot(xx, yy), np.arctan2(yy, xx)
    total, weight = np.zeros_like(img), np.zeros(img.shape[:2], np.float32)
    square = img * img
    for k in range(8):
        turn = np.abs((angle - k * math.pi / 4 + math.pi) % math.tau - math.pi)
        kernel = np.exp(-(dist / radius) ** 2 * 1.2) * np.clip(1.25 - turn / (math.pi / 5), 0, 1) * (dist <= radius + 0.3)
        kernel[radius, radius] = 0.6
        kernel /= kernel.sum()
        mean = cv2.filter2D(img, -1, kernel, borderType=cv2.BORDER_REFLECT)
        spread = np.sqrt(np.clip(cv2.filter2D(square, -1, kernel, borderType=cv2.BORDER_REFLECT) - mean * mean, 0, None).sum(2))
        w = (0.02 / (0.02 + spread)) ** sharp + 1e-9
        total += mean * w[..., None]
        weight += w
    return total / weight[..., None]


def grass(feet, seed):
    """足もとの手前にかぶさる芝。1枚ずつ、背景のその場所の芝の色で塗る"""
    rng = np.random.default_rng(seed)
    k, n = 2, 28 * K
    cover = np.zeros((H, W), np.float32)
    color = np.zeros((H, W, 3), np.float32)
    ground = blur(BASE, 1.5)
    for x, y, rx, ry in feet:
        near = (y - 700) / 420  # 手前の芝ほど長い
        for _ in range(max(4, int(rx * 1.9))):
            a = rng.uniform(-1.75, 1.75)
            bx, by = x + rx * 1.06 * math.sin(a), y + ry * 1.02 * math.cos(a) + rng.uniform(1.0, 4.5)
            tall, tip = rng.uniform(5, 14) * near, rng.uniform(-6, 6) * near
            x0, y0 = int(bx * K) - n // 2, int((by - TOP) * K) - 22 * K
            if not (0 <= x0 < W - n and 0 <= y0 < H - n):
                continue
            tile = np.zeros((n * k, n * k), np.uint8)
            pts = []
            for side in (-1, 1):
                line = []
                for i in range(9):
                    t = i / 8
                    wide = 0.72 * near * (1 - t) ** 0.7 + 0.06
                    line.append((((bx + tip * t * t + side * wide) * K - x0) * k, ((by - TOP - tall * t) * K - y0) * k))
                pts += line if side < 0 else line[::-1]
            cv2.fillPoly(tile, [np.array(pts, np.int32)], 255, cv2.LINE_AA)
            blade = cv2.resize(tile, (n, n), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
            if any(fy > y + 5 and fr > 11 and abs(bx - fx) < fr * 1.15 + 3 and fy - fr * 2.7 < by < fy for fx, fy, fr, _ in feet):
                continue  # もっと手前に物があって、隠れている芝
            tone = ground[min(H - 1, int((by - TOP) * K)), min(W - 1, max(0, int((bx + rng.uniform(-6, 6)) * K)))]
            shade = np.linspace(1.6, 0.74, n, dtype=np.float32)[:, None, None] * rng.uniform(0.85, 1.25)
            here = np.s_[y0:y0 + n, x0:x0 + n]
            color[here] = color[here] * (1 - blade[..., None]) + np.clip(tone * shade, 0, 1) * blade[..., None]
            cover[here] = 1 - (1 - cover[here]) * (1 - blade)
    return cover, color / np.maximum(cover, 1e-4)[..., None]


BASE = cv2.imread(str(ROOT / 'morning-garden-3072.webp'))[TOP * K:BOTTOM * K].astype(np.float32) / 255


def paint(src):
    """飾りを塗りこんだ背景と、描き変えた所"""
    im = cv2.imread(src, cv2.IMREAD_UNCHANGED)
    top, bottom = (round(y * im.shape[0] / 1536) for y in (TOP, BOTTOM))
    assert not im[:top, :, 3].any() and not im[bottom:, :, 3].any(), '飾りが、塗る高さからはみ出している'
    im = im[top:bottom].astype(np.float32) / 65535
    info = json.load(open(src + '.json'))
    pre = np.dstack([im[..., :3] * im[..., 3:], im[..., 3]])
    light = im[..., :3].max(2)
    # 影だけの場所は真っ黒で返ってくるので、飾りと影に分ける
    solid = np.maximum(np.clip((light - 0.004) / 0.03, 0, 1), np.clip((im[..., 3] - 0.93) / 0.05, 0, 1))
    size = (W, H)
    shrink = lambda a: a if a.shape[1] == W else cv2.resize(a, size, interpolation=cv2.INTER_AREA)
    body = shrink(im[..., 3] * solid)
    shadow = shrink(im[..., 3] * (1 - solid)) / np.maximum(1 - body, 0.05)
    color = shrink(pre[..., :3] * solid[..., None]) / np.maximum(body, 1e-4)[..., None]
    body, shadow = np.clip(body, 0, 1), np.clip(shadow, 0, 1)
    base = BASE
    lum = base @ LUM
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32) / K  # もとの背景の絵での位置
    yy += TOP

    # ── 影：日の当たっている所だけが、背景の絵の「日かげの色」まで沈む
    lit = smooth(blur(lum, 5), 0.26, 0.56)
    lawn = smooth(yy, 885, 910)[..., None]
    dark = np.array([0.80, 0.62, 0.47], np.float32) * lawn + np.array([0.55, 0.54, 0.58], np.float32) * (1 - lawn)
    fall = np.clip(blur(shadow, 1.6) * 1.25, 0, 1)[..., None] * (0.35 + 0.65 * lit[..., None])
    out = base * (1 - fall * (1 - dark))
    for x, y, rx, ry in info['feet']:  # 物と地面が触れる所の、いちばん濃い影
        d = ((xx - x + rx * 0.10) / (rx * 1.25 + 3)) ** 2 + ((yy - y - ry * 0.12) / (ry * 1.25 + 3)) ** 2
        out *= 1 - (0.50 * np.exp(-d * 1.7) * min(1, rx / 9))[..., None] * np.array([0.9, 0.85, 0.95], np.float32)

    # ── 光のにじみ（提灯・電球・ろうそく）は、飾りの後ろに
    for x, y, r in info['halos']:
        glow = 0.42 * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / r ** 2 * 5.0)[..., None]
        out = 1 - (1 - out) * (1 - glow * np.array([0.34, 0.66, 0.95], np.float32))

    # ── 飾りの色：まわりの明るさ・軒の影・夕方の色にそろえる
    around = blur(lum, 16)
    color *= np.clip((around / 0.38) ** 0.18, 0.94, 1.05)[..., None]
    under = 1 - 0.08 * (1 - smooth(yy, 694, 742)) * smooth(yy, 640, 690)  # 軒のすぐ下は日かげ
    color *= under[..., None]
    for quad in info['boards']:  # 案内板の右下の花に、木もれ日をひとつ
        x, y = quad[2][0] + 4, quad[2][1] + 17
        spot = np.exp(-(((xx - x) / 46) ** 2 + ((yy - y) / 19) ** 2) ** 2)
        color *= 1 + spot[..., None] * np.array([0.30, 0.30, 0.26], np.float32)
    grey = (color @ LUM)[..., None]
    color = grey + (color - grey) * 1.10
    top = np.array([0.88, 0.965, 1.0], np.float32)  # いちばん明るい所も、背景の絵の日なたの色まで
    color = np.where(color > top * 0.62, top * 0.62 + top * 0.38 * np.tanh((color - top * 0.62) / (top * 0.38)), color)
    # 物のふちは、背景の絵の木や石と同じように、少し暗く締める
    edge = np.clip((1 - blur(body, 0.9)) * 2.0, 0, 1) * body
    color *= 1 - 0.24 * edge[..., None] * np.array([1.0, 0.92, 0.80], np.float32)
    out = out * (1 - body[..., None]) + np.clip(color, 0, 1) * body[..., None]

    # ── 足もとの芝を、飾りの手前に
    cover, blades = grass(info['feet'], len(info['feet']) * 31 + 7)
    cover = cover[..., None] * 0.92
    out = out * (1 - cover) + blades * cover

    # ── 飾りの所だけ、筆のタッチと、背景の絵のざらつきを入れる
    touch = blur((np.maximum(body, cover[..., 0]) > 0.04).astype(np.float32), 0.5)[..., None]
    dab = brush(out, 3, 5.0) * 0.6 + out * 0.4
    dab += (dab - blur(dab, 0.6)) * 0.55
    grain = blur(np.random.default_rng(3).normal(0, 1, (H, W)).astype(np.float32), 0.45)
    dab *= 1 + 0.006 * (grain / grain.std())[..., None]
    out = np.clip(out * (1 - touch) + dab * touch, 0, 1)
    return out, info


def cut(out, base, path):
    """描き変えた所だけを切り抜く。境目は、ぼかして背景につなぐ"""
    changed = (np.abs(out - base).max(2) > 0.010).astype(np.uint8)
    changed = cv2.morphologyEx(changed, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    mask = np.clip(blur(cv2.dilate(changed, np.ones((9, 9), np.uint8)).astype(np.float32), 1.0) * 1.6, 0, 1)
    mask[mask < 0.02] = 0
    for width, quality in SIZES:
        height = width * 3 // 2
        top, bottom = (y * width // 1024 for y in (TOP, BOTTOM))
        small = lambda a: a if width == W else cv2.resize(a, (width, bottom - top), interpolation=cv2.INTER_AREA)
        alpha = small(mask)
        rgba = np.zeros((height, width, 4), np.float32)
        rgba[top:bottom] = np.dstack([small(out) * (alpha > 0)[..., None], alpha])
        cv2.imwrite(f'{path}-{width}.webp', (np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, quality])


# ─── 案内板の文字 ───
INK, RIM = (0.10, 0.19, 0.36), 0.38  # 明るい板に、こげ茶の文字


def label(months):
    """1 → 1ヶ月、13 → 1年1ヶ月、24 → 2年"""
    years, rest = divmod(months, 12)
    return (f'{years}年' if years else '') + (f'{rest}ヶ月' if rest else '')


def letters(text, font, box, k=12):
    """板の正面から見た、文字の形（白い所が文字）"""
    from PIL import Image, ImageDraw, ImageFont
    w, h = int(box[0] * k), int(box[1] * k)
    sheet = Image.new('L', (w, h))
    draw = ImageDraw.Draw(sheet)
    for line, middle, tall, wide in ((text, 0.36, 0.50, 0.86), ('Anniversary', 0.79, 0.30, 0.84)):
        size = int(h * tall)
        while draw.textlength(line, font=ImageFont.truetype(font, size)) > w * wide:
            size -= 1
        draw.text((w / 2, h * middle), line, font=ImageFont.truetype(font, size), fill=255, anchor='mm')
    return np.asarray(sheet).astype(np.float32) / 255


def write(picture, quad, months, font):
    """板に、筆で塗ったような文字を入れる。板の木目と木もれ日は、うっすら残す"""
    q = np.array(quad, np.float32)
    box = (np.linalg.norm(q[1] - q[0]), np.linalg.norm(q[3] - q[0]))
    sheet = letters(label(months), font, box)
    h, w = sheet.shape
    q = (q - np.array([0, TOP], np.float32)) * K
    warp = cv2.getPerspectiveTransform(np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32), q * 2)  # 2倍の大きさで置いてから縮める
    ink = cv2.resize(cv2.warpPerspective(sheet, warp, (W * 2, H * 2), flags=cv2.INTER_AREA), (W, H), interpolation=cv2.INTER_AREA)
    lum = picture @ LUM
    x0, y0, x1, y1 = int(q[:, 0].min()), int(q[:, 1].min()), int(q[:, 0].max()), int(q[:, 1].max())
    light = np.clip(blur(lum, 1.0) / np.median(lum[y0:y1, x0:x1]), 0.80, 1.25)[..., None]
    paint_color = np.array(INK, np.float32) * np.clip(0.55 + 0.45 * light, 0.86, 1.10)
    drop = np.roll(ink, (K, K // 2), (0, 1))[..., None]  # 文字のふちの、日のあたる細い線
    out = picture + (1 - picture) * RIM * drop
    return np.clip(out * (1 - ink[..., None] * 0.95) + np.clip(paint_color, 0, 1) * ink[..., None] * 0.95, 0, 1)


def months_of(name):
    """その飾りを使う月（m3 なら 3・15・27・39・51か月、y2 なら 24か月）"""
    count = int(name[1:])
    return [count * 12] if name[0] == 'y' else list(range(count, 60, 12))


if __name__ == '__main__':
    source, target, whole, font = sys.argv[1:5]
    picture, info = paint(source)
    cut(picture, BASE, target)
    for months in months_of(Path(target).name):
        signed = write(picture, info['boards'][0], months, font)
        cut(signed, picture, Path(target).with_name(f'sign-{months}'))
    cv2.imwrite(whole, (signed * 255 + 0.5).astype(np.uint8))
