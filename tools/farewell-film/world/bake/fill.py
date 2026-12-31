"""inpaint(img, hole, allowed=None, ...) : fill the hole with texture taken from the allowed area (multi-scale PatchMatch)."""
import ctypes, os, subprocess, numpy as np, cv2
HERE=os.path.dirname(os.path.abspath(__file__))
_so=os.path.join(HERE,'libfill.so')
if not os.path.exists(_so) or os.path.getmtime(_so)<os.path.getmtime(os.path.join(HERE,'fill.c')):
    subprocess.check_call(['gcc','-O3','-march=native','-ffast-math','-fopenmp','-shared','-fPIC',os.path.join(HERE,'fill.c'),'-o',_so,'-lm'])
_L=ctypes.CDLL(_so)
def _p(a): return a.ctypes.data_as(ctypes.c_void_p)

def pushpull(img, ok):
    """smooth interpolation of an image from the pixels where ok>0 (weights), exact there"""
    img=np.asarray(img,np.float32); w=np.asarray(ok,np.float32)
    one=img.ndim==2
    if one: img=img[...,None]
    P=[(img*w[...,None],w)]
    while min(P[-1][1].shape)>2:
        a,b=P[-1]; h,k=b.shape
        a2=cv2.resize(cv2.GaussianBlur(a,(5,5),1.0),((k+1)//2,(h+1)//2),interpolation=cv2.INTER_AREA); b2=cv2.resize(cv2.GaussianBlur(b,(5,5),1.0),((k+1)//2,(h+1)//2),interpolation=cv2.INTER_AREA)
        if a2.ndim==2: a2=a2[...,None]
        s=np.minimum(1.0/np.maximum(b2,1e-8),4.0); P.append((a2*s[...,None],np.minimum(b2*s,1.0)))
    a,b=P[-1]; cur=a/np.maximum(b,1e-8)[...,None]
    for a,b in reversed(P[:-1]):
        up=cv2.resize(cur,(b.shape[1],b.shape[0]),interpolation=cv2.INTER_CUBIC if min(cur.shape[:2])>3 else cv2.INTER_LINEAR)
        if up.ndim==2: up=up[...,None]
        c=np.clip(b,0,1)[...,None]; cur=a+(1-c)*up
    return cur[...,0] if one else cur

def inpaint(img, hole, allowed=None, guide=None, R=3, levels=None, em=(14,4), its=4, prior=0.0, near=0.0, seed=1, threads=2, verbose=False, sharp=True):
    """img float32 HxWx3 (any scale, about 0..1), hole bool, allowed bool = where source texture may come from"""
    img=np.asarray(img,np.float32); H,W=hole.shape; hole=hole.astype(np.uint8); allowed=np.ones_like(hole) if allowed is None else allowed.astype(np.uint8)
    g=np.zeros((H,W),np.float32) if guide is None else guide.astype(np.float32)
    if levels is None:
        d=cv2.distanceTransform(hole,cv2.DIST_L2,5).max(); levels=max(1,min(int(np.ceil(np.log2(max(d,1)*2/ (2*R+1)))+2),int(np.log2(min(H,W)/(6*R+6)))+1))
    pyr=[(np.dstack([img,g]),hole,allowed)]
    ok=(1-hole).astype(np.float32); cur=np.dstack([img,g]); hh=hole; al=allowed
    for l in range(1,levels):
        h,w=hh.shape; k=(w//2,h//2); wt=(1-hh).astype(np.float32)
        a=cv2.resize(cur[:h//2*2,:w//2*2]*wt[:h//2*2,:w//2*2,None],k,interpolation=cv2.INTER_AREA); b=cv2.resize(wt[:h//2*2,:w//2*2],k,interpolation=cv2.INTER_AREA)
        cur=a/np.maximum(b,1e-6)[...,None]; hh=(b<0.999).astype(np.uint8) if l<2 else (b<0.75).astype(np.uint8); al=(cv2.resize(al[:h//2*2,:w//2*2].astype(np.float32),k,interpolation=cv2.INTER_AREA)>0.999).astype(np.uint8)
        pyr.append((cur,hh,al))
    nx=ny=None; est=None
    for l in range(levels-1,-1,-1):
        im,hh,al=pyr[l]; im=im.copy(); h,w=hh.shape
        if est is None: f=pushpull(im,1-hh); im[hh>0]=f[hh>0]
        # a patch may serve as source when it is free of holes and lies inside the allowed area and the picture
        bad=((hh>0)|(al==0)).astype(np.uint8); src=(cv2.dilate(bad,np.ones((2*R+1,2*R+1),np.uint8))==0).astype(np.uint8)
        src[:R]=0; src[-R:]=0; src[:,:R]=0; src[:,-R:]=0
        d=cv2.distanceTransform(hh,cv2.DIST_L2,5); conf=np.power(1.25,-np.minimum(d,14)).astype(np.float32)*0.9+0.02
        if nx is None:
            nx=np.full((h,w),-1,np.int32); ny=np.full((h,w),-1,np.int32)
        else:
            yy,xx=np.mgrid[0:h,0:w]; py=np.minimum(yy//2,nx.shape[0]-1); px=np.minimum(xx//2,nx.shape[1]-1)
            a=nx[py,px]*2+(xx&1); b=ny[py,px]*2+(yy&1); bad2=nx[py,px]<0; a[bad2]=-1; b[bad2]=-1; nx=a.astype(np.int32).copy(); ny=b.astype(np.int32).copy()
            # first picture of this level: copy from the matches
            aa=np.clip(nx,0,w-1); bb=np.clip(ny,0,h-1); good=(nx>=0)&(src[bb,aa]>0)
            up=cv2.resize(est,(w,h),interpolation=cv2.INTER_LINEAR); t=np.where(good[...,None],im[bb,aa],up); im[hh>0]=t[hh>0]
        n=em[0] if l==levels-1 else max(em[1],int(em[0]*0.6*(l/max(levels-1,1))))
        s=2.0**l
        _L.pm_level(_p(im),_p(np.ascontiguousarray(hh)),_p(np.ascontiguousarray(src)),_p(np.ascontiguousarray(conf)),w,h,R,n,its,_p(nx),_p(ny),ctypes.c_float(prior*s*s),ctypes.c_float(near*s*s),1 if sharp and l==0 else 0,seed+l,threads)
        est=im
        if verbose: print('level',l,h,w,'holes',int(hh.sum()),'sources',int(src.sum()),'em',n,flush=True)
    out=img.copy(); out[hole>0]=est[...,:3][hole>0]
    return out
