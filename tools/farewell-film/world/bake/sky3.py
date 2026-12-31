import numpy as np, cv2, sys, time
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from fill import inpaint, pushpull
cv2.setNumThreads(2)
T=__import__('os').environ['FILM'] + '/world/tmp/'
z=np.load(T+'sky_parts.npz'); img=z['img']; known=z['known']; base=z['base']; S=2; X0,Y0=-80,-60; ch,cw=known.shape
res=np.where(known[...,None],img-base,0).astype(np.float32)
# only wide openings count; keep 2 more px away from leaf edges
yy,xx=np.mgrid[0:ch,0:cw]; ax=(xx+.5)/S+X0; ay=(yy+.5)/S+Y0
known&=~((ax>768)&(ay>540))                       # the far range on the right is no sky
k=cv2.erode(known.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9))); n,lab,st,_=cv2.connectedComponentsWithStats(k,connectivity=4)
big=st[:,cv2.CC_STAT_AREA]>500; big[0]=False; kn=big[lab]
# along the ridge and in the open sky the rim is clean, there we may go closer
near=cv2.erode(known.astype(np.uint8),np.ones((3,3),np.uint8))>0; kn|=near&(ay>470)&(ax>300)&(ax<745)
hole=~kn
t=time.time()
# the completed clouds: source patches at nearly the same height
f=inpaint(res*2,hole,allowed=kn,R=4,em=(16,3),its=3,prior=2.2e-7,seed=3,threads=2,verbose=True)/2
print('time',time.time()-t)
# membrane: what is missing at the rim is spread softly into the hidden part (no leaf-shaped edges)
def membrane(f):
    dil=cv2.dilate(kn.astype(np.uint8),np.ones((3,3),np.uint8))>0; rim=dil&hole
    ks=kn.astype(np.float32); m=cv2.blur(res*ks[...,None],(5,5)); q=cv2.blur(ks,(5,5)); q2=cv2.blur((1-ks),(5,5)); m2=cv2.blur(f*(1-ks)[...,None],(5,5))
    D=(m/np.maximum(q,1e-4)[...,None]-m2/np.maximum(q2,1e-4)[...,None])
    rimw=rim.astype(np.float32); e=pushpull(D,rimw)
    dd=cv2.distanceTransform(hole.astype(np.uint8),cv2.DIST_L2,5)
    return f+np.where(hole[...,None],cv2.GaussianBlur(e,(0,0),1.5)*np.exp(-(dd/70.)**1.5)[...,None],0)
f=membrane(f)
sm=pushpull(res,kn.astype(np.float32)); sm=cv2.GaussianBlur(sm,(0,0),50)
d=cv2.distanceTransform(hole.astype(np.uint8),cv2.DIST_L2,5)/S
w=np.clip((110-d)/60,0,1); w=w*w*(3-2*w)
full=np.where(hole[...,None],f*w[...,None]+sm*(1-w[...,None]),res)
np.savez(T+'sky_full.npz',base=base.astype(np.float32),res=full.astype(np.float32),hole=hole)
o=np.clip(base+full,0,1); cv2.imwrite(T+'s_full.png',(o[...,::-1]*255).astype(np.uint8))
cv2.imwrite(T+'s_fullres.png',((full*2+.4)[...,::-1]*255).clip(0,255).astype(np.uint8))
