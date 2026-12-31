"""contours drawn by hand in art px, snapped to the edge that is really in the picture, and turned into soft masks (3 px per art px)"""
import numpy as np, cv2
K=3
def dense(P,step=1.0,closed=False):
    P=np.asarray(P,float)*K-0.5
    if closed: P=np.vstack([P,P[:1]])
    out=[]; cor=[]
    for a,b in zip(P[:-1],P[1:]):
        n=max(1,int(round(np.hypot(*(b-a))/step))); t=np.arange(n)/n; out.append(a+(b-a)*t[:,None]); cor+= [1]+[0]*(n-1)
    out.append(P[-1:]); cor.append(1)
    return np.vstack(out),np.array(cor)
def normals(Q,w=4):
    n=len(Q); a=Q[np.clip(np.arange(n)-w,0,n-1)]; b=Q[np.clip(np.arange(n)+w,0,n-1)]; d=b-a; d/=np.maximum(np.hypot(d[:,0],d[:,1]),1e-6)[:,None]
    return np.stack([-d[:,1],d[:,0]],1)
def snap(img,P,reach=5.0,smooth=2.0,stiff=0.6,freeze=None):
    """P open polyline (art px); returns the refined polyline in 3072 px (index coordinates)"""
    Q,_=dense(P); N=normals(Q); s=np.arange(-reach,reach+.01,0.5); g=cv2.GaussianBlur(img,(0,0),1.0)
    def samp(off):
        X=(Q+N*off).astype(np.float32); return cv2.remap(g,X[None,:,0],X[None,:,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[0]
    A=np.mean([samp(o) for o in (6,7,8,9)],0); B=np.mean([samp(-o) for o in (6,7,8,9)],0)
    k=np.ones(25)/25; f=lambda m: np.stack([np.convolve(np.pad(m[:,c],12,'edge'),k,'valid') for c in range(3)],1)
    d=f(A)-f(B); d/=np.maximum(np.linalg.norm(d,axis=1),1e-3)[:,None]
    v=np.stack([(samp(o)*d).sum(1) for o in np.concatenate([[s[0]-.75],s+.75])],1); prof=np.stack([(samp(o)*d).sum(1) for o in s],1)
    gr=np.stack([(samp(o+.75)*d).sum(1)-(samp(o-.75)*d).sum(1) for o in s],1)          # change across the contour
    gr=gr/np.maximum(np.percentile(gr,99),1e-3); cost=-np.clip(gr,0,None)+0.004*s**2
    if freeze is not None:
        for a,b in freeze: pass
    n,m=cost.shape; D=cost[0].copy(); back=np.zeros((n,m),np.int8)
    for i in range(1,n):
        c=np.stack([np.concatenate([[np.inf],D[:-1]])+stiff*.12,D,np.concatenate([D[1:],[np.inf]])+stiff*.12]); j=c.argmin(0); back[i]=j-1; D=c[j,np.arange(m)]+cost[i]
    o=np.zeros(n,int); o[-1]=D.argmin()
    for i in range(n-1,0,-1): o[i-1]=o[i]+back[i,o[i]]
    off=s[o]
    if smooth>0:
        r=int(4*smooth); kk=np.exp(-.5*(np.arange(-r,r+1)/smooth)**2); kk/=kk.sum(); off=np.convolve(np.pad(off,r,'edge'),kk,'valid')
    return Q+N*off[:,None], off
def raster(poly,W,H,soft=0.9,ss=4,x0=0,y0=0):
    """soft coverage mask of a closed polygon given in 3072 px index coordinates"""
    m=np.zeros((H*ss//2*2//1,W*ss),np.uint8) if False else None
    out=np.zeros((H,W),np.float32); T=512
    P=((poly-[x0,y0]+0.5)*ss-0.5)
    for a in range(0,H,T):
        h=min(T,H-a); m=np.zeros((h*ss,W*ss),np.uint8); cv2.fillPoly(m,[np.round((P-[0,a*ss])*256).astype(np.int32)],255,cv2.LINE_8,8); out[a:a+h]=cv2.resize(m,(W,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    return cv2.GaussianBlur(out,(0,0),soft) if soft>0 else out
