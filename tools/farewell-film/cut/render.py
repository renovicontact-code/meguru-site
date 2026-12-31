"""python3 render.py seg KIND [WORKERS]             all 450 frames as lossless segments of 50 frames in cut/seg (finished ones are kept)
   python3 render.py half KIND [WORKERS]            half size, cut/seg/half-KIND.npy (uint8, 450 frames), for the motion check
   python3 render.py pops KIND                      where a picture differs from the middle of its neighbours more than it should"""
import sys, os, subprocess, time; sys.dont_write_bytecode = True
import numpy as np
C = __import__('os').environ['FILM'] + '/cut/'; SIZE = dict(wide=(1920, 1080), tall=(1080, 2160)); STEP = 50
def segments(kind, workers):
    W, H = SIZE[kind]; todo = [a for a in range(0, 450, STEP) if not os.path.exists(C + 'seg/%s-%03d.mkv' % (kind, a))]; run = []; t0 = time.time()
    while todo or run:
        while todo and len(run) < workers:
            a = todo.pop(0); o = C + 'seg/%s-%03d' % (kind, a); p = subprocess.Popen(['nice', '-n', '12', sys.executable, C + 'compose.py', 'yuv', kind, str(a), str(min(a + STEP, 450))], stdout=subprocess.PIPE, env=dict(os.environ, OMP_NUM_THREADS='1', OPENBLAS_NUM_THREADS='1'))
            f = subprocess.Popen(['nice', '-n', '12', 'ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', '%dx%d' % (W, H), '-r', '30', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-i', '-', '-c:v', 'ffv1', '-level', '3', '-g', '1', '-threads', '1', o + '.part.mkv'], stdin=p.stdout); p.stdout.close(); run.append((a, o, p, f))
        for r in list(run):
            a, o, p, f = r
            if f.poll() is not None:
                p.wait(); run.remove(r)
                if p.returncode or f.returncode: print('FAILED', kind, a, p.returncode, f.returncode, flush=True)
                else: os.replace(o + '.part.mkv', o + '.mkv'); print('%s %d done, %.0f s, %.0f MB' % (kind, a, time.time() - t0, os.path.getsize(o + '.mkv') / 1e6), flush=True)
        time.sleep(.5)
    print('ALL SEGMENTS', kind, flush=True)
def half(kind, workers):
    W, H = (v // 2 for v in SIZE[kind]); code = "import sys; sys.argv=['x']; sys.path.insert(0,%r)\nfrom compose import *\nk,q,N=%r,int(%%d),%d\nF_=Film(k,.5); m=np.lib.format.open_memmap(%r,mode='r+')\nfor n in range(q,450,N): m[n]=encode(F_.frame(n),seed=n)\n" % (C, kind, workers, C + 'seg/half-%s.npy' % kind)
    np.lib.format.open_memmap(C + 'seg/half-%s.npy' % kind, mode='w+', dtype=np.uint8, shape=(450, H, W, 3)).flush(); P = [subprocess.Popen(['nice', '-n', '12', sys.executable, '-c', code % q], env=dict(os.environ, OPENBLAS_NUM_THREADS='1')) for q in range(workers)]; print('half', kind, [p.wait() for p in P], flush=True)
def pops(kind, tile=20):
    m = np.load(C + 'seg/half-%s.npy' % kind, mmap_mode='r'); n, H, W, _ = m.shape; h, w = H // tile, W // tile; f = lambda i: m[i].astype(np.float32).mean(2)[:h * tile, :w * tile]; E = np.zeros((n, h, w), np.float32); a, b = f(0), f(1)
    for i in range(1, n - 1): c = f(i + 1); E[i] = np.abs(b - .5 * (a + c)).reshape(h, tile, w, tile).mean((1, 3)); a, b = b, c
    base = np.median(np.stack([np.roll(E, s, 0) for s in (-4, -3, -2, 2, 3, 4)]), 0); R = E - 1.6 * base; o = np.argsort(R.reshape(n, -1).max(1))[::-1]; print(kind, 'largest jumps against the frames around them (levels, frame, time, tile centre in full px):')
    for i in o[:22]: y, x = np.unravel_index(R[i].argmax(), (h, w)); print('  %5.1f  frame %3d  %.2f s  at (%d, %d)   itself %.1f, around %.1f' % (R[i].max(), i, i / 30, (x + .5) * tile * 2, (y + .5) * tile * 2, E[i, y, x], base[i, y, x]))
    g = np.array([m[i, ::4, ::4].mean() for i in range(n)]); d = np.diff(g); print('  brightness of the whole picture: largest step %.2f at frame %d; second difference max %.2f at %d' % (np.abs(d[:426]).max(), np.abs(d[:426]).argmax(), np.abs(np.diff(d[:426])).max(), np.abs(np.diff(d[:426])).argmax()))
if __name__ == '__main__':
    c, k = sys.argv[1:3]; q = int(sys.argv[3]) if len(sys.argv) > 3 else 2; dict(seg=segments, half=half).get(c, lambda a, b: pops(a))(k, q)
