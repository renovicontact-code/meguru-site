"""孵化（/hatch/）と進化（/evolution/）の BGM・効果音をつくる。

使い方: python3 tools/ceremony-audio/render.py
出力: public/ceremony/audio/*.mp3（ffmpeg が必要）

BGM のループは「LOOP_LEN 秒 ＋ 頭の OVERLAP 秒の複製」で書き出す。
再生側（ceremony-audio.js）は LOOP_LEN 秒ごとに次を重ねて鳴らし、OVERLAP 秒で受け渡すので、つなぎ目が出ない。
演出の時刻（秒）は、各ページの JS の時刻と合わせてある。
"""
import os
import subprocess
import tempfile
import wave

import numpy as np

from synth import (SR, VOWEL_A, VOWEL_O, Bus, bell, fade, fold_loop, glass, harp, hz, impact, make_ir,
                   pad, reverb, seconds, sub, sweep_noise, filtered_noise)

LOOP_LEN = 16.0
OVERLAP = 0.6
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'public', 'ceremony', 'audio'))
IR_HALL = make_ir(length=3.6, decay=2.9, seed=11)
IR_ROOM = make_ir(length=1.6, decay=1.1, seed=23, brightness=8000)

rng = np.random.default_rng(2026)


def rnd(a, b):
    return float(rng.uniform(a, b))


# ---------------------------------------------------------------- 共通の部品

def chord_pads(bus, notes, at, dur, gain=0.16, attack=1.4, release=3.0, choir=None, seed=0, tilt=1.25):
    """弦のような持続音を和音で。choir に音名を渡すと、上に合唱（あー）を重ねる。"""
    for i, name in enumerate(notes):
        pan = -0.5 + i / max(1, len(notes) - 1)
        bus.add(pad(hz(name), dur, attack, release, tilt=tilt, seed=seed + i), at, gain, pan * 0.7)
    for i, name in enumerate(choir or []):
        pan = -0.35 + 0.7 * i / max(1, len(choir) - 1)
        bus.add(pad(hz(name), dur, attack * 1.1, release, harmonics=30, tilt=0.9, voices=4, detune=9,
                    formants=VOWEL_A, vibrato=0.0045, seed=seed + 50 + i), at, gain * 0.55, pan)


def melody(bus, notes, gain=0.2, kind='bell', dur=2.6, seed=0, pan_spread=0.5):
    for i, (at, name) in enumerate(notes):
        voice = bell(hz(name), dur, seed=seed + i) if kind == 'bell' else harp(hz(name), dur, seed=seed + i)
        bus.add(voice, at, gain, np.sin(i * 1.7) * pan_spread)


def sparkles(bus, scale, start, end, count, gain=0.05, octave_shift=0, seed=0):
    local = np.random.default_rng(seed)
    for k in range(count):
        at = local.uniform(start, end)
        name = scale[local.integers(len(scale))]
        f = hz(name) * 2 ** octave_shift
        bus.add(glass(f, local.uniform(0.9, 1.6), seed=seed + k), at, gain * local.uniform(0.5, 1), local.uniform(-0.8, 0.8))


def arpeggio(bus, notes, start, end, gain=0.16, kind='harp', accelerate=1.0, dur=1.8, seed=0):
    """start〜end のあいだに notes を順に鳴らす。accelerate>1 でだんだん速く。"""
    count = len(notes)
    for i, name in enumerate(notes):
        frac = (i / max(1, count - 1)) ** accelerate
        at = start + (end - start) * frac
        voice = harp(hz(name), dur, seed=seed + i) if kind == 'harp' else bell(hz(name), dur, seed=seed + i)
        bus.add(voice, at, gain * (0.7 + 0.3 * i / count), -0.6 + 1.2 * i / max(1, count - 1))


def reverse_swell(bus, notes, end_at, length=1.2, gain=0.25, seed=0):
    """鳴った音を逆再生したような、吸い込まれて高まる音。end_at でいちばん大きくなる。"""
    tmp = Bus(length + 3.2)
    for i, name in enumerate(notes):
        tmp.add(bell(hz(name), 2.6, seed=seed + i), 0.0, 0.5, -0.4 + 0.8 * i / max(1, len(notes) - 1))
    wet = reverb(tmp.data, IR_HALL, wet=1.0, dry=0.6)
    rev = wet[:, ::-1][:, -seconds(length):]
    rev = rev * np.linspace(0.2, 1, rev.shape[1]) ** 2
    start = end_at - length
    for ch in range(2):
        s = seconds(start)
        e = min(bus.n, s + rev.shape[1])
        bus.data[ch, s:e] += rev[ch, : e - s] * gain


def tremolo(sig, rate=7.5, depth=0.35):
    t = np.arange(len(sig)) / SR
    return sig * (1 - depth * 0.5 * (1 + np.sin(2 * np.pi * rate * t)))


# ---------------------------------------------------------------- 書き出し

def write_mp3(name, data, bitrate='160k'):
    os.makedirs(OUT, exist_ok=True)
    pcm = (np.clip(data, -1, 1).T * 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as handle:
        path = handle.name
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    target = os.path.join(OUT, name)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-codec:a', 'libmp3lame', '-b:a', bitrate, target], check=True)
    os.unlink(path)
    print(f'{name}: {data.shape[1] / SR:.2f}s, {os.path.getsize(target) // 1024} KB')


def loudness(data, window=0.4):
    """いちばん大きい 0.4 秒間の音の強さ（RMS）。長さや余韻の違いに左右されにくい。"""
    power = np.mean(data ** 2, axis=0)
    k = seconds(window)
    if len(power) <= k:
        return float(np.sqrt(np.mean(power))) or 1.0
    run = np.cumsum(np.concatenate([[0.0], power]))
    return float(np.sqrt(np.max((run[k:] - run[:-k]) / k))) or 1.0


def knee_limit(data, threshold=0.7, ceiling=0.95):
    """threshold を超えたところだけ、なめらかに抑える。"""
    out = data.copy()
    mag = np.abs(out)
    over = mag > threshold
    span = ceiling - threshold
    out[over] = np.sign(out[over]) * (threshold + span * np.tanh((mag[over] - threshold) / span))
    return out


def master(data, target=0.1):
    return knee_limit(data * (target / loudness(data)))


def finish_loop(stems, name, target=0.1):
    """stems: [(bus, wet)]。残響をかけて重ね、ループに折り返して書き出す。"""
    total = None
    for bus, wet, ir in stems:
        mixed = reverb(bus.data, ir, wet=wet)
        total = mixed if total is None else total + mixed
    loop = fold_loop(total, LOOP_LEN)
    loop = master(loop, target)
    out = np.concatenate([loop, loop[:, : seconds(OVERLAP)]], axis=1)
    write_mp3(name, out)


def finish_once(stems, name, target=0.1, fade_out=1.5, bitrate='160k'):
    total = None
    for bus, wet, ir in stems:
        mixed = reverb(bus.data, ir, wet=wet)
        total = mixed if total is None else total + mixed
    total = master(total, target)
    total = fade(total, 0.0, fade_out)
    write_mp3(name, total, bitrate)


# ================================================================ 孵化（ニ長調・リディア）

D_LYDIAN = ['D', 'E', 'F#', 'G#', 'A', 'B', 'C#']


def hatch_idle():
    """卵が静かに脈打つあいだの BGM。"""
    strings, choir_bus, bells, low = Bus(24), Bus(24), Bus(24), Bus(24)
    chords = [
        (['A3', 'C#4', 'E4', 'F#4'], ['A4', 'E5'], 'D2'),
        (['F#3', 'A3', 'C#4', 'D4'], ['F#4', 'C#5'], 'B1'),
        (['D3', 'F#3', 'A3', 'C#4'], ['F#4', 'C#5'], 'G1'),
        (['E3', 'F#3', 'B3', 'E4'], ['E4', 'B4'], 'A1'),
    ]
    for k, (notes, choir, bass) in enumerate(chords):
        chord_pads(strings, notes, k * 4, 4.3, gain=0.15, attack=1.6, release=3.0, seed=10 * k)
        chord_pads(choir_bus, [], k * 4, 4.3, choir=choir, gain=0.15, attack=1.8, release=3.2, seed=100 + 10 * k)
        low.add(sub(hz(bass), 4.2, attack=1.4, release=2.2), k * 4, 0.28)
    melody(bells, [
        (0.0, 'A5'), (0.75, 'C#6'), (1.5, 'E6'), (2.5, 'D6'),
        (4.0, 'F#5'), (4.75, 'A5'), (5.5, 'D6'), (6.5, 'C#6'),
        (8.0, 'B5'), (8.75, 'D6'), (9.5, 'F#6'), (10.5, 'C#6'),
        (12.0, 'E5'), (12.75, 'A5'), (13.5, 'C#6'), (14.5, 'B5'), (15.25, 'G#5'),
    ], gain=0.17, dur=3.0, seed=300)
    sparkles(bells, [f'{p}6' for p in D_LYDIAN], 0, 16, 9, gain=0.05, seed=400)
    finish_loop([(strings, 0.35, IR_HALL), (choir_bus, 0.55, IR_HALL), (bells, 0.6, IR_HALL), (low, 0.1, IR_ROOM)],
                'hatch-idle.mp3', target=0.14)


def hatch_cue():
    """「進化する」を押してから、生まれるまでの音楽（演出の時刻にそろえる）。"""
    dur = 11.0
    strings, choir_bus, bells, low, air = Bus(dur), Bus(dur), Bus(dur), Bus(dur), Bus(dur)
    # 0〜1.9 秒：光が集まる（和音が高まり、ハープがだんだん速く上っていく）
    chord_pads(strings, ['D3', 'A3', 'E4', 'A4'], 0.0, 1.9, gain=0.17, attack=1.7, release=0.9, seed=1)
    chord_pads(choir_bus, [], 0.1, 1.8, choir=['A4', 'E5'], gain=0.16, attack=1.6, release=0.9, seed=2)
    arpeggio(bells, ['D4', 'E4', 'F#4', 'A4', 'B4', 'C#5', 'D5', 'E5', 'F#5', 'A5', 'B5', 'C#6', 'D6', 'E6', 'F#6', 'A6'],
             0.05, 1.85, gain=0.2, accelerate=0.62, dur=1.6, seed=10)
    riser = sweep_noise(3.5, 300, 6500, width_oct=0.9, seed=3, curve=1.3) * np.linspace(0, 1, seconds(3.5)) ** 2.2
    air.add(riser, 0.0, 0.11)
    low.add(sub(hz('D2'), 1.9, attack=1.5, release=0.6), 0.0, 0.26)
    # 1.9〜3.5 秒：殻にひび（張りつめた和音のトレモロ、ひびのたびに低い鼓動）
    for i, name in enumerate(['G3', 'B3', 'D4', 'A4', 'C#5']):
        strings.add(tremolo(pad(hz(name), 1.6, 0.25, 0.5, tilt=1.1, seed=20 + i), rate=9), 1.9, 0.13, -0.5 + 0.25 * i)
    low.add(sub(hz('A1'), 1.6, attack=0.3, release=0.4), 1.9, 0.3)
    for at in (1.9, 2.32, 2.66, 2.92):
        low.add(impact(0.7, 70, 40, seed=int(at * 10)), at, 0.32)
    reverse_swell(bells, ['D6', 'F#6', 'A6', 'C#7'], end_at=3.5, length=1.4, gain=0.45, seed=30)
    # 3.5〜4.26 秒：殻が砕け、光が満ちる
    chord_pads(choir_bus, [], 3.55, 0.75, choir=['D5', 'F#5', 'A5'], gain=0.18, attack=0.6, release=0.6, seed=40)
    # 4.26 秒〜：誕生（ニ長調の大きな和音、ベルが降りそそぎ、ハープが上る）
    chord_pads(strings, ['D3', 'A3', 'F#4', 'D5'], 4.26, 3.4, gain=0.17, attack=0.5, release=3.2, seed=50)
    chord_pads(choir_bus, [], 4.26, 3.4, choir=['D4', 'F#4', 'A4', 'D5'], gain=0.2, attack=0.6, release=3.4, seed=60)
    low.add(sub(hz('D2'), 3.4, attack=0.25, release=3.0), 4.26, 0.32)
    low.add(impact(2.2, 60, 32, seed=7), 4.26, 0.28)
    melody(bells, [(4.26 + i * 0.085, n) for i, n in enumerate(['D7', 'A6', 'F#6', 'E6', 'D6', 'A5', 'F#5', 'D5'])],
           gain=0.2, dur=3.2, seed=70)
    arpeggio(bells, ['D4', 'F#4', 'A4', 'D5', 'E5', 'F#5', 'A5', 'D6'], 4.4, 5.1, gain=0.17, dur=2.6, seed=80)
    melody(bells, [(5.6, 'F#6'), (6.1, 'A6'), (6.6, 'E6'), (7.4, 'D6')], gain=0.14, dur=3.2, seed=90)
    finish_once([(strings, 0.35, IR_HALL), (choir_bus, 0.55, IR_HALL), (bells, 0.6, IR_HALL), (low, 0.12, IR_ROOM), (air, 0.4, IR_HALL)],
                'hatch-cue.mp3', target=0.22, fade_out=3.0)


def hatch_born():
    """生まれたあとの、あたたかい BGM（D → A/C# → Bm → G）。"""
    strings, bells, harps, low = Bus(24), Bus(24), Bus(24), Bus(24)
    chords = [
        (['A3', 'D4', 'F#4'], 'D2', ['D3', 'A3', 'D4', 'F#4']),
        (['A3', 'C#4', 'E4'], 'C#2', ['C#3', 'A3', 'C#4', 'E4']),
        (['F#3', 'B3', 'D4'], 'B1', ['B2', 'F#3', 'B3', 'D4']),
        (['G3', 'B3', 'D4', 'A4'], 'G1', ['G2', 'D3', 'G3', 'B3']),
    ]
    for k, (notes, bass, arp) in enumerate(chords):
        chord_pads(strings, notes, k * 4, 4.2, gain=0.12, attack=1.2, release=2.6, seed=200 + 10 * k)
        low.add(sub(hz(bass), 4.0, attack=0.8, release=2.0), k * 4, 0.24)
        for beat in range(4):
            harps.add(harp(hz(arp[beat]), 2.2, seed=k * 10 + beat), k * 4 + beat, 0.15, -0.3 + 0.2 * beat)
    melody(bells, [
        (0.0, 'F#5'), (0.5, 'A5'), (1.0, 'D6'), (1.5, 'C#6'), (2.0, 'A5'), (2.5, 'F#5'), (3.0, 'E5'),
        (4.0, 'E5'), (4.5, 'A5'), (5.0, 'C#6'), (5.5, 'B5'), (6.0, 'A5'), (6.5, 'E5'), (7.0, 'C#5'),
        (8.0, 'D5'), (8.5, 'F#5'), (9.0, 'B5'), (9.5, 'A5'), (10.0, 'F#5'), (10.5, 'D5'), (11.0, 'C#5'),
        (12.0, 'B4'), (12.5, 'D5'), (13.0, 'G5'), (13.5, 'F#5'), (14.0, 'E5'), (14.5, 'D5'), (15.0, 'E5'), (15.5, 'A5'),
    ], gain=0.15, dur=2.4, seed=500, pan_spread=0.3)
    sparkles(bells, ['D7', 'F#7', 'A6', 'E7'], 0, 16, 5, gain=0.035, seed=600)
    finish_loop([(strings, 0.35, IR_HALL), (bells, 0.5, IR_HALL), (harps, 0.4, IR_HALL), (low, 0.1, IR_ROOM)],
                'hatch-born.mp3', target=0.14)


def hatch_sfx():
    # 集まる光（吸い込まれていく音）
    n = 1.9
    gather = Bus(n + 1.5)
    s = sweep_noise(n, 6000, 900, width_oct=0.6, seed=5, curve=0.8) * np.linspace(0.1, 1, seconds(n)) ** 1.6
    gather.add(s, 0, 0.5)
    finish_once([(gather, 0.5, IR_HALL)], 'hatch-gather.mp3', target=0.19, fade_out=1.2, bitrate='128k')
    # ひび（澄んだ音と、乾いた小さな割れる音）
    crack = Bus(1.4)
    crack.add(glass(2700, 0.5, seed=1), 0.0, 0.7, 0.1)
    crack.add(glass(4100, 0.3, seed=2), 0.004, 0.35, -0.2)
    snap = filtered_noise(0.06, low=1200, high=6000, seed=3) * np.exp(-np.arange(seconds(0.06)) / SR * 70)
    crack.add(snap, 0.0, 0.7)
    finish_once([(crack, 0.3, IR_ROOM)], 'hatch-crack.mp3', target=0.16, fade_out=0.4, bitrate='128k')
    # 殻が砕ける（低い衝撃＋ガラスのかけら）
    shatter = Bus(3.2)
    shatter.add(impact(2.0, 90, 34, seed=4), 0.0, 0.9)
    local = np.random.default_rng(8)
    for k in range(26):
        at = local.uniform(0, 0.45) ** 1.6
        shatter.add(glass(local.uniform(2200, 7200), local.uniform(0.25, 0.7), seed=k), at, local.uniform(0.12, 0.3), local.uniform(-0.9, 0.9))
    burst = filtered_noise(0.6, low=2500, seed=9) * np.exp(-np.arange(seconds(0.6)) / SR * 9)
    shatter.add(burst, 0.0, 0.35)
    finish_once([(shatter, 0.45, IR_HALL)], 'hatch-shatter.mp3', target=0.19, fade_out=1.0, bitrate='128k')
    # 誕生のきらめき（降りそそぐ澄んだ音）
    birth = Bus(4.0)
    for i, name in enumerate(['D7', 'B6', 'A6', 'F#6', 'E6', 'D6', 'B5', 'A5', 'F#5']):
        birth.add(glass(hz(name), 1.5, seed=i), i * 0.06, 0.35 * (1 - i * 0.05), -0.7 + 0.17 * i)
    for i, name in enumerate(['D6', 'F#6', 'A6']):
        birth.add(bell(hz(name), 3.0, seed=20 + i), 0.35, 0.3, -0.3 + 0.3 * i)
    finish_once([(birth, 0.55, IR_HALL)], 'hatch-birth.mp3', target=0.19, fade_out=1.0, bitrate='128k')


# ================================================================ 進化（ホ短調 → ホ長調）

E_MINOR = ['E', 'F#', 'G', 'A', 'B', 'C', 'D']


def evo_idle():
    """進化を待つあいだの、神秘的な BGM（Em → Cmaj7 → Am9 → B7sus）。"""
    strings, choir_bus, bells, low = Bus(24), Bus(24), Bus(24), Bus(24)
    chords = [
        (['B2', 'E3', 'F#3', 'G3', 'B3'], ['E4', 'B4'], 'E2'),
        (['G2', 'C3', 'E3', 'B3', 'F#4'], ['E4', 'B4'], 'C2'),
        (['A2', 'E3', 'G3', 'B3', 'C4'], ['E4', 'C5'], 'A1'),
        (['F#2', 'A2', 'B2', 'E3', 'F#3'], ['D#4', 'A4'], 'B1'),
    ]
    for k, (notes, choir, bass) in enumerate(chords):
        chord_pads(strings, notes, k * 4, 4.3, gain=0.14, attack=1.8, release=3.0, seed=700 + 10 * k, tilt=1.35)
        for i, name in enumerate(choir):
            choir_bus.add(pad(hz(name), 4.3, 2.0, 3.2, harmonics=26, tilt=0.95, voices=4, detune=9, formants=VOWEL_O,
                              vibrato=0.004, seed=750 + 10 * k + i), k * 4, 0.09, -0.3 + 0.6 * i)
        low.add(sub(hz(bass), 4.2, attack=1.6, release=2.4), k * 4, 0.3)
        low.add(impact(1.4, 58, 34, seed=k), k * 4, 0.1)
    melody(bells, [
        (0.0, 'E5'), (1.0, 'B5'), (2.5, 'G5'),
        (4.0, 'C6'), (5.0, 'B5'), (6.5, 'E5'),
        (8.0, 'A5'), (9.0, 'G5'), (10.5, 'E5'),
        (12.0, 'F#5'), (13.5, 'A5'), (14.5, 'D#5'),
    ], gain=0.16, dur=3.4, seed=800)
    sparkles(bells, [f'{p}6' for p in E_MINOR], 0, 16, 7, gain=0.045, seed=900)
    finish_loop([(strings, 0.4, IR_HALL), (choir_bus, 0.6, IR_HALL), (bells, 0.6, IR_HALL), (low, 0.12, IR_ROOM)],
                'evolution-idle.mp3', target=0.14)


def evo_cue():
    """「進化する」を押してから、新しい姿になるまでの音楽。"""
    dur = 12.0
    strings, choir_bus, bells, low, air = Bus(dur), Bus(dur), Bus(dur), Bus(dur), Bus(dur)
    # 0〜1.6 秒：光の輪がのぼる（ホ短調の和音が高まる）
    chord_pads(strings, ['E3', 'B3', 'E4', 'G4'], 0.0, 1.6, gain=0.16, attack=1.4, release=0.8, seed=1, tilt=1.3)
    chord_pads(choir_bus, [], 0.0, 1.6, choir=['B4', 'E5'], gain=0.15, attack=1.4, release=0.8, seed=2)
    arpeggio(bells, ['E4', 'G4', 'B4', 'E5', 'F#5', 'G5', 'B5', 'E6'], 0.05, 1.5, gain=0.17, accelerate=0.85, dur=2.0, seed=3)
    low.add(sub(hz('E2'), 1.6, attack=1.2, release=0.6), 0.0, 0.26)
    # 1.6〜2.7 秒：姿が光にほどける（浮かぶ和音と、上っていくきらめき）
    chord_pads(strings, ['C3', 'G3', 'B3', 'E4', 'F#4'], 1.6, 1.1, gain=0.14, attack=0.5, release=0.8, seed=10)
    for i in range(18):
        at = 1.6 + i * 0.06
        name = ['E6', 'F#6', 'G6', 'B6', 'C7', 'D7', 'E7'][i % 7]
        bells.add(glass(hz(name), 0.9, seed=i), at, 0.07 + 0.004 * i, np.sin(i) * 0.7)
    # 2.7〜3.5 秒：光が一点に集まる（張りつめた和音と、高まる上昇音）
    for i, name in enumerate(['B2', 'E3', 'F#3', 'A3', 'D#4']):
        strings.add(tremolo(pad(hz(name), 0.8, 0.2, 0.3, tilt=1.1, seed=20 + i), rate=11), 2.7, 0.13, -0.5 + 0.25 * i)
    riser = sweep_noise(2.0, 500, 8000, width_oct=0.8, seed=4, curve=1.5) * np.linspace(0, 1, seconds(2.0)) ** 2.5
    air.add(riser, 1.5, 0.12)
    reverse_swell(bells, ['B5', 'E6', 'G#6', 'B6'], end_at=3.5, length=1.0, gain=0.45, seed=30)
    low.add(sub(hz('B1'), 0.8, attack=0.3, release=0.2), 2.7, 0.3)
    # 3.5〜4.9 秒：新しい姿がかたちづくられる（ハープが上り、合唱がホ長調で高まる）
    arpeggio(bells, ['E4', 'F#4', 'G#4', 'A4', 'B4', 'C#5', 'D#5', 'E5', 'F#5', 'G#5', 'B5', 'E6'], 3.55, 4.75, gain=0.17, dur=2.0, seed=40)
    chord_pads(choir_bus, [], 3.6, 1.3, choir=['G#4', 'B4', 'E5'], gain=0.18, attack=1.2, release=0.6, seed=50)
    chord_pads(strings, ['E3', 'B3', 'G#4'], 3.6, 1.3, gain=0.14, attack=1.2, release=0.6, seed=55)
    # 4.9 秒〜：姿があらわれる（ホ長調の大きな和音とベル）
    chord_pads(strings, ['E3', 'B3', 'G#4', 'E5'], 4.9, 3.4, gain=0.17, attack=0.4, release=3.2, seed=60)
    chord_pads(choir_bus, [], 4.9, 3.4, choir=['E4', 'G#4', 'B4', 'E5'], gain=0.2, attack=0.5, release=3.4, seed=70)
    low.add(sub(hz('E2'), 3.4, attack=0.2, release=3.0), 4.9, 0.32)
    low.add(impact(2.4, 64, 30, seed=8), 4.9, 0.3)
    melody(bells, [(4.9 + i * 0.085, n) for i, n in enumerate(['E7', 'B6', 'G#6', 'F#6', 'E6', 'B5', 'G#5', 'E5'])], gain=0.2, dur=3.2, seed=80)
    melody(bells, [(6.2, 'G#6'), (6.7, 'B6'), (7.2, 'F#6'), (8.0, 'E6')], gain=0.14, dur=3.2, seed=90)
    finish_once([(strings, 0.38, IR_HALL), (choir_bus, 0.55, IR_HALL), (bells, 0.6, IR_HALL), (low, 0.12, IR_ROOM), (air, 0.4, IR_HALL)],
                'evolution-cue.mp3', target=0.22, fade_out=3.0)


def evo_born():
    """進化したあとの、晴れやかな BGM（E → B/D# → C#m → A）。"""
    strings, bells, harps, low, horn = Bus(24), Bus(24), Bus(24), Bus(24), Bus(24)
    chords = [
        (['B3', 'E4', 'G#4'], 'E2', ['E3', 'B3', 'E4', 'G#4'], 'E4'),
        (['B3', 'D#4', 'F#4'], 'D#2', ['D#3', 'B3', 'D#4', 'F#4'], 'D#4'),
        (['G#3', 'C#4', 'E4'], 'C#2', ['C#3', 'G#3', 'C#4', 'E4'], 'E4'),
        (['A3', 'C#4', 'E4', 'B4'], 'A1', ['A2', 'E3', 'A3', 'C#4'], 'C#4'),
    ]
    for k, (notes, bass, arp, horn_note) in enumerate(chords):
        chord_pads(strings, notes, k * 4, 4.2, gain=0.12, attack=1.1, release=2.6, seed=1000 + 10 * k)
        low.add(sub(hz(bass), 4.0, attack=0.8, release=2.0), k * 4, 0.24)
        horn.add(pad(hz(horn_note), 3.6, 0.6, 2.2, harmonics=16, tilt=0.95, voices=2, detune=4, seed=1100 + k), k * 4 + 0.1, 0.07, 0.15)
        for beat in range(4):
            harps.add(harp(hz(arp[beat]), 2.2, seed=1200 + k * 10 + beat), k * 4 + beat, 0.15, -0.3 + 0.2 * beat)
    melody(bells, [
        (0.0, 'G#5'), (0.5, 'B5'), (1.0, 'E6'), (1.5, 'D#6'), (2.0, 'B5'), (2.5, 'G#5'), (3.0, 'F#5'),
        (4.0, 'F#5'), (4.5, 'B5'), (5.0, 'D#6'), (5.5, 'C#6'), (6.0, 'B5'), (6.5, 'F#5'), (7.0, 'D#5'),
        (8.0, 'E5'), (8.5, 'G#5'), (9.0, 'C#6'), (9.5, 'B5'), (10.0, 'G#5'), (10.5, 'E5'), (11.0, 'D#5'),
        (12.0, 'C#5'), (12.5, 'E5'), (13.0, 'A5'), (13.5, 'G#5'), (14.0, 'F#5'), (14.5, 'E5'), (15.0, 'F#5'), (15.5, 'B5'),
    ], gain=0.15, dur=2.4, seed=1300, pan_spread=0.3)
    sparkles(bells, ['E7', 'G#6', 'B6', 'F#7'], 0, 16, 5, gain=0.035, seed=1400)
    finish_loop([(strings, 0.35, IR_HALL), (bells, 0.5, IR_HALL), (harps, 0.4, IR_HALL), (low, 0.1, IR_ROOM), (horn, 0.45, IR_HALL)],
                'evolution-born.mp3', target=0.14)


def evo_sfx():
    # 光の輪がのぼる（3つの澄んだ音）
    rings = Bus(4.0)
    for i, name in enumerate(['E5', 'B5', 'E6']):
        rings.add(bell(hz(name), 2.4, seed=i), i * 0.45, 0.4, -0.4 + 0.4 * i)
        rings.add(glass(hz(name) * 2, 1.2, seed=10 + i), i * 0.45 + 0.01, 0.18, 0.4 - 0.4 * i)
    finish_once([(rings, 0.55, IR_HALL)], 'evolution-rings.mp3', target=0.19, fade_out=1.0, bitrate='128k')
    # 姿がほどける（風のような音ときらめき）
    dissolve = Bus(2.6)
    w = sweep_noise(1.2, 1200, 7500, width_oct=0.7, seed=12, curve=0.9)
    w *= np.sin(np.pi * np.linspace(0, 1, len(w))) ** 1.2
    dissolve.add(w, 0.0, 0.5)
    local = np.random.default_rng(13)
    for k in range(28):
        dissolve.add(glass(local.uniform(3500, 9000), local.uniform(0.2, 0.6), seed=k), local.uniform(0, 1.0), local.uniform(0.05, 0.14), local.uniform(-0.9, 0.9))
    finish_once([(dissolve, 0.5, IR_HALL)], 'evolution-dissolve.mp3', target=0.19, fade_out=0.8, bitrate='128k')
    # 一点に集まる（吸い込まれる音。0.8 秒でいちばん高まる）
    condense = Bus(1.4)
    c = sweep_noise(0.8, 7500, 700, width_oct=0.5, seed=14, curve=1.4) * np.linspace(0.05, 1, seconds(0.8)) ** 2
    condense.add(c, 0.0, 0.6)
    t = np.arange(seconds(0.8)) / SR
    tone = np.sin(2 * np.pi * np.cumsum(220 * 2 ** (t * 3.2)) / SR) * np.linspace(0, 1, len(t)) ** 2
    condense.add(tone, 0.0, 0.25)
    finish_once([(condense, 0.3, IR_ROOM)], 'evolution-condense.mp3', target=0.19, fade_out=0.5, bitrate='128k')
    # 光がはじける（衝撃と、明るい余韻）
    burst = Bus(3.2)
    burst.add(impact(2.2, 96, 30, seed=15), 0.0, 0.9)
    air = filtered_noise(1.2, low=3000, seed=16) * np.exp(-np.arange(seconds(1.2)) / SR * 4)
    burst.add(air, 0.0, 0.3)
    for i, name in enumerate(['E6', 'B6', 'E7']):
        burst.add(glass(hz(name), 1.6, seed=20 + i), 0.02, 0.25, -0.5 + 0.5 * i)
    finish_once([(burst, 0.5, IR_HALL)], 'evolution-burst.mp3', target=0.19, fade_out=1.0, bitrate='128k')
    # 新しい姿があらわれる（降りそそぐきらめきと和音）
    reveal = Bus(4.0)
    for i, name in enumerate(['E7', 'C#7', 'B6', 'G#6', 'F#6', 'E6', 'C#6', 'B5', 'G#5']):
        reveal.add(glass(hz(name), 1.5, seed=30 + i), i * 0.06, 0.35 * (1 - i * 0.05), -0.7 + 0.17 * i)
    for i, name in enumerate(['E6', 'G#6', 'B6']):
        reveal.add(bell(hz(name), 3.0, seed=40 + i), 0.35, 0.3, -0.3 + 0.3 * i)
    finish_once([(reveal, 0.55, IR_HALL)], 'evolution-reveal.mp3', target=0.19, fade_out=1.0, bitrate='128k')


if __name__ == '__main__':
    hatch_idle()
    hatch_cue()
    hatch_born()
    hatch_sfx()
    evo_idle()
    evo_cue()
    evo_born()
    evo_sfx()
