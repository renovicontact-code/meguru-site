"""描いた飾りを仕上げる：影の濃さと色を芝生になじませ、WebP にする。

  python3 finish.py <描いた.png> <出力.webp> [確認用の合成.png]
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'public/meguru/assets'


def finish(src, out, check=None):
    im = cv2.imread(src, cv2.IMREAD_UNCHANGED).astype(np.float32) / 65535
    bgr, a = im[..., :3], im[..., 3]
    light = bgr.max(2)
    # 影だけの場所は真っ黒で返ってくる。まわりの芝生と同じ、緑がかったやわらかい影にする
    solid = np.clip((light - 0.004) / 0.03, 0, 1)
    solid = np.maximum(solid, np.clip((a - 0.93) / 0.05, 0, 1))
    bgr = bgr * solid[..., None] + np.array([0.05, 0.10, 0.07], np.float32) * (1 - solid[..., None])
    a = a * (0.95 + 0.05 * solid)
    a[a < 0.012] = 0
    # 背景の絵は、筆で塗ったような平らな面と、少し締まった輪郭でできている。それに寄せる
    flat = cv2.bilateralFilter(bgr, 7, 0.10, 3)
    soft = cv2.GaussianBlur(flat, (0, 0), 1.6)
    bgr = np.clip(flat + (flat - soft) * 0.45, 0, 1)
    # 提灯・電球・ろうそくのまわりの、光のにじみ（飾りの後ろに重ねる）
    k = im.shape[1] / 1024
    yy, xx = np.mgrid[0:im.shape[0], 0:im.shape[1]].astype(np.float32)
    glow = np.zeros_like(a)
    for x, y, r in json.load(open(src + '.json')):
        d2 = ((xx - x * k) ** 2 + (yy - y * k) ** 2) / (r * k) ** 2
        glow = 1 - (1 - glow) * (1 - 0.62 * np.exp(-d2 * 5.5))
    warm = np.array([0.58, 0.86, 1.0], np.float32)
    both = a + glow * (1 - a)
    bgr = (bgr * a[..., None] + warm * (glow * (1 - a))[..., None]) / np.maximum(both, 1e-4)[..., None]
    a = both
    size = (1280, 1920)
    pre = np.dstack([bgr * a[..., None], a])
    if (pre.shape[1], pre.shape[0]) != size:
        pre = cv2.resize(pre, size, interpolation=cv2.INTER_AREA if pre.shape[1] > size[0] else cv2.INTER_CUBIC)
    a = np.clip(pre[..., 3], 0, 1)
    bgr = np.clip(pre[..., :3] / np.maximum(a, 1e-4)[..., None], 0, 1) * (a > 0)[..., None]
    rgba = (np.dstack([bgr, a]) * 255 + 0.5).astype(np.uint8)
    cv2.imwrite(out, rgba, [cv2.IMWRITE_WEBP_QUALITY, 84])
    if check:
        base = cv2.imread(str(ROOT / 'morning-garden.webp')).astype(np.float32) / 255
        base = cv2.resize(base, size, interpolation=cv2.INTER_CUBIC)
        cv2.imwrite(check, ((base * (1 - a[..., None]) + bgr * a[..., None]) * 255).clip(0, 255).astype(np.uint8))


if __name__ == '__main__':
    finish(*sys.argv[1:4])
