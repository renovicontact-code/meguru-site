"""all movement of the front view over time, baked at 240 Hz (deterministic).  Angles in degrees, lengths in px of the 1351 px art unless noted."""
import json,os,numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); TL=json.load(open(os.path.join(HERE,'..','..','timeline.json'),encoding='utf-8')); FR=TL['front']
HZ=240; T0=-2.0; T1=6.6; T=T0+np.arange(int(round((T1-T0)*HZ))+1)/HZ; N=len(T)
def sm(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*t*(t*(6*t-15)+10)
def gs(v,s):
    """symmetric softening, s in seconds"""
    r=int(4*s*HZ)+1; k=np.exp(-.5*(np.arange(-r,r+1)/(s*HZ))**2); k/=k.sum(); return np.convolve(np.concatenate([np.full(r,v[0]),v,np.full(r,v[-1])]),k,'valid')
def d(v): return np.gradient(v,1/HZ)
def keys(k,s=.03):
    """goes from key to key, at rest in every key (cosine), then softened"""
    k=np.array(k,float); i=np.clip(np.searchsorted(k[:,0],T,side='right')-1,0,len(k)-2); u=np.clip((T-k[i,0])/(k[i+1,0]-k[i,0]),0,1); v=k[i,1]+(k[i+1,1]-k[i,1])*(.5-.5*np.cos(np.pi*u)); return gs(v,s) if s else v
def pchip(k):
    k=np.array(k,float); x,y=k[:,0],k[:,1]; h=np.diff(x); s=np.diff(y)/h; m=np.zeros(len(x))
    for i in range(1,len(x)-1):
        if s[i-1]*s[i]>0: w1=2*h[i]+h[i-1]; w2=h[i]+2*h[i-1]; m[i]=(w1+w2)/(w1/s[i-1]+w2/s[i])
    m[-1]=1.5*s[-1]-.5*m[-2]; i=np.clip(np.searchsorted(x,T,side='right')-1,0,len(x)-2); u=(np.clip(T,x[0],x[-1])-x[i])/h[i]
    v=y[i]*(1+2*u)*(1-u)**2+m[i]*h[i]*u*(1-u)**2+y[i+1]*u*u*(3-2*u)+m[i+1]*h[i]*u*u*(u-1); return v,m[-1]
def spring(target,w,z,x0=None):
    """follows the target like a weight on a spring; w in rad/s, z damping; target N or NxM"""
    tg=np.asarray(target,float); dt=1/HZ; x=np.array(tg[0] if x0 is None else x0,float); v=np.zeros_like(x); out=np.empty_like(tg); w=np.asarray(w,float); z=np.asarray(z,float)
    for i in range(len(tg)):
        for _ in range(2):
            a=w*w*(tg[i]-x)-2*z*w*v; v=v+a*dt/2; x=x+v*dt/2
        out[i]=x
    return out
def wander(seed,f,n=3):
    """slow never repeating drift, about -1..1"""
    r=np.random.RandomState(seed); o=np.zeros(N)
    for i in range(n): o+=np.sin(2*np.pi*(f*(1+.61803*i*.9)*T+r.rand()))/(1+.6*i)
    return o/1.75
class Motion: pass
def bake():
    m=Motion(); P=np.array(FR['path'],float)
    # ---- the way of the timeline
    x,_=pchip(P[:,[0,1]]); y,vy=pchip(P[:,[0,2]]); s,vs=pchip(P[:,[0,3]]); e=np.maximum(T-P[-1,0],0)
    m.x=gs(x+e*-140,.03); m.y=gs(y+e*vy-.5*2600*e*e,.02); m.s=gs(np.exp(np.log(s)+e*(vs/P[-1,3])),.02); m.sy=d(m.y)
    sb,st=FR['soft_beats'],FR['strong_beats']
    # ---- wings: angle of the whole wing against the pose of the art, up = +
    k=[(-2.0,-9),(-1.95,-12)]
    for b,up,dn in zip([-1.85,-.75]+sb,[8,8.5,9,9.5,8],[-15,-15,-16.5,-17,-14.5]): k+=[(b-.23,up),(b+.23,dn)]
    k=[q for q in k if q[0]>-1.9]; k=[(-2.1,-14)]+k
    k+=[(3.10,1.5),(3.36,6),(st[0]-.215,34),(st[0]+.205,-61),(st[1]-.205,29),(st[1]+.20,-56),(5.36,12),(5.75,24),(6.7,10)]
    a=keys(k,.030); m.a=a; w=d(a)
    late=np.interp(T-.012,T,a); m.aL=a*1.0+.6*wander(1,.31); m.aR=late*1.02+.6*wander(2,.27)-.6
    strong=sm(3.45,3.75,T); m.strong=strong
    def wing(al,seed):
        o=Motion(); w=d(al)
        lag=lambda c,B: -B*np.tanh(c*w/B)
        # every long feather bends on its own: the outer ones later and more
        c=np.array([.092,.086,.100,.098,.090,.082,.076,.072,.068,.060]); w0=np.array([15.5,17,14.2,14.8,15.6,16.6,17.8,18.8,19.8,20.5]); z=np.array([.52,.55,.5,.5,.52,.55,.58,.6,.62,.64])
        B=np.array([27,25,29,28,27,26,25,24,23,20])
        tg=np.stack([lag(ci,b) for ci,b in zip(c,B)],1)
        fl=np.stack([wander(seed*20+i,.9+.07*i)*.9 for i in range(10)],1)*(1+.6*strong[:,None])
        o.bend=spring(tg+fl,w0,z)
        o.spread=spring(4.6*np.tanh(-w/95)*(1+.9*strong)-1.0*np.tanh(np.maximum(w,0)/120)*(1+2.*strong)+.5*wander(seed+40,.4),13,.75)
        o.flex=spring(np.where(w>0,-.075*w,-.035*w)*(1+.15*strong),12.5,.72); o.flex=24*np.tanh(o.flex/24)
        o.curl=spring(lag(.058,17),16,.62)                       # the whole wing bends like a branch
        o.pron=spring(9+17*np.tanh(-w/170)*(1+.35*strong),14,.8)  # leading edge tips down on the way down
        up=np.clip(al/34,-2,1.2); o.sweep=spring(5-5.5*np.clip(al/12,-1.6,1.2)*(1-strong)+strong*np.where(up>0,-12*up,-15*up),13,.85)
        o.a=al; return o
    m.L=wing(m.aL,3); m.R=wing(m.aR,7)
    # ---- the body answers the beats
    env=1-sm(2.62,3.3,T); b0=sb[0]; per=1.1; m.bob=FR['bob']*.80*np.cos(2*np.pi*(T-b0-.02)/per)*env+FR['bob']*.12*wander(11,.23)*(1-sm(3.2,3.7,T))
    kick=np.zeros(N)
    for b,am in zip(st,(7.,8.)): kick+=am*np.exp(-.5*((T-b+.02)/.10)**2)-am*np.exp(-.5*((T-b-.20)/.13)**2)
    m.bob=m.bob+gs(kick,.02)                                  # + = down, art px
    vy=d(m.y+m.bob)/.34; acc=d(gs(vy,.03)); m.vy=vy
    m.roll=1.0*wander(12,.24)+.35*np.sin(2*np.pi*(T-.2)/2.2)*env-4.0*sm(3.9,5.2,T)
    m.yaw=2.2*wander(13,.21)*(1-sm(3.3,3.8,T))+3.0*sm(4.2,5.3,T)
    # top towards us = +
    m.pitch=1.4*wander(14,.26)*(1-sm(3.2,3.7,T))+keys([(-2.1,0),(3.15,0),(3.62,6.5),(4.02,-5),(4.5,7),(4.95,15),(5.3,34),(5.6,58),(6.7,70)],.05)
    m.squash=keys([(-2.1,0),(3.15,0),(3.66,-.030),(3.98,.036),(4.38,.004),(4.70,.030),(5.2,.012),(6.7,0)],.04)+.0045*np.cos(2*np.pi*(T-b0-.12)/per)*env
    m.breath=.5+.5*np.sin(2*np.pi*(T/2.75+.1)); m.breath=m.breath*(1-.4*strong)
    # ---- head
    bow=keys([(-2.1,0),(FR['bow'][0]-.12,0),(2.62,1),(2.80,1),(FR['bow'][1]+.06,0),(6.7,0)],.045); m.bow=bow
    hp=14.5*bow+1.6*wander(15,.33)*(1-sm(3.2,3.6,T))+keys([(-2.1,0),(3.12,0),(3.30,-2),(3.64,7.5),(4.02,-13),(4.5,-12),(5.1,-19),(5.6,-24),(6.7,-24)],.045)
    m.hpitch=spring(hp-2.2*np.tanh(vy/90)*env,19,.78)
    m.hyaw=1.8*wander(16,.29)*(1-sm(3.3,3.8,T))-3.0*(sm(.25,.7,T)-sm(1.75,2.2,T))
    m.hroll=1.1*wander(17,.26)*(1-sm(3.3,3.8,T))-3.4*(sm(.2,.65,T)-sm(1.8,2.25,T))+1.8*bow+2.2*sm(3.9,4.6,T)
    lagb=spring(m.bob,11,.6); m.hy=((lagb-m.bob)*.75)/.34*env+7*bow; m.hx=.8*wander(18,.31)
    # ---- the paw on the viewer's left waves three times from the elbow
    wv=np.zeros(N); a0,a1=FR['wave']; n=3; p=(a1-a0)/(n+.25)
    ph=(T-a0-.06)/p; en=sm(a0-.02,a0+.24,T)*(1-sm(a1-.42,a1+.02,T)); wv=en*np.sin(2*np.pi*(ph-.02)); m.wave=gs(wv,.018)
    lift=sm(a0-.42,a0+.12,T)*(1-sm(a1-.12,a1+.55,T))
    drop=keys([(-2.1,0),(3.2,0),(3.62,6),(4.0,-30),(4.42,-17),(4.8,-34),(5.6,-30),(6.7,-30)],.04)
    m.elbow=19.5*m.wave+4.0*lift-5.0*sm(1.9,2.6,T)+1.6*wander(19,.35)+spring(.030*vy*env,13,.55)+drop
    m.wrist=spring(-.040*d(gs(m.elbow,.02))*(1-.0*sm(3.4,3.7,T)),30,.6)+5.5*gs(np.interp(T-.075,T,m.wave),.02); m.wrist=13*np.tanh(m.wrist/13)      # the paw follows the forearm loosely
    m.shL=2.2*lift+.9*wander(20,.3)-spring(-.010*vy,9,.6)*-1+.35*drop
    m.armR=1.8*wander(21,.27)+spring(-.040*vy*env,10,.5)+keys([(-2.1,0),(3.2,0),(3.62,-5),(4.0,25),(4.42,12),(4.8,27),(5.6,24),(6.7,24)],.04)
    m.wristR=spring(-.09*d(gs(m.armR,.03)),16,.55)*1.0; m.wristR=15*np.tanh(m.wristR/15)
    # ---- legs hang and trail
    tr=keys([(-2.1,0),(3.2,0),(3.64,-.5),(4.06,1.),(4.42,.55),(4.84,1.05),(5.6,1.1),(6.7,1.1)],.045); m.trail=tr
    m.legL=2.2*wander(22,.29)+spring(.034*vy*env,8.5,.42)+spring(-7.0*tr,14,.55); m.legR=2.2*wander(23,.25)+spring(-.036*vy*env,7.8,.42)+spring(6.0*tr,12.5,.55)
    m.footL=spring(-.16*d(gs(m.legL,.03)),11,.45)+3*np.sin(2*np.pi*(T/2.9+.2))*(1-strong)+spring(13*tr,11,.5); m.footR=spring(-.16*d(gs(m.legR,.03)),10,.45)+3*np.sin(2*np.pi*(T/3.3+.55))*(1-strong)-spring(12*tr,10,.5)
    m.drag=spring(-.050*vy*env,8,.5)+spring(np.clip(-m.sy*.022,0,20)*sm(3.75,4.0,T),10,.6)   # legs and tail stay behind, px
    # ---- the crouch before the start (knees and feet drawn up, the body pressed together) and the long stretch of the two strong beats
    cr=keys([(-2.1,0),(3.24,0),(3.66,1),(3.93,0),(6.7,0)],.035); sx=keys([(-2.1,0),(3.74,0),(4.03,1),(4.36,.12),(4.60,.10),(4.80,.75),(5.2,.4),(6.7,.4)],.04)
    m.squash=m.squash-.055*cr+.045*sx; m.legL=m.legL+13*spring(cr,16,.8); m.legR=m.legR-11.7*spring(cr,15,.8)
    m.footL=m.footL-24*spring(cr,14,.7); m.footR=m.footR+21.6*spring(cr,13,.7); m.drag=m.drag-34*spring(cr,18,.8)+26*spring(sx,14,.7)
    # ---- tail: a chain, every joint later than the one before
    J=12; tail=np.zeros((N,J)); inc=np.zeros(N)
    held=keys([(-2.1,0),(3.25,0),(3.70,1),(4.02,0),(6.7,0)],.05); push=np.tanh(vy/130)*env
    for j in range(J):
        u=(j+1)/J; k=.35+.9*u
        wavej=(.45+1.25*u)*np.sin(2*np.pi*(T/2.85-.40*u-.05))*(1-.75*strong)+.45*u*wander(60+j//3,.37)
        inp=np.interp(T-.060*j,T,push)*-1.05*k                    # it stays behind when the body rises and falls
        lau=np.interp(T-.050*j,T,tr)*(8.6-4.2*u)                   # the curl opens and hangs down while the body shoots up
        up_=np.interp(T-.03*j,T,held)*-1.7*u                       # drawn up before the start
        inc=inc+spring(wavej+inp+lau+up_,15-5*u,.55+.1*u); tail[:,j]=inc
    m.tail=tail; m.tailroot=spring(-.014*vy*env,9,.5)
    # ---- hair
    gust=wander(30,.55)*.6+wander(31,1.15)*.35; push=-np.tanh(vy/120)
    dh=d(gs(m.hroll+m.roll,.03))
    m.tuft=spring(-2.2*push*(env+strong*1.2)+1.1*gust-.040*dh+1.0*bow-4.5*sm(3.75,4.1,T),12,.42)
    m.earL=spring(-3.4*push*(env+strong*1.3)+1.7*gust-.04*dh+2.5*bow,10.5,.42); m.earR=spring(3.4*push*(env+strong*1.3)+1.5*wander(33,.6)-.04*dh-2.5*bow,9.8,.42)
    m.curlL=spring(-3.0*push*(env+strong)+2.0*gust-.10*dh-.35*m.hpitch,9.5,.38); m.curlR=spring(3.0*push*(env+strong)+2.0*wander(34,.62)-.10*dh+.35*m.hpitch,10.5,.38)
    # ---- face: 1 = open
    ec,eo=FR['eyes_close'],FR['eyes_open']; c=np.clip((T-ec[0])/(ec[1]-ec[0]),0,1); o=np.clip((T-eo[0])/(eo[1]-eo[0]),0,1)
    m.eye=1-(c*c*(3-2*c))*(1-(1-(1-o)**2.2)); m.eye=gs(m.eye,.012)
    q=np.clip((T-FR['mouth_closes'][0])/(FR['mouth_closes'][1]-FR['mouth_closes'][0]),0,1); m.mouth=gs(1-q*q*q*(q*(6*q-15)+10),.014)
    m.t=T; return m
if __name__=='__main__':
    m=bake(); np.set_printoptions(precision=1,suppress=True,linewidth=180)
    for t in np.arange(0,5.7,.1):
        i=int(round((t-T0)*HZ)); print('%.1f'%t,'y%7.1f s%.3f'%(m.y[i],m.s[i]),'bob%6.1f'%m.bob[i],'aL%6.1f'%m.aL[i],'bend',m.L.bend[i][[0,3,7]],'spr%5.1f flex%6.1f curl%6.1f pr%6.1f sw%6.1f'%(m.L.spread[i],m.L.flex[i],m.L.curl[i],m.L.pron[i],m.L.sweep[i]),'head%6.1f elb%6.1f wr%6.1f arR%6.1f legs%5.1f%6.1f'%(m.hpitch[i],m.elbow[i],m.wrist[i],m.armR[i],m.legL[i],m.legR[i]),'tail',m.tail[i][[0,5,11]],'eye%.2f m%.2f'%(m.eye[i],m.mouth[i]))
