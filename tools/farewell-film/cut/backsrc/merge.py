"""collects the small jsons of the frames into ../fly.json and ../feather.json (with speeds, held frames, maps of the grass)"""
import json, glob, os, sys, numpy as np, cv2; from geo import *; import flight as FL, grass; sys.path.insert(0, '..'); from back_lib import shift
O = __import__('os').environ['FILM'] + '/back/'; r = lambda v, k=3: round(float(v), k)
fr = {}
for p in sorted(glob.glob(O + 'fly/*.json')):
    d = json.load(open(p)); t = d['frame'] / 30; h = 1 / 60; v = FL.xy(t + h) - FL.xy(t - h); x, y = FL.xy(t); d.update(x=r(x), y=r(y), span=r(FL.span(t)), vx=r(v[0], 4), vy=r(v[1], 4), haze=r(.28 * smooth(t, 8.2, 8.9)), opacity=r(1 - .80 * smooth(t, 8.82, 8.97)), dx_wide=r(shift('wide', t)), dx_tall=r(shift('tall', t))); d.pop('tall_dx', None)
    json.dump(d, open(p, 'w')); fr[str(d['frame'])] = d
miss = [n for n in range(168, 269) if str(n) not in fr]; print('flight', len(fr), 'missing', miss)
json.dump(dict(about='The dragon from behind (and, at 5.6-6.1 s, from below).  file = RGBA crop; (ax, ay) = anchor pixel in it, counted from its top left corner = middle of the back between the wings; (x, y) = where that point is in the painting (art px); ppa = pixels of the file per art px; span = wing tip to wing tip (art px) with the wings spread; (vx, vy) = motion of the anchor in art px per frame.',
    format='PNG, 16 bit per channel, straight (not premultiplied) alpha, colour encoded as sRGB; the colour runs on into the transparent part, so scaling gives no dark edge', motion_blur='180 degree shutter; the files contain the motion of wings, tail and body relative to the anchor only. Add the motion of the anchor and of the camera when placing (back_lib.Back.layer does it).',
    haze='how far the colours are mixed towards the glow behind the dragon (0..1); tuned with the glow and the grade of world/; not in the files, Back.layer(..., sky=picture) applies it', opacity='fades the last frames into the twinkle at 8.95 s; not in the files, Back.layer applies it', dx_wide='small shift in art px in the wide format, so that the dragon stands against the open sky; not in x, Back.layer adds it', dx_tall='the same for the tall format, so that no phone cuts off the left wing', first=168, last=268, before_168='nothing: the dragon is still above the frame', behind_the_leaves_from=219, behind_the_leaves_note='timeline.json says 210; world/REPORT.md measured that the change is invisible from 219 on', frames=fr), open(O + 'fly.json', 'w'), indent=0)
fe = {}
for p in sorted(glob.glob(O + 'feather/*.json')):
    n = int(os.path.basename(p)[:4])
    if n <= 432: fe[str(n)] = json.load(open(p))
if '432' in fe:
    for n in range(433, 450): d = dict(fe['432'], t=r(n / 30, 4), vx=0., vy=0., glint=[0., 0.]); fe[str(n)] = d; json.dump(d, open(O + 'feather/%04d.json' % n, 'w'))
m = grass.mask(); s = grass.sunlit(); cv2.imwrite(O + 'feather/grass_blades.png', (m * 255 + .5).astype(np.uint8)); cv2.imwrite(O + 'feather/sunlit.png', (s * 255 + .5).astype(np.uint8))
print('feather', len(fe), 'missing', [n for n in range(282, 450) if str(n) not in fe])
json.dump(dict(about='The falling feather.  file, ax, ay, ppa, x, y, vx, vy as in fly.json; the anchor is the middle of the shaft.  tilt / roll in radians (for information).  shadow = its soft shadow on the grass (gray mask, 0..255 = 0..1, strength included): (x0, y0) art px of the top left corner, ppa px per art px; centre x, y, half axes rx, ry, angle, strength, blur for information.',
    format='as in fly.json', motion_blur='as in fly.json', first=282, last=449, lands=396, still_from=408, last_glint=[407, 426], held='433-449 use the file of 432',
    ground=dict(blades=dict(file='feather/grass_blades.png', x0=grass.X0, y0=grass.Y0, ppa=grass.K, about='blades of the painted lawn that stand in front of the feather after the landing (1 = the lawn stays in front); fade in over 13.03-13.2 s'), sunlit=dict(file='feather/sunlit.png', x0=330, y0=1090, ppa=2, about='how sunny the lawn is there; multiply the shadow by .30 + .70 x this when you do not use World.shade')), frames=fe), open(O + 'feather.json', 'w'), indent=0)
