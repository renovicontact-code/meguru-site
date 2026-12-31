"""LAND: mountains, trees and garden behind the house, continued behind roof, arch, posts and trunk"""
import numpy as np, cv2, sys, time
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from contour import raster; from matte import lin,enc; from fill import inpaint,pushpull
cv2.setNumThreads(2); T=__import__('os').environ['FILM'] + '/world/tmp/'; K=3
Y0,Y1=280,900; W=3072; H=(Y1-Y0)*K; t0=time.time()
B=np.load(T+'base.npy',mmap_mode='r')[Y0*K:Y1*K].astype(np.float32)/65280.0
mk=np.load(T+'masks1.npz'); house=mk['house'][Y0*K:Y1*K]/65535.; arch=mk['arch'][Y0*K:Y1*K]/65535.; trunk=mk['trunk'][Y0*K:Y1*K]/65535.
z=np.load(T+'matte.npz'); a=np.ones((H,W),np.float32); P=lin(B); n=(640-Y0)*K; a[:n]=z['a'][Y0*K:].astype(np.float32)/65535; P[:n]=z['P'][Y0*K:].astype(np.float32); del z
# the canopy above the line (leaves of the big tree) does not belong here
line=np.array([(-5,270),(262,270),(290,350),(380,390),(440,440),(520,480),(620,490),(745,491),(800,489),(850,487),(880,481),(905,476),(925,473),(946,474),(1030,474),(1030,200),(-5,200)],float)*K-.5
can=raster(line,W,H,soft=0,y0=Y0*K)>.5
a[can]=0; P[can]=0
# what is hidden: house without the opening of the arch, and the trunk
solid=np.maximum(house*(1-arch),trunk); solid[can]=0
hid=(solid>.004); hid=cv2.dilate(hid.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))>0; hid[can]=0
hid[(904-Y0)*K:]=hid[(904-Y0)*K:]
E=enc(P)                                                            # premultiplied colours, coded: good enough for a texture search
d=cv2.distanceTransform(hid.astype(np.uint8),cv2.DIST_L2,5)
band=hid&(d<48*K)
full=np.dstack([E,a])
def part(name,x0,y0,x1,y1,allow,seed=3,near=0.0,keep_sky=False):
    s=np.s_[(y0-Y0)*K:(y1-Y0)*K,x0*K:x1*K]; h=band[s]; al=np.zeros((H,W),np.uint8)
    for (p,q,r,u) in allow: al[(q-Y0)*K:(u-Y0)*K,p*K:r*K]=1
    al=(al[s]>0)&~hid[s]&~can[s]&((cv2.erode((a[s]>.985).astype(np.uint8),np.ones((3,3),np.uint8))>0)|keep_sky)
    r=inpaint(full[s][...,:3],h,allowed=al,guide=full[s][...,3]*0.8,near=near,seed=seed,threads=2)
    g=pushpull(full[s][...,3],1-h.astype(np.float32)); m=full[s]; m[...,:3][h]=r[h]; full[s]=m; print(name,int(h.sum()),'%.0fs'%(time.time()-t0),flush=True); return g
# trunk first (right forest), then roof, then arch and lower parts
# a yellow speck that hangs in the air in front of the far mountain
y,x=549,690; s_=np.s_[(y-14-Y0)*K:(y+14-Y0)*K,(x-16)*K:(x+16)*K]; h=np.zeros((28*K,32*K),bool); q=full[s_]; h=cv2.dilate(((q[...,0]-q[...,2])>.32).astype(np.uint8),np.ones((9,9),np.uint8))>0
if h.any(): q[...,:3][h]=inpaint(q[...,:3],h,seed=2,threads=2)[h]; full[s_]=q
BLUE=np.array([.35,.55,1.0],np.float32); x0,y0,x1,y1=780,440,1024,880; s_=np.s_[(y0-Y0)*K:(y1-Y0)*K,x0*K:x1*K]
hb=(cv2.dilate((trunk[s_]>.004).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))>0); hb|=can[s_]&(np.mgrid[0:(y1-y0)*K,0:1][0]>(474-y0)*K); hb[:(500-y0)*K,(940-x0)*K:]=1; dd=cv2.distanceTransform(hb.astype(np.uint8),cv2.DIST_L2,5)
keyed=enc(full[s_][...,:3]*0+lin(full[s_][...,:3])+(1-full[s_][...,3:])*BLUE); keyed=np.where((can[s_]&~hb)[...,None],enc(BLUE),keyed); hb&=~(can[s_]&(np.mgrid[0:(y1-y0)*K,0:1][0]<(468-y0)*K))
hb2=hb&(dd<62*K); al=~hb; al[:, (1010-x0)*K:]=0; r=inpaint(keyed,hb2,allowed=al,near=0.0,seed=11,threads=2); rl=lin(r)
low=cv2.GaussianBlur(np.minimum(rl[...,2],.35),(0,0),6); tt=np.clip((rl[...,2]-.30)/.55,0,1); aa=1-tt; pp=np.clip(rl-tt[...,None]*BLUE,0,None); pp=np.minimum(pp,np.stack([np.full_like(aa,9.),np.full_like(aa,9.),np.minimum(pp[...,0],pp[...,1])*.9+.02],2))
m=full[s_]; m[...,:3][hb2]=enc(pp)[hb2]; m[...,3][hb2]=aa[hb2]; full[s_]=m; a[s_][hb2]=aa[hb2]; aset=np.zeros((H,W),bool); aset[s_]=hb2; hid[aset]=1; band&=~aset; cv2.imwrite(T+'trunkfill.png',cv2.resize((r[...,::-1]*255).clip(0,255).astype(np.uint8),None,fx=1,fy=1)); print('trunk','%.0fs'%(time.time()-t0),flush=True)
part('roof left',60,590,330,890,[(60,560,330,760)])
part('roof middle',250,560,700,760,[(250,560,700,622)])
part('roof right',620,560,960,880,[(620,560,960,860)])
s=np.s_[(700-Y0)*K:(900-Y0)*K,150*K:400*K]; h=hid[s]&(cv2.distanceTransform((arch[s]<.99).astype(np.uint8),cv2.DIST_L2,5)<34*K)
al=(arch[s]>.995); r=inpaint(full[s][...,:3],h,allowed=al,seed=5,threads=2); m=full[s]; m[...,:3][h]=r[h]; full[s]=m; archband=np.zeros((H,W),bool); archband[s]=h; print('arch','%.0fs'%(time.time()-t0),flush=True)
rest=hid&~band&~archband&~aset; f=pushpull(full[...,:3],(~rest&~can&(a>.5)).astype(np.float32)); full[...,:3][rest]=f[rest]
# hidden parts are opaque below the skyline of the forest; above it (behind the trunk) let the texture decide
al=np.where(hid&~aset,1.0,a)
np.savez(T+'land.npz',P=lin(full[...,:3]).astype(np.float16),a=al.astype(np.float16),hid=hid)
def show(n,x0,y0,x1,y1,zf,bg=(.9,.1,.6)):
    s=np.s_[(y0-Y0)*K:(y1-Y0)*K,x0*K:x1*K]; o=enc(lin(full[s][...,:3])+(1-al[s])[...,None]*np.array(bg,np.float32)); c=(o[...,::-1]*255).clip(0,255).astype(np.uint8); c=cv2.resize(c,None,fx=zf,fy=zf,interpolation=cv2.INTER_AREA).copy()
    ct,_=cv2.findContours(cv2.resize(hid[s].astype(np.uint8),(c.shape[1],c.shape[0]),interpolation=cv2.INTER_NEAREST),cv2.RETR_LIST,cv2.CHAIN_APPROX_NONE)
    c2=c.copy(); cv2.drawContours(c2,ct,-1,(0,0,255),1); cv2.imwrite(T+n+'.png',c); cv2.imwrite(T+n+'c.png',c2)
show('q1',0,280,1024,900,.6); show('q2',60,560,420,900,1.6); show('q3',700,440,1024,890,1.4)
print('done %.0fs'%(time.time()-t0))
