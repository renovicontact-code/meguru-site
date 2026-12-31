"""Part B, final frames: ../feather/####.png (+ small json per frame).  python render_feather.py threads step [first last] ; frames that exist are kept."""
import sys, os, json, time; from scene_feather import *; import shadow_feather as SF
OUT = __import__('os').environ['FILM'] + '/cut/feather/'; PPA, SPP, HOLD = 4.0, 22, 432
if __name__ == '__main__':
    th, step = int(sys.argv[1]), int(sys.argv[2]); a, b = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (282, HOLD); S = FeatherScene(threads=th); T0 = time.time()
    for f in range(a, b + 1, step):
        p = OUT + '%04d.png' % f
        if os.path.exists(p) and os.path.exists(OUT + '%04d.json' % f): continue
        t = f / 30; im, (ax, ay) = S.frame(t, PPA, SPP, True); im = shoulder(im); im[..., 3] = np.clip(im[..., 3], 0, 1); x, y = FA.to_art(FA.anchor(t)); h = 1 / 60
        (xa, ya), (xb, yb) = FA.to_art(FA.anchor(t - h)), FA.to_art(FA.anchor(t + h)); cv2.imwrite(p, cv2.cvtColor(straight16(im), cv2.COLOR_RGBA2BGRA)); sh = SF.shadow(t, 2.0); g = FA.glint(t); d = dict(file='feather/%04d.png' % f, w=im.shape[1], h=im.shape[0], ax=ax, ay=ay, ppa=PPA, x=float(x), y=float(y), t=round(t, 4), vx=float(xb - xa), vy=float(yb - ya), tilt=float(FA.tilt(t)), roll=float(FA.roll(t)), glint=[round(g[0], 4), round(g[1], 4)])
        if sh is not None and sh['strength'] > .008:
            cv2.imwrite(OUT + 'shadow_%04d.png' % f, (np.clip(sh['mask'], 0, 1) * 255 + .5).astype(np.uint8)); d['shadow'] = dict(file='feather/shadow_%04d.png' % f, x0=sh['x0'], y0=sh['y0'], ppa=sh['k'], x=sh['cx'], y=sh['cy'], rx=sh['rx'], ry=sh['ry'], angle=sh['angle'], strength=sh['strength'], blur=sh['blur'], height_m=sh['height'])
        json.dump(d, open(OUT + '%04d.json' % f, 'w')); print('%d t=%.3f %s  %.1fs cpu %.0fs' % (f, t, im.shape, time.time() - T0, time.process_time()), flush=True)
    print('ALL DONE', flush=True)
