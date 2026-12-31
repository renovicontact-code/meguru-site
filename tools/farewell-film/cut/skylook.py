"""python3 skylook.py OUT.png KIND n x y w h FILE ...      the sky with 8 times the contrast (a slow background taken away): first the lossless frame, then the files"""
import sys, numpy as np, cv2
sys.path.insert(0, __import__('os').environ['FILM'] + '/cut/'); from sky import planes, lossless
o, k = sys.argv[1:3]; n, x, y, w, h = map(int, sys.argv[3:8]); I = [lossless(k, [n])[0][0]] + [planes(f, [n], k)[0][0] for f in sys.argv[8:]]; R = []
for name, a in zip(['lossless %d' % n] + ['/'.join(f.split('/')[-2:]) for f in sys.argv[8:]], I):
    a = a[y:y + h, x:x + w]; b = np.clip(128 + 8 * (a - cv2.GaussianBlur(I[0][y:y + h, x:x + w], (0, 0), 40)), 0, 255).astype(np.uint8); b = cv2.resize(b, None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST); cv2.putText(b, name, (8, 20), 0, .6, 255, 2, cv2.LINE_AA); R.append(b)
cv2.imwrite(o, np.vstack(R))
