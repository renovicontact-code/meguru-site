"""作業用画面の相棒の、とちゅうのしぐさ（表情）のコマを作る。

    python3 tools/work-screen/pixel_moods.py <絵のフォルダ（public）> <src/lib> [相棒の名前 …]

場面のふだんの動き（pixel_echo.py）のあいだに、ときどき、びっくりする・うとうとする・笑うなどの、短いお話を 1 つはさむ。
・絵は mood-<場面>.png（1 マスを 1 ピクセルで。横に 16 コマずつ、上の段から順に並べる）
・どのコマを、どの順番で、どれだけ見せるかは、src/lib/work-moods.json に書き出す（相棒の体のつくりごとに 1 つ：hands 手がある ／ wings 手がない竜 ／ egg 卵）
・表の drawn は、絵のしるし。1 体でも描き直すと変わり、絵の URL に付くので、端末に残っている古い絵と、新しい表が組になることはない
お話は、かならず「きっかけ → 気づく → 顔が変わる → にっこり（か、照れる）」の順にする。文字は出さない（しるしは「！」「？」「Z」「♪」・ハート・あせなど。pixel_mood_parts.py）

相棒の絵（pixel_friends.py・pixel_rebels.py・pixel_adolescents.py）か、ふだんの動き（pixel_echo.py）を直したら、ふだんの絵を書き出してから、ここも動かす（ふだんの絵の色を読む）。
名前を書くと、その相棒の絵だけを描き直す。コマの数や順番まで変わっているときは、表を分け合っている、ほかの相棒の絵が合わなくなるので、何も書かずに止まる（名前を書かずに、全員を作り直す）"""
import json
import os
import sys
import zlib

import numpy as np
from PIL import Image

from pixel_echo import NAMES, Roll, Winged, show
from pixel_mood_parts import Reel
from pixel_moods_egg import Egg
from pixel_moods_hands import Hands
from pixel_moods_wings import Wings

MAKERS = {'hands': Hands, 'wings': Wings, 'egg': Egg}
SCENES = ('walk', 'muscle', 'training', 'running', 'reading', 'study')


def kind_of(it):
    return 'egg' if isinstance(it, Roll) else 'wings' if isinstance(it, Winged) else 'hands'


def reels(name):
    """体のつくりと、場面ごとの Reel"""
    it = show(name)
    kind, out = kind_of(it), {scene: Reel() for scene in SCENES}
    maker = MAKERS[kind](it)
    for scene, reel in out.items():
        getattr(maker, scene)(reel)
    return kind, out


def ink(sheet, day):
    """書き出す絵。day … 同じ場面の、ふだんの絵
    ふだんの絵は、近い色を 1 つにまとめて保存してある（FASTOCTREE。同じ箱に入る色は、その平均になる）。お話がはじまる瞬間に毛の色が変わって見えないように、同じ箱の色は、ふだんの絵の色にそろえる"""
    def boxes(colors):
        return [tuple(box) for box in (np.array(colors) >> (5, 4, 5, 5)).tolist()]
    a = np.array(sheet)
    a[a[..., 3] == 0] = 0
    colors, at = np.unique(a.reshape(-1, 4).copy().view(np.uint32), return_inverse=True)
    colors = colors.view(np.uint8).reshape(-1, 4).tolist()
    usual = [color for _, color in day.convert('RGBA').getcolors(256)]
    usual = dict(zip(boxes(usual), usual))
    image = Image.fromarray(at.reshape(a.shape[:2]).astype(np.uint8))
    image.putpalette(bytes(v for color, box in zip(colors, boxes(colors)) for v in usual.get(box, color)), 'RGBA')
    return image


def main():
    public, lib, names = sys.argv[1], sys.argv[2], sys.argv[3:]
    book, table, sheets = os.path.join(lib, 'work-moods.json'), {}, {}

    def file(name, scene, usual=False):
        picture = f'mood-{scene}' if not usual else 'echo-walk' if scene == 'walk' else f'scene-{scene}-echo'
        return os.path.join(public, 'work-screen', '' if name == 'first' else name, picture + '.png')
    if names:
        with open(book, encoding='utf-8') as f:
            table = json.load(f)
    for name in names or NAMES:
        kind, made = reels(name)
        for scene, m in made.items():
            entry = table.setdefault(kind, {}).setdefault(scene, {'cells': len(m.cells), 'drawn': '', 'moods': m.moods})
            if (entry['cells'], entry['moods']) != (len(m.cells), m.moods):
                sys.exit(f'{name} の {scene} は、コマの数か順番が、表とちがう。何も書かずに止めた（名前を書かずに、全員を作り直す）')
            with Image.open(file(name, scene, True)) as day:
                sheets[file(name, scene)] = ink(m.sheet(), day)
    for path, image in sheets.items():
        image.save(path, optimize=True)
    kinds = [(name, kind_of(show(name))) for name in NAMES]
    for kind, scenes in table.items():
        for scene, entry in scenes.items():
            mark = 0
            for name in (name for name, own in kinds if own == kind):
                with open(file(name, scene), 'rb') as f:
                    mark = zlib.crc32(f.read(), mark)
            entry['drawn'] = f'{mark:08x}'
    with open(book, 'w', encoding='utf-8') as f:
        json.dump(table, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')


if __name__ == '__main__':
    main()
