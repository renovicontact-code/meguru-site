"""オープニング（学びの書がひらき、絵本のムービーで「めぐるマネーサロン」を紹介する）の BGM をつくる。

使い方: python3 tools/opening-audio/render.py            （3 曲ぜんぶ）
        python3 tools/opening-audio/render.py movie      （movie / loop / welcome のどれかだけ）
出力: public/meguru/opening/audio/
  opening-movie.mp3      ムービーの曲。頭に前奏 1 小節（3.0 秒）、そのあと物語の 0.0〜72.0 秒の本編と 4 秒の余韻（全体 79.0 秒）。
                         ファイルの時刻 = 物語の時刻 + 3.0（MOVIE_LEAD。サイト側 opening-audio.ts の MOVIE_LEAD と同じ）
  opening-name-loop.mp3  「あなたの名前を教えて」のあいだのループ。12.0 秒（4 小節）＋ 頭 0.6 秒の複製（12.6 秒）
  opening-welcome.mp3    名前を決めた瞬間に鳴らす「ようこそ」の曲（7.5 秒）
必要なもの: numpy と ffmpeg（libmp3lame）。音はすべてここで合成する（外部の素材は使わない）。
合成の部品は tools/ceremony-audio/synth.py をそのまま読みこんで使う（そちらは書きかえない）。
音の大きさは書き出したあと ffmpeg（ebur128）で測りなおし、ラウドネス（LUFS）とトゥルーピークを表示する。
  ムービーとようこそは -16 LUFS、名前のループだけ 1 dB 低い -17 LUFS（名前を入力する画面は静かに。
  サイト側の OPENING_BGM_LUFS は -16 のままにして、ループはそのまま 1 dB 小さく鳴らす）。
  トゥルーピークはどれも -1.0 dBTP 以下。
  mp3（160 kbps 固定）にすると LAME の都合で約 0.45 dB 小さくなるので、書き出した mp3 をデコードして測りなおし、
  ずれた分だけ戻して書きなおす（ずれが 0.05 LU 以内、ピークが -1.2 dBTP 以下になるまで。publish() を参照）。

■ 時刻の決まり（テロップ・映像と共通。変えないこと）。ここに書く時刻はどれも物語の時刻
  - テンポ 80、4 拍子。1 拍 = 0.75 秒、1 小節 = 3.0 秒。t = 0.0 が最初の小節の頭。
  - 前奏 −3.0〜0.0 秒（1 小節。ファイルの 0.0〜3.0 秒）。物語の時計は −2.5 秒から進みはじめる（OPENING_CLOCK_START）
      −2.3〜1.3 閉じた学びの書が、上から 3.6 秒かけてゆっくり降りてくる（1.6 秒に最初のテロップ）
  - イントロ 0.0〜9.0 秒（3 小節）
      0.3〜2.2 闇の中に、閉じた学びの書が浮かぶ（光の輪がゆっくり息をする）
      3.0〜6.0 表紙に光が集まる / 6.0〜7.4 表紙がひらく / 7.0 光がふわっと満ちる / 8.0〜9.0 最初の絵が浮かぶ
  - 見開き k（k = 1〜7）は [9k, 9k + 9) 秒。各 3 小節。
  - ページをめくる時刻 T = 18, 27, 36, 45, 54, 63。めくりは T-0.7〜T+0.5、紙の音は T-0.25 でいちばん大きい。
  - 72.0 秒でムービーが終わり、蔵書票（あなたの名前を教えて）が出る。名前のループを 72.0 秒ちょうどから重ねて鳴らす
    （ムービーの最後の和音の余韻の上に、同じ主和音から入る）。
    ループは 12.0 秒ごとに次の複製を重ね、0.6 秒で受け渡す（ceremony-audio.js と同じしくみ。loopLength = 12）。
    最初の複製は音量 1 でいきなり始まる（opening-audio.ts の pumpLoop）。ループのファイルは、つなぎ目の余韻を頭に
    折りかえしてあるので 0 から始まらない。そこでファイルの頭 10 ミリ秒だけをそっと立ち上げ、72.0 秒で
    「プツッ」と鳴らないようにしてある（後ろに足した 12.0〜12.6 秒の複製には手を入れない。2 つめからの複製は、
    この 10 ミリ秒のあいだ音量が 0.017 以下なので、つなぎ目の音は変わらない）。
  - 名前を決めたら、ループを 1.2 秒で消しながら「ようこそ」の曲を鳴らす（1.95 秒で和音に着地し、7.5 秒までに消える）。

■ キューシート（ムービーの曲。ヘ長調。時刻は物語の時刻）
  前奏
    −3.0      闇（無音から始まる。サイトは −2.5 秒＝ファイルの 0.5 秒から鳴らす）
    −2.45〜   学びの書が降りてくる。弦が F(add9) でそっと立ちのぼり（3.2 秒かけて）、光の輪が息をしはじめる。
              本といっしょに、きらめきが高いところから一つずつ降りてくる（ド・ラ・ソ・ファ・レ、−2.0〜−0.1）
  イントロ
    0.375〜2.25 本が降りきるころ、遠くのきらめきが主題の頭（ラ・ソ・ラ・ド）を鳴らす
    3.0〜6.0  光が集まる。Dm9 へ。上っていく分散和音（だんだん速く）と、きらめきの上昇音
    6.0〜7.4  表紙がひらく。風の「ふわっ」（6.55 秒ごろが最大）。和音は B♭maj9(#11)
    7.0       光が満ちる。和音がひらき（逆再生のふくらみが 7.0 で最大）、きらめきが降りそそぐ（7.0〜8.2）
    7.4〜9.0  落ち着く。8.25 に C9sus4、オルゴールの「ファ・ソ」が 9.0 の主題へつなぐ
  見開き 1・2（9〜27）やさしく、興味しんしん。オルゴールが主題、弦は薄く
    9.0       主題「ラ ― ソラ ド｜レ ― ドラ ソ｜ファ ソラ シ♭ ソ」（F｜Dm7｜B♭→C7）
    18.0      主題の続き（F｜B♭maj7｜Gm7→C7）。高いファまで上り、音階で下りてくる。ハープが 4 分音符で歩きだす
  見開き 3・4（27〜45）あたたかく。木管が中間部の旋律、ハープの 8 分音符、はじく低音
    27.0      Dm7（偽終止で着地）｜B♭maj7｜Gm7→C7
    36.0      Am7｜Dm7｜Gm7→C7（42.0 からオルゴールが旋律に重なり、主題の再現へ）
  見開き 5・6（45〜63）いちばん明るく、にぎやかに。弦がふくらみ、木管の対旋律
    45.0      主題が戻る（F｜Dm7｜B♭→C7）
    54.0      F｜B♭maj7｜Gm7→Am7（対旋律は主題と 10 度で寄りそう）
  見開き 7（63〜72）いちばん歌う。B♭maj9｜Gm9→C9sus4→C7｜F
    65.25     主題の最高音（高いファ）を長くのばす
    69.0      主和音 F に着地（ハープのアルペジオ、旋律はラをのばす。主題が始まった音に戻る＝めぐる）
    72.0      ムービー終わり。和音の余韻は 76.0 秒までに消える
  ページをめくる時刻 T（どれも旋律の音が T ちょうどに着地する。強いアクセントにはしない）
    紙の音   T-0.7〜T+0.5（T-0.25 で最大。音楽より約 16 dB 小さい）
    18  ハープの上行グリッサンド           27  ガラスの鐘（木管が入る）
    36  ハープの下行グリッサンド           45  1 オクターブ半のグリッサンド＋鐘（主題が戻る）
    54  鐘＋短いグリッサンド               63  長いグリッサンド＋鐘（いちばん歌う見開きへ）

■ 名前のループ（12 秒＝4 小節）F｜Dm7｜B♭maj7｜Gm7→Csus4
  オルゴールのアルベルティ・バスと弦。旋律はゆっくりした問いかけ（ソラ ド｜レ ― ド ラ｜シ♭ ― ラ ファ｜ソ ―――）。
  4 小節目の「ソ」が問いかけのまま頭へもどり、もう一度「ソラ ド」と続く。頭の拍にはアクセントを置かない。
  4 小節目の後半を Csus4（ド・ファ・ソ）にしてあるので、頭へ折りかえされる余韻は F の和音と濁らない。
  名前を入力するあいだの曲なので、ムービーより 1 dB 低く（-17 LUFS）、旋律も伴奏に少し寄せてある。
■ ようこそ（7.5 秒）
    0.0        決定の「チン」と、オルゴールの上るアルペジオ（ファ・ラ・ド・ファ）
    0.45〜1.88 だんだん速くなるハープのグリッサンド（上のほうにきらめきが重なる）。下で C9sus4 の弦と低音がふくらみ、
               きらめきの上昇音と逆再生のふくらみが和音へ導く
    1.95       あたたかい F の和音（弦・低音・ハープのアルペジオ・高いきらめき）
    1.95〜3.5  オルゴールが主題の頭（ラ ― ソラ ド ファ）で「ようこそ」
    3.8〜7.5   静かに消えていく（7.5 秒で無音）。名前のループはこの下で 1.2 秒かけて消す
"""
import json
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'ceremony-audio'))
sys.dont_write_bytecode = True   # synth.py を読みこんでも ceremony-audio/ に __pycache__ を作らない（あちらは書きかえない）

from synth import (SR, TAU, Bus, bell, envelope, filtered_noise, fold_loop, glass, harp, hz, make_ir,  # noqa: E402
                   pad, reverb, seconds, sub, sweep_noise)

OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'meguru', 'opening', 'audio'))

BPM = 80
BEAT = 60.0 / BPM            # 0.75 秒
BAR = 4 * BEAT               # 3.0 秒
MOVIE_END = 72.0             # ムービーの終わり（ここから名前のループ）
MOVIE_TAIL = 4.0             # 余韻のぶん
MOVIE_LEAD = 3.0             # 頭に足した前奏（1 小節）。ファイルの時刻 = 物語の時刻 + MOVIE_LEAD（ファイルは 79.0 秒）
LOOP_LEN = 4 * BAR           # 名前のループ 12.0 秒
OVERLAP = 0.6                # ループの受け渡し（頭の複製の長さ）
WELCOME_LEN = 7.5
PAGE_TURNS = (18.0, 27.0, 36.0, 45.0, 54.0, 63.0)

TARGET_LUFS = {'movie': -16.0, 'loop': -17.0, 'welcome': -16.0}
TP_LIMIT = -1.0              # mp3 にしたあとのトゥルーピークの上限（dBTP）
HEAD_FADE = 0.010            # ループのファイルの頭をそっと立ち上げる長さ（72.0 秒の「プツッ」を防ぐ）


def balance_ir(ir, low=120.0, high=250.0):
    """残響の手がかりの左右のかたよりをなくす。
    make_ir() は左右に別々の乱数を使うので、音の高さによって片側だけが強く響く（低音の高さでは左右で ±15 dB も違う）。
    すると、まん中に置いた低音や和音の響きが左右どちらかへ寄ってしまう。そこで
      - low Hz より下は、左右に同じ（まん中の）響きを使う（low〜high Hz でなめらかにつなぐ）
      - それより上は、1/3 オクターブごとの強さを左右でそろえる（細かな違いは残すので、広がりはそのまま）
    最後に全体の強さを make_ir() と同じにそろえる。"""
    n = ir.shape[1]
    size = 1 << int(np.ceil(np.log2(2 * n)))
    spec = np.fft.rfft(ir, size, axis=1)
    freqs = np.fft.rfftfreq(size, 1 / SR)
    centers = 20.0 * 2 ** (np.arange(31) / 3)                     # 20 Hz〜20 kHz の 1/3 オクターブ
    logf = np.log2(np.maximum(freqs, 1.0))

    def smoothed(power):
        """1/3 オクターブごとの平均の強さを、各周波数へなめらかに（対数の周波数で直線に）配る。"""
        bands = [np.mean(power[(freqs >= c * 2 ** (-1 / 6)) & (freqs < c * 2 ** (1 / 6))]) for c in centers]
        return 10 ** np.interp(logf, np.log2(centers), np.log10(np.maximum(bands, 1e-30)))

    power = np.abs(spec) ** 2
    left, right = smoothed(power[0]), smoothed(power[1])
    even = np.sqrt(left * right)
    spec = spec * np.sqrt(even / np.stack([left, right]))
    mid = (spec[0] + spec[1]) / np.sqrt(2)
    mid *= np.sqrt(even / smoothed(np.abs(mid) ** 2))
    x = np.clip((logf - np.log2(low)) / (np.log2(high) - np.log2(low)), 0, 1)
    weight = np.cos(0.5 * np.pi * x) ** 2                         # low より下で 1、high より上で 0
    spec = weight * mid + (1 - weight) * spec
    out = np.fft.irfft(spec, size, axis=1)[:, :n]
    return out / np.sqrt(np.sum(out ** 2) / 2)


IR_HALL = balance_ir(make_ir(length=3.4, decay=2.6, seed=31))
IR_ROOM = balance_ir(make_ir(length=1.4, decay=0.9, seed=37, brightness=7500))


def at(bar, beat=0.0):
    """小節（0 始まり）と拍から秒へ。"""
    return bar * BAR + beat * BEAT


def octave(name, k):
    """音名を k オクターブずらす（'F4' → 'F5'）。"""
    return name[:-1] + str(int(name[-1]) + k)


# ---------------------------------------------------------------- 楽器

def music_box(freq, length, seed):
    """オルゴールの櫛の歯の音。bell に、歯をはじく瞬間のごく小さな金属音を足す。
    bell() は倍音の位相が乱数で、いちばん大きな山で 1 にそろえてあるため、同じ高さの音でも seed によって
    3〜5 dB ほど大きさがばらつく（高い音ほどばらつきが大きい）。そこで鳴りはじめ 0.15 秒の実効値でそろえなおし、
    音の大きさは phrase() などで決める強さだけで決まるようにする。そろえる高さは、これまでの平均と同じ
    （1 オクターブ上がるごとに 0.7 dB 小さく。A4 で -6.0 dB）。"""
    tone = bell(freq, length, seed=seed)
    ref = 10 ** ((-6.0 - 0.7 * np.clip(np.log2(freq / 440.0), -0.5, 2.5)) / 20)
    tone *= ref / (np.sqrt(np.mean(tone[:seconds(0.15)] ** 2)) or 1)
    n = seconds(0.012)
    tick = filtered_noise(0.012, low=2500, high=9000, seed=seed + 7) * np.exp(-np.arange(n) / SR * 450)
    tone[:n] += tick * 0.05
    return tone * box_voicing(freq)


BOX_VOICING = {}   # MIDI の音番号 → 倍率（はじめて使うときに測る）


def box_voicing(freq):
    """オルゴールの音を、ホールで鳴らしたときに高さによらず同じ大きさに聞こえるように整える（ピアノの整音のように）。
    残響の手がかりは周波数ごとに細かな山と谷を持ち、オルゴールの澄んだ倍音はそれをそのまま拾う。
    同じ強さでも、ホールを通ると高さによって 0〜7.6 dB 大きくなり（高いファは +6 dB、ファ 4 は +0.5 dB）、
    特定の音だけが「キン」と飛び出したり、伴奏の一部の音だけ引っこんだりした。
    そこで、オルゴールの通り道（音そのもの＋ホールの残響 0.5。残響へ送る音には box_send() と同じ谷をつける）を通したときに
    強さ（K 特性）が何 dB 増えるかを、
    鳴りはじめ 0.15 秒（打った瞬間の大きさ）と 0.5 秒（響きがのびたところまで）で高さごとに測り（3 つの seed の平均）、
    その 2 つの平均が全体の中央の値より大きい高さだけ、その差だけ弱める倍率を返す（4 dB まで）。
    どちらか一方だけでそろえると、もう一方のばらつきが残る（試した結果、2 つの平均がいちばん偏りが少ない）。
    響きの小さい高さを強めることはしない（ラ 5 などは box_send() で響きを弱めてあり、ここで強めると
    そのふくらみが戻って、次の音に重なってしまうため）。"""
    if not BOX_VOICING:
        span = seconds(0.5)
        level = next(wet for name, wet, _ in Stems.FX if name == 'box')   # オルゴールにかける残響の量（Stems と同じ）
        size = 1 << int(np.ceil(np.log2(2 * span)))
        room = np.fft.rfft(IR_HALL[:, :span], size, axis=1) * box_send_response(np.fft.rfftfreq(size, 1 / SR))
        gains = {}
        for m in range(50, 98):
            f = 440.0 * 2 ** ((m - 69) / 12)
            ratio = np.zeros(2)
            for seed in (1, 2, 3):
                dry = bell(f, box_length(f), seed=seed)[:span] * np.sqrt(0.5)
                wet = np.fft.irfft(np.fft.rfft(dry, size) * room, size, axis=1)[:, :span]
                both = np.stack([dry, dry])
                plain = np.sum(k_weight(both) ** 2, axis=0)
                hall = np.sum(k_weight(both + level * wet) ** 2, axis=0)
                ratio += [hall[:seconds(0.15)].sum() / plain[:seconds(0.15)].sum(), hall.sum() / plain.sum()]
            gains[m] = np.mean(10 * np.log10(ratio / 3))
        middle = np.median(list(gains.values()))
        for m, g in gains.items():
            BOX_VOICING[m] = 10 ** (np.clip(middle - g, -4.0, 0.0) / 20)
    m = int(round(69 + 12 * np.log2(freq / 440.0)))
    return BOX_VOICING.get(m, 1.0)


BOX_SEND = {}   # MIDI の音番号 → 残響へ送る量の補正（dB。0 以下。はじめて使うときに測る）


def box_send_cuts():
    """ホールの響きがふくらみすぎる高さと、そこで残響へ送る量を何 dB 弱めるか。
    澄んだオルゴールの音は、ホールの響きの細かな山に基音が当たると、打ってから 0.2〜0.7 秒ほどで響きが大きくふくらむ
    （ラ 5 では、響きだけで、打った瞬間の音より 5〜7 dB 大きくなることがある）。8 分音符で続くと、次の音がちょうどその
    ふくらみの上に乗り、そこだけ音が飛び出していた（16.5・52.5・61.125 秒のシ♭など）。
    そこで高さごとに、打った瞬間（0〜0.15 秒）の音そのものの強さに対する、0.15〜0.75 秒の響きの強さ（K 特性）を測り
    （4 つの seed の平均）、全体の中央の値より大きい高さだけ、その差だけ残響へ送る量を弱める（6 dB まで。強める高さはない）。"""
    if not BOX_SEND:
        span, head = seconds(0.75), seconds(0.15)
        size = 1 << int(np.ceil(np.log2(2 * span)))
        room = np.fft.rfft(IR_HALL[:, :span], size, axis=1)
        bloom = {}
        for m in range(50, 98):
            f = 440.0 * 2 ** ((m - 69) / 12)
            ratio = 0.0
            for seed in (1, 2, 3, 4):
                dry = bell(f, box_length(f), seed=seed)[:span]
                wet = np.fft.irfft(np.fft.rfft(dry, size) * room, size, axis=1)[:, :span]
                ratio += (np.sum(k_weight(wet)[:, head:] ** 2) / 2) / np.sum(k_weight(dry[None, :])[0, :head] ** 2)
            bloom[m] = 10 * np.log10(ratio / 4)
        middle = np.median(list(bloom.values()))
        for m, b in bloom.items():
            BOX_SEND[m] = -float(np.clip(b - middle, 0.0, 6.0))
    return BOX_SEND


def box_send_response(freqs):
    """オルゴールを残響へ送るときの EQ（周波数ごとの複素の応答）。ふくらみすぎる高さの基音（と、bell() が重ねる
    0.18 % 高い音）にだけ、細いピーキング EQ（Q = 30、2 次の IIR。前に響かない）で谷をつける。隣の半音はほぼ変えない。"""
    response = np.ones(len(freqs), dtype=complex)
    for m, cut in box_send_cuts().items():
        if cut < -0.05:
            response *= _peaking(440.0 * 2 ** ((m - 69) / 12) * 1.0009, cut, 30.0, freqs)
    return response


def box_send(data):
    """オルゴールの音を、box_send_response() の EQ を通して残響へ送る音にする（K 特性と同じく FFT で）。"""
    n = data.shape[1]
    size = 1 << int(np.ceil(np.log2(n + seconds(0.5))))
    response = box_send_response(np.fft.rfftfreq(size, 1 / SR))
    return np.stack([np.fft.irfft(np.fft.rfft(ch, size) * response, size)[:n] for ch in data])


def box_length(freq):
    """高い音ほど早く消える（オルゴールらしく）。"""
    return float(np.clip(3.3 - 1.1 * np.log2(freq / hz('C5')), 1.8, 3.6))


def woodwind(freq, dur, seed, attack=0.08, release=0.3, vibrato=0.0042, breath=0.03):
    """やわらかい木管（オカリナやフルートのような）旋律の音。息の音と、遅れてかかるビブラートつき。"""
    rng = np.random.default_rng(seed)
    n = seconds(dur + release)
    t = np.arange(n) / SR
    depth = vibrato * np.clip((t - 0.22) / 0.5, 0, 1)
    inst = freq * (1 + depth * np.sin(TAU * rng.uniform(4.7, 5.3) * t + rng.uniform(0, TAU)))
    phase = TAU * np.cumsum(inst) / SR
    tone = np.zeros(n)
    for h, amp in enumerate([1.0, 0.28, 0.11, 0.045, 0.02], start=1):
        if freq * h < 9000:
            tone += amp * np.sin(h * phase + rng.uniform(0, TAU))
    tone /= np.max(np.abs(tone)) or 1
    air = filtered_noise(dur + release, low=freq * 1.3, high=min(9000.0, freq * 7), seed=seed + 1)
    air /= np.max(np.abs(air)) or 1
    chiff = np.exp(-t / 0.035)
    body = tone + air * (breath + 0.1 * chiff)
    # 吹きはじめから少しふくらみ、終わりへ向けてわずかに弱まる
    shape = 0.86 + 0.14 * np.sin(np.pi * np.clip(t / max(dur, 0.2), 0, 1))
    out = body * shape * envelope(n, attack, dur, release, curve=4.5)
    return out / (np.max(np.abs(out)) or 1)


def string_note(name, dur, attack, release, seed, tilt=1.35):
    """弦の合奏のような持続音（synth.pad を、やわらかめの設定で）。"""
    return pad(hz(name), dur, attack, release, harmonics=18, tilt=tilt, voices=3, detune=7, vibrato=0.0022,
               seed=seed, ceiling=7000, lfo=0.11)


def strings(bus, names, start, dur, gain, attack=1.1, release=2.4, seed=0, width=0.5, tilt=1.35):
    """弦の和音。names は低い声から順に。オーケストラの並びのように、高い声を左、低い声を右に置く
    （ハープは低い音が左・高い音が右なので、全体で左右がかたよらない）。"""
    for i, name in enumerate(names):
        pan = (1 - 2 * i / max(1, len(names) - 1)) * width
        bus.add(string_note(name, dur, attack, release, seed + i, tilt), start, gain, pan)


def bass(bus, name, start, dur, gain, attack=0.35, release=1.6, cello=0.0, seed=0):
    """低音。sub（基音）に、必要なら 1 オクターブ上の弓で弾く低弦を重ねる（小さなスピーカーでも聞こえるように）。"""
    bus.add(sub(hz(name), dur, attack=attack, release=release), start, gain)
    if cello:
        tone = pad(hz(octave(name, 1)), dur, attack * 1.2, release, harmonics=10, tilt=1.8, voices=2, detune=5,
                   seed=seed, ceiling=2500, lfo=0.09)
        bus.add(tone, start, cello, 0.0)


def pluck(freq, seed, length=0.9):
    """はじく音（ピチカートのような、短く丸いハープ）。"""
    return harp(freq, length, seed=seed, brightness=2.3)


def page_swish(seed):
    """紙をめくる「さらっ」という音。1.2 秒（T-0.7〜T+0.5）で、0.45 秒（T-0.25）がいちばん大きい。"""
    dur, peak = 1.2, 0.45
    n = seconds(dur)
    t = np.arange(n) / SR
    rise = np.sin(0.5 * np.pi * np.clip(t / peak, 0, 1)) ** 2.4
    fall = np.clip((dur - t) / (dur - peak), 0, 1) ** 2.2
    env = np.where(t < peak, rise, fall)
    rng = np.random.default_rng(seed)
    # 紙のこすれ：20 ミリ秒ほどの細かさで、不規則にゆれる
    k = seconds(0.018)
    grain = np.abs(rng.standard_normal(n // k + 3))
    grain = np.interp(np.arange(n) / k, np.arange(len(grain)), grain)
    grain = 0.5 + 0.5 * grain / grain.max()
    hiss = sweep_noise(dur, 1500, 4200, width_oct=1.2, seed=seed, curve=1.0)
    body = filtered_noise(dur, low=450, high=2200, seed=seed + 1)
    sig = (0.85 * hiss + 0.4 * body) * env * grain
    return sig / (np.max(np.abs(sig)) or 1)


class LeadBus(Bus):
    """物語の時刻で書きこむと、lead 秒うしろ（ファイルの時刻）に置く書き込み先（ムービーの曲の前奏のぶん）。"""

    def __init__(self, duration, lead=0.0):
        super().__init__(duration)
        self.lead = lead

    def add(self, sig, at, gain=1.0, pan=0.0):
        super().add(sig, at + self.lead, gain, pan)


def add_moving(bus, sig, start, gain, pan_from, pan_to):
    """左右の位置を動かしながら書きこむ（めくれる紙・風が横切る）。"""
    s = seconds(start + getattr(bus, 'lead', 0.0))
    e = min(bus.n, s + len(sig))
    part = sig[: e - s] * gain
    angle = (np.linspace(pan_from, pan_to, len(part)) + 1) * np.pi / 4
    bus.data[0, s:e] += part * np.cos(angle)
    bus.data[1, s:e] += part * np.sin(angle)


def reverse_swell(bus, notes, end_at, length=1.0, gain=0.3, seed=0):
    """鳴った和音を逆再生したような、吸いこまれてふくらむ音。end_at でいちばん大きくなる。"""
    tmp = Bus(length + 3.4)
    for i, name in enumerate(notes):
        tmp.add(bell(hz(name), 2.6, seed=seed + i), 0.0, 0.5, -0.5 + i / max(1, len(notes) - 1))
    wet = match_balance(reverb(tmp.data, IR_HALL, wet=1.0, dry=0.5), tmp.data)
    rev = wet[:, ::-1][:, -seconds(length):]
    rev = rev * np.linspace(0.0, 1.0, rev.shape[1]) ** 2
    s = seconds(end_at - length + getattr(bus, 'lead', 0.0))
    e = min(bus.n, s + rev.shape[1])
    bus.data[:, s:e] += rev[:, : e - s] * gain


def glide(bus, names, start, end, gain, seed, kind='harp', length=1.6, pan=(-0.5, 0.5), curve=1.0, swell=(0.55, 1.0)):
    """グリッサンド（names を start〜end に並べる。最後の音が end ちょうどに鳴る）。"""
    count = len(names)
    for i, name in enumerate(names):
        frac = i / max(1, count - 1)
        when = start + (end - start) * frac ** curve
        level = gain * (swell[0] + (swell[1] - swell[0]) * frac)
        voice = harp(hz(name), length, seed=seed + i) if kind == 'harp' else glass(hz(name), length, seed=seed + i)
        bus.add(voice, when, level, pan[0] + (pan[1] - pan[0]) * frac)


def midi(name):
    return int(round(69 + 12 * np.log2(hz(name) / 440.0)))


# ---------------------------------------------------------------- 音の大きさ（BS.1770）と仕上げ

def _biquad(b, a, freqs):
    z = np.exp(-1j * TAU * freqs / SR)
    return (b[0] + b[1] * z + b[2] * z * z) / (a[0] + a[1] * z + a[2] * z * z)


def _peaking(f0, gain_db, q, freqs):
    """ピーキング EQ（RBJ の式の 2 次 IIR）の、周波数ごとの複素の応答。gain_db が負なら谷になる。"""
    a = 10 ** (gain_db / 40)
    w0 = TAU * f0 / SR
    alpha = np.sin(w0) / (2 * q)
    return _biquad([1 + alpha * a, -2 * np.cos(w0), 1 - alpha * a], [1 + alpha / a, -2 * np.cos(w0), 1 - alpha / a], freqs)


def _k_response(freqs):
    """BS.1770 の K 特性（高域の棚＋低域カット）。係数は ffmpeg の ebur128 と同じ求め方。"""
    f0, gain_db, q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    k = np.tan(np.pi * f0 / SR)
    vh = 10 ** (gain_db / 20)
    vb = vh ** 0.4996667741545416
    a0 = 1 + k / q + k * k
    shelf = _biquad([(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0],
                    [1.0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], freqs)
    f0, q = 38.13547087602444, 0.5003270373238773
    k = np.tan(np.pi * f0 / SR)
    a0 = 1 + k / q + k * k
    high_pass = _biquad([1.0, -2.0, 1.0], [1.0, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], freqs)
    return shelf * high_pass


def k_weight(data):
    n = data.shape[1]
    size = 1 << int(np.ceil(np.log2(n + seconds(0.5))))
    response = _k_response(np.fft.rfftfreq(size, 1 / SR))
    return np.stack([np.fft.irfft(np.fft.rfft(ch, size) * response, size)[:n] for ch in data])


def block_power(data, window=0.4, hop=0.1):
    """window 秒ずつ（hop 秒おき）の、K 特性をかけた平均の強さ。返り値は（各区間の頭の時刻, 強さ）。"""
    power = np.sum(k_weight(data) ** 2, axis=0)
    run = np.concatenate([[0.0], np.cumsum(power)])
    w, h = seconds(window), seconds(hop)
    starts = np.arange(0, len(power) - w + 1, h)
    return starts / SR, (run[starts + w] - run[starts]) / w


def to_lufs(power):
    return -0.691 + 10 * np.log10(np.maximum(power, 1e-20))


def integrated_lufs(data):
    """ラウドネス（LUFS、BS.1770 のゲートつき）。"""
    _, z = block_power(data)
    z = z[to_lufs(z) > -70]
    gate = to_lufs(np.mean(z)) - 10
    return float(to_lufs(np.mean(z[to_lufs(z) > gate])))


def oversampled_peak(data, factor=4):
    """標本のあいだの山（トゥルーピーク）も含めた、標本ごとの大きさ。4 倍に細かくして測る。"""
    n = data.shape[1]
    env = np.zeros(n)
    for ch in data:
        up = np.fft.irfft(np.fft.rfft(ch), n * factor) * factor
        env = np.maximum(env, np.abs(up).reshape(n, factor).max(axis=1))
    return env


def limit(data, ceiling_db, release=0.16, attack=0.004, cyclic=False):
    """トゥルーピークが ceiling_db を超えそうなところだけ、先読みしてなめらかに下げる。
    cyclic=True のときはループとして扱い、終わりと頭で下げ方がつながるようにする。"""
    n = data.shape[1]
    if cyclic:
        return limit(np.concatenate([data, data, data], axis=1), ceiling_db, release, attack)[:, n:2 * n]
    need = np.minimum(1.0, 10 ** (ceiling_db / 20) / np.maximum(oversampled_peak(data), 1e-9))
    if need.min() >= 1.0:
        return data
    k = max(1, seconds(attack))
    ahead = need.copy()
    for j in range(1, k + 1):
        np.minimum(ahead[:-j], need[j:], out=ahead[:-j])
    # 下げはじめを k 標本の移動平均でなめらかに（山の位置では必ず need 以下になる）
    run = np.concatenate([[0.0], np.cumsum(ahead)])
    smooth = ahead.copy()
    smooth[k - 1:] = (run[k:] - run[:-k]) / k
    # 戻りは 64 標本ごとに、指数的に 1 へ
    blk = 64
    m = int(np.ceil(n / blk))
    lows = np.concatenate([smooth, np.ones(m * blk - n)]).reshape(m, blk).min(axis=1)
    coef = 1 - np.exp(-blk / (release * SR))
    held = np.empty(m)
    g = 1.0
    for i in range(m):
        g = min(lows[i], g + (1 - g) * coef)
        held[i] = g
    rel = np.interp(np.arange(n), (np.arange(m) + 0.5) * blk, held)
    return data * np.minimum(smooth, rel)


def master(data, target, ceiling_db, cyclic=False):
    """ラウドネスを target（LUFS）にそろえ、トゥルーピークを ceiling_db 以下に抑える。"""
    def measure_lufs(x):
        return integrated_lufs(np.concatenate([x, x, x], axis=1) if cyclic else x)

    gain = 10 ** ((target - measure_lufs(data)) / 20)
    for _ in range(4):
        out = limit(data * gain, ceiling_db, cyclic=cyclic)
        now = measure_lufs(out)
        if abs(now - target) < 0.03:
            break
        gain *= 10 ** ((target - now) / 20)
    return out


def fade_out(data, start, end):
    """start〜end 秒で静かに消し、end 秒より後は無音にする。"""
    a, b = seconds(start), min(data.shape[1], seconds(end))
    data[:, a:b] *= np.cos(0.5 * np.pi * np.linspace(0, 1, b - a)) ** 2
    data[:, b:] = 0
    return data


# ---------------------------------------------------------------- 書き出しと測定

def write_mp3(name, data, bitrate='160k'):
    os.makedirs(OUT, exist_ok=True)
    rng = np.random.default_rng(1)
    dither = (rng.uniform(-0.5, 0.5, data.shape) + rng.uniform(-0.5, 0.5, data.shape)) / 32767
    pcm = np.clip(np.round((data + dither).T * 32767), -32768, 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as handle:
        path = handle.name
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    target = os.path.join(OUT, name)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-codec:a', 'libmp3lame', '-b:a', bitrate,
                    target], check=True)
    os.unlink(path)
    return target


def measure(path):
    """ffmpeg で測る（ebur128 のラウドネスとトゥルーピーク、loudnorm の値、長さ）。"""
    res = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true:framelog=quiet',
                          '-f', 'null', '-'], capture_output=True, text=True)
    summary = res.stderr[res.stderr.rfind('Summary:'):]
    lines = [line.strip() for line in summary.splitlines()]
    pick = lambda key: float(next(line for line in lines if line.startswith(key)).split()[1])  # noqa: E731
    res = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'loudnorm=print_format=json',
                          '-f', 'null', '-'], capture_output=True, text=True)
    norm = json.loads(res.stderr[res.stderr.rfind('{'):res.stderr.rfind('}') + 1])
    probe = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path],
                           capture_output=True, text=True)
    return dict(lufs=pick('I:'), true_peak=pick('Peak:'), lra=pick('LRA:'), norm_lufs=float(norm['input_i']),
                norm_tp=float(norm['input_tp']), duration=float(probe.stdout.strip()),
                kb=os.path.getsize(path) / 1024)


def decoded(path):
    """mp3 を ffmpeg で読みもどす（再生されるのと同じ音で測るため）。"""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype='<f4').reshape(-1, 2).T.astype(np.float64)


def publish(name, data, target, cyclic=False, head=0.0):
    """仕上げて mp3 に書き出し、読みもどして測りなおす。
    mp3（CBR 160k）にすると音がわずかに小さくなる（約 -0.45 dB）ので、測った差のぶんだけ補ってやりなおす。
    トゥルーピークが上限（TP_LIMIT）に近すぎるときも、制限を少し深くしてやりなおす。
    head > 0 のとき（ループ）は、仕上げたあとに頭 head 秒の複製を後ろにつなげ、そのあとファイルの頭 HEAD_FADE 秒だけを
    そっと立ち上げる（最初の複製が音量 1 で始まっても「プツッ」といわないように。後ろの複製はそのまま）。"""
    offset, ceiling = 0.0, TP_LIMIT - 0.8
    for _ in range(6):
        out = master(data, target + offset, ceiling, cyclic=cyclic)
        if head:
            out = np.concatenate([out, out[:, : seconds(head)]], axis=1)
            k = seconds(HEAD_FADE)
            out[:, :k] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(k) / k)
        path = write_mp3(name, out)
        back = decoded(path)
        lufs = integrated_lufs(back)
        peak = 20 * np.log10(oversampled_peak(back).max())
        if abs(lufs - target) <= 0.05 and peak <= TP_LIMIT - 0.2:
            break
        offset += target - lufs
        if peak > TP_LIMIT - 0.2:
            ceiling -= peak - (TP_LIMIT - 0.3)
    m = measure(path)
    m.update(decoded_lufs=lufs, decoded_tp=peak)
    print(f"{name}: {m['duration']:.2f}s, {m['kb']:.0f} KB | ebur128 {m['lufs']:.1f} LUFS, true peak {m['true_peak']:.1f} dBTP, "
          f"LRA {m['lra']:.1f} LU | loudnorm {m['norm_lufs']:.2f} LUFS, {m['norm_tp']:.2f} dBTP | "
          f"decoded {lufs:.2f} LUFS, {peak:.2f} dBTP")
    return m


# ---------------------------------------------------------------- 書きこみの道具

THIRDS = 20.0 * 2 ** (np.arange(31) / 3)   # 1/3 オクターブの中心（20 Hz〜20 kHz）


def match_balance(sig, ref, rounds=3):
    """sig（楽器の音＋残響）の左右の比を、1/3 オクターブごとに ref（楽器そのものの音）の左右の比にそろえる。
    オルゴールやガラスの音は決まった高さの倍音が長くのびるので、残響の手がかりの「その高さでの」左右の違い
    （大きさと位相）をそのまま拾う。音そのものと残響の初めの部分が重なると、左右で強めあったり弱めあったりして、
    左に置いた伴奏が右へ寄って聞こえることさえある。そこで、足し終えた音の帯域ごとの左右の音量だけを
    なめらかに直す（時間の形はそのまま。直す量は ±6 dB まで）。音のほとんどない帯域は直さない。"""
    n = sig.shape[1]
    size = 1 << int(np.ceil(np.log2(n + seconds(1.0))))
    freqs = np.fft.rfftfreq(size, 1 / SR)
    edges = np.searchsorted(freqs, 20.0 * 2 ** (np.arange(-0.5, len(THIRDS)) / 3))

    def bands(power):
        run = np.concatenate([np.zeros((2, 1)), np.cumsum(power, axis=1)], axis=1)
        return run[:, edges[1:]] - run[:, edges[:-1]]

    want = bands(np.abs(np.fft.rfft(ref, size, axis=1)) ** 2)
    spec = np.fft.rfft(sig, size, axis=1)
    logf = np.log2(np.maximum(freqs, 1.0))
    for _ in range(rounds):   # 帯域の中では直す量が直線で変わるので、何回かくり返して帯域ごとの比を合わせこむ
        have = bands(np.abs(spec) ** 2)
        used = (have.sum(axis=0) > have.sum(axis=0).max() * 1e-6) & (want.min(axis=0) > 0) & (have.min(axis=0) > 0)
        fix = np.zeros(len(THIRDS))
        fix[used] = 10 * np.log10(want[0, used] / want[1, used]) - 10 * np.log10(have[0, used] / have[1, used])
        curve = np.interp(logf, np.log2(THIRDS), np.clip(fix, -6.0, 6.0))   # 左右の差を直す量（dB）
        spec[0] *= 10 ** (curve / 40)    # 左を半分、右を半分ずつ動かす
        spec[1] *= 10 ** (-curve / 40)
    return np.fft.irfft(spec, size, axis=1)[:, :n]


class Stems:
    """楽器ごとの書きこみ先。残響のかけ方を楽器ごとに変えて、最後にまとめる。
    オルゴールは、ホールでふくらみすぎる高さだけ弱めてから残響へ送る（box_send()）。
    残響を足した音は、楽器そのもの（dry）と同じ左右の位置に聞こえるように、帯域ごとの左右の比をそろえてから足す。"""
    FX = [('box', 0.5, 'hall'), ('glass', 0.6, 'hall'), ('harp', 0.4, 'hall'), ('pluck', 0.28, 'hall'),
          ('wind', 0.36, 'hall'), ('strings', 0.36, 'hall'), ('low', 0.12, 'room'), ('air', 0.45, 'hall')]

    def __init__(self, dur, lead=0.0):
        # lead > 0（ムービーの曲）：物語の時刻で書きこみ、ファイルでは lead 秒うしろに置く（ファイルは dur + lead 秒）
        for name, _, _ in self.FX:
            setattr(self, name, LeadBus(dur + lead, lead))

    def mix(self):
        total = np.zeros_like(self.box.data)
        for name, wet, ir in self.FX:
            dry = getattr(self, name).data
            if np.any(dry):
                send = box_send(dry) if name == 'box' else dry       # オルゴールは、ふくらみすぎる高さを弱めて送る
                room = reverb(send, IR_HALL if ir == 'hall' else IR_ROOM, wet=wet, dry=0.0)
                total += match_balance(dry + room, dry)
        return total


def phrase(bus, notes, bar0, gain, seed, kind='box', pan=0.15, jitter=0.007):
    """旋律を書きこむ。notes は（小節, 拍, 音, 拍数）。見開きの頭（0 小節目の 0 拍）の音だけは時刻をずらさない
    （ページをめくった瞬間に、ちょうど着地させるため）。そのほかは少しだけ揺らして、手で弾いたようにする。"""
    rng = np.random.default_rng(seed)
    top = max(hz(n) for _, _, n, _ in notes)
    # 旋律のいちばん高い音は少しだけ強く。ただし高いファ（F6）のような音域は、オルゴールでは耳に刺さりやすいので
    # 逆に控えめにする（スマートフォンのスピーカーでも「キン」と飛び出さないように）
    top_gain = 1.06 if top <= hz('D6') else 0.8
    for i, (bar, beat, name, beats) in enumerate(notes):
        when = at(bar0 + bar, beat)
        if bar or beat:
            when += rng.uniform(-jitter, jitter)
        freq = hz(name)
        landing = 0.88 if not (bar or beat) else 1.0   # 見開きの頭の着地は、やわらかく
        if kind == 'box':
            vel = (1.0 if beats >= 1.5 else 0.9 if beats >= 1 else 0.8) * (top_gain if freq == top else 1.0) * landing
            bus.add(music_box(freq, box_length(freq), seed + i), when, gain * vel * rng.uniform(0.95, 1.04),
                    pan + rng.uniform(-0.06, 0.06))
        else:
            vel = (1.0 if beats >= 1 else 0.9) * landing * rng.uniform(0.96, 1.03)
            tone = woodwind(freq, beats * BEAT + 0.06, seed + i, release=0.32 if beats < 3 else 0.8)
            bus.add(tone, when, gain * vel, pan)


# ================================================================ ムービーの曲（ヘ長調）

# 和音：低音、弦（下の 3 声と、上の声）、ハープの分散和音（8 分音符 8 つ）
CHORDS = {
    'F':      dict(bass='F2',  pad=['A3', 'C4', 'F4'],  top='A4',  arp=['F3', 'C4', 'F4', 'A4', 'C5', 'A4', 'F4', 'C4']),
    'Dm7':    dict(bass='D2',  pad=['A3', 'C4', 'F4'],  top='A4',  arp=['D3', 'A3', 'C4', 'F4', 'A4', 'F4', 'C4', 'A3']),
    'Bb':     dict(bass='Bb1', pad=['Bb3', 'D4', 'F4'], top='Bb4', arp=['Bb2', 'F3', 'Bb3', 'D4', 'F4', 'D4', 'Bb3', 'F3']),
    'Bbmaj7': dict(bass='Bb1', pad=['A3', 'D4', 'F4'],  top='A4',  arp=['Bb2', 'F3', 'A3', 'D4', 'F4', 'D4', 'A3', 'F3']),
    'Bbmaj9': dict(bass='Bb1', pad=['A3', 'C4', 'D4', 'F4'], top='A4',
                   arp=['Bb2', 'F3', 'A3', 'C4', 'D4', 'F4', 'A4', 'C5']),
    'Gm7':    dict(bass='G1',  pad=['Bb3', 'D4', 'F4'], top='Bb4', arp=['G2', 'D3', 'F3', 'Bb3', 'D4', 'Bb3', 'F3', 'D3']),
    'Gm9':    dict(bass='G1',  pad=['Bb3', 'D4', 'F4'], top='A4',  arp=['G2', 'D3', 'F3', 'A3', 'Bb3', 'A3', 'F3', 'D3']),
    'C7':     dict(bass='C2',  pad=['Bb3', 'C4', 'E4'], top='G4',  arp=['C3', 'G3', 'Bb3', 'E4', 'G4', 'E4', 'Bb3', 'G3']),
    'C9sus4': dict(bass='C2',  pad=['Bb3', 'D4', 'F4'], top='G4',  arp=['C3', 'G3', 'Bb3', 'D4', 'F4', 'D4', 'Bb3', 'G3']),
    'Am7':    dict(bass='A1',  pad=['A3', 'C4', 'E4'],  top='G4',  arp=['A2', 'E3', 'G3', 'C4', 'E4', 'C4', 'G3', 'E3']),
}

# 見開き 1〜7 の和音（小節, 拍, 拍数, 和音）。小節は 0 始まり（0〜2 がイントロ、見開き k は 3k〜3k+2 小節）
PROGRESSION = [
    (3, 0, 4, 'F'), (4, 0, 4, 'Dm7'), (5, 0, 2, 'Bb'), (5, 2, 2, 'C7'),                  # 見開き 1
    (6, 0, 4, 'F'), (7, 0, 4, 'Bbmaj7'), (8, 0, 2, 'Gm7'), (8, 2, 2, 'C7'),               # 見開き 2
    (9, 0, 4, 'Dm7'), (10, 0, 4, 'Bbmaj7'), (11, 0, 2, 'Gm7'), (11, 2, 2, 'C7'),          # 見開き 3（偽終止の Dm から）
    (12, 0, 4, 'Am7'), (13, 0, 4, 'Dm7'), (14, 0, 2, 'Gm7'), (14, 2, 2, 'C7'),            # 見開き 4（5 度ずつ下って主題へ）
    (15, 0, 4, 'F'), (16, 0, 4, 'Dm7'), (17, 0, 2, 'Bb'), (17, 2, 2, 'C7'),               # 見開き 5
    (18, 0, 4, 'F'), (19, 0, 4, 'Bbmaj7'), (20, 0, 2, 'Gm7'), (20, 2, 2, 'Am7'),          # 見開き 6
    (21, 0, 4, 'Bbmaj9'), (22, 0, 2, 'Gm9'), (22, 2, 1, 'C9sus4'), (22, 3, 1, 'C7'), (23, 0, 4, 'F'),  # 見開き 7
]

# 見開きごとの強さと編成（1・2 はやさしく、3・4 はあたたかく、5・6 はにぎやかに、7 はいちばん歌う）
# 5 は主題が戻るところなので 6・7 より少しだけ控えめに（いちばん大きな山は 6・7。高いファを控えめにしたぶん、
# 7 は弦を厚くして、旋律の 1 音ではなく合奏で盛り上げる）
DYN = {
    1: dict(strings=0.05, top=False, attack=1.3, low=0.065, cello=0.012, harp='root', harp_gain=0.06, pluck=0.0, box=0.17),
    2: dict(strings=0.054, top=False, attack=1.2, low=0.07, cello=0.015, harp='quarter', harp_gain=0.06, pluck=0.0, box=0.175),
    3: dict(strings=0.062, top=True, attack=1.0, low=0.085, cello=0.035, harp='eighth', harp_gain=0.062, pluck=0.12, box=0.12),
    4: dict(strings=0.066, top=True, attack=1.0, low=0.09, cello=0.04, harp='eighth', harp_gain=0.068, pluck=0.125, box=0.11),
    5: dict(strings=0.089, top=True, attack=1.5, low=0.1, cello=0.055, harp='eighth', harp_gain=0.088, pluck=0.13, box=0.205),
    6: dict(strings=0.104, top=True, attack=1.6, low=0.105, cello=0.06, harp='eighth', harp_gain=0.095, pluck=0.13, box=0.24),
    7: dict(strings=0.095, top=True, attack=1.2, low=0.1, cello=0.055, harp='eighth', harp_gain=0.084, pluck=0.0, box=0.22),
}

# 主題（オルゴール）。（見開きの中の小節, 拍, 音, 拍数）。旋律は始まりのラに戻ってくる（＝めぐる）
THEME = [(0, 0, 'A5', 2), (0, 2, 'G5', .5), (0, 2.5, 'A5', .5), (0, 3, 'C6', 1),            # ラ ― ソラ ド
         (1, 0, 'D6', 1.5), (1, 1.5, 'C6', .5), (1, 2, 'A5', 1), (1, 3, 'G5', 1),           # レ ― ド ラ ソ
         (2, 0, 'F5', 1), (2, 1, 'G5', .5), (2, 1.5, 'A5', .5), (2, 2, 'Bb5', 1), (2, 3, 'G5', 1)]  # ファ ソラ シ♭ ソ
THEME_HIGH = THEME[:4] + [(1, 0, 'F6', 1.5), (1, 1.5, 'E6', .5), (1, 2, 'D6', 1), (1, 3, 'C6', 1)]  # 高いファから下る
THEME_2 = THEME_HIGH + [(2, 0, 'Bb5', 1), (2, 1, 'A5', .5), (2, 1.5, 'G5', .5), (2, 2, 'E5', 2)]   # → 27.0 で F5 に着地
THEME_6 = THEME_HIGH + [(2, 0, 'Bb5', 1), (2, 1, 'A5', .5), (2, 1.5, 'Bb5', .5), (2, 2, 'C6', 2)]  # → 63.0 で D6 に着地
# 中間部（木管）。主題のリズムで、低いところを歌う
BRIDGE = [(0, 0, 'D5', 2), (0, 2, 'C5', .5), (0, 2.5, 'D5', .5), (0, 3, 'F5', 1),
          (1, 0, 'A5', 1.5), (1, 1.5, 'G5', .5), (1, 2, 'F5', 1), (1, 3, 'D5', 1),
          (2, 0, 'G5', 1), (2, 1, 'F5', .5), (2, 1.5, 'G5', .5), (2, 2, 'Bb5', 2)]
BRIDGE_2 = [(0, 0, 'A5', 2), (0, 2, 'G5', .5), (0, 2.5, 'F5', .5), (0, 3, 'E5', 1),
            (1, 0, 'D5', 1.5), (1, 1.5, 'E5', .5), (1, 2, 'F5', 1), (1, 3, 'A5', 1),
            (2, 0, 'Bb5', 1), (2, 1, 'A5', .5), (2, 1.5, 'Bb5', .5), (2, 2, 'C6', 1), (2, 3, 'Bb5', 1)]
# 対旋律（木管）。見開き 5 は主題と反対向きに動き、見開き 6 は主題の 10 度下で寄りそう
COUNTER_5 = [(0, 0, 'A5', 1), (0, 1, 'F5', 1), (0, 2, 'C5', 2),
             (1, 0, 'F4', 1.5), (1, 1.5, 'A4', .5), (1, 2, 'C5', 1), (1, 3, 'D5', 1),
             (2, 0, 'D5', 1), (2, 1, 'Bb4', 1), (2, 2, 'C5', 1), (2, 3, 'E5', 1)]
COUNTER_6 = [(0, 0, 'F5', 1), (0, 1, 'C5', 1), (0, 2, 'A4', 2),
             (1, 0, 'D5', 1.5), (1, 1.5, 'C5', .5), (1, 2, 'Bb4', 1), (1, 3, 'A4', 1),
             (2, 0, 'G4', 1), (2, 1, 'F4', .5), (2, 1.5, 'G4', .5), (2, 2, 'A4', 2)]
# 見開き 7：いちばん歌うところ。最高音のファを長くのばし、最後は主題が始まったラに戻る
CODA = [(0, 0, 'D6', 2), (0, 2, 'C6', .5), (0, 2.5, 'D6', .5), (0, 3, 'F6', 2.5),
        (1, 1.5, 'E6', .5), (1, 2, 'D6', 1), (1, 3, 'C6', 1), (2, 0, 'A5', 4)]


def spread_of(bar):
    return (bar - 3) // 3 + 1


def accompany(s):
    """弦・低音・ハープ・はじく低音を、和音の進行どおりに書きこむ。"""
    rng = np.random.default_rng(500)
    for k, (bar, beat, beats, name) in enumerate(PROGRESSION):
        d = DYN[spread_of(bar)]
        c = CHORDS[name]
        start = at(bar, beat)
        length = beats * BEAT
        if bar == 23:
            # 最後の小節：主和音を 72.0 秒までのばし、そこから余韻へ（名前のループが同じ和音で重なる）
            strings(s.strings, ['F3', 'A3', 'C4', 'F4', 'A4'], start, MOVIE_END - start, d['strings'] * 0.85,
                    attack=0.9, release=3.0, seed=600 + 10 * k)
            bass(s.low, 'F2', start, MOVIE_END - start, d['low'] * 0.85, attack=0.25, release=2.2,
                 cello=d['cello'] * 0.85, seed=650)
            roll = ['F2', 'C3', 'F3', 'A3', 'C4', 'F4', 'A4', 'C5']
            for i, note in enumerate(roll):
                s.harp.add(harp(hz(note), 3.4, seed=690 + i), start + 0.05 * i, 0.05 * (1 - 0.04 * i),
                           -0.25 + 0.8 * i / (len(roll) - 1))
            continue
        voices = c['pad'] + ([c['top']] if d['top'] else [])
        strings(s.strings, voices, start, length + 0.2, d['strings'], attack=d['attack'], release=2.3, seed=600 + 10 * k)
        bass(s.low, c['bass'], start, length + 0.05, d['low'], attack=0.3, release=1.3, cello=d['cello'], seed=650 + k)
        turn = 0.85 if any(abs(start - T) < 1e-6 for T in PAGE_TURNS) else 1.0   # めくる拍は強くしない
        arp = c['arp']
        if d['harp'] == 'root':
            events = [(0.0, arp[0], 1.0)]
        elif d['harp'] == 'quarter':
            events = [(float(i), arp[j], 1.0 if i == 0 else 0.8) for i, j in enumerate([0, 2, 4, 2] if beats == 4 else [0, 3])]
        else:
            notes = arp[2:4] if (name == 'C7' and beats == 1) else arp
            events = [(i * 0.5, notes[i], 1.0 if i == 0 else (0.86 if i % 2 == 0 else 0.72)) for i in range(int(beats * 2))]
        for i, (b, note, vel) in enumerate(events):
            when = start + b * BEAT + (rng.uniform(-0.006, 0.006) if b else 0.0)
            # 高い音ほど右へ。ただし低い音（拍の頭の根音）は左へ寄せすぎない（低音が左にかたよらないように）
            pan = float(np.clip((midi(note) - 60) / 22, -0.25, 0.6))
            vel *= turn if b == 0 else 1.0
            s.harp.add(harp(hz(note), 2.0, seed=700 + 31 * k + i), when, d['harp_gain'] * vel * rng.uniform(0.93, 1.05), pan)
        if d['pluck']:
            for b in range(0, int(beats), 2):
                when = start + b * BEAT + (rng.uniform(-0.005, 0.005) if b else 0.0)
                s.pluck.add(pluck(hz(octave(c['bass'], 1)), seed=800 + 7 * k + b), when,
                            d['pluck'] * (turn if b == 0 else 0.8), -0.05)


def chord_sparkles(bus, spreads, per_bar, gain, seed):
    """和音の音で、高いところにきらめきを散らす（ページをめくる前後は空けておく）。"""
    rng = np.random.default_rng(seed)
    for k, (bar, beat, beats, name) in enumerate(PROGRESSION):
        if spread_of(bar) not in spreads or bar == 23:
            continue
        count = int(round(per_bar * beats / 4 + rng.uniform(-0.45, 0.45)))
        c = CHORDS[name]
        for j in range(count):
            b = float(rng.choice([x for x in (0.5, 1.5, 2.5, 3.5) if x < beats]))
            when = at(bar, beat + b) + rng.uniform(-0.01, 0.01)
            if any(T - 0.9 < when < T + 0.6 for T in PAGE_TURNS):
                continue
            note = str(rng.choice(c['pad'] + [c['top']]))[:-1] + '6'
            bus.add(glass(hz(note), rng.uniform(1.0, 1.6), seed=seed + 13 * k + j), when, gain * rng.uniform(0.6, 1.0),
                    rng.uniform(-0.7, 0.7))


def melodies(s):
    box = {k: d['box'] for k, d in DYN.items()}
    # オルゴールの旋律
    #   見開き 1・2：主題を歌う（9.0 秒ちょうどに入る）／ 42.0〜：木管に重なり、主題の再現へ導く
    #   見開き 5・6：主題が戻る ／ 見開き 7：木管とオクターブで歌い、最後のラは、そっと（69.0 から主和音の上で鳴りつづける）
    phrase(s.box, THEME, 3, box[1], seed=900)
    phrase(s.box, THEME_2, 6, box[2], seed=1000)
    phrase(s.box, BRIDGE_2[-5:], 12, box[4], seed=1350)
    phrase(s.box, THEME, 15, box[5], seed=1500)
    phrase(s.box, THEME_6, 18, box[6], seed=1600)
    phrase(s.box, CODA[:-1], 21, box[7], seed=1700)
    phrase(s.box, CODA[-1:], 21, box[7] * 0.72, seed=1760)
    # 27.0：オルゴールは F5 に着地（和音は Dm7 の偽終止）。同じ拍に、木管が中間部を歌いはじめる
    s.box.add(music_box(hz('F5'), 3.0, 1100), at(9), box[3], 0.15)
    phrase(s.wind, BRIDGE, 9, 0.11, seed=1200, kind='wind', pan=-0.2)
    phrase(s.wind, BRIDGE_2, 12, 0.118, seed=1300, kind='wind', pan=-0.2)
    # 見開き 5・6：木管の対旋律
    phrase(s.wind, COUNTER_5, 15, 0.08, seed=1550, kind='wind', pan=-0.3)
    phrase(s.wind, COUNTER_6, 18, 0.085, seed=1650, kind='wind', pan=-0.3)
    # 見開き 7：オルゴールと木管がオクターブで歌う。最高音のファにはガラスの響きを重ねる
    phrase(s.wind, [(b, bt, octave(n, -1), d) for b, bt, n, d in CODA[:-1]], 21, 0.1, seed=1750, kind='wind', pan=-0.15)
    phrase(s.wind, [(2, 0, 'A4', 4)], 21, 0.068, seed=1770, kind='wind', pan=-0.15)
    s.glass.add(glass(hz('F6'), 2.4, seed=1790), at(21, 3) + 0.004, 0.02, 0.35)
    # 69.0：主和音の上で、ラが鳴りつづける。高いきらめきを少しだけ
    s.glass.add(glass(hz('A6'), 2.6, seed=1791), at(23) + 0.006, 0.018, 0.3)
    for i, (when, name) in enumerate([(at(23, 1.5), 'C7'), (at(23, 2.5), 'F6')]):
        s.glass.add(glass(hz(name), 1.8, seed=1792 + i), when, 0.016, [-0.45, 0.45][i])
    # 主題の入り（8.25〜）の「ファ・ソ」は intro で書く
    chord_sparkles(s.glass, (2,), 1, 0.024, seed=1900)
    chord_sparkles(s.glass, (5, 6), 1.5, 0.034, seed=1950)
    chord_sparkles(s.glass, (7,), 1, 0.026, seed=1990)


def intro(s):
    """前奏とイントロ（−3〜9 秒）：闇 → 本が降りてくる → 光が集まる → 表紙がひらく → 光が満ちる → 最初の絵。"""
    # −2.45〜3.0：本がゆっくり降りてくるあいだ、F(add9) の弦が闇の中からそっと立ちのぼる
    strings(s.strings, ['F3', 'C4', 'G4', 'A4'], -2.45, 6.2, 0.042, attack=3.2, release=2.2, seed=101, tilt=1.45)
    s.low.add(sub(hz('F2'), 4.4, attack=2.4, release=1.4), -1.4, 0.04)
    # 光の輪が息をする：高く澄んだ響き（F5・C6）が、1 小節に 1 回ふくらむ（−2.4〜7.0。ふくらむ拍は前と同じ）
    halo_from = -2.4
    halo = np.zeros(seconds(10.3))
    for i, name in enumerate(['F5', 'C6']):
        tone = pad(hz(name), 9.4, 2.4, 0.9, harmonics=3, tilt=2.4, voices=2, detune=4, seed=110 + i)
        halo[:len(tone)] += tone[:len(halo)]
    t = halo_from + np.arange(len(halo)) / SR
    halo *= 0.6 + 0.4 * np.sin(np.pi * (t - 0.3) / BAR) ** 2
    s.glass.add(halo / np.max(np.abs(halo)), halo_from, 0.02)
    # −2.0〜−0.1：降りてくる本といっしょに、きらめきが高いところから一つずつ降りてくる（ド・ラ・ソ・ファ・レ）
    for i, (when, name) in enumerate([(-2.0, 'C7'), (-1.5, 'A6'), (-1.05, 'G6'), (-0.6, 'F6'), (-0.1, 'D6')]):
        s.glass.add(glass(hz(name), 2.0, seed=1160 + i), when, 0.03 * (1 - 0.08 * i), [0.35, -0.3, 0.2, -0.15, 0.05][i])
    # 0.375〜2.25：本が降りきるころ、遠くのきらめきが主題の頭（ラ ― ソラ ド）を鳴らす。1 オクターブ下にオルゴールを小さく
    twinkle = [(at(0, 0.5), 'A6'), (at(0, 2), 'G6'), (at(0, 2.5), 'A6'), (at(0, 3), 'C7')]
    for i, (when, name) in enumerate(twinkle):
        s.glass.add(glass(hz(name), 2.2, seed=120 + i), when, 0.05, [-0.3, 0.25, -0.1, 0.35][i])
        s.box.add(music_box(hz(octave(name, -1)), 2.4, 125 + i), when + 0.004, 0.06, 0.1)

    # 3.0〜6.0：表紙に光が集まる。Dm9 へ移り、上っていく分散和音がだんだん速くなる
    strings(s.strings, ['F3', 'C4', 'E4', 'A4'], 3.0, 3.1, 0.052, attack=1.7, release=1.3, seed=130, tilt=1.38)
    bass(s.low, 'D2', 3.0, 3.0, 0.055, attack=1.2, release=1.0, cello=0.015, seed=135)
    rise = ['D4', 'F4', 'A4', 'C5', 'E5', 'F5', 'A5', 'C6', 'E6', 'F6', 'A6', 'C7']
    for i, name in enumerate(rise):
        frac = i / (len(rise) - 1)
        when = 3.05 + 2.85 * frac ** 0.72
        s.harp.add(harp(hz(name), 1.8, seed=140 + i), when, 0.046 + 0.02 * frac, -0.5 + frac)
        if hz(name) >= hz('A5'):
            s.glass.add(glass(hz(name), 1.3, seed=152 + i), when + 0.003, 0.026 + 0.012 * frac, 0.5 - frac)
    n = seconds(3.3)
    tt = np.arange(n) / SR
    shape = np.where(tt < 2.95, (tt / 2.95) ** 2.2, np.cos(0.5 * np.pi * np.clip((tt - 2.95) / 0.35, 0, 1)) ** 2)
    s.air.add(sweep_noise(3.3, 700, 7000, width_oct=0.8, seed=160, curve=1.2) * shape, 3.0, 0.034)

    # 6.0〜7.4：表紙がひらく（風が横切る「ふわっ」。6.55 秒ごろが最大）
    n = seconds(1.8)
    tt = np.arange(n) / SR
    env = np.where(tt < 0.55, np.sin(0.5 * np.pi * tt / 0.55) ** 2, np.exp(-(tt - 0.55) / 0.28))
    whoosh = sweep_noise(1.8, 260, 1900, width_oct=1.1, seed=170, curve=0.7) * env
    weight = filtered_noise(1.8, low=70, high=420, seed=171) * env
    add_moving(s.air, 0.8 * whoosh + 0.45 * weight, 6.0, 0.1, -0.4, 0.4)

    # 7.0：光が満ちる。B♭maj9(#11) の和音が 6.0 から立ちのぼって 7.0 でひらき、きらめきが降りそそぐ（〜8.2）
    strings(s.strings, ['F3', 'A3', 'D4', 'E4', 'C5'], 6.0, 2.3, 0.058, attack=1.0, release=1.6, seed=180, tilt=1.3)
    bass(s.low, 'Bb1', 6.0, 2.25, 0.06, attack=0.8, release=0.9, cello=0.03, seed=181)
    reverse_swell(s.air, ['D6', 'F6', 'A6', 'E7'], end_at=7.0, length=0.9, gain=0.1, seed=182)
    for i, name in enumerate(['F6', 'A6', 'C7']):
        s.glass.add(glass(hz(name), 2.4, seed=186 + i), 7.0 + 0.018 * i, 0.038, -0.45 + 0.3 * i)
    shimmer = np.zeros(seconds(3.1))
    for i, name in enumerate(['A5', 'E6']):
        tone = pad(hz(name), 1.9, 0.6, 1.2, harmonics=3, tilt=2.4, voices=2, detune=5, seed=190 + i)
        shimmer[:len(tone)] += tone[:len(shimmer)]
    s.glass.add(shimmer / np.max(np.abs(shimmer)), 6.4, 0.02)
    when = 7.0
    cascade = ['E7', 'C7', 'A6', 'G6', 'F6', 'E6', 'D6', 'C6', 'A5']
    for i, name in enumerate(cascade):
        s.glass.add(glass(hz(name), 1.5, seed=200 + i), when + 0.02, 0.036 * (1 - 0.06 * i),
                    0.6 - 1.2 * i / (len(cascade) - 1))
        when += 0.09 + 0.018 * i

    # 8.25：C9sus4。オルゴールの「ファ・ソ」が、9.0 の主題へつなぐ
    strings(s.strings, ['F3', 'Bb3', 'D4', 'G4'], at(2, 3), 0.85, 0.042, attack=0.45, release=1.0, seed=210)
    bass(s.low, 'C2', at(2, 3), 0.8, 0.055, attack=0.3, release=0.7, cello=0.02, seed=212)
    s.harp.add(harp(hz('C3'), 1.6, seed=215), at(2, 3), 0.05, -0.3)
    for i, (beat, name) in enumerate([(3, 'F5'), (3.5, 'G5')]):
        s.box.add(music_box(hz(name), box_length(hz(name)), 220 + i), at(2, beat), 0.15 + 0.01 * i, 0.12)


def page_gestures(s):
    """ページをめくる拍のしるし。どれも最後の音が T ちょうどに鳴る（旋律の着地と同じ拍）。強くはしない。"""
    glide(s.harp, ['F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'E5', 'F5'], 17.6, 18.0, 0.05, seed=1800, pan=(-0.5, 0.4),
          swell=(0.6, 0.9))
    for i, name in enumerate(['C4', 'E4', 'G4', 'Bb4', 'C5']):
        s.harp.add(harp(hz(name), 1.8, seed=2690 + i), at(8, 3 + 0.25 * i) if i < 4 else 27.0, 0.034 + 0.004 * i,
                   -0.4 + 0.2 * i)
    for i, name in enumerate(['D6', 'A6']):
        s.glass.add(glass(hz(name), 2.4, seed=2700 + i), 27.0 + 0.012 * i, 0.034, -0.25 + 0.5 * i)
    glide(s.harp, ['E6', 'C6', 'A5', 'G5', 'E5', 'C5', 'A4'], 35.64, 36.0, 0.045, seed=3600, pan=(0.5, -0.3),
          swell=(0.9, 0.6))
    glide(s.harp, ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5'], 44.45, 45.0, 0.052,
          seed=4500, curve=0.85, pan=(-0.6, 0.5), swell=(0.6, 0.9))
    for i, name in enumerate(['F6', 'A6', 'C7']):
        s.glass.add(glass(hz(name), 2.2, seed=4510 + i), 45.0 + 0.015 * i, 0.028, -0.3 + 0.3 * i)
    glide(s.harp, ['A4', 'C5', 'D5', 'F5'], 53.76, 54.0, 0.042, seed=5400, pan=(-0.3, 0.3), swell=(0.7, 0.9))
    for i, name in enumerate(['C7', 'F6']):
        s.glass.add(glass(hz(name), 2.0, seed=5410 + i), 54.0 + 0.02 * i, 0.026, 0.3 - 0.6 * i)
    glide(s.harp, ['F3', 'G3', 'A3', 'Bb3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'E5', 'F5', 'A5',
                   'C6', 'D6'], 62.3, 63.0, 0.05, seed=6300, curve=0.8, pan=(-0.65, 0.55), swell=(0.6, 0.9))
    for i, name in enumerate(['D7', 'A6']):
        s.glass.add(glass(hz(name), 2.6, seed=6310 + i), 63.0 + 0.02 * i, 0.026, 0.35 - 0.7 * i)


SWISH_DB = -16.0   # 紙の音の大きさ（いちばん大きい 0.4 秒で、同じ区間の音楽より何 dB 小さくするか。K 特性つき）


def add_page_swishes(total):
    """紙をめくる音（T-0.7〜T+0.5、T-0.25 で最大）を、そのときの音楽より SWISH_DB だけ小さく重ねる。"""
    for k, T in enumerate(PAGE_TURNS):
        tmp = Bus(2.8)
        add_moving(tmp, page_swish(seed=8000 + 10 * k), 0.0, 1.0, 0.4, -0.4)   # めくれる紙が右から左へ
        wet = reverb(tmp.data, IR_ROOM, wet=0.22)
        a = seconds(T - 0.7 + MOVIE_LEAD)
        p0, p1 = seconds(0.25), seconds(0.65)   # T-0.45〜T-0.05（紙の音がいちばん大きい 0.4 秒）
        music = np.mean(np.sum(k_weight(total[:, a:a + seconds(1.2)])[:, p0:p1] ** 2, axis=0))
        swish = np.mean(np.sum(k_weight(wet[:, :seconds(1.2)])[:, p0:p1] ** 2, axis=0))
        gain = np.sqrt(music / swish) * 10 ** (SWISH_DB / 20)
        end = min(total.shape[1], a + wet.shape[1])
        total[:, a:end] += wet[:, : end - a] * gain
    return total


def movie_data():
    dur = MOVIE_END + MOVIE_TAIL
    s = Stems(dur, lead=MOVIE_LEAD)
    intro(s)
    accompany(s)
    melodies(s)
    page_gestures(s)
    total = add_page_swishes(s.mix())
    # 72.0 秒からは新しい音を足さない。主和音の余韻が自然に消えていき、76.0 秒（ファイルでは 79.0 秒）で無音になる
    return fade_out(total, MOVIE_LEAD + MOVIE_END + 1.0, MOVIE_LEAD + dur)


# ================================================================ 名前のループ（12 秒＝4 小節、ヘ長調）

# 弦の和音（小節, 拍, 拍数, 音, 余韻の秒数, 音量）。4 小節目の後半は Csus4（ド・ファ・ソ）にして、B♭ や レ を残さない。
# こうすると、つなぎ目で頭へ折りかえされる余韻が F の和音と濁らず、72.0 秒にムービーの最後の F の上へ重ねても
# きれいに溶ける（最初の複製はいきなり音量 1 で始まるため）
LOOP_PADS = [(0, 0, 4, ['A3', 'C4', 'F4', 'G4'], 2.8, 0.066), (1, 0, 4, ['A3', 'C4', 'F4'], 2.8, 0.066),
             (2, 0, 4, ['A3', 'D4', 'F4'], 2.8, 0.066), (3, 0, 2, ['Bb3', 'D4', 'F4'], 2.0, 0.066),
             (3, 2, 2, ['C4', 'F4', 'G4'], 2.8, 0.074)]
LOOP_BASS = [(0, 0, 4, 'F2'), (1, 0, 4, 'D2'), (2, 0, 4, 'Bb1'), (3, 0, 2, 'G1'), (3, 2, 2, 'C2')]
# オルゴールのアルベルティ・バス（8 分音符）。F｜Dm7｜B♭maj7｜Gm7→Csus4
LOOP_ALBERTI = [(0, ['F4', 'C5', 'A4', 'C5'] * 2), (1, ['D4', 'A4', 'F4', 'A4'] * 2), (2, ['Bb3', 'F4', 'D4', 'A4'] * 2),
                (3, ['G3', 'D4', 'Bb3', 'D4', 'C4', 'G4', 'F4', 'G4'])]
# 問いかけの旋律：ソラ ド｜レ ― ド ラ｜シ♭ ― ラ ファ｜ソ ―――（最後のソが、頭の「ソラ ド」へめぐる）
LOOP_MELODY = [(0, 2, 'G5', .5), (0, 2.5, 'A5', .5), (0, 3, 'C6', 1),
               (1, 0, 'D6', 2), (1, 2, 'C6', 1), (1, 3, 'A5', 1),
               (2, 0, 'Bb5', 2), (2, 2, 'A5', 1), (2, 3, 'F5', 1),
               (3, 0, 'G5', 4)]


def loop_data():
    s = Stems(LOOP_LEN + 6.0)
    rng = np.random.default_rng(3000)
    for bar, beat, beats, names, release, gain in LOOP_PADS:
        strings(s.strings, names, at(bar, beat), beats * BEAT + 0.25, gain, attack=1.5 if beat == 0 else 0.75,
                release=release, seed=3010 + 10 * bar + int(beat))
    for bar, beat, beats, name in LOOP_BASS:
        bass(s.low, name, at(bar, beat), beats * BEAT + 0.05, 0.065, attack=0.7, release=1.6, cello=0.035,
             seed=3050 + bar)
    for bar, notes in LOOP_ALBERTI:
        for i, name in enumerate(notes):
            when = at(bar, i * 0.5) + (rng.uniform(-0.006, 0.006) if (bar or i) else 0.0)
            vel = 0.78 if i % 4 == 0 else (0.7 if i % 2 == 0 else 0.6)
            if bar == 0 and i == 0:
                vel = 0.56   # ループの頭はそっと（つなぎ目にアクセントを置かない）
            s.box.add(music_box(hz(name), box_length(hz(name)) * 0.85, 3100 + 10 * bar + i), when,
                      0.09 * vel * rng.uniform(0.94, 1.05), -0.15 if i % 2 == 0 else 0.05)
    phrase(s.box, LOOP_MELODY, 0, 0.11, seed=3200, pan=0.15)
    for i, (bar, beat, name, beats) in enumerate(LOOP_MELODY):
        if beats >= 1:   # 長い音には、1 オクターブ上のきらめきをごく小さく
            s.glass.add(glass(hz(octave(name, 1)), 1.6, seed=3300 + i), at(bar, beat) + 0.006, 0.016, 0.4)
    for i, (when, name) in enumerate([(at(1, 1.5), 'A6'), (at(2, 2.5), 'F6')]):
        s.glass.add(glass(hz(name), 1.4, seed=3400 + i), when, 0.02, [-0.5, 0.5][i])
    # 12 秒を超えてはみ出した余韻は、頭に重ねる（つなぎ目のないループにする）
    return fold_loop(s.mix(), LOOP_LEN)


# ================================================================ ようこそ（7.5 秒）

WELCOME_CHORD = 1.95   # 和音に着地する時刻


def welcome_data():
    s = Stems(WELCOME_LEN)
    R = WELCOME_CHORD
    # 0.0〜0.56：名前を決めた瞬間、オルゴールが明るく上る（ファ・ラ・ド・ファ）。最初の音にガラスの「チン」
    s.glass.add(glass(hz('F6'), 1.8, seed=9000), 0.0, 0.06, 0.0)
    for i, name in enumerate(['F5', 'A5', 'C6', 'F6']):
        s.box.add(music_box(hz(name), 2.0, 9010 + i), i * BEAT / 4, 0.105 + 0.008 * i, -0.4 + 0.2 * i)
    # 0.45〜1.88：ハープのグリッサンドが、だんだん速く上っていく。下で C9sus4 の弦がふくらみ、きらめきの上昇音と
    # 吸いこまれるふくらみが 1.95 秒の和音へ導く
    run = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'Bb5', 'C6']
    glide(s.harp, run, 0.45, R - 0.07, 0.09, seed=9020, curve=0.75, pan=(-0.6, 0.4), swell=(0.8, 1.0))
    for i, name in enumerate(run[5::2]):   # 上のほうの音には、1 オクターブ上のきらめきを重ねる
        frac = (5 + 2 * i) / (len(run) - 1)
        s.glass.add(glass(hz(octave(name, 1)), 1.2, seed=9027 + i), 0.45 + (R - 0.52) * frac ** 0.75 + 0.004, 0.03, 0.3 - 0.15 * i)
    strings(s.strings, ['Bb3', 'D4', 'F4', 'G4'], 0.25, R - 0.25, 0.08, attack=0.9, release=0.5, seed=9025, width=0.3)
    bass(s.low, 'C2', 0.3, R - 0.3, 0.05, attack=0.9, release=0.4, cello=0.03, seed=9026)
    riser = sweep_noise(1.6, 1200, 8000, width_oct=0.8, seed=9030, curve=1.1) * np.linspace(0.15, 1, seconds(1.6)) ** 1.6
    s.air.add(riser, R - 1.6, 0.05)
    reverse_swell(s.air, ['F5', 'A5', 'C6', 'F6'], end_at=R, length=0.8, gain=0.12, seed=9040)
    # 1.95：あたたかい F の和音（弦・低音・ハープのアルペジオ・高いきらめき）
    strings(s.strings, ['F3', 'A3', 'C4', 'F4', 'A4'], R, 2.0, 0.08, attack=0.3, release=3.0, seed=9050, width=0.3)
    bass(s.low, 'F2', R, 2.0, 0.09, attack=0.12, release=2.6, cello=0.05, seed=9060)
    roll = ['F2', 'C3', 'F3', 'A3', 'C4', 'F4', 'A4', 'C5', 'F5']
    for i, note in enumerate(roll):
        s.harp.add(harp(hz(note), 3.2, seed=9070 + i), R + 0.03 * i, 0.09 * (1 - 0.03 * i), -0.3 + 0.8 * i / 8)
    for i, name in enumerate(['F6', 'C7']):
        s.glass.add(glass(hz(name), 2.4, seed=9080 + i), R + 0.01 + 0.015 * i, 0.04, [-0.3, 0.3][i])
    # 主題の頭（ラ ― ソラ ド ファ）で「ようこそ」
    for i, (beat, name) in enumerate([(0, 'A5'), (1, 'G5'), (1.25, 'A5'), (1.5, 'C6'), (2, 'F6')]):
        s.box.add(music_box(hz(name), box_length(hz(name)), 9090 + i), R + beat * BEAT, 0.17 * (0.9 if i == 4 else 1.0), 0.05)
    for i, (when, name) in enumerate([(3.9, 'C7'), (4.45, 'A6'), (5.1, 'F6')]):
        s.glass.add(glass(hz(name), 1.6, seed=9100 + i), when, 0.025, [0.4, -0.4, 0.2][i])
    return fade_out(s.mix(), 3.8, WELCOME_LEN)


if __name__ == '__main__':
    which = sys.argv[1] if len(sys.argv) > 1 else 'all'
    if which in ('all', 'movie'):
        publish('opening-movie.mp3', movie_data(), TARGET_LUFS['movie'])
    if which in ('all', 'loop'):
        publish('opening-name-loop.mp3', loop_data(), TARGET_LUFS['loop'], cyclic=True, head=OVERLAP)
    if which in ('all', 'welcome'):
        publish('opening-welcome.mp3', welcome_data(), TARGET_LUFS['welcome'])
