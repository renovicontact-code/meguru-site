"""すみか（エコーのすみか＝トップページ）の BGM を 2 曲つくる。

使い方: python3 tools/sanctuary-audio/render.py                  （2 曲ぜんぶ）
        python3 tools/sanctuary-audio/render.py 1                （1 曲目だけ。2 なら 2 曲目）
        python3 tools/sanctuary-audio/render.py --out 出力先 [1|2]  （サイトのファイルは書きかえず、出力先に書き出す）
出力: public/audio/sanctuary/
  sanctuary-cafe-01.mp3  「しずかな朝のテーブル」ヘ長調・78 BPM・軽いスウィング（2 分 14 秒）
                         ピアノ・ウッドベース・ブラシのドラム（ピアノトリオ）
  sanctuary-cafe-02.mp3  「窓辺のひかり」変イ長調・72 BPM・まっすぐな 8 分（2 分 24 秒）
                         ピアノの分散和音（3+3+2 のくり返し）・ウッドベース・やわらかいビート（キック・クロススティック・シェイカー）
必要なもの: numpy と ffmpeg（libmp3lame）。音はすべてここで合成する（外部の素材・既存の曲・録音は使わない）。
合成の部品は tools/ceremony-audio/synth.py、音の大きさの仕上げと書き出しは tools/opening-audio/render.py を
そのまま読みこんで使う（どちらも書きかえない）。

■ 曲の方向
  カフェで流れる「しずかな朝」の作業用 BGM（ミニマルなニュージャズ、やわらかいピアノ）。
  ずっと流していても気にならないように、旋律はゆっくり・少なめにし、和音は maj9 / m9 / 13sus4 の
  やわらかい響きでつなぐ。ドラムは小さく、ピアノの後ろで刻むだけにする。

■ すみかでの鳴らし方（src/lib/sound.ts の createHtmlBgm）
  2 曲を交互に鳴らす（最初の 1 曲はランダム。終わったら「止める → 少し間をあける → もう 1 曲」）。
  クロスフェードしないので、どちらの曲もピアノだけの前奏から始まり、最後の和音が自然に消えて終わる。
  音の大きさはどちらも -17 LUFS（トゥルーピーク -1.0 dBTP 以下）。サイト側の基準音量は 0.273
  （旧すみか BGM の -17 LUFS・基準 0.273 と同じ聴こえ方）。

■ 楽器（どれも numpy で合成）
  ピアノ      弦の倍音が少しずつ高めにずれる（インハーモニシティ）。1 つの音に 2〜3 本の弦がわずかに違う高さで鳴り、
              ゆっくりうなる。鳴り始めは速く減り、そのあと長く残る（2 段の減衰）。フェルトのハンマーが高い倍音をおさえ、
              弱く弾くほど丸い音になる。鍵盤をはなすとダンパーが止める（高い音域にはダンパーがない）。
  ウッドベース  指ではじいた弦。はじいた直後はわずかに高く、低い倍音だけが残る。指が弦に当たる音も少し。
  ドラム      1 曲目：ブラシ（左手は円を描くスウィッシュ、右手はライドのリズムで軽くたたく）、2・4 拍のハイハット、
              ごく弱いキック。2 曲目：やわらかいキック、2・4 拍のクロススティック、16 分のシェイカー。
  パッド      中間部（B）だけ、和音の下にごく薄く敷く（synth.pad）。
  残響        ピアノとパッドは小さめのホール、ベースとドラムは部屋の響き。

■ 構成（どちらの曲も 41 小節＋余韻）
  0〜3   前奏（ピアノが中心。1 曲目は 3 小節目にブラシがそっと入る）
  4〜11  A   主題（1 曲目）／ 分散和音とまばらな高音（2 曲目）。ベースとドラムが入る
  12〜19 A'  主題の変奏（1 曲目）／ 主題（2 曲目）。ドラムが少し増える
  20〜27 B   中間部。和音が下がっていく（1 曲目 E♭→D→D♭→C と半音ずつ、2 曲目 D♭→C→B♭）。パッドが入る
  28〜35 A'' 主題に 1 オクターブ上の音を弱く重ねる（いちばん厚く）。35 小節目でドラムがしずまる
  36〜39 後奏（ピアノ中心にもどる。36・37 小節はベースが残る。37 小節からだんだんゆっくり）
  40     終わりの和音（1 曲目 Fmaj9、2 曲目 A♭maj9）。7.5 秒で鍵盤をはなし、10 秒で消えきる
  伴奏の音が旋律のすぐ下（短 9 度）でにごるときは、その伴奏の音を抜く（Song.untangle）。
"""
import argparse
import concurrent.futures
import importlib.util
import multiprocessing
import os
import sys

import numpy as np

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(TOOLS, 'ceremony-audio'))
_spec = importlib.util.spec_from_file_location('opening_render', os.path.join(TOOLS, 'opening-audio', 'render.py'))
op = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(op)
from synth import SR, TAU, Bus, filtered_noise, make_ir, pad, reverb, seconds  # noqa: E402

OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'audio', 'sanctuary'))
TARGET_LUFS = -17.0
TAIL = 10.0                     # 終わりの和音（最後の小節の頭）から曲の終わりまで（秒）
RELEASE = 7.5                   # 終わりの和音から、鍵盤をはなすまで（秒）。そのあと TAIL までに残響ごと消す

IR_PIANO = op.balance_ir(make_ir(length=2.6, decay=1.9, seed=41, brightness=5200, predelay=0.018))
IR_ROOM = op.balance_ir(make_ir(length=1.0, decay=0.55, seed=43, brightness=6500, predelay=0.006))


def soundboard(seed=47, modes=48, length=0.12):
    """ピアノの響板と胴の短い響き（木の箱が鳴る色）。80 Hz〜3.2 kHz に散らばった小さな共鳴を重ねる。"""
    rng = np.random.default_rng(seed)
    n = seconds(length)
    t = np.arange(n) / SR
    ir = np.zeros(n)
    for f in np.exp(rng.uniform(np.log(80), np.log(3200), modes)):
        decay = rng.uniform(0.006, 0.035) * (400 / f) ** 0.3
        ir += rng.uniform(0.4, 1.0) * np.sin(TAU * f * t + rng.uniform(0, TAU)) * np.exp(-t / decay)
    return ir / np.sqrt(np.sum(ir ** 2))


BODY = soundboard()


def body(data, amount=0.35):
    """ピアノの音に、響板の響きを少し混ぜる（左右それぞれ）。"""
    n = data.shape[1]
    size = 1 << int(np.ceil(np.log2(n + len(BODY))))
    spec = np.fft.rfft(BODY, size)
    wet = np.stack([np.fft.irfft(np.fft.rfft(ch, size) * spec, size)[:n] for ch in data])
    return data + amount * wet * np.sqrt(np.sum(data ** 2) / max(np.sum(wet ** 2), 1e-12))

_PC = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8,
       'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def midi(name):
    """'Bb3' のような音名を MIDI の番号に（C4 = 60）。"""
    return 12 * (int(name[-1]) + 1) + _PC[name[:-1]]


def freq(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def ramp(n, length):
    """頭の length 秒をなめらかに立ち上げる係数。"""
    k = max(1, min(n, seconds(length)))
    out = np.ones(n)
    out[:k] = np.sin(0.5 * np.pi * np.arange(k) / k) ** 2
    return out


def settle(sig, length=0.02):
    """音の終わりの length 秒をなめらかに 0 へ（途中で切れて「プツッ」と鳴らないように）。"""
    k = max(1, min(len(sig), seconds(length)))
    sig[-k:] *= np.cos(0.5 * np.pi * np.arange(k) / k) ** 2
    return sig


# ---------------------------------------------------------------- 楽器

def piano(m, vel, hold, seed=0):
    """やわらかいピアノの 1 音。m は MIDI の番号、vel は強さ（0〜1）、hold は鍵盤を押さえている秒数。"""
    rng = np.random.default_rng(seed)
    f0 = freq(m)
    damper = m < 89                                                     # F6 より上にはダンパーがない
    damp = float(np.clip(0.07 + 0.2 * (130.8 / f0) ** 0.6, 0.06, 0.4))  # ダンパーが止める速さ（秒）
    n = seconds(hold + (damp * 7 if damper else 2.2) + 0.03)
    t = np.arange(n) / SR
    b = 1.6e-4 * 2 ** ((m - 48) * 0.07)                                 # インハーモニシティ（高い音ほど大きい）
    x0 = 0.118 + rng.uniform(-0.006, 0.006)                             # ハンマーが弦をたたく位置
    fc = 600 + 2400 * vel ** 1.3 + f0                                   # フェルトの丸さ（これより上の倍音は弱く）
    hs = np.arange(1, 90)
    fh = f0 * hs * np.sqrt(1 + b * hs ** 2)
    keep = fh < min(3.2 * fc, 11000)
    hs, fh = hs[keep], fh[keep]
    amp = np.abs(np.sin(np.pi * hs * x0)) / hs / (1 + (fh / fc) ** 2)
    amp /= np.sqrt(np.sum(amp ** 2))
    slow = float(np.clip(3.2 * (261.6 / f0) ** 0.65, 0.5, 9.0))         # 長く残る部分の減り方（秒）
    tau2 = slow / (1 + (fh / 2000) ** 1.2)                              # 高い倍音ほど早く消える
    tau1 = 0.25 * tau2                                                  # 鳴り始めの速い減り
    strings = 1 if m < 35 else 2 if m < 50 else 3
    cents = [0.0, rng.uniform(0.35, 1.1), -rng.uniform(0.3, 0.9)][:strings]
    sig = np.zeros(n)
    for a, f, t1, t2 in zip(amp, fh, tau1, tau2):
        env = 0.65 * np.exp(-t / t1) + 0.35 * np.exp(-t / t2)
        osc = sum(np.sin(TAU * f * 2 ** (c / 1200) * t) for c in cents)
        sig += a * env * osc / strings
    # ハンマーがフェルトで弦をたたく小さな音（低めのノイズが一瞬）
    k = min(n, seconds(0.06))
    knock = filtered_noise(0.06, low=90, high=700 + 2200 * vel, seed=seed + 1)[:k]
    sig[:k] += knock * np.exp(-t[:k] / 0.009) * 0.05 * (0.4 + vel)
    sig *= ramp(n, 0.0015 + 0.004 * (1 - vel))
    if damper:
        h = seconds(hold)
        if h < n:
            sig[h:] *= np.exp(-np.arange(n - h) / SR / damp)
    return settle(sig * vel ** 1.6 * (261.6 / f0) ** 0.08, 0.03)


def _piano_job(key):
    m, vq, hq = key
    return key, piano(m, vq / 40, hq / 20, seed=m * 7919 + vq * 131 + hq)


def render_pianos(keys):
    """まとめて鳴らす音（同じ高さ・強さ・長さはいちど作れば使いまわす）。CPU の数だけ並べて作る。"""
    keys = sorted(set(keys))
    ctx = multiprocessing.get_context('fork')
    with concurrent.futures.ProcessPoolExecutor(max_workers=os.cpu_count() or 2, mp_context=ctx) as pool:
        return dict(pool.map(_piano_job, keys, chunksize=4))


def upright(m, vel, hold, seed=0):
    """指ではじいたウッドベースの 1 音。"""
    rng = np.random.default_rng(seed)
    f0 = freq(m)
    n = seconds(hold + 0.4)
    t = np.arange(n) / SR
    fc = 380 + 700 * vel
    hs = np.arange(1, 40)
    fh = f0 * hs * (1 + 0.00005 * hs ** 2)
    keep = fh < min(4 * fc, 4000)
    hs, fh = hs[keep], fh[keep]
    x0 = 0.2 + rng.uniform(-0.02, 0.02)                                 # はじく位置
    amp = np.abs(np.sin(np.pi * hs * x0)) / hs ** 0.8 / (1 + (fh / fc) ** 2)
    amp /= np.sqrt(np.sum(amp ** 2))
    tau = 1.5 * (55 / f0) ** 0.3 / (1 + 0.45 * (hs - 1))
    glide = 1 + 0.005 * np.exp(-t / 0.05)                               # はじいた直後はわずかに高い
    phase = TAU * np.cumsum(glide) / SR
    sig = np.zeros(n)
    for a, f, d in zip(amp, fh, tau):
        sig += a * np.exp(-t / d) * np.sin(f * phase)
    k = min(n, seconds(0.08))
    thump = filtered_noise(0.08, low=40, high=500, seed=seed + 3)[:k]   # 指が弦に当たる音
    sig[:k] += thump * np.exp(-t[:k] / 0.012) * 0.22
    sig *= ramp(n, 0.005)
    h = seconds(hold)
    if h < n:
        sig[h:] *= np.exp(-np.arange(n - h) / SR / 0.06)
    return settle(sig * vel ** 1.2)


def kick(vel, seed=0):
    """やわらかいキック（ジャズのフェザリング〜ローファイのビート）。"""
    n = seconds(0.45)
    t = np.arange(n) / SR
    f = 46 + 64 * np.exp(-t / 0.03)
    body = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.16)
    click = filtered_noise(0.45, low=200, high=1800, seed=seed) * np.exp(-t / 0.005) * 0.12
    return settle((body + click) * ramp(n, 0.0015) * vel, 0.05)


def brush_tap(vel, seed=0):
    """ブラシでスネアを軽くたたく音。"""
    n = seconds(0.18)
    t = np.arange(n) / SR
    noise = filtered_noise(0.18, low=1200, high=8000, seed=seed)
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / 0.05)
    body = np.sin(TAU * 185 * t) * np.exp(-t / 0.03) * 0.15
    return settle((noise * env + body) * vel, 0.04)


def swish(dur, seed=0):
    """ブラシで円を描く「シャーッ」という音（左手）。"""
    n = seconds(dur)
    t = np.arange(n) / SR
    return filtered_noise(dur, low=2000, high=9000, seed=seed) * np.sin(np.pi * t / dur) ** 2


def hat(vel, seed=0, decay=0.035):
    """やわらかいハイハット（ペダルで踏む「チッ」）。"""
    n = seconds(0.14)
    t = np.arange(n) / SR
    return settle(filtered_noise(0.14, low=5500, high=12000, seed=seed) * ramp(n, 0.001) * np.exp(-t / decay) * vel, 0.03)


def rim(vel, seed=0):
    """クロススティック（スネアのふちを、スティックの腹でたたく「コッ」）。"""
    n = seconds(0.18)
    t = np.arange(n) / SR
    tone = (np.sin(TAU * 1650 * t) * np.exp(-t / 0.012) * 0.45 + np.sin(TAU * 520 * t) * np.exp(-t / 0.03) * 0.6
            + np.sin(TAU * 330 * t) * np.exp(-t / 0.04) * 0.3)
    click = filtered_noise(0.18, low=1500, high=7000, seed=seed) * np.exp(-t / 0.004) * 0.4
    return settle((tone + click) * ramp(n, 0.0008) * vel, 0.04)


def shaker(vel, seed=0):
    """シェイカー（16 分のこまかい刻み）。"""
    n = seconds(0.09)
    t = np.arange(n) / SR
    env = np.minimum(1, t / 0.008) * np.exp(-np.maximum(0, t - 0.008) / 0.022)
    return settle(filtered_noise(0.09, low=4000, high=11000, seed=seed) * env * vel, 0.02)


# ---------------------------------------------------------------- 楽譜の道具

def line(text):
    """旋律の文字列を音の並びに。'r:.5 C5:.5 D5:.5 F5:.5 A5:2 | G5:1 ...'
    「音名:拍数」を順に並べる（r は休み、拍数を省くと 1 拍）。'C5+A4:1' は 2 音を同時に。
    '|' は小節線で、ちょうど 4 拍ずつで区切れているかを確かめる（書きまちがいを見つけるため）。
    返り値は（先頭からの拍, [音名], 拍数）の並び。"""
    pos, bar, out = 0.0, 0, []
    for tok in text.split():
        if tok == '|':
            bar += 1
            assert abs(pos - 4 * bar) < 1e-6, f'{bar} 小節目の終わりが {pos} 拍: {text}'
            continue
        name, _, length = tok.partition(':')
        length = float(length) if length else 1.0
        if name != 'r':
            out.append((pos, name.split('+'), length))
        pos += length
    assert abs(pos - 4 * (bar + 1)) < 1e-6, f'最後の小節の終わりが {pos} 拍: {text}'
    return out


class Song:
    """1 曲ぶんの時計と、楽器ごとの書きこみ先。
    bpm で進み、rit=(小節, 最後のテンポ) を渡すとその小節から最後の小節までだんだんゆっくりになる。
    swing は 8 分音符の裏の位置（0.5 でまっすぐ、0.6 で軽いスウィング）。"""

    STEMS = ('piano', 'bass', 'drums', 'pad')

    def __init__(self, bpm, bars, swing=0.5, rit=None, lead=0.25, seed=0):
        beats = 4 * bars + 64
        bpms = np.full(beats, float(bpm))
        if rit:
            first, last = int(rit[0] * 4), 4 * bars
            bpms[first:last] = np.linspace(bpm, rit[1], last - first)
            bpms[last:] = rit[1]
        self.durs = 60.0 / bpms
        self.starts = lead + np.concatenate([[0.0], np.cumsum(self.durs)])
        self.swing = swing
        self.bars = bars
        self.length = self.at(bars - 1, 0) + TAIL
        self.rng = np.random.default_rng(seed)
        self.notes = []                       # ピアノの音（あとでまとめて合成する）。（時刻, 音の鍵, 左右, 役目）
        self.bus = {name: Bus(self.length) for name in self.STEMS}

    def at(self, bar, beat=0.0):
        """小節（0 始まり）と拍から秒へ。8 分音符の裏はスウィングの位置へずらす。"""
        pos = bar * 4 + beat
        i = int(np.floor(pos + 1e-9))
        frac = pos - i
        s = self.swing
        frac = frac * (s / 0.5) if frac < 0.5 else s + (frac - 0.5) * ((1 - s) / 0.5)
        return self.starts[i] + frac * self.durs[i]

    def jitter(self, amount):
        return self.rng.uniform(-amount, amount)

    # --- ピアノ
    def key(self, when, end, note, vel, pan=None, role='acc'):
        """ピアノの 1 音を予約する。role は 'mel'（旋律）か 'acc'（伴奏）。"""
        m = midi(note) if isinstance(note, str) else note
        hold = max(0.08, end - when)
        vel = float(np.clip(vel, 0.05, 0.95))
        if pan is None:
            pan = float(np.clip((m - 62) / 60, -0.3, 0.3))
        self.notes.append((when, (m, int(round(vel * 40)), int(round(hold * 20))), pan, role))

    def sounding(self, when):
        """when 秒に鳴っている（鍵盤を押さえている）ピアノの音の、音名（12 で割った余り）の集まり。"""
        return {k[0] % 12 for t, k, _, _ in self.notes if t <= when < t + k[2] / 20}

    def untangle(self, overlap=0.35):
        """旋律の音のすぐ下（短 2 度・短 9 度・その 1 オクターブ下）でにごる伴奏の音を抜く。
        旋律と伴奏が overlap 秒以上いっしょに鳴るときだけ。ぶつかる音は抜いたほうが、和音が澄んで聞こえる。"""
        mel = [(t, t + k[2] / 20, k[0]) for t, k, _, r in self.notes if r == 'mel']
        keep, dropped = [], 0
        for note in self.notes:
            t, k, _, role = note
            end = t + k[2] / 20
            if role != 'mel' and any(min(end, b) - max(t, a) >= overlap and (m - k[0]) in (1, 13, 25) for a, b, m in mel):
                dropped += 1
                continue
            keep.append(note)
        self.notes = keep
        return dropped

    def chord(self, bar, beat, notes, beats, vel, roll=0.012, jitter=0.005):
        """和音（下から少しずつずらして、手で弾いたように）。"""
        start = self.at(bar, beat) + self.jitter(jitter)
        end = self.at(bar, beat + beats)
        ordered = sorted(notes, key=lambda x: midi(x) if isinstance(x, str) else x)
        for i, note in enumerate(ordered):
            top = 1.06 if i == len(ordered) - 1 else 1.0
            when = start + i * roll * self.rng.uniform(0.6, 1.4)
            self.key(when, end, note, vel * top * self.rng.uniform(0.93, 1.04))

    def melody(self, bar, text, vel, octave_above=0.0, lay_back=0.006):
        """旋律。長い音は少し強く、8 分の経過音は少し弱く。octave_above > 0 なら 1 オクターブ上を重ねる（その強さの比）。
        下に重ねると伴奏の和音と同じ音域でにごるので、上に、少し弱く重ねる。"""
        for pos, names, beats in line(text):
            start = self.at(bar, pos) + lay_back + self.jitter(0.007)
            end = self.at(bar, pos + beats) + 0.03                        # 次の音にほんの少し重ねる（レガート）
            shape = 1.05 if beats >= 1.5 else 0.92 if beats <= 0.5 else 1.0
            v = vel * shape * self.rng.uniform(0.96, 1.04)
            for name in names:
                self.key(start, end, name, v, role='mel')
                if octave_above:
                    self.key(start + 0.004, end, midi(name) + 12, v * octave_above, role='mel')

    # --- そのほかの楽器
    def bass(self, bar, beat, note, beats, vel):
        m = midi(note) if isinstance(note, str) else note
        start = self.at(bar, beat) + self.jitter(0.006)
        hold = max(0.1, self.at(bar, beat + beats) - start)
        seed = int(self.rng.integers(1 << 30))
        self.bus['bass'].add(upright(m, vel * self.rng.uniform(0.94, 1.04), hold, seed), start, 1.0, 0.0)

    def hit(self, sound, bar, beat, vel, pan=0.0, jitter=0.004):
        seed = int(self.rng.integers(1 << 30))
        self.bus['drums'].add(sound(vel * self.rng.uniform(0.9, 1.06), seed), self.at(bar, beat) + self.jitter(jitter),
                              1.0, pan)

    def wash(self, bar, beat, beats, vel, pan=-0.15):
        start = self.at(bar, beat)
        dur = self.at(bar, beat + beats) - start
        self.bus['drums'].add(swish(dur, int(self.rng.integers(1 << 30))) * vel, start, 1.0, pan)

    def pad(self, bar, beat, notes, beats, vel, overlap=0.35):
        """うすく敷く持続音。旋律の音のすぐ下（短 2 度・短 9 度・その 1 オクターブ下）でにごる音は敷かない。"""
        start = self.at(bar, beat)
        dur = self.at(bar, beat + beats) - start
        mel = [(t, t + k[2] / 20, k[0]) for t, k, _, r in self.notes if r == 'mel']
        notes = [n for n in notes if not any(min(start + dur, b) - max(start, a) >= overlap and (m - midi(n)) in (1, 13, 25)
                                             for a, b, m in mel)]
        for i, name in enumerate(notes):
            tone = pad(freq(midi(name)), dur, attack=1.1, release=0.8, harmonics=12, tilt=1.7, voices=3, detune=5.0,
                       seed=int(self.rng.integers(1 << 30)), ceiling=2600)
            self.bus['pad'].add(tone * vel, start, 1.0, -0.35 if i % 2 == 0 else 0.35)

    # --- 仕上げ
    def mixdown(self, balance):
        """ピアノをまとめて合成し、楽器ごとに残響をかけ、ピアノに対する大きさ（LU）をそろえて足す。"""
        print(f'  旋律とぶつかる伴奏の音を {self.untangle()} 個ぬいた')
        sounds = render_pianos([k for _, k, _, _ in self.notes])
        for when, k, pan, _ in self.notes:
            self.bus['piano'].add(sounds[k], when, 1.0, pan)
        self.bus['piano'].data = body(self.bus['piano'].data)
        fx = {'piano': (IR_PIANO, 0.24), 'bass': (IR_ROOM, 0.07), 'drums': (IR_ROOM, 0.2), 'pad': (IR_PIANO, 0.5)}
        wet = {}
        for name in self.STEMS:
            dry = self.bus[name].data
            if not np.any(dry):
                continue
            ir, amount = fx[name]
            wet[name] = op.match_balance(dry + reverb(dry, ir, wet=amount, dry=0.0), dry)
        ref = op.integrated_lufs(wet['piano'])
        total = np.zeros_like(self.bus['piano'].data)
        for name, data in wet.items():
            gain = 10 ** ((ref + balance.get(name, 0.0) - op.integrated_lufs(data)) / 20)
            total += data * gain
            print(f'  {name:6s} {op.integrated_lufs(data * gain):6.1f} LUFS（ピアノとの差 {balance.get(name, 0.0):+.1f}）')
        total = tone_shape(total)
        return op.fade_out(total, self.length - (TAIL - RELEASE), self.length - 0.1)


def tone_shape(data):
    """全体の音色。35 Hz より下を切り、12 kHz より上をやわらかく落とす（カフェの BGM らしい、まるい音に）。"""
    n = data.shape[1]
    size = 1 << int(np.ceil(np.log2(n + seconds(0.5))))
    f = np.maximum(np.fft.rfftfreq(size, 1 / SR), 1.0)
    gain = 1 / np.sqrt(1 + (35 / f) ** 4) / np.sqrt(1 + (f / 12000) ** 2)
    return np.stack([np.fft.irfft(np.fft.rfft(ch, size) * gain, size)[:n] for ch in data])


# ---------------------------------------------------------------- 伴奏のかたち

def bass_line(song, bar, chords, voicing, next_root, style, vel):
    """1 小節ぶんのベース。long は根音をのばすだけ、walk は根音・5 度・次の根音への経過音（4 拍目の裏）。
    経過音はふつう次の根音の半音下か上。ただしピアノがそのとき押さえている音の半音下（短 9 度でにごる）になるなら、
    反対側や全音の経過音にかえ、どれもにごるなら経過音を入れない。ピアノの音を先に書きこんでから呼ぶこと。"""
    roots = [midi(voicing[c][0]) for c in chords]
    if style == 'long':
        if len(roots) == 1:
            song.bass(bar, 0, roots[0], 3.7, vel)
        else:
            song.bass(bar, 0, roots[0], 1.9, vel)
            song.bass(bar, 2, roots[1], 1.9, vel * 0.95)
        return
    lead_in = None
    if next_root:
        held = song.sounding(song.at(bar, 3.5) + 0.03)   # 4 拍目の裏に弾かれる音（少し遅れて鳴る）も数える
        first = -1 if song.rng.random() < 0.6 else 1
        for step in (first, -first, -2, 2):
            if (next_root + step + 1) % 12 not in held:
                lead_in = next_root + step
                break
    if len(roots) == 1:
        r = roots[0]
        fifth = r + 7 if r + 7 <= 50 else r - 5
        song.bass(bar, 0, r, 2.3, vel)
        song.bass(bar, 2.5, fifth, 0.9 if lead_in else 1.4, vel * 0.82)
    else:
        song.bass(bar, 0, roots[0], 1.8, vel)
        song.bass(bar, 2, roots[1], 1.35 if lead_in else 1.9, vel * 0.92)
    if lead_in:
        song.bass(bar, 3.5, lead_in, 0.45, vel * 0.72)


def common(voicing, chords, notes):
    """パッドで小節いっぱいのばす音。和音が 2 つの小節では、どちらの和音にもある音だけを残す
    （前の和音の音が、次の和音の 3 度や 9 度と半音でぶつかったまま残らないように）。"""
    tones = [{midi(voicing[c][0]) % 12} | {midi(x) % 12 for x in voicing[c][1]} for c in chords]
    return [n for n in notes if all(midi(n) % 12 in t for t in tones)]


COMP = {
    'hold': [(0, 3.9, 1.0)],
    'charleston': [(0, 1.25, 1.0), (1.5, 2.4, 0.88)],
    'push': [(0, 2.3, 1.0), (2.5, 1.4, 0.84)],
}


def comp(song, bar, chords, voicing, pattern, vel):
    """ピアノの伴奏の和音（左手）。和音が 2 つの小節は、2 拍ずつ。"""
    if len(chords) == 2:
        song.chord(bar, 0, voicing[chords[0]][1], 1.9, vel)
        song.chord(bar, 2, voicing[chords[1]][1], 1.9, vel * 0.93)
        return
    for beat, beats, v in COMP[pattern]:
        song.chord(bar, beat, voicing[chords[0]][1], beats, vel * v)


def arpeggio(song, bar, chords, voicing, vel, top=False):
    """前奏・後奏のピアノ。根音から上へ 8 分でひろげ、小節（和音）の終わりまでペダルでのばす。"""
    halves = [(0, 4, chords[0])] if len(chords) == 1 else [(0, 2, chords[0]), (2, 2, chords[1])]
    for start, beats, name in halves:
        root, upper = voicing[name]
        low = midi(root) + 12 if midi(root) < 40 else midi(root)
        ups = [midi(x) for x in upper]
        if beats < 4:      # 2 拍の和音は 4 音：根音と、3 度・7 度・テンションが残るように 2 番目の音を抜く
            notes = [low, ups[0], ups[2], ups[3]]
        else:              # 同じ鍵盤を 2 度たたかないように、重なる音はまとめる
            notes = sorted({low, low + 7, *ups} | ({ups[0] + 12} if top else set()))
        notes = notes[: int(beats * 2)]
        end = song.at(bar, start + beats) + 0.05
        for i, m in enumerate(notes):
            when = song.at(bar, start + 0.5 * i) + song.jitter(0.008)
            song.key(when, end, m, vel * (1.1 if i == 0 else 1.0) * song.rng.uniform(0.94, 1.04))


def ostinato(song, bar, chords, voicing, vel, low=False):
    """2 曲目のピアノの分散和音。3+3+2（16 分音符 3 つ・3 つ・2 つ）のくり返しで、小節の終わりまでペダルでのばす。
    前半（0, 0.75, 1.5 拍）は和音の 1・3・4 番目、後半（2, 2.75, 3.5 拍）は 2・4 番目と 1 番目のオクターブ上。
    low=True（前奏・後奏）では、左手の根音も 1 つのばす。"""
    halves = [(0, chords[0]), (2, chords[0] if len(chords) == 1 else chords[1])]
    shape = [((0.0, 0), (0.75, 2), (1.5, 3)), ((2.0, 1), (2.75, 3), (3.5, 4))]
    accents = (1.0, 0.8, 0.86)
    for (start, name), steps in zip(halves, shape):
        root, upper = voicing[name]
        notes = [midi(x) for x in upper] + [midi(upper[0]) + 12]
        change = len(chords) == 2 and start == 0
        end = song.at(bar, 2 if change else 4) + 0.05
        for (beat, idx), acc in zip(steps, accents):
            when = song.at(bar, beat) + song.jitter(0.006)
            song.key(when, end, notes[idx], vel * acc * song.rng.uniform(0.94, 1.04))
        if low and (start == 0 or len(chords) == 2):
            r = midi(root) + 12 if midi(root) < 40 else midi(root)
            song.key(song.at(bar, start), song.at(bar, start + (2 if len(chords) == 2 else 4)) + 0.05, r, vel * 1.05)


# ---------------------------------------------------------------- 1 曲目「しずかな朝のテーブル」

VOICING_1 = {   # 和音の名前: (ベースの根音, ピアノの左手の和音（根音なし）)
    'Bbmaj9': ('Bb1', ['F3', 'A3', 'C4', 'D4']),
    'Am9': ('A1', ['E3', 'G3', 'B3', 'C4']),
    'Gm9': ('G1', ['F3', 'A3', 'Bb3', 'D4']),
    'C13sus': ('C2', ['F3', 'A3', 'Bb3', 'D4']),
    'C7b9': ('C2', ['E3', 'A3', 'Bb3', 'Db4']),
    'C9sus': ('C2', ['F3', 'G3', 'Bb3', 'D4']),
    'Fmaj9': ('F1', ['E3', 'G3', 'A3', 'C4']),
    'Dm9': ('D2', ['F3', 'A3', 'C4', 'E4']),
    'Ebmaj9': ('Eb2', ['F3', 'G3', 'Bb3', 'D4']),
    'Dbmaj9': ('Db2', ['F3', 'Ab3', 'C4', 'Eb4']),
    'Cm9': ('C2', ['Eb3', 'G3', 'Bb3', 'D4']),
    'F13': ('F1', ['Eb3', 'G3', 'A3', 'D4']),
    'Bbm9': ('Bb1', ['F3', 'Ab3', 'C4', 'Db4']),
    'Eb13': ('Eb2', ['G3', 'C4', 'Db4', 'F4']),
    'D7b9': ('D2', ['F#3', 'A3', 'C4', 'Eb4']),
}

A_1 = [['Bbmaj9'], ['Am9'], ['Gm9'], ['C13sus', 'C7b9'], ['Fmaj9'], ['Dm9'], ['Gm9'], ['C9sus']]
B_1 = [['Ebmaj9'], ['Dm9'], ['Dbmaj9'], ['Cm9', 'F13'], ['Bbmaj9'], ['Bbm9', 'Eb13'], ['Am9', 'D7b9'], ['Gm9', 'C13sus']]
INTRO_1 = [['Bbmaj9'], ['Am9'], ['Gm9'], ['C13sus', 'C7b9']]
OUTRO_1 = [['Bbmaj9'], ['Am9'], ['Gm9'], ['C9sus', 'C7b9']]

THEME_1 = ('r:.5 C5:.5 D5:.5 F5:.5 A5:2 | r:.5 G5:1 E5:.5 C5:2 | r:.5 A4:.5 Bb4:.5 D5:.5 F5:1.5 E5:.5 | '
           'D5:1.5 C5:.5 Db5:1 Bb4:1 | A4:1 C5:.5 E5:.5 G5:2 | r:.5 F5:1 E5:.5 A4:2 | '
           'r:.5 Bb4:.5 D5:.5 F5:.5 A5:1 G5:1 | F5:3 r:1')
VARIATION_1 = ('r:.5 C5:.5 D5:.5 F5:.5 A5:1.5 G5:.5 | A5:.5 G5:.5 E5:1 C5:1.5 B4:.5 | '
               'A4:.5 Bb4:.5 D5:.5 F5:.5 A5:1.5 G5:.5 | F5:1 D5:1 Db5:1.5 C5:.5 | A4:1.5 G4:.5 A4:.5 C5:.5 E5:1 | '
               'F5:1.5 E5:.5 C5:1 A4:1 | r:.5 D5:.5 F5:.5 A5:.5 C6:1 Bb5:1 | A5:2 G5:1.5 r:.5')
BRIDGE_1 = ('G5:1.5 F5:.5 D5:2 | r:.5 F5:.5 E5:1 C5:1 A4:1 | C5:1.5 Eb5:.5 F5:2 | G5:1 Eb5:1 D5:1.5 C5:.5 | '
            'D5:1 F5:.5 A5:.5 C6:2 | Db6:1.5 C6:.5 Bb5:1 G5:1 | G5:1 E5:1 F#5:1 Eb5:1 | D5:1.5 F5:.5 A5:1 G5:.5 r:.5')
LAST_1 = ('r:.5 C5:.5 D5:.5 F5:.5 A5:2 | r:.5 G5:1 E5:.5 C5:2 | r:.5 A4:.5 Bb4:.5 D5:.5 F5:1.5 E5:.5 | '
          'D5:1.5 C5:.5 Db5:1 Bb4:1 | A4:1 C5:.5 E5:.5 G5:2 | r:.5 F5:1 E5:.5 A4:2 | '
          'r:.5 Bb4:.5 D5:.5 F5:.5 A5:1 G5:1 | F5:2 D5:1 C5:1')
INTRO_TOP_1 = 'r:2 A5:2 | r:2 G5:1 E5:1 | r:2 F5:2 | r:2 Bb5:1 A5:1'
OUTRO_TOP_1 = 'r:2 C6:.5 D6:.5 F6:1 | E6:2 r:2 | r:2 A5:.5 Bb5:.5 D6:1 | C6:2 Bb5:2'


def brushes(song, bar, level, kick_on=False, taps=True):
    """ブラシのジャズのリズム（1 小節）。"""
    if taps:
        for beat, v in ((0, 0.7), (1, 0.85), (1.5, 0.5), (2, 0.7), (3, 0.85), (3.5, 0.5)):
            song.hit(brush_tap, bar, beat, 0.5 * v * level, pan=0.12)
    song.wash(bar, 0, 2.2, 0.11 * level)
    song.wash(bar, 2, 2.2, 0.11 * level)
    for beat in (1, 3):
        song.hit(hat, bar, beat, 0.32 * level, pan=0.3)
    if kick_on:
        song.hit(kick, bar, 0, 0.55 * level)
        song.hit(kick, bar, 2, 0.42 * level)


def track_one():
    song = Song(bpm=78, bars=41, swing=0.6, rit=(37, 62), seed=1)
    v = VOICING_1
    form = INTRO_1 + A_1 + A_1 + B_1 + A_1 + OUTRO_1 + [['Fmaj9']]
    roots = [midi(v[b[0]][0]) for b in form]

    # 前奏（ピアノだけ）
    for i, chords in enumerate(INTRO_1):
        arpeggio(song, i, chords, v, 0.34)
    song.melody(0, INTRO_TOP_1, 0.4)
    song.wash(3, 1.5, 2.6, 0.08)                         # A へ入る前に、ブラシがそっと

    sections = [  # (最初の小節, 旋律, 旋律の強さ, オクターブ, 伴奏のかたち, ベース, ドラムの強さ, キック)
        (4, THEME_1, 0.56, 0.0, ['hold', 'hold', 'charleston', 'hold'], 'long', 0.62, False),
        (12, VARIATION_1, 0.58, 0.0, ['charleston', 'push', 'charleston', 'hold'], 'walk', 0.85, True),
        (20, BRIDGE_1, 0.6, 0.0, ['hold', 'push', 'hold', 'hold'], 'walk', 0.9, True),
        (28, LAST_1, 0.57, 0.5, ['charleston', 'push', 'charleston', 'hold'], 'walk', 0.9, True),
    ]
    for first, text, mel, octave, patterns, style, level, kick_on in sections:
        song.melody(first, text, mel, octave_above=octave)
        for k in range(8):
            bar = first + k
            chords = form[bar]
            comp(song, bar, chords, v, patterns[k % 4], 0.36 if first > 4 else 0.33)
            bass_line(song, bar, chords, v, roots[bar + 1] if style == 'walk' else None, style, 0.66)
            last = first == 28 and k == 7
            brushes(song, bar, level * (0.6 if last else 1.0), kick_on=kick_on and not last, taps=not last)
            if first == 20:
                song.pad(bar, 0, common(v, chords, v[chords[0]][1][1:]), 4, 0.05)

    # 後奏（ピアノ中心にもどる。37 小節からだんだんゆっくり）
    for k, chords in enumerate(OUTRO_1):
        arpeggio(song, 36 + k, chords, v, 0.32)
    song.melody(36, OUTRO_TOP_1, 0.38)
    song.bass(36, 0, 'Bb1', 3.8, 0.5)
    song.bass(37, 0, 'A1', 3.8, 0.45)
    song.wash(36, 0, 3.0, 0.06)

    # 終わりの和音
    end = song.at(40) + RELEASE
    for i, note in enumerate(['F2', 'C3', 'E3', 'A3', 'C4', 'G4']):
        song.key(song.at(40) + i * 0.045, end, note, 0.36 if i else 0.4)
    song.key(song.at(40, 1.0), end, 'A5', 0.38)
    song.key(song.at(40, 2.2), end, 'E6', 0.3)
    song.bass(40, 0, 'F1', 6.0, 0.5)
    return song.mixdown({'bass': -5.5, 'drums': -11.0, 'pad': -15.0})


# ---------------------------------------------------------------- 2 曲目「窓辺のひかり」

VOICING_2 = {
    'Fm9': ('F1', ['Ab3', 'C4', 'Eb4', 'Bb4']),      # 9 度（G）は旋律の A♭ と短 9 度でぶつかるので、11 度（B♭）に
    'Dbmaj9': ('Db2', ['F3', 'Ab3', 'C4', 'Eb4']),
    'Abmaj9': ('Ab1', ['G3', 'Bb3', 'C4', 'Eb4']),
    'Eb13sus': ('Eb2', ['Ab3', 'C4', 'Db4', 'F4']),
    'Eb13': ('Eb2', ['G3', 'C4', 'Db4', 'F4']),
    'Cm9': ('C2', ['Eb3', 'G3', 'Bb3', 'D4']),
    'Bbm9': ('Bb1', ['Ab3', 'C4', 'Db4', 'F4']),
    'F7b9': ('F1', ['A3', 'C4', 'Eb4', 'Gb4']),
    'Eb7b9': ('Eb2', ['G3', 'Bb3', 'Db4', 'E4']),
}

A_2 = [['Fm9'], ['Dbmaj9'], ['Abmaj9'], ['Eb13sus', 'Eb13'], ['Fm9'], ['Dbmaj9'], ['Abmaj9'], ['Eb13sus', 'Eb13']]
B_2 = [['Dbmaj9'], ['Cm9'], ['Bbm9'], ['Eb13sus'], ['Dbmaj9'], ['Cm9', 'F7b9'], ['Bbm9'], ['Eb13sus', 'Eb7b9']]
INTRO_2 = [['Fm9'], ['Dbmaj9'], ['Abmaj9'], ['Eb13sus', 'Eb13']]
OUTRO_2 = [['Fm9'], ['Dbmaj9'], ['Bbm9'], ['Eb13sus', 'Eb13']]

BELLS_2 = 'r:2 C6:2 | r:2 Eb6:2 | r:2 G5:2 | r:2 Bb5:1 G5:1 | r:2 C6:2 | r:2 Ab5:1 F5:1 | r:2 Eb5:1 G5:1 | r:4'
THEME_2 = ('r:.5 C5:.5 Eb5:.5 G5:.5 Ab5:2 | r:.5 G5:.5 F5:1 Eb5:2 | r:.5 C5:.5 Eb5:.5 G5:.5 Bb5:2 | '
           'Ab5:2 G5:1 F5:1 | C5:1 Eb5:1 G5:1 Ab5:1 | C6:2 Bb5:1 Ab5:1 | G5:2 r:.5 Eb5:.5 F5:.5 G5:.5 | Ab5:2 G5:2')
BRIDGE_2 = ('F5:1.5 Eb5:.5 C5:2 | D5:1 Eb5:1 G5:2 | F5:1.5 Db5:.5 C5:2 | Bb4:1 C5:1 Db5:1 F5:1 | '
            'Ab5:1.5 G5:.5 F5:2 | G5:1 Eb5:1 Gb5:1 A5:1 | Bb5:2 Ab5:1 F5:1 | Ab5:1 F5:1 G5:1 E5:1')
OUTRO_TOP_2 = 'r:2 Ab5:2 | r:2 G5:1 F5:1 | r:2 Db6:2 | r:2 Bb5:1 G5:1'


def groove(song, bar, level, rim_on=True, brush=False, kick_on=True, shake=True):
    """2 曲目のやわらかいビート（1 小節）。"""
    if kick_on:
        song.hit(kick, bar, 0, 0.62 * level)
        song.hit(kick, bar, 2.5, 0.45 * level)
        if bar % 2 == 1:
            song.hit(kick, bar, 1.75, 0.28 * level)
    for beat in (1, 3):
        if brush:
            song.hit(brush_tap, bar, beat, 0.62 * level, pan=-0.12)
        elif rim_on:
            song.hit(rim, bar, beat, 0.4 * level, pan=-0.15)
    if shake:
        for k in range(16):
            song.hit(shaker, bar, k * 0.25, (0.5, 0.2, 0.33, 0.2)[k % 4] * level, pan=0.32, jitter=0.003)


def track_two():
    song = Song(bpm=72, bars=41, swing=0.5, rit=(37, 60), seed=2)
    v = VOICING_2
    form = INTRO_2 + A_2 + A_2 + B_2 + A_2 + OUTRO_2 + [['Abmaj9']]
    roots = [midi(v[b[0]][0]) for b in form]

    for i, chords in enumerate(INTRO_2):              # 前奏：分散和音と左手の根音だけ
        ostinato(song, i, chords, v, 0.33, low=True)
    song.melody(3, 'r:2 Bb5:1 G5:1', 0.36)

    sections = [  # (最初の小節, 旋律, 旋律の強さ, オクターブ, ベース, ドラムの強さ, リム, ブラシ)
        (4, BELLS_2, 0.46, 0.0, 'long', 0.75, False, False),
        (12, THEME_2, 0.56, 0.0, 'walk', 0.9, True, False),
        (20, BRIDGE_2, 0.58, 0.0, 'walk', 0.9, False, True),
        (28, THEME_2, 0.56, 0.5, 'walk', 0.95, True, False),
    ]
    for first, text, mel, octave, style, level, rim_on, brush in sections:
        song.melody(first, text, mel, octave_above=octave)
        for k in range(8):
            bar = first + k
            chords = form[bar]
            ostinato(song, bar, chords, v, 0.35 if first == 4 else 0.3)   # 最初の A は旋律がまばらなので、分散和音を少し強く
            bass_line(song, bar, chords, v, roots[bar + 1] if style == 'walk' else None, style, 0.66)
            last = first == 28 and k == 7
            groove(song, bar, level * (0.6 if last else 1.0), rim_on=rim_on, brush=brush, kick_on=not last)
            if first == 20:
                song.pad(bar, 0, common(v, chords, v[chords[0]][1][:3]), 4, 0.05)

    for k, chords in enumerate(OUTRO_2):              # 後奏：前奏と同じ形にもどり、だんだんゆっくり
        ostinato(song, 36 + k, chords, v, 0.3, low=True)
    song.melody(36, OUTRO_TOP_2, 0.36)
    song.bass(36, 0, 'F1', 3.8, 0.5)
    song.bass(37, 0, 'Db2', 3.8, 0.45)
    for k in range(4):
        song.hit(shaker, 36, k, 0.12)

    end = song.at(40) + RELEASE
    # 2 曲目はピアノが単音の分散和音なので、仕上げでピアノ全体が持ち上がる。終わりの和音だけ大きくならないよう弱めに弾く
    for i, note in enumerate(['Ab2', 'Eb3', 'G3', 'C4', 'Eb4', 'Bb4']):
        song.key(song.at(40) + i * 0.045, end, note, 0.28 if i else 0.31)
    song.key(song.at(40, 1.0), end, 'C6', 0.28)
    song.key(song.at(40, 2.2), end, 'G6', 0.22)
    song.bass(40, 0, 'Ab1', 6.0, 0.5)
    return song.mixdown({'bass': -5.0, 'drums': -10.0, 'pad': -15.0})


TRACKS = {'1': ('sanctuary-cafe-01.mp3', track_one), '2': ('sanctuary-cafe-02.mp3', track_two)}


def main():
    parser = argparse.ArgumentParser(description='すみかの BGM を合成する')
    parser.add_argument('which', nargs='*', help='つくる曲（1 か 2。省くと 2 曲とも）')
    parser.add_argument('--out', default=OUT, help='書き出し先（ふだんは public/audio/sanctuary）')
    args = parser.parse_args()
    bad = [w for w in args.which if w not in TRACKS]
    if bad:
        parser.error(f'曲は 1 か 2: {bad}')
    op.OUT = os.path.abspath(args.out)
    for key in args.which or ['1', '2']:
        name, make = TRACKS[key]
        print(f'{name}:')
        op.publish(name, make(), TARGET_LUFS)


if __name__ == '__main__':
    main()
