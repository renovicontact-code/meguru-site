"""目を閉じた絵（Drive の「…_まばたき」）から、まばたきのときに「いつもの絵」へ重ねる絵を作る。
  python3 -I tools/echo-art/blink.py <目を閉じた絵の PNG のフォルダ> <いつもの絵の PNG のフォルダ> <public フォルダ>
もとの PNG の名前：どちらも <相棒>_<段階>.png（いつもの絵の PNG がない相棒は、サイトの絵と比べる）
  相棒：first（はじめのドラゴン）、forest・animal・dragon・spirit（幼児期）、<タイプ>（反抗期）、<タイプ>-<資産>（思春期）
  段階：はじめのドラゴンは生命力の範囲（100／76-99／51-75／26-50／0-25）、ほかは 1〜4
出力：public/echo-art/blink/<相棒>-<段階>.webp

目を閉じた絵は、目のまわり以外が「いつもの絵」と同じ。違うところ（目のまわり）だけを残し、ほかは透明にする。
枠の大きさは「いつもの絵」と同じなので、ぴったり重ねるだけで目が閉じる（絵を入れ替えないので、輪郭がちらつかず、ファイルも小さい）。
先に、いつもの絵（tools/echo-art/usual.py）を変換しておく。
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

FIRST = {'100': 'dragon-vitality-100-egg', '76-99': 'dragon-vitality-76-99', '51-75': 'dragon-vitality-51-75', '26-50': 'dragon-vitality-26-50', '0-25': 'dragon-vitality-0-25'}
INFANTS = ('forest', 'animal', 'dragon', 'spirit')


def ink(image):
    return image.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()


def shrink(image, size):
    return image.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')


def difference(a, b):
    """2枚の絵の違い（色と透明度のうち、いちばん大きい差）"""
    bands = ImageChops.difference(a.convert('RGBa'), b.convert('RGBa')).split()
    most = bands[0]
    for band in bands[1:]:
        most = ImageChops.lighter(most, band)
    return most


def convert(job):
    source, originals, public = job
    who, level = source.stem.rsplit('_', 1)
    folder = 'infant' if who in INFANTS else 'adolescent' if '-' in who else 'rebel'
    usual = Image.open(public / (f'meguru/assets/illustrations/{FIRST[level]}.webp' if who == 'first' else f'echo-art/{folder}/{who}-{level}.webp')).convert('RGBA')
    art = Image.open(source).convert('RGBA')
    unit = usual.width / 720
    odd = lambda v: max(3, round(v) // 2 * 2 + 1)
    original, frame = originals / f'{who}_{level}.png', originals / f'{who}_1.png'
    if original.exists():  # もとの絵どうしなら、目のまわりのほかは1画素も違わない
        core = difference(Image.open(original).convert('RGBA'), art).point(lambda v: 255 if v > 8 else 0).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(odd(9 * art.width / 1254)))
        same_frame = Image.open(frame).size == art.size
    else:  # サイトの絵と比べる。圧縮のざらつきは、ぼかして小さな点を消すと残らない
        diff = difference(usual, shrink(art, usual.size)).filter(ImageFilter.BoxBlur(1.5 * unit))
        core = diff.point(lambda v: 255 if v > 26 else 0).filter(ImageFilter.MinFilter(odd(7 * unit))).filter(ImageFilter.MaxFilter(odd(17 * unit))).resize(art.size, Image.BILINEAR)
        same_frame = True
    eyes = art.copy()
    soft = core.filter(ImageFilter.GaussianBlur(3 * art.width / 1254)).point(lambda v: min(255, max(0, (v - 40) * 2)))
    eyes.putalpha(ImageChops.multiply(art.getchannel('A'), soft))
    if same_frame:
        out = shrink(eyes, usual.size)
    else:  # 枠の形が違う絵は、いつもの絵の描かれているところに合わせて置く（usual.py が同じ置き方をしている）
        box, place = ink(art), ink(usual)
        out = Image.new('RGBA', usual.size)
        out.paste(shrink(eyes.crop(box), (place[2] - place[0], place[3] - place[1])), place[:2])
    target = public / 'echo-art/blink' / f'{who}-{level}.webp'
    target.parent.mkdir(parents=True, exist_ok=True)
    out.save(target, quality=88, method=6, alpha_quality=90)
    alpha = out.getchannel('A')
    return target.name, target.stat().st_size, alpha.getbbox(), sum(alpha.histogram()[128:]) / (usual.width * usual.height)


if __name__ == '__main__':
    jobs = [(path, Path(sys.argv[2]), Path(sys.argv[3])) for path in sorted(Path(sys.argv[1]).glob('*.png'))]
    with ProcessPoolExecutor() as pool:
        done = list(pool.map(convert, jobs))
    for name, size, box, share in done:
        if not box or not .001 < share < .06:
            print('要確認', name, box, round(share, 4))
    print(len(done), '枚', sum(item[1] for item in done) // 1024, 'KB', '最大', max(item[1] for item in done) // 1024, 'KB')
