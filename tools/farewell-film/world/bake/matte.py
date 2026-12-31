"""how much sky shows through at every pixel above the horizon, and clean leaf colours without any sky in them"""
import numpy as np, cv2, sys
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from fill import pushpull
cv2.setNumThreads(2)
T=__import__('os').environ['FILM'] + '/world/tmp/'
def lin(v): return np.where(v<=0.04045,v/12.92,((np.maximum(v,0)+0.055)/1.055)**2.4).astype(np.float32)
def enc(v): v=np.clip(v,0,None); return np.where(v<=0.0031308,v*12.92,1.055*np.power(np.maximum(v,1e-9),1/2.4)-0.055).astype(np.float32)
if __name__=='__main__':
    H=640*3; I=lin(np.load(T+'base.npy',mmap_mode='r')[:H].astype(np.float32)/65280.0); W=I.shape[1]
    z=np.load(T+'sky_full.npz'); sky=np.clip(z['base']+z['res'],0,1); yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
    S=lin(cv2.remap(sky,((xx+.5)/3+80)*2-.5,((yy+.5)/3+60)*2-.5,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE))
    core=np.load(T+'sky_corefull.npy')
    d=cv2.distanceTransform((~core).astype(np.uint8),cv2.DIST_L2,5)
    fg=(~core)&(d>3.2)
    def nb(img,m,s):
        w=cv2.GaussianBlur(m,(0,0),s); return cv2.GaussianBlur(img*(m if img.ndim==2 else m[...,None]),(0,0),s),w
    m=fg.astype(np.float32); F=np.zeros_like(I); Wt=np.zeros((H,W),np.float32)
    for s,g in ((2.0,1.0),(4.0,.05),(9.0,.002),(24.0,1e-4)):
        a,w=nb(I,m,s); F+=a*g; Wt+=w*g
    F/=np.maximum(Wt,1e-12)[...,None]; F=np.where(Wt[...,None]>1e-9,F,0.03)
    b=I[...,2]; Sb=S[...,2]; Fb=np.minimum(F[...,2],0.55*Sb)
    t=(b-Fb)/np.maximum(Sb-Fb,.05)
    # a second opinion from all three channels
    D=S-F; t3=((I-F)*D).sum(2)/np.maximum((D*D).sum(2),.02)
    t=np.clip(0.75*t+0.25*t3,0,1)
    t=np.where(d>3.2,0,t)                      # grey-blue highlights on leaves stay solid
    t=np.clip((t-.06)/.86,0,1)
    a=1-t
    # premultiplied leaf colour: exact where the leaf is nearly solid, the clean inner colour in the thin rim
    P=np.clip(I-t[...,None]*S,0,None); w=np.clip((a-.55)/.4,0,1)[...,None]; clean=a[...,None]*F
    P=np.where(a[...,None]>=.999,I,P*w+clean*(1-w)); P=np.minimum(P,clean*1.8+.004+(a[...,None]>.9)*9)
    np.savez(T+'matte.npz',a=(a*65535+.5).astype(np.uint16),P=P.astype(np.float16)); np.save(T+'S3072.npy',S.astype(np.float16))
    back=P+(1-a)[...,None]*S; e=np.abs(enc(back)-enc(I)); print('rebuild error mean %.4f  p99 %.4f'%(e.mean(),np.percentile(e,99)))
    def show(n,x0,y0,x1,y1,z,bg):
        s=np.s_[int(y0*3):int(y1*3),int(x0*3):int(x1*3)]; o=P[s]+(1-a[s])[...,None]*np.array(bg,np.float32); q=np.concatenate([enc(I[s]),enc(o),enc(back[s])],1)
        q=cv2.resize(q,None,fx=z,fy=z,interpolation=cv2.INTER_CUBIC); cv2.imwrite(T+n+'.png',(q[...,::-1]*255).clip(0,255).astype(np.uint8))
    show('k1',400,320,540,440,1.7,(.9,.1,.6)); show('k2',700,100,860,240,1.5,(.9,.1,.6)); show('k3',60,140,200,260,1.7,(.9,.1,.6)); show('k4',60,300,240,460,1.35,(.9,.1,.6)); show('k5',560,520,800,600,1,(.9,.1,.6)); show('k6',800,400,950,520,1.6,(.9,.1,.6))
