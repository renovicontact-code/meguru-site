"""textures with relief: every layer as 8-bit planes (r g b a | nx ny tr) at 2 px per art px, saved in art/"""
import os,sys,pickle,numpy as np,cv2
cv2.setNumThreads(2)
H=os.path.dirname(os.path.abspath(__file__)); W=H+'/../work/'; OUT=H+'/../art/'
from shapes import ORDER
K=2
# rounding: radius of the soft edge in art px, how round (0..1), strength of the fine relief
ROUND={'BODY':(95,1.0,.5),'HEAD':(60,.55,.35),'TUFT':(38,.8,.5),'ARM_L':(44,1.,.45),'ARM_R':(42,1.,.45),'LEG_L':(75,1.,.5),'LEG_R':(60,1.,.5),'TAIL':(46,.95,.5),'CURL_L':(26,.8,.5),'CURL_R':(18,.8,.5),'L_K':(34,.55,.6),'R_K':(34,.55,.6)}
FE=(26,.6,.55)
ROOT={'L_A':(330,270),'L_B':(330,245),'L_C':(340,305),'L_D':(370,358),'L_E':(390,380),'L_F':(405,390),'L_G':(425,400),'L_H':(455,440),'L_I':(500,445),'L_J':(535,455),
      'R_A':(1020,295),'R_B':(1030,265),'R_C':(985,333),'R_D':(987,360),'R_E':(960,396),'R_F':(942,426),'R_G':(917,450),'R_H':(888,466),'R_I':(855,483),'R_J':(812,500)}
TIP={'L_A':(147,10),'L_B':(210,62),'L_C':(42,147),'L_D':(17,302),'L_E':(67,437),'L_F':(148,534),'L_G':(272,628),'L_H':(335,660),'L_I':(385,642),'L_J':(358,685),
     'R_A':(1205,22),'R_B':(1168,87),'R_C':(1308,165),'R_D':(1343,329),'R_E':(1296,457),'R_F':(1222,551),'R_G':(1087,686),'R_H':(993,669),'R_I':(931,684),'R_J':(884,662)}
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def relief(n,rgb,a,x0=0):
    R,rnd,fine=ROUND.get(n,FE); q=4                       # at half a px per art px
    h,w=a.shape; am=cv2.resize(a,(max(w//q,8),max(h//q,8)),interpolation=cv2.INTER_AREA); pad=8; m=np.pad((am>.5).astype(np.uint8),pad)
    if n=='ARM_L':                                          # the arm goes on into the chest: no rounding at its soft end
        c=pad+int(round((566*K-x0)/q)); m[:,c:]=m[:,c:c+1]
    d=cv2.distanceTransform(m,cv2.DIST_L2,5)*(q/K)          # art px to the edge
    t=np.clip(d/R,0,1); z=np.sqrt(np.maximum(1-(1-t)**2,0))*R*rnd; z=cv2.GaussianBlur(z,(0,0),max(R*.10,1.5)/(q/K))[pad:-pad,pad:-pad]
    z=cv2.resize(z,(w,h),interpolation=cv2.INTER_CUBIC); z=cv2.GaussianBlur(z,(0,0),4)
    gx=cv2.Sobel(z,cv2.CV_32F,1,0,ksize=3)/8*K; gy=cv2.Sobel(z,cv2.CV_32F,0,1,ksize=3)/8*K
    L=rgb@np.array([.3,.55,.15],np.float32); wgt=np.clip(a,0,1); bl=lambda s: cv2.GaussianBlur(L*wgt,(0,0),s)/np.maximum(cv2.GaussianBlur(wgt,(0,0),s),1e-3)
    f=(bl(1.6)-bl(14))*fine*13.                              # light lines stand out, dark grooves lie deeper
    if n=='HEAD': f*=.55
    fx=cv2.Sobel(f,cv2.CV_32F,1,0,ksize=3)/8*K; fy=cv2.Sobel(f,cv2.CV_32F,0,1,ksize=3)/8*K
    if n=='HEAD': k=flat(w,h); fx*=1-k; fy*=1-k
    lim=lambda g,c: c*np.tanh(g/c)
    X=-(lim(gx,2.2)+lim(fx,.55)); Y=-(lim(gy,2.2)+lim(fy,.55)); il=1/np.sqrt(X*X+Y*Y+1); return X*il,Y*il,il,z
PX,PY=556*K,204*K                                            # origin of the face patch of face.py
def flat(w,h,x0=902,y0=45):
    """1 where drawing must not turn into relief: eyes, brows, nostrils, mouth (points of the face patch)"""
    m=np.zeros((h,w),np.uint8); o=np.array([PX-HX,PY-HY]);
    for p in ([(60,150),(84,124),(122,108),(165,118),(215,140),(250,190),(255,250),(236,296),(190,300),(110,276),(74,240),(70,180)],[(386,320),(392,280),(425,236),(478,218),(520,232),(560,240),(582,275),(585,320),(540,350),(500,380),(450,382),(396,360)],
              [(140,80),(190,60),(250,80),(276,142),(236,110),(190,84)],[(425,192),(470,148),(520,160),(558,206),(520,190),(460,182)],[(204,316),(236,334),(300,350),(380,380),(350,420),(300,458),(260,458),(214,410)],[(280,298),(292,298),(302,318),(290,316)],[(332,334),(350,318),(360,330),(346,338)]):
        cv2.fillPoly(m,[(np.array(p)+o).round().astype(np.int32)[:,None]],255)
    return cv2.GaussianBlur(cv2.dilate(m,np.ones((5,5),np.uint8)).astype(np.float32)/255,(0,0),3)
def trans(n,rgb,a,x0,y0):
    h,w=a.shape; yy,xx=np.mgrid[0:h,0:w].astype(np.float32); X=(xx+x0+.5)/K-.5; Y=(yy+y0+.5)/K-.5
    mx=rgb.max(-1); mn=rgb.min(-1); sat=cv2.GaussianBlur((mx-mn)/np.maximum(mx,.05),(0,0),5)
    if n in ROOT:
        r=np.array(ROOT[n],float); t=np.array(TIP[n],float); s=np.hypot(X-r[0],Y-r[1])/np.hypot(*(t-r)); return .25+.75*smooth(.25,.95,s)
    if n in('L_K','R_K'): S=(592,515) if n=='L_K' else (770,515); s=np.hypot(X-S[0],Y-S[1]); return .08+.5*smooth(190,430,s)
    if n=='TAIL': return .75*smooth(.10,.24,sat)
    if n=='HEAD':
        e=smooth(118,190,np.hypot((X-692)*.95,(Y-330)*1.0)); return .8*smooth(.11,.22,sat)*e
    if n in('TUFT','CURL_L','CURL_R'): return .45*smooth(.10,.25,sat)
    return np.zeros_like(a)
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True); d=pickle.load(open(W+'layers.pkl','rb'))['layers']; meta={}
    for n in ORDER:
        l=d[n]
        if n=='HEAD':
            HX,HY=int(l['x0']),int(l['y0']); m=np.zeros(l['a'].shape,np.uint8); q=np.array([(284,52),(306,52),(304,116),(284,116)])+(PX-HX,PY-HY); cv2.fillPoly(m,[q.astype(np.int32)[:,None]],1)
            y,x=slice(PY-HY+30,PY-HY+140),slice(PX-HX+260,PX-HX+330); g=(np.clip(l['rgb'][y,x],0,1)*255+.5).astype(np.uint8); g=cv2.inpaint(g,m[y,x],5,cv2.INPAINT_TELEA).astype(np.float32)/255; k=cv2.GaussianBlur(m[y,x].astype(np.float32),(0,0),1.5)[...,None]; l['rgb']=l['rgb'].copy(); l['rgb'][y,x]=l['rgb'][y,x]*(1-k)+g*k
        X,Y,Z,z=relief(n,l['rgb'],l['a'],int(l['x0'])); tr=trans(n,l['rgb'],l['a'],l['x0'],l['y0']); al=np.clip(l['a'],0,1); al=np.where(al<.012,0,al)
        cv2.imwrite(OUT+n+'.png',(np.dstack([np.clip(l['rgb'],0,1)[...,::-1],al])*255+.5).astype(np.uint8),[cv2.IMWRITE_PNG_COMPRESSION,4])
        cv2.imwrite(OUT+n+'-n.png',(np.dstack([tr,Y*.5+.5,X*.5+.5])*255+.5).astype(np.uint8),[cv2.IMWRITE_PNG_COMPRESSION,4]); meta[n]=(int(l['x0']),int(l['y0']))
    pickle.dump(meta,open(OUT+'meta.pkl','wb')); print('ok',sum(os.path.getsize(OUT+f) for f in os.listdir(OUT))//1024,'kB')
