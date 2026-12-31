# continuity of the finished frames: python3 cont.py fly|feather   -> area, centre of gravity (relative to the anchor), mean colour, sharpness; prints the largest deviations from a smooth course
import sys; sys.dont_write_bytecode = True; sys.path.insert(0, '..'); from back_lib import *
what = sys.argv[1]; B = Back(); d = B.fm if what == 'fly' else B.em; F = [n for n in sorted(d) if n <= 432]; R = []
for n in F:
    m = d[n]; a = load(HERE + m['file']); al = a[..., 3]; s = max(al.sum(), 1e-6); p = m['ppa'] * (m['span'] if what == 'fly' else 98.); yy, xx = np.mgrid[:al.shape[0], :al.shape[1]]
    c = a[..., :3].sum((0, 1)) / s; R.append([np.sqrt(s) / p, ((al * xx).sum() / s - m['ax']) / p, ((al * yy).sum() / s - m['ay']) / p, *enc(c)])
R = np.array(R); np.save('cont_%s.npy' % what, np.c_[F, R]); names = ['size', 'cx', 'cy', 'R', 'G', 'B']; F = np.array(F)
print('frames', F[0], F[-1], len(F))
for j, nm in enumerate(names):
    v = R[:, j]; dv = []
    for i in range(2, len(F) - 2):
        if F[i + 2] - F[i - 2] == 4: dv.append((abs(v[i] - (-v[i - 2] + 4 * v[i - 1] + 4 * v[i + 1] - v[i + 2]) / 6), F[i]))
    dv.sort(reverse=True); med = np.median([q for q, _ in dv]) if dv else 0; print('%-5s range %.3f..%.3f  median roughness %.5f  largest: %s' % (nm, v.min(), v.max(), med, '  '.join('%d:%.4f' % (f, q) for q, f in dv[:6])))
