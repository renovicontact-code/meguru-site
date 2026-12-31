"""Part C: four tiny pastel things that tumble in the air: 0 little feather (pink), 1 downy plume (mint white), 2 petal (lilac pink), 3 curled down feather (yellow peach).
24 poses = one full turn, clockwise as seen by us -> ../petals/k_ii.png (96 x 96, 16 bit straight sRGB), ../petals.json.   python petals.py [test]"""
import sys, json; from scene_feather import *; import feather as FE
OUT = __import__('os').environ['FILM'] + '/back/petals/'; N, SSAA = 96, 2
def set_(stops, o, wl, wt): FE.STOPS = stops; FE.O_ = pchip(*o); FE.WL, FE.WT = wl, wt
OUTL = ([.085, .14, .24, .38, .55, .70, .82, .91, .97, 1.0], [.05, .42, .78, .97, 1.0, .93, .76, .50, .24, .02])
KIND = [dict(name='little feather, pink', stops=[(.06, (255,248,246)), (.25, (254,232,240)), (.50, (252,212,234)), (.72, (248,206,240)), (.88, (252,222,236)), (1.0, (255,240,230))], wl=.155, wt=.185, n=78, down=170, p=dict(kappa=rad(46), curl=rad(24), camber=.45, twist=rad(18))),
        dict(name='downy plume, mint white', stops=[(.06, (255,250,244)), (.35, (240,250,240)), (.65, (206,240,226)), (1.0, (196,228,246))], wl=.2, wt=.2, n=0, down=0, p=dict(kappa=rad(58), curl=rad(30), camber=.25, twist=rad(22))),
        dict(name='petal, lilac pink', stops=None),
        dict(name='curled down feather, cream to peach', stops=[(.06, (255,250,244)), (.30, (255,244,228)), (.60, (255,240,214)), (.85, (255,232,216)), (1.0, (250,224,238))], wl=.120, wt=.150, n=70, down=210, p=dict(kappa=rad(82), curl=rad(34), camber=.55, twist=rad(26)))]
def feather(k, seed):
    q = KIND[k]; set_(q['stops'], OUTL, q['wl'], q['wt']); rng = np.random.default_rng(seed); f = FE.Feather(seed=seed, per_side=max(q['n'], 60)); keep = np.zeros(f.n, bool)
    if q['n']: keep[:f.nv] = True; keep[f.nv + rng.permutation(f.n - f.nv)[:q['down']]] = True
    if q['n'] == 0:                                    # nothing but soft single barbs
        n = 420; s0 = np.sort(rng.uniform(.07, .985, n)); sd = np.where(rng.random(n) < .5, 1., -1.); ln = .33 * np.sin(PI * np.clip(s0 * .80 + .16, 0, 1)) ** .8 * rng.uniform(.70, 1.12, n); a0 = rad(66 - 34 * s0 + rng.uniform(-9, 9, n)); wv = rng.uniform(.05, .30, n); ph = rng.uniform(0, 6.28, n); fr = rng.uniform(.8, 2.0, n); qq = np.linspace(0, 1, f.nq)[None]
        ang = a0[:, None] + wv[:, None] * np.sin(fr[:, None] * PI * qq + ph[:, None]) - .50 * qq ** 2; st = ln[:, None] / (f.nq - 1); cu = lambda g: np.concatenate([np.zeros((n, 1)), np.cumsum(g(.5 * (ang[:, 1:] + ang[:, :-1])) * st, 1)], 1)
        f.S = s0[:, None] + cu(np.cos); f.V = sd[:, None] * cu(np.sin); f.LIFT = rng.uniform(-.10, .14, n)[:, None] * qq ** 1.6; f.HW = np.broadcast_to(.0036 * (1 - .55 * qq), f.S.shape).copy(); f.FL = 0 * f.S; f.COL = np.broadcast_to((FE.ramp(s0) * rng.uniform(.9, 1.06, n)[:, None])[:, None], f.S.shape + (3,)).copy(); f.n = n; f.nv = 0; f.ph = ph; f.ALPHA = np.full(f.S.shape, .62)
    else:
        nv = f.nv
        for a in ('S', 'V', 'Q', 'HW', 'LIFT', 'FL', 'COL', 'ph', 'ALPHA'): setattr(f, a, getattr(f, a)[keep])
        f.HW = f.HW * np.where(np.arange(len(f.HW))[:, None] < nv, 1.0, 2.6); f.n = int(keep.sum()); f.nv = nv
        # at this small size the down has to be stronger, and it reaches further up
        d = np.arange(f.n) >= nv; c = f.V[d]; f.V[d] = c * 1.35
    st = f.static(); return f, st
def petal():
    """one cherry-like petal: cupped, a small notch at the end"""
    m, n = 34, 23; u = np.linspace(0, 1, m); w = np.linspace(-1, 1, n); half = pchip([0, .06, .25, .50, .72, .88, .97, 1], [.030, .075, .235, .350, .365, .285, .170, .110])(u); U, W = np.meshgrid(u, w, indexing='ij'); L = U - .055 * np.exp(-(W / .20) ** 2) * smooth(U, .72, 1.0)
    x = L - .5; y = W * half[:, None]; r = np.hypot(x * .9, y); z = .62 * (x + .06) ** 2 + 1.15 * y ** 2 + .035 * np.sin(5 * x + 2.2 * W) * np.abs(W) ** 1.5 + .035 * W * U; P = np.stack([x, y, z - z.mean()], -1).reshape(-1, 3); i = np.arange(m * n).reshape(m, n); F = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    c0, c1, c2 = lin((246, 176, 214)), lin((250, 208, 236)), lin((255, 240, 246)); a = smooth(U, .0, .55)[..., None]; b = np.clip(np.maximum(np.abs(W), U) - .55, 0, 1)[..., None] / .45; vein = 1 - .05 * np.exp(-(((W * 7) % 1 - .5) / .16) ** 2)[..., None] * np.exp(-U[..., None] * 1.2); C = (c0 * (1 - a) + c1 * a) * (1 - b ** 1.5) + c2 * b ** 1.5; C = (C * vein).reshape(-1, 3)
    return P, F, np.concatenate([C, np.ones((len(C), 1))], 1)
if __name__ == '__main__':
    test = len(sys.argv) > 1 and sys.argv[1] == 'test'; S = start(2); C = S.cycles; C.transparent_max_bounces = 16; C.max_bounces = 4; C.diffuse_bounces = 2; C.glossy_bounces = 1; C.transmission_bounces = 3
    sun(FA.SUN, (1.0, .84, .62), 4.6, 3.0); sun(FL.sun_dir(9.), (1.0, .88, .72), 1.6, 5.0, 'back'); sky(sky_feather, 1.45); cam = camera(); info = []; T0 = time.process_time(); cells = []
    for k in range(4):
        if k == 2: P0, F, col = petal(); size = .74
        else: f, st = feather(k, 31 + k); F, col = st['F'], st['col']; q = KIND[k]['p']; P0 = f.verts({**FE.REST, **q, 'tip': rad(6), 'quill': 0., 'down': 0., 'flut': 0.}); size = 1.0
        me = Mesh('p%d' % k, F, np.zeros((len(col), 2)), col, barb_material(k == 2), nverts=len(col)); me.me.attributes.new('gl', 'FLOAT', 'POINT')
        c = .5 * (P0.min(0) + P0.max(0)); P0 = P0 - c; rad_ = np.sqrt((P0 ** 2).sum(1)).max(); mpp = rad_ * 2 / (N * .90) / size * .92          # metres per final pixel
        ax = norm(np.array([(.74, .60, .22), (.62, .66, -.36), (.80, .46, .30), (.50, .70, .46)][k])); a0 = rz(rad([150, 118, 135, 160][k])) @ rx(rad([24, -16, 40, 12][k]))        # turning axis: across the view and away from us -> clockwise
        for i in ((0, 4, 9, 15, 20) if test else range(24)):
            if not test and os.path.exists(OUT + '%d_%02d.png' % (k, i)): continue          # finished poses are kept
            R = raxis(ax, 2 * PI * i / 24) @ a0; me.set(P0 @ R.T); W = N * SSAA; look(cam, np.stack([(1., 0, 0), (0., 0, 1), (0., -1, 0)], 1), np.array((0, -3., 0)), 1000., W, W, W / 2, W / 2, ortho=mpp / SSAA); im = shoulder(render(26, blur=False)); im[..., 3] = np.clip(im[..., 3], 0, 1); im = cv2.resize(im, (N, N), interpolation=cv2.INTER_AREA)
            if test: bg = lin(np.array([(168, 196, 236), (92, 116, 52)][i % 2])); cells.append(cv2.resize((np.clip(enc(over(im, bg)), 0, 1) * 255).astype(np.uint8)[..., ::-1], None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST))
            else: cv2.imwrite(OUT + '%d_%02d.png' % (k, i), cv2.cvtColor(straight16(im), cv2.COLOR_RGBA2BGRA))
        bpy.data.objects.remove(me.ob); info.append(dict(kind=k, name=KIND[k]['name'], files='petals/%d_%%02d.png' % k, poses=24, length_px=round(float(np.ptp(P0[:, 0])) / mpp, 1))); print(k, len(col), 'cpu %.0f' % (time.process_time() - T0), flush=True)
    nc = len(cells) // 4
    if test: cv2.imwrite('t_petals.png', np.concatenate([np.concatenate(cells[i:i + nc], 1) for i in range(0, len(cells), nc)], 0))
    else:
        cv2.imwrite(OUT + 'atlas.png', np.concatenate([np.concatenate([cv2.imread(OUT + '%d_%02d.png' % (k, i), cv2.IMREAD_UNCHANGED) for i in range(24)], 1) for k in range(4)], 0))
        json.dump(dict(size=N, anchor=[N / 2, N / 2], poses=24, turn='one full turn in 24 poses, clockwise as seen by the viewer; 23 is followed by 0', alpha='straight', colour='sRGB, 16 bit', atlas='petals/atlas.png: 4 rows (kinds) x 24 columns (poses), 96 px cells', kinds=info), open(__import__('os').environ['FILM'] + '/back/petals.json', 'w'), indent=1)
