"""python3 look.py FILE KIND OUT.png x y w h n ...     left lossless, right the delivered film, enlarged 1x"""
import sys, subprocess, numpy as np, cv2
C=__import__('os').environ['FILM'] + '/cut/'; f,k,o=sys.argv[1:4]; x,y,w,h=map(int,sys.argv[4:8]); N=list(map(int,sys.argv[8:])); S=dict(wide=(1920,1080),tall=(1080,2160))[k]
CV="scale=in_color_matrix=bt709:in_range=tv:out_range=pc:flags=accurate_rnd+full_chroma_int"
def raw(path,n): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',path,'-vf',"select='eq(n,%d)',%s"%(n,CV),'-frames:v','1','-fps_mode','passthrough','-f','rawvideo','-pix_fmt','bgr24','-'],stdout=subprocess.PIPE,check=True).stdout,np.uint8).reshape(S[1],S[0],3)
R=[]
for n in N:
    a=raw(C+'seg/%s-%03d.mkv'%(k,n//50*50),n%50)[y:y+h,x:x+w]; b=raw(f,n)[y:y+h,x:x+w]; R.append(np.hstack([a,b]))
cv2.imwrite(o,np.vstack(R))
