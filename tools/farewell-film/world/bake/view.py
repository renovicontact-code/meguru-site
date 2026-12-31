import numpy as np, cv2, sys
B=np.load(__import__('os').environ['FILM'] + '/world/tmp/base.npy',mmap_mode='r')
def view(name,x0,y0,x1,y1,z=2.0,grid=20,src=None,k=3):
    s=B if src is None else src
    c=np.asarray(s[int(y0*k):int(y1*k),int(x0*k):int(x1*k)]).astype(np.float32)/256
    c=cv2.resize(c,None,fx=z,fy=z,interpolation=cv2.INTER_CUBIC).clip(0,255).astype(np.uint8)[...,::-1].copy()
    if grid:
        for x in range(int(np.ceil(x0/grid)*grid),int(x1)+1,grid):
            X=int((x-x0)*k*z); cv2.line(c,(X,0),(X,c.shape[0]),(255,255,255),1); cv2.putText(c,str(x),(X+2,10),0,.4,(0,255,255),1)
        for y in range(int(np.ceil(y0/grid)*grid),int(y1)+1,grid):
            Y=int((y-y0)*k*z); cv2.line(c,(0,Y),(c.shape[1],Y),(255,255,255),1); cv2.putText(c,str(y),(2,Y+11),0,.4,(0,255,255),1)
    cv2.imwrite(__import__('os').environ['FILM'] + '/world/tmp/'+name+'.png',c); print(name,c.shape)
if __name__=='__main__':
    a=sys.argv; view(a[1],*map(float,a[2:6]),float(a[6]) if len(a)>6 else 2.0,int(a[7]) if len(a)>7 else 20)
