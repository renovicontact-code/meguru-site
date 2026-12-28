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
    'genjuu-experience': (75, 49, 48), 'genjuu-financial': (45, 36, 46), 'genjuu-human': (58, 29, 36), 'genjuu-relationship': (75, 29, 42),
    'genso-experience': (57, 35, 50), 'genso-financial': (54, 36, 52), 'genso-human': (75, 37, 52), 'genso-relationship': (54, 32, 48),
    'hana-experience': (62, 40, 54), 'hana-financial': (57, 39, 52), 'hana-human': (56, 39, 52), 'hana-relationship': (38, 45, 52),
    'hireshippo-experience': (38, 45, 52), 'hireshippo-financial': (39, 42, 52), 'hireshippo-human': (36, 35, 50), 'hireshippo-relationship': (41, 40, 48),
    'hoshi-experience': (43, 38, 54), 'hoshi-financial': (43, 36, 64), 'hoshi-human': (36, 40, 50), 'hoshi-relationship': (52, 31, 42),
    'kamen-experience': (34, 52, 58), 'kamen-financial': (60, 32, 46), 'kamen-human': (61, 39, 56), 'kamen-relationship': (64, 36, 56),
    'kodachi-experience': (59, 33, 56), 'kodachi-financial': (63, 35, 54), 'kodachi-human': (61, 39, 58), 'kodachi-relationship': (57, 42, 58),
    'marumoko-experience': (63, 52, 62), 'marumoko-financial': (59, 40, 62), 'marumoko-human': (64, 40, 58), 'marumoko-relationship': (36, 32, 58),
    'moujuu-experience': (71, 29, 52), 'moujuu-financial': (72, 31, 54), 'moujuu-human': (48, 32, 56), 'moujuu-relationship': (57, 25, 42),
    'mushi-experience': (60, 38, 42), 'mushi-financial': (60, 31, 40), 'mushi-human': (75, 39, 42), 'mushi-relationship': (71, 35, 44),
    'ryujin-experience': (61, 29, 54), 'ryujin-financial': (51, 26, 40), 'ryujin-human': (40, 25, 42), 'ryujin-relationship': (76, 32, 50),
    'tsuno-experience': (67, 34, 42), 'tsuno-financial': (42, 49, 54), 'tsuno-human': (52, 28, 44), 'tsuno-relationship': (46, 41, 52),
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
