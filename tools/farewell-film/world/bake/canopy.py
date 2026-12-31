"""CANOPY: the big tree in front (leaves, branches, trunk).  Leaf by leaf labels for the wind, clean colours past every edge."""
import numpy as np, cv2, sys, time
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from matte import lin,enc; from contour import raster
cv2.setNumThreads(2); T=__import__('os').environ['FILM'] + '/world/tmp/'; K=3; t0=time.time()
X0,X1,Y0,Y1=250,1024,0,1060; H=(Y1-Y0)*K; W=(X1-X0)*K
z=np.load(T+'matte.npz'); B=np.load(T+'base.npy',mmap_mode='r')[Y0*K:Y1*K,X0*K:X1*K].astype(np.float32)/65280.0
a=np.zeros((H,W),np.float32); P=np.zeros((H,W,3),np.float32); n=640*K; a[:n]=z['a'][:, X0*K:X1*K].astype(np.float32)/65535; P[:n]=z['P'][:,X0*K:X1*K].astype(np.float32); del z
# which part is canopy: above the line; right of the upper left overhang
line=np.array([(262,270),(290,350),(380,390),(440,440),(520,480),(620,490),(745,491),(800,489),(850,487),(880,481),(905,476),(925,473),(946,474),(1100,474),(1100,-30),(282,-30),(282,0),(281,12),(266,19),(262,30),(260,60),(262,100)],float)*K-.5
top=raster(line,W,H,soft=0,x0=X0*K,y0=Y0*K)>.5
tr=np.zeros((H,W),np.float32); m=np.load(T+'masks1.npz')['trunk'].astype(np.float32)/65535; tr[:]=m[Y0*K:Y1*K,X0*K:X1*K]; del m
yy=(np.arange(H)+.5)/K+Y0; f=np.clip((1040-yy)/40,0,1); f=f*f*(3-2*f); f=f[:,None]
# the trunk has no holes: everything right of its edge is solid; its edge colour is taken from inside
L=lin(B); core=(tr>.995).astype(np.float32); w=cv2.GaussianBlur(core,(0,0),2.2); ext=cv2.GaussianBlur(L*core[...,None],(0,0),2.2)/np.maximum(w,1e-4)[...,None]
Lt=np.where((tr>.93)[...,None],L,ext); ta=tr*f; low=(np.arange(H)[:,None]>474*K-Y0*K)
A=np.where(top,a,0.0); C=np.where(top[...,None],P,0.0)
# joining the leaves over the trunk line: below the line only the trunk counts, above it the matte (the branch is solid there)
both=np.maximum(A,np.where(yy[:,None]>430,ta,0)); useT=(ta>=A)&(yy[:,None]>430)
C=np.where(useT[...,None],Lt*ta[...,None],C); A=both.astype(np.float32)
np.savez(T+'canopy.npz',P=C.astype(np.float16),a=A.astype(np.float16),box=[X0,Y0,X1,Y1]); print('layer %.0fs'%(time.time()-t0),flush=True)
# ---- leaves: basins between dark lines and colour edges
S=(474-Y0)*K+60; g=enc(np.where(A[:S,:,None]>.02,C[:S]/np.maximum(A[:S,:,None],.02),0)).clip(0,1); al=A[:S]
g8=cv2.cvtColor((g*255).astype(np.uint8),cv2.COLOR_RGB2LAB); g8=cv2.bilateralFilter(g8,9,22,5)
gx=[cv2.Scharr(cv2.GaussianBlur(g8[...,i].astype(np.float32),(0,0),1.2),cv2.CV_32F,1,0)/32 for i in range(3)]; gy=[cv2.Scharr(cv2.GaussianBlur(g8[...,i].astype(np.float32),(0,0),1.2),cv2.CV_32F,0,1)/32 for i in range(3)]
e=np.sqrt(sum(wt*(p*p+q*q) for wt,p,q in zip((1.0,.35,.25),gx,gy)))
flat=((e<2.6)&(al>.9)).astype(np.uint8); d=cv2.distanceTransform(flat,cv2.DIST_L2,5); d=cv2.GaussianBlur(d,(0,0),2.5)
mx=(d>=cv2.dilate(d,np.ones((31,31),np.uint8))-1e-4)&(d>4.5); nl,mk=cv2.connectedComponents(cv2.dilate(mx.astype(np.uint8),np.ones((5,5),np.uint8)))
mark=mk.astype(np.int32); outside=(al<.3); mark[outside&(cv2.distanceTransform(outside.astype(np.uint8),cv2.DIST_L2,3)>1)]=nl+5
topo=cv2.normalize(np.minimum(e,24),None,0,255,cv2.NORM_MINMAX).astype(np.uint8); cv2.watershed(np.dstack([topo]*3),mark); mark[mark==nl+5]=0; mark[mark<0]=0
# every pixel gets the nearest leaf
ok=(mark>0).astype(np.uint8); dd,near=cv2.distanceTransformWithLabels(1-ok,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); ys,xs=np.nonzero(ok); lut=np.zeros(near.max()+1,np.int32); lut[near[ys,xs]]=mark[ys,xs]; full=lut[near]
ids,inv=np.unique(full,return_inverse=True); full=inv.reshape(full.shape); print('leaves',len(ids),'%.0fs'%(time.time()-t0),flush=True)
np.savez(T+'leaves.npz',lab=full.astype(np.uint16),dist=np.minimum(dd,60).astype(np.float16))
rng=np.random.default_rng(3); col=rng.uniform(.25,1,(len(ids),3)); v=col[full]*(.35+.65*g.mean(2,keepdims=True)*2).clip(0,1); v=v*al[...,None]+(1-al[...,None])*.12
def show(n,x0,y0,x1,y1,zf):
    s=np.s_[(y0-Y0)*K:(y1-Y0)*K,(x0-X0)*K:(x1-X0)*K]; q=np.concatenate([g[s]*al[s][...,None]+(1-al[s][...,None])*np.array([.9,.1,.6]),v[s]],1); cv2.imwrite(T+n+'.png',cv2.resize((q[...,::-1]*255).clip(0,255).astype(np.uint8),None,fx=zf,fy=zf,interpolation=cv2.INTER_AREA))
show('w1',400,200,760,480,.9); show('w2',740,120,1000,400,1.1)
