"""オープニングの効果音（学びの書がひらく音・ページをめくる音）をつくる。

使い方: python3 tools/opening-audio/sfx.py
出力:   public/meguru/opening/audio/opening-sfx.mp3（いくつかの音を、あいだを空けて 1 つのファイルに並べたもの）
必要なもの: numpy と ffmpeg（libmp3lame）。音はすべてここで合成する（外部の素材は使わない）。
        読みこみ・残響・ラウドネスの測り方は render.py（ムービーの曲）と同じものを使う。

■ 鳴らし方（サイト側 src/lib/opening-audio.ts の OPENING_EFFECTS と、OpeningStorybook.tsx の soundCues()）
  曲の時計とは別に、絵本の時計（タップで止まる）が「その時刻」を通りすぎたときに鳴らす。
  ファイルの中の位置（頭）と長さは、下の SEGMENTS を書きだしたときに表示する。TS の表を同じ値にすること。
    open          表紙がひらく（物語の 5.85 秒＝封がとける瞬間を 0 とする）
                    0.00 紋章が光って封がとける「カチッ」と、きらめき
                    0.15 表紙が少し浮く「ふっ」と、紙がこすれる小さな「すっ」
                    0.53〜1.60 表紙が大きくひらいて左へ倒れる風（右から左へ。真上のあたりがいちばん強い）
                    1.60 左へ倒れて着地する軽い「ぱた」、0.22 秒後にごく小さくはずむ
                    1.30〜2.71 ページがぱらぱらとめくれる（6 枚。めくれはじめの「ぺり」・風・着地の「ぱさ」）
                  扉の開け閉めのように聞こえないよう、板のきしみや低い胴鳴りは入れない（全体を 300 Hz より下で切る）
    open-reduced  「動きを減らす」のとき：表紙はフェードで消え、ページはめくれない。封がとける音と、やわらかい風だけ
    turn0〜2      見開きをめくる（めくりはじめ＝T-0.7 を 0 とする。1.2 秒で右から左へ。いちばん速いのは 0.6 秒、
                  紙が着地するのは 1.1 秒ごろ）。同じ音が続かないよう 3 種類を順に使う。
                  紙一枚の軽い音にする：めくりはじめの「ぺり」、すべる紙の明るい「さっ」、着地の短い「ぱさ」だけで、
                  低い胴鳴り（扉や板のような「ばたん」）は入れない（全体を 450 Hz より下で切る）
    sheet0〜2     机とモニターの見開きで、学びのページが 1 枚ずつ本から立ちのぼる（紙が出る瞬間を 0 とする。
                  物語の 22.5／23.25／24.0 秒。OpeningStorybook.css の opening-page-rise：1.6 秒、
                  cubic-bezier(0.2, 0.75, 0.25, 1)。とじ目から左・まんなか・右へ）。乾いた紙の音にする：
                  はじかれる瞬間の「かさっ」、舞いあがるあいだの細かくとぎれる「かさかさ」、止まるところで小さく「かさ」。
                  なめらかな風（「ふわっ」）や部屋の響きは湿って聞こえるので、ほとんど入れない（響きなし。600 Hz より下を切る）
    asset0〜3     四つの資産の見開きで、資産の絵が 1 つずつページにあらわれる（絵が出はじめる瞬間を 0 とする。
                  物語の 38.35／39.75／41.15／42.55 秒。OpeningStorybook.css の opening-asset-pop：0.9 秒、
                  cubic-bezier(0.34, 1.4, 0.5, 1)。0.1 秒で 6 割ほど、0.17 秒でほぼ見え、0.5 秒でいちばんふくらむ）。
                  やわらかな「ぽわん」と、澄んだ鈴ひとつ（前打ちつき）、まわりに小さなきらめき。鈴の高さは
                  金融→人的→関係→経験の順に ド・レ・ファ・ラ と上がっていく。絵の位置（左ページ・右ページ）にあわせて左右に置く
■ 時刻は OpeningStorybook.tsx の OPEN_UNLOCK・OPEN_AJAR・OPEN_SWING・OPEN_SETTLE・RIFFLE_STARTS・RIFFLE_DURATIONS、
  coverAngle()・riffleEase・easeInOut と同じ（変えたら、ここも合わせて書きなおす）。
"""
import os
import subprocess
import sys
import tempfile
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

from render import IR_ROOM, OUT, SR, block_power, decoded, limit, oversampled_peak, reverb, seconds, to_lufs  # noqa: E402

NAME = 'opening-sfx.mp3'
BITRATE = '192k'

# ---------------------------------------------------------------- 絵本の時刻（OpeningStorybook.tsx と同じ）
OPEN_UNLOCK = 5.85
OPEN_AJAR = (6.0, 6.3)
OPEN_SWING = (6.38, 7.45)
OPEN_SETTLE = (7.45, 7.8)
AJAR_ANGLE, AJAR_REST = 13.0, 10.0
RIFFLE_STARTS = (7.15, 7.33, 7.48, 7.6, 7.72, 7.86)
RIFFLE_DURATIONS = (0.62, 0.55, 0.5, 0.5, 0.55, 0.7)
FLIP_BEFORE, FLIP_AFTER = 0.7, 0.5

# 大きさ（400 ミリ秒ごとのラウドネスの最大、LUFS）。サイトでは OPENING_SFX_GAIN をかけて鳴らす
TURN_LOUDNESS = -22.0
SHEET_LOUDNESS = -23.0
ASSET_LOUDNESS = -23.0
OPEN_LOUDNESS = -20.5
REDUCED_LOUDNESS = -22.0
TP_CEILING = -1.5


def clamp01(x):
    return np.clip(x, 0.0, 1.0)


def span(a, b, t):
    return clamp01((t - a) / (b - a))


def ease_in_out(p):
    return 0.5 - np.cos(np.pi * clamp01(p)) / 2


def cubic_bezier(x1, y1, x2, y2):
    ax, bx, cx = 3 * x1 - 3 * x2 + 1, 3 * x2 - 6 * x1, 3 * x1
    ay, by, cy = 3 * y1 - 3 * y2 + 1, 3 * y2 - 6 * y1, 3 * y1

    def f(p):
        x = clamp01(np.asarray(p, dtype=float))
        u = x.copy()
        for _ in range(8):
            fx = ((ax * u + bx) * u + cx) * u - x
            d = (3 * ax * u + 2 * bx) * u + cx
            u = clamp01(np.where(np.abs(d) < 1e-6, u, u - fx / np.where(np.abs(d) < 1e-6, 1, d)))
        return ((ay * u + by) * u + cy) * u
    return f


swing_ease = cubic_bezier(0.42, 0.0, 0.62, 0.96)
rise_ease = cubic_bezier(0.2, 0.75, 0.25, 1.0)
SHEET_RISE = 1.6
pop_ease = cubic_bezier(0.2, 0.9, 0.3, 1.25)
riffle_ease = cubic_bezier(0.36, 0.02, 0.3, 1.0)


def cover_angle(t):
    """表紙のひらいた角度（0：閉じている、180：左へ倒れきった）。OpeningStorybook.tsx の coverAngle() と同じ。"""
    t = np.asarray(t, dtype=float)
    pop = AJAR_ANGLE * pop_ease(span(OPEN_AJAR[0], OPEN_AJAR[1], t)) \
        - (AJAR_ANGLE - AJAR_REST) * ease_in_out(span(OPEN_AJAR[1], OPEN_SWING[0], t))
    swing = AJAR_REST + (180 - AJAR_REST) * swing_ease(span(OPEN_SWING[0], OPEN_SWING[1], t))
    q = span(OPEN_SETTLE[0], OPEN_SETTLE[1], t)
    settle = 180 - 5.5 * np.abs(np.sin(q * np.pi * 1.6)) * (1 - q) ** 1.6
    return np.where(t <= OPEN_AJAR[0], 0.0, np.where(t < OPEN_SWING[0], pop, np.where(t < OPEN_SETTLE[0], swing, settle)))


def speed_of(angle):
    """角度の列（1 標本ごと）から、角速度（度/秒）。少しなめらかにする。"""
    v = np.gradient(angle) * SR
    k = seconds(0.012)
    return np.convolve(v, np.ones(k) / k, mode='same')


# ---------------------------------------------------------------- 音の部品

def noise_band(n, low, high, rng, order=4):
    """帯域をしぼったノイズ（実効値 1）。"""
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.fft.rfftfreq(n, 1 / SR)
    g = np.ones_like(f)
    if low:
        g *= 1 / (1 + (low / np.maximum(f, 1.0)) ** order)
    if high:
        g *= 1 / (1 + (f / high) ** order)
    out = np.fft.irfft(spec * g, n)
    return out / (np.std(out) + 1e-12)


def rough(n, grain, rng, depth):
    """紙のこすれのような、細かく不規則なゆれ（grain 秒ほどの細かさ）。平均 1。"""
    k = max(4, int(n / (grain * SR)) + 3)
    pts = np.abs(rng.standard_normal(k))
    curve = np.interp(np.linspace(0, k - 1, n), np.arange(k), pts)
    return 1 + depth * (curve / curve.mean() - 1)


def crackle(n, rate, amp, rng, f_lo=1800.0, f_hi=7800.0, tau=(0.00015, 0.0008), sigma=0.8):
    """紙のぱりぱり：短い粒を、rate（回/秒、1 標本ごと）の割合で不規則に置く。粒ごとに響く高さと長さを変える。"""
    out = np.zeros(n)
    hits = np.nonzero(rng.random(n) < np.asarray(rate) / SR)[0]
    length = seconds(0.006)
    t = np.arange(length) / SR
    for h in hits:
        f = np.exp(rng.uniform(np.log(f_lo), np.log(f_hi)))
        k = np.exp(-t / rng.uniform(*tau)) * np.sin(2 * np.pi * f * t + rng.uniform(0, 2 * np.pi))
        e = min(n, h + length)
        out[h:e] += amp[h] * rng.lognormal(0, sigma) * rng.choice((-1.0, 1.0)) * k[: e - h]
    return out


def clumps(n, rate, rng, width=(0.012, 0.04)):
    """紙がしなって鳴る「かたまり」：rate（回/秒、1 標本ごと）で不規則に、width 秒ほどのふくらみを置く（0〜1）。"""
    env = np.zeros(n)
    hits = np.nonzero(rng.random(n) < np.asarray(rate) / SR)[0]
    for h in hits:
        w = rng.uniform(*width)
        half = seconds(w * 2.5)
        tt = np.arange(-half, half) / SR
        bump = np.exp(-0.5 * (tt / w) ** 2) * rng.uniform(0.35, 1.0)
        a, e = max(0, h - half), min(n, h + half)
        env[a:e] = np.maximum(env[a:e], bump[a - (h - half): e - (h - half)])
    return env


def crinkle(n, speed, rng, bright=1.0, rate=10.0, level=0.18):
    """動いている紙の音：かたまり（clumps）ごとに、細かい「ぱりぱり」が集まって鳴る（あいだは静か）。"""
    s = clamp01(speed)
    env = clumps(n, rate * s + 1.0, rng, (0.01, 0.034))
    return crackle(n, 5600 * env + 25 * s, level * env + 0.003 * s, rng, 1100 * bright, 6500 * bright, (0.0001, 0.0005), 0.6)


def page_air(n, speed, rng, bright=1.0):
    """めくれる紙が切る風（低いところは入れない。紙は軽いので、ふわっと明るく小さく）。"""
    s = clamp01(speed)
    return noise_band(n, 350, 1800 * bright, rng) * s ** 1.6 * 0.12 + noise_band(n, 1500 * bright, 6000 * bright, rng) * s ** 2.5 * 0.08




def resonate(n, pulses, modes, rng=None):
    """pulses（標本ごとの強さ）に、modes［(高さ, 減衰の秒, 大きさ)］の響きをつける（たたく・きしむ音の胴）。"""
    length = seconds(max(d for _, d, _ in modes) * 6)
    t = np.arange(length) / SR
    kernel = sum(a * np.exp(-t / d) * np.sin(2 * np.pi * f * t) for f, d, a in modes)
    size = 1 << int(np.ceil(np.log2(n + length)))
    return np.fft.irfft(np.fft.rfft(pulses, size) * np.fft.rfft(kernel, size), size)[:n]


def place(out, sig, at, pan=0.0, gain=1.0):
    """out（2 × n）の at 秒に、左右の位置 pan（-1 左〜1 右。1 標本ごとの列でもよい）で書きこむ。"""
    s = seconds(at)
    if s < 0:
        sig = sig[-s:]
        pan = pan[-s:] if np.ndim(pan) else pan
        s = 0
    e = min(out.shape[1], s + len(sig))
    part = sig[: e - s] * gain
    p = pan[: e - s] if np.ndim(pan) else pan
    angle = (np.asarray(p) + 1) * np.pi / 4
    out[0, s:e] += part * np.cos(angle)
    out[1, s:e] += part * np.sin(angle)


def env_ad(n, attack, decay):
    t = np.arange(n) / SR
    return (1 - np.exp(-t / attack)) * np.exp(-t / decay)


# ---------------------------------------------------------------- 音（1 つずつ）

def clasp(rng):
    """封がとける「カチッ」：小さな金具が二度はじける（28 ミリ秒あけて）。"""
    n = seconds(0.25)
    pulses = np.zeros(n)
    pulses[0] = 1.0
    pulses[seconds(0.028)] = 0.55
    metal = resonate(n, pulses, [(2650, 0.018, 1.0), (4380, 0.011, 0.7), (6950, 0.007, 0.45), (9600, 0.004, 0.3)])
    knock = resonate(n, pulses, [(880, 0.012, 0.6), (1460, 0.008, 0.35)])
    tick = noise_band(n, 2500, 11000, rng) * env_ad(n, 0.0002, 0.0025)
    return metal + 0.6 * knock + 0.25 * tick


def shimmer(rng, length=0.9):
    """紋章のひらめき：高いところで、ガラスの粒が小さくきらめく（音の高さははっきりさせない）。光の輪が広がる 0.65 秒に合わせる。"""
    n = seconds(length)
    out = np.zeros((2, n))
    t = np.arange(n) / SR
    swell = noise_band(n, 3800, 12000, rng) * np.sin(np.pi * clamp01(t / 0.7)) ** 2 * 0.09
    place(out, swell, 0.0, 0.0)
    times = np.sort(0.03 + 0.5 * rng.random(9) ** 1.4)
    for i, when in enumerate(times):
        m = seconds(0.4)
        tt = np.arange(m) / SR
        f = rng.uniform(2600, 5200)
        tone = sum(a * np.exp(-tt / d) * np.sin(2 * np.pi * f * r * tt + rng.uniform(0, 6.3))
                   for r, d, a in ((1.0, rng.uniform(0.07, 0.16), 1.0), (2.76, 0.05, 0.45), (5.4, 0.025, 0.2)))
        tone *= 1 - np.exp(-tt / 0.0015)
        place(out, tone, when, rng.uniform(-0.45, 0.45), 0.5 * (1 - 0.5 * when))
    return out


def pop_air(rng):
    """表紙が少し浮く「ふっ」：閉じていた板とページのあいだに、空気が入る。"""
    n = seconds(0.3)
    return noise_band(n, 140, 1100, rng) * env_ad(n, 0.006, 0.055) + 0.35 * noise_band(n, 900, 3200, rng) * env_ad(n, 0.002, 0.02)








def leaf(rng, start, duration, gain=1.0, size=1.0, pan_width=0.42):
    """ぱらぱらとめくれる紙 1 枚（物語の start 秒から duration 秒）。返り値は（音、物語の頭の時刻）。"""
    length = duration + 0.45
    n = seconds(length)
    t = np.arange(n) / SR
    p = clamp01(t / duration)
    angle = 180 * riffle_ease(p)
    v = speed_of(angle)
    speed = clamp01(v / max(v.max(), 1e-6))
    out = np.zeros((2, n))
    pan = pan_width * np.cos(np.radians(angle))
    # めくれはじめの「ぺり」：下の紙から離れる
    lift = crackle(n, np.where(t < 0.05, 1600.0, 0.0), np.ones(n) * 0.35, rng, 2200, 8500)
    place(out, lift, 0.0, pan_width * 0.9, gain)
    # 紙が切る風と、しなる紙のぱりぱり（速いほど多い）
    place(out, page_air(n, speed * 0.9, rng, 1.1) * 0.24, 0.0, pan, gain)
    place(out, crinkle(n, speed, rng, 1.15, rate=8.0, level=0.16), 0.0, pan, gain)
    # 着地（ゆっくり寝ていく紙なので、ほとんど寝たところで小さく「ぱさ」。低い胴鳴りのない軽い音）
    landed = float(np.argmax(angle >= 172) / SR) if (angle >= 172).any() else duration
    place(out, paper_tap(rng, 0.8 * size, 1.1), landed, -pan_width * 0.9, gain * 0.7)
    return out, start


def highpass(data, cutoff, order=4, pad=0.1):
    """cutoff Hz より下を切る（2 × n でも 1 列でもよい）。
    FFT は頭と終わりが輪のようにつながっているので、前後に pad 秒の無音を足してから切り、もとの長さに戻す
    （足さないと、鳴りはじめの強い音のごく小さな「前ぶれ」が終わりに回りこみ、最後に小さな「ぷつ」が出る）。"""
    n = data.shape[-1]
    p = seconds(pad)
    padded = np.pad(data, [(0, 0)] * (data.ndim - 1) + [(p, p)])
    m = padded.shape[-1]
    f = np.fft.rfftfreq(m, 1 / SR)
    g = 1 / (1 + (cutoff / np.maximum(f, 1.0)) ** order)
    return np.fft.irfft(np.fft.rfft(padded, axis=-1) * g, m, axis=-1)[..., p:p + n]


def page_swish(n, speed, rng, bright=1.0):
    """めくれる紙がすべって空気を切る「さっ」：紙のやわらかい中ほど（700 Hz〜）と、こすれる明るいところ。
    低いところは入れない。速いほど大きく明るく。"""
    s = clamp01(speed)
    return (noise_band(n, 700, 2400 * bright, rng) * s ** 1.4 * 0.17
            + noise_band(n, 2000 * bright, 6500 * bright, rng) * s ** 2.0 * 0.085)


def paper_tap(rng, size=1.0, bright=1.0):
    """紙が寝る軽い「ぱさ」：短く明るい紙の音だけ（扉や板のような低い胴鳴りは入れない）。"""
    n = seconds(0.2)
    t = np.arange(n) / SR
    burst = noise_band(n, 800, 5500 * bright, rng) * env_ad(n, 0.0012, 0.014 * size)
    soft = noise_band(n, 550, 2000, rng) * env_ad(n, 0.002, 0.022 * size)
    grains = crackle(n, np.where(t < 0.025 * size, 900.0, 0.0), np.ones(n) * 0.22, rng, 2400, 9000)
    return burst + 0.45 * soft + grains


def cover_air(n, speed, rng):
    """表紙（紙の板）がひらくときの、やわらかい「ふわっ」：紙の風より少しだけ中ほどを厚く。低いところは入れない。"""
    s = clamp01(speed)
    return noise_band(n, 380, 1600, rng) * s ** 1.4 * 0.15 + page_swish(n, speed, rng, 0.9) * 0.8


def cover_pat(rng):
    """表紙が寝る軽い「ぱた」：短い紙の音に、ほんの少しの厚み（300 Hz〜、すぐに消える）だけ。板の低い胴鳴りは入れない。"""
    n = seconds(0.2)  # paper_tap と同じ長さ
    body = noise_band(n, 300, 1300, rng) * env_ad(n, 0.002, 0.03)
    return 0.5 * body + paper_tap(rng, 1.3, 0.95)


def dry_rustle(n, level, rng, bright=1.0, grain=0.004):
    """乾いた紙がこすれる「かさかさ」：明るいノイズを、ごく細かく不規則にとぎれさせる（なめらかな風にしない）。
    level：1 標本ごとの大きさ。"""
    scratch = noise_band(n, 1400 * bright, 7500 * bright, rng) * rough(n, grain, rng, 1.0) ** 2
    return scratch / (np.std(scratch) + 1e-12) * level


def dry_snap(rng, size=1.0, bright=1.0):
    """乾いた紙の短い「かさっ」：ごく短く明るく、響きのない紙の音（細かい粒が一度にはじける）。"""
    n = seconds(0.12)
    t = np.arange(n) / SR
    burst = noise_band(n, 1000, 7000 * bright, rng) * rough(n, 0.0025, rng, 1.0) * env_ad(n, 0.0006, 0.012 * size)
    grains = crackle(n, np.where(t < 0.03 * size, 1600.0, 0.0), np.ones(n) * 0.25, rng, 1800, 9500, (0.00005, 0.0002), 0.7)
    return burst + grains


def bell(n, freq, decay, rng, partials=((1.0, 1.0, 1.0), (2.0, 0.5, 0.3), (3.0, 0.3, 0.1), (4.17, 0.18, 0.05)), release=0.4):
    """澄んだ鈴（チェレスタのような、ほとんど倍音どおりの響き）。partials：(倍率, 減衰の倍率, 大きさ)。
    響きが n の終わりでぷつっと切れないよう、最後の release 秒でそっと消す。"""
    t = np.arange(n) / SR
    tone = sum(a * np.exp(-t / (decay * d)) * np.sin(2 * np.pi * freq * r * t + rng.uniform(0, 2 * np.pi))
               for r, d, a in partials)
    tone *= 1 - np.exp(-t / 0.0012)
    k = min(n, seconds(release))
    tone[-k:] *= np.cos(0.5 * np.pi * np.linspace(0, 1, k)) ** 2
    return tone


def page_turn(seed, size=1.0, bright=1.0, land_gain=1.0):
    """見開きをめくる（0 秒＝めくりはじめ。1.2 秒で右から左へ。いちばん速いのは 0.6 秒）。
    紙一枚の軽い音：めくりはじめの「ぺり」、すべる紙の「さっ」、しなる紙のぱりぱり、着地の短い「ぱさ」。
    扉や板のように聞こえないよう、低い胴鳴りは入れず、最後に 450 Hz より下を切る。"""
    rng = np.random.default_rng(seed)
    total = FLIP_BEFORE + FLIP_AFTER
    length = total + 0.55
    n = seconds(length)
    t = np.arange(n) / SR
    angle = 180 * ease_in_out(t / total)
    v = speed_of(angle)
    speed = clamp01(v / v.max())
    pan = 0.5 * np.cos(np.radians(angle))
    out = np.zeros((2, n))
    # めくりはじめ：紙の端が下の紙から離れる「ぺりっ」と、こすれる音（0〜0.45 秒）
    place(out, crackle(n, np.where(t < 0.09, 1400.0, 0.0), np.ones(n) * 0.2, rng, 2200, 9000), 0.0, 0.5)
    slide = noise_band(n, 2600, 9000, rng) * rough(n, 0.014, rng, 0.85) * (span(0.0, 0.08, t) * (1 - span(0.18, 0.5, t)))
    place(out, slide * 0.09 * bright, 0.0, 0.45)
    # すべる紙の「さっ」（いちばん速い 0.6 秒が最大）。紙がしなるはばたき（20〜30 回/秒のゆれ）をのせる
    flutter = 1 + 0.35 * np.sin(2 * np.pi * np.cumsum(19 + 9 * speed) / SR) * speed
    place(out, page_swish(n, speed, rng, bright) * flutter * 0.9 * size, 0.0, pan)
    # 紙がしなって鳴る「ぱりぱり」：かたまりで、とぎれとぎれに（速いほど多く大きく）
    place(out, crinkle(n, speed, rng, 1.1 * bright, level=0.13), 0.0, pan)
    # 着地：ほとんど寝たところで短く「ぱさ」、すぐあとにごく小さく落ちつく（めくる途中の音より目立たせない）
    landed = float(np.argmax(angle >= 173) / SR)
    place(out, paper_tap(rng, 1.0 * size, bright), landed, -0.42, 0.55 * land_gain)
    place(out, paper_tap(rng, 0.6 * size, bright * 1.1), landed + 0.07, -0.38, 0.18 * land_gain)
    return highpass(out, 450)


def sheet_rise(seed, target_pan, bright=1.0, land_gain=1.0):
    """学びのページが 1 枚、本のとじ目から立ちのぼる（0 秒＝紙が出る瞬間。動きは opening-page-rise と同じ）。
    乾いた紙の音：出はじめがいちばん速いので、はじかれる「かさっ」から始まり、舞いあがるあいだは細かくとぎれる
    「かさかさ」が細り、ほとんど止まったところ（動きの 9 割）で小さく「かさ」と落ちつく。
    なめらかな風（「ふわっ」）は湿って聞こえるので、ほんの少しだけ。左右は、とじ目（まんなか）から紙の行き先へ。"""
    rng = np.random.default_rng(seed)
    length = 1.0
    n = seconds(length)
    t = np.arange(n) / SR
    p = rise_ease(t / SHEET_RISE)
    v = speed_of(p * 180)
    speed = clamp01(v / max(v.max(), 1e-6))
    pan = target_pan * p
    out = np.zeros((2, n))
    # 紙が本から離れて、はじかれる「かさっ」
    place(out, dry_snap(rng, 1.3, bright), 0.0, 0.0, 0.85)
    # 舞いあがるあいだの「かさかさ」：細かくざらついたこすれが動いているあいだ続き、その上にかたまりで強まる（速いほど大きく多く）
    clump = clumps(n, 14 * speed + 2, rng, (0.008, 0.026)) * speed ** 0.9
    place(out, dry_rustle(n, 0.05 * speed ** 1.3 + clump * 0.14, rng, bright), 0.0, pan)
    place(out, crackle(n, 3500 * clump + 20 * speed, 0.2 * clump + 0.004 * speed, rng,
                       1500 * bright, 9000 * bright, (0.00005, 0.00025), 0.6), 0.0, pan)
    # 風はほんの少し
    place(out, page_air(n, speed, rng, 1.2 * bright) * 0.06, 0.0, pan)
    # ほとんど止まったところで小さく「かさ」
    settled = float(np.argmax(p >= 0.9) / SR)
    place(out, dry_snap(rng, 0.7, 1.1 * bright), settled, target_pan, 0.35 * land_gain)
    # 薄い紙なので、低いところ（重く・湿って聞こえる）は切る。紙はまだ少し動いているので、最後の 0.15 秒でそっと消す
    out = highpass(out, 600)
    k = seconds(0.15)
    out[:, -k:] *= np.cos(0.5 * np.pi * np.linspace(0, 1, k)) ** 2
    return out


def asset_appear(seed, note, pan):
    """資産の絵が 1 つ、ページにあらわれる（0 秒＝絵が出はじめる瞬間。動きは opening-asset-pop と同じ：
    0.55 倍から 0.9 秒でふくらみ、0.1 秒で 6 割ほど・0.17 秒でほぼ見え、0.5 秒でいちばん大きくなって 1 倍に落ちつく）。
    やわらかな「ぽわん」（下から上へすべる丸い音）、前打ちつきの澄んだ鈴ひとつ（note の高さ）、
    絵のまわりに小さなきらめき、水彩がにじむ明るい「しゃら」。"""
    rng = np.random.default_rng(seed)
    n = seconds(2.4)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    # ぽわん：絵がふくらみながら出てくる（0.06 秒で高さが上がりきる）
    f0 = note / 2
    glide = f0 * (0.7 + 0.3 * span(0.0, 0.06, t) ** 0.6)
    phase = 2 * np.pi * np.cumsum(glide) / SR
    pop = (np.sin(phase) + 0.25 * np.sin(2 * phase)) * env_ad(n, 0.004, 0.085)
    place(out, pop, 0.0, pan * 0.6, 0.5)
    # 鈴：4 度下の前打ちを小さく、本音を 0.07 秒に（絵がふくらみながら半分ほど見えてきたころ。音が少し先に立つほうが、
    # 絵があらわれた音に聞こえる）。響きは 2.2 秒の終わりでそっと消す（n の中に収まるように）
    m = seconds(2.2)
    place(out, bell(m, note * 0.75, 0.22, rng), 0.0, pan * 0.8, 0.26)
    place(out, bell(m, note, 0.75, rng), 0.07, pan, 0.8)
    # きらめき：ガラスの小さな粒（はっきりした高さにしない）。絵がふくらむあいだ（〜0.7 秒）に散らす
    times = np.sort(0.11 + 0.6 * rng.random(8) ** 1.3)
    for when in times:
        k = seconds(0.35)
        tt = np.arange(k) / SR
        f = rng.uniform(3200, 7200)
        grain = sum(a * np.exp(-tt / d) * np.sin(2 * np.pi * f * r * tt + rng.uniform(0, 2 * np.pi))
                    for r, d, a in ((1.0, rng.uniform(0.05, 0.12), 1.0), (2.76, 0.035, 0.4)))
        grain *= 1 - np.exp(-tt / 0.0012)
        place(out, grain, when, float(np.clip(pan + rng.uniform(-0.25, 0.25), -1, 1)), 0.2 * (1 - 0.6 * (when - 0.11) / 0.6))
    # 水彩がにじむ「しゃら」：ごく小さく明るい空気
    swell = noise_band(n, 3000, 11000, rng) * span(0.02, 0.18, t) ** 2 * np.exp(-np.maximum(t - 0.18, 0) / 0.35) * 0.03
    place(out, swell, 0.0, pan)
    # 残りの小さな響きも、n の終わりで切れないように最後の 0.2 秒でそっと消す
    k = seconds(0.2)
    out[:, -k:] *= np.cos(0.5 * np.pi * np.linspace(0, 1, k)) ** 2
    return highpass(out, 250)


def cover_open(seed, reduced=False):
    """表紙がひらく（0 秒＝物語の OPEN_UNLOCK）。reduced：「動きを減らす」（表紙はフェード、ページはめくれない）。"""
    rng = np.random.default_rng(seed)
    length = 3.4 if not reduced else 1.7
    n = seconds(length)
    out = np.zeros((2, n))
    z = OPEN_UNLOCK
    # 封がとける
    place(out, clasp(rng), 0.0, 0.12, 0.42)
    out[:, : seconds(0.9)] += shimmer(rng)[:, : min(n, seconds(0.9))] * 0.55
    if reduced:
        # 表紙がフェードで消えるあいだ（6.0〜6.65）：やわらかい風と、表紙の重さが抜けるかすかな「ふっ」
        m = seconds(1.2)
        tt = np.arange(m) / SR
        swell = np.sin(np.pi * clamp01((tt - 0.1) / 0.9)) ** 2
        place(out, cover_air(m, swell * 0.7, rng) * 0.9, OPEN_AJAR[0] - z, np.linspace(0.35, -0.35, m))
        place(out, pop_air(rng), OPEN_AJAR[0] - z, 0.2, 0.3)
        place(out, paper_tap(rng, 1.1, 0.9), 0.95, -0.2, 0.25)
        return highpass(out, 300)
    # 表紙が少し浮く「ふっ」と、紙がこすれる小さな「すっ」（扉のような板のきしみは入れない）
    place(out, pop_air(rng), OPEN_AJAR[0] - z, 0.3, 0.4)
    m = seconds(0.3)
    tm = np.arange(m) / SR
    rub = noise_band(m, 1800, 7000, rng) * rough(m, 0.012, rng, 0.8) * np.sin(np.pi * clamp01(tm / 0.3)) ** 2
    place(out, rub * 0.05, OPEN_AJAR[0] - z + 0.02, 0.1)
    # 表紙が大きくひらいて左へ倒れる風（真上をすぎて、倒れていくところがいちばん速い）
    tt = z + np.arange(n) / SR
    angle = cover_angle(tt)
    v = np.abs(speed_of(angle))
    v[tt < OPEN_AJAR[0]] = 0
    v[tt > OPEN_SETTLE[0]] *= 0.25
    speed = clamp01(v / v.max())
    near = 0.65 + 0.35 * np.sin(np.radians(angle))  # 立っているときは、板が耳（カメラ）に近い
    pan = 0.55 * np.cos(np.radians(angle))
    whoosh = cover_air(n, speed, rng) * near * 0.9
    place(out, whoosh, 0.0, pan)
    # 着地の軽い「ぱた」（左へ）と、ごく小さなはずみ（0.22 秒後）
    land = OPEN_SETTLE[0] - z
    place(out, cover_pat(rng), land, -0.45, 0.9)
    place(out, paper_tap(rng, 0.7, 1.0), land + 0.22, -0.45, 0.2)
    # ページがぱらぱらとめくれる（6 枚。少しずつ大きさと明るさを変える）
    for i, (start, duration) in enumerate(zip(RIFFLE_STARTS, RIFFLE_DURATIONS)):
        sig, at = leaf(rng, start, duration, gain=0.62 + 0.08 * (i % 3), size=1.0 + 0.1 * (i == len(RIFFLE_STARTS) - 1))
        a = seconds(at - z)
        e = min(n, a + sig.shape[1])
        out[:, a:e] += sig[:, : e - a]
    return highpass(out, 300)


# ---------------------------------------------------------------- 仕上げと書き出し

def momentary_max(data):
    """400 ミリ秒ごと（10 ミリ秒おき）のラウドネスの最大（LUFS）。"""
    _, z = block_power(data, window=0.4, hop=0.01)
    return float(to_lufs(z.max()))


def finish(data, loudness, tail=0.3, room=0.16):
    """部屋の響きを少しつけ、ラウドネスの最大を loudness にそろえ、トゥルーピークを抑え、終わりをそっと消す。"""
    pad = np.concatenate([data, np.zeros((2, seconds(0.6)))], axis=1)
    wet = reverb(pad, IR_ROOM, wet=room, dry=1.0)[:, : pad.shape[1]]
    for _ in range(4):
        wet *= 10 ** ((loudness - momentary_max(wet)) / 20)
        wet = limit(wet, TP_CEILING)
        if abs(momentary_max(wet) - loudness) < 0.05:
            break
    k = seconds(tail)
    wet[:, -k:] *= np.cos(0.5 * np.pi * np.linspace(0, 1, k)) ** 2
    return wet


SEGMENTS = [
    ('open', lambda: finish(cover_open(7100), OPEN_LOUDNESS)),
    ('open-reduced', lambda: finish(cover_open(7200, reduced=True), REDUCED_LOUDNESS)),
    # 部屋の響きは小さく（響きの低いところで重くならないように）
    ('turn0', lambda: finish(page_turn(7300, size=1.0, bright=1.0), TURN_LOUDNESS, room=0.05)),
    ('turn1', lambda: finish(page_turn(7400, size=1.06, bright=0.95, land_gain=1.1), TURN_LOUDNESS, room=0.05)),
    ('turn2', lambda: finish(page_turn(7500, size=0.94, bright=1.06, land_gain=0.9), TURN_LOUDNESS, room=0.05)),
    # 学びのページの行き先（LEARNING_PAGE_PLACES の x＝25・50・67%）にあわせて、左・まんなか・少し右へ
    # 乾いた紙の音なので、部屋の響きはつけない
    ('sheet0', lambda: finish(sheet_rise(7600, -0.45, 1.0), SHEET_LOUDNESS, tail=0.12, room=0.0)),
    ('sheet1', lambda: finish(sheet_rise(7700, 0.0, 1.06, 0.9), SHEET_LOUDNESS, tail=0.12, room=0.0)),
    ('sheet2', lambda: finish(sheet_rise(7800, 0.3, 0.95, 1.1), SHEET_LOUDNESS, tail=0.12, room=0.0)),
    # 資産の絵の位置（FOUR_ASSET_PLACES の x＝28・30・69・71%）にあわせて左・左・右・右へ。
    # 鈴の高さは ド・レ・ファ・ラ（C6・D6・F6・A6）と上がっていく
    ('asset0', lambda: finish(asset_appear(8100, 1046.50, -0.36), ASSET_LOUDNESS, tail=0.35)),
    ('asset1', lambda: finish(asset_appear(8200, 1174.66, -0.33), ASSET_LOUDNESS, tail=0.35)),
    ('asset2', lambda: finish(asset_appear(8300, 1396.91, 0.33), ASSET_LOUDNESS, tail=0.35)),
    ('asset3', lambda: finish(asset_appear(8400, 1760.00, 0.36), ASSET_LOUDNESS, tail=0.35)),
]
GAP = 0.4    # 音と音のあいだの無音（mp3 の頭の遅れ・前後のにじみがとなりにかからないように）


def write_mp3(path, data):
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
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-codec:a', 'libmp3lame', '-b:a', BITRATE, path],
                   check=True)
    os.unlink(tmp)


def main():
    parts, table, at = [], [], GAP
    for name, make in SEGMENTS:
        sig = make()
        table.append((name, at, sig.shape[1] / SR, momentary_max(sig), 20 * np.log10(oversampled_peak(sig).max())))
        parts.append(np.zeros((2, seconds(at) - sum(p.shape[1] for p in parts))))
        parts.append(sig)
        at = round(at + sig.shape[1] / SR + GAP, 2)
    parts.append(np.zeros((2, seconds(GAP))))
    data = np.concatenate(parts, axis=1)
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, NAME)
    write_mp3(path, data)
    back = decoded(path)
    print(f'{NAME}: {data.shape[1] / SR:.2f}s, {os.path.getsize(path) / 1024:.0f} KB, '
          f'decoded true peak {20 * np.log10(oversampled_peak(back).max()):.2f} dBTP')
    print('  OPENING_EFFECTS（opening-audio.ts）に写す値： [頭の秒, 長さ]')
    for name, start, length, lufs, peak in table:
        seg = back[:, seconds(start): seconds(start + length)]
        print(f"    '{name}': [{start:.2f}, {length:.2f}],   // momentary max {lufs:.1f} LUFS（mp3 {momentary_max(seg):.1f}）, "
              f'peak {peak:.1f} dBTP')


if __name__ == '__main__':
    main()
