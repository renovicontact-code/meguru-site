"""AIアシスタントのセリフの声（public/meguru/ai-voice/ai-voice-*.mp3）をつくる。

使い方: python3 tools/ai-voice/voice.py <声のフォルダ> [<書き出しの名前>=<声のフォルダ> …]
  声のフォルダ：S01_L001_….wav 〜 S01_L036_….wav があるフォルダ（2026-12-19 に受けとった「02_書き出し」。女性C・元気、36 本）。
  2026-12-25 に受けとった、2 回目の「02_書き出し」（女性C・元気、25 本。中級・上級の案内のほかの資産と、クイズの獲得条件）は、
  用途のフォルダごとに書き出しの名前を分ける（どのフォルダにも L001 から番号があるので、フォルダごとに渡す）：
    01_獲得状況と動画案内 →「add25-1」、02_資産選択 →「add25-2」、03_中級と上級のクイズ →「add25-3」
  いまの声のつくり直し：<36本のフォルダ> add25-1=<01_獲得状況と動画案内> add25-2=<02_資産選択> add25-3=<03_中級と上級のクイズ>
  元の wav はリポジトリには入れていない（声を差しかえるときは、新しい書き出しを受けとって、このスクリプトをもう一度動かす）。
出力: public/meguru/ai-voice/ai-voice-<場面>.mp3（場面ごとに、セリフの声を、あいだを空けて 1 つのファイルに並べたもの。
      part のある行は ai-voice-<場面>-<資産>.mp3）と、
      public/meguru/ai-voice/ai-voice.js の「声の表」（▼〜▲ のあいだを書きかえる）。
必要なもの: numpy と ffmpeg（libmp3lame）。声の扱い（無音を切る・大きさをそろえる・頭と終わりをそっと入れて消す）は、
      オープニングの声（tools/opening-audio/voice.py）とまったく同じ。

■ どの声をどのセリフに使うかは lines.csv に書く。
  group：場面（scene2 / first / tier）、clip：声のファイルの番号（L001〜）、
  text：画面に出るセリフ（そのまま。名前は {name}、動画の題名は {title}）、heard：声が実際に言っていること（text と違うときだけ）、
  take：書き出しの名前（空なら、最初に渡す 36 本のフォルダ）、
  part：金融資産のほかの資産を案内する行の、資産（human / relation / experience）。その資産の行は ai-voice-<場面>-<資産>.mp3 に分けて、
        案内がその資産を指したときだけ読みこむ（空なら ai-voice-<場面>.mp3）。
  サイトの文字が text と同じときだけ声が鳴る。台本と合わなくなった声（L019、L032〜L036：中級・上級をクイズで獲得する前の台本）は使っていない。

■ クイズの声（学びのページ獲得前クイズ。画面の文字とはくらべず、場面ごとに数本からランダムに鳴らす）
使い方: python3 tools/ai-voice/voice.py --quiz <書き出しの名前>=<声のフォルダ> [<書き出しの名前>=<声のフォルダ> …]
  どの声をどの場面に使うかは quiz-lines.csv に書く。kind：場面、take：書き出しの名前（声のフォルダ）、clip：声のファイルの番号、text：台本。
  take と clip が空の行は、まだ声がない台本（その場面は、声のある行だけから選ぶ。1 本もない場面は声なし）。
  声のある行の書き出しは、すべてフォルダを渡す（ない書き出しがあると止まる）。
  2026-12-20 に受けとった「クイズ案内_ラジオ音声_18本」（女性C・元気、18 本）は take「quiz18」。
  同じ日に受けとった「エコー_記述式とクイズ結果_ラジオ音声20本」（女性C・元気、20 本）は、用途のフォルダごとに take を分ける：
  01_記述式 →「quiz20-written」、02_全問正解 →「quiz20-all」、03_解説への案内 →「quiz20-some」、04_励まし →「quiz20-none」
  （どのフォルダにも L001〜L005 があるので、フォルダごとに渡す）。
  同じ日に受けとった「エコー_次のページ_ラジオ音声3本」（女性C・元気、3 本。続けて次のページ）は take「quiz3-next」。いまの声のつくり直し：
    --quiz quiz18=<18本のフォルダ> quiz20-written=<01_記述式> quiz20-all=<02_全問正解> quiz20-some=<03_解説への案内> quiz20-none=<04_励まし> \
           quiz3-next=<3本のフォルダ>
出力: public/meguru/ai-voice/ai-voice-quiz-1.mp3（初級のはじめ）・-2（中級）・-3（上級）・ai-voice-quiz.mp3（続けて次のページ・問4）・
      ai-voice-quiz-result.mp3（結果）と、ai-voice.js の「クイズの声の表」（▼〜▲ のあいだを書きかえる）。
      級ごとに分けるのは、その級の声だけを読みこむため。結果を分けるのは、問4 の声を先に読みおえるため（結果の声は本数が多く、ファイルが大きい）。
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
PARTS = ('human', 'relation', 'experience')
# クイズの場面 → 声のファイル（ai-voice-<名前>.mp3）。
#   start-1/2/3：クイズのはじめ（初級・中級・上級）、start-story：物語の最初の動画のクイズのはじめ、
#   next：続けて次のページのクイズ、written：問4（記述式）、result-all/some/none：結果（選択式 3 問の正解が 全部／1〜2 問／0 問）
QUIZ_FILES = {
    'start-1': 'quiz-1', 'start-story': 'quiz-1', 'start-2': 'quiz-2', 'start-3': 'quiz-3',
    'next': 'quiz', 'written': 'quiz', 'result-all': 'quiz-result', 'result-some': 'quiz-result', 'result-none': 'quiz-result',
}


def find_clip(folder, clip):
    hits = sorted(glob.glob(os.path.join(glob.escape(folder), f'S01_{clip}_*.wav')))
    if len(hits) != 1:
        raise SystemExit(f'{clip}: 声のファイルが 1 つに決まらない（{len(hits)} 件）')
    return hits[0]


def sprite(name, clips):
    """clips（(声のファイル, 説明) の並び）を、あいだを空けて 1 本の音に並べる。戻り値：(ファイル名, [頭の秒, 長さ] の並び, 音)。
    書き出しは save でまとめて行う（途中で止まったときに、ファイルと表がずれないように）"""
    parts, spans, at = [], [], GAP
    for path, label in clips:
        y, _, _ = trim(read_clip(path))
        y = level(y)
        parts.append(np.zeros(seconds(at) - sum(len(p) for p in parts)))
        parts.append(y)
        spans.append([round(at, 2), round(len(y) / SR, 2)])
        print(f'  {name} [{at:.2f}, {len(y) / SR:.2f}] {label}')
        at = round(at + len(y) / SR + GAP, 2)
    parts.append(np.zeros(seconds(GAP)))
    return f'ai-voice-{name}.mp3', spans, np.concatenate(parts)


def save(sprites):
    """sprites（(ファイル名, 音) の並び）を書き出す"""
    os.makedirs(OUT, exist_ok=True)
    for file, data in sprites:
        write_mp3(os.path.join(OUT, file), data)
        print(f'{file}: {len(data) / SR:.2f}s, {os.path.getsize(os.path.join(OUT, file)) / 1024:.0f} KB')


def write_table(marker, body):
    with open(SCRIPT, encoding='utf-8') as handle:
        source = handle.read()
    pattern = re.compile(r'(// ▼ ' + marker + r'[^\n]*\n  )const [A-Z]+ = .*?(\n  // ▲ ' + marker + r')', re.S)
    if not pattern.search(source):
        raise SystemExit(f'ai-voice.js に「{marker}」の目印が見つからない')
    source = pattern.sub(lambda m: m.group(1) + body + m.group(2), source)
    with open(SCRIPT, 'w', encoding='utf-8') as handle:
        handle.write(source)
    print(f'ai-voice.js の{marker}を書きかえた')


def quiz(args):
    folders = {}
    for arg in args:
        take, sep, folder = arg.partition('=')
        if not sep or not take or not folder:
            raise SystemExit(f'「<書き出しの名前>=<声のフォルダ>」で渡す（{arg}）')
        folders[take] = os.path.realpath(folder)
    with open(os.path.join(HERE, 'quiz-lines.csv'), encoding='utf-8', newline='') as handle:
        rows = list(csv.DictReader(handle))
    for row in rows:
        if row['kind'] not in QUIZ_FILES:
            raise SystemExit(f"quiz-lines.csv：知らない場面（{row['kind']}）")
        if bool(row['take']) != bool(row['clip']):
            raise SystemExit(f"quiz-lines.csv：take と clip は両方書くか、両方空にする（{row['text']}）")
        if row['take'] and row['take'] not in folders:
            raise SystemExit(f"書き出し「{row['take']}」のフォルダが渡されていない")
    voiced = [row for row in rows if row['clip']]
    table, sprites = {}, []
    for name in dict.fromkeys(QUIZ_FILES.values()):
        kinds = [kind for kind, file in QUIZ_FILES.items() if file == name]
        picked = [row for kind in kinds for row in voiced if row['kind'] == kind]
        if not picked:
            continue
        file, spans, data = sprite(name, [(find_clip(folders[row['take']], row['clip']), f"{row['kind']} {row['take']}/{row['clip']} {row['text']}") for row in picked])
        sprites.append((file, data))
        for row, span in zip(picked, spans):
            table.setdefault(row['kind'], {'file': file, 'lines': []})['lines'].append((span, row['text']))
    out = ['const QUIZ = {']
    for kind in QUIZ_FILES:
        if kind not in table:
            continue
        entry = table[kind]
        out.append(f"    '{kind}': {{")
        out.append(f"      file: '{entry['file']}',")
        out.append('      lines: [')
        for (head, length), text in entry['lines']:
            # セリフの文字は、クイズでAIアシスタントのテロップに出す
            out.append(f'        [{head}, {length}, {json.dumps(text, ensure_ascii=False)}],')
        out.append('      ],')
        out.append('    },')
    out.append('  }')
    save(sprites)
    write_table('クイズの声の表', '\n'.join(out))
    missing = [row for row in rows if not row['clip']]
    if missing:
        print(f'声のない台本 {len(missing)} 本：' + '、'.join(sorted({row["kind"] for row in missing}, key=list(QUIZ_FILES).index)))


def main():
    if len(sys.argv) >= 2 and sys.argv[1] == '--quiz':
        if len(sys.argv) < 3:
            raise SystemExit(__doc__)
        quiz(sys.argv[2:])
        return
    if len(sys.argv) < 2 or '=' in sys.argv[1]:
        raise SystemExit(__doc__)
    folders = {'': os.path.realpath(sys.argv[1])}
    for arg in sys.argv[2:]:
        take, sep, folder = arg.partition('=')
        if not sep or not take or not folder:
            raise SystemExit(f'「<書き出しの名前>=<声のフォルダ>」で渡す（{arg}）')
        folders[take] = os.path.realpath(folder)
    with open(os.path.join(HERE, 'lines.csv'), encoding='utf-8', newline='') as handle:
        rows = list(csv.DictReader(handle))
    for row in rows:
        if row['take'] not in folders:
            raise SystemExit(f"書き出し「{row['take']}」のフォルダが渡されていない（{row['text']}）")
        if row['part'] and row['part'] not in PARTS:
            raise SystemExit(f"lines.csv：知らない資産（{row['part']}）")
    table, sprites = {}, []
    for group in GROUPS:
        picked = [r for r in rows if r['group'] == group]
        texts = [r['text'] for r in picked]
        for text in texts:
            if texts.count(text) > 1:
                raise SystemExit(f'{group}: 同じセリフが 2 回ある（{text}）')
        entry = {'file': '', 'parts': {}, 'lines': {}}
        for part in ('',) + PARTS:
            rows_of_part = [r for r in picked if r['part'] == part]
            if not rows_of_part:
                continue
            name = f'{group}-{part}' if part else group
            file, spans, data = sprite(name, [(find_clip(folders[row['take']], row['clip']), f"{row['take'] or 'ai36'}/{row['clip']} {row['text']}") for row in rows_of_part])
            sprites.append((file, data))
            if part:
                entry['parts'][part] = file
            else:
                entry['file'] = file
            for row, span in zip(rows_of_part, spans):
                entry['lines'][row['text']] = span + ([part] if part else [])
        # 並びは lines.csv の順
        entry['lines'] = {row['text']: entry['lines'][row['text']] for row in picked}
        table[group] = entry

    out = ['const GROUPS = {']
    for group, entry in table.items():
        out.append(f'    {group}: {{')
        out.append(f"      file: '{entry['file']}',")
        if entry['parts']:
            # 金融資産のほかの資産を案内する行の声（その資産を指したときだけ読みこむ）
            out.append('      parts: {')
            for part, file in entry['parts'].items():
                out.append(f"        {part}: '{file}',")
            out.append('      },')
        out.append('      lines: {')
        for text, line in entry['lines'].items():
            values = ', '.join(json.dumps(value, ensure_ascii=False).replace('"', "'") if isinstance(value, str) else str(value) for value in line)
            out.append(f'        {json.dumps(text, ensure_ascii=False)}: [{values}],')
        out.append('      },')
        out.append('    },')
    out.append('  }')
    save(sprites)
    write_table('声の表', '\n'.join(out))


if __name__ == '__main__':
    main()
