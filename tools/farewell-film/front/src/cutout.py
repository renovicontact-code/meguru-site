"""snaps the outlines to the painted edges and makes the masks at 2 px per art px"""
import sys,heapq,numpy as np,cv2,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from shapes import S,ORDER
W0,H0=1351,1164; K=2
def edge_field(rgb2):
    m=rgb2.min(-1); y=rgb2@np.array([.3,.59,.11],np.float32); L=.55*m+.45*y
    L=cv2.GaussianBlur(L.astype(np.float32),(0,0),1.1)
    gx=cv2.Sobel(L,cv2.CV_32F,1,0,ksize=3)/8; gy=cv2.Sobel(L,cv2.CV_32F,0,1,ksize=3)/8
    return gx,gy
STEPS=[(dx,dy,(dx*dx+dy*dy)**.5) for dx in(-1,0,1) for dy in(-1,0,1) if dx or dy]
def wire(gx,gy,p,q,sign=1,m=11,g0=0.012):
    """cheapest way from p to q along the painted edge, inside = right hand side of the way (y down)"""
    p=(int(round(p[0])),int(round(p[1]))); q=(int(round(q[0])),int(round(q[1])))
    x0,x1=min(p[0],q[0])-m,max(p[0],q[0])+m; y0,y1=min(p[1],q[1])-m,max(p[1],q[1])+m
    x0=max(x0,1);y0=max(y0,1);x1=min(x1,gx.shape[1]-2);y1=min(y1,gx.shape[0]-2)
    cx,cy=q[0]-p[0],q[1]-p[1]; cl=(cx*cx+cy*cy)**.5+1e-6; nx,ny=-cy/cl,cx/cl
    D={p:0.}; Pm={}; hq=[(0.,p)]; done=set()
    while hq:
        d,u=heapq.heappop(hq)
        if u in done: continue
        done.add(u)
        if u==q: break
        for dx,dy,l in STEPS:
            v=(u[0]+dx,u[1]+dy)
            if v[0]<x0 or v[0]>x1 or v[1]<y0 or v[1]>y1 or v in done: continue
            g=sign*(gx[v[1],v[0]]*(-dy)+gy[v[1],v[0]]*dx)/l
            off=abs((v[0]-p[0])*nx+(v[1]-p[1])*ny)
            c=l*(1/(1+(max(g,0)/g0)**2)+.04+(.35 if g<-0.004 else 0)+.0035*off)
            nd=d+c
            if nd<D.get(v,1e18): D[v]=nd; Pm[v]=u; heapq.heappush(hq,(nd,v))
    path=[q]
    while path[-1]!=p: path.append(Pm[path[-1]])
    return path[::-1]
def smooth_closed(pts,s):
    pts=np.array(pts,np.float32); n=len(pts); k=int(3*s)|1; r=k; pad=np.concatenate([pts[-r:],pts,pts[:r]]); g=np.exp(-np.arange(-r,r+1)**2/(2*s*s)); g/=g.sum()
    return np.stack([np.convolve(pad[:,i],g,'same')[r:r+n] for i in(0,1)],1)
def colour_field(rgb2):
    s=cv2.GaussianBlur((rgb2.max(-1)-rgb2.min(-1)).astype(np.float32),(0,0),1.0)
    return cv2.Sobel(s,cv2.CV_32F,1,0,ksize=3)/8,cv2.Sobel(s,cv2.CV_32F,0,1,ksize=3)/8
def outline(name,gx,gy,sx=None,sy=None):
    pts=[list(p) for p in S[name]]; n=len(pts); out=[]
    # points between two painted segments slide onto the edge first (no little spikes)
    for i in range(n):
        x,y,f=pts[i]; px_,py_,pf=pts[i-1]; X,Y,_=pts[(i+1)%n]
        if f in 'ers' and pf in 'ers':
            v1=np.array([x-px_,y-py_]); v2=np.array([X-x,Y-y]); v1/=np.linalg.norm(v1); v2/=np.linalg.norm(v2)
            if v1@v2<.35: continue                       # a tip: keep it
            d=v1+v2; d/=np.linalg.norm(d); sg=-1 if f=='r' else 1; GX,GY=(sx,sy) if f=='s' else (gx,gy); c=(x*K+.5*(K-1),y*K+.5*(K-1)); best=None
            for r in np.arange(-7,7.1,.5):
                qx,qy=c[0]-d[1]*r,c[1]+d[0]*r; ix,iy=int(round(qx)),int(round(qy))
                g=sg*(GX[iy,ix]*(-d[1])+GY[iy,ix]*d[0])-.0009*abs(r)
                if best is None or g>best[0]: best=(g,qx,qy)
            pts[i][0]=(best[1]-.5*(K-1))/K; pts[i][1]=(best[2]-.5*(K-1))/K
    # corners (tips) are kept: smooth only between them
    for i in range(n):
        x,y,f=pts[i]; X,Y,_=pts[(i+1)%n]
        a=(x*K+.5*(K-1),y*K+.5*(K-1)); b=(X*K+.5*(K-1),Y*K+.5*(K-1))
        if f in 'ers': seg=wire(sx if f=='s' else gx,sy if f=='s' else gy,a,b,-1 if f=='r' else 1)
        else:
            m=max(2,int(np.hypot(b[0]-a[0],b[1]-a[1])/2)); seg=[(a[0]+(b[0]-a[0])*j/m,a[1]+(b[1]-a[1])*j/m) for j in range(m)]
        out+=[(p[0],p[1]) for p in (seg[:-1] if f in 'ers' else seg)]
    return smooth_closed(out,1.4)
def mask_of(poly,shape,ss=4):
    x0,y0=np.floor(poly.min(0)).astype(int)-2; x1,y1=np.ceil(poly.max(0)).astype(int)+3
    x0=max(x0,0);y0=max(y0,0);x1=min(x1,shape[1]);y1=min(y1,shape[0])
    big=np.zeros(((y1-y0)*ss,(x1-x0)*ss),np.uint8); p=((poly-[x0,y0]+.5)*ss-.5)
    cv2.fillPoly(big,[np.round(p*16).astype(np.int32)],255,cv2.LINE_8,4)
    m=np.zeros(shape,np.float32); m[y0:y1,x0:x1]=cv2.resize(big,(x1-x0,y1-y0),interpolation=cv2.INTER_AREA).astype(np.float32)/255
    return m
if __name__=='__main__':
    W='../work/'; src=sys.argv[1] if len(sys.argv)>1 else W+'x2-open.png'
    if os.path.exists(src): im=cv2.imread(src,-1)[...,::-1].astype(np.float32); im/=65535 if im.max()>300 else 255
    else: im=cv2.resize(cv2.imread(W+'in-open.png')[...,::-1],None,fx=2,fy=2,interpolation=cv2.INTER_CUBIC).astype(np.float32)/255; print('uses the plain enlargement')
    gx,gy=edge_field(im); sx,sy=colour_field(im); ol={}
    import time; t=time.time()
    for n in ORDER: ol[n]=outline(n,gx,gy,sx,sy)
    print('wires',round(time.time()-t,1)); np.savez(W+'outlines.npz',**ol)
    a=cv2.resize(cv2.imread(W+'in-open-a.png',0),None,fx=2,fy=2,interpolation=cv2.INTER_CUBIC).astype(np.float32)/255
    vis=(im*a[...,None]+np.array([.25,.38,.25],np.float32)*(1-a[...,None])); vis=(np.clip(vis,0,1)*255).astype(np.uint8).copy()
    rng=np.random.RandomState(3); cov=np.zeros(a.shape,np.float32)
    for i,n in enumerate(ORDER):
        m=mask_of(ol[n],a.shape); cov=np.maximum(cov,m)
        col=tuple(int(c) for c in [(255,0,0),(0,90,255),(0,160,0),(200,0,200),(0,0,0),(255,120,0)][i%6]); cv2.polylines(vis,[np.round(ol[n]*8).astype(np.int32)],True,col,1,cv2.LINE_AA,3)
    miss=(a>.3)&(cov<.5); print('art px not in any part:',int(miss.sum())//4); vis[miss]=(255,255,0)
    cv2.imwrite(W+'outl.png',vis[...,::-1])
