"""python3 still.py KIND SCALE OUTDIR t [t ...]   finished empty-garden stills, with the time every part takes"""
import os, sys, time
os.environ.setdefault('OMP_NUM_THREADS','1')
import numpy as np, cv2
cv2.setNumThreads(1); sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import world
kind,scale,out=sys.argv[1],float(sys.argv[2]),sys.argv[3]; os.makedirs(out,exist_ok=True); t0=time.time(); w=world.World(kind,scale); print('load %.2fs'%(time.time()-t0),w.W,w.H)
for t in map(float,sys.argv[4:]):
    c=[time.process_time()]; a=w.back(t); c.append(time.process_time()); q=w.canopy(t); world.over(a,q); c.append(time.process_time()); f=w.front(t); world.over(a,f); c.append(time.process_time()); g=w.grade(a,t); c.append(time.process_time()); u=world.encode(g,seed=int(t*30)); c.append(time.process_time())
    cv2.imwrite('%s/%s_%05.2f.png'%(out,kind,t),u[...,::-1]); d=np.diff(c); print('%s t=%5.2f  back %.2f canopy %.2f front %.2f grade %.2f encode %.2f  sum %.2f s cpu'%((kind,t)+tuple(d)+(d.sum(),)),flush=True)
