"""庭の絵から、芝生のどこに、どのくらい日が当たっているか（0〜1）を読み取る。

  python3 lightmap.py <出力フォルダ>

日なたの芝は「明るくて、黄色い」、日かげの芝は「暗くて、青みのある緑」。奥と手前では塗られている明るさが違うので、
高さごとに「いちばん暗い芝」と「いちばん明るい芝」を測って、そのあいだのどこにいるかを 0〜1 にする。
石・花・池は芝ではないので、まわりの芝の値で埋める。

  light.json      … 横128×縦192ます（庭の絵 1024×1536 を8画素ごと）。左上から右へ、上から下へ並ぶ
  light-lawn.json … 亀が歩く芝生のところだけを、1ますを1文字（0〜9、a〜z の36段）で書いた、軽いもの
  light.png       … 同じものを、目で確かめる絵
  light-check.png … 芝生のところの、庭の絵（上）と日当たり（下）を並べたもの。明るいすじが白く、暗いすじが黒ければよい
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

ART = Path(__file__).resolve().parent.parent.parent / 'public/meguru/assets/morning-garden-3072.webp'
COLS, ROWS, CELL = 128, 192, 8
TOP = 900  # これより上は、縁側と池の奥（亀は歩かない）
LAWN = (128, 190)  # 軽いほうに入れる行（絵の y=1024〜1520）


def ease(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def fill(value, sure, sx, sy):
    """芝だけを数えて、なめらかにならす（芝でない所は、まわりから埋まる）"""
    k = dict(ksize=(0, 0), sigmaX=sx, sigmaY=sy)
    return cv2.GaussianBlur(value * sure, **k) / np.maximum(cv2.GaussianBlur(sure, **k), 1e-4)


def sunlit():
    im = cv2.imread(str(ART)).astype(np.float32) / 255
    im = cv2.resize(im, (1024, 1536), interpolation=cv2.INTER_AREA)[..., ::-1]
    near = cv2.GaussianBlur(im, (0, 0), 2.2)
    r, g, b = np.moveaxis(near, 2, 0)
    lum = .299 * r + .587 * g + .114 * b
    lawn = ((g > b * 1.45) & (g > r * .84) & (lum > .14)).astype(np.float32)  # 石は灰色、花は青、木は赤っぽい
    lawn = cv2.erode(lawn, np.ones((5, 5), np.uint8))
    lawn[:TOP] *= .02
    dark, bright = np.zeros(1536, np.float32), np.zeros(1536, np.float32)
    for y in range(1536):
        rows = slice(max(TOP, y - 60), max(TOP + 60, y + 60))
        seen = lum[rows][lawn[rows] > .5]
        dark[y], bright[y] = np.percentile(seen, 22), np.percentile(seen, 97.5)
    dark, bright = (cv2.GaussianBlur(v[:, None], (0, 0), sigmaX=1, sigmaY=40) for v in (dark, bright))
    share = (lum - dark) / (bright - dark)
    warm = ease((r - .93 * g) / np.maximum(g, .05), -.20, .06)  # 日なたでは、赤が緑に追いつく
    return np.clip(share, 0, 1.1) * (.62 + .38 * warm), lawn + 1e-3


def soft_ends(x, a, b, knee=.10):
    """a〜b を、まっすぐ 0〜1 に伸ばす（端だけ、なめらかに）。うすい日ざしも、うすいまま残る"""
    t = (x - a) / (b - a)
    low = np.where(t < knee, np.maximum(t + knee, 0) ** 2 / (4 * knee), t)
    high = 1 - np.where(1 - low < knee, np.maximum(1 - low + knee, 0) ** 2 / (4 * knee), 1 - low)
    return np.clip(high, 0, 1)


def light():
    """1024×1536 の、日当たり 0〜1。亀の大きさ（長さ45〜70、高さ20〜30画素）にならしてある"""
    lit, lawn = sunlit()
    return soft_ends(fill(lit, lawn, 9, 5.5), .10, .88)  # 光のすじは横に長いので、たてのぼかしは細めに


if __name__ == '__main__':
    out = Path(sys.argv[1])
    grid = cv2.resize(light().astype(np.float32), (COLS, ROWS), interpolation=cv2.INTER_AREA)
    values = np.round(np.clip(grid, 0, 1), 2)
    json.dump({'cols': COLS, 'rows': ROWS, 'cell': CELL, 'light': [round(float(v), 2) for v in values.ravel()]}, open(out / 'light.json', 'w'), separators=(',', ':'))
    digits = '0123456789abcdefghijklmnopqrstuvwxyz'
    rows = [''.join(digits[int(round(v * 35))] for v in line) for line in np.clip(grid[LAWN[0]:LAWN[1]], 0, 1)]
    json.dump({'cols': COLS, 'rows': len(rows), 'cell': CELL, 'top': LAWN[0] * CELL, 'max': 35, 'light': rows}, open(out / 'light-lawn.json', 'w'), indent=0)
    cv2.imwrite(str(out / 'light.png'), (np.clip(cv2.resize(grid, (1024, 1536), interpolation=cv2.INTER_CUBIC), 0, 1) * 255 + .5).astype(np.uint8))
    top, end = LAWN[0] * CELL, LAWN[1] * CELL
    paint = cv2.resize(cv2.imread(str(ART)), (1024, 1536), interpolation=cv2.INTER_AREA)[top:end]
    seen = cv2.resize(grid, (1024, 1536), interpolation=cv2.INTER_CUBIC)[top:end]
    cv2.imwrite(str(out / 'light-check.png'), np.vstack([paint, np.repeat((np.clip(seen, 0, 1) * 255 + .5).astype(np.uint8)[..., None], 3, 2)]))
    for f in ('light.json', 'light-lawn.json'):
        print(f, (out / f).stat().st_size, 'bytes')
