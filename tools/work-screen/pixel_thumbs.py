"""作業用画面の「場面を変える」に並べる、小さな見本の絵（横 96 × 縦 68 ドット）を、できあがった絵を重ねて作る。
  python3 tools/work-screen/pixel_thumbs.py <絵のフォルダ（public/work-screen）>
pixel_echo.py・pixel_garden.py・pixel_scenes.py・pixel_rooms.py の絵を作り直したら、これも作り直す
"""
import sys
from pathlib import Path

from PIL import Image

W, H = 96, 68
TONE = 'noon'


def main(folder):
    load = lambda name: Image.open(folder / f'{name}.png').convert('RGBA')
    # 場面：見本に使うコマ・空を持ち上げる高さ・地面の下から何ドット目を見本の下のふちにするか
    for scene, cell, rise, low in (('walk', 0, 0, 16), ('muscle', 0, 58, 18), ('training', 5, None, 20), ('running', 0, 0, 16), ('reading', 0, 58, 19), ('study', 3, 58, 28)):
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
        if scene == 'walk':
            lay(load(f'garden-ground-{TONE}'), 0)
        elif scene == 'running':
            lay(load(f'course-{TONE}'), 0)
        elif scene == 'training':
            lay(load('stage-back'), 0)
            lay(load('stage-eq').crop((0, 0, 512, 60)), 38)
            lay(load('stage-floor-1'), 0)
        else:
            lay(load(f'room-{scene}-day'), 0)
        w, h, name = (88, 72, 'echo-walk') if scene == 'walk' else (128, 88, f'scene-{scene}-echo')
        echo = load(name).crop((cell * w, 0, (cell + 1) * w, h))
        full.alpha_composite(echo.crop((max(0, (w - W) // 2), 0, w - max(0, (w - W) // 2), h)), (max(0, (W - w) // 2), 140 - 18 - h))
        full.crop((0, 140 - low - H, W, 140 - low)).convert('RGB').save(folder / f'thumb-{scene}.png', optimize=True)


if __name__ == '__main__':
    main(Path(sys.argv[1]))
