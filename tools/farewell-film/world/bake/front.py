"""FRONT: what hangs or stands nearer than the actors, softened by the lens (disc blur in linear light), 2 px per art px"""
import numpy as np, cv2, sys, time
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from matte import lin,enc; from contour import raster; from segment import segment,table
cv2.setNumThreads(2); T=__import__('os').environ['FILM'] + '/world/tmp/'; K=3; t0=time.time()
def disc(r):
    n=int(np.ceil(r+1)); g=np.arange(-n,n+1); s=np.linspace(-.375,.375,4); k=np.zeros((2*n+1,2*n+1),np.float32)
    for a in s:
        for b in s: q=np.hypot(g[:,None]+a,g[None]+b)/r; k+=(q<1)*(.80+.20*q*q)            # a lens draws the rim of the disc a little brighter
    k=cv2.GaussianBlur(k,(0,0),max(.6,r*.16)); return k/k.sum()
def soft(rgba,r): return cv2.filter2D(rgba,-1,disc(r),borderType=cv2.BORDER_REPLICATE)
def half(q): h,w=q.shape[:2]; return cv2.resize(q,(int(round(w*2/3)),int(round(h*2/3))),interpolation=cv2.INTER_AREA)
def save(name,rgba,lab,tab,box): np.savez(T+'front_'+name+'.npz',tex=rgba.astype(np.float16),lab=lab,tab=tab,box=np.array(box,float)); print(name,rgba.shape,'leaves',len(tab),'%.0fs'%(time.time()-t0),flush=True)
def show(n,q,bg=(.30,.42,.62)): o=enc(q[...,:3]+(1-q[...,3:])*np.array(bg,np.float32)); cv2.imwrite(T+n+'.png',(o[...,::-1]*255).clip(0,255).astype(np.uint8))
if __name__=='__main__':
    z=np.load(T+'matte.npz'); a=z['a']; P=z['P']
    # ---- upper left: everything left of the gap; the picture border is continued by reflection so that no cut can show
    x1,y1=270,270; m=raster(np.array([(-9,-9),(282,-9),(282,0),(281,12),(266,19),(262,30),(260,60),(262,100),(262,275),(-9,275)],float)*K-.5,x1*K,y1*K,soft=0)
    A=a[:y1*K,:x1*K].astype(np.float32)/65535*m; C=P[:y1*K,:x1*K].astype(np.float32)*m[...,None]; q=np.dstack([C,A]); p=54
    q=cv2.copyMakeBorder(q,p*K,0,p*K,0,cv2.BORDER_REFLECT_101); lab=segment(q[...,:3],q[...,3]); tab=table(lab,q[...,:3],q[...,3],(-.55,-.83),1/K); tab[:,[0,2]]-=p; tab[:,[1,3]]-=p
    s=half(soft(q,2.1*K)); save('ul',s,cv2.resize(lab,(lab.shape[1]//3,lab.shape[0]//3),interpolation=cv2.INTER_NEAREST),tab,(-p,-p,x1,y1)); show('g1',s)
    # ---- upper right: one hanging twig of the big tree, close to the lens
    bx=(250,50,650,225); pol=[(250,98),(330,81),(420,79),(520,70),(655,60),(655,178),(560,190),(505,197),(470,196),(440,188),(400,181),(386,212),(250,218)]
    m=raster(np.array(pol,float)*K-.5-[bx[0]*K,bx[1]*K],(bx[2]-bx[0])*K,(bx[3]-bx[1])*K,soft=1.0); c=np.s_[bx[1]*K:bx[3]*K,bx[0]*K:bx[2]*K]; A=a[c].astype(np.float32)/65535*m; C=P[c].astype(np.float32)*m[...,None]; q=np.dstack([C,A])
    n,cc,st,_=cv2.connectedComponentsWithStats((A>.25).astype(np.uint8)); keep=st[:,4]>1500; keep[0]=1; k=cv2.GaussianBlur(cv2.dilate((~keep[cc]).astype(np.uint8),np.ones((5,5),np.uint8)).astype(np.float32),(0,0),1.0); q*=(1-k)[...,None]
    lab=segment(q[...,:3],q[...,3]); tab=table(lab,q[...,:3],q[...,3],(.55,-.83),1/K); tab[:,[0,2]]+=bx[0]; tab[:,[1,3]]+=bx[1]; s=half(soft(q,1.7*K)); save('ur',s,cv2.resize(lab,(lab.shape[1]//3,lab.shape[0]//3),interpolation=cv2.INTER_NEAREST),tab,bx); show('g2',s)
    # ---- the two bushes in the lower corners
    B=np.load(T+'base.npy',mmap_mode='r')
    for name,side in (('bushL',0),('bushR',1)):
        z=np.load(T+name+'.npz'); A=z['a'].astype(np.float32)/255; b=z['box']; n,cc,st,_=cv2.connectedComponentsWithStats((A>.3).astype(np.uint8)); big=1+st[1:,4].argmax(); other=cv2.dilate(((cc!=big)&(cc>0)).astype(np.uint8),np.ones((7,7),np.uint8)); A=A*(1-other)
        L=lin(B[b[1]*K:b[3]*K,b[0]*K:b[2]*K].astype(np.float32)/65280.0); core=(A>.97).astype(np.float32); w=cv2.GaussianBlur(core,(0,0),2.0); ex=cv2.GaussianBlur(L*core[...,None],(0,0),2.0)/np.maximum(w,1e-4)[...,None]; L=np.where((A>.97)[...,None],L,np.where((w>.02)[...,None],ex,L))
        q=np.dstack([L*A[...,None],A]); p=36; q=cv2.copyMakeBorder(q,0,p*K,p*K*(1-side),p*K*side,cv2.BORDER_REFLECT_101)
        s=half(soft(q,1.9*K)); box=(b[0]-p*(1-side),b[1],b[2]+p*side,b[3]+p); save(name,s,np.zeros((2,2),np.uint16),np.zeros((1,8),np.float32),box); show('g3' if side==0 else 'g4',s,(.10,.16,.03))
