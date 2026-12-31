"""inpaint by example: fill(img HxWx3 float 0..1 gamma, hole bool, src bool, ...)"""
import numpy as np, cv2, ctypes, os
_l=ctypes.CDLL(os.path.join(os.path.dirname(os.path.abspath(__file__)),'fill.so'))
F=ctypes.POINTER(ctypes.c_float); I32=ctypes.POINTER(ctypes.c_int); U8=ctypes.POINTER(ctypes.c_uint8)
def _p(a,t): return a.ctypes.data_as(t)
def smooth_fill(img,hole,src):
    """soft start: pull-push from the source pixels"""
    w=src.astype(np.float32); im=img*w[...,None]; lv=[(im,w)]
    while min(lv[-1][1].shape)>4:
        a,b=lv[-1]; lv.append((cv2.pyrDown(a),cv2.pyrDown(b)))
    a,b=lv[-1]; cur=a/np.maximum(b,1e-6)[...,None];
    for a,b in lv[-2::-1]:
        up=cv2.pyrUp(cur,dstsize=(b.shape[1],b.shape[0])); k=np.clip(b*4,0,1)[...,None]
        cur=np.where(b[...,None]>1e-4,a/np.maximum(b,1e-4)[...,None],up)*k+up*(1-k)
    out=img.copy(); out[hole]=cur[hole]; return out
def fill(img,hole,src,levels=5,em=8,pmi=4,init=None,guide=None,seed=1,pref=None,pw=0.0,nth=2,last_best=True,min_size=28):
    """img HxWx3 float32; hole: paint here; src: may be copied from; init: optional first guess; guide: HxWxG extra channels known everywhere"""
    H,W=hole.shape; img=img.astype(np.float32).copy(); base=smooth_fill(img,hole,src&~hole) if init is None else np.where(hole[...,None],init,img).astype(np.float32)
    pyr=[]; h,w=H,W; cur=(base,hole,src&~hole,guide)
    ims=[cur];
    for l in range(1,levels):
        b,ho,sr,g=ims[-1]; h2,w2=(ho.shape[0]+1)//2,(ho.shape[1]+1)//2
        if min(h2,w2)<min_size: break
        sz=(w2,h2); kn=(~ho).astype(np.float32);
        b2=cv2.resize(b,sz,interpolation=cv2.INTER_AREA)
        ho2=cv2.resize(ho.astype(np.float32),sz,interpolation=cv2.INTER_AREA)>0.35; sr2=cv2.resize(sr.astype(np.float32),sz,interpolation=cv2.INTER_AREA)>0.93
        g2=None if g is None else cv2.resize(g,sz,interpolation=cv2.INTER_AREA).reshape(h2,w2,-1)
        ims.append((b2,ho2,sr2&~ho2,g2))
    nnf=None; prev=None
    for l in range(len(ims)-1,-1,-1):
        b,ho,sr,g=ims[l]; h,w=ho.shape; b=b.copy()
        if prev is not None:
            up=cv2.resize(prev,(w,h),interpolation=cv2.INTER_CUBIC); b[ho]=up[ho]
            n2=cv2.resize(nnf.astype(np.float32),(w,h),interpolation=cv2.INTER_NEAREST); off=np.stack(np.mgrid[0:h,0:w],-1)&1
            nnf=(n2*2+off).astype(np.int32); init_n=1
        else: nnf=np.zeros((h,w,2),np.int32); init_n=0
        d=cv2.distanceTransform(ho.astype(np.uint8),cv2.DIST_L2,5); conf=np.where(ho,np.maximum(.25,1.0/(1+.12*d)),1.6).astype(np.float32)
        data=b if g is None else np.concatenate([b,g],-1); data=np.ascontiguousarray(data.astype(np.float32)); C=data.shape[2]
        pf=None
        if pref is not None:
            pf=cv2.resize(pref.astype(np.float32),(w,h),interpolation=cv2.INTER_LINEAR)*(h/H); pf=np.ascontiguousarray(pf)
        nnf=np.ascontiguousarray(nnf); ne=em if l>0 else max(3,em//2)
        _l.em_fill(_p(data,F),_p(np.ascontiguousarray(ho.astype(np.uint8)),U8),_p(np.ascontiguousarray(sr.astype(np.uint8)),U8),_p(conf,F),h,w,C,ne,pmi,_p(nnf,I32),init_n,ctypes.c_uint32(seed+l),_p(pf,F) if pf is not None else None,ctypes.c_float(pw*(H/h)**2 if pref is not None else 0),1 if (last_best and l==0) else 0,nth)
        prev=data[...,:3]
    out=img.copy(); out[hole]=prev[hole]; return out
