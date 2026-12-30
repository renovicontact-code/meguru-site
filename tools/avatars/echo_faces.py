"""アイコン用の顔の切り抜きを作る。

    python3 tools/avatars/echo_faces.py [絵の名前 …]

絵の真ん中ではなく、顔が真ん中にくるように切り抜く。
数字は「顔の真ん中の x, y・切り抜く正方形の一辺」で、どれも元の絵の長いほうの辺を 100 としたもの（目と口・耳や角の付け根までが、丸の中に入る大きさ）。
絵を足したときは、ここに 1 行足して動かす。"""
import os
import sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(HERE, '..', '..', 'public')
OUT = os.path.join(PUBLIC, 'meguru/assets/avatars')
BACK = (32, 37, 65)
SIZE = 256

INFANT = {'forest': (46, 50, 62), 'animal': (64, 45, 66), 'dragon': (50, 40, 70), 'spirit': (49, 48, 62)}
REBEL = {
    'genjuu': (56, 36, 58), 'genso': (57, 39, 62), 'hana': (55, 42, 56), 'hireshippo': (81, 38, 46), 'hoshi': (40, 36, 54), 'kamen': (62, 38, 52),
    'kodachi': (58, 42, 58), 'marumoko': (56, 36, 62), 'moujuu': (71, 34, 58), 'mushi': (56, 34, 44), 'ryujin': (53, 27, 54), 'tsuno': (41, 37, 56),
}
ADOLESCENT = {
    'genjuu-experience': (75, 52, 45), 'genjuu-financial': (45, 38, 45), 'genjuu-human': (42, 44, 55), 'genjuu-relationship': (46, 29, 48),
    'genso-experience': (56, 38, 53), 'genso-financial': (53, 39, 62), 'genso-human': (75, 40, 64), 'genso-relationship': (53, 35, 59),
    'hana-experience': (61, 43, 64), 'hana-financial': (57, 44, 64), 'hana-human': (56, 40, 64), 'hana-relationship': (38, 47, 64),
    'hireshippo-experience': (50, 48, 62), 'hireshippo-financial': (23, 66, 46), 'hireshippo-human': (39, 32, 45), 'hireshippo-relationship': (59, 36, 48),
    'hoshi-experience': (48, 42, 64), 'hoshi-financial': (55, 27, 57), 'hoshi-human': (58, 34, 51), 'hoshi-relationship': (52, 35, 44),
    'kamen-experience': (40, 53, 64), 'kamen-financial': (60, 37, 62), 'kamen-human': (58, 42, 60), 'kamen-relationship': (65, 40, 64),
    'kodachi-experience': (61, 37, 64), 'kodachi-financial': (64, 35, 64), 'kodachi-human': (40, 46, 64), 'kodachi-relationship': (58, 46, 64),
    'marumoko-experience': (63, 52, 68), 'marumoko-financial': (60, 41, 72), 'marumoko-human': (65, 42, 68), 'marumoko-relationship': (37, 33, 66),
    'moujuu-experience': (71, 31, 55), 'moujuu-financial': (73, 33, 64), 'moujuu-human': (48, 33, 66), 'moujuu-relationship': (57, 26, 50),
    'mushi-experience': (54, 25, 47), 'mushi-financial': (60, 32, 46), 'mushi-human': (75, 39, 48), 'mushi-relationship': (71, 36, 46),
    'ryujin-experience': (55, 34, 51), 'ryujin-financial': (30, 27, 51), 'ryujin-human': (58, 31, 49), 'ryujin-relationship': (52, 41, 46),
    'tsuno-experience': (68, 35, 46), 'tsuno-financial': (56, 25, 44), 'tsuno-human': (53, 28, 49), 'tsuno-relationship': (46, 39, 52),
}
# はじめのドラゴンと卵を抱く姿
FIRST = {
    'echo-dragon-rest': ('dragon-vitality-0-25', (63, 52, 40)), 'echo-dragon-sit': ('dragon-vitality-26-50', (60, 35, 50)), 'echo-dragon-wings': ('dragon-vitality-51-75', (43, 27, 50)),
    'echo-dragon-smile': ('dragon-vitality-76-99', (52, 22, 42)), 'echo-dragon-egg': ('dragon-vitality-100-egg', (52, 24, 44)),
}


def cut(source, place):
    """顔が真ん中にくる正方形。絵の外にはみ出した分は、背景の色になる"""
    art = Image.open(source).convert('RGBA')
    x, y, side = (v * max(art.size) / 100 for v in place)
    box = tuple(round(v) for v in (x - side / 2, y - side / 2, x + side / 2, y + side / 2))
    face = art.crop(box).resize((SIZE, SIZE), Image.LANCZOS)
    out = Image.new('RGBA', face.size, BACK + (255,))
    out.alpha_composite(face)
    return out.convert('RGB')


def jobs():
    for folder, table in (('infant', INFANT), ('rebel', REBEL), ('adolescent', ADOLESCENT)):
        for name, place in table.items():
            yield name, f'echo-art/{folder}/{name}-1.webp', f'echo-art/{name}.webp', place
    for name, (art, place) in FIRST.items():
        yield name, f'meguru/assets/illustrations/{art}.webp', f'{name}.webp', place


def main():
    want = set(sys.argv[1:])
    for name, source, target, place in jobs():
        if not want or name in want:
            cut(os.path.join(PUBLIC, source), place).save(os.path.join(OUT, target), quality=88, method=6)


if __name__ == '__main__':
    main()
