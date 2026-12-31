"""sky layer: cloudless gradient + clouds, complete behind trees and mountains, 2 px per art px, canvas x -80..1104, y -60..640"""
import numpy as np, cv2, sys, time
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from fill import inpaint, pushpull
cv2.setNumThreads(2)
T=__import__('os').environ['FILM'] + '/world/tmp/'
b=np.load(T+'base.npy',mmap_mode='r')[:640*3].astype(np.float32)/65280.0
B=b[...,2]; R=b[...,0]; G=b[...,1]; H,W=B.shape
core=((B>0.64)&(G>0.60))
core[:,942*3:]=False; core[600*3:]=False
yy,xx=np.mgrid[0:H,0:W]; ax=(xx+.5)/3; ay=(yy+.5)/3
# below the ridge there is no sky (mist in the valley belongs to the mountains)
n,lab,st,cen=cv2.connectedComponentsWithStats(core.astype(np.uint8),connectivity=4)
main=np.argmax(st[1:,cv2.CC_STAT_AREA])+1
core&=~((ay>556)&(lab!=main)&(ax>300))
np.save(T+'sky_corefull.npy',core)
k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)); er=cv2.erode(core.astype(np.uint8),k)
n,lab,st,_=cv2.connectedComponentsWithStats(er,connectivity=8)
keep=st[:,cv2.CC_STAT_AREA]>90; keep[0]=False
solid=keep[lab]
# reduce to 2 px per art px on the larger canvas
S=2; X0,Y0,X1,Y1=-80,-60,1104,640; cw,ch=(X1-X0)*S,(Y1-Y0)*S
w=solid.astype(np.float32); small=cv2.resize(b*w[...,None],(1024*S,640*S),interpolation=cv2.INTER_AREA); sw=cv2.resize(w,(1024*S,640*S),interpolation=cv2.INTER_AREA)
ok=sw>0.98; small=small/np.maximum(sw,1e-6)[...,None]
img=np.zeros((ch,cw,3),np.float32); known=np.zeros((ch,cw),bool); oy,ox=-Y0*S,-X0*S
img[oy:oy+640*S,ox:ox+1024*S]=small; known[oy:oy+640*S,ox:ox+1024*S]=ok
img[~known]=0
# cloudless base: smooth lower envelope (the bluest part of every neighbourhood), bounded everywhere
C=24*S; gh,gw=ch//C+1,cw//C+1; val=np.zeros((gh,gw,3),np.float32); wt=np.zeros((gh,gw),np.float32)
for j in range(gh):
    for i in range(gw):
        m=known[j*C:(j+1)*C,i*C:(i+1)*C]; n_=int(m.sum())
        if n_<25: continue
        p=img[j*C:(j+1)*C,i*C:(i+1)*C][m]; q=np.percentile(p[:,0],20); val[j,i]=p[p[:,0]<=q+1e-6].mean(0); wt[j,i]=min(n_/800.,1.)
def smooth(w):
    f=pushpull(val,(w>0).astype(np.float32)*np.clip(w,.05,1));
    num=cv2.GaussianBlur(np.pad(f*(w[...,None]+.03),((6,6),(6,6),(0,0)),'edge'),(0,0),2.2)[6:-6,6:-6]; den=cv2.GaussianBlur(np.pad(w+.03,6,'edge'),(0,0),2.2)[6:-6,6:-6]
    return num/den[...,None]
w0=wt.copy()
for it in range(12):
    f=smooth(w0); d=val[...,0]-f[...,0]; w0=np.where(wt>0,wt*np.exp(-np.clip(d,0,None)**2/(2*.022**2)),0)
base=cv2.resize(smooth(w0),(gw*C,gh*C),interpolation=cv2.INTER_CUBIC)[:ch,:cw]; base=cv2.GaussianBlur(base,(0,0),14*S,borderType=cv2.BORDER_REPLICATE)
c=val
res=np.where(known[...,None],img-base,0).astype(np.float32)
cv2.imwrite(T+'s_base.png',(base[...,::-1]*255).clip(0,255).astype(np.uint8)); cv2.imwrite(T+'s_res.png',((res*2+.4)[...,::-1]*255).clip(0,255).astype(np.uint8))
np.savez(T+'sky_parts.npz',img=img,known=known,base=base)
print('base ok',c.shape, 'resid',np.abs(res[known]).mean())
