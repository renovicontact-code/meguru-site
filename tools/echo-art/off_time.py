"""すみかを開いたときに見せる「ひとりの時間」の絵（Drive の「オフの時」の絵）を、サイト用に変換する。
  python3 -I tools/echo-art/off_time.py <もとの PNG のフォルダ> <public フォルダ>
もとの PNG の名前：<first|幼児期の形態|反抗期のタイプ|思春期のタイプ-資産>_<生命力の範囲>_<番号>.png（例：forest_76-100_01.png、kodachi_26-50_03.png、kodachi-human_51-75_10.png）
出力：public/echo-art/off/<相棒>-<段階>-<番号>.webp（段階は、はじめのドラゴンが生命力の範囲、ほかは 1〜3）

ふれると、いつもの絵にその場で入れ替わる。位置と大きさがずれて見えないように、いつもの絵と同じ縦横の枠に置き、足もとの高さをそろえる。
先に、いつもの絵（反抗期と思春期は tools/echo-art/usual.py）を変換しておく。
生命力 25％以下は、もとの絵が「通常と共通」なので変換しない（サイトでも、いつもの絵のまま）。
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

LEVELS = {'76-100': '1', '51-75': '2', '26-50': '3'}
FIRST = {'100': 'dragon-vitality-100-egg', '76-99': 'dragon-vitality-76-99', '51-75': 'dragon-vitality-51-75', '26-50': 'dragon-vitality-26-50'}
# もとの絵の枠の幅（この幅の絵は、いつもの絵と同じ縮尺で描かれている）
INFANT = {'forest': 1254, 'dragon': 1254, 'spirit': 1254, 'animal': 1335}
REBEL = {'kodachi': 1254, 'mushi': 1199, 'hana': 1254, 'moujuu': 1335, 'genjuu': 1254, 'marumoko': 1335, 'ryujin': 1254, 'hireshippo': 1254, 'tsuno': 1402, 'genso': 1254, 'kamen': 1254, 'hoshi': 1155}
ADOLESCENT = {'marumoko-relationship': 1335, 'moujuu-experience': 1402, 'moujuu-financial': 1335, 'hoshi-financial': 1186, 'hoshi-human': 1212, 'tsuno-human': 1402, 'tsuno-relationship': 1312}  # ほかは 1254
BASE = {'first': 1351, **INFANT, **REBEL, **ADOLESCENT}
# 枠の形が違う絵は縮尺も違う。頭の大きさが、いつもの絵に近くなる倍率（はみ出すときは、はみ出さないところまで縮める）
SCALE = {'animal_26-50_01': .88, 'animal_26-50_03': .92, 'animal_51-75_08': 1.1, 'animal_76-100_08': 1.1, 'spirit_26-50_03': .93,
         'kodachi_76-100_04': 1.12, 'hana_76-100_04': 1.15, 'hoshi_26-50_02': .87}
MARGIN = 3


def ink(image):
    return image.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()


def without_haze(image):
    """背景を抜いたときに残った、うすいもやを消す（絵のまわりの光は残し、絵から離れるほど透明にする）"""
    alpha = image.getchannel('A')
    small = (max(1, image.width // 4), max(1, image.height // 4))
    near = alpha.point(lambda v: 255 if v > 127 else 0).resize(small, Image.BOX).point(lambda v: 255 if v > 90 else 0)
    heavy = sum(alpha.histogram()[1:60]) > .15 * image.width * image.height  # もやが多い絵は、輪郭のすぐそばまで消す
    reach, soft = (3, 1.6) if heavy else (13, 5)
    near = near.filter(ImageFilter.MaxFilter(reach)).filter(ImageFilter.GaussianBlur(soft)).resize(image.size, Image.BICUBIC)
    image.putalpha(ImageChops.multiply(alpha, near.point(lambda v: min(255, v * 2))))
    return image


def convert(job):
    source, public = job
    who, band, number = source.stem.split('_')
    if band == '25below':
        return None
    usual = public / (f'meguru/assets/illustrations/{FIRST[band]}.webp' if who == 'first' else f'echo-art/{"adolescent" if "-" in who else "rebel" if who in REBEL else "infant"}/{who}-{LEVELS[band]}.webp')
    level = band if who == 'first' else LEVELS[band]
    base = Image.open(usual).convert('RGBA')
    W, H = base.size
    feet = ink(base)[3]
    art = Image.open(source).convert('RGBA')
    if who in REBEL or '-' in who:
        art = without_haze(art)
    box = ink(art)
    art = art.crop(box)
    base_width = BASE.get(who, 1254)
    k = W / base_width * SCALE.get(source.stem, 1)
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
    return target.name, target.stat().st_size, round(k * base_width / W, 3), feet - (y + size[1])


if __name__ == '__main__':
    jobs = [(path, Path(sys.argv[2])) for path in sorted(Path(sys.argv[1]).glob('*.png'))]
    with ProcessPoolExecutor() as pool:
        done = [item for item in pool.map(convert, jobs) if item]
    for name, bytes_, k, gap in done:
        if k != 1 or gap:
            print(name, f'倍率 {k}', f'足もとの差 {gap}px')
    print(len(done), '枚', sum(item[1] for item in done) // 1024, 'KB', '最大', max(item[1] for item in done) // 1024, 'KB')
