"""python3 encode.py mp4|webm|master|poster|sheet KIND     python3 encode.py mp3     python3 encode.py check
   everything from the lossless segments cut/seg/KIND-000.mkv ... KIND-400.mkv and music/score.wav (5 dB quieter, nothing added) into cut/out/"""
import sys, os, subprocess, json, math; sys.dont_write_bytecode = True
import numpy as np
F = __import__('os').environ['FILM'] + '/'; C = F + 'cut/'; OUT = os.environ.get('OUTDIR', C + 'out/'); WAV = F + 'music/score.wav'; SIZE = dict(wide=(1920, 1080), tall=(1080, 2160)); N = 450
LOW = ['nice', '-n', '12', 'ffmpeg', '-hide_banner', '-v', 'error', '-y']; TAGS = ['-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709']; QUIET = ['-af', 'volume=-5dB']
VIDEO = dict(webm=4050)                    # kbit/s of the picture (limits: 8 MB for the webm, 10 MB for the mp4, whose rates are in PARTS)
KEY = ['-g', '150', '-force_key_frames', 'expr:eq(n,186)']      # a fresh picture just where the camera comes to rest under the open sky; the next ones fall into the camera's way down

def feed(kind, a=0, b=N):
    """raw frames a..b-1 from the segments, one after the other, on a pipe: no time stamps, so no frame can be doubled or lost"""
    s = [C + 'seg/%s-%03d.mkv' % (kind, q) for q in range(a // 50 * 50, b, 50)]; assert all(map(os.path.exists, s)), 'segments missing'; one = SIZE[kind][0] * SIZE[kind][1] * 3 // 2
    cut = '' if (a, b) == (0, N) else ' | tail -c +%d | head -c %d' % (a % 50 * one + 1, (b - a) * one)
    return subprocess.Popen(['sh', '-c', 'for f in "$@"; do nice -n 12 ffmpeg -v %s -threads 1 -i "$f" -f rawvideo -pix_fmt yuv420p - || exit 1; done%s' % ('quiet' if cut else 'error', cut), 'x'] + s, stdout=subprocess.PIPE)
def frames(path): return int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', path], stdout=subprocess.PIPE).stdout.split()[0].strip(b','))
def encode(kind, args, a=0, b=N):
    W, H = SIZE[kind]; p = feed(kind, a, b); r = subprocess.run(LOW + ['-f', 'rawvideo', '-s', '%dx%d' % (W, H), '-r', '30', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-pix_fmt', 'yuv420p', '-i', '-'] + args, stdin=p.stdout); p.stdout.close(); p.wait(); assert r.returncode == 0 and p.returncode == 0, (r.returncode, p.returncode)
# H.264 in three parts, each with the settings its picture needs, joined without encoding again (every part begins with a key frame while the picture moves fast).
#   aq = how strongly the bits go to the calm areas: high keeps the sky free of blocks, low keeps the outlines of the wings and of the feather smooth.  no-mbtree for the same reason: moving outlines get their share
#          first, end, aq, deblock, kbit/s
PARTS = dict(wide=[(0, 150, .4, '0:0', 6300), (150, 336, 1.3, '1:1', 5300), (336, 450, .4, '0:0', 3200)], tall=[(0, 150, 1.0, '0:0', 6300), (150, 336, 1.3, '1:1', 5300), (336, 450, .8, '0:0', 3200)])
def part(kind, i):
    a, b, aq, db, rate = PARTS[kind][i]; o = C + 'tmp/part-%s-%d.mp4' % (kind, i); log = C + 'tmp/x264-%s-%d' % (kind, i)
    v = ['-c:v', 'libx264', '-preset', 'veryslow', '-profile:v', 'high', '-level:v', '4.0' if kind == 'wide' else '5.0', '-refs', '4', '-bf', '3', '-b_qfactor', '1.0', '-b:v', '%dk' % rate, '-maxrate', '12000k', '-bufsize', '14000k', '-g', '300', '-force_key_frames', 'expr:eq(n,%d)' % (186 - a), '-aq-mode', '3', '-aq-strength', str(aq), '-psy-rd', '0.3:0.0', '-deblock', db, '-x264-params', 'stitchable=1:no-mbtree=1:no-fast-pskip=1:no-dct-decimate=1', '-threads', '2', '-passlogfile', log] + TAGS
    if not os.path.exists(log + '-0.log'): encode(kind, v + ['-pass', '1', '-an', '-f', 'null', '-'], a, b)
    encode(kind, v + ['-pass', '2', '-an', o], a, b); assert frames(o) == b - a, frames(o); print('part', kind, i, a, b, os.path.getsize(o), '= %d kbit/s' % (os.path.getsize(o) * 8 * 30 / (b - a) / 1000), flush=True)
def mp4(kind, *only):
    """all three parts (or only those given by number, the others are taken from the last time), then the join and the sound"""
    for i in only or range(3): part(kind, i)
    o = OUT + 'farewell-%s.mp4' % kind; P = [C + 'tmp/part-%s-%d.mp4' % (kind, i) for i in range(3)]; h = {subprocess.run(['ffmpeg', '-v', 'error', '-i', q, '-c', 'copy', '-bsf:v', 'h264_mp4toannexb', '-frames:v', '1', '-f', 'h264', '-'], stdout=subprocess.PIPE, check=True).stdout[:46] for q in P}; assert len(h) == 1, 'the parts have different headers'
    open(C + 'tmp/parts-%s.txt' % kind, 'w').write(''.join("file '%s'\n" % q for q in P))
    subprocess.run(LOW + ['-f', 'concat', '-safe', '0', '-i', C + 'tmp/parts-%s.txt' % kind, '-i', WAV, '-map', '0:v', '-map', '1:a', '-c:v', 'copy'] + QUIET + ['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-metadata:s:v:0', 'handler_name=', '-fflags', '+bitexact', o], check=True); assert frames(o) == N, frames(o); print(o, os.path.getsize(o), flush=True)
def webm(kind, rate=None):
    o = OUT + 'farewell-%s.webm' % kind; log = C + 'tmp/vp9-' + kind; rate = rate or VIDEO['webm']
    v = ['-c:v', 'libvpx-vp9', '-b:v', '%dk' % rate, '-minrate', '2800k', '-maxrate', '8000k', '-bufsize', '10000k', '-qcomp', '0.35', *KEY, '-auto-alt-ref', '6', '-lag-in-frames', '25', '-arnr-maxframes', '7', '-arnr-strength', '1', '-tune-content', 'film', '-tile-columns', '1', '-row-mt', '1', '-threads', '2', '-passlogfile', log] + TAGS
    encode(kind, v + ['-deadline', 'good', '-cpu-used', '3', '-pass', '1', '-an', '-f', 'null', '-']); encode(kind, ['-i', WAV] + v + ['-deadline', 'good', '-cpu-used', '1', '-pass', '2', '-map', '0:v', '-map', '1:a'] + QUIET + ['-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on', '-fflags', '+bitexact', o]); print(o, os.path.getsize(o))
def master(kind):
    o = OUT + 'master-%s.mp4' % kind; encode(kind, ['-i', WAV, '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-profile:v', 'high', '-g', '30', '-threads', '1'] + TAGS + ['-map', '0:v', '-map', '1:a'] + QUIET + ['-c:a', 'alac', '-movflags', '+faststart', '-fflags', '+bitexact', o]); print(o, os.path.getsize(o))
def pcm(path, extra=()): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, *extra, '-f', 'f32le', '-ar', '48000', '-ac', '2', '-'], stdout=subprocess.PIPE, check=True).stdout, np.float32).reshape(-1, 2).astype(np.float64)
def offset(a, ref, reach=4800):
    """by how many samples is a later than ref"""
    a, ref = a.mean(1), ref.mean(1); n = min(len(a), len(ref)); L = 1 << (int(math.log2(n)) + 2); x = np.fft.irfft(np.fft.rfft(a[:n], L) * np.conj(np.fft.rfft(ref[:n], L)), L); k = np.concatenate([x[-reach:], x[:reach]]); return int(k.argmax()) - reach
def mp3():
    """no Xing/LAME header (players treat it differently); instead the encoder's delay is cut from the start of the sound, so sample n of the decoded file is sample n of the score. 625 frames of 24 ms = 15.000 s"""
    o = OUT + 'farewell-audio.mp3'; ref = pcm(WAV, QUIET); cut = 0
    for _ in range(3):
        t = C + 'tmp/cut.wav'; subprocess.run(LOW + ['-i', WAV, '-af', 'volume=-5dB,atrim=start_sample=%d,asetpts=PTS-STARTPTS,apad=pad_dur=0.2' % cut, '-c:a', 'pcm_s24le', t], check=True); subprocess.run(LOW + ['-i', t, '-c:a', 'libmp3lame', '-b:a', '192k', '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0', '-write_id3v1', '0', o], check=True)
        d = open(o, 'rb').read(); assert d[:2] == b'\xff\xfb', d[:4]; open(o, 'wb').write(d[:625 * 576]); k = offset(pcm(o), ref); print('cut', cut, '-> the sound is', k, 'samples late'); cut += k
        if k == 0: break
    os.remove(t); print(o, os.path.getsize(o), 'samples', len(pcm(o)))
def picture(kind, n):
    """frame n straight from the compositor, 8 bit RGB"""
    sys.path.insert(0, C); import compose; compose.GRAIN = 0.; return compose.encode(compose.Film(kind, 1.0).frame(n), seed=n)
def poster(kind):
    from PIL import Image
    import io
    a = Image.fromarray(np.ascontiguousarray(picture(kind, 0))).resize(dict(wide=(1280, 720), tall=(720, 1440))[kind], Image.LANCZOS); best = None
    for q in range(60, 96):
        b = io.BytesIO(); a.save(b, 'WEBP', quality=q, method=6)
        if len(b.getvalue()) > 148000: break
        best = q, b.getvalue()
    open(OUT + 'farewell-%s.webp' % kind, 'wb').write(best[1]); print('poster', kind, 'quality', best[0], len(best[1]))
def sheet(kind):
    import cv2
    w, h, cols = dict(wide=(384, 216, 9), tall=(216, 432, 15))[kind]; r = subprocess.run(['ffmpeg', '-v', 'error', '-i', OUT + 'farewell-%s.mp4' % kind, '-vf', "select='not(mod(n,10))',scale=%d:%d:flags=area:in_color_matrix=bt709" % (w, h), '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'], stdout=subprocess.PIPE, check=True).stdout
    f = np.frombuffer(r, np.uint8).reshape(-1, h, w, 3); assert len(f) == 45, len(f); T = []
    for i, a in enumerate(f):
        a = cv2.copyMakeBorder(a, 0, 24, 2, 2, cv2.BORDER_CONSTANT, value=(15, 21, 7)); cv2.putText(a, '%.2f s   %d' % (i / 3, i * 10), (8, h + 17), cv2.FONT_HERSHEY_SIMPLEX, .46, (215, 225, 215), 1, cv2.LINE_AA); T.append(a)
    cv2.imwrite(OUT + 'sheet-%s.jpg' % kind, np.vstack([np.hstack(T[i:i + cols]) for i in range(0, 45, cols)]), [cv2.IMWRITE_JPEG_QUALITY, 90]); print('sheet', kind)
def check():
    ref = pcm(WAV, QUIET)
    for n in sorted(os.listdir(OUT)):
        p = OUT + n; s = '%-22s %9d bytes' % (n, os.path.getsize(p))
        if n.endswith(('.mp4', '.webm', '.mp3')):
            j = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', p], stdout=subprocess.PIPE).stdout); s += '  file %s s' % j['format']['duration']
            for q in j['streams']:
                d = q.get('duration') or q.get('tags', {}).get('DURATION'); s += '\n      ' + (' '.join(str(q.get(k)) for k in ('codec_name', 'profile', 'level', 'width', 'height', 'pix_fmt', 'color_range', 'color_space', 'color_transfer', 'color_primaries', 'r_frame_rate')) + ' frames %s start %s duration %s' % (q.get('nb_read_frames'), q.get('start_time'), d) if q['codec_type'] == 'video' else '%s %s Hz %s ch %s bit/s start %s duration %s' % (q['codec_name'], q['sample_rate'], q['channels'], q.get('bit_rate'), q.get('start_time'), d))
            a = pcm(p); m = min(len(a), len(ref)); s += '\n      sound against the score (-5 dB): %d samples late, %d samples long, level difference %.2f dB' % (offset(a, ref), len(a), 10 * np.log10((a[:m] ** 2).mean() / (ref[:m] ** 2).mean()))
            if n.endswith('.mp4'): d = open(p, 'rb').read(400000); s += '\n      moov before mdat: %s' % (0 < d.find(b'moov') < (d.find(b'mdat') if b'mdat' in d else 1e12))
        print(s, flush=True)
if __name__ == '__main__': c = sys.argv[1]; k = sys.argv[2:]; dict(mp4=mp4, webm=webm, master=master, poster=poster, sheet=sheet, mp3=mp3, check=check)[c](*([k[0]] + [int(v) for v in k[1:]] if k else []))
