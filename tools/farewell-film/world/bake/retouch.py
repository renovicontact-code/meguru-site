"""small repairs of the crown: oddities that the painting itself has and that would catch the eye when the camera looks up"""
import numpy as np, cv2
from matte import lin, enc
def retouch(P,a,K=3,x0=250):
    P=P.copy(); a=a.copy();
    def box(ax0,ay0,ax1,ay1): return np.s_[int(ay0*K):int(ay1*K),int((ax0-x0)*K):int((ax1-x0)*K)]
    # a glassy, bluish scrap between the leaves -> a leaf in the shade
    s=box(634,200,664,232); gy=np.arange(32*K)/K+200; gx=np.arange(30*K)/K+634; al=a[s]; f=np.clip((1.12-np.hypot((gx[None]-646.6)/8.4,(gy[:,None]-219.6)/6.4))*5,0,1).astype(np.float32); dark=lin(np.array([.17,.25,.05],np.float32)); add=np.maximum(f-al,0)*(al<.98); P[s]=P[s]+add[...,None]*dark; a[s]=al+add      # its blue rims were taken for sky
    q=enc(P[s]/np.maximum(a[s],1e-3)[...,None]); h,w=q.shape[:2]; l=q@np.array([.3,.59,.11],np.float32); blue=np.clip((q[...,2]/np.maximum(q[...,1],1e-3)-.46)/.22,0,1)*(a[s]>.6)
    gx=np.arange(w)/K+634; gy=np.arange(h)/K+200; reg=np.exp(-.5*(np.maximum(np.hypot((gx[None]-648)/11,(gy[:,None]-216)/11.5)-.80,0)/.16)**2); m=cv2.GaussianBlur(cv2.dilate((blue*reg).astype(np.float32),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5))),(0,0),1.1)[...,None]
    k=np.clip((l-.22)/.55,0,1)[...,None]; leaf=np.array([.16,.235,.045])*(1-k)+np.array([.44,.53,.10])*k; q=q*(1-m)+leaf*m; P[s]=lin(np.clip(q,0,1)).astype(np.float32)*a[s][...,None]
    # a pale hairline across the big limb
    s=box(670,186,696,212); q=enc(P[s]/np.maximum(a[s],1e-3)[...,None]).astype(np.float32); h,w=q.shape[:2]; m=np.zeros((h,w),np.uint8); p=lambda x,y: (int(round((x-670)*K)),int(round((y-186)*K))); cv2.line(m,p(685.8,194.4),p(679.6,201.6),255,5)
    q=cv2.inpaint((q.clip(0,1)*255+.5).astype(np.uint8),m,6,cv2.INPAINT_TELEA).astype(np.float32)/255; rng=np.random.default_rng(5); q+=cv2.GaussianBlur(rng.normal(0,.05,q.shape[:2]).astype(np.float32),(0,0),.9)[...,None]*cv2.GaussianBlur((m>0).astype(np.float32),(0,0),1)[...,None]; P[s]=lin(np.clip(q,0,1)).astype(np.float32)*a[s][...,None]
    # a pinhole of white sky in the wood
    s=box(690,200,704,213); q=enc(P[s]/np.maximum(a[s],1e-3)[...,None]).astype(np.float32); gx=np.arange(q.shape[1])/K+690; gy=np.arange(q.shape[0])/K+200; m=((np.hypot((gx[None]-697.2)/2.6,(gy[:,None]-207.1)/2.2)<1)).astype(np.uint8)*255
    q=cv2.inpaint((q.clip(0,1)*255+.5).astype(np.uint8),m,5,cv2.INPAINT_TELEA).astype(np.float32)/255; al=a[s]; al[m>0]=1; a[s]=al; P[s]=lin(np.clip(q,0,1)).astype(np.float32)*a[s][...,None]
    return P,a
