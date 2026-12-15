"""オープニングの絵本のセリフの声（opening-voice.mp3）をつくる。

使い方: python3 tools/opening-audio/voice.py <声のフォルダ>
  声のフォルダ：manifest.csv と clips/（セリフ 1 つにつき 1 つの wav）があるフォルダ。
  声はサイトの持ち主が用意したもの（2026-12-15 に受けとった「無題のプロジェクト」の書き出し。女性C・元気、23 本）。
  元の wav はリポジトリには入れていない（声を差しかえるときは、新しい書き出しを受けとって、このスクリプトをもう一度動かす）。
出力: public/meguru/opening/audio/opening-voice.mp3（セリフの声を、あいだを空けて 1 つのファイルに並べたもの）と、
      src/lib/opening-audio.ts の OPENING_LINES に写す [頭の秒, 長さ] の表。
必要なもの: numpy と ffmpeg（libmp3lame）。読みこみ・ラウドネスの測り方は render.py と同じものを使う。

■ 声の扱い：音色は変えない（イコライザーや響きはかけない）。することは次の 3 つだけ。
  1. 頭と終わりの無音を切る（セリフがテロップと同時に聞こえはじめるように。声の頭の 0.04 秒前から、声の終わりの 0.15 秒あとまで）
  2. 大きさをそろえる（本ごとに 6 dB ほどばらつきがあるので、ラウドネスを LINE_LOUDNESS にそろえる。トゥルーピークは TP_CEILING 以下）
  3. つなぎ目の「ぷつっ」を防ぐため、頭を 0.01 秒、終わりを 0.08 秒でそっと入れて消す
■ 名前（L001〜）は manifest.csv の order（読む順）。どのテロップで鳴らすかは、src/lib/opening-storyboard.ts の
  各テロップの voice（L001〜L021：絵本のテロップ、L022：歓迎の「ようこそ」、L023：歓迎のテロップ）で決める。
"""
import csv
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

from render import OUT, SR, integrated_lufs, oversampled_peak, seconds  # noqa: E402

NAME = 'opening-voice.mp3'
BITRATE = '112k'
# ラウドネス（LUFS。左右に同じ声を出したときの値＝実際に聞こえる大きさ）。サイトでは OPENING_LINE_GAIN をかけて鳴らす
LINE_LOUDNESS = -18.0
TP_CEILING = -1.0
LEAD, TAIL = 0.04, 0.15      # 声の頭の前・終わりのあとに残す秒
FADE_IN, FADE_OUT = 0.01, 0.08
GAP = 0.4                    # 声と声のあいだの無音（mp3 の頭の遅れ・前後のにじみがとなりにかからないように）
FLOOR_BELOW_PEAK = 45.0      # これより小さい（いちばん大きいところから dB）ところは無音とみなす


def read_clip(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f64le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype='<f8').copy()


def trim(x):
    """頭と終わりの無音を切る。返り値は（切った声, 頭から切った秒, 終わりから切った秒）。"""
    w = seconds(0.01)
    frames = np.sqrt(np.mean(x[: len(x) // w * w].reshape(-1, w) ** 2, axis=1)) + 1e-12
    db = 20 * np.log10(frames)
    on = np.nonzero(db > db.max() - FLOOR_BELOW_PEAK)[0]
    start = max(0, on[0] * w - seconds(LEAD))
    end = min(len(x), (on[-1] + 1) * w + seconds(TAIL))
    y = x[start:end].copy()
    a, b = seconds(FADE_IN), seconds(FADE_OUT)
    y[:a] *= np.sin(0.5 * np.pi * np.linspace(0, 1, a)) ** 2
    y[-b:] *= np.cos(0.5 * np.pi * np.linspace(0, 1, b)) ** 2
    return y, start / SR, (len(x) - end) / SR


def level(y):
    """ラウドネスを LINE_LOUDNESS にそろえる（左右に同じ声を出したときの値で測る）。トゥルーピークを超えるときは小さくする。"""
    stereo = np.stack([y, y])
    gain = 10 ** ((LINE_LOUDNESS - integrated_lufs(stereo)) / 20)
    peak = oversampled_peak((y * gain)[None, :]).max()
    ceiling = 10 ** (TP_CEILING / 20)
    if peak > ceiling:
        gain *= ceiling / peak
    return y * gain


def write_mp3(path, data):
    rng = np.random.default_rng(1)
    dither = (rng.uniform(-0.5, 0.5, data.shape) + rng.uniform(-0.5, 0.5, data.shape)) / 32767
    pcm = np.clip(np.round((data + dither) * 32767), -32768, 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as handle:
        tmp = handle.name
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-codec:a', 'libmp3lame', '-b:a', BITRATE,
                    '-ac', '1', path], check=True)
    os.unlink(tmp)


def read_manifest(folder):
    """manifest.csv の行を、読む順（order）に並べて返す。clips/ の外を指すファイル名は受けつけない。"""
    root = os.path.realpath(folder)
    with open(os.path.join(root, 'manifest.csv'), encoding='utf-8-sig', newline='') as handle:
        rows = list(csv.DictReader(handle))
    lines = []
    for row in sorted(rows, key=lambda r: int(r['order'])):
        if row.get('status', 'ok') != 'ok':
            raise SystemExit(f"manifest.csv: order {row['order']} の status が ok ではない（{row.get('status')}）")
        path = os.path.realpath(os.path.join(root, row['file']))
        if not path.startswith(os.path.join(root, 'clips') + os.sep) or not os.path.isfile(path):
            raise SystemExit(f"manifest.csv: order {row['order']} のファイルが clips/ の中に見つからない（{row['file']}）")
        lines.append((f"L{int(row['order']):03d}", row['text'], path))
    return lines


def main():
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    lines = read_manifest(sys.argv[1])
    parts, table, at = [], [], GAP
    for name, text, path in lines:
        y, cut_head, cut_tail = trim(read_clip(path))
        y = level(y)
        table.append((name, text, at, len(y) / SR, cut_head, cut_tail))
        parts.append(np.zeros(seconds(at) - sum(len(p) for p in parts)))
        parts.append(y)
        at = round(at + len(y) / SR + GAP, 2)
    parts.append(np.zeros(seconds(GAP)))
    data = np.concatenate(parts)
    os.makedirs(OUT, exist_ok=True)
    out = os.path.join(OUT, NAME)
    write_mp3(out, data)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', out, '-f', 'f64le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    back = np.frombuffer(raw, dtype='<f8')
    print(f'{NAME}: {len(data) / SR:.2f}s, {os.path.getsize(out) / 1024:.0f} KB, '
          f'decoded true peak {20 * np.log10(oversampled_peak(back[None, :]).max()):.2f} dBTP')
    print('  OPENING_LINES（opening-audio.ts）に写す値： [頭の秒, 長さ]')
    for name, text, start, length, cut_head, cut_tail in table:
        seg = back[seconds(start): seconds(start + length)]
        lufs = integrated_lufs(np.stack([seg, seg]))
        print(f"    {name}: [{start:.2f}, {length:.2f}],   // {text}（mp3 {lufs:.1f} LUFS。頭 {cut_head:.2f}s・終わり {cut_tail:.2f}s を切った）")


if __name__ == '__main__':
    main()
