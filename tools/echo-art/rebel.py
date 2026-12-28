"""反抗期の「いつもの絵」（Drive「2 反抗期」の 01〜06）を、サイト用に変換する。
  python3 -I tools/echo-art/rebel.py <もとの PNG のフォルダ> <public フォルダ> [タイプ …]
もとの PNG の名前：<タイプ>_<1|2|3|4|smile|think>.png（1＝生命力100％、2＝75％以下、3＝50％以下、4＝25％以下、smile＝笑顔、think＝考えている表情）
出力：public/echo-art/rebel/<タイプ>-<同じ>.webp

長いほうの辺を 720px にする。1つのタイプの絵は、どれも生命力100％の絵と同じ縦横の枠にそろえる
（枠の形が違う絵は、同じ縮尺で枠の中に置き、足もとを生命力50％以下の絵の高さに合わせる。はみ出すときは、入るところまで縮める）。
"""
import sys
from pathlib import Path

from PIL import Image

SIDE, MARGIN = 720, 3


def ink(image):
    return image.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()


def shrink(image, size):
    return image.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')


source, public = Path(sys.argv[1]), Path(sys.argv[2])
types = sys.argv[3:] or sorted({path.stem.rsplit('_', 1)[0] for path in source.glob('*_smile.png')})
for name in types:
    frame = Image.open(source / f'{name}_1.png').size
    k = SIDE / max(frame)
    W, H = (round(v * k) for v in frame)
    feet = H
    for look in ('1', '2', '3', '4', 'smile', 'think'):
        art = Image.open(source / f'{name}_{look}.png').convert('RGBA')
        if art.size == frame:
            out = shrink(art, (W, H))
        else:
            box = ink(art)
            center = (box[0] + box[2]) / 2 / art.width * W
            art = art.crop(box)
            scale = min(k, (W - 2 * MARGIN) / art.width, (feet - MARGIN) / art.height)
            art = shrink(art, (round(art.width * scale), round(art.height * scale)))
            out = Image.new('RGBA', (W, H))
            out.paste(art, (round(min(W - MARGIN - art.width, max(MARGIN, center - art.width / 2))), feet - art.height))
            print(name, look, f'枠の形が違う絵：倍率 {scale / k:.3f}')
        feet = ink(out)[3]
        target = public / 'echo-art/rebel' / f'{name}-{look}.webp'
        out.save(target, quality=88, method=6, alpha_quality=95)
        print(target.name, out.size, ink(out), target.stat().st_size // 1024, 'KB')
