"""last retouch of the cloud layer: where the sky behind the painting's own leaves was filled in, a few clouds ended in a straight edge"""
import numpy as np, cv2
# art px: x0, y0, x1, y1 of the spot, width of its soft border, then how far it is smoothed along and across the clouds
SPOTS=[(16,198,60,238,9,20,7),(42,236,70,256,6,9,3),(88,164,116,188,8,17,2.4),(708,392,756,432,10,20,4.5),(774,504,806,542,9,20,3.5)]
def skyfix(r,ppa=2,x0=-80,y0=-60):
    """r: signed cloud layer (h x w x 3, linear), changed in place"""
    h,w=r.shape[:2]
    for a,b,c,d,s,sx,sy in SPOTS:
        m=int(max(3*sx,3*s))+4; X0,X1=max(int((a-m-x0)*ppa),0),min(int((c+m-x0)*ppa),w); Y0,Y1=max(int((b-m-y0)*ppa),0),min(int((d+m-y0)*ppa),h); p=r[Y0:Y1,X0:X1].astype(np.float32)
        k=np.zeros(p.shape[:2],np.float32); cv2.ellipse(k,(int(((a+c)/2-x0)*ppa)-X0,int(((b+d)/2-y0)*ppa)-Y0),(int((c-a)/2*1.18*ppa),int((d-b)/2*1.18*ppa)),0,0,360,1,-1); k=cv2.GaussianBlur(k,(0,0),s*ppa*.45)[...,None]
        q=cv2.GaussianBlur(p,(0,0),sigmaX=sx*ppa,sigmaY=sy*ppa); r[Y0:Y1,X0:X1]=p*(1-k)+q*k
    return r
if __name__=='__main__':
    f=__import__('os').environ['FILM'] + '/world/assets/sky.npy'; v=np.load(f); r=skyfix(v[...,:3].astype(np.float32)); v[...,:3]=r.astype(np.float16); np.save(f,v); print('sky retouched',v.shape)
