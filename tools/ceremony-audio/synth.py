"""孵化・進化の演出用の音を、外部の素材を使わずに合成するための小さな道具。

numpy だけで、パッド（合唱風）、ベル、ハープ、低音、ノイズの上昇音、衝撃音、残響を作る。
"""
import numpy as np

SR = 44100
TAU = 2 * np.pi

_NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6,
         'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def hz(name):
    """'D4' のような音名を周波数に。"""
    pitch, octave = name[:-1], int(name[-1])
    midi = 12 * (octave + 1) + _NOTE[pitch]
    return 440.0 * 2 ** ((midi - 69) / 12)


def seconds(n):
    return int(round(n * SR))


class Bus:
    """ステレオの書き込み先。"""

    def __init__(self, duration):
        self.n = seconds(duration)
        self.data = np.zeros((2, self.n))

    def add(self, sig, at, gain=1.0, pan=0.0):
        start = seconds(at)
        if start >= self.n:
            return
        if start < 0:
            sig = sig[-start:]
            start = 0
        end = min(self.n, start + len(sig))
        part = sig[: end - start] * gain
        angle = (pan + 1) * np.pi / 4
        self.data[0, start:end] += part * np.cos(angle)
        self.data[1, start:end] += part * np.sin(angle)

    def mix(self, other, gain=1.0):
        n = min(self.n, other.n)
        self.data[:, :n] += other.data[:, :n] * gain


def envelope(n, attack, sustain_end, release, curve=5.0):
    t = np.arange(n) / SR
    env = np.ones(n)
    if attack > 0:
        rise = t < attack
        env[rise] = np.sin(0.5 * np.pi * t[rise] / attack) ** 2
    fall = t >= sustain_end
    level = np.sin(0.5 * np.pi * min(1.0, sustain_end / attack)) ** 2 if attack > 0 else 1.0
    env[fall] = level * np.exp(-(t[fall] - sustain_end) * curve / max(release, 1e-3))
    return env


def _formant(freqs, formants):
    if not formants:
        return np.ones_like(freqs)
    weight = np.full_like(freqs, 0.12)
    for center, amount in formants:
        weight += amount * np.exp(-0.5 * (np.log2(np.maximum(freqs, 1) / center) / 0.28) ** 2)
    return weight


VOWEL_A = [(780, 1.0), (1180, 0.55), (2800, 0.18)]
VOWEL_O = [(480, 1.0), (820, 0.6), (2600, 0.1)]


def pad(freq, dur, attack=1.2, release=2.6, harmonics=22, tilt=1.15, voices=3, detune=7.0,
        formants=None, vibrato=0.0, seed=0, ceiling=8500, lfo=0.13):
    """ゆっくり立ち上がる、合唱・弦のような持続音。"""
    rng = np.random.default_rng(seed)
    n = seconds(dur + release)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for v in range(voices):
        cents = (v - (voices - 1) / 2) * detune
        f = freq * 2 ** (cents / 1200)
        if vibrato:
            depth = vibrato * np.clip((t - 0.5) / 1.2, 0, 1)
            inst = f * (1 + depth * np.sin(TAU * rng.uniform(4.6, 5.6) * t + rng.uniform(0, TAU)))
            base = TAU * np.cumsum(inst) / SR
        else:
            base = TAU * f * t
        hs = np.arange(1, harmonics + 1)
        hs = hs[f * hs < ceiling]
        weights = (1 / hs ** tilt) * _formant(f * hs, formants)
        for h, w in zip(hs, weights):
            out += w * np.sin(h * base + rng.uniform(0, TAU))
    out *= 1 + 0.07 * np.sin(TAU * lfo * t + rng.uniform(0, TAU))
    out *= envelope(n, attack, dur, release, curve=4.0)
    peak = np.max(np.abs(out)) or 1
    return out / peak


def bell(freq, dur=2.4, partials=None, attack=0.0025, seed=0):
    """オルゴール・チェレスタのような澄んだ音。"""
    rng = np.random.default_rng(seed)
    partials = partials or [(1, 1.0, 1.0), (2.0, 0.32, 0.55), (3.0, 0.14, 0.35), (4.16, 0.08, 0.22),
                            (5.43, 0.05, 0.15), (6.79, 0.03, 0.1)]
    n = seconds(dur)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for ratio, amp, decay in partials:
        f = freq * ratio
        if f > SR / 2.2:
            continue
        out += amp * np.sin(TAU * f * t + rng.uniform(0, TAU)) * np.exp(-t / (dur * decay * 0.32))
        out += amp * 0.35 * np.sin(TAU * f * 1.0018 * t + rng.uniform(0, TAU)) * np.exp(-t / (dur * decay * 0.3))
    att = np.minimum(1, t / attack)
    return out * att / (np.max(np.abs(out)) or 1)


GLASS = [(1, 1.0, 1.0), (2.76, 0.5, 0.55), (5.40, 0.26, 0.32), (8.93, 0.12, 0.2)]


def glass(freq, dur=1.4, seed=0):
    return bell(freq, dur, GLASS, attack=0.0015, seed=seed)


def harp(freq, dur=2.2, seed=0, brightness=1.6):
    """はじいた弦の音（ハープ）。"""
    rng = np.random.default_rng(seed)
    n = seconds(dur)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for h in range(1, 14):
        f = freq * h * (1 + 0.0004 * h * h)
        if f > SR / 2.2:
            break
        amp = 1 / h ** brightness
        decay = dur * 0.36 / (1 + 0.45 * (h - 1))
        out += amp * np.sin(TAU * f * t + rng.uniform(0, TAU)) * np.exp(-t / decay)
    pluck = rng.standard_normal(seconds(0.006)) * np.linspace(1, 0, seconds(0.006)) * 0.15
    out[: len(pluck)] += pluck
    att = np.minimum(1, t / 0.003)
    return out * att / (np.max(np.abs(out)) or 1)


def sub(freq, dur, attack=1.2, release=2.0):
    n = seconds(dur + release)
    t = np.arange(n) / SR
    sig = np.sin(TAU * freq * t) + 0.18 * np.sin(TAU * freq * 2 * t)
    return sig * envelope(n, attack, dur, release, curve=4.0) / 1.18


def _band(freqs, center, width_oct):
    return np.exp(-0.5 * (np.log2(np.maximum(freqs, 1) / center) / width_oct) ** 2)


def sweep_noise(dur, f0, f1, width_oct=0.7, seed=0, curve=1.0):
    """帯域が f0 から f1 へ動いていくノイズ（上昇音・風の音）。"""
    rng = np.random.default_rng(seed)
    n = seconds(dur)
    win, hop = 2048, 512
    x = rng.standard_normal(n + win)
    window = np.hanning(win)
    freqs = np.fft.rfftfreq(win, 1 / SR)
    out = np.zeros(n + win)
    for start in range(0, n, hop):
        frac = (start / n) ** curve
        center = f0 * (f1 / f0) ** frac
        spec = np.fft.rfft(x[start:start + win] * window)
        out[start:start + win] += np.fft.irfft(spec * _band(freqs, center, width_oct), win) * window
    out = out[:n]
    return out / (np.max(np.abs(out)) or 1)


def filtered_noise(dur, low=None, high=None, seed=0):
    rng = np.random.default_rng(seed)
    n = seconds(dur)
    spec = np.fft.rfft(rng.standard_normal(n))
    freqs = np.fft.rfftfreq(n, 1 / SR)
    gain = np.ones_like(freqs)
    if low:
        gain *= 1 / (1 + (low / np.maximum(freqs, 1)) ** 4)
    if high:
        gain *= 1 / (1 + (freqs / high) ** 4)
    out = np.fft.irfft(spec * gain, n)
    return out / (np.max(np.abs(out)) or 1)


def impact(dur=1.6, f0=82, f1=34, seed=0):
    """光がはじける瞬間の、低く柔らかい衝撃。"""
    n = seconds(dur)
    t = np.arange(n) / SR
    freq = f1 + (f0 - f1) * np.exp(-t * 5)
    phase = TAU * np.cumsum(freq) / SR
    body = (np.sin(phase) + 0.25 * np.sin(2 * phase)) * np.exp(-t * 2.4)
    air = filtered_noise(dur, high=2200, seed=seed) * np.exp(-t * 9) * 0.5
    click = np.zeros(n)
    click[: seconds(0.004)] = np.linspace(1, 0, seconds(0.004))
    out = body + air + click * 0.3
    att = np.minimum(1, t / 0.004)
    return out * att / (np.max(np.abs(out)) or 1)


def make_ir(length=3.4, decay=2.6, seed=7, brightness=6500, predelay=0.022):
    """残響の手がかり（インパルス応答）。左右で別のノイズにして広がりを出す。"""
    rng = np.random.default_rng(seed)
    n = seconds(length)
    t = np.arange(n) / SR
    ir = np.zeros((2, n))
    freqs = np.fft.rfftfreq(n, 1 / SR)
    for ch in range(2):
        noise = rng.standard_normal(n) * np.exp(-t * 6.9 / decay)
        spec = np.fft.rfft(noise)
        # 時間とともに高音が早く消えるよう、明るい成分と暗い成分を重ねる
        bright = np.fft.irfft(spec / (1 + (freqs / brightness) ** 2), n) * np.exp(-t * 3)
        dark = np.fft.irfft(spec / (1 + (freqs / (brightness * 0.35)) ** 2), n)
        ir[ch] = 0.55 * bright + dark
    pre = seconds(predelay)
    ir = np.concatenate([np.zeros((2, pre)), ir], axis=1)
    for delay, gain in [(0.011, 0.5), (0.019, 0.38), (0.029, 0.3), (0.041, 0.22)]:
        d = seconds(delay)
        ir[0, d] += gain
        ir[1, d + seconds(0.003)] += gain * 0.9
    ir /= np.sqrt(np.sum(ir ** 2) / 2)
    return ir


def reverb(bus_data, ir, wet=0.35, dry=1.0):
    n = bus_data.shape[1]
    size = 1 << int(np.ceil(np.log2(n + ir.shape[1])))
    out = np.zeros_like(bus_data)
    for ch in range(2):
        spec = np.fft.rfft(bus_data[ch], size) * np.fft.rfft(ir[ch], size)
        out[ch] = np.fft.irfft(spec, size)[:n]
    return dry * bus_data + wet * out


def fold_loop(data, loop_len):
    """ループの長さを超えてはみ出した余韻を頭に重ね、つなぎ目のないループにする。"""
    n = seconds(loop_len)
    out = data[:, :n].copy()
    rest = data[:, n:]
    while rest.shape[1] > 0:
        m = min(n, rest.shape[1])
        out[:, :m] += rest[:, :m]
        rest = rest[:, m:]
    return out


def soft_limit(data, ceiling=0.89):
    peak = np.max(np.abs(data)) or 1
    data = data / peak * 1.05
    return np.tanh(data * 1.1) / np.tanh(1.1 * 1.05) * ceiling


def fade(data, fade_in=0.0, fade_out=0.0):
    n = data.shape[-1]
    if fade_in:
        k = seconds(fade_in)
        data[..., :k] *= np.sin(0.5 * np.pi * np.linspace(0, 1, k)) ** 2
    if fade_out:
        k = seconds(fade_out)
        data[..., n - k:] *= np.cos(0.5 * np.pi * np.linspace(0, 1, k)) ** 2
    return data
