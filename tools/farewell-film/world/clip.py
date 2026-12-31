"""python3 clip.py KIND SCALE OUT.mp4 [from to]   the empty garden as a small test film (seconds)"""
import os, sys, subprocess, time
os.environ.setdefault('OMP_NUM_THREADS','2')
import numpy as np, cv2
cv2.setNumThreads(1); sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import world
kind,scale,out=sys.argv[1],float(sys.argv[2]),sys.argv[3]; a,b=(float(sys.argv[4]),float(sys.argv[5])) if len(sys.argv)>5 else (0,15); w=world.World(kind,scale,2); t0=time.time(); W,H=w.W//2*2,w.H//2*2
p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','%dx%d'%(W,H),'-r','30','-i','-','-c:v','libx264','-threads','2','-preset','veryfast','-crf','16','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE)
for f in range(int(round(a*30)),int(round(b*30))): p.stdin.write(world.encode(w.frame(f/30),seed=f,threads=2)[:H,:W].tobytes())
p.stdin.close(); p.wait(); print('done %.0fs'%(time.time()-t0))
