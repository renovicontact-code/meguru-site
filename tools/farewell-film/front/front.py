"""The illustrated dragon seen from the front, t = 0.0 ... 5.6 s of the farewell film.

    import sys; sys.path.insert(0, __import__('os').environ['FILM'] + '/front')
    from front import Front
    F = Front(threads=2)
    rgba, x0, y0 = F.frame(t, px_per_art, fmt='wide')   # premultiplied linear light, float32; (x0, y0) = art px of the top left corner
    rgba, sx, sy = F.on_screen(t, 'wide', scale=1.0)    # the same, exactly on the pixel grid of the film camera (sx, sy whole numbers)

Everything is a bendable picture puppet: 32 layers cut from the owner's art (art/), bones and springs baked by src/motion.py,
eyes and mouth morphed by src/face.py, drawn by src/pup.c with relief lighting and real motion blur (several sub-frames)."""
import os
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
import ctypes, pickle, sys
import numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, 'art')
for _p in (os.path.join(HERE, 'src'), os.path.join(HERE, '..', 'world')):
    if _p not in sys.path: sys.path.append(_p)
import motion, face
cv2.setNumThreads(2)
K = 2
ORDER = ['R_J','R_I','R_H','R_F','R_G','R_E','R_D','R_C','R_A','R_B','R_K','L_I','L_J','L_H','L_E','L_F','L_G','L_D','L_C','L_A','L_B','L_K','TAIL','ARM_R','LEG_R','BODY','LEG_L','CURL_L','CURL_R','ARM_L','HEAD','TUFT']
WL = [n for n in ORDER if n[:2] == 'L_']; WR = [n for n in ORDER if n[:2] == 'R_']
ROOT = {'L_A':(330,270),'L_B':(330,245),'L_C':(340,305),'L_D':(370,358),'L_E':(390,380),'L_F':(405,390),'L_G':(425,400),'L_H':(455,440),'L_I':(500,445),'L_J':(535,455),
        'R_A':(1020,295),'R_B':(1030,265),'R_C':(985,333),'R_D':(987,360),'R_E':(960,396),'R_F':(942,426),'R_G':(917,450),'R_H':(888,466),'R_I':(855,483),'R_J':(812,500)}
TIP = {'L_A':(147,10),'L_B':(210,62),'L_C':(42,147),'L_D':(17,302),'L_E':(67,437),'L_F':(148,534),'L_G':(272,628),'L_H':(335,660),'L_I':(385,642),'L_J':(358,685),
       'R_A':(1205,22),'R_B':(1168,87),'R_C':(1308,165),'R_D':(1343,329),'R_E':(1296,457),'R_F':(1222,551),'R_G':(1087,686),'R_H':(993,669),'R_I':(931,684),'R_J':(884,662)}
HAND = dict(A=1., B=1., C=1., D=.95, E=.8, F=.62, G=.42, H=.24, I=.10, J=.03)      # how much a feather belongs to the hand
SHO = {1:(592.,515.), -1:(770.,515.)}; WRI = {1:(437.,318.), -1:(940.,345.)}
CHEST = np.array([687.,555.]); NECK = np.array([684.,458.])
MARKS = dict(coin=(666.,533.), book=(710.,534.), heart=(665.,576.), star=(711.,576.))
GLOW = dict(coin=(1.0,.70,.22), book=(.42,.72,1.0), heart=(1.0,.48,.50), star=(.42,1.0,.72))
GRID = {'TAIL':9,'HEAD':9,'BODY':10,'LEG_L':11,'LEG_R':11,'ARM_L':8,'ARM_R':8,'CURL_L':6,'CURL_R':6,'TUFT':7}
SPINE = np.array([(588,640),(560,705),(512,768),(452,800),(412,850),(400,920),(424,985),(490,1030),(585,1048),(680,1036),(765,998),(835,945),(905,880),(975,828),(1050,775)], float)
# soft shade where a part lies on another one: strength, blur, shift (art px)
SHADE = {'ARM_L':(.46,7,(-4,5)),'HEAD':(.50,9,(-3,9)),'LEG_L':(.40,7,(-4,3)),'BODY':(.36,7,(2,4)),'TUFT':(.36,5,(-2,4)),'CURL_L':(.34,5,(2,4)),'CURL_R':(.34,4,(-2,4)),'ARM_R':(.40,7,(-4,4)),'TAIL':(.26,6,(-3,2)),'LEG_R':(.30,6,(-3,3))}
GROUND = motion.FR['ground']; FOCAL,EYE = 720.,2.3; D0 = FOCAL*EYE/(GROUND[1]-700)   # camera of the painting; metres from it to the place below the dragon
SUN = (-.84,.10,-.56)                                                       # direction of travel: right, into the picture, up

class _Layer(ctypes.Structure):
    _fields_ = [('tex',ctypes.c_void_p*2),('w',ctypes.c_int*2),('h',ctypes.c_int*2),('sc',ctypes.c_float*2),('mix',ctypes.c_float),('V',ctypes.c_void_p),('nv',ctypes.c_int),('T',ctypes.c_void_p),('nt',ctypes.c_int),('mode',ctypes.c_int),('par',ctypes.c_float*16)]
class _Side(ctypes.Structure): _fields_ = [('cx',ctypes.c_float*2),('cy',ctypes.c_float*2),('step',ctypes.c_float),('r',(ctypes.c_float*13)*2),('rb',ctypes.c_float),('nw',ctypes.c_int),('nb',ctypes.c_int)]
def _load():
    so = os.path.join(HERE,'src','pup.so'); c = os.path.join(HERE,'src','pup.c')
    if not os.path.exists(so): os.system('gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC "%s" -o "%s" -lm' % (c,so))
    lib = ctypes.CDLL(so); assert lib.layer_bytes() == ctypes.sizeof(_Layer) and lib.side_bytes() == ctypes.sizeof(_Side) and lib.light_floats() == 48; return lib
_lib = _load()
_D = np.pi/180
_LIN = np.where(np.arange(256)/255. <= .04045, np.arange(256)/255./12.92, ((np.arange(256)/255.+.055)/1.055)**2.4).astype(np.float32)
def srgb(x): x = np.clip(x,0,None); return np.where(x <= .0031308, x*12.92, 1.055*np.power(np.maximum(x,1e-8),1/2.4)-.055)
def lin(x): x = np.asarray(x,np.float32); return np.where(x <= .04045, x/12.92, ((x+.055)/1.055)**2.4).astype(np.float32)
def ss(a,b,x): t = np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

def light():
    """evening in the garden (linear light)"""
    g = np.zeros((12,4),np.float32); s = np.array([.80,-.46,.38]); s /= np.linalg.norm(s)
    g[0,:3] = s; g[0,3] = .24                                              # sun direction (art direction), wrap
    g[1,:3] = np.array([1.0,.755,.465])*2.02; g[1,3] = .55                   # sun, how fast it falls off
    g[2,:3] = np.array([.42,.445,.515])*.60; g[2,3] = .62                    # sky and garden from everywhere; from here on bright places are held back
    g[3,:3] = np.array([.085,.050,.012]); g[3,3] = .46                       # more from the right
    g[4,:3] = np.array([-.070,-.085,-.130])                                  # more from above
    g[5,:3] = np.array([.060,.055,.055])                                     # more from the front
    g[6,:3] = np.array([1.0,.74,.42])*3.2; g[6,3] = .5                       # rim
    g[7,:3] = (.93,-.36,.42)
    g[8,:3] = np.array([1.0,.80,.56])*1.35                                   # light through feathers
    g[9,:3] = np.array([.30,.42,.12])*.50                                    # lawn from below
    h = s+np.array([0,0,1.]); h /= np.linalg.norm(h); g[10,:3] = h; g[10,3] = .7
    g[11,:3] = np.array([1.0,.86,.66])*.10
    return g
SIDE = dict(k=.16, free=4.5, body=.6)                                        # softness across the way: px per px of movement beyond 'free' art px while the plain shutter is open; share of it for the body
SOFT = 1.62                                                                 # the shutter opens and closes softly: raised cosine, this much longer than the plain half frame (same amount of blur)
EDGE = dict(col=(1.0,.70,.36), k=1.35, width=3.2)                             # the thin line of evening sun on the outline (width in art px at scale 1 of .34)

class _Mesh: pass

class Front:
    T_FROM, T_TO = 0.0, 5.75
    def __init__(self, threads=2):
        self.nth = threads; self.m = motion.bake(); self.meta = pickle.load(open(os.path.join(ART,'meta.pkl'),'rb')); self.lev = {}; self.G = light(); self.mesh = {}
        for n in ORDER: self._mesh(n)
        for sg,names in ((1,WL),(-1,WR)): self._wing_static(sg,names)
        self._spine(SPINE[:1])
        for n in SHADE: self._shade(n)
        self._head = self._base('HEAD'); hx,hy = self.meta['HEAD']; y,x = face.Y0-hy,face.X0-hx; self._fs = (slice(y,y+face.PH),slice(x,x+face.PW)); self.face = face.Face(self._head[self._fs]); self._fkey = (1.,1.); self._now = self._head
    # ------------------------------------------------------------------ pictures
    def _png(self, n): return cv2.imread(os.path.join(ART,n+'.png'),-1),cv2.imread(os.path.join(ART,n+'-n.png'),-1)
    def _base(self, n):
        a,b = self._png(n); h,w = a.shape[:2]; o = np.empty((h,w,8),np.float32); al = a[...,3].astype(np.float32)/255
        o[...,0] = _LIN[a[...,2]]; o[...,1] = _LIN[a[...,1]]; o[...,2] = _LIN[a[...,0]]; o[...,3] = 1
        X = b[...,2]*(2/255.)-1; Y = b[...,1]*(2/255.)-1; o[...,4] = X; o[...,5] = Y; o[...,6] = np.sqrt(np.maximum(1-X*X-Y*Y,.01)); o[...,7] = b[...,0]/255.; o *= al[...,None]; return o
    def tex(self, n, k):
        """layer n made smaller by 2**(-k/2)"""
        if (n,k) not in self.lev:
            b = self._now if n == 'HEAD' else self._base(n); q = 2**(-k/2.)
            self.lev[n,k] = np.ascontiguousarray(b if k == 0 else np.concatenate([cv2.resize(np.ascontiguousarray(b[...,j:j+4]),None,fx=q,fy=q,interpolation=cv2.INTER_AREA) for j in(0,4)],-1))
        return self.lev[n,k]
    def _set_face(self, eye, mouth):
        key = (round(float(np.clip(eye,0,1)),3),round(float(np.clip(mouth,0,1)),3))
        if key != self._fkey:
            self._now = self._head
            if key != (1.,1.): self._now = self._head.copy(); self._now[self._fs] = self.face.pose(*key)
            self._fkey = key
            for k in [k for k in self.lev if k[0] == 'HEAD']: del self.lev[k]
    # ------------------------------------------------------------------ nets of triangles
    def _net(self, al, x0, y0, g):
        """al: alpha at 2 px per art px; g: size of a cell in art px"""
        h,w = al.shape; c = g*K; nx,ny = w//c+3,h//c+3; m = cv2.dilate((al > 2).astype(np.uint8),np.ones((5,5),np.uint8)); big = np.zeros((ny*c,nx*c),np.uint8); big[c:c+h,c:c+w] = m
        cell = big.reshape(ny,c,nx,c).max((1,3)) > 0; idx = -np.ones((ny+1,nx+1),int); ys,xs = np.nonzero(cell)
        for dy in(0,1):
            for dx in(0,1): idx[ys+dy,xs+dx] = 0
        v = np.argwhere(idx == 0); idx[v[:,0],v[:,1]] = np.arange(len(v)); u = np.stack([(v[:,1]-1)*c,(v[:,0]-1)*c],1).astype(np.float32)
        a,b,cc,d = idx[ys,xs],idx[ys,xs+1],idx[ys+1,xs],idx[ys+1,xs+1]; odd = ((ys+xs)&1)[:,None]
        T = np.concatenate([np.where(odd,np.stack([a,b,cc],1),np.stack([a,b,d],1)),np.where(odd,np.stack([b,d,cc],1),np.stack([a,d,cc],1))]).astype(np.int32)
        P = np.stack([(u[:,0]+x0)/K-.5,(u[:,1]+y0)/K-.5],1); return P.astype(np.float32),u,np.ascontiguousarray(T)
    def _mesh(self, n):
        a,_ = self._png(n); x0,y0 = self.meta[n]; M = _Mesh(); M.P,M.u,M.T = self._net(a[...,3],x0,y0,GRID.get(n,9)); M.size = a.shape[:2]; self.mesh[n] = M
        if n == 'HEAD': M.ear = self._earweight(M.P)
    @staticmethod
    def _earweight(P):
        """which places of the head are loose feathers (never the horns)"""
        x,y = P[:,0],P[:,1]; r = ss(118,240,np.hypot((x-690)*.95,y-325)); xe = 611+29*ss(168,205,y)-34*ss(225,270,y); left = ss(0,30,xe-x); right = ss(842,884,x)*ss(248,292,y); return (r*np.where(x < 690,left,right)).astype(np.float32)
    def _shade(self, n):
        st,bl,sh = SHADE[n]; a = cv2.imread(os.path.join(ART,n+'.png'),-1)[...,3]; x0,y0 = self.meta[n]; q = 8; pad = int(bl*3.2)*K; pad += (-pad)%q
        h,w = a.shape; A = np.zeros(((h+2*pad+q-1)//q*q,(w+2*pad+q-1)//q*q),np.float32); A[pad:pad+h,pad:pad+w] = a/255.; s = cv2.resize(A,None,fx=1/q,fy=1/q,interpolation=cv2.INTER_AREA); s = cv2.GaussianBlur(s,(0,0),bl*K/q)*st
        if n == 'ARM_L': s *= 1-ss(560,588,(np.arange(s.shape[1])*q+x0-pad)/K)[None].astype(np.float32)          # no shade where the arm grows out of the chest
        tx = np.zeros(s.shape+(8,),np.float32); tx[...,3] = s; full = cv2.resize((s > .006).astype(np.uint8)*255,(A.shape[1],A.shape[0]),interpolation=cv2.INTER_NEAREST)
        M = _Mesh(); M.P,M.u,M.T = self._net(full,x0-pad,y0-pad,20 if n in('TAIL','HEAD','BODY') else 14); M.tex = np.ascontiguousarray(tx); M.sc = 1./q; M.shift = sh; self.mesh[n+'*'] = M
        if n == 'HEAD': M.ear = self._earweight(M.P)
    # ------------------------------------------------------------------ rig, things that do not change
    def _wing_static(self, sg, names):
        M = _Mesh(); M.names = names; Ps = []; M.cut = []; fi = []; n0 = 0
        for n in names:
            P = self.mesh[n].P; Ps.append(P); M.cut.append((n0,n0+len(P))); n0 += len(P); fi.append(np.full(len(P),'ABCDEFGHIJK'.index(n[2])))
        P = np.concatenate(Ps); fi = np.concatenate(fi); M.P = P; M.fi = fi; side = 'L_' if sg > 0 else 'R_'; L = 'ABCDEFGHIJ'
        rt = np.array([ROOT[side+c] for c in L],float); tp = np.array([TIP[side+c] for c in L],float); ln = np.hypot(*(tp-rt).T); hd = np.array([HAND[c] for c in L])
        f = np.minimum(fi,9); isf = fi < 10; M.isf = isf.astype(np.float32); M.piv = np.where(isf[:,None],rt[f],0).astype(np.float32); dd = P-rt[f]; M.rho = (np.where(isf,np.hypot(dd[:,0],dd[:,1])/ln[f],0)).astype(np.float32); M.f = f
        M.fan = (1-2*np.arange(10)/9.)[f].astype(np.float32)
        # the small feathers: hand share and bend from the nearest long feathers
        S = np.array(SHO[sg]); seg0 = rt; seg1 = rt+(tp-rt)*.45; q = P[:,None,:]; e = seg1-seg0; u = np.clip(((q-seg0)*e).sum(-1)/(e*e).sum(-1),0,1); dist = np.hypot(*np.moveaxis(q-(seg0+e*u[...,None]),-1,0))
        w = 1/(dist+8)**3; arm = np.array([S,(S+np.array(WRI[sg]))/2]); da = np.stack([np.hypot(P[:,0]-a[0],P[:,1]-a[1]) for a in arm],1); wa = 1/(da+8)**3*np.array([4.,1.5])
        hk = (w*hd).sum(1)/(w.sum(1)+wa.sum(1)); M.hand = np.where(isf,hd[f],hk).astype(np.float32); M.kbend = (w/w.sum(1,keepdims=True)).astype(np.float32); M.kr = ss(150,420,np.hypot(P[:,0]-S[0],P[:,1]-S[1])).astype(np.float32)
        M.S = S; M.W = np.array(WRI[sg]); ax = np.array([-442.,-265.]) if sg > 0 else np.array([455.,-240.]); ax /= np.linalg.norm(ax); M.ax = ax; M.bx = np.array([ax[1],-ax[0]])*(1 if sg > 0 else -1); M.sg = sg; setattr(self,'WL' if sg > 0 else 'WR',M)
        assert M.bx[1] > 0
    def _spine(self, P):
        if not hasattr(self,'sp'):
            t = np.linspace(0,1,len(SPINE)); u = np.linspace(0,1,400); c = np.stack([_cr(t,SPINE[:,i],u) for i in(0,1)],1); L = np.concatenate([[0],np.cumsum(np.hypot(*np.diff(c,axis=0).T))]); s = np.linspace(0,L[-1],241); c = np.stack([np.interp(s,L,c[:,i]) for i in(0,1)],1)
            tg = np.gradient(c,axis=0); tg /= np.hypot(*tg.T)[:,None]; self.sp = (s,c,tg)
        s,c,tg = self.sp; d = ((P[:,None,:]-c[None])**2).sum(-1); i = d.argmin(1); lo = np.maximum(i-1,0); hi = np.minimum(i+1,len(s)-1); rows = np.arange(len(P)); a,b,e = d[rows,lo],d[rows,i],d[rows,hi]; den = a-2*b+e; o = np.where((i > 0)&(i < len(s)-1)&(den > 1e-6),.5*(a-e)/np.maximum(den,1e-6),0); f = np.clip(i+np.clip(o,-1,1),0,len(s)-1)
        return f.astype(np.float32)
    @staticmethod
    def _even(f, T, P, n=26):
        """neighbouring corners share nearly the same place on the chain (far from the chain more than close to it)"""
        E = np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); E = np.concatenate([E,E[:,::-1]]); w = ss(16,70,np.min(np.hypot(P[:,None,0]-SPINE[None,:,0],P[:,None,1]-SPINE[None,:,1]),1)-26)*.8; c = np.maximum(np.bincount(E[:,0],minlength=len(f)),1); g = f.astype(np.float64)
        for _ in range(n): g = g*(1-w)+w*np.bincount(E[:,0],g[E[:,1]],len(f))/c
        return g.astype(np.float32)
    def zhead(self, P):
        """relief of the head, art px towards us"""
        x,y = P[:,0]-690,P[:,1]-335; r = np.sqrt((x/158)**2+(y/140)**2); r0,L = .78,.75; z = 82*np.where(r < r0,np.sqrt(np.clip(1-r*r*.92,.05,1)),.6634-1.0817*L*(1-np.exp(-np.maximum(r-r0,0)/L))); z -= 24*ss(.95,1.75,r)      # a ball whose rim never gets steep: nothing folds when the head tips
        z += 40*np.exp(-((P[:,0]-701)/46)**2-((P[:,1]-384)/36)**2); up = ss(250,110,P[:,1]); horn = up*np.exp(-((np.abs(x)-60)/95)**2); return (z+18*horn).astype(np.float32)
    # ------------------------------------------------------------------ pose of the moment (arrays over the sub-frames)
    def pose(self, ts):
        m = self.m; f = (np.asarray(ts,float)-motion.T0)*motion.HZ; i = np.clip(np.floor(f).astype(int),0,motion.N-2); a = np.clip(f-i,0,1); q = _Mesh()
        def g(v): b = a.reshape((-1,)+(1,)*(v.ndim-1)); return (v[i]*(1-b)+v[i+1]*b).astype(np.float32).reshape(len(i),-1)
        for k,v in vars(m).items():
            if isinstance(v,np.ndarray): setattr(q,k,g(v))
            elif isinstance(v,motion.Motion): o = _Mesh(); [setattr(o,kk,g(vv)) for kk,vv in vars(v).items()]; setattr(q,k,o)
        return q
    # ------------------------------------------------------------------ bending
    @staticmethod
    def _rot(X, Y, piv, ang):
        """turns by ang (degrees, clockwise on the screen = +), ang may differ from point to point"""
        a = ang*_D; c,s = np.cos(a),np.sin(a); x,y = X-piv[...,0],Y-piv[...,1]; return piv[...,0]+c*x-s*y, piv[...,1]+s*x+c*y
    def wing(self, W, q):
        o = q.L if W.sg > 0 else q.R; sg = W.sg; P = W.P; X = np.broadcast_to(P[:,0],(len(q.t),len(P))); Y = P[:,1][None]; rho = np.minimum(W.rho,1.25)
        b = o.bend[:,W.f]*W.isf; th = sg*(b*rho**1.5+o.spread*W.fan*ss(.0,.30,rho)*W.isf); X,Y = self._rot(X,Y,W.piv,th); r = th
        kb = (o.bend@W.kbend.T)*W.kr*(1-W.isf)*.16; X,Y = self._rot(X,Y,W.W.astype(np.float32),sg*kb); r = r+sg*kb        # the small feathers go along a little
        fx = sg*o.flex*W.hand; X,Y = self._rot(X,Y,W.W.astype(np.float32),fx); r = r+fx
        dx,dy = X-W.S[0],Y-W.S[1]; ax,bx = W.ax,W.bx; A = dx*ax[0]+dy*ax[1]; B = dx*bx[0]+dy*bx[1]; sw,pr = o.sweep*_D,o.pron*_D
        near = ss(40,240,np.hypot(dx,dy)); cs = 1-(1-np.cos(sw))*near; ct = 1-(1-np.cos(pr))*near; Z = A*np.sin(sw)*near-B*np.sin(pr)*near-46+10*near
        A2,B2 = A*cs,B*ct; dx = A2*ax[0]+B2*bx[0]; dy = A2*ax[1]+B2*bx[1]
        rr = np.hypot(dx,dy)/620.; an = sg*(o.a+o.curl*rr**1.3); a = an*_D; c,s = np.cos(a),np.sin(a); x,y = c*dx-s*dy,s*dx+c*dy
        tx = -np.sin(sw)*ax[0]+np.sin(pr)*bx[0]; ty = -np.sin(sw)*ax[1]+np.sin(pr)*bx[1]; bx_,by_ = (c*tx-s*ty)*near,(s*tx+c*ty)*near
        return W.S[0]+x, W.S[1]+y-.10*o.a, Z, r+an, bx_, by_
    def head_xf(self, q, X, Y, Z, w=1.):
        """nod, turn and tilt of the head about the neck; w: share"""
        x,y = X-NECK[0],Y-NECK[1]; p,yw,ro = q.hpitch*_D,q.hyaw*_D,q.hroll*_D; cp,sp = np.cos(p),np.sin(p); cy,sy = np.cos(yw),np.sin(yw); cr,sr = np.cos(ro),np.sin(ro)
        y1 = y*cp+Z*sp; z1 = Z*cp-y*sp; x2 = x*cy+z1*sy; z2 = z1*cy-x*sy; x3 = x2*cr-y1*sr; y3 = x2*sr+y1*cr
        x3 = x3+NECK[0]+q.hx; y3 = y3+NECK[1]+q.hy; z3 = z2+26+12*q.bow; return X+(x3-X)*w, Y+(y3-Y)*w, Z+(z3-Z)*w, q.hroll*w, sy*w, sp*w
    def part(self, n, q, P, M=None):
        """local movement of one part in the space of the body: x y z, turn, tilt x y"""
        S = len(q.t); X = np.broadcast_to(P[:,0],(S,len(P))); Y = np.broadcast_to(P[:,1],(S,len(P))); O = np.zeros((S,1),np.float32); v = lambda a,b: np.array([a,b],np.float32); R = self._rot; nm = n.rstrip('*')
        if nm == 'HEAD' or nm == 'TUFT':
            z = self.zhead(P); r = O
            if nm == 'HEAD':
                e = getattr(M,'ear',None)
                if e is None: e = np.zeros(len(P),np.float32)
                k = e; left = P[:,0] < 690; an = np.where(left,q.earL,q.earR)*k*1.5; piv = np.where(left[:,None],v(630,330),v(765,335)).astype(np.float32); X,Y = R(X,Y,piv,an); r = an
            else:
                rr = np.hypot(P[:,0]-772,P[:,1]-212)/110.; an = q.tuft*np.minimum(rr,1.5)**1.6; X,Y = R(X,Y,v(772,212),an); r = an; z = z+10+8*np.minimum(rr,1)
            x,y,zz,a,tx,ty = self.head_xf(q,X,Y,z[None]); return x,y,zz,r+a,tx,ty
        if nm == 'BODY':
            w = ss(505,415,P[:,1]); x,y,zz,a,tx,ty = self.head_xf(q,X,Y,np.zeros((1,len(P)),np.float32),w); return x,y,zz+14*np.exp(-((P[:,0]-685)/75)**2),a,tx,ty
        if nm in('CURL_L','CURL_R'):
            c = v(590,398) if nm == 'CURL_L' else v(735,447); rr = np.hypot(P[:,0]-c[0],P[:,1]-c[1])/(118. if nm == 'CURL_L' else 90.); an = (q.curlL if nm == 'CURL_L' else q.curlR)*np.minimum(rr,1.3)**1.25; X,Y = R(X,Y,c,an)
            w = 1-.62*ss(395,515,P[:,1]); x,y,zz,a,tx,ty = self.head_xf(q,X,Y,np.full((1,len(P)),18.,np.float32),w); return x,y,zz,an+a,tx,ty
        if nm == 'ARM_L':
            u = np.array([-.80,-.60]); s = (P-np.array([548.,522.]))@u; we = ss(-30,34,s); s2 = (P-np.array([496.,480.]))@u; ww = ss(-20,24,s2); sh = ss(2,46,(P-np.array([590.,530.]))@np.array([-.97,-.1]))
            X,Y = R(X,Y,v(494,478),q.wrist*ww); X,Y = R(X,Y,v(548,522),q.elbow*we); X,Y = R(X,Y,v(590,530),q.shL*sh); return X,Y,np.broadcast_to(30.*we,X.shape),q.wrist*ww+q.elbow*we+q.shL*sh,O,O
        if nm == 'ARM_R':
            s = P[:,0]; w = ss(752,806,s); ww = ss(806,842,s); X,Y = R(X,Y,v(822,565),q.wristR*ww); X,Y = R(X,Y,v(757,566),q.armR*w); return X,Y,np.broadcast_to(14.*w,X.shape),q.wristR*ww+q.armR*w,O,O
        if nm in('LEG_L','LEG_R'):
            hip,ank = (v(545,722),v(572,800)) if nm == 'LEG_L' else (v(688,738),v(700,810)); a,f = (q.legL,q.footL) if nm == 'LEG_L' else (q.legR,q.footR); w = ss(ank[1]-24,ank[1]+30,P[:,1]+(P[:,0]-ank[0])*.25); hw = ss(690,800,P[:,1]) if nm == 'LEG_L' else ss(690,790,P[:,1])
            X,Y = R(X,Y,ank,f*w); X,Y = R(X,Y,hip,a); return X,Y+q.drag*hw,np.broadcast_to((24. if nm == 'LEG_L' else 8.)-46*q.trail*hw,X.shape),f*w+a,O,O+.30*q.trail
        if nm == 'TAIL':
            s,c,tg = self.sp; f = getattr(M,'sf',None)
            if f is None:
                f = self._spine(P) if M is None else self._even(self._spine(P),M.T,P)
                if M is not None: M.sf = f
            n_ = len(s); u = np.linspace(0,1,n_); J = q.tail.shape[1]; jj = np.concatenate([[0],(np.arange(J)+.7)/J]); th = np.stack([np.interp(u,jj,np.concatenate([[k],r+k])) for k,r in zip(q.tailroot[:,0],q.tail)])     # S x n
            a = th*_D; tx = tg[:,0]*np.cos(a)-tg[:,1]*np.sin(a); ty = tg[:,0]*np.sin(a)+tg[:,1]*np.cos(a); h = s[1]-s[0]; st = 1+.045*q.trail*u; cx = c[0,0]+np.concatenate([np.zeros((S,1)),np.cumsum((tx[:,1:]+tx[:,:-1])*.5*h*st[:,1:],1)],1); cy = c[0,1]+np.concatenate([np.zeros((S,1)),np.cumsum((ty[:,1:]+ty[:,:-1])*.5*h*st[:,1:],1)],1)
            i = np.minimum(f.astype(int),n_-2); k = f-i; g = lambda z: z[:,i]*(1-k)+z[:,i+1]*k; c0 = c[i]*(1-k)[:,None]+c[i+1]*k[:,None]; d = P-c0; A = g(a); cs,sn = np.cos(A),np.sin(A)
            x = g(cx)+cs*d[:,0]-sn*d[:,1]; y = g(cy)+sn*d[:,0]+cs*d[:,1]; uu = f/(n_-1); z = -34-20*np.sin(np.pi*np.minimum(uu*1.6,1))+72*ss(.45,1,uu)-60*q.trail*ss(.1,1,uu); return x,y+q.drag*ss(0,.5,uu)*.8,np.broadcast_to(z,x.shape),A/_D,O,O
        raise KeyError(n)
    def body_xf(self, q, X, Y, Z, r, tx, ty):
        """breathing, stretch, lean, turn, perspective, way: body space -> art px of the garden"""
        x,y = X-CHEST[0],Y-CHEST[1]; b = q.breath*2.6*np.exp(-(x*x+(y-20)**2)/(2*88.**2))/60.; x = x*(1+b)*(1-.45*q.squash); y = y*(1+b*.45)*(1+q.squash)
        p,yw,ro = q.pitch*_D,q.yaw*_D,q.roll*_D; cp,sp = np.cos(p),np.sin(p); cy,sy = np.cos(yw),np.sin(yw); y1 = y*cp+Z*sp; z1 = Z*cp-y*sp; x2 = x*cy+z1*sy; z2 = z1*cy-x*sy
        D = 2120*.34/q.s; f = D/np.maximum(D-z2,D*.25); x2 = x2*f; y1 = y1*f; cr,sr = np.cos(ro),np.sin(ro); ax = q.x+q.s*(x2*cr-y1*sr); ay = q.y+q.bob+q.s*(x2*sr+y1*cr)
        a = (r+q.roll)*_D; return ax,ay,np.cos(a),np.sin(a),np.clip(tx+sy,-.75,.75),np.clip(ty+sp,-.75,.75),f
    def points(self, t, pts, part='BODY'):
        """art px of points given in px of the 1351 art that sit on a part"""
        P = np.asarray(pts,np.float32).reshape(-1,2); ts = np.atleast_1d(t); q = self.pose(ts); r = self.body_xf(q,*self.part(part,q,P)); o = np.stack([np.broadcast_to(r[i],(len(ts),len(P))) for i in(0,1)],-1); return o if np.ndim(t) else o[0]
    # ------------------------------------------------------------------ all corners of some moments
    def build(self, ts, shade=True):
        q = self.pose(ts); S = len(ts); out = {}
        for W in(self.WR,self.WL):
            v = [np.broadcast_to(a,(S,len(W.P))) for a in self.body_xf(q,*self.wing(W,q))]
            for n,(a,b) in zip(W.names,W.cut): out[n] = [x[:,a:b] for x in v]
        for n in ORDER:
            if n in out: continue
            M = self.mesh[n]; out[n] = [np.broadcast_to(a,(S,len(M.P))) for a in self.body_xf(q,*self.part(n,q,M.P,M))]
        for n in SHADE if shade else ():
            M = self.mesh[n+'*']; v = [np.broadcast_to(a,(S,len(M.P))) for a in self.body_xf(q,*self.part(n,q,M.P,M))]; v[0] = v[0]+q.s*M.shift[0]; v[1] = v[1]+q.s*M.shift[1]; out[n+'*'] = v
        for n,v in out.items(): v.append(self._sun(n,v,q))
        return q,out
    def _sun(self, n, v, q):
        """how much sun reaches a corner: the body shades the wing on its far side, the chin the neck, leaves break the light"""
        P = self.mesh[n].P; nm = n.rstrip('*'); s = np.ones(len(P),np.float32)
        if nm[:2] == 'L_': s = .40+.55*ss(120,520,np.hypot(P[:,0]-600,P[:,1]-470))
        elif nm == 'BODY': s = 1-.62*ss(505,452,P[:,1]-.10*(P[:,0]-690))
        elif nm == 'TAIL': s = .62+.38*ss(470,760,P[:,0]+.35*(P[:,1]-900))
        elif nm == 'LEG_L': s = .80+.20*ss(480,610,P[:,0])
        elif nm == 'CURL_L': s = np.full(len(P),.5,np.float32)
        elif nm == 'ARM_L': s = .62+.30*ss(600,430,P[:,0])
        return (s*self.dapple(v[0],v[1])).astype(np.float32)
    def dapple(self, x, y):
        """sunlight between the leaves, standing still in the garden (art px)"""
        a = x*.86+y*.50; b = -x*.50+y*.86; w = .5*np.sin(b/23.+1.7*np.sin(a/71.+.6)+.4)+.3*np.sin(b/41.-a/97.+2.1)+.2*np.sin(a/33.+b/57.); return 1-.30*ss(-.10,-.75,w)
    # ------------------------------------------------------------------ drawing
    def _draw(self, ts, W, H, x_off, y_off, ppa, V, q, wt, shade=True, G=None, side=None):
        """V: corners in output px"""
        L = []; keep = []; sc = float(np.mean(q.s))*ppa/K; k = float(np.clip(-2*np.log2(max(sc*1.06,1e-3)),0,5)); k0 = int(np.floor(k)); fr = float(ss(.40,.60,k-k0)); k1 = min(k0+1,5); S = len(ts)
        if fr <= .001: k1 = k0; fr = 0.
        elif fr >= .999: k0 = k1; fr = 0.
        for n in ORDER:
            if side and n == 'TAIL': side.nw = len(L)
            if side and n == 'HEAD': side.nb = len(L)
            for key in((n+'*',n) if shade and n in SHADE else (n,)):
                M = self.mesh[key]; v = V[key]; nv = len(M.P); b = np.empty((S,nv,10),np.float32); b[...,0] = v[0]-x_off; b[...,1] = v[1]-y_off; b[...,2] = M.u[:,0]; b[...,3] = M.u[:,1]; b[...,4] = v[2]; b[...,5] = v[3]; b[...,6] = v[4]; b[...,7] = v[5]; b[...,8] = v[7]; b[...,9] = 1
                l = _Layer(); p = l.par
                if key.endswith('*'):
                    T = [M.tex,M.tex]; l.sc[:] = [M.sc,M.sc]; l.mix = 0; l.mode = 1; p[5],p[6],p[7] = .50,.30,.30; p[8] = 1.; p[10] = 1
                else:
                    T = [self.tex(n,k0),self.tex(n,k1)]; l.sc[:] = [2**(-k0/2.),2**(-k1/2.)]; l.mix = fr; l.mode = 0; w = n[:2] in('L_','R_'); hd = n == 'HEAD'; p[0] = 1.34 if hd else 1; p[1] = 1; p[2] = .50 if w else .62; p[3] = .42 if w else .25; p[4] = 1; p[5],p[6],p[7] = (1.04,1.,.97) if hd else (1.,1.,1.); p[8] = 1; p[10] = .85 if w else (.55 if n == 'HEAD' else .8); p[11] = float(S >= 7 and float(np.hypot(v[0][-1]-v[0][0],v[1][-1]-v[1][0]).max()) > 14)
                for i in(0,1): l.tex[i] = T[i].ctypes.data; l.w[i] = T[i].shape[1]; l.h[i] = T[i].shape[0]
                l.V = b.ctypes.data; l.nv = nv; l.T = M.T.ctypes.data; l.nt = len(M.T); keep.append((b,T)); L.append(l)
        arr = (_Layer*len(L))(*L); out = np.zeros((H,W,4),np.float32); wt = np.ascontiguousarray(wt,np.float32); G = np.ascontiguousarray(self.G if G is None else G)
        _lib.render(arr,len(L),ctypes.c_void_p(G.ctypes.data),S,ctypes.c_void_p(wt.ctypes.data),ctypes.c_void_p(out.ctypes.data),W,H,self.nth,ctypes.byref(side) if side else None); return out
    def _side(self, t, c, org, ppa):
        """softness across the way for what sweeps past fast (None: nothing is fast). c: corners when the plain shutter opens and closes, art px"""
        sd = _Side(); law = lambda m: SIDE['k']*np.maximum(m-SIDE['free'],0)*ppa; n = 13; top = 0.; far = []
        for i,W in enumerate((self.WL,self.WR)):
            x,y = (np.concatenate([c[k][j] for k in W.names],1) for j in(0,1)); p = self.points(t,[W.S])[0]; far.append((np.hypot(x[1]-x[0],y[1]-y[0]),np.hypot(x.mean(0)-p[0],y.mean(0)-p[1]),p))
        sd.step = st = float(max(d.max() for _,d,_ in far))*ppa/(n-1)
        for i,(m,d,p) in enumerate(far):
            f = d*ppa/st; j = np.clip(f.astype(int),0,n-2); a = f-j; w = np.bincount(j,1-a,n)+np.bincount(j+1,a,n); s = np.bincount(j,(1-a)*m,n)+np.bincount(j+1,a*m,n); ok = w > .5; v = np.interp(np.arange(n),np.nonzero(ok)[0],s[ok]/w[ok])
            v = np.convolve(np.pad(v,1,'edge'),[.25,.5,.25],'valid'); r = np.minimum(law(v),8.*ppa/1.8); sd.r[i][:] = [float(z) for z in r]; top = max(top,float(r.max())); sd.cx[i] = (p[0]-org[0])*ppa; sd.cy[i] = (p[1]-org[1])*ppa
        v = c['BODY']; sd.rb = float(SIDE['body']*law(np.hypot((v[0][1]-v[0][0]).mean(),(v[1][1]-v[1][0]).mean()))); return sd if max(top,sd.rb) > .5 else None
    def _cam(self, fmt, ts, t):
        """scale and shift per sub-frame, so that art px of the moment ts become art px of the picture at t"""
        import camera
        c0 = camera.window(fmt,t); r = []
        for s in ts: c = camera.window(fmt,float(s)); k = c0[2]/c[2]; r.append((k,c0[0]-c[0]*k,c0[1]-c[1]*k))
        return np.array(r,np.float32)[:,:,None],c0
    def frame(self, t, px_per_art, fmt=None, shutter=.5, nsub=None, step=2.6, glints=True):
        """-> rgba (premultiplied, linear light, float32), x0, y0 (art px of the top left corner).
        fmt 'wide' or 'tall': the blur is that of the moving film camera and the pixels lie on its grid"""
        t = float(t); ppa = float(px_per_art); h = shutter/30.; org = (0.,0.)
        def corners(ts, shade=True):
            q,c = self.build(ts,shade)
            if fmt: k,_ = self._cam(fmt,ts,t); c = {n:[v[0]*k[:,0]+k[:,1],v[1]*k[:,0]+k[:,2]]+v[2:] for n,v in c.items()}
            return q,c
        if fmt: c0 = self._cam(fmt,[t],t)[1]; org = (c0[0]-c0[2]/2,c0[1]-c0[3]/2)
        _,c = corners([t-h/2,t+h/2],False); side = self._side(t,c,org,ppa); mv = max(float(np.hypot(v[0][1]-v[0][0],v[1][1]-v[1][0]).max()) for v in c.values())*ppa
        n = nsub or int(np.clip(np.ceil(mv*SOFT/step),1,30)); u = (np.arange(n)+.5)/n-.5; ts = t+u*h*(SOFT if n > 2 else 1.); wt = 1+np.cos(2*np.pi*u); wt = (wt/wt.sum()).astype(np.float32); q,V = corners(ts); e = self.pose([t]); self._set_face(e.eye[0,0],e.mouth[0,0])
        V = {k:[(v[0]-org[0])*ppa,(v[1]-org[1])*ppa]+v[2:] for k,v in V.items()}; pad = 2+int((40*ppa) if glints and self._glints(t) else 0)
        xs = [min(float(v[0].min()) for v in V.values()),max(float(v[0].max()) for v in V.values())]; ys = [min(float(v[1].min()) for v in V.values()),max(float(v[1].max()) for v in V.values())]
        X0,Y0 = int(np.floor(xs[0]))-2,int(np.floor(ys[0]))-2; X1,Y1 = int(np.ceil(xs[1]))+2,int(np.ceil(ys[1]))+2
        if side: X0 -= 24; X1 += 24
        if fmt: Wd,Hg = int(round(c0[2]*ppa)),int(round(c0[3]*ppa)); X0,Y0,X1,Y1 = max(X0,-8),max(Y0,-8),min(X1,Wd+8),min(Y1,Hg+8)
        if X1-X0 < 1 or Y1-Y0 < 1: self.last = dict(nsub=0,move=mv,size=(1,1)); return np.zeros((1,1,4),np.float32),org[0]+X0/ppa,org[1]+Y0/ppa
        up = 1-1/(1+(self.height(t)/1.4)**2); G = self.G.copy(); G[9,:3] = G[9,:3]*(1-up)+np.array([.150,.150,.158],np.float32)*up       # higher up the green light of the lawn gives way to that of the sky
        for i in(0,1) if side else (): side.cx[i] -= X0; side.cy[i] -= Y0
        out = self._draw(ts,X1-X0,Y1-Y0,X0,Y0,ppa,V,q,wt,G=G,side=side); self.last = dict(nsub=n,move=round(mv,1),size=(X1-X0,Y1-Y0),side=round(max(max(side.r[0]),max(side.r[1])),1) if side else 0.)
        self._edge(out,float(np.mean(q.s))*ppa/.34,mv)
        if glints: self._sparkle(out,t,X0,Y0,ppa,org,float(np.mean(q.s)))
        return out,org[0]+X0/ppa,org[1]+Y0/ppa
    @staticmethod
    def shutter(t):
        """how long the film camera's shutter is open, in frames: half a frame while it stands; shorter from the strong beats on, when the eye travels up with the face, so that the last smile stays clear; longer again when only the tail is left"""
        return .5-.28*float(ss(4.0,4.32,t))+.20*float(ss(5.30,5.50,t))
    def on_screen(self, t, fmt='wide', scale=1.0, **kw):
        """-> rgba, sx, sy: whole px of the picture of the film camera (1920x1080 or 1080x2160 times scale)"""
        import camera
        kw.setdefault('shutter',self.shutter(t)); ppa = float(camera.px_per_art(fmt,t))*scale; r,x0,y0 = self.frame(t,ppa,fmt=fmt,**kw); c = camera.window(fmt,t); return r,int(round((x0-c[0]+c[2]/2)*ppa)),int(round((y0-c[1]+c[3]/2)*ppa))
    def _edge(self, out, k, mv=0.):
        """evening sun on the outline that faces it (upper right)"""
        a = out[...,3]; d = EDGE['width']*k; b = cv2.warpAffine(cv2.GaussianBlur(a,(0,0),max(d*.45,.5)),np.array([[1,0,-d*.86],[0,1,d*.50]]),(a.shape[1],a.shape[0]),flags=cv2.INTER_LINEAR); e = np.clip(a-b,0,1)*EDGE['k']/(1+(mv/(k*16.))**2)      # what moves fast has no sharp line of light
        for i,c in enumerate(EDGE['col']): o = out[...,i]; o += e*c*np.clip(1-.75*o,.15,1)
    # ------------------------------------------------------------------ the four marks flash once each
    def _glints(self, t): return [(n,(t-b)/.62) for n,b in motion.FR['chest_glints'].items() if 0 < (t-b+.05)/.67 < 1]
    def _sparkle(self, out, t, X0, Y0, ppa, org, s):
        for n,_ in self._glints(t):
            u = (t-motion.FR['chest_glints'][n]+.05); a = float(ss(0,.11,u)*(1-ss(.13,.62,u))); p = self.points(t,[MARKS[n]])[0]; cx,cy = (p[0]-org[0])*ppa-X0,(p[1]-org[1])*ppa-Y0; k = s*ppa; R = 95*k
            x0,x1,y0,y1 = max(int(cx-R),0),min(int(cx+R)+2,out.shape[1]),max(int(cy-R),0),min(int(cy+R)+2,out.shape[0])
            if x1 <= x0 or y1 <= y0 or a <= .002: continue
            x,y = np.meshgrid((np.arange(x0,x1)+.5-cx)/k,(np.arange(y0,y1)+.5-cy)/k); r2 = x*x+y*y; col = np.array(GLOW[n],np.float32); al = out[y0:y1,x0:x1,3]
            # the mark itself lights up, a band of light crosses it, a small star turns a little (clockwise) and is gone
            disc = np.exp(-(r2/(17.5**2))**2); band = np.exp(-((x*.80+y*.60-(-34+u*170))/7.)**2)*disc*float(1-ss(.36,.46,u)); g = a*(np.exp(-r2/(2*13.**2))*.55+np.exp(-r2/(2*34.**2))*.16)
            w = (18+u*46)*_D; c_,s_ = np.cos(w),np.sin(w); X,Y = (x-9)*c_+(y+9)*s_,-(x-9)*s_+(y+9)*c_; ln = 46*a+4; ray = lambda p_,q_: np.exp(-np.abs(q_)/(1.05+2.2*np.exp(-np.abs(p_)/6.)))*np.exp(-(np.abs(p_)/(ln*.42))**1.35); star = a*(ray(X,Y)+ray(Y,X)); core = a*np.exp(-((x-9)**2+(y+9)**2)/(2*3.4**2))
            e = (col*(g+1.1*a*disc*.55)[...,None]+np.array([1.,.93,.80])*(1.0*band+1.25*star+1.6*core)[...,None]).astype(np.float32); o = out[y0:y1,x0:x1]; o[...,:3] += e*(1-.25*np.clip(o[...,:3],0,1))
    # ------------------------------------------------------------------ for the composer
    def path(self, t):
        """x, y (art px of the middle of the four chest marks, bob included), scale (art px per px of the 1351 art)"""
        q = self.pose([t]); return float(q.x[0,0]),float(q.y[0,0]+q.bob[0,0]),float(q.s[0,0])
    def height(self, t):
        """metres between the lowest point of the tail and the lawn (0 = touches)"""
        q = self.pose([t]); r = self.body_xf(q,*self.part('TAIL',q,self.mesh['TAIL'].P,self.mesh['TAIL'])); d = D0*.34/float(q.s[0,0]); return max(0.,EYE-(float(r[1].max())-700)*d/FOCAL)
    ANCHOR = dict(chest=('BODY',(687,555)), coin=('BODY',MARKS['coin']), book=('BODY',MARKS['book']), heart=('BODY',MARKS['heart']), star=('BODY',MARKS['star']), belly=('BODY',(660,680)), head=('HEAD',(695,300)), eye_l=('HEAD',(645,325)), eye_r=('HEAD',(745,365)),
                  mouth=('HEAD',(690,420)), horns=('TUFT',(735,150)), paw_l=('ARM_L',(455,440)), paw_r=('ARM_R',(870,540)), foot_l=('LEG_L',(590,850)), foot_r=('LEG_R',(720,865)), tail_low=('TAIL',(585,1048)), tail_tip=('TAIL',(1040,800)))
    def anchor(self, t, name):
        """art px (x, y) of a place on the dragon at the moment t (bob, bending and way included): see ANCHOR, also wing_l and wing_r (tips)"""
        if name in('wing_l','wing_r'):
            W,n = (self.WL,'L_C') if name == 'wing_l' else (self.WR,'R_C'); q = self.pose([t]); r = self.body_xf(q,*self.wing(W,q)); i = int(np.argmin(((W.P-np.array(TIP[n]))**2).sum(1))); return float(r[0][0,i]),float(r[1][0,i])
        part,p = self.ANCHOR[name]; o = self.points(float(t),[p],part)[0]; return float(o[0]),float(o[1])
    def visible(self, fmt, t):
        """is any part of the dragon in the picture of the film camera?"""
        import camera
        q,V = self.build([t-.014,t+.014],False); cx,cy,w,h = camera.window(fmt,t); return any(float(v[1].max()) > cy-h/2 and float(v[1].min()) < cy+h/2 and float(v[0].max()) > cx-w/2 and float(v[0].min()) < cx+w/2 for v in V.values())
    def beat(self, t):
        """push of the wings on the air, 0..1: 1 = fastest moment of a strong down-beat (for grass, petals, the ring of wind); a soft beat gives about .25"""
        m = self.m; w = np.gradient(m.a,1/motion.HZ); return float(np.clip(-np.interp(t,m.t,w)/360.,0,1))
    # ------------------------------------------------------------------ the shadow on the lawn
    def _ground(self, V, q):
        """corners of the dragon thrown on the lawn by the sun: art px"""
        o = {}; s = float(np.mean(q.s)); d = D0*.34/s; D = 2120*.34/s
        for n,v in V.items():
            if n.endswith('*'): continue
            X = (v[0]-512)*d/FOCAL; H = np.maximum(EYE-(v[1]-700)*d/FOCAL,0); Z = D*(1-1/v[6])*s*d/FOCAL; Dg = np.maximum(d-Z+SUN[1]/-SUN[2]*H,1.2); Xg = X+SUN[0]/-SUN[2]*H; o[n] = (512+FOCAL*Xg/Dg,700+FOCAL*EYE/Dg)
        return o
    def shadow_strength(self, t):
        """0..1: how dark the shadow on the lawn is (1 = hovering, 0 = the dragon is far up)"""
        return float((1-ss(.55,2.9,self.height(t)))*(1-ss(4.55,5.2,t)))
    def shadow_position(self, t):
        """middle of the sun shadow and of the soft shade right below the dragon, art px: (x, y), (x, y)"""
        q,V = self.build([t],False); g = self._ground({'BODY':V['BODY']},q)['BODY']; x,_,s = self.path(t); d = D0*.34/s; return (float(g[0].mean()),float(g[1].mean())),(float(512+(x-512)),float(700+FOCAL*EYE/d))
    def shadow(self, t, px_per_art=1.):
        """-> sun, sky (float32, 0..1: share of the sunlight / of the light of the sky that is taken away; strength included), x0, y0 (art px of the top left corner)"""
        ppa = float(px_per_art); g = .5; q,V = self.build([t],False); G = self._ground(V,q); k = self.shadow_strength(t); (sx,sy),(ax,ay) = self.shadow_position(t); h = self.height(t)
        x0,x1,y0,y1 = -420,1100,1040,1420; W,H = int((x1-x0)*g),int((y1-y0)*g); U = {n:[(G[n][0]-x0)*g,(G[n][1]-y0)*g]+V[n][2:] for n in G}
        if k > .002: a = np.clip(self._draw([t],W,H,0,0,g,U,q,np.ones(1,np.float32),shade=False)[...,3],0,1)
        else: a = np.zeros((H,W),np.float32)
        hh = h+.6; a = cv2.GaussianBlur(a,(0,0),sigmaX=(7+13*hh)*g,sigmaY=(3+5*hh)*g); a = np.clip(a*1.15,0,1)*k*.86                         # the penumbra: leaves and the size of the sun
        # soft shade right below: every low part takes some of the sky from the grass under it, the nearer the more
        s = float(np.mean(q.s)); d = D0*.34/s; T = V['TAIL']; xs = np.linspace(x0+.5/g,x1-.5/g,W); low = np.full(W,-1e9)
        for n in('TAIL','LEG_L','LEG_R'): i = np.clip(((V[n][0][0]-x0)*g).astype(int),0,W-1); np.maximum.at(low,i,V[n][1][0])
        up = np.clip(EYE-(low-700)*d/FOCAL,.0,9.); near = cv2.GaussianBlur((np.exp(-up/.30)*(low > 0)).astype(np.float32)[None],(0,0),9*g)[0]; far = cv2.GaussianBlur((np.exp(-up/1.1)*(low > 0)).astype(np.float32)[None],(0,0),34*g)[0]
        y = ((np.arange(H)+.5)/g+y0-ay)[:,None]; sky = np.clip(.84*near[None]*np.exp(-(y/13.)**2)+.34*far[None]*np.exp(-(y/34.)**2),0,1)*k
        f = ppa/g; S = (int(round(W*f)),int(round(H*f))); return cv2.resize(a,S,interpolation=cv2.INTER_CUBIC).clip(0,1).astype(np.float32),cv2.resize(sky.astype(np.float32),S,interpolation=cv2.INTER_CUBIC).clip(0,1),float(x0),float(y0)
    def cast(self, picture, fmt, t, scale=1.0):
        """lays the shadow on the lawn of a finished background of the film camera (linear light, H x W x 3, full picture), in place"""
        import camera
        if self.shadow_strength(t) < .003: return picture
        k = float(camera.px_per_art(fmt,t))*scale; cx,cy,w,h = camera.window(fmt,t); H,W = picture.shape[:2]; sun,sky,x0,y0 = self.shadow(t,1.); M = np.array([[k,0,(x0-cx+w/2)*k+.5*k-.5],[0,k,(y0-cy+h/2)*k+.5*k-.5]]); two = cv2.warpAffine(np.dstack([sun,sky]),M,(W,H),flags=cv2.INTER_LINEAR)
        y = np.nonzero(two.max((1,2)) > .002)[0]
        if len(y) == 0: return picture
        r = slice(y[0],y[-1]+1); p = picture[r]; two = two[r]; L = cv2.GaussianBlur(p @ np.array([.30,.60,.10],np.float32),(0,0),2.2*k/2+.3); lit = ss(.045,.20,L)          # only where the sun reaches the grass can it be taken away
        p *= 1-two[...,:1]*(lit[...,None]*np.array([.62,.57,.42],np.float32)+(1-lit[...,None])*.10); p *= 1-two[...,1:]*np.array([.76,.70,.63],np.float32); return picture

def _cr(t, y, u):
    """Catmull-Rom through evenly spaced keys"""
    n = len(t); f = u*(n-1); i = np.clip(f.astype(int),0,n-2); a = f-i; p = lambda j: np.where(j < 0,2*y[0]-y[1],np.where(j > n-1,2*y[-1]-y[-2],y[np.clip(j,0,n-1)]))
    p0,p1,p2,p3 = p(i-1),p(i),p(i+1),p(i+2); return p1+.5*a*(p2-p0+a*(2*p0-5*p1+4*p2-p3+a*(3*(p1-p2)+p3-p0)))
