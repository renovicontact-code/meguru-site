# ../sheet.png: every 4th frame of the flight and the feather, cut out of the finished wide film frame (garden, tree, light of world/ included): python3 sheet.py [out]
import sys; sys.dont_write_bytecode = True; sys.path.insert(0, '..'); sys.path.insert(0, __import__('os').environ['FILM'] + '/world'); from back_lib import *; import camera, world
B = Back(); C, NC = 400, 7; w = world.World('wide', 1, threads=1); cs = []
def cell(n):
    t = n / 30; what = 'fly' if n < 270 else 'feather'; m = (B.fm if what == 'fly' else B.em)[n]; k = 1920 / float(camera.window('wide', t)[2]); fn = lambda img, n: B.layer(what, n, camera, 'wide', sky=img); far = 219 <= n < 270; sh = B.shadow(n)
    u = world.encode(w.compose(n, far=fn if far else None, near=None if far else fn, shadows=[w.cover(t, *sh)] if sh else []), seed=n)[..., ::-1]; X, Y = map(float, camera.to_screen('wide', t, m['x'], m['y'])); S = int(np.clip(2.7 * m['span'] * k, 260, 1080)) if what == 'fly' else 400
    x0, y0 = int(np.clip(X - S / 2, 0, 1920 - S)), int(np.clip(Y + (.10 * m['span'] * k if what == 'fly' else 0) - S / 2, 0, 1080 - S)); c = cv2.resize(u[y0:y0 + S, x0:x0 + S], (C, C), interpolation=cv2.INTER_AREA if S > C else cv2.INTER_CUBIC); s = '%d  %.2f s  %d%%' % (n, t, round(100 * C / S))
    cv2.putText(c, s, (8, 20), 0, .5, (30, 30, 30), 3, cv2.LINE_AA); cv2.putText(c, s, (8, 20), 0, .5, (255, 255, 255), 1, cv2.LINE_AA); return c
for n in list(range(172, 269, 4)) + [288, 294, 301, 308, 315, 322, 329, 336, 343, 350, 357, 364, 371, 378, 384, 390, 396, 402, 408, 414, 418, 422, 432]:
    if n in (B.fm if n < 270 else B.em): cs.append(cell(n))
while len(cs) % NC: cs.append(np.zeros((C, C, 3), np.uint8))
out = sys.argv[1] if len(sys.argv) > 1 else HERE + 'sheet.png'; cv2.imwrite(out, np.concatenate([np.concatenate(cs[i:i + NC], 1) for i in range(0, len(cs), NC)], 0)); print(out, len(cs))
