"""動画会員サイト（学びの庭）を開いたときの回転音を作る。
四つの資産が中心から回りながら広がる演出（public/video-learning/garden-ui.js の playIntro）に合わせた、
カリンバの「ポロ・ポロ・ポロ…ポロン」（約 2 秒）。

  python3 tools/video-site-audio/render_orbit_intro.py
    → public/video-learning/assets/orbit-intro.mp3

演出の時刻（garden-ui.js と同じ）：回転 0.18〜1.73 秒、1.73 秒に手前の資産が光る。
0.18〜1.73 秒の 1.55 秒を 4 拍（1 拍 0.3875 秒、16 分音符 0.097 秒）とみなし、
1〜3 拍目で二つずつ上へずれていく「ポロ」、4 拍目は休んで最後の 16 分で「ポ」、光る瞬間（5 拍目の頭）に「ロン」。
ファイルの 0 秒が演出の始まり（garden-ui.js の startedAt）にあたる。サイトでは story-audio.js の playOrbitIntro が鳴らす。

音は外部の素材を使わずに numpy で合成する（楽器・残響・仕上げは ceremony-audio/synth.py と opening-audio/render.py の道具）。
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
from synth import SR, TAU, Bus, filtered_noise, glass, hz, seconds  # noqa: E402

OUT = os.path.normpath(os.path.join(TOOLS, '..', 'public', 'video-learning', 'assets', 'orbit-intro.mp3'))

SPIN0, LAND = 0.18, 1.73          # 回転の始まりと、手前の資産が光る時刻（秒）
BEAT = (LAND - SPIN0) / 4
SIX = BEAT / 4
LENGTH = 2.7
TARGET_LUFS = -18.0               # サイトでは story-audio.js の再生の大きさ（ORBIT_INTRO_LEVEL）で下げて鳴らす
CEILING_DB = -1.5

# （拍, 16 分の位置, 音, 強さ）。1 拍ずつ二つの音を上へずらしていき、4 拍目は最後の 16 分だけ
HOOK = [(0, 0, 'C5', 1.0), (0, 1, 'E5', 0.8),
        (1, 0, 'D5', 1.0), (1, 1, 'G5', 0.8),
        (2, 0, 'E5', 1.0), (2, 1, 'A5', 0.85),
        (3, 3, 'G5', 0.75)]
# 光る瞬間の「ロン」：（音, 強さ, 遅れ）
LANDING = [('C6', 1.0, 0.0), ('E6', 0.35, 0.012), ('C5', 0.3, 0.0)]


def at(beat, sixteenth=0):
    return SPIN0 + beat * BEAT + sixteenth * SIX


def kalimba(freq, dur=1.6, seed=0):
    """カリンバ（親指ピアノ）。丸い基音に、金属の歯らしい高い倍音（約 5.9 倍）と、箱のこもった響きを少し。"""
    rng = np.random.default_rng(seed)
    n = seconds(dur)
    t = np.arange(n) / SR
    tau = 0.75 * (523 / freq) ** 0.45
    bend = 1 + 0.008 * np.exp(-t / 0.012)                       # はじいた瞬間だけ、わずかに高い
    phase = TAU * np.cumsum(freq * bend) / SR
    out = np.sin(phase + rng.uniform(0, TAU)) * np.exp(-t / tau)
    out += 0.07 * np.sin(2 * phase) * np.exp(-t / (tau * 0.3))
    out += 0.26 * np.sin(5.93 * phase + rng.uniform(0, TAU)) * np.exp(-t / (tau * 0.11))
    out += 0.06 * np.sin(14.6 * phase) * np.exp(-t / (tau * 0.04))
    out += 0.12 * np.sin(TAU * 380 * t) * np.exp(-t / 0.035)    # 箱の響き（コッ）
    k = seconds(0.004)
    out[:k] += filtered_noise(0.004, low=2500, high=9000, seed=seed + 5) * 0.12
    out *= np.minimum(1, t / 0.0018)
    return out / (np.max(np.abs(out)) or 1)


def render():
    bus = Bus(LENGTH)
    gain, pan, seed = 0.55, 0.32, 10
    for i, (beat, six, name, vel) in enumerate(HOOK):
        bus.add(kalimba(hz(name), 1.6, seed=seed + i), at(beat, six), gain * vel, -pan if six == 0 else pan)
    for j, (name, vel, delay) in enumerate(LANDING):
        bus.add(kalimba(hz(name), 2.24, seed=seed + 20 + j), LAND + delay, gain * vel * 1.15, [0.0, 0.25, -0.2][j])
    bus.add(glass(hz('G7'), 1.2, seed=3), LAND + 0.05, 0.035, 0.35)      # 光る瞬間のごく小さなきらめき
    dry = bus.data.copy()
    out = op.reverb(dry, op.IR_ROOM, wet=0.22, dry=1.0) + op.reverb(dry, op.IR_HALL, wet=0.14, dry=0.0)
    out = op.match_balance(out, dry)
    out = op.fade_out(out, LENGTH - 0.45, LENGTH)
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


if __name__ == '__main__':
    data = render()
    write_mp3(OUT, data)
    back = op.decoded(OUT)
    print(f'{os.path.relpath(OUT)}: {op.integrated_lufs(back):.1f} LUFS, '
          f'true peak {20 * np.log10(op.oversampled_peak(back).max()):.1f} dBTP, {os.path.getsize(OUT) / 1024:.0f} KB')
