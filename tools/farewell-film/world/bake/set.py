"""SET: house, wall, ground, pond, planter; clean lawn where the front bushes stood; garden continued behind the trunk"""
import numpy as np, cv2, sys, time
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from matte import lin,enc; from fill import inpaint,pushpull; from contour import raster
cv2.setNumThreads(2); T=__import__('os').environ['FILM'] + '/world/tmp/'; K=3; Y0,Y1=600,1536; H=(Y1-Y0)*K; W=3072; t0=time.time()
E=np.load(T+'base.npy',mmap_mode='r')[Y0*K:Y1*K].astype(np.float32)/65280.0
mk=np.load(T+'masks1.npz'); house=mk['house'][Y0*K:Y1*K]/65535.; arch=mk['arch'][Y0*K:Y1*K]/65535.; trunk=mk['trunk'][Y0*K:Y1*K]/65535.
yy=(np.arange(H)+.5)/K+Y0; xx=(np.arange(W)+.5)/K
def ss(a,b,v): v=np.clip((v-a)/(b-a),0,1); return v*v*(3-2*v)
def R(x0,y0,x1,y1): return np.s_[int((y0-Y0)*K):int((y1-Y0)*K),int(x0*K):int(x1*K)]
# ---- lawn under the left bush (at half size first for the large hole, then details at full size)
def lawn(poly,box,src,seed):
    m=raster(np.array(poly,float)*K-.5-[box[0]*K,box[1]*K],(box[2]-box[0])*K,(box[3]-box[1])*K,soft=0)>.5
    al=np.zeros((H,W),np.uint8)
    for r in src: al[R(*r)]=1
    c=R(*box); q=E[c]; orange=cv2.dilate(((q[...,0]>q[...,1]*1.12)&(q[...,0]>.3)).astype(np.uint8),np.ones((13,13),np.uint8))>0; al=(al[c]>0)&~m&~orange; r=inpaint(E[c],m,allowed=al,prior=2e-5,seed=seed,threads=2,em=(12,3)); q=E[c]; q[m]=r[m]; E[c]=q; print('lawn',int(m.sum()),'%.0fs'%(time.time()-t0),flush=True)
lawn([(-3,1188),(12,1188),(34,1200),(74,1212),(80,1262),(110,1262),(165,1272),(196,1298),(255,1303),(292,1340),(302,1380),(304,1402),(312,1428),(330,1478),(345,1505),(350,1540),(-3,1540)],(0,1150,700,1536),[(60,1150,700,1536)],4)
lawn([(1030,1236),(1000,1236),(955,1246),(940,1275),(932,1300),(924,1310),(918,1330),(892,1348),(912,1368),(900,1388),(878,1410),(884,1440),(868,1452),(864,1480),(852,1494),(812,1510),(826,1540),(1030,1540)],(560,1190,1024,1536),[(560,1190,930,1350)],6)
# ---- behind the trunk
bx=(770,740,1024,1003); c=R(*bx); hb=cv2.dilate((trunk[c]>.004).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))>0; d=cv2.distanceTransform(hb.astype(np.uint8),cv2.DIST_L2,5); h2=hb&(d<58*K)
q=E[c]; fl=cv2.dilate(((q[...,2]>q[...,1]*1.02)&(q[...,2]>.22)).astype(np.uint8),np.ones((9,9),np.uint8))>0; al=~hb&(house[c]<.01)&~fl; al[:, :int((884-770)*K)][:(935-740)*K]=0; r=inpaint(E[c],h2,allowed=al,prior=6e-5,seed=9,threads=2); q=E[c]; q[h2]=r[h2]; E[c]=q; print('trunk %.0fs'%(time.time()-t0),flush=True)
# ---- alpha
left=ss(745,800,yy)[:,None]*(1-ss(150,162,xx))[None]; right=ss(812,848,yy)[:,None]*ss(870,878,xx)[None]
low=ss(886,890,yy)[:,None]*np.ones(W)[None]; a=np.maximum(np.maximum(house*(1-arch),left),np.maximum(right,low)).astype(np.float32); a=np.where((np.abs(xx-270)<70)[None]&(yy>874)[:,None],1,a).astype(np.float32); a=np.maximum(a,((yy>874)[:,None]&(xx>157)[None]&(xx<880)[None]).astype(np.float32))
np.savez(T+'set.npz',E=(E.clip(0,1)*65535+.5).astype(np.uint16),a=(a*65535+.5).astype(np.uint16))
def show(n,x0,y0,x1,y1,z,bg=(.9,.1,.6)):
    s=R(x0,y0,x1,y1); o=enc(lin(E[s])*a[s][...,None]+(1-a[s])[...,None]*np.array(bg,np.float32)); cv2.imwrite(T+n+'.png',cv2.resize((o[...,::-1]*255).clip(0,255).astype(np.uint8),None,fx=z,fy=z,interpolation=cv2.INTER_AREA))
show('u1',0,600,1024,1536,.55); show('u2',0,1150,420,1536,1.0); show('u3',800,740,1024,1100,1.3)
print('done %.0fs'%(time.time()-t0))
