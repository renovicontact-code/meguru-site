"""作業用画面で使う字だけを DotGothic16（SIL Open Font License 1.1）から取り出す。
  python3 tools/work-screen/dot_font.py <dotgothic16-japanese-400-normal.woff2> <dotgothic16-latin-400-normal.woff2> <dotgothic16-japanese-400-normal-11.woff2> <dotgothic16-japanese-400-normal-26.woff2>
（どれも npm の @fontsource/dotgothic16 6.0.0 に入っている。← と ♪ は、番号つきのファイルにある）
src/lib/work-lines.ts の言葉・src/lib/work-scenes.ts の場面の名前・src/lib/work-companion.ts と src/lib/echo-art.ts（反抗期のタイプ・系・資産）の相棒の名前・下の LABEL（components/WorkScreen.tsx の文字）を変えたら作り直す。要：fonttools と brotli
"""
import re
import sys
import tempfile
from pathlib import Path

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

APP = Path(__file__).resolve().parents[2]
LABEL = '←トップページに戻る♪場面を変える場面をえらぶとじる今日次の宝箱まで今日の宝箱は、ぜんぶ獲得！宝箱を獲得！達成獲得済みミュート解除0123456789時間分キャラを変えるキャラをえらぶ管理者用見た目だけが変わり、記録は変わりません。いまの相棒：最初・卵・幼児期反抗期思春期・'
OUT = APP / 'public/work-screen/dotgothic16-work.woff2'

lines = re.findall(r"\['([^']+)', '([^']+)'\]", (APP / 'src/lib/work-lines.ts').read_text(encoding='utf-8'))
assert all(len(part) <= 13 for line in lines for part in line), [l for l in lines if max(map(len, l)) > 13]
assert len(set(lines)) == len(lines), '同じ言葉がある'
scenes = re.findall(r"name: '([^']+)'", (APP / 'src/lib/work-scenes.ts').read_text(encoding='utf-8'))
assert len(scenes) == 6, scenes
friends = re.findall(r"name: '([^']+)'", (APP / 'src/lib/work-companion.ts').read_text(encoding='utf-8'))
assert len(friends) == 6, friends
rebels = re.findall(r"\{ form: '\w+', name: '([^']+)' \}", (APP / 'src/lib/echo-art.ts').read_text(encoding='utf-8'))
assert len(rebels) == 12, rebels
kinds = re.findall(r"family: '([^']+)'|^  \w+: '(\S+資産)',$", (APP / 'src/lib/echo-art.ts').read_text(encoding='utf-8'), re.M)
kinds = [family or asset for family, asset in kinds]
assert len(kinds) == 8, kinds
text = ''.join(sorted(set(LABEL + ''.join(scenes + friends + rebels + kinds) + ''.join(part for line in lines for part in line))))



def pick(path, wanted, file):
    options = subset.Options()
    options.name_IDs = ['*']
    options.layout_features = []
    font = subset.load_font(path, options)
    have = ''.join(c for c in wanted if ord(c) in font.getBestCmap())
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=have)
    subsetter.subset(font)
    font.flavor = None
    font.save(file)
    return have


# 日本語のファイルには半角の数字が入っていないので、欧文のファイルから足す
with tempfile.TemporaryDirectory() as work:
    parts, rest = [], text
    for index, path in enumerate(sys.argv[1:]):
        part = f'{work}/{index}.ttf'
        have = pick(path, rest, part)
        rest = ''.join(c for c in rest if c not in have)
        if have:
            parts.append(part)
    assert not rest, f'フォントにない字：{rest}'
    font = Merger().merge(parts) if len(parts) > 1 else TTFont(parts[0])
    font.flavor = 'woff2'
    font.save(OUT)
print(len(lines), '個の言葉', len(text), '字', OUT.stat().st_size, 'バイト')
