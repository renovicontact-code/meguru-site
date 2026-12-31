"""second pass over the SET: the lawn under the front bushes is grown from real grass (detail and light apart, so that sun streaks
run on and fade out naturally), and the strip that the trunk hides continues what stands beside it"""
import numpy as np, cv2, sys, time
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from matte import lin,enc; from fill import pushpull; from contour import raster
cv2.setNumThreads(2); T=__import__('os').environ['FILM'] + '/world/tmp/'; K=3; Y0=600; t0=time.time()
z=np.load(T+'set.npz'); E=z['E'].astype(np.float32)/65535; A=z['a']; H,W=A.shape
base=np.load(T+'base.npy',mmap_mode='r')
# ---- the lawn
ya,yb=1120,1536; c=np.s_[(ya-Y0)*K:(yb-Y0)*K]; O=base[ya*K:yb*K].astype(np.float32)/65280.0; L=lin(O); h=(yb-ya)*K
X=((np.arange(W)+.5)/K)[None].repeat(h,0).astype(np.float32); Y=((np.arange(h)+.5)/K+ya)[:,None].repeat(W,1).astype(np.float32)
P=lambda p:raster(np.array(p,float)*K-.5-[0,ya*K],W,h,soft=0)>.5
HL=P([(-9,1184),(14,1184),(36,1196),(77,1208),(84,1258),(112,1258),(168,1268),(200,1295),(259,1299),(296,1337),(306,1378),(309,1402),(317,1427),(335,1477),(350,1504),(356,1548),(-9,1548)])
HR=P([(1040,1230),(998,1230),(951,1242),(936,1273),(927,1298),(920,1308),(913,1328),(887,1347),(907,1368),(895,1387),(873,1409),(880,1440),(864,1452),(860,1480),(848,1494),(808,1510),(822,1548),(1040,1548)])
hole=HL|HR; w=(~hole).astype(np.float32)
rock=P([(738,1548),(746,1500),(773,1464),(824,1441),(820,1430),(843,1394),(878,1369),(930,1364),(1040,1362),(1040,1548)])|P([(870,1040),(1040,1040),(1040,1225),(960,1200),(872,1190),(790,1160)]); wg=w*(~rock)+1e-5
def nb(v,m,sx,sy): return cv2.GaussianBlur(v*m[...,None] if v.ndim==3 else v*m,(0,0),sigmaX=sx,sigmaY=sy)/(cv2.GaussianBlur(m,(0,0),sigmaX=sx,sigmaY=sy)[...,None] if v.ndim==3 else cv2.GaussianBlur(m,(0,0),sigmaX=sx,sigmaY=sy))
lp=nb(L,wg,9,5); N=np.clip(L/np.maximum(lp,1e-4),.2,4.0)
# fallen leaves are single things: they must not appear twice
orange=((O[...,0]>O[...,1]*1.10)&(O[...,0]>.30)&(O[...,2]<O[...,1]*.8)).astype(np.uint8); n,lab,st,_=cv2.connectedComponentsWithStats(cv2.morphologyEx(orange,cv2.MORPH_CLOSE,np.ones((5,5),np.uint8))); big=np.isin(lab,[i for i in range(1,n) if st[i,4]>150]); big=cv2.GaussianBlur(cv2.dilate(big.astype(np.uint8),np.ones((15,15),np.uint8)).astype(np.float32),(0,0),2.5)
Ns=N*(1-big[...,None])+np.roll(N,31*K,1)*big[...,None]
# light: 0 = shade, 1 = sun
kk=np.array([11.5,5.2,3.2],np.float32); sh=np.stack([np.interp(Y[:,0],[1120,1190,1300,1400,1536],v) for v in ([.0585,.0545,.0450,.0375,.0300],[.101,.0945,.081,.0685,.0555],[.0218,.0205,.0165,.0130,.0104])],1)[:,None].astype(np.float32)
g=lp[...,1]/sh[...,1]; M=np.clip((g-1)/(kk[1]-1),0,1.1); Mh=cv2.resize(M,(W//3,h//3),interpolation=cv2.INTER_AREA); hh=cv2.resize(cv2.dilate(hole.astype(np.uint8),np.ones((9,9),np.uint8)).astype(np.float32),(W//3,h//3),interpolation=cv2.INTER_AREA)>.01
rk=cv2.resize(rock.astype(np.float32),(W//3,h//3),interpolation=cv2.INTER_AREA)>.01; Mh=np.where(rk,0,Mh).astype(np.float32); Xh,Yh=np.meshgrid((np.arange(W//3)+.5),(np.arange(h//3)+.5)+ya); Xh=Xh.astype(np.float32); Yh=Yh.astype(np.float32)
dx=2100-Xh; dy=870-Yh; m=np.hypot(dx,dy); dx/=m; dy/=m; Mf=np.zeros_like(Mh); left=np.ones_like(Mh); dist=np.zeros_like(Mh); todo=hh.copy()
for q in range(2,420,2):
    sx=Xh+dx*q; sy=Yh+dy*q; o=cv2.remap(hh.astype(np.float32),sx-.5,sy-ya-.5,cv2.INTER_NEAREST,borderMode=cv2.BORDER_CONSTANT,borderValue=0); new=todo&(o<.5)
    if new.any(): v=cv2.remap(Mh,sx+dx*7-.5,sy+dy*7-ya-.5,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); Mf[new]=v[new]; dist[new]=q; todo&=~new
Mf*=np.exp(-(dist/58.)**1.6)
# the right border has no sun coming in: two calm streaks of its own keep the lawn alive
rng=np.random.default_rng(3); r=cv2.resize(rng.random((40,60),np.float32),(W//3,h//3),interpolation=cv2.INTER_CUBIC)
def streak(x,y,l,hw,s):
    ux,uy=2100-x,870-y; n=np.hypot(ux,uy); ux/=n; uy/=n; al=(Xh-x)*ux+(Yh-y)*uy; cr=(Yh-y)-(Xh-x)*uy/ux; p=np.clip(1-np.abs(cr+(r-.5)*7)/hw,0,1); p=p*p*(3-2*p); e=np.clip((l-np.abs(al)+(r-.5)*50)/(l*.55),0,1); return s*p*e*e*(3-2*e)
own=np.maximum.reduce([streak(96,1356,86,11,.50),streak(205,1470,70,10,.55),streak(40,1262,60,8,.42),streak(60,1512,50,8,.35),streak(955,1300,70,9,.45),streak(930,1420,50,9,.45),streak(975,1505,60,8,.35)]); Mf=np.maximum(Mf,own*hh)
Mh=np.where(hh,Mf,Mh); Mh=np.where(cv2.dilate(hh.astype(np.uint8),np.ones((5,5),np.uint8))>0,cv2.GaussianBlur(Mh,(0,0),1.6),Mh); Mn=cv2.resize(Mh,(W,h),interpolation=cv2.INTER_CUBIC); Mn=np.where(hole|(cv2.dilate(hole.astype(np.uint8),np.ones((9,9),np.uint8))>0),np.clip(Mn,0,1.1),M)
rat=pushpull((lp/(sh*(1+M[...,None]*(kk-1)))).clip(.4,2.5),wg*(cv2.erode((~hole).astype(np.uint8),np.ones((9,9),np.uint8))>0)); lf=sh*(1+Mn[...,None]*(kk-1))*rat
# grass from elsewhere at the same height (same perspective): mirrored for the left side, shifted for the right side
sx=np.where(X<600,744-X,X-330); fil=cv2.remap(Ns,(sx*K-.5).astype(np.float32),((Y-ya)*K-.5).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
# contrast of the blades follows the light they stand in
Ms=cv2.remap(np.where(rock,0,M).astype(np.float32),(sx*K-.5).astype(np.float32),((Y-ya)*K-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); f=np.clip(1+.95*(Mn-Ms),.55,2.0)[...,None]; fil=np.clip(1+(fil-1)*f,.2,4); new=fil*lf
d=cv2.distanceTransform((~hole).astype(np.uint8),cv2.DIST_L2,5); nz=cv2.GaussianBlur(rng.random((h,W),np.float32),(0,0),3.0); nz=(nz-nz.mean())/nz.std(); t=np.clip(1-(d-3-3.0*nz)/9.0,0,1); t=np.where(hole,1,t*t*(3-2*t))[...,None]
R=L*(1-t)+new*t; E[c]=enc(R); print('lawn %.0fs'%(time.time()-t0),flush=True)
# ---- beside the trunk: what is hidden continues what is next to it
tr=np.load(T+'masks1.npz')['trunk']; ya2,yb2=740,1006; c2=np.s_[(ya2-Y0)*K:(yb2-Y0)*K]; m=tr[ya2*K:yb2*K]>300; h2=m.shape[0]; xe=np.where(m.any(1),m.argmax(1),W).astype(np.float32)-6
xs=cv2.GaussianBlur(xe[:,None],(1,0),sigmaX=0.1,sigmaY=9)[:,0]; xs=np.minimum(xs,xe); O2=base[ya2*K:yb2*K].astype(np.float32)/65280.0
xi=np.arange(W,dtype=np.float32)[None].repeat(h2,0); yi=np.arange(h2,dtype=np.float32)[:,None].repeat(W,1); wx=cv2.resize(np.random.default_rng(8).normal(0,1,(24,90)).astype(np.float32),(W,h2),interpolation=cv2.INTER_CUBIC); wy=cv2.resize(np.random.default_rng(9).normal(0,1,(24,90)).astype(np.float32),(W,h2),interpolation=cv2.INTER_CUBIC)
into=np.clip(xi-xs[:,None],0,None); g=np.clip(into/12,0,1); sx=2*xs[:,None]-xi-1+wx*3*g; sy=yi+wy*2.4*g; ref=cv2.remap(O2,sx,sy,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
s=np.clip(into/2.0,0,1)[...,None]*(into<75*K)[...,None]; E[c2]=np.where(into[...,None]>0,ref*s+E[c2]*(1-s),E[c2]).clip(0,1)
np.savez(T+'set2.npz',E=(E.clip(0,1)*65535+.5).astype(np.uint16),a=A)
def show(n,x0,y0,x1,y1,zf): o=E[(y0-Y0)*K:(y1-Y0)*K,x0*K:x1*K]; cv2.imwrite(T+n+'.png',cv2.resize((o[...,::-1]*255).clip(0,255).astype(np.uint8),None,fx=zf,fy=zf,interpolation=cv2.INTER_AREA))
show('u1',0,1130,1024,1536,.55); show('u2',0,1150,420,1536,1.0); show('u3',860,780,1024,1040,1.6); print('done %.0fs'%(time.time()-t0))
