"""AIアシスタントのセリフの声（public/meguru/ai-voice/ai-voice-*.mp3）をつくる。

使い方: python3 tools/ai-voice/voice.py <声のフォルダ>
  声のフォルダ：S01_L001_….wav 〜 S01_L036_….wav があるフォルダ（2026-12-19 に受けとった「02_書き出し」。女性C・元気、36 本）。
  元の wav はリポジトリには入れていない（声を差しかえるときは、新しい書き出しを受けとって、このスクリプトをもう一度動かす）。
出力: public/meguru/ai-voice/ai-voice-<場面>.mp3（場面ごとに、セリフの声を、あいだを空けて 1 つのファイルに並べたもの）と、
      public/meguru/ai-voice/ai-voice.js の「声の表」（▼〜▲ のあいだを書きかえる）。
必要なもの: numpy と ffmpeg（libmp3lame）。声の扱い（無音を切る・大きさをそろえる・頭と終わりをそっと入れて消す）は、
      オープニングの声（tools/opening-audio/voice.py）とまったく同じ。

■ どの声をどのセリフに使うかは lines.csv に書く。
  group：場面（scene2 / first / tier）、clip：声のファイルの番号（L001〜）、
  text：画面に出るセリフ（そのまま。名前は {name}、動画の題名は {title}）、heard：声が実際に言っていること（text と違うときだけ）。
  サイトの文字が text と同じときだけ声が鳴る。台本と合わなくなった声（L019、L032〜L036：中級・上級をクイズで獲得する前の台本）は使っていない。
"""
import csv
import glob
import json
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'opening-audio'))
sys.dont_write_bytecode = True

from render import SR, seconds  # noqa: E402
from voice import GAP, level, read_clip, trim, write_mp3  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'public', 'meguru', 'ai-voice')
SCRIPT = os.path.join(OUT, 'ai-voice.js')
GROUPS = ('scene2', 'first', 'tier')


def find_clip(folder, clip):
    hits = sorted(glob.glob(os.path.join(glob.escape(folder), f'S01_{clip}_*.wav')))
    if len(hits) != 1:
        raise SystemExit(f'{clip}: 声のファイルが 1 つに決まらない（{len(hits)} 件）')
    return hits[0]


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    folder = os.path.realpath(sys.argv[1])
    with open(os.path.join(HERE, 'lines.csv'), encoding='utf-8', newline='') as handle:
        rows = list(csv.DictReader(handle))
    table = {}
    for group in GROUPS:
        parts, lines, at = [], {}, GAP
        for row in (r for r in rows if r['group'] == group):
            if row['text'] in lines:
                raise SystemExit(f"{group}: 同じセリフが 2 回ある（{row['text']}）")
            y, _, _ = trim(read_clip(find_clip(folder, row['clip'])))
            y = level(y)
            parts.append(np.zeros(seconds(at) - sum(len(p) for p in parts)))
            parts.append(y)
            lines[row['text']] = [round(at, 2), round(len(y) / SR, 2)]
            print(f"  {group} {row['clip']} [{at:.2f}, {len(y) / SR:.2f}] {row['text']}")
            at = round(at + len(y) / SR + GAP, 2)
        parts.append(np.zeros(seconds(GAP)))
        name = f'ai-voice-{group}.mp3'
        os.makedirs(OUT, exist_ok=True)
        write_mp3(os.path.join(OUT, name), np.concatenate(parts))
        print(f'{name}: {at:.2f}s, {os.path.getsize(os.path.join(OUT, name)) / 1024:.0f} KB')
        table[group] = {'file': name, 'lines': lines}

    out = ['const GROUPS = {']
    for group, entry in table.items():
        out.append(f'    {group}: {{')
        out.append(f"      file: '{entry['file']}',")
        out.append('      lines: {')
        for text, (head, length) in entry['lines'].items():
            out.append(f'        {json.dumps(text, ensure_ascii=False)}: [{head}, {length}],')
        out.append('      },')
        out.append('    },')
    out.append('  }')
    body = '\n'.join(out)
    with open(SCRIPT, encoding='utf-8') as handle:
        source = handle.read()
    pattern = re.compile(r'(// ▼ 声の表[^\n]*\n  )const GROUPS = .*?(\n  // ▲ 声の表)', re.S)
    if not pattern.search(source):
        raise SystemExit('ai-voice.js に「声の表」の目印が見つからない')
    source = pattern.sub(lambda m: m.group(1) + body + m.group(2), source)
    with open(SCRIPT, 'w', encoding='utf-8') as handle:
        handle.write(source)
    print('ai-voice.js の声の表を書きかえた')


if __name__ == '__main__':
    main()
