"""動画会員サイト（学びの庭）を開いたときの回転音を作る。
四つの資産が中心から回りながら広がる演出（public/video-learning/garden-ui.js の playIntro）のあいだ、
泡が「ポコポコポコ…」とはじけ、ひとつはじけるたびに音が一段ずつ上がっていく（つないでいくほど上がる連鎖の音）。
回り終えたときの着地の音は鳴らさない（回転のあいだの音だけ）。

  python3 tools/video-site-audio/render_orbit_intro.py
    → public/video-learning/assets/orbit-intro.mp3（サイトで使う「steady」）
  python3 tools/video-site-audio/render_orbit_intro.py --previews 出力先
    → 聞きくらべ用に、すべての案を頭に 0.25 秒の無音をつけて書き出す

演出の時刻（garden-ui.js と同じ）：回転 0.18〜1.73 秒。回転の残り r = 6 × (1 − t)^3.2（t は回転の進み 0〜1）。
ファイルの 0 秒が演出の始まり（garden-ui.js の startedAt）にあたる。サイトでは story-audio.js の playOrbitIntro が鳴らす。

音は外部の素材を使わずに numpy で合成する（残響・仕上げは ceremony-audio/synth.py と opening-audio/render.py の道具）。
"""
import importlib.util
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(TOOLS, 'ceremony-audio'))
_spec = importlib.util.spec_from_file_location('opening_render', os.path.join(TOOLS, 'opening-audio', 'render.py'))
op = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(op)
from synth import SR, TAU, Bus, filtered_noise, hz, seconds  # noqa: E402

OUT = os.path.normpath(os.path.join(TOOLS, '..', 'public', 'video-learning', 'assets', 'orbit-intro.mp3'))

DELAY, DUR, STEPS, SHAPE = 0.18, 1.55, 6, 3.2   # 回転の始まり・長さ・回る量（資産 6 つ分 = 1 回転半）・ゆるみ方
TARGET_LUFS = -18.0               # サイトでは story-audio.js の再生の大きさ（ORBIT_INTRO_LEVEL）で下げて鳴らす
CEILING_DB = -1.5
PREVIEW_LEAD = 0.25


def cross(r):
    """回転の残りが r になる時刻（秒）。"""
    return DELAY + DUR * (1 - (r / STEPS) ** (1 / SHAPE))


def bubble(freq, size=1.0, seed=0):
    """泡がはじける「ポコ」。下から跳ね上がる音程（泡の共鳴）と、ごく短い余韻。
    size が小さいほど高く短い「プク」になる。freq は跳ね上がったあとの高さ。"""
    rng = np.random.default_rng(seed)
    decay = 0.055 * size
    dur = decay * 7 + 0.03
    n = seconds(dur)
    t = np.arange(n) / SR
    # はじけた瞬間は低く、20 ミリ秒ほどで跳ね上がり、そのあとも少しだけ上がりつづける
    sweep = 0.52 + 0.48 * (1 - np.exp(-t / (0.0075 * size)))
    drift = 1 + 0.07 * (1 - np.exp(-t / 0.06))
    phase = TAU * np.cumsum(freq * sweep * drift) / SR + rng.uniform(0, TAU)
    body = np.sin(phase) * np.exp(-t / decay)
    body += 0.16 * np.sin(2 * phase) * np.exp(-t / (decay * 0.45))     # 丸みのある、水っぽい響き
    body *= np.minimum(1, t / 0.0012)
    k = seconds(0.003)
    body[:k] += filtered_noise(0.003, low=1800, high=6500, seed=seed + 11) * np.linspace(0.22, 0, k)  # はじける「ポ」
    return body / (np.max(np.abs(body)) or 1)


def scale_up(start, count, steps=(2, 2, 1, 2, 2, 2, 1)):
    """start から長音階で一段ずつ上がる音の高さ（count 個）。"""
    out, f, i = [], hz(start), 0
    for _ in range(count):
        out.append(f)
        f *= 2 ** (steps[i % len(steps)] / 12)
        i += 1
    return out


def steady_times():
    """ほぼ一定のテンポで「ポコポコポコ…」（回転がゆるむのに合わせて、少しずつ間があく）。"""
    times, t, gap = [], DELAY, 0.088
    for _ in range(9):
        times.append(t)
        t += gap
        gap *= 1.045
    return times


VARIANTS = {
    # サイトで使う：一定のテンポで 9 つ、ド（C5）から一段ずつ上がる
    'steady': dict(times=steady_times(), start='C5', size=1.0, gain=0.5, pan=0.28),
    # 回転に合わせて：資産が半分進むたびに 11、はじめは速く、ゆるむと間があく
    'spin': dict(times=[cross(k / 2) for k in range(11, 0, -1)], start='A4', size=1.0, gain=0.5, pan=0.3),
    # 小さな泡「プクプク」：高く短い泡を細かく 12
    'small': dict(times=[DELAY + i * 0.066 for i in range(12)], start='G5', size=0.62, gain=0.42, pan=0.35),
}


def render(variant='steady', lead=0.0):
    v = VARIANTS[variant]
    times = v['times']
    length = times[-1] + 0.55
    bus = Bus(lead + length)
    for i, (when, freq) in enumerate(zip(times, scale_up(v['start'], len(times)))):
        level = v['gain'] * (0.82 + 0.18 * i / max(1, len(times) - 1))
        pan = v['pan'] * (1 if i % 2 else -1)
        bus.add(bubble(freq, v['size'], seed=10 + i), lead + when, level, pan)
    dry = bus.data.copy()
    out = op.reverb(dry, op.IR_ROOM, wet=0.14, dry=1.0) + op.reverb(dry, op.IR_HALL, wet=0.05, dry=0.0)
    out = op.match_balance(out, dry)
    out = op.fade_out(out, lead + length - 0.25, lead + length)
    return op.master(out, TARGET_LUFS, CEILING_DB)


def write_mp3(path, data, bitrate='128k'):
    rng = np.random.default_rng(1)
    dither = (rng.uniform(-0.5, 0.5, data.shape) + rng.uniform(-0.5, 0.5, data.shape)) / 32767
    pcm = np.clip(np.round((data + dither).T * 32767), -32768, 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as handle:
        tmp = handle.name
    with wave.open(tmp, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-codec:a', 'libmp3lame', '-b:a', bitrate,
                    '-map_metadata', '-1', path], check=True)
    os.unlink(tmp)


def report(path):
    back = op.decoded(path)
    print(f'{path}: {op.integrated_lufs(back):.1f} LUFS, '
          f'true peak {20 * np.log10(op.oversampled_peak(back).max()):.1f} dBTP, {os.path.getsize(path) / 1024:.0f} KB')


if __name__ == '__main__':
    if '--previews' in sys.argv:
        folder = sys.argv[sys.argv.index('--previews') + 1]
        for number, name in enumerate(VARIANTS, 1):
            path = os.path.join(folder, f'poko-{number}-{name}.mp3')
            write_mp3(path, render(name, lead=PREVIEW_LEAD), bitrate='192k')
            report(path)
    else:
        write_mp3(OUT, render('steady'))
        report(os.path.relpath(OUT))
