"""takes the art apart: every layer with its own clean colours and alpha, hidden parts painted.  2 px per art px (K=2)"""
import sys,os,time,numpy as np,cv2,pickle
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
cv2.setNumThreads(2)
from shapes import S,ORDER
from cutout import edge_field,colour_field,outline,mask_of,K,W0,H0
import paintfill as pf
W=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../work/')
W2,H2=W0*K,H0*K
def load(kind='open'):
    f=W+f'x2-{kind}.png'
    if kind=='open' and os.path.exists(f):
        im=cv2.imread(f,-1)[...,::-1].astype(np.float32); return im/(65535 if im.max()>300 else 255),True
    im=cv2.resize(cv2.imread(W+f'in-{kind}.png')[...,::-1],(W2,H2),interpolation=cv2.INTER_CUBIC).astype(np.float32)/255
    return np.clip(im,0,1),False
def load_alpha():
    a1=cv2.resize(cv2.imread(W+'in-open-a.png',0),(W2,H2),interpolation=cv2.INTER_CUBIC).astype(np.float32)/255
    f=W+'x2-open-a.png'
    if os.path.exists(f):
        a=cv2.imread(f,-1); a=(a[...,0] if a.ndim==3 else a).astype(np.float32); a/=65535 if a.max()>300 else 255
        a1=np.clip(a,0,1)
    return np.clip(a1,0,1)
def dil(m,r): return cv2.dilate(m.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)))>0
def ero(m,r): return cv2.erode(m.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)))>0
def tps(src,dst,lam=0.0):
    """thin plate spline that carries src points to dst points; returns f(xy)"""
    n=len(src); d=np.hypot(src[:,None,0]-src[None,:,0],src[:,None,1]-src[None,:,1]); U=lambda r: np.where(r>0,r*r*np.log(np.maximum(r,1e-9)),0)
    A=np.zeros((n+3,n+3)); A[:n,:n]=U(d)+lam*np.eye(n); A[:n,n]=1; A[:n,n+1:]=src; A[n,:n]=1; A[n+1:,:n]=src.T
    b=np.zeros((n+3,2)); b[:n]=dst; c=np.linalg.solve(A,b)
    def f(q):
        sh=q.shape; q=q.reshape(-1,2); o=np.zeros((len(q),2))
        for i in range(0,len(q),200000):
            p=q[i:i+200000]; r=np.hypot(p[:,None,0]-src[None,:,0],p[:,None,1]-src[None,:,1]); o[i:i+200000]=U(r)@c[:n]+c[n]+p@c[n+1:]
        return o.reshape(sh)
    return f
# how far (art px) the painted contact shadow of the part above is taken away from the part below
BAND={('ARM_L','*'):8,('HEAD','BODY'):5,('HEAD','CURL_L'):4,('HEAD','CURL_R'):4,('HEAD','*'):6,('LEG_L','*'):6,('BODY','ARM_R'):3,('BODY','LEG_R'):6,('BODY','*'):4,('ARM_R','*'):8,('LEG_R','*'):5,('TAIL','*'):5,('CURL_L','*'):4,('CURL_R','*'):4,('TUFT','*'):4,('L_K','*'):2.0,('R_K','*'):2.0}
def band(up,lo): return BAND.get((up,lo),BAND.get((up,'*'),1.5))
def cut(im,a,verbose=True):
    gx,gy=edge_field(im); sx,sy=colour_field(im); M={}; ol={}
    for n in ORDER: ol[n]=outline(n,gx,gy,sx,sy); M[n]=mask_of(ol[n],a.shape)
    # the arm grows out of the chest without an edge: soft end
    yy,xx=np.mgrid[0:H2,0:W2].astype(np.float32); xx=(xx-.5)/K; yy=(yy-.5)/K
    d=(xx-588)*.93+(yy-532)*(-.20); soft=np.clip(1-(d+6)/26,0,1); soft=soft*soft*(3-2*soft); M['ARM_L']=M['ARM_L']*soft
    U=np.zeros_like(a); A={}; V={}
    for n in reversed(ORDER):
        rest=np.clip((a-U)/np.maximum(1-U,1e-3),0,1); x=np.where(U>.985,1,rest); A[n]=M[n]*x; V[n]=A[n]*(1-U); U=1-(1-U)*(1-A[n])
    # what no outline caught goes to the nearest part
    for it in range(3):
        rest=np.clip(a-U,0,1);
        if verbose: print('left over art px',round(float(rest.sum())/K/K,1))
        if rest.sum()<4: break
        best=np.zeros_like(a); idx=np.full(a.shape,-1,np.int16)
        for i,n in enumerate(ORDER):
            b=cv2.GaussianBlur(V[n],(0,0),2.5+it*2); m=b>best; best[m]=b[m]; idx[m]=i
        for i,n in enumerate(ORDER):
            add=np.where((idx==i)&(best>1e-3),rest/np.maximum(1-np.clip(U-V[n],0,1),1e-2),0); A[n]=np.clip(A[n]+add,0,1); V[n]=np.clip(V[n]+np.where(idx==i,rest,0),0,1)
        U=np.zeros_like(a)
        for n in reversed(ORDER): U=1-(1-U)*(1-A[n])
    A['L_J']=np.minimum(A['L_J'],M['L_J'])                 # no crumbs under its tip
    y_=np.interp(xx[0],[367,370,373,376,379,382,388,394,401,409],[690.7,689.8,688.9,688.1,687.5,687.1,686.8,686.8,687.1,688.]); cap=np.clip((yy-y_[None])*2+.5,0,1); on=(xx>367)&(xx<409)&(yy>676)&(yy<700); A['TAIL']=np.where(on,np.minimum(A['TAIL'],cap),A['TAIL'])     # the crest's rim runs on without a peak
    return M,A,V,ol
def bbox(m,p=6):
    ys=np.flatnonzero(m.any(1)); xs=np.flatnonzero(m.any(0)); return max(xs[0]-p,0),max(ys[0]-p,0),min(xs[-1]+p+1,m.shape[1]),min(ys[-1]+p+1,m.shape[0])
MIR=[((147,10),(1205,22)),((210,62),(1168,87)),((42,147),(1308,165)),((17,302),(1343,329)),((67,437),(1296,457)),((148,534),(1222,551)),((272,628),(1087,686)),((335,660),(993,669)),((385,642),(931,684)),((358,685),(884,662)),((254,115),(1103,143)),((219,170),(1136,198)),((187,190),(1157,257)),((440,300),(937,345)),((592,515),(770,515)),((437,384),(930,400)),((560,470),(800,480)),((235,340),(1111,350)),((379,508),(972,556)),((466,555),(890,590)),((516,583),(845,600))]
def poisson(dst,guide,mask,it=0):
    """keeps the guide's detail inside the mask, joins the border of dst without a step (membrane)"""
    diff=np.where(mask[...,None],0,dst-guide).astype(np.float32); m=pf.smooth_fill(diff,mask,~mask); return np.where(mask[...,None],guide+m,dst)
def area(pts,shape):
    return mask_of(np.array(pts,np.float32)*K+.5*(K-1),shape)
# where the skull ends under the hair
DOME=[(694,120),(694.5,143),(698.5,151),(703.5,158),(709,166),(718,163),(740,168),(770,176),(800,187),(822,198),(840,208),(850,330),(640,330),(640,120)]
# hidden parts painted with a piece of the same part: name, target area (art px), turn in degrees, middle of the source, middle of the target
CLONES=[('L_K',[(440,392),(490,400),(560,440),(625,480),(645,530),(625,600),(500,600),(470,540),(440,470)],-49.5,(425,330),(530,470)),
        ('R_K',[(700,470),(930,440),(940,600),(700,610)],50,(958,360),(850,520)),
        ('BODY',[(560,412),(780,412),(780,458),(560,458)],0,(690,488),(690,441)),
        ('BODY',[(560,360),(780,360),(780,414),(560,414)],0,(690,488),(690,392)),
        ('BODY',[(570,440),(612,440),(640,470),(640,520),(600,585),(570,585)],0,(612,625),(612,500)),
        ('BODY',[(706,430),(762,430),(762,545),(738,522),(712,492)],0,(597,585),(738,490),1),
        ('BODY',[(706,430),(762,430),(762,545),(738,522),(712,492)],0,(597,600),(736,450),1),
        ('BODY',[(530,640),(600,640),(640,690),(640,780),(530,780)],0,(612,600),(600,700)),
        ('LEG_R',[(610,660),(735,660),(720,700),(680,745),(640,800),(660,850),(610,850)],0,(700,765),(668,725)),
        ('ARM_R',[(715,510),(765,510),(760,620),(715,620)],0,(785,580),(745,570))]
def clone(J,known,al,hole,x0,y0,spec):
    _,poly,rot,cs,ct=spec[:5]; fl=-1 if len(spec)>5 else 1; h,w=hole.shape; th=np.deg2rad(rot); co,si=np.cos(th),np.sin(th)
    yy,xx=np.mgrid[0:h,0:w].astype(np.float32); X=((xx+x0-.5)/K-ct[0])*fl; Y=(yy+y0-.5)/K-ct[1]; sx=(co*X+si*Y+cs[0])*K+.5-x0; sy=(-si*X+co*Y+cs[1])*K+.5-y0
    sx=sx.astype(np.float32); sy=sy.astype(np.float32); g=cv2.remap(J.astype(np.float32),sx,sy,cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT); ok=cv2.remap(ero(known,2).astype(np.float32),sx,sy,cv2.INTER_LINEAR)>.95
    t=np.zeros((h,w),np.float32); T=area([(p[0]-x0/K,p[1]-y0/K) for p in poly],(h,w))>.5; m=ok&T&hole
    if m.sum()<50: return J,known
    out=poisson(J,g,m)
    # soft joint towards what is there already
    d=cv2.distanceTransform(m.astype(np.uint8),cv2.DIST_L2,5); k=np.clip(d/7,0,1)[...,None]; base=J
    return np.where(m[...,None],out*k+base*(1-k),J),known|m
# the row of small feathers at the wing roots: one whole feather, its tip, what stays of the upper rows, where they go (tip x y, turn, size)
ROWS={'R_K':dict(feather=[(926,512),(944,509),(958,522),(972,553),(973.5,570),(971,583),(968.6,592),(959,587.5),(949,581.5),(938,572),(928,558),(922,540)],tip=(968.6,590.),
                 upper=[(600,300),(1000,300),(1000,420),(944,548),(930,556),(905,560),(870,563),(835,565),(800,566),(765,562),(735,552),(600,520)],where=lambda X,Y,hid,old: np.maximum((X<934)*hid,((X>=930)&(X<954)&(Y>566))*(1-old)),
                 to=[(941,594,9,1.0),(913,600,15,1.02),(884,603,21,1.04),(855,603,27,1.03),(826,600,33,1.0),(798,594,39,.96),(772,586,45,.92),(748,577,51,.88)],top=536,fade=None,
                 smear=[(866,560),(890,556),(912,545),(927,543),(934,556),(930,575),(860,590)]),
      'L_K':dict(feather=[(477,529),(471,545),(466.7,556),(467.5,566),(472.5,576),(479.5,581.5),(487,586.5),(494.5,581),(500.5,574.5),(504,565),(506,552),(508,538),(508.5,527)],tip=(487,585.5),
                 upper=[(300,300),(660,300),(660,540),(640,543),(631.8,550),(621.8,556.6),(612.7,558.6),(606,557.2),(599,560.5),(592.7,561.2),(588.6,557.8),(583,555.6),(578,552.6),(574.5,548),(570,553.2),(562.7,557.8),(552.7,559.5),(544.5,558.2),(540.5,553),(537.8,547),(535,550),(300,550)],
                 where=lambda X,Y,hid,old: np.clip((X-497)/2,0,1)*np.clip((Y-526)/4,0,1)*(1-old),
                 to=[(516,592.5,-5,1.02),(543.5,596,-11,1.02),(570.5,595,-17,1.0),(596.5,590,-23,.98),(621,582,-29,.94),(643,572,-35,.9)],top=520,fade=([(500,500),(536.9,500),(536.8,533),(537.6,545),(540.2,553),(544.3,558.3),(544,575),(500,575)],537,550),smear=None)}
def small_feathers(l,R):
    """copies of one of the wing's own feathers in a row, each turned a little further, under what is painted already"""
    p=28; l['a']=np.pad(l['a'],((0,p),(0,p))); l['rgb']=np.pad(l['rgb'],((0,p),(0,p),(0,0)),mode='edge'); l['keep']=np.pad(l['keep'],((0,p),(0,p)))
    x0,y0,rgb,al,keep=l['x0'],l['y0'],l['rgb'],l['a'],l['keep']; h,w=al.shape; o=np.array([x0,y0]); P=lambda q: np.array(q,np.float32)*K+.5-o
    shape=mask_of(P(R['feather']),(h,w)); src=shape*al; src=np.minimum(src,cv2.GaussianBlur(src,(0,0),1.)*1.6); src=np.clip(src,0,1); tip=np.array(R['tip'])
    c0=(src>.97); g=pf.smooth_fill(rgb,~c0,c0); g=np.where(c0[...,None],rgb,g).astype(np.float32)      # its colours go on outside, so the turned copies keep a clean rim
    # the zigzag goes
    line=mask_of(P(R['upper']),(h,w)); kk=cv2.GaussianBlur(keep.astype(np.float32),(0,0),1.5); hid=(1-np.clip(kk*1.5,0,1)); Y,X=np.mgrid[0:h,0:w].astype(np.float32); X=(X+x0-.5)/K; Y=(Y+y0-.5)/K; reg=(R['where'](X,Y,hid,shape)*np.ones((h,w))).astype(np.float32)
    if R['fade']: fp,fy0,fy1=R['fade']; q=np.clip((fy1-Y)/(fy1-fy0),0,1); line=line*(1-mask_of(P(fp),(h,w))*(1-q*q*(3-2*q)))
    show=np.clip(reg*2,0,1); out_=np.clip(reg*2-1,0,1); al=al*(1-out_)+np.minimum(al,line)*out_
    under=np.zeros((h,w,4),np.float32); sd=1 if R is ROWS['R_K'] else -1
    for tx,ty,rot,sc in R['to']:
        t=np.deg2rad(rot); c,s_=np.cos(t)*sc,np.sin(t)*sc; a_=tip*K+.5-o; b=np.array([tx,ty])*K+.5-o; M=np.array([[c,-s_,b[0]-c*a_[0]+s_*a_[1]],[s_,c,b[1]-s_*a_[0]-c*a_[1]]])
        q=np.clip(cv2.warpAffine(g,M,(w,h),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE),0,1); qa=np.clip(cv2.warpAffine(src,M,(w,h),flags=cv2.INTER_LINEAR),0,1)[...,None]
        sh=cv2.warpAffine(cv2.GaussianBlur(src,(0,0),5),np.array([[1.,0,-3*sd],[0,1.,4]])@np.vstack([M,[0,0,1]]),(w,h))[...,None]*.16; under[...,:3]*=1-sh*np.array([.8,1.,.7],np.float32); under=np.dstack([under[...,:3]*(1-qa)+q*qa,under[...,3:]*(1-qa)+qa])
    under*=(np.clip((Y-R['top'])/6,0,1)*show)[...,None]
    # a soft shade under the upper row
    sh=cv2.GaussianBlur(np.minimum(al,line),(0,0),6)[...,None]*.22; under[...,:3]*=1-sh*np.array([.8,1.,.7],np.float32); top=al
    if R['smear'] is not None: smear=mask_of(P(R['smear']),(h,w)); smear=cv2.GaussianBlur(smear,(0,0),3)*hid; top=al*(1-smear*under[...,3])          # the smeared place inside is painted over as well
    a2=top+under[...,3]*(1-top); c2=(rgb*top[...,None]+under[...,:3]*(1-top[...,None]))/np.maximum(a2,1e-3)[...,None]; put=(a2>.004)&(reg>.004)
    l['rgb']=np.where(put[...,None],np.clip(c2,0,1),rgb).astype(np.float32); l['a']=a2.astype(np.float32); l['keep']=keep
def close_cracks(l,poly):
    """thin gaps far under other parts are closed with the colour next to them"""
    o=np.array([l['x0'],l['y0']]); T=mask_of(np.array(poly,np.float32)*K+.5-o,l['a'].shape); bad=(T>.5)&((l['a']<.985)|(l['rgb'][...,1]>l['rgb'][...,0]-.012)); g=cv2.inpaint((np.clip(l['rgb'],0,1)*255+.5).astype(np.uint8),dil(bad,3).astype(np.uint8),5,cv2.INPAINT_TELEA).astype(np.float32)/255; m=dil(bad,2); l['rgb'][m]=g[m]; l['a']=np.maximum(l['a'],T)
def barbs(l,shaft,hidden,strength=1.,seed=5,angle=24,vein=.8):
    """fine painted lines on the bare hidden part of a feather: they leave the shaft at a small angle, like on the painted ones"""
    h,w=l['a'].shape; Y,X=np.mgrid[0:h,0:w].astype(np.float32); X=(X+l['x0']-.5)/K; Y=(Y+l['y0']-.5)/K; q=np.array(shaft,np.float64); t=np.arange(len(q)); tt=np.linspace(0,len(q)-1,160)
    from numpy import interp; pts=np.stack([cv2.GaussianBlur(interp(tt,t,q[:,i])[None].astype(np.float64),(0,0),9,borderType=cv2.BORDER_REPLICATE)[0] for i in(0,1)],1); seg=np.hypot(*np.diff(pts,axis=0).T); s=np.r_[0,np.cumsum(seg)]; T=np.gradient(pts,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    best=np.full((h,w),1e9,np.float32); S_=np.zeros((h,w),np.float32); D=np.zeros((h,w),np.float32)
    for i in range(len(pts)):
        dx=X-pts[i,0]; dy=Y-pts[i,1]; r=dx*dx+dy*dy; m=r<best; best[m]=r[m]; S_[m]=(s[i]+dx*T[i,0]+dy*T[i,1])[m]; D[m]=(dx*-T[i,1]+dy*T[i,0])[m]
    a=np.deg2rad(angle); c=np.abs(D)*np.cos(a)-S_*np.sin(a)+np.where(D<0,37.3,0); al_=S_*np.cos(a)+np.abs(D)*np.sin(a); rng=np.random.RandomState(seed); n=np.zeros((h,w),np.float32)
    for per,amp in((1.5,.9),(2.6,.9),(5.5,.35)):
        N=cv2.GaussianBlur(rng.randn(64,4096).astype(np.float32),(0,0),sigmaX=2.2,sigmaY=1.1); N/=N.std(); mx=((c+400)/per*4.4)%4090; my=((al_+300)/13.)%60; n+=amp*cv2.remap(N,mx.astype(np.float32),my.astype(np.float32),cv2.INTER_LINEAR)
    n/=1.3; k=hidden[...,None]*strength; v=np.exp(-(D/.9)**2)*vein*np.clip(S_/20,0,1)*np.clip((s[-1]-S_)/60,0,1); edge=np.clip(np.abs(D)/3,0,1)
    l['rgb']=np.clip(l['rgb']+k*((np.clip(n,-1.6,2.4)*edge)[...,None]*np.array([.020,.022,.016],np.float32)+v[...,None]*np.array([.10,.09,.055],np.float32)),0,1).astype(np.float32)
def run(quick=False):
    t0=time.time(); im,sr=load(); a=load_alpha(); print('super-resolution' if sr else 'PLAIN enlargement')
    M,A,V,ol=cut(im,a); dome=mask_of(np.array(DOME,np.float32)*K+.5,a.shape); dome=np.where(M['TUFT']>.02,dome,1); A['HEAD']=np.minimum(A['HEAD'],dome)
    # the horn's edge beside and under the tuft: smooth
    R=np.maximum(area([(684,134),(716,134),(726,176),(690,176)],a.shape),cv2.dilate((M['TUFT']>.02).astype(np.float32),np.ones((9,9),np.uint8))); R=cv2.GaussianBlur(R.astype(np.float32),(0,0),4); q=cv2.GaussianBlur(A['HEAD'],(0,0),3.4); q=np.clip((q-.26)/.48,0,1); q=q*q*(3-2*q); A['HEAD']=A['HEAD']*(1-R)+q*R
    print('cut',round(time.time()-t0,1)); out={}
    # the two wings help each other: mirrored + bent
    L=np.array([p[0] for p in MIR],float); R=np.array([p[1] for p in MIR],float)
    yy,xx=np.mgrid[0:H2:4,0:W2:4].astype(np.float64); q=np.stack([(xx-.5)/K,(yy-.5)/K],-1)
    up=lambda f: cv2.resize((f*K+.5).astype(np.float32),(W2,H2),interpolation=cv2.INTER_LINEAR)
    l2r=up(tps(L,R,2000.)(q)); r2l=up(tps(R,L,2000.)(q)); wl=cv2.remap(im,l2r[...,0],l2r[...,1],cv2.INTER_CUBIC); wr=cv2.remap(im,r2l[...,0],r2l[...,1],cv2.INTER_CUBIC)
    KR=cv2.remap(V['R_K'],l2r[...,0],l2r[...,1],cv2.INTER_LINEAR); KL=cv2.remap(V['L_K'],r2l[...,0],r2l[...,1],cv2.INTER_LINEAR)
    for n in ORDER:                                       # no crumbs
        nl,lab,st,_=cv2.connectedComponentsWithStats((A[n]>.03).astype(np.uint8),connectivity=8)
        for k in range(1,nl):
            if st[k,4]<260: A[n][lab==k]=0
    for i,n in enumerate(ORDER):
        al=A[n]; x0,y0,x1,y1=bbox(al>.004,10); sl=(slice(y0,y1),slice(x0,x1)); al=al[sl]; I=im[sl].copy(); v=V[n][sl]
        # keep = pixels that show this part only
        up_=np.zeros(al.shape,bool)
        for m in ORDER[i+1:]:
            am=A[m][sl]
            if not (am>.02).any(): continue
            if m=='ARM_L' and n=='BODY':                 # soft join: the chest keeps its own paint there
                am=np.where(M['ARM_L'][sl]>.02,am,am); s=(am>.98); up_|=dil(s,3);
                rim=dil((am>.02),int(band(m,n)*K))&~(am>.02); xx_=np.arange(x0,x1)[None]/K; up_|=rim&(xx_<592); continue
            up_|=dil(am>.02,int(round(band(m,n)*K)))
        keep=(al>.02)&~up_&(v>.5*al)&(v>.02)
        if n=='L_J': keep&=~(area([(p[0]-x0/K,p[1]-y0/K) for p in [(472,560),(530,560),(530,620),(462,612)]],al.shape)>.5)&~(area([(p[0]-x0/K,p[1]-y0/K) for p in [(441,622),(460,612),(462,640),(441,634)]],al.shape)>.5)    # grey shade of its neighbours
        if n=='CURL_L': keep&=~(area([(p[0]-x0/K,p[1]-y0/K) for p in [(530,434),(553,434),(556,440),(552.5,452),(551,470),(530,470)]],al.shape)>.5)    # green line of the old background
        # colours at the soft rim against the open background: take them from just inside
        core=keep&(v>.93); rimm=(al>.004)&~core
        hole=(al>.004)&~keep
        J=np.where(core[...,None],I,0)
        base=pf.smooth_fill(I,~core,core)                 # soft continuation everywhere
        J=np.where(core[...,None],I,base); thin=keep&~core
        J[thin]=(.35*I+.65*base)[thin]
        info=''
        if hole.sum()>50 and (not n.startswith(('L_','R_')) or n in('L_K','R_K')):
            if n=='HEAD':                                 # horn from horn, forehead from skin
                X=(np.arange(x0,x1)-.5)/K; Y=(np.arange(y0,y1)-.5)/K; X,Y=np.meshgrid(X,Y)
                horn=((X-700)*.86+(Y-168)*(-.5)<6)&(Y<192)&(X<716); skin=area([(p[0]-x0/K,p[1]-y0/K) for p in [(700,290),(712,318),(735,345),(760,330),(768,300),(764,290),(800,268),(836,262),(842,275),(800,276),(775,292),(765,340),(720,345),(696,300)]],al.shape)>.5
                hn=area([(p[0]-x0/K,p[1]-y0/K) for p in [(650,130),(692,130),(708,168),(690,172),(676,186),(650,180)]],al.shape)>.5
                J=np.where((hole&horn)[...,None],pf.smooth_fill(I,~(core&hn),core&hn),J); sk=pf.smooth_fill(I,~(core&skin),core&skin); ref=np.median(I[core&skin&(Y>318)],0); f=hole&~horn&(Y<330); g_=np.clip((330-Y)/70,0,1)[...,None]; sk=sk*(1-.75*g_)+(ref*np.array([.985,.975,.975],np.float32))*.75*g_; J=np.where(f[...,None],sk,J)
                e=hole&(Y<330); s=cv2.GaussianBlur(J,(0,0),3); J=np.where(e[...,None],s,J); info='skin'
            else:
                known=core.copy()
                if n in('L_K','R_K'):
                    g,KK=(wl[sl],KR[sl]) if n=='L_K' else (wr[sl],KL[sl]); ok=ero(KK>.9,3)&hole
                    if n=='L_K': ok&=area([(p[0]-x0/K,p[1]-y0/K) for p in [(380,380),(470,380),(500,430),(520,520),(480,560),(380,560)]],al.shape)>.5
                    dd=cv2.distanceTransform(ok.astype(np.uint8),cv2.DIST_L2,5); k=np.clip(dd/8,0,1)[...,None]; p=poisson(J,g,ok); J=np.where(ok[...,None],p*k+J*(1-k),J); known|=ok
                for sp in CLONES:
                    if sp[0]==n: J,known=clone(J,known if n in('L_K','R_K') else core,al,hole&~(known&~core),x0,y0,sp)
                info='painted'
        out[n]=dict(x0=x0,y0=y0,rgb=np.clip(J,0,1).astype(np.float32),a=al.astype(np.float32),keep=keep); print(n,(int(x1-x0),int(y1-y0)),'hidden art px',int(hole.sum()/K/K),info,round(time.time()-t0,1),flush=True)
    # far under other parts the soft fill runs dry: go on with the feather's own colour
    for n,l in out.items():
        k=l['keep'];
        if k.sum()<50: continue
        mean=np.median(l['rgb'][k],0); w=np.clip((.80-l['rgb'].max(-1))/.25,0,1)*(~k); w=cv2.GaussianBlur(w.astype(np.float32),(0,0),6)*(~k)
        if n[:2] in('L_','R_') and n[2]!='K': l['rgb']=l['rgb']*(1-w[...,None])+mean*w[...,None]
    # the wing roots end in small feathers too (seen under the arms on the strong beats)
    close_cracks(out['L_K'],[(568,484),(596,493),(606,498),(606,552),(582,548),(566,520)]); close_cracks(out['L_K'],[(486,560),(503,560),(503.4,566),(500,573.5),(494,580),(486,578)])
    close_cracks(out['BODY'],[(572,492),(594,492),(597,530),(597,556),(589,550),(578,533),(571.5,518),(569.6,504)])
    # the innermost feather of the left wing: seen up to its root when the wings are up
    l=out['L_J']; kk=cv2.GaussianBlur(l['keep'].astype(np.float32),(0,0),5); barbs(l,[(372,668),(402,661),(428,646),(455,617),(482,580),(508,534),(528,486),(536,452)],np.clip(1-kk*1.6,0,1).astype(np.float32),strength=.8,vein=.45)
    for n in ROWS: small_feathers(out[n],ROWS[n])
    # the hair behind the raised arm ends in soft curved tips (seen when the arm goes down)
    l=out['CURL_L']; h_,w_=l['a'].shape; o_=np.array([l['x0'],l['y0']])
    def bow(p,c,q,n=14): t=np.linspace(0,1,n)[:,None]; return (1-t)**2*np.array(p,float)+2*t*(1-t)*np.array(c,float)+t*t*np.array(q,float)
    edge_=np.concatenate([bow((603,503.6),(596,498.6),(588,496.2)),bow((588,496.2),(578,493.6),(570,496.5)),bow((570,496.5),(563.5,499),(557.5,505)),bow((557.5,505),(558.5,497.5),(561.5,491)),bow((561.5,491),(556,488),(549.5,488.2)),bow((549.5,488.2),(539.5,488.6),(530.5,493)),
                          bow((530.5,493),(537,486.5),(541.2,477)),bow((541.2,477),(545.5,466),(547.8,455)),bow((547.8,455),(549.4,446),(553,437.2))])
    lock=np.concatenate([[(603,437),(612,470),(612,503.6)],edge_]).astype(np.float32); m=mask_of(lock*K+.5-o_,(h_,w_)); on=area([(p[0]-o_[0]/K,p[1]-o_[1]/K) for p in [(490,437),(548,436.4),(552.5,436.9),(556,438),(598,470),(603,503.6),(603,545),(490,545)]],(h_,w_))
    ok=(l['a']>.98)&(on<.02)|(l['keep']&(m>.98)); ok=ero(ok,2); g_=pf.smooth_fill(l['rgb'],~ok,ok); new=(on>.5)&~(l['keep']&(m>.98)); l['rgb'][new]=g_[new]; l['a']=l['a']*(1-on)+m*on
    film=area([(p[0]-o_[0]/K,p[1]-o_[1]/K) for p in [(540,429),(548,433.5),(553.5,436),(553.5,439),(540,439)]],(h_,w_)); q=np.clip((l['a']-.45)/.45,0,1); l['a']=l['a']*(1-film)+l['a']*q*film
    rim=np.zeros((h_,w_),np.float32); pts=((edge_[:-14]*K+.5-o_)*16).round().astype(np.int32); cv2.polylines(rim,[pts[:,None]],False,1.,3,cv2.LINE_AA,4); rim=cv2.GaussianBlur(rim,(0,0),1.1)[...,None]*.75; l['rgb']=(l['rgb']*(1-rim)+np.array([1.,.95,.90],np.float32)*rim).astype(np.float32)
    pickle.dump(dict(layers=out,outlines=ol),open(W+'layers.pkl','wb'),4); return out,im,a
def over(out,shift={},bg=(.25,.38,.25)):
    c=np.zeros((H2,W2,4),np.float32)
    for n in ORDER:
        l=out[n]; dx,dy=shift.get(n,(0,0)); x,y=l['x0']+dx,l['y0']+dy; h,w=l['a'].shape; X0,Y0=max(x,0),max(y,0); X1,Y1=min(x+w,W2),min(y+h,H2); s=(slice(Y0-y,Y1-y),slice(X0-x,X1-x)); al=l['a'][s][...,None]; d=c[Y0:Y1,X0:X1]; d*=1-al; d[...,:3]+=l['rgb'][s]*al; d[...,3:]+=al
    return c
if __name__=='__main__':
    out,im,a=run('quick' in sys.argv)
    c=over(out); vis=im*a[...,None]; d=np.abs(c[...,:3]-vis).max(-1); print('rest pose: mean difference',round(float(d[a>.02].mean()),4),' above .06:',int((d>.06).sum()/K/K),'art px')
    bg=np.array([.25,.38,.25],np.float32); cv2.imwrite(W+'rest.png',(np.clip(c[...,:3]+bg*(1-c[...,3:]),0,1)*255).astype(np.uint8)[...,::-1]); cv2.imwrite(W+'restdiff.png',(np.clip(d*4,0,1)*255).astype(np.uint8))
