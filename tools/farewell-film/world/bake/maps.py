"""maps of the SET at 1.5 px per art px: grass, sunlight on it, tufts, pond, moving plants; and the little tree in the planter as a sprite"""
import numpy as np, cv2, sys
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from matte import lin,enc; from contour import raster,snap; from fill import inpaint,pushpull
cv2.setNumThreads(2); T=__import__('os').environ['FILM'] + '/world/tmp/'; K=3; Y0,Y1=600,1536; S=1.5; W=1536; H=1404
z=np.load(T+'set2.npz'); E=z['E'].astype(np.float32)/65535; L3=lin(E); L=cv2.resize(L3,(W,H),interpolation=cv2.INTER_AREA)
xx=(np.arange(W)+.5)/S; yy=(np.arange(H)+.5)/S+Y0; X,Y=np.meshgrid(xx,yy); X=X.astype(np.float32); Y=Y.astype(np.float32)
def poly(p,soft=0.0): return raster(np.array(p,float)*S-.5-[0,Y0*S],W,H,soft=soft)
def ell(cx,cy,rx,ry): a=np.linspace(0,2*np.pi,90)[:-1]; return [(cx+rx*np.cos(q),cy+ry*np.sin(q)) for q in a]
P=lambda x0,y0,s,t:[(x0+float(q.split(',')[0])/s,y0+float(q.split(',')[1])/s) for q in t.split()]
# ---- pond
water=P(190,895,4.8,'172,335 205,268 260,240 335,210 405,182 510,157 610,142 700,133 790,135 880,140 1000,147 1080,157 1190,185 1260,214 1320,247 1343,275 1333,318 1308,343 1258,363 1248,384 1170,403 1150,416 1042,418 1028,430 950,430 860,438 835,448 770,443 690,458 640,441 565,453 520,438 430,443 420,428 290,418 245,398 192,363')
pond=poly(water,1.0)
# ---- grass
lawnp=poly([(0,985),(30,975),(60,962),(85,928),(110,917),(158,905),(300,904),(860,913),(885,926),(955,924),(1024,924),(1024,1536),(0,1536)])
out=np.maximum.reduce([poly(ell(345,958,154,51)),poly(ell(699,974,98,46)),poly([(735,1010),(745,985),(765,965),(772,932),(800,932),(838,948),(852,975),(846,1002),(820,1017),(760,1019)]),
  poly([(797,1153),(850,1138),(893,1106),(910,1088),(880,1077),(836,1073),(835,1060),(880,1041),(915,1028),(932,1000),(1024,980),(1024,1215),(960,1182),(872,1177)]),
  poly([(738,1536),(746,1500),(773,1464),(824,1441),(820,1430),(843,1394),(878,1369),(930,1364),(1024,1362),(1024,1536)]),
  poly([(12,1062),(58,1035),(152,1038),(156,1056),(122,1072),(117,1088),(58,1086),(16,1077)])])
r,g,b=L[...,0],L[...,1],L[...,2]; mx=L.max(2); sat=(mx-L.min(2))/np.maximum(mx,1e-4); ok=((sat>.55)&(g>.62*r)&(g>1.25*b)).astype(np.float32)
ok=cv2.GaussianBlur(cv2.medianBlur((ok*255).astype(np.uint8),9).astype(np.float32)/255,(0,0),1.0); grass=np.clip(ok*1.4-.2,0,1)*lawnp*(1-out); grass=cv2.GaussianBlur(cv2.erode(grass,np.ones((3,3))),(0,0),1.5)
# ---- sunlight on the grass
lum=(L*[.35,.6,.05]).sum(2).astype(np.float32); w=grass+1e-4
def nb(v,sx,sy): return cv2.GaussianBlur(v*w,(0,0),sigmaX=sx,sigmaY=sy)/cv2.GaussianBlur(w,(0,0),sigmaX=sx,sigmaY=sy)
low=nb(lum,4.5,2.4)
ys=(Y-700)/482; sh=np.interp(Y,[905,1000,1250,1400,1536],[.088,.092,.082,.062,.050]).astype(np.float32); li=np.interp(Y,[905,1000,1250,1400,1536],[.42,.46,.49,.40,.36]).astype(np.float32)
M=np.clip((low-sh)/(li-sh),0,1.15).astype(np.float32)
hp=np.clip(lum/np.maximum(nb(lum,3.0,2.2),1e-3),.35,3.0)
# ---- the late light: the same streaks, longer; they run towards a far point on the right
VX,VY=2100.,870.; dx=VX-X; dy=VY-Y; n=np.hypot(dx,dy); dx/=n; dy/=n
Mw=cv2.GaussianBlur(M,(0,0),sigmaX=2,sigmaY=1.2); acc=np.zeros_like(M); wt=0
for q in np.linspace(-1,1,41):
    g=np.exp(-.5*(q/.5)**2); o=q*105*ys; acc+=g*cv2.remap(Mw,((X+dx*o)*S-.5).astype(np.float32),((Y+dy*o-Y0)*S-.5).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE); wt+=g
acc/=wt
rng=np.random.default_rng(5)
def noise(a,b,seed,nn=256):
    """smooth random field with about even spread 0..1, period 256 cells"""
    r=np.random.default_rng(seed).random((nn,nn),np.float32); u=np.mod(a,nn); v=np.mod(b,nn); r=np.pad(r,3,mode='wrap'); return cv2.remap(r,(u+3).astype(np.float32),(v+3).astype(np.float32),cv2.INTER_CUBIC)
pa=(X-512)/np.maximum(ys,.05); pb=482*np.log(np.maximum(ys,.05))                     # coordinates on the ground (art px at the actors' distance)
edge=noise(pa/22,pb/7,1)*.6+noise(pa/8,pb/4,2)*.4
late=np.clip((acc-.16)/(.52-.16),0,1); late=late*late*(3-2*late)*.92
# the streak in which the feather comes to rest
fx,fy=545.,1178.; ux=VX-fx; uy=VY-fy; m=np.hypot(ux,uy); ux/=m; uy/=m; al=(X-fx)*ux+(Y-fy)*uy; cr=(Y-fy)-(X-fx)*uy/ux
half=11.5*np.interp(al,[-230,-150,0,190,330],[.35,.8,1.0,1.05,.5]); prof=np.clip(1-np.abs(cr+2.5+(edge-.5)*9)/half,0,1); prof=np.clip(prof*1.9,0,1); ends=np.clip((al+225+edge*70)/90,0,1)*np.clip((345-al+edge*60)/120,0,1); st=prof*prof*(3-2*prof)*ends
# keep the streak apart: a little shade on both sides of it
calm=np.exp(-.5*((cr+2.5)/26)**2)*np.clip(1-np.abs(al-30)/300,0,1); late=late*(1-.62*calm); late=np.maximum(late,st)
late=cv2.GaussianBlur(late,(0,0),sigmaX=1.6,sigmaY=.9)*np.minimum(1,grass*1.2)
k=np.array([11.5,5.2,3.2],np.float32)
def light(Mn): return (1+Mn[...,None]*(k-1))/(1+M[...,None]*(k-1))
r1=noise(pa/8.5,pb/6.5,11); r2=noise(pa/8.5,pb/6.5,12); bl=noise(pa/2.6,pb/5.0,13)*.6+noise(pa/1.5,pb/3.2,14)*.4
def norm(v):
    o=np.argsort(np.argsort(v[::3,::3].ravel())); lo=np.sort(v[::3,::3].ravel()); return np.interp(v,lo,np.linspace(0,1,len(lo))).astype(np.float32)
r1=norm(r1); r2=norm(r2); bl=norm(bl)
# ---- plants that move: strength grows with the height above the root
def plant(p,yb,h,soft=6,pw=1.0): return poly(p,soft*S)*np.clip((yb-Y)/h,0,1)**pw
flex=np.maximum.reduce([plant([(-30,770),(60,790),(100,800),(158,815),(158,908),(120,915),(85,930),(55,958),(-30,985)],965,150,5),
  plant([(882,832),(945,832),(1000,800),(1000,915),(885,918),(868,905),(872,870)],918,80,4),plant([(738,1004),(752,985),(772,965),(778,936),(805,936),(842,950),(846,985),(835,1008),(790,1014)],1014,75,4),
  plant([(935,1110),(960,1085),(985,1070),(1030,1085),(1030,1190),(990,1180),(950,1150)],1190,110,5)])
flex*=1-poly([(150,600),(163,600),(163,895),(150,895)],1.0)
# ---- patches of sun on wall, posts, roof and stones
hs=np.where(grass>.2,0,1).astype(np.float32); lo2=cv2.GaussianBlur(lum,(0,0),14); dap=np.clip((cv2.GaussianBlur(lum,(0,0),1.6)-lo2*1.12)/(lo2*.6+.03),0,1)*(1-grass)*(1-pond)
# the reflections in the pond that may glitter: the bright sky
gl=np.clip((cv2.GaussianBlur(L[...,2],(0,0),1.0)-.10)/.35,0,1)*pond
np.savez(T+'maps.npz',**{n:v.astype(np.float16) for n,v in dict(grass=grass,M=M,late=late,hp=hp,r1=r1,r2=r2,bl=bl,flex=flex,dap=dap,pond=pond,gl=gl).items()})
o=enc(L*np.where(grass[...,None]>0,1+(light(late)-1)*grass[...,None],1)); cv2.imwrite(T+'y3.png',(o[300:][...,::-1]*255).clip(0,255).astype(np.uint8)); cv2.imwrite(T+'y4.png',(np.concatenate([late[300:],flex[300:]],1)[::2,::2]*255).clip(0,255).astype(np.uint8))
# ---- the little tree as a sprite; the picture behind it is completed
q=lambda t:np.array(P(590,850,4.8,t))
tree=[q(t) for t in ('420,66 440,80 470,100 500,130 515,160 520,190 522,230 505,215 480,200 455,180 435,150 428,110','660,92 640,125 620,150 590,175 555,188 530,205 520,232 522,190 530,155 550,120 580,100 615,94',
 '312,230 340,210 380,200 420,207 455,232 475,262 478,272 440,272 400,265 365,250 340,235','530,245 560,230 600,213 640,210 680,222 720,252 680,245 655,262 620,272 580,272 555,262 545,250',
 '505,238 522,238 518,330 521,345 514,506 498,506 502,345 500,330 508,300','474,260 485,275 500,320 512,340 505,342 492,318 477,285','560,268 548,285 528,315 518,335 513,325 530,300 550,270')]
bx=(640,852,752,966); c=np.s_[(bx[1]-Y0)*K:(bx[3]-Y0)*K,bx[0]*K:bx[2]*K]; e=E[c]; a=np.zeros(e.shape[:2],np.float32); stem=a.copy(); leaf=a.copy()
lr,lg,lb=[cv2.GaussianBlur(lin(e)[...,c],(0,0),.7) for c in range(3)]; key=np.minimum(np.clip((lg/np.maximum(lr,1e-4)-.66)/.14,0,1),np.clip((lg/np.maximum(lb,1e-4)-1.9)/.9,0,1))*np.clip((lg-.05)/.05,0,1)
for i,t in enumerate(tree):
    v=(t-[bx[0],bx[1]]); m0=raster(v*K-.5,e.shape[1],e.shape[0],soft=0)
    if i<4:
        near=cv2.dilate((m0>.5).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9))).astype(np.float32); inner=cv2.erode((m0>.5).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9))).astype(np.float32)
        m=np.maximum(key*near,inner); lowg=(np.mgrid[0:e.shape[0],0:1][0]/K+bx[1]>905)          # in front of the lawn the colour says nothing: the outline counts
        m=np.where(lowg,m0,m); m=cv2.medianBlur((m*255).astype(np.uint8),5).astype(np.float32)/255; m=cv2.GaussianBlur(m,(0,0),.8)
    else: m=raster(v*K-.5,e.shape[1],e.shape[0],soft=.8)
    a=np.maximum(a,m)
    if i>=4: stem=np.maximum(stem,m)
    else: leaf=np.maximum(leaf,m)
hole=cv2.dilate((a>.02).astype(np.uint8),np.ones((5,5),np.uint8))>0; hole[(955-bx[1])*K:]=0; f=pushpull(e,1-hole.astype(np.float32))
core=(a>.97).astype(np.float32); w=cv2.GaussianBlur(core,(0,0),1.8); ex=cv2.GaussianBlur(e*core[...,None],(0,0),1.8)/np.maximum(w,1e-4)[...,None]; col=np.where((a>.97)[...,None],e,np.where((w>.02)[...,None],ex,e)); col=np.where(((stem>.02)&(leaf<.3))[...,None],e,col)
np.savez(T+'tree.npz',P=(lin(col)*a[...,None]).astype(np.float16),a=a.astype(np.float16),box=bx); E2=E.copy(); E2[c]=np.where(hole[...,None],f,e); np.save(T+'set_clean.npy',(E2.clip(0,1)*65535+.5).astype(np.uint16))
cv2.imwrite(T+'y5.png',cv2.resize((np.concatenate([e,col*a[...,None]+(1-a[...,None])*np.array([.9,.1,.6]),E2[c]],1)[...,::-1]*255).clip(0,255).astype(np.uint8),None,fx=1.6,fy=1.6,interpolation=cv2.INTER_CUBIC))
