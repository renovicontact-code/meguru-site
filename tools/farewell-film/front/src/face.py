"""the living face: soft closing eyes and the mouth that closes to a small smile.
Everything happens in the patch (556,204)-(908,468) of the art at 2 px per art px. Three drawings of the owner's art are morphed:
A = eyes open / mouth open, B = eyes closed ("smile"), C = mouth closed ("closed"). Upper lid, lower lid, upper lip and jaw move on their own;
the eyeball and the mouth's inside lie still under them."""
import os
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(HERE,'..','work'); ART = os.path.join(HERE,'..','art')
X0,Y0,PW,PH = 556*2,204*2,704,528
def ss(a,b,x): t = np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def lin(x): return np.where(x <= .04045,x/12.92,((x+.055)/1.055)**2.4).astype(np.float32)
def res(p, n):
    """n points at even distances along a line of points"""
    p = np.asarray(p,float); s = np.concatenate([[0],np.cumsum(np.hypot(*np.diff(p,axis=0).T))]); u = np.linspace(0,s[-1],n); return np.stack([np.interp(u,s,p[:,0]),np.interp(u,s,p[:,1])],1)
def chain(segs):
    """[(line in A, line in B, number)] -> matching points"""
    a,b = [],[]
    for i,(p,q,n) in enumerate(segs): P,Q = res(p,n),res(q,n); k = 0 if i == 0 else 1; a.append(P[k:]); b.append(Q[k:])
    return np.concatenate(a),np.concatenate(b)
def push(p, d):
    """line moved sideways by d px (to the left of its direction, y down: up when it runs to the right)"""
    p = np.asarray(p,float); t = np.gradient(p,axis=0); t /= np.maximum(np.hypot(*t.T),1e-6)[:,None]; return p+d*np.stack([t[:,1],-t[:,0]],1)
def rev(p): return list(p)[::-1]

# ---------------------------------------------------------------- left eye (on the screen)
LA_in = [(79.5,176),(90,179),(99,177.5),(104,174),(115,163),(132,155),(155,151)],[(155,151),(170,152),(189,158),(205,165),(222,179),(234,199),(238.5,215),(240.5,235),(239,255),(236,270),(233,281)]
LB_in = [(82.5,243),(96,240),(111,233),(129,227),(146,225.5)],[(146,225.5),(166,229),(186,236),(206,249),(226,266),(239.5,279)]
L_out = [([(79.5,176),(71,172.5),(62.5,164),(59,152.5)],[(82.5,243),(69,240.5),(56,232.5),(47.5,221),(42,205)],4),
         ([(59,152.5),(72.5,158),(87.5,158),(98.7,156)],[(42,205),(52,215),(66,220.5),(85.5,221)],4),
         ([(98.7,156),(91,151),(85.5,142.5),(84,131)],[(85.5,221),(76,211),(71.5,198),(72,185)],4),
         ([(84,131),(95,140),(107.5,140.5),(126,135.5)],[(72,185),(82,200),(95,207.5),(109,207.5)],4),
         ([(126,135.5),(122.5,126),(122,116)],[(109,207.5),(104,201),(101,190),(103,179)],3),
         ([(122,116),(129,126),(140,130.5),(150,129)],[(103,179),(110,192),(122.5,201),(139,199.5)],4),
         ([(150,129),(153,128.6),(156,128.3)],[(139,199.5),(147,189.5),(151,199)],3),
         ([(156,128.3),(175,131),(192,140),(210,151),(225,166),(235,182),(242,202),(246,222),(246.5,242),(242,262),(234,281)],[(151,199),(166,202.5),(181,207.5),(196,216),(211,229),(226,246),(236,265),(239.8,279)],11)]
L_crease = [(140,124.5),(160,122.5),(180,126),(200,136),(220,150),(237.5,172.5),(247.5,195),(252,217.5)],[(112.5,186),(129,179),(149,175.5),(171,179),(194,189),(214,206),(229,225),(236,237.5)]
L_brow = [(147,78),(165,71.5),(187.5,68.8),(218.8,73.8),(243.8,88.4),(259.4,107.2),(269.4,136.3),(187.5,76.9),(215.6,85.3),(240.6,104)],[(120.6,115.9),(145.6,97.8),(186.3,87.8),(214.4,91.6),(239.4,105.6),(252,122),(262.2,142.5),(170.6,99.4),(201.9,100.9),(233.1,116.6)]
L_low_in = [(92,190),(87.5,215),(89.5,235),(96,248),(101,257.5),(113.5,266),(126,273),(137,277.5),(150,280),(162.5,282.5),(175,287),(188,290),(200,290.5),(210,291),(222.5,288.5),(232.5,277.5),(236,270)]
L_low_out = [(76,182),(76,205),(81,230),(90,250),(102.5,262.5),(117.5,271),(137.5,277.5),(165,286),(190,293),(210,294),(226,291),(236,279),(240,270)]
L_fixu = [(8,60),(50,52),(100,40),(150,30),(205,28),(262,32),(300,70),(306,130),(296,190),(290,240),(286,290),(5,110),(4,160),(6,210),(8,262)]
L_fixl = [(6,190),(8,240),(20,285),(60,312),(105,326),(150,332),(200,330),(245,318),(275,295),(290,255),(292,205)]
# ---------------------------------------------------------------- right eye
RA_in = [(398,346),(396,332.5),(396,315),(400,296.5),(406,281.5),(415,267.8),(430,255.3),(447.5,249.8),(465,248.5)],[(465,248.5),(482.5,248.5),(493,252),(511,264),(523.5,279),(529,294),(530,306),(535,315),(545,318)]
RB_in = [(385.5,325),(396,320.5),(413.5,313.8),(433.5,309.5),(453.5,308.3)],[(453.5,308.3),(473.5,311.3),(493.5,319.5),(508.5,328.8),(518.5,338.8),(528.5,352.5),(538.5,359.3)]
R_out = [([(397,347),(391,325),(392.5,302.5),(398.8,282.5),(407.5,265),(417.5,252.5),(430,242.5),(445,233.8),(462.5,228.8),(480,227.5)],[(385.5,324),(387.3,316.3),(401,305),(413.5,296.3),(428.5,289.5),(446,285.8),(463.5,284.5)],10),
         ([(480,227.5),(497.5,230),(510,236)],[(463.5,284.5),(481,287),(494.5,290.3)],3),([(510,236),(513,238),(516,240)],[(494.5,290.3),(502.3,281.3),(498,292)],3),
         ([(516,240),(522.5,245),(530,251.3),(540,251.5),(551.8,248)],[(498,292),(508.5,298.8),(521,303),(533.5,302),(543,297),(549.3,289.5)],5),
         ([(551.8,248),(547.5,257.5),(538.8,263.5)],[(549.3,289.5),(546,301.3),(538.5,311.3),(527.8,315.5)],3),
         ([(538.8,263.5),(545,272.5),(555,280.5),(571.3,279.3)],[(527.8,315.5),(536,321.3),(546,323.3),(558.5,321.3),(570.5,310.8)],4),
         ([(571.3,279.3),(563.8,288.8),(552.5,292),(543.8,292.5)],[(570.5,310.8),(566,323.8),(556,332.5),(541.5,336.8)],4),
         ([(543.8,292.5),(552.5,302.5),(562.5,310.8),(575,310.8)],[(541.5,336.8),(549.8,345),(561,348.8),(573.5,347.5),(583,344)],4),
         ([(575,310.8),(565,318.8),(555,321),(545,318)],[(583,344),(573.5,356.3),(561,361.3),(548.5,361.8),(538.5,359.3)],4)]
R_crease = [(396,277),(412.5,255),(427.5,238.8),(445,226),(462.5,221),(480,220),(497.5,222.5),(515,232.5),(526,243)],[(392.3,306),(401,291),(413.5,277.5),(428.5,267.5),(446,261.8),(466,259.5),(486,261.3),(503.5,267.5),(518.5,277.5)]
R_brow = [(433.5,185.6),(454,160.9),(476,156.2),(507,162.4),(533.5,180),(550,199.7),(457,174),(486.5,170.6),(515.9,178.5)],[(425.3,193.5),(445.3,172.6),(471.8,164.7),(501.2,169.7),(530.6,188.8),(550.6,220.6),(451.2,184.4),(483.5,180),(515.9,190.3)]
R_low_in = [(531,308),(524.5,327.5),(517,342.5),(505.5,356),(490.5,367.5),(475,372.5),(462,372.3),(451,370.5),(430,364.5),(415,357),(405,351.5),(399,347.5)]
R_low_out = [(544,320),(540,327.5),(530,342.5),(520,355),(505,365),(492.5,371.3),(480,376),(465,377),(451,374),(430,368),(415,360.5),(405,355.5),(396,350)]
R_fixu = [(362,340),(356,290),(352,240),(362,190),(385,150),(420,128),(465,118),(510,120),(552,138),(586,165),(604,205),(612,250),(618,300),(622,350)]
R_fixl = [(350,320),(356,360),(385,392),(425,410),(470,418),(515,414),(560,402),(600,385),(618,345),(606,300)]
# ---------------------------------------------------------------- mouth
MA_u = [(210.6,323.8),(222,332.4),(236.7,341.2),(251,346.4),(268,349.6),(284.6,352.6),(299,356.8),(311.7,362.3),(324,370.2),(338.8,378.6),(351,383.6),(363.8,385.6),(375,384)]
MC_u = [(221.5,348.5),(229.8,362.4),(243.3,376),(264,389.4),(285,397),(305.8,400.5),(324.6,399.8),(341,396),(348.8,392.3)]          # lower edge of the smile line
MC_t = [(221.5,347),(232.9,359),(251.7,374.8),(270.4,386),(291,393),(312,395),(330.8,394),(348.8,391)]                             # upper edge
MA_l = [(210.6,323.8),(209,348.8),(210.6,371.7),(214.8,392.5),(222,411),(232.5,428),(247,442.5),(263.8,450.5),(278.3,452.5),(293,450.3),(311.7,442),(328,430.3),(343,415.7),(355.4,402.2),(365.8,390.7),(375,384)]
MC_l = [(221.5,348),(231,360.6),(247,375.4),(267,387.8),(288,395),(309,397.8),(327.6,397),(344,393.4),(348.8,391.8)]                 # middle of the line
CH = [(79,369.5),(102.9,395.7),(129,416.2),(155.2,432.4),(179,449.5),(202.9,468.6),(226.7,487.6),(243.3,495.7),(262.4,498.6),(288.6,494.3),(317,489),(345.7,485.7),(379,481.9),(412.4,475.7),(441,465.7),(455.2,458.6)],\
     [(79,368.5),(102,395.2),(127,414.3),(151.5,430.4),(174.5,446.6),(198.5,461.8),(222,474.8),(240,481.9),(262.4,485.1),(288.6,485.7),(317,485),(345.7,484),(379,481.6),(412.4,475.7),(441,465.7),(455.2,458.6)]
NOSE = [(282.5,304),(289.5,301),(298,316),(294,310),(337,332),(351,322.5),(356.5,328),(348,333)],[(279.5,319),(284.5,314.5),(295,330.5),(291,324.5),(332,345.6),(345,335),(351,339.5),(343,345.5)]
M_fixu = [(120,300),(150,345),(150,400),(140,300),(200,296),(236,290),(262,262),(300,240),(345,250),(382,290),(392,325),(402,362),(440,385),(445,425),(170,430)]
M_fixl = [(140,300),(120,340),(150,320),(420,350),(452,390),(470,430),(500,455),(60,420),(90,460),(480,480),(395,340)]

def tps(dst, src, w, h, x0=0, y0=0, infl=None, g=6):
    """maps (for cv2.remap) that carry a picture so that its points src land on dst"""
    d = np.asarray(dst,float)/100.; s = np.asarray(src,float); n = len(d); off = s/100.-d
    r2 = ((d[:,None]-d[None])**2).sum(-1); K = .5*r2*np.log(r2+1e-12); K[np.diag_indices(n)] = 2e-5; P = np.c_[np.ones(n),d]; A = np.zeros((n+3,n+3)); A[:n,:n] = K; A[:n,n:] = P; A[n:,:n] = P.T
    c = np.linalg.solve(A,np.r_[off,np.zeros((3,2))]); nx,ny = w//g+2,h//g+2; gx = (np.arange(nx)*g+x0)/100.; gy = (np.arange(ny)*g+y0)/100.; X,Y = np.meshgrid(gx,gy); q = np.stack([X.ravel(),Y.ravel()],1)
    r2 = ((q[:,None]-d[None])**2).sum(-1); f = (.5*r2*np.log(r2+1e-12))@c[:n]+np.c_[np.ones(len(q)),q]@c[n:]; f = (f*100).astype(np.float32).reshape(ny,nx,2)
    # back to every pixel
    xx,yy = np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32)); F = cv2.remap(f,xx/g,yy/g,cv2.INTER_LINEAR);
    if infl is not None: F *= infl[...,None]
    return F[...,0]+xx+x0,F[...,1]+yy+y0
def warp(im, m): return np.concatenate([cv2.remap(np.ascontiguousarray(im[...,j:j+4]),m[0],m[1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE) for j in range(0,im.shape[2],4)],-1)
def poly(p, x0, y0, w, h):
    """soft edged mask of a polygon"""
    q = 4; m = np.zeros((h*q,w*q),np.uint8); a = np.round(((np.asarray(p,float)-(x0,y0)+.5)*q-.5)*16).astype(np.int32); cv2.fillPoly(m,[a[:,None]],255,lineType=cv2.LINE_AA,shift=4); return cv2.resize(m,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32)/255

def ring(p, n):
    p = list(p)+[p[0]]; return res(p,n+1)[:-1]
def blob(p, s, grow=0):
    m = np.zeros((PH,PW),np.float32); q = np.round(np.array(p)*16).astype(np.int32)[:,None]; cv2.fillPoly(m,[q],1.,lineType=cv2.LINE_AA,shift=4)
    if grow: m = cv2.dilate(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*grow+1,)*2))
    return cv2.GaussianBlur(m,(0,0),s)
def shrunk(p, d, s):
    m = np.zeros((PH,PW),np.uint8); cv2.fillPoly(m,[np.round(np.array(p)).astype(np.int32)[:,None]],1); m = cv2.erode(m,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*d+1,)*2)); return cv2.GaussianBlur(m.astype(np.float32),(0,0),s)
class Part:
    """an opening with an upper and a lower edge"""
    def __init__(s, box, up, low, cutu, cutl, extu, win, infl):
        s.x0,s.y0,x1,y1 = box; s.w,s.h = x1-s.x0,y1-s.y0; s.up,s.low,s.cutu,s.cutl,s.extu,s.winf,s.infl = up,low,cutu,cutl,extu,win,infl[s.y0:s.y0+s.h,s.x0:s.x0+s.w]
    def edge(s, cut, c, side, ext):
        """mask: above the upper edge / below the lower edge; sharp between the corners, soft outside"""
        p = cut[0]+(cut[1]-cut[0])*c; a,b = p[0],p[-1]
        if a[0] > b[0]: p = p[::-1]; a,b = p[0],p[-1]
        eL = ext[0][0]+(ext[0][1]-ext[0][0])*c; eR = ext[1][0]+(ext[1][1]-ext[1][0])*c; far = -3000 if side == 'up' else 3000
        q = np.concatenate([[[-3000,a[1]+eL[1]],[a[0]+eL[0],a[1]+eL[1]]],p,[[b[0]+eR[0],b[1]+eR[1]],[3000,b[1]+eR[1]],[3000,far],[-3000,far]]]); m = poly(q,s.x0,s.y0,s.w,s.h)
        x = np.arange(s.w)+s.x0; far = np.maximum(a[0]-2-x,x-b[0]-2); k = ss(0,16,far)[None].astype(np.float32); return m*(1-k)+(cv2.GaussianBlur(m,(0,0),7) if side == 'up' else 1.)*k

class Face:
    def __init__(self, A8):
        """A8: the head's texture (premultiplied linear light, 8 planes) cut to the patch"""
        d = np.load(os.path.join(ART,'face.npz')); self.A = A8.astype(np.float32); un = d['smile'].astype(np.float32)/65535; cl = d['closed'].astype(np.float32)/65535
        nr = self.A.copy(); self.B = self._like(lin(un)); self.C = self._like(lin(cl))
        Lu = chain(L_out); cu = [chain([(LA_in[0],LB_in[0],10),(LA_in[1],LB_in[1],14)])]; cu = cu[0]
        Lup = [np.concatenate([Lu[i],cu[i][2:-1],np.array(L_crease[i],float),np.array(L_brow[i],float),np.array(L_fixu,float)]) for i in(0,1)]
        lin_b = LB_in[0]+LB_in[1][1:]; lo = res(L_low_in,14),res(push(res(lin_b,30),6.),14); lo2 = res(L_low_out,12),res(push(res(lin_b,30),-.5),12)
        Llo = [np.concatenate([lo[i],lo2[i],np.array(L_fixl,float)]) for i in(0,1)]
        cutl = np.concatenate([[(84,176)],lo[0]]),np.concatenate([[(83,237)],lo[1]]); self.cut = {}
        inf = [(12,150),(60,90),(105,62),(130,44),(215,36),(272,54),(300,120),(290,230),(268,290),(214,306),(130,312),(70,306),(22,270),(10,210)]; rg = ring(inf,44)
        Lup = [np.concatenate([x,rg]) for x in Lup]; Llo = [np.concatenate([x,rg]) for x in Llo];
        wn = shrunk(inf,6,4)
        self.L = Part((0,20,312,340),Lup,Llo,(push(cu[0],1.2),push(cu[1],1.4)),(cutl[0],cutl[1]),(np.array([[(-5.,2.),(-5.,5.)],[(4.,4.),(4.,3.)]])),wn,blob(inf,6))
        Ru = chain(R_out); cu = chain([(RA_in[0],RB_in[0],12),(RA_in[1],RB_in[1],12)])
        Rup = [np.concatenate([Ru[i],cu[i][1:-2],np.array(R_crease[i],float),np.array(R_brow[i],float),np.array(R_fixu,float)]) for i in(0,1)]
        lin_b = rev(RB_in[0]+RB_in[1][1:]); lo = res(R_low_in,13),res(push(res(lin_b,30),-6.),13); lo2 = res(R_low_out,12),res(push(res(lin_b,30),.5),12)
        Rlo = [np.concatenate([lo[i],lo2[i],np.array(R_fixl,float)]) for i in(0,1)]
        cutl = np.concatenate([[(541,316)],lo[0]]),np.concatenate([[(537,353)],lo[1]])
        inf = [(368,250),(382,180),(420,138),(480,132),(552,144),(590,180),(612,250),(616,330),(596,384),(540,404),(470,404),(406,390),(376,352),(366,318)]; rg = ring(inf,44)
        Rup = [np.concatenate([x,rg]) for x in Rup]; Rlo = [np.concatenate([x,rg]) for x in Rlo];
        wn = shrunk(inf,6,4)
        self.R = Part((346,112,630,424),Rup,Rlo,(push(cu[0],1.2),push(cu[1],1.4)),(cutl[0],cutl[1]),(np.array([[(-4.,4.),(-4.,3.)],[(7.,7.),(7.,7.)]])),wn,blob(inf,6))
        mu = res(MA_u,14),res(MC_u,14); mt = res(push(res(MA_u,30),2.4),8),res(MC_t,8); ml = res(MA_l,20),res(MC_l,20); chin = np.array(CH[0],float),np.array(CH[1],float)
        # the lower lip line starts at the corners: match by the share of the way
        Mup = [np.concatenate([mu[i],mt[i][1:-1],np.array(NOSE[i],float),np.array(M_fixu,float)]) for i in(0,1)]; Mlo = [np.concatenate([ml[i],chin[i],np.array(M_fixl,float)]) for i in(0,1)]
        inf = [(166,336),(190,308),(262,288),(318,262),(362,286),(390,350),(402,388),(440,400),(462,424),(452,466),(400,504),(300,520),(226,520),(160,472),(140,436),(156,386)]; rg = ring(inf,46)
        Mup = [np.concatenate([x,rg]) for x in Mup]; Mlo = [np.concatenate([x,rg]) for x in Mlo]
        self.M = Part((50,230,520,528),Mup,Mlo,(push(mu[0],-.4),push(mu[1],2.1)),(push(ml[0],-.6),ml[1]),(np.array([[(-6.,0.),(-6.,0.)],[(6.,0.),(6.,0.)]])),blob([(184,334),(206,308),(262,294),(318,274),(358,292),(384,346),(400,384),(436,398),(448,418),(432,442),(385,454),(290,462),(232,452),(182,424),(172,380)],7),blob(inf,6))
        self._mu,self._ml = mu,ml; self._inner()
    def _inner(self):
        """the inside of the mouth without the two fangs, and the fangs alone"""
        f1 = [(233.6,340.4),(241,362),(254.5,348.4),(244,343.6)]; f2 = [(335.4,376.6),(336.2,396),(352.4,385),(344,380)]; m = np.zeros((PH,PW),np.uint8); self.fang = []
        for f in(f1,f2): k = poly(f,0,0,PW,PH); self.fang.append((k,self.A[...,:8]*k[...,None])); m |= (cv2.dilate(k,np.ones((5,5),np.uint8)) > .02).astype(np.uint8)
        y0,y1,x0,x1 = 308,470,196,390; c = self.A[y0:y1,x0:x1,:3]; lip = push(self._mu[0],-2.2); mouth = poly(np.concatenate([lip,push(self._ml[0],1.8)[::-1]]),x0,y0,x1-x0,y1-y0)
        bad = ((m[y0:y1,x0:x1] > 0)|(mouth < .98)).astype(np.uint8); far = cv2.dilate((mouth > .5).astype(np.uint8),np.ones((25,25),np.uint8)) == 0; bad[far] = 0
        g = (np.power(np.clip(c,0,1),1/2.2)*255+.5).astype(np.uint8); g = cv2.inpaint(g,bad,3,cv2.INPAINT_TELEA); g = np.power(g.astype(np.float32)/255,2.2); I = self.A.copy(); w = np.clip(cv2.GaussianBlur(bad.astype(np.float32),(0,0),.7)*1.6,0,1)[...,None]; I[y0:y1,x0:x1,:3] = c*(1-w)+g*w; self.I = I
    def _like(self, rgb):
        o = self.A.copy(); o[...,:3] = rgb; o[...,3] = 1; n = self.A[...,4:]/np.maximum(self.A[...,3:4],1e-3); o[...,4:] = n; return o
    def opening(self, S, Q, B, cu, cl, inside=None, shade=.4, mixu=(.25,.8), mixl=(.25,.85)):
        """S: the picture as it is (8 planes), B: picture with the opening shut"""
        y,x = slice(Q.y0,Q.y0+Q.h),slice(Q.x0,Q.x0+Q.w); base = S[y,x]
        def two(lm, c, mix):
            t = lm[0]+(lm[1]-lm[0])*c; o = warp(S,tps(t,lm[0],Q.w,Q.h,Q.x0,Q.y0,Q.infl)); m = float(ss(mix[0],mix[1],c))
            if m <= 0: return o
            mp = tps(t,lm[1],Q.w,Q.h,Q.x0,Q.y0,Q.infl); b = warp(B,mp); k = cv2.remap(Q.winf,mp[0],mp[1],cv2.INTER_LINEAR)[...,None]*m; b = b*np.concatenate([o[...,3:4]]*8,-1); return o*(1-k)+b*k
        low = two(Q.low,cl,mixl); up = two(Q.up,cu,mixu); mu = Q.edge(Q.cutu,cu,'up',Q.extu); ml = Q.edge(Q.cutl,cl,'low',Q.extu)
        e = base.copy() if inside is None else inside(cu,cl,Q)
        if shade > 0:                                                        # the lid throws a soft shadow on the eyeball
            s = cv2.GaussianBlur(mu,(0,0),7); s = np.clip(s*1.5,0,1)*shade*float(ss(0,.35,cu)); e = e.copy(); e[...,:3] *= (1-s[...,None]*np.array([.75,.95,1.],np.float32))
        o = low*ml[...,None]+e*(1-ml[...,None]); o = up*mu[...,None]+o*(1-mu[...,None]); r = S.copy(); r[y,x] = o; return r
    def mouth_inside(self, cu, cl, Q):
        """dark red and tongue are pressed together, the fangs hang on the upper lip"""
        U0,L0 = self._mu[0],self._ml[0]; U = U0+(self._mu[1]-U0)*cu; L = L0+(self._ml[1]-L0)*cl; x = np.arange(Q.w,dtype=np.float32)+Q.x0; n = 40; u = np.linspace(0,1,n)
        def col(P, q): i = np.argsort(P[:,0]); return np.interp(q,P[i,0],P[i,1])
        a,b = U[0,0],U[-1,0]; sx = U0[0,0]+(x-a)/(b-a)*(U0[-1,0]-U0[0,0]); lo = L[2:-1]; yu,yl = col(U,x),col(lo,x); su,sl = col(U0,sx),col(L0[2:-1],sx); y = (np.arange(Q.h,dtype=np.float32)+Q.y0)[:,None]; k = (y-yu)/np.maximum(yl-yu,1.); my = su+k*np.maximum(sl-su,2.); mx = np.broadcast_to(sx,my.shape)
        o = warp(self.I,(mx.astype(np.float32),my.astype(np.float32)))
        for (m,f),j in zip(self.fang,(3,9)):
            d = U[j]-U0[j]; M = np.array([[1,0,d[0]-Q.x0],[0,1,d[1]-Q.y0]]); mk = cv2.warpAffine(m,M,(Q.w,Q.h),flags=cv2.INTER_LINEAR)[...,None]; ff = np.concatenate([cv2.warpAffine(np.ascontiguousarray(f[...,i:i+4]),M,(Q.w,Q.h),flags=cv2.INTER_LINEAR) for i in(0,4)],-1); o = ff+o*(1-mk)
        return o
    def pose(self, eye, mouth):
        """eye, mouth: 1 = open ... 0 = shut -> 8 planes of the patch"""
        S = self.A
        if mouth < .999:
            c = 1-mouth; self._S = S; S = self.opening(S,self.M,self.C,c,c,self.mouth_inside,0.,(.35,.9),(.35,.95))
        if eye < .999:
            c = 1-eye; cu,cl = c,float(np.clip(.25*c+.75*c**2.2,0,1)); S = self.opening(S,self.L,self.B,cu,cl); S = self.opening(S,self.R,self.B,cu,cl)
        return S

def build():
    """colours of the two other drawings brought close to the first one -> art/face.npz"""
    def L(f): a = cv2.imread(os.path.join(W,f),-1).astype(np.float32)[...,::-1]; return a/65535
    A = L('x2-open.png')[Y0:Y0+PH,X0:X0+PW]; C = L('x2-closed.png'); B = L('x2-smile.png')
    def skin(a): return ((a.min(-1) > .72)&(a.max(-1)-a.min(-1) < .20)).astype(np.float32)
    def match(b, a, ex):
        m = skin(a)*skin(b)*ex; m = cv2.erode(m,np.ones((5,5),np.uint8)); s = 24; w = cv2.GaussianBlur(m,(0,0),s)+1e-3; r = cv2.GaussianBlur((a/np.maximum(b,.05)-1)*m[...,None],(0,0),s)/w[...,None]; print('gain',(1+r).min((0,1)),(1+r).max((0,1))); return np.clip(b*(1+r),0,1)
    ex = np.ones((PH,PW),np.float32); C = match(C,A,ex); B = match(B,A,ex); np.savez_compressed(os.path.join(ART,'face.npz'),smile=(B*65535+.5).astype(np.uint16),closed=(C*65535+.5).astype(np.uint16)); print('face.npz',os.path.getsize(os.path.join(ART,'face.npz'))//1024,'kB')
if __name__ == '__main__': build()
