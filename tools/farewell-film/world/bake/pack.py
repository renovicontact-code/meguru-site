"""everything world.py needs, as plain .npy files (float16, linear light, premultiplied) that can be memory-mapped"""
import numpy as np, cv2, os, sys, time, json
sys.path.insert(0,__import__('os').environ['FILM'] + '/world/bake')
from matte import lin,enc; from segment import table,calm_wood; from retouch import retouch; from skyfix import skyfix; import specks
cv2.setNumThreads(2); T=__import__('os').environ['FILM'] + '/world/tmp/'; O=__import__('os').environ['FILM'] + '/world/assets/'; K=3; t0=time.time(); info={}
def occ(a,n=64):
    h,w=a.shape; H,W=(h+n-1)//n,(w+n-1)//n; q=np.zeros((H*n,W*n),np.uint8); q[:h,:w]=(a>.002); q=q.reshape(H,n,W,n).max((1,3)); return cv2.dilate(q,np.ones((3,3),np.uint8))
def save(name,rgba,box,ppa):
    rgba=rgba.astype(np.float16); np.save(O+name+'.npy',np.ascontiguousarray(rgba)); np.save(O+name+'_occ.npy',occ(rgba[...,3].astype(np.float32))); info[name]=dict(box=[float(v) for v in box],ppa=ppa); print(name,rgba.shape,'%.0f MB  %.0fs'%(rgba.nbytes/1e6,time.time()-t0),flush=True)
def noise(h,w,cell,seed):
    r=np.random.default_rng(seed).random((int(h/cell)+4,int(w/cell)+4),np.float32); v=cv2.resize(r,(int(r.shape[1]*cell),int(r.shape[0]*cell)),interpolation=cv2.INTER_CUBIC)[int(cell):int(cell)+h,int(cell):int(cell)+w]
    lo=np.sort(v[::4,::4].ravel()); return np.interp(v,lo,np.linspace(0,1,len(lo))).astype(np.float32)
def reach(tab,lab,al,x0,y0,step):
    """9th column: how far (art px) the visible part of a leaf extends from its stem; lab, al on the same grid, node (i,j) at x0+(i+.5)*step"""
    yy,xx=np.nonzero(al>.3); l=lab[yy,xx]; d=np.hypot(x0+(xx+.5)*step-tab[l,2],y0+(yy+.5)*step-tab[l,3]); o=np.argsort(l,kind='stable'); l,d=l[o],d[o]; r=np.zeros(len(tab)); b=np.r_[0,np.nonzero(np.diff(l))[0]+1,len(l)]
    for i in range(len(b)-1): r[l[b[i]]]=np.percentile(d[b[i]:b[i+1]],97)
    return np.hstack([tab[:,:8],r[:,None]]).astype(np.float32)
what=sys.argv[1:] or ['sky','land','set','canopy','front','maps']
if os.path.exists(O+'info.json'): info=json.load(open(O+'info.json'))
if 'sky' in what:
    z=np.load(T+'sky_full.npz'); b,r=z['base'],z['res']; bl=lin(np.clip(b,0,1)); rl=skyfix(lin(np.clip(b+r,0,1))-bl)
    np.save(O+'sky_base.npy',cv2.resize(bl,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA).astype(np.float32)); save('sky',np.dstack([rl,np.ones(rl.shape[:2],np.float32)]),(-80,-60,1104,640),2)
if 'land' in what:
    z=np.load(T+'land.npz'); P,a=specks.land(z['P'].astype(np.float32))[0],z['a'].astype(np.float32); save('land',np.dstack([P,a]),(0,280,1024,900),3)
    # which part is foliage that may tremble (not the far mountains, not the path)
    s=cv2.resize(np.dstack([P,a]),None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA); h,w=s.shape[:2]; yy=(np.arange(h)+.5)/1.5+280; xx=(np.arange(w)+.5)/1.5; r,g,b=s[...,0],s[...,1],s[...,2]
    gr=((g>1.15*b)|(r>1.6*b)).astype(np.float32)*s[...,3]; gr=cv2.GaussianBlur(gr,(0,0),2.0); far=((xx>420)&(xx<790))[None]&((yy<632)[:,None]); far=cv2.GaussianBlur(far.astype(np.float32),(0,0),8); path=cv2.GaussianBlur((((xx>205)&(xx<330))[None]&(yy>800)[:,None]).astype(np.float32),(0,0),6)
    np.save(O+'land_leaf.npy',np.stack([np.clip(gr*(1-far)*(1-path),0,1),noise(h,w,34,21),noise(h,w,7.5,22)]).astype(np.float16)); cv2.imwrite(T+'p_leaf.png',(np.load(O+'land_leaf.npy')[0]*255).astype(np.uint8)[::2,::2])
if 'set' in what:
    E=np.load(T+'set_clean.npy').astype(np.float32)/65535; a=np.load(T+'set2.npz')['a'].astype(np.float32)/65535; save('set',np.dstack([lin(E)*a[...,None],a]),(0,600,1024,1536),3)
    z=np.load(T+'tree.npz'); save('tree',np.dstack([z['P'].astype(np.float32),z['a'].astype(np.float32)]),z['box'],3)
if 'canopy' in what:
    z=np.load(T+'canopy.npz'); P,a=retouch(z['P'].astype(np.float32),z['a'].astype(np.float32)); P=specks.canopy(P)[0]; save('canopy',np.dstack([P,a]),z['box'],3); l=np.load(T+'leaves.npz')['lab']; n=l.shape[0]
    tab=calm_wood(l,a[:n],table(l,P[:n],a[:n],(.55,-.83),1/K)); tab[:,[0,2]]+=250
    # twigs and branches keep still while the leaves around them move: their own class, pixel by pixel
    g=lambda v,s: cv2.GaussianBlur(v,(0,0),s); w=g(a[:n],.9); c=g(P[:n],.9)/np.maximum(w,1e-3)[...,None]; rg=c[...,0]/np.maximum(c[...,1],1e-3); br=c[...,2]/np.maximum(c[...,0],1e-3)
    m=((np.minimum(np.clip((rg-1.0)/.14,0,1),np.clip((br-.105)/.05,0,1))>.4)&(a[:n]>.4)).astype(np.uint8); m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))
    q,cc,st,_=cv2.connectedComponentsWithStats(m); keep=(st[:,4]>190)&(np.maximum(st[:,2],st[:,3])>26); keep[0]=0; m=keep[cc]
    big=(tab[:,6]<.5)[l]&(a[:n]>.4); q,cc,st,_=cv2.connectedComponentsWithStats((big|m).astype(np.uint8)); m=((st[:,4]>190)&(np.arange(q)>0))[cc]
    # dark thin twigs, and the shaded undersides of the limbs
    el=lambda k: cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k)); le=enc(c.max(2)); lf=np.where(a[:n]>.4,le,.8).astype(np.float32); rd=cv2.morphologyEx(lf,cv2.MORPH_CLOSE,el(17))-lf
    s=((rd>.10)&(le<.30)&(rg>.88)&(a[:n]>.5)).astype(np.uint8); s=cv2.morphologyEx(s,cv2.MORPH_CLOSE,el(5)); q,cc,st,_=cv2.connectedComponentsWithStats(s); LL=np.maximum(st[:,2],st[:,3]); k2=(LL>34)&(st[:,4]<LL*14); k2[0]=0; m|=k2[cc]
    dk=((le<.27)&(rg>.80)&(a[:n]>.5)).astype(np.uint8); gr=m.astype(np.uint8)
    for _ in range(9): gr=cv2.dilate(gr,np.ones((3,3),np.uint8))&(dk|gr)
    m=cv2.morphologyEx(gr,cv2.MORPH_CLOSE,el(5))>0
    # the trunk and its forks as a whole, moss and sun spots included
    from contour import raster
    tr=raster((np.array([(947,500),(938,455),(925,405),(912,370),(893,335),(872,300),(845,272),(870,268),(905,262),(890,225),(868,190),(880,180),(905,205),(925,250),(940,300),(951,330),(953,250),(938,195),(930,150),(948,120),(990,120),(1030,150),(1030,500)],float)-[250,0])*K-.5,a.shape[1],n,soft=0)>.5
    c2=cv2.morphologyEx((m&tr).astype(np.uint8),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(41,41)))>0; m|=c2&tr
    far=cv2.dilate(m.astype(np.uint8),np.ones((9,9),np.uint8))>0; m|=far&(a[:n]<.5); l=np.where(m,len(tab),l).astype(np.uint16); tab=np.vstack([tab,np.zeros((1,8),np.float32)]); tab[-1,:4]=(900,300,900,300); tab[-1,4]=6; np.save(O+'canopy_leaves.npy',reach(tab,l[1::2,1::2],a[:n][1::2,1::2],250,0,2/K)); np.save(O+'canopy_lab.npy',l[1::2,1::2].copy()); print('leaves',len(tab),'wood',int((tab[:,6]<.5).sum()),flush=True)
    v=enc(P[:n]+(1-a[:n])[...,None]*np.array([.35,.55,.85],np.float32)); v=np.where(m[...,None],v*.4+np.array([.6,.1,.1]),v); cv2.imwrite(T+'p_wood.png',cv2.resize((v[...,::-1]*255).clip(0,255).astype(np.uint8),None,fx=.6,fy=.6,interpolation=cv2.INTER_AREA))
    rng=np.random.default_rng(1); c=np.where(tab[:,6:7]<.5,[[.5,.3,.2]],np.stack([.2+.8*tab[:,7],.8+0*tab[:,7],.25+0*tab[:,7]],1)*rng.uniform(.6,1,(len(tab),1))); v=c[l]*a[:n][...,None]; v=cv2.resize(v.astype(np.float32),None,fx=.6,fy=.6,interpolation=cv2.INTER_AREA)
    for t in tab: p=((t[0]-250)*3*.6,t[1]*3*.6); q=((t[2]-250)*3*.6,t[3]*3*.6); (t[6]>.5) and cv2.line(v,tuple(int(i) for i in p),tuple(int(i) for i in q),(1,1,1),1,cv2.LINE_AA)
    cv2.imwrite(T+'p_tab.png',(v[...,::-1]*255).clip(0,255).astype(np.uint8))
if 'front' in what:
    for n in ('ul','ur','bushL','bushR'):
        z=np.load(T+'front_'+n+'.npz'); save('front_'+n,z['tex'],z['box'],2)
        if len(z['tab'])>1: h,w=z['lab'].shape; np.save(O+'front_'+n+'_leaves.npy',reach(z['tab'],z['lab'],cv2.resize(z['tex'][...,3].astype(np.float32),(w,h),interpolation=cv2.INTER_AREA),z['box'][0],z['box'][1],1.0)); np.save(O+'front_'+n+'_lab.npy',z['lab'])
if 'maps' in what:
    z=np.load(T+'maps.npz'); names=['grass','M','late','hp','r1','r2','bl','flex','dap','pond','gl']; np.save(O+'maps.npy',np.stack([z[k] for k in names]).astype(np.float16)); info['maps']=dict(names=names,box=[0,600,1024,1536],ppa=1.5)
json.dump(info,open(O+'info.json','w'),indent=1); print('done %.0fs'%(time.time()-t0))
