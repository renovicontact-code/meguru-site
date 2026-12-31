"""亀を正しい所に置くための数字を、描いた絵から測って、絵の隣の info.json にまとめる。日当たりの地図も隣に置く。

  python3 measure.py <描いた npz のフォルダ> <WebP のフォルダ> <light-lawn.json>

数字はどれも、絵（720×312）の画素。
"""
import json
import re
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np

from finish import ANCHOR, HEIGHT, LENGTH, UNIT, WIDTH

METRES = 0.24  # 亀の長さ（鼻先からしっぽの先まで）


def pose(path):
    z = np.load(path)
    solid = cv2.resize(np.clip(z['sky'][..., 3], 0, 1).astype(np.float32), (WIDTH, HEIGHT), interpolation=cv2.INTER_AREA) > .5
    cols, rows = np.nonzero(solid.any(0))[0], np.nonzero(solid.any(1))[0]
    low = np.where(solid.any(0), HEIGHT - 1 - np.argmax(solid[::-1], axis=0), 0)  # 列ごとの、体のいちばん下
    feet = []
    for a, b in ((cols[0] + 30, ANCHOR[0]), (ANCHOR[0], cols[-1] - 30)):  # 手前の足は、体の左側と右側に1本ずつ
        x = a + int(np.argmax(low[a:b]))
        feet.append([int(x), int(low[x])])
    return {'body': [int(cols[0]), int(rows[0]), int(cols[-1]), int(rows[-1])], 'nearFeet': feet, 'eye': [round(float(v)) for v in z['eye'][0][:2]]}


if __name__ == '__main__':
    raw, target, light = (Path(p) for p in sys.argv[1:4])
    poses = {f'{side}-{k}': pose(raw / f'{side}-{k}.npz') for side in ('right', 'left') for k in range(4)}
    boxes = np.array([p['body'] for p in poses.values()])
    info = {
        'width': WIDTH, 'height': HEIGHT,
        'anchor': list(ANCHOR),  # 庭に置くときに合わせる点：[体のまん中の x, 地面の高さ y]
        'centreX': ANCHOR[0], 'groundY': ANCHOR[1],
        'length': LENGTH, 'metres': METRES, 'pixelsPerMetre': round(LENGTH / METRES),
        'topY': int(boxes[:, 1].min()), 'nearFeetY': int(boxes[:, 3].max()),
        'unit': UNIT,
        'steps': 4, 'year1': 'right', 'year2': 'left',
        'file': '{right|left}-{0..3}-{shade|sun}.webp', 'light': light.name,
        'poses': poses,
    }
    text = json.dumps(info, ensure_ascii=False, indent=1)
    # 数字の並びは1行に（目で読みやすいように）
    text = re.sub(r'\[\s+([^\[\]{}]*?)\s+\]', lambda m: '[' + re.sub(r'\s+', ' ', m.group(1)) + ']', text)
    text = re.sub(r'\[\s*(\[[^\]]*\]),\s*(\[[^\]]*\])\s*\]', r'[\1, \2]', text)
    (target / 'info.json').write_text(text + '\n')
    shutil.copy(light, target / light.name)
    print(text)
