"""「ホーム画面に追加する方法」の字幕と動画の文字（Zen Maru Gothic Bold、SIL Open Font License 1.1）から、使う字だけを取り出す。
言葉を変えたら、動かしなおす。足りない字は、端末の文字で出る。

使い方：pip install fonttools brotli
        python tools/home-guide/font.py ZenMaruGothic-Bold.ttf   → public/meguru/home-guide/guide.woff2
元の書体：https://github.com/googlefonts/zen-marugothic
"""
import re
import string
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib.scaleUpem import scale_upem

APP = Path(__file__).resolve().parents[2]
OUT = APP / 'public/meguru/home-guide/guide.woff2'
FILES = [*(APP / 'src/home-guide').glob('*.ts'), *(APP / 'src/components').glob('HomeScreen*.tsx')]

KANA = ''.join(map(chr, [*range(0x3041, 0x3095), *range(0x30A1, 0x30F5)]))
RARE = 'ゎゐゑゔヮヰヱ'
MARKS = string.ascii_letters + string.digits + ' .,:/!?()-+%&=_' + '、。・ー「」『』（）！？…〜：／'

words = ''
for file in FILES:
    code = re.sub(r'/\*.*?\*/|//[^\n]*', '', file.read_text(encoding='utf-8'), flags=re.S)
    words += ''.join(char for char in code if ord(char) > 0x2000)

options = subset.Options()
options.flavor = 'woff2'
options.layout_features = []
options.hinting = False
options.notdef_outline = False
options.glyph_names = False
options.name_IDs = [0, 1, 13, 14]  # 作った人と、使ってよい条件を残す
options.drop_tables += ['vhea', 'vmtx', 'GSUB', 'GPOS', 'GDEF', 'BASE', 'DSIG', 'gasp']
font = subset.load_font(sys.argv[1], options)
chars = (set(KANA) - set(RARE)) | set(MARKS) | set(words)
missing = sorted(char for char in chars if ord(char) not in font.getBestCmap())
picker = subset.Subsetter(options)
picker.populate(text=''.join(chars))
picker.subset(font)
scale_upem(font, 400)  # 曲線の細かさ。字幕の大きさでは、見分けがつかない
OUT.parent.mkdir(parents=True, exist_ok=True)
subset.save_font(font, str(OUT), options)
print(f'{OUT.relative_to(APP)}: {len(chars)} 字, {OUT.stat().st_size / 1024:.1f} KB', f'（書体にない字：{"".join(missing)}）' if missing else '')
