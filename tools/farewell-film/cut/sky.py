"""python3 sky.py KIND FILE [FILE ...] [--ref LOSSLESS --from N] [--at n,n,...]      how clean is the sky after the compression?
   Only calm parts of the picture count (a mask from the lossless frame: no edge within 12 px).  In them, the step between the mean of the 4 px left and right of a line (over 8 px of its length) is compared:
   lines at multiples of 16 (8) against all other lines.  1.0 = blocks do not stand out.   err = large-scale error (levels, after a 7 px blur), grain = fine texture that is left; both for luma.   U V = the same ratio in the colour planes."""
import sys, os, subprocess, numpy as np, cv2
C = __import__('os').environ['FILM'] + '/cut/'; SIZE = dict(wide=(1920, 1080), tall=(1080, 2160)); AT = dict(wide=[195, 210, 240, 255, 285, 300, 315, 330], tall=[0, 45, 90, 120, 150, 180, 210, 255, 285, 330, 360])
def planes(path, ns, kind):
    W, H = SIZE[kind]; r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', "select='%s'" % '+'.join('eq(n,%d)' % n for n in ns), '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-'], stdout=subprocess.PIPE, check=True).stdout
    a = np.frombuffer(r, np.uint8).reshape(len(ns), W * H * 3 // 2); return [(f[:W * H].reshape(H, W).astype(np.float32), f[W * H:W * H * 5 // 4].reshape(H // 2, W // 2).astype(np.float32), f[W * H * 5 // 4:].reshape(H // 2, W // 2).astype(np.float32)) for f in a]
def LEN(path): return int(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', path], stdout=subprocess.PIPE).stdout.split()[0].strip(b','))
def lossless(kind, ns): return [planes(C + 'seg/%s-%03d.mkv' % (kind, n // 50 * 50), [n % 50], kind)[0] for n in ns]
def calm(Y):
    b = cv2.GaussianBlur(Y, (0, 0), 3); gx, gy = cv2.Sobel(b, cv2.CV_32F, 1, 0, ksize=3, scale=1 / 8), cv2.Sobel(b, cv2.CV_32F, 0, 1, ksize=3, scale=1 / 8); m = (np.hypot(gx, gy) < .40) & (cv2.GaussianBlur(np.abs(Y - b), (0, 0), 4) < 1.3) & (Y > 120); return cv2.erode(m.astype(np.uint8), np.ones((25, 25), np.uint8)) > 0
def ratio(a, m, step):
    """step strength at multiples of `step` against the lines in between"""
    up, dn = [], []
    for b, k in ((a, m), (a.T, m.T)):
        h = b.shape[0] // 8 * 8; w = b.shape[1]; q = b[:h].reshape(h // 8, 8, w).mean(1); on = k[:h].reshape(h // 8, 8, w).all(1); c = np.cumsum(np.pad(q, ((0, 0), (1, 0))), 1); x = np.arange(4, w - 4); d = np.abs((c[:, x + 4] - c[:, x]) - (c[:, x] - c[:, x - 4])) / 4; ok = on[:, x]; r = x % step; far = np.minimum(r, step - r) >= max(2, step // 4) if step > 4 else r == 2
        if step == 16: far &= np.abs(r - 8) >= 2
        up.append(d[:, r == 0][ok[:, r == 0]]); dn.append(d[:, far][ok[:, far]])
    up, dn = np.concatenate(up), np.concatenate(dn); return (up.mean() / dn.mean(), len(up)) if len(up) > 60 else (float('nan'), 0)
def report(kind, path, ns, ref, first=0, show=True):
    I = planes(path, [n - first for n in ns], kind); bl = lambda v: cv2.GaussianBlur(v, (0, 0), 2.6); o = []
    for n, a, b in zip(ns, I, ref):
        m = calm(b[0]); mc = cv2.resize(m.astype(np.uint8), None, fx=.5, fy=.5, interpolation=cv2.INTER_NEAREST) > 0; r16, r8 = ratio(a[0], m, 16)[0], ratio(a[0], m, 8)[0]; u, v = ratio(a[1], mc, 8)[0], ratio(a[2], mc, 8)[0]; e = (bl(a[0]) - bl(b[0]))[m].std(); g = (a[0] - bl(a[0]))[m].std(); o.append((r16, r8, u, v, e, g, m.mean()))
    if show:
        print('%-28s %9d bytes' % (os.path.basename(path), os.path.getsize(path))); print('   frame   ' + ''.join('%6d' % n for n in ns) + '    mean')
        for i, k in enumerate(('blocks16', 'blocks8', 'U 8', 'V 8', 'err', 'grain')): v = [q[i] for q in o]; print('   %-8s' % k + ''.join('%6.2f' % x for x in v) + '   %5.2f' % np.nanmean(v))
    return o
if __name__ == '__main__':
    a = sys.argv[1:]; opt = {}
    for k in ('--ref', '--from', '--at'):
        if k in a: i = a.index(k); opt[k] = a[i + 1]; del a[i:i + 2]
    kind, files = a[0], a[1:]; ns = [int(v) for v in opt['--at'].split(',')] if '--at' in opt else AT[kind]; f0 = int(opt.get('--from', 0)); ns = [n for n in ns if n >= f0 and (len(files) == 0 or n < f0 + LEN(files[0]))]; ref = planes(opt['--ref'], [n - f0 for n in ns], kind) if '--ref' in opt else lossless(kind, ns)
    z = [calm(b[0]).mean() for b in ref]; print('   calm part of the picture (%):', [round(100 * v) for v in z]); q = [ratio(b[0], calm(b[0]), 16)[0] for b in ref]; print('   lossless blocks16', ''.join('%6.2f' % v for v in q), '  grain', ''.join('%6.2f' % (b[0] - cv2.GaussianBlur(b[0], (0, 0), 2.6))[calm(b[0])].std() for b in ref))
    for f in files: report(kind, f, ns, ref, f0)
