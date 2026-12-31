"""できあがりの確かめ：ファイルの大きさ、絵の四角いふち（0 のはず）、体の範囲、2枚のずれ、りんかくの光の輪。

  python3 check.py
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

D = Path(__file__).resolve().parent.parent / 'out/webp'
F = D.parent.parent / 'work/final'
info = json.load(open(D / 'info.json'))
print({k: v for k, v in info.items() if k != 'poses'})
total = 0
for side in ('right', 'left'):
    for k in range(4):
        a, b = (np.asarray(Image.open(D / f'{side}-{k}-{n}.webp').convert('RGBA'), np.float32) / 255 for n in ('shade', 'sun'))
        z = np.load(F / f'{side}-{k}.npz'); body = cv2.resize(np.clip(z['sky'][..., 3], 0, 1).astype(np.float32), (720, 312), interpolation=cv2.INTER_AREA)
        core = cv2.erode((body > .98).astype(np.uint8), np.ones((3, 3))) > 0
        solid = core & (a[..., 3] > .98)
        size = [(D / f'{side}-{k}-{n}.webp').stat().st_size for n in ('shade', 'sun')]; total += sum(size)
        edge = [max(i[0, :, 3].max(), i[-1, :, 3].max(), i[:, 0, 3].max(), i[:, -1, 3].max()) for i in (a, b)]
        cols, rows = np.nonzero((body > .5).any(0))[0], np.nonzero((body > .5).any(1))[0]
        # 体の内側では、どちらも同じ透明さか（葉でぬいた所も同じ形か）
        cut = np.abs(a[..., 3] - b[..., 3])[core & (np.arange(312)[:, None] < 225)]
        # りんかく：外から2画素の色と、4画素内側の色の明るさの差（光の輪があると、大きくプラスになる）
        L = np.array([.299, .587, .114]); lum = [cv2.GaussianBlur((i[..., :3] @ L).astype(np.float32), (0, 0), .6) for i in (a, b)]
        d = cv2.distanceTransform((a[..., 3] > .5).astype(np.uint8), cv2.DIST_L2, 5); up = np.arange(312)[:, None] < 200
        ring = [(float(l[(d > 0) & (d < 2) & up & (body > .3)].mean()), float(l[(d > 5) & (d < 8) & up & (body > .9)].mean())) for l in lum]
        print(f'{side}-{k}  {size[0]/1000:.1f}KB {size[1]/1000:.1f}KB  絵の四角いふちの透明さ {edge[0]:.3f} {edge[1]:.3f}  体 x{cols[0]}〜{cols[-1]} y{rows[0]}〜{rows[-1]}  2枚の透明さの差 最大{cut.max():.3f}  ふち/内側の明るさ 日かげ {ring[0][0]:.2f}/{ring[0][1]:.2f} 日なた {ring[1][0]:.2f}/{ring[1][1]:.2f}')
print('合計', round(total / 1000), 'KB')
