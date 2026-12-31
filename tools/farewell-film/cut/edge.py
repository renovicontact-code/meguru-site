"""python3 edge.py KIND FILE [FILE ...] [--from N] [--at n,n,...]     how well the outline of the moving things (dragon 0-168 from the front, 169-268 from behind, feather 282-449) survives:
   error against the lossless frames (levels, luma) in a band of some px around the edge of the alpha, inside it, and in the picture around it"""
import sys, os, numpy as np, cv2
sys.path.insert(0, __import__('os').environ['FILM'] + '/cut/'); from sky import planes, lossless; import compose
def alpha(kind, n, D={}):
    H, W = compose.camera.size(kind)[::-1]; al = np.zeros((H, W), np.float32)
    if n <= 168:
        c, x, y = D.setdefault('f' + kind, compose.Frames(kind)).load(n); h, w = c.shape[:2]; X0, Y0, X1, Y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H); al[Y0:Y1, X0:X1] = c[Y0 - y:Y1 - y, X0 - x:X1 - x, 3]; return al
    B = D.setdefault('b', compose.Flight()); a = B.layer('fly', n, compose.camera, kind, 1.0, move=compose.glide(kind), sky=np.full((H, W, 3), .6, np.float32)) if n <= 268 else B.layer('feather', n, compose.camera, kind, 1.0); return a[..., 3]
if __name__ == '__main__':
    a = sys.argv[1:]; f0 = 0; NS = [12, 21, 40, 60, 80, 100, 110, 118, 124, 130, 136, 142, 150]
    for k in ('--from', '--at'):
        if k in a:
            i = a.index(k); v = a[i + 1]; del a[i:i + 2]
            if k == '--from': f0 = int(v)
            else: NS = [int(q) for q in v.split(',')]
    kind, files = a[0], a[1:]; ref = lossless(kind, NS); M = []
    for n in NS: al = alpha(kind, n); k = np.ones((7, 7), np.uint8); e = (cv2.dilate(al, k) - cv2.erode(al, k)) > .4; M.append((e, (al > .9) & ~e, (al < .05) & ~e))
    print('   frame              ' + ''.join('%6d' % n for n in NS) + '    mean')
    for f in files:
        I = planes(f, [n - f0 for n in NS], kind); print('%-30s %d' % ('/'.join(f.split('/')[-2:]), os.path.getsize(f)))
        for j, name in enumerate(('outline', 'inside', 'around')): v = [float(np.sqrt(((i[0] - r[0])[m[j]] ** 2).mean())) if m[j].sum() > 50 else np.nan for i, r, m in zip(I, ref, M)]; print('   %-18s ' % name + ''.join('%6.2f' % q for q in v) + '  %6.2f' % np.nanmean(v))
