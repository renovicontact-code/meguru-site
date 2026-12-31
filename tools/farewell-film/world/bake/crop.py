import numpy as np, cv2, sys
_b=None
def base():
    global _b
    if _b is None: _b=np.load(__import__('os').environ['FILM'] + '/world/tmp/base.npy',mmap_mode='r')
    return _b
def crop(n,x0,y0,x1,y1,z,g=20):
    c=(base()[y0*3:y1*3,x0*3:x1*3]/256.0).clip(0,255).astype(np.uint8)[...,::-1]; c=cv2.resize(c,None,fx=z,fy=z,interpolation=cv2.INTER_AREA if z<1 else cv2.INTER_CUBIC).copy()
    if g:
        for v in range((x0//g+1)*g,x1,g):
            X=int((v-x0)*3*z); c[:, X]=(c[:,X]*.6+80).astype(np.uint8); cv2.putText(c,str(v),(X+2,10),0,.36,(255,255,255),1,cv2.LINE_AA)
        for v in range((y0//g+1)*g,y1,g):
            Y=int((v-y0)*3*z); c[Y]=(c[Y]*.6+80).astype(np.uint8); cv2.putText(c,str(v),(2,Y-2),0,.36,(255,255,255),1,cv2.LINE_AA)
    cv2.imwrite(__import__('os').environ['FILM'] + '/world/tmp/'+n+'.png',c)
if __name__=='__main__': crop(sys.argv[1],*[int(v) for v in sys.argv[2:6]],float(sys.argv[6]),int(sys.argv[7]) if len(sys.argv)>7 else 20)
