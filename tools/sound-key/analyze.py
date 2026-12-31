"""BGM の「今の音階」の表を作る。効果音は、この表を見て、鳴っている曲に合う高さで鳴る（public/meguru/sound-key.js）。

曲を STEP 秒ごとに区切り、その区間で実際に鳴っている音の高さ（12 の音名ごとの強さ）を数えて、
いちばんよくなじむ 5 音の音階（長調のペンタトニック。短調の曲では平行短調と同じ 5 音）を 1 つずつ選ぶ。
5 音の中には半音や増 4 度でぶつかる組がないので、効果音どうしもきれいに重なる。

  python3 -I tools/sound-key/analyze.py

BGM を足した・差し替えたときは、下の TRACKS に書いて実行しなおす（sound-key.js の表が書きかわる）。
"""
import re
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / 'public/meguru/sound-key.js'
# 表の見出しはファイル名（拡張子なし）。同じ名前の曲を 2 つ置かない
TRACKS = [
    'public/audio/sanctuary/echo-sumika-jazz.mp3',
    *(f'public/audio/learning-book/learning-book-0{n}.mp3' for n in (1, 2, 3)),
    'public/meguru/scene1/assets/scene1-bgm.mp3',
    'public/meguru/scene2/assets/scene2-bgm.mp3',
    'public/meguru/scene3/assets/scene3-bgm.mp3',
    'public/meguru/scene4/assets/scene4-bgm.mp3',
    'public/meguru/scene6/assets/scene6-bgm.mp3',
    'public/meguru/scene7/assets/egg-receive-bgm.mp3',
    # オープニングの資産の音を書き出すとき（tools/opening-audio/decide.cjs）に使う
    'public/meguru/opening/audio/opening-movie.mp3',
]
SR, STEP, FRAME, HOP = 11025, 2, 8192, 2048
SCALE = (0, 2, 4, 7, 9)
# 音階を乗りかえる手間。小さいほど和音ごとに細かく変わり、大きいほど同じ音階にとどまる
STAY = .35


def samples(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def chroma(x):
    """STEP 秒ごとの、12 の音名の強さ（合計 1。無音は 0）"""
    window, f = np.hanning(FRAME), np.fft.rfftfreq(FRAME, 1 / SR)
    used = (f > 75) & (f < 2100)
    midi = 69 + 12 * np.log2(np.maximum(f, 1) / 440)
    pitch, near = np.round(midi).astype(int) % 12, np.exp(-((midi - np.round(midi)) / .28) ** 2)
    slots = np.zeros((int(np.ceil(len(x) / SR / STEP)), 12))
    for at in range(0, max(1, len(x) - FRAME), HOP):
        m = np.abs(np.fft.rfft(x[at:at + FRAME] * window))
        m = np.where((m > np.roll(m, 1)) & (m >= np.roll(m, -1)) & (m > m.max() * .03), m, 0)
        slot = min(len(slots) - 1, int((at + FRAME / 2) / SR / STEP))
        slots[slot] += np.bincount(pitch[used], (m * near)[used] ** .7, 12)
    total = slots.sum(1, keepdims=True)
    return slots / np.where(total > total.max() * .01, total, np.inf)


def fit(c):
    """音階 12 通りの合い具合。音階の音が鳴っているほど高く、半音となりの音が鳴っていて自分は鳴っていないほど低い"""
    out = np.zeros((len(c), 12))
    for root in range(12):
        for degree in SCALE:
            n = (root + degree) % 12
            beside = np.maximum(c[:, (n - 1) % 12], c[:, (n + 1) % 12])
            out[:, root] += c[:, n] - 1.1 * np.maximum(0, beside - c[:, n])
    return out


def path_of(c):
    """区間ごとの合い具合に、乗りかえの手間を足して、曲全体でいちばんよい道すじを選ぶ"""
    # 前後の区間も少し聞く（和音の変わり目で迷わないように）
    pad = np.pad(c, ((1, 1), (0, 0)), 'edge')
    score = fit(.25 * pad[:-2] + .5 * pad[1:-1] + .25 * pad[2:])
    best, back = score[0].copy(), []
    for row in score[1:]:
        move = best[None, :] - STAY * (1 - np.eye(12))
        back.append(move.argmax(1))
        best = move.max(1) + row
    roots = [int(best.argmax())]
    for step in reversed(back):
        roots.append(int(step[roots[-1]]))
    return roots[::-1]


def main():
    table = []
    for track in TRACKS:
        c = chroma(samples(ROOT / track))
        roots = path_of(c)
        table.append(f"    '{Path(track).stem}': '{''.join('CdDeEFgGaAbB'[r] for r in roots)}',")
        counts = np.bincount(roots, minlength=12)
        print(Path(track).stem, len(roots), 'changes', sum(a != b for a, b in zip(roots, roots[1:])), {'CdDeEFgGaAbB'[i]: int(n) for i, n in enumerate(counts) if n})
    text = TARGET.read_text(encoding='utf-8')
    text, done = re.subn(r'(?<=// TABLE-START\n).*?(?= *// TABLE-END)', '\n'.join(table) + '\n', text, flags=re.S)
    assert done == 1
    TARGET.write_text(text, encoding='utf-8')


if __name__ == '__main__':
    main()
