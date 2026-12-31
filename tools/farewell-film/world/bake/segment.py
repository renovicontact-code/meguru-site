"""cut a painted leaf cluster into its single leaves"""
import numpy as np, cv2, sys
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from matte import lin,enc
def segment(C,A):
    """C premultiplied linear, A alpha, 3 px per art px -> label of the nearest leaf for every pixel (0..n-1)"""
    g=enc(np.where(A[...,None]>.02,C/np.maximum(A[...,None],.02),0)).clip(0,1); al=A
    g8=cv2.cvtColor((g*255).astype(np.uint8),cv2.COLOR_RGB2LAB); g8=cv2.bilateralFilter(g8,9,22,5)
    f=[cv2.GaussianBlur(g8[...,i].astype(np.float32),(0,0),1.2) for i in range(3)]; gx=[cv2.Scharr(v,cv2.CV_32F,1,0)/32 for v in f]; gy=[cv2.Scharr(v,cv2.CV_32F,0,1)/32 for v in f]
    e=np.sqrt(sum(wt*(p*p+q*q) for wt,p,q in zip((1.0,.35,.25),gx,gy)))
    flat=((e<2.6)&(al>.9)).astype(np.uint8); d=cv2.distanceTransform(flat,cv2.DIST_L2,5); d=cv2.GaussianBlur(d,(0,0),2.5)
    mx=(d>=cv2.dilate(d,np.ones((31,31),np.uint8))-1e-4)&(d>4.5); nl,mk=cv2.connectedComponents(cv2.dilate(mx.astype(np.uint8),np.ones((5,5),np.uint8)))
    mark=mk.astype(np.int32); outside=(al<.3); mark[outside&(cv2.distanceTransform(outside.astype(np.uint8),cv2.DIST_L2,3)>1)]=nl+5
    topo=cv2.normalize(np.minimum(e,24),None,0,255,cv2.NORM_MINMAX).astype(np.uint8); cv2.watershed(np.dstack([topo]*3),mark); mark[mark==nl+5]=0; mark[mark<0]=0
    ok=(mark>0).astype(np.uint8); dd,near=cv2.distanceTransformWithLabels(1-ok,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); ys,xs=np.nonzero(ok); lut=np.zeros(near.max()+1,np.int32); lut[near[ys,xs]]=mark[ys,xs]; full=lut[near]
    ids,inv=np.unique(full,return_inverse=True); return inv.reshape(full.shape).astype(np.uint16)
def table(lab,C,A,toward,scale=1.0):
    """per leaf: centre x,y, pivot x,y (the stem side = the extreme point towards `toward`), length, area, is it a leaf (1) or wood (0), how yellow (0..1).
    Positions in px of lab (index coordinates) * scale"""
    n=int(lab.max())+1; w=(A>.5); L=lab[w].astype(np.int64); yy,xx=np.nonzero(w); m=np.maximum(np.bincount(L,minlength=n),1).astype(float)
    cx=np.bincount(L,xx,n)/m; cy=np.bincount(L,yy,n)/m; col=np.stack([np.bincount(L,(C[...,c][w]/A[w]),n)/m for c in range(3)],1)
    pr=(xx-cx[L])*toward[0]+(yy-cy[L])*toward[1]; far=np.full(n,-1e9); np.maximum.at(far,L,pr); hit=pr>=far[L]-3.0; mh=np.maximum(np.bincount(L[hit],minlength=n),1); px=np.bincount(L[hit],xx[hit],n)/mh; py=np.bincount(L[hit],yy[hit],n)/mh
    r=np.sqrt(np.bincount(L,(xx-cx[L])**2+(yy-cy[L])**2,n)/m); rg=col[:,0]/np.maximum(col[:,1],1e-4); br=col[:,2]/np.maximum(col[:,0],1e-4)
    leaf=np.clip((1.12-rg)/.12,0,1); leaf=np.maximum(leaf,np.clip((.13-br)/.05,0,1)); yel=np.clip((rg-.72)/.45,0,1)*leaf
    return np.stack([cx*scale,cy*scale,px*scale,py*scale,r*scale,m,leaf,yel],1).astype(np.float32)

def calm_wood(lab,A,tab,lim=.62):
    """spots of light on trunk and branches are no leaves: a segment whose border is mostly wood becomes wood"""
    n=len(tab); wood=tab[:,6]<.5
    for it in range(3):
        W=wood[lab]&(A>.5); L=(~wood)[lab]&(A>.5); tot=np.zeros(n); wd=np.zeros(n)
        for d in ((0,3),(3,0),(0,-3),(-3,0)):
            l2=np.roll(lab,d,(0,1)); W2=np.roll(W,d,(0,1)); e=L&(l2!=lab); tot+=np.bincount(lab[e],minlength=n); wd+=np.bincount(lab[e&W2],minlength=n)
        new=(~wood)&(wd>lim*np.maximum(tot,1));
        if not new.any(): break
        wood|=new
    tab=tab.copy(); tab[wood,6]=0; tab[wood,7]=0; return tab
