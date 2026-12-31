"""Final frames of the flight -> ../fly/####.png (16 bit, straight alpha, sRGB) and ../fly.json.   python render_fly.py [threads] [step] ; existing frames are kept"""
import sys, json; from scene import *; import cv2, comp
cv2.setNumThreads(2); OUT = __import__('os').environ['FILM'] + '/cut/fly/'; threads, step = (int(sys.argv[1]), int(sys.argv[2])) if __name__ == '__main__' and len(sys.argv) > 2 else (2, 1)
F0, F1 = (int(sys.argv[3]), int(sys.argv[4])) if __name__ == '__main__' and len(sys.argv) > 4 else (161, 268)
ppa_ = pchip([5.35, 5.60, 5.75, 5.85, 5.95, 6.05, 6.4, 6.6, 7.2, 7.8, 8.2, 8.6, 8.95], [1.2, 1.2, 1.35, 1.6, 1.9, 2.1, 2.25, 2.3, 2.5, 3.2, 4.4, 7.0, 16.0])
spp_ = lambda t: int(np.interp(t, [5.35, 5.7, 5.95, 6.2, 6.5, 7.0, 7.6, 8.2, 8.95], [8, 9, 10, 11, 13, 14, 14, 20, 28]))
soft_ = pchip([5.35, 5.60, 5.72, 5.82, 5.92, 6.05, 6.2, 9.0], [1.7, 1.5, 1.10, .65, .30, .08, 0, 0]); dim_ = lambda t: 1.0
def limit_(t, ppa, pad=120):
    """only what the two windows can see is rendered (the near end of the tail is metres outside), with room for the camera to be re-timed a little"""
    if t > 6.95: return None
    x, y = FL.xy(t); q = []
    for m, r in (('wide', 9 / 16), ('tall', 2.0)): cx, cy, w = comp.cam(m, t); q.append((cx - w / 2, cy - w * r / 2, cx + w / 2, cy + w * r / 2))
    q = np.array(q); lo = q[:, :2].min(0) - pad; hi = q[:, 2:].max(0) + pad; return (np.floor((lo - (x, y)) * ppa), np.ceil((hi - (x, y)) * ppa))
def guided_alpha(im, r=3, eps=4e-4):
    """OIDN cleans the colours but not the alpha: inside wide motion-blurred edges the alpha is rebuilt from the clean colours (guided filter), sharp edges stay untouched"""
    a = im[..., 3].copy(); g = im[..., :3].mean(-1); B = lambda x: cv2.blur(x, (2 * r + 1, 2 * r + 1), borderType=cv2.BORDER_REFLECT)
    mg, ma = B(g), B(a); va = B(g * g) - mg * mg; k = (B(g * a) - mg * ma) / (va + eps); b = ma - k * mg; q = np.clip(B(k) * g + B(b), 0, 1)
    w = np.clip((B(4 * a * (1 - a)) - .14) / .26, 0, 1); w = cv2.GaussianBlur(w * w * (3 - 2 * w), (0, 0), 1.2); im = im.copy(); im[..., 3] = np.maximum(a * (1 - w) + q * w, im[..., :3].max(-1) * .5 * (a > 0)); return im
def finish(im, t, ppa):
    im = shoulder(guided_alpha(im)); im = im.copy(); im[..., :3] *= dim_(t); s = float(soft_(t)) * ppa
    if s > .3: im = cv2.GaussianBlur(im, (0, 0), s, borderType=cv2.BORDER_CONSTANT)
    return im
def straight16(im):
    """linear premultiplied -> straight sRGB 16 bit; the colour is carried on into the transparent part so that no dark fringe can appear"""
    a = np.clip(im[..., 3:], 0, 1); acc = im[..., :3].copy(); w = a[..., 0].copy(); c = np.zeros_like(acc); done = a[..., 0] > .02; c[done] = acc[done] / a[done]
    for s in (1.5, 4, 12, 40):
        A = cv2.GaussianBlur(np.concatenate([acc, w[..., None]], -1), (0, 0), s); m = (~done) & (A[..., 3] > 1e-4); c[m] = A[m][:, :3] / A[m][:, 3:]; done |= m
    c[~done] = (.8, .7, .8); q = np.concatenate([enc(c), a], -1); return (np.clip(q, 0, 1) * 65535 + .5).astype(np.uint16)
if __name__ == '__main__':
    import scene; scene.FILL = 1.2
    Fl = Flight(threads=threads); cp = time.process_time(); rec = {}
    order = [f for f in range(F0, F1 + 1) if (f - F0) % step == 0]
    for f in order:
        t = f / 30; p = OUT + '%04d.png' % f; js = OUT + '%04d.json' % f
        if os.path.exists(p) and os.path.exists(js): continue
        ppa = float(ppa_(t)); t0 = time.time(); m = int(12 + 3.2 * soft_(t) * ppa); im, (ax, ay) = Fl.frame(t, ppa, spp_(t), True, margin=m, limit=limit_(t, ppa)); im = finish(im, t, ppa); cv2.imwrite(p, cv2.cvtColor(straight16(im), cv2.COLOR_RGBA2BGRA))
        x, y = FL.xy(t); xa, ya = FL.xy(t - 1 / 60); xb, yb = FL.xy(t + 1 / 60); json.dump(dict(vx=round(float(xb - xa), 4), vy=round(float(yb - ya), 4), haze=0.0, opacity=1.0, frame=f, t=round(t, 5), file='fly/%04d.png' % f, w=im.shape[1], h=im.shape[0], ax=round(float(ax), 3), ay=round(float(ay), 3), ppa=round(ppa, 5), x=round(float(x), 3), y=round(float(y), 3), span=round(float(FL.span(t)), 3)), open(js, 'w'))
        print('%d t=%.3f %s ppa %.2f spp %d  %.1fs  cpu %.0fs' % (f, t, im.shape, ppa, spp_(t), time.time() - t0, time.process_time() - cp), flush=True)
    print('ALL DONE cpu %.0fs' % (time.process_time() - cp), flush=True)
