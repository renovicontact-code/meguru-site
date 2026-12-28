"""すみかを開いたときに見せる「ひとりの時間」の絵（Drive の「オフの時」の絵）を、サイト用に変換する。
  python3 -I tools/echo-art/off_time.py <もとの PNG のフォルダ> <public フォルダ>
もとの PNG の名前：<first|forest|animal|dragon|spirit>_<生命力の範囲>_<番号>.png
出力：public/echo-art/off/<相棒>-<段階>-<番号>.webp（段階は、はじめのドラゴンが生命力の範囲、幼児期が 1〜3）

ふれると、いつもの絵にその場で入れ替わる。位置と大きさがずれて見えないように、いつもの絵と同じ縦横の枠に置き、足もとの高さをそろえる。
生命力 25％以下は、もとの絵が「通常と共通」なので変換しない（サイトでも、いつもの絵のまま）。
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

LEVELS = {'76-100': '1', '51-75': '2', '26-50': '3'}
FIRST = {'100': 'dragon-vitality-100-egg', '76-99': 'dragon-vitality-76-99', '51-75': 'dragon-vitality-51-75', '26-50': 'dragon-vitality-26-50'}
# もとの絵の枠の幅（この幅の絵は、いつもの絵と同じ縮尺で描かれている）
BASE = {'first': 1351, 'forest': 1254, 'dragon': 1254, 'spirit': 1254, 'animal': 1335}
# 枠の形が違う絵は縮尺も違う。頭の大きさが、いつもの絵に近くなる倍率（はみ出すときは、はみ出さないところまで縮める）
SCALE = {'animal_26-50_01': .88, 'animal_26-50_03': .92, 'animal_51-75_08': 1.1, 'animal_76-100_08': 1.1, 'spirit_26-50_03': .93}
MARGIN = 3


def ink(image):
    return image.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()


def convert(job):
    source, public = job
    who, band, number = source.stem.split('_')
    if band == '25below':
        return None
    usual = public / (f'meguru/assets/illustrations/{FIRST[band]}.webp' if who == 'first' else f'echo-art/infant/{who}-{LEVELS[band]}.webp')
    level = band if who == 'first' else LEVELS[band]
    base = Image.open(usual).convert('RGBA')
    W, H = base.size
    feet = ink(base)[3]
    art = Image.open(source).convert('RGBA')
    box = ink(art)
    art = art.crop(box)
    k = W / BASE[who] * SCALE.get(source.stem, 1)
    k = min(k, (W - 2 * MARGIN) / art.width, (H - 2 * MARGIN) / art.height if who == 'first' else (feet - MARGIN) / art.height)
    size = (round(art.width * k), round(art.height * k))
    art = art.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')
    # 左右は、もとの枠の中の位置のまま（枠からはみ出さない範囲で）
    center = (box[0] + box[2]) / 2 / Image.open(source).width * W
    x = round(min(W - MARGIN - size[0], max(MARGIN, center - size[0] / 2)))
    y = max(MARGIN, feet - size[1])
    out = Image.new('RGBA', (W, H))
    out.paste(art, (x, y))
    target = public / 'echo-art/off' / f'{who}-{level}-{number}.webp'
    target.parent.mkdir(parents=True, exist_ok=True)
    out.save(target, quality=84 if who == 'first' else 88, method=6, alpha_quality=95)
    return target.name, target.stat().st_size, round(k * BASE[who] / W, 3), feet - (y + size[1])


if __name__ == '__main__':
    jobs = [(path, Path(sys.argv[2])) for path in sorted(Path(sys.argv[1]).glob('*.png'))]
    with ProcessPoolExecutor() as pool:
        done = [item for item in pool.map(convert, jobs) if item]
    for name, bytes_, k, gap in done:
        if k != 1 or gap:
            print(name, f'倍率 {k}', f'足もとの差 {gap}px')
    print(len(done), '枚', sum(item[1] for item in done) // 1024, 'KB', '最大', max(item[1] for item in done) // 1024, 'KB')
