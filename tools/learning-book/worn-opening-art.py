"""学びのページを開くときの演出（物語の本がひらく動き）で使う、古びた学びの書の絵を作る。

物語の本の絵（public/meguru/opening/）はきれいな本しかないので、生命力 51％未満の古びた本の絵
（public/echo-archive/learning-book-*.webp）から、同じ形の絵を作る。

  learning-book-front-worn.webp  正面から見た表紙（左の 9.556％は背）。
      斜めに置いた古びた表紙（learning-book-cover.webp）の表と背を、それぞれ四隅を合わせて正面へ引きのばす。
      形（アルファ）は物語の表紙（book-cover.webp）のものをそのまま使い、表紙の切り抜きや影がずれないようにする。
  learning-book-inside-worn.webp 表紙の裏の見返し（ひらいた本の左半分と同じ位置・大きさ）。
      古びたひらいた本（learning-book-open.webp）に、物語の見返しとひらいた本の明るさの比をかけて、見返しの柄を写す。
      （古びたひらいた本は、物語のひらいた本と同じ形に描かれている）

使い方：python3 tools/learning-book/worn-opening-art.py （app/ で実行）
必要なもの：opencv-python, numpy, Pillow
"""
import os

import cv2
import numpy as np
from PIL import Image

PUBLIC = os.path.join(os.path.dirname(__file__), '..', '..', 'public')
OPENING = os.path.join(PUBLIC, 'meguru', 'opening')
ARCHIVE = os.path.join(PUBLIC, 'echo-archive')

# 斜めに置いた古びた表紙（472×571）の上の、表（金のふちの外側）と背の四隅（左上・右上・右下・左下）
WORN_FACE = [[80, 15], [456, 9], [461, 520], [85, 523]]
WORN_SPINE = [[15, 24], [81, 16], [86, 523], [19, 530]]
SPINE = 0.09556
FRONT_SIZE = (777, 997)


def read(path):
    return cv2.imread(path, cv2.IMREAD_UNCHANGED).astype(np.float32)


def front_cover():
    clean = read(os.path.join(OPENING, 'book-cover.webp'))
    worn = read(os.path.join(ARCHIVE, 'learning-book-cover.webp'))
    h, w = clean.shape[:2]
    sp = round(w * SPINE)
    premultiplied = worn.copy()
    premultiplied[:, :, :3] *= premultiplied[:, :, 3:4] / 255

    def warp(src, dst):
        matrix = cv2.getPerspectiveTransform(np.float32(src), np.float32(dst))
        return cv2.warpPerspective(premultiplied, matrix, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

    out = warp(WORN_FACE, [[sp, 0], [w, 0], [w, h], [sp, h]])
    spine = warp(WORN_SPINE, [[0, 0], [sp + 2, 0], [sp + 2, h], [0, h]])
    out[:, :sp + 1] = spine[:, :sp + 1]
    alpha = out[:, :, 3:4]
    rgb = np.where(alpha > 1, out[:, :, :3] * 255 / np.maximum(alpha, 1), 0)
    # 物語の表紙の形のうち、引きのばした絵が届かないふちは、となりの色でうめる
    valid = (alpha[:, :, 0] > 200).astype(np.uint8)
    filled = rgb.copy()
    for _ in range(40):
        weight = valid.astype(np.float32)
        total = cv2.blur(filled * weight[:, :, None], (3, 3))
        count = cv2.blur(weight, (3, 3))
        grow = (count > 0) & (valid == 0)
        filled[grow] = total[grow] / count[grow][:, None]
        valid = np.maximum(valid, grow.astype(np.uint8))
    rgb = np.where(alpha > 200, rgb, filled)
    result = np.dstack([rgb, clean[:, :, 3]]).clip(0, 255).astype(np.uint8)
    image = Image.fromarray(cv2.cvtColor(result, cv2.COLOR_BGRA2RGBA)).resize(FRONT_SIZE, Image.LANCZOS)
    image.save(os.path.join(ARCHIVE, 'learning-book-front-worn.webp'), 'WEBP', quality=84, method=6)


def inside_cover():
    inside = read(os.path.join(OPENING, 'book-inside.webp'))
    clean_open = read(os.path.join(OPENING, 'book-open.webp'))
    worn_open = read(os.path.join(ARCHIVE, 'learning-book-open.webp'))
    h, w = clean_open.shape[:2]
    left = inside.shape[1]
    worn = cv2.resize(worn_open, (w, h), interpolation=cv2.INTER_CUBIC)[:, :left, :3]
    ratio = np.clip((inside[:, :, :3] + 8) / (clean_open[:h, :left, :3] + 8), 0.35, 1.8)
    result = np.dstack([(worn * ratio).clip(0, 255), inside[:, :, 3]]).astype(np.uint8)
    image = Image.fromarray(cv2.cvtColor(result, cv2.COLOR_BGRA2RGBA))
    image.save(os.path.join(ARCHIVE, 'learning-book-inside-worn.webp'), 'WEBP', quality=82, method=6)


if __name__ == '__main__':
    front_cover()
    inside_cover()
