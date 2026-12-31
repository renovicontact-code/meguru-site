"""できあがりの絵を、ページに置く形（WebP）に書き出して、書き出したあとの絵をもう一度開いて確かめる。

  python3 export.py <PNG のフォルダ> <WebP のフォルダ>
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

LIMIT = 40000  # 1枚の大きさの上限（バイト）


def spread(im):
    """透明な所にも、すぐ隣の色を伸ばしておく（圧縮でまわりの色がまざり、ふちが黒ずむのを防ぐ）"""
    color, have = im[..., :3].astype(np.float32), (im[..., 3] > 5).astype(np.float32)
    out, done = color.copy(), have.copy()
    for s in (1, 2, 4, 8, 16, 32, 64):
        w = cv2.GaussianBlur(have, (0, 0), s)
        near = cv2.GaussianBlur(color * have[..., None], (0, 0), s) / np.maximum(w, 1e-6)[..., None]
        fill = (done == 0) & (w > .02)
        out[fill], done[fill] = near[fill], 1
    out[done == 0] = np.median(color[have > 0], 0)
    return np.dstack([np.clip(out + .5, 0, 255), im[..., 3]]).astype(np.uint8)


if __name__ == '__main__':
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    target.mkdir(parents=True, exist_ok=True)
    total = 0
    for side in ('right', 'left'):
        for k in range(4):
            for light in ('shade', 'sun'):
                name = f'{side}-{k}-{light}'
                im = np.asarray(Image.open(source / f'{name}.png'))
                for quality in range(92, 60, -4):
                    Image.fromarray(spread(im)).save(target / f'{name}.webp', quality=quality, alpha_quality=100, method=6)
                    size = (target / f'{name}.webp').stat().st_size
                    if size <= LIMIT:
                        break
                back = np.asarray(Image.open(target / f'{name}.webp').convert('RGBA'), float)
                a = im[..., 3]
                off = np.abs((im[..., :3] - back[..., :3]) * (a[..., None] / 255)).max(2)  # 見える色のずれ（0〜255）
                print(f'{name}.webp  {size / 1000:.1f}KB  品質{quality}  色のずれ 平均{off[a > 8].mean():.1f}・ふち{off[(a > 8) & (a < 247)].mean():.1f}  透明さのずれ 最大{np.abs(a - back[..., 3]).max():.0f}')
                total += size
    json.dump(json.load(open(source / 'info.json')), open(target / 'info.json', 'w'), ensure_ascii=False, indent=1)
    print(f'合計 {total / 1000:.0f}KB')
