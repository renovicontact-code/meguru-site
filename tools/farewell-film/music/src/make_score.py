"""Renders the whole film score: python3 src/make_score.py  ->  score.wav, stems/*.wav, stems/effects-parts/*.wav, note-times.csv  (15.0 s, 48 kHz, 24 bit)
Everything is a plain sum of recordings, hall and air: no compressor, no limiter, so the stems add up to the score exactly."""
import os, sys, csv, json, time; import numpy as np
from dsp import *; import instruments as I, notes as K, effects as E
HERE = I.HERE; N = 15 * SR; T = np.arange(N) / SR; TARGET = -18.0
def add(bus, y, t): i = int(round(t * SR)); L = min(len(y), N - i); bus[i:i + L] += y[:L]
def gated(x):
    """integrated loudness, BS.1770-4 gating"""
    k = (kfilter(x) ** 2).sum(1); c = np.concatenate([[0], np.cumsum(k)]); w, h = int(.4 * SR), int(.1 * SR); i = np.arange(0, len(x) - w + 1, h); p = (c[i + w] - c[i]) / w; l = -0.691 + 10 * np.log10(p + 1e-20); a = p[l > -70]; r = -0.691 + 10 * np.log10(a.mean()) - 10; return -0.691 + 10 * np.log10(p[l > max(r, -70)].mean())
def true_peak(x):
    m = 0.0
    for e in range(2):
        for s in range(0, len(x), 40000): q = np.pad(x[max(0, s - 200):s + 40200, e], 200); X = np.fft.rfft(q); m = max(m, np.abs(np.fft.irfft(np.pad(X, (0, len(q) * 4 // 2 + 1 - len(X))), len(q) * 4) * 4).max())
    return db(m)
def play():
    g = np.random.default_rng(20261231); rows = []; human = lambda lock, s=.0045: 0.0 if lock else float(np.clip(g.normal(0, s), -.012, .012))
    P, pw, H, hw, B, bw = np.zeros((N, 2)), np.zeros(N), np.zeros((N, 2)), np.zeros(N), np.zeros((N, 2)), np.zeros(N)
    for t, n, src, lv, soft, p, send, rel, lock in K.PIANO:
        hand = 0 if lock else human(lock) - (.007 if midi(n) < 50 else 0); y = I.piano(n, src, lv, 9.0, soft, K.ALPHA.get((t, n), .35), body=.6 if midi(n) < 57 else 0, release=rel, sing=K.SING.get((t, n), 0)); add(P, pan(y, p), t + hand); add(pw, y * lin(send), t + hand); rows.append([t + hand, 'piano', n, lv, p, lock])
    for t, n, lv, p, send, lock in K.HARP: d = human(lock, .003); y = I.harp(n, lv); add(H, pan(y, p), t + d); add(hw, y * lin(send), t + d); rows.append([t + d, 'harp', n, lv, p, lock])
    for t, n, lv, p, send, lock in K.BELL: y = I.chime(n, lv); add(B, pan(y, p), t); add(bw, y * lin(send), t); rows.append([t, 'high bell', n, lv, p, lock])
    S = np.zeros((N, 2))
    for k, sec, notes, pos, name in (('vn1', 'vn', K.VN1, -.32, 'violins 1'), ('vn2', 'vn', K.VN2, -.14, 'violins 2'), ('va', 'va', K.VA, .12, 'violas'), ('vc1', 'vc', K.VC1, .26, 'cellos 1'), ('vc2', 'vc', K.VC2, .30, 'cellos 2'), ('cb', 'cb', K.CB, .16, 'double bass')):
        S += I.section(sec, notes, K.DYN[k], N, pos=pos); rows += [[a, name, n, float(curve(np.array([(a + min(b, a + .6)) / 2]), K.DYN[k])[0]), pos, ''] for a, b, n, *_ in notes]
    P += wet(pw, hall((6.2, 4.2, 1.3), 169)); H += wet(hw, hall((3.4, 3.6, 1.3), 13)); B += wet(bw, hall((9.0, 2.0, 3.5), 14, tail_db=3)); S += wet(S, hall((4.6, 5.0, 1.2), 12)) * lin(-7)
    return P, S, H, B, rows
def master(P, S, H, B, fx):
    F = sum(fx.values()); fade = ((1 - ramp(T, 14.25, 14.98)) * ramp(T, 0, .30))[:, None]; stems = dict(piano=P * fade, strings_harp=(S + H + B) * fade, effects=F * fade)
    g = lin(TARGET - gated(sum(stems.values()))); parts = {n: fx[k] * fade * g for k, n in (('wind', 'wind'), ('wings', 'wings'), ('grass', 'grass'), ('over', 'overhead'), ('feather', 'feather'))}; return {k: v * g for k, v in stems.items()}, float(db(g)), parts
if __name__ == '__main__':
    t0 = time.time(); P, S, H, B, rows = play(); fx = E.render(); stems, g, parts = master(P, S, H, B, fx); score = sum(stems.values()); os.makedirs(HERE + '/stems/effects-parts', exist_ok=True)
    write24(HERE + '/score.wav', score)
    for k, v in stems.items(): write24(f'{HERE}/stems/{k}.wav', v)
    for k, v in parts.items(): write24(f'{HERE}/stems/effects-parts/{k}.wav', v)
    np.savez(I.WORK + 'mix.npz', P=(P * lin(g)).astype(np.float32), H=(H * lin(g)).astype(np.float32), B=(B * lin(g)).astype(np.float32), ST=(S * lin(g)).astype(np.float32), FX=stems['effects'].astype(np.float32)); np.savez(I.WORK + 'fx.npz', **{k: (v * lin(g)).astype(np.float32) for k, v in fx.items()})
    beats = [[t, 'wing', n, None, p, n] for t, n, p in ((.35, 'soft beat 1', 0), (1.45, 'soft beat 2', 0), (2.55, 'soft beat 3', 0), (3.90, 'strong beat 1', 0), (4.65, 'strong beat 2', 0), (5.75, 'far beat 1', -.38), (6.75, 'far beat 2', -.41), (7.60, 'far beat 3', -.27))] + [[5.58, 'great wings', 'loudest moment overhead', None, 0, 'passes overhead 5.4-5.9'], [13.20, 'feather', 'touches the grass', None, .05, 'landing']]
    rows = sorted(rows + beats, key=lambda r: (r[0], r[1]))
    with open(HERE + '/note-times.csv', 'w', newline='') as f:
        w = csv.writer(f); w.writerow(['time_s', 'frame_30fps', 'instrument', 'note', 'midi', 'loudness_LUFS_dry', 'pan', 'locked_to'])
        for t, i, n, lv, p, lock in rows: w.writerow([f'{t:.4f}', f'{t * 30:.2f}', i, n, midi(n) if n[-1].isdigit() and n[0] in 'ABCDEFG' and len(n) < 4 else '', '' if lv is None else f'{lv + g:.1f}', f'{p:+.2f}', lock])
    json.dump({k: sorted(v) for k, v in I.USED.items()}, open(I.WORK + 'used.json', 'w'), indent=1)
    print(f'gain {g:+.2f} dB, integrated {gated(score):.2f} LUFS, true peak {true_peak(score):.2f} dBTP, {len(score)} samples, {time.time() - t0:.0f} s')
