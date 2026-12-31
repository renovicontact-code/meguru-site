# visibility in both formats: python3 vis.py   -> first and last visible frame, share of the layer inside the picture and inside the part that no phone cuts off (8 % left and right, 11 % top and bottom)
import sys; sys.dont_write_bytecode = True; sys.path.insert(0, '..'); sys.path.insert(0, __import__('os').environ['FILM'] + '/world'); from back_lib import *; import camera
B = Back(); sc = .25
for kind in ('wide', 'tall'):
    W, H = camera.size(kind, sc); X0, X1, Y0, Y1 = int(W * .08), int(W * .92), int(H * .11), int(H * .89)
    for what, d in (('fly', B.fm), ('feather', B.em)):
        V = {}
        for n in sorted(d):
            m = d[n]; a = B.layer(what, n, camera, kind, sc)[..., 3] / max(m.get('opacity', 1), 1e-3); A = load(HERE + m['file'])[..., 3].sum() * (W / float(camera.window(kind, n / 30)[2]) / m['ppa']) ** 2; V[n] = (a.sum() / A, a[:, X0:X1].sum() / A, a[Y0:Y1, X0:X1].sum() / A)
        see = [n for n in V if V[n][0] > .02]; allin = [n for n in V if V[n][0] > .985]; lo = [n for n in V if V[n][0] > .9 and V[n][1] < .93]
        print(kind, what, 'visible %d..%d' % (see[0], see[-1]), 'completely in the picture from', allin[0] if allin else None, '| more than 7 %% of it in the side strips at: %s' % (['%d:%.2f' % (n, V[n][1]) for n in lo][:12]))
