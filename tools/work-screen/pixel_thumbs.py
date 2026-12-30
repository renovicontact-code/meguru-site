"""作業用画面の「場面を変える」に並べる、小さな見本の絵（横 96 × 縦 76 ドット。エコーに合わせて 1 ドットを 2 × 2 に分ける）を、できあがった絵を重ねて作る。
  python3 tools/work-screen/pixel_thumbs.py <絵のフォルダ（public/work-screen）>
相棒ごとの絵（絵のフォルダの中の egg・forest・kodachi など）の見本も、それぞれのフォルダに作る。thumb-front.png は「キャラを変える」に並べる、正面を向いた絵
pixel_echo.py・pixel_garden.py・pixel_rooms.py の絵を作り直したら、これも作り直す
"""
import sys
from pathlib import Path

from PIL import Image

from pixel_echo import FRIENDS, NAMES

W, H = 96, 76
D = 2
TONE = 'noon'


# 手がない相棒は、筋トレ・トレーニングのコマの並びがちがう
HANDS_FREE = {'muscle': 9, 'training': 17}


def main(folder, friend='.'):
    hands_free = friend == 'egg' or friend != '.' and FRIENDS[friend].handless
    load = lambda name: Image.open(folder / f'{name}.png').convert('RGBA')
    # 場面：見本に使うコマ・空を持ち上げる高さ・地面の下から何ドット目を見本の下のふちにするか
    for scene, cell, rise, low in (('walk', 0, 0, 16), ('front', 1, 0, 16), ('muscle', 0, 58, 18), ('training', 5, None, 20), ('running', 0, 0, 16), ('reading', 0, 58, 19), ('study', 3, 58, 28)):
        cell = HANDS_FREE.get(scene, cell) if hands_free else cell
        full = Image.new('RGBA', (W, 140), '#120a28')

        def lay(image, bottom, shift=0):
            x = W // 2 - image.width // 2 - shift
            while x > 0:
                x -= image.width
            while x < W:
                full.paste(image, (x, 140 - bottom - image.height), image)
                x += image.width

        if rise is not None:
            for layer, bottom in (('sky', 28), ('cloud', 74), ('far', 27), ('mid', 26)):
                lay(load(f'garden-{layer}-{TONE}'), bottom + rise)
        if scene in ('walk', 'front'):
            lay(load(f'garden-ground-{TONE}'), 0)
        elif scene == 'running':
            lay(load(f'course-{TONE}'), 0)
        elif scene == 'training':
            lay(load('stage-back'), 0)
            lay(load('stage-eq').crop((0, 0, 512, 60)), 38)
            lay(load('stage-floor-1'), 0)
        else:
            lay(load(f'room-{scene}-day'), 0)
        w, h, name = (88, 72, 'echo-walk' if scene == 'walk' else 'echo-turn') if scene in ('walk', 'front') else (128, 88, f'scene-{scene}-echo')
        full = full.resize((W * D, 140 * D), Image.NEAREST)
        echo = load(f'{friend}/{name}').crop((cell * w * D, 0, (cell + 1) * w * D, h * D))
        side = max(0, (w - W) // 2) * D
        full.alpha_composite(echo.crop((side, 0, w * D - side, h * D)), (max(0, (W - w) // 2) * D, (140 - 18 - h) * D))
        full.crop((0, (140 - low - H) * D, W * D, (140 - low) * D)).convert('RGB').save(folder / friend / f'thumb-{scene}.png', optimize=True)


if __name__ == '__main__':
    for name in ('.', *(name for name in NAMES if name != 'first')):
        main(Path(sys.argv[1]), name)
