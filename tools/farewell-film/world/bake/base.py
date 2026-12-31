"""clean 3072 base of the painting: the super-resolved picture without the grain that had been added for the web page,
with the texture of the original painting mixed back in (not in the sky)."""
import cv2, numpy as np, os
cv2.setNumThreads(2)
S=__import__('os').environ['FILM'] + '/garden/'; A=__import__('os').environ['FILM'] + '/../../public/meguru/assets/'
HERE=os.path.dirname(os.path.abspath(__file__))
big=cv2.imread(S+'garden-x4.png').astype(np.float32); src=cv2.imread(A+'morning-garden.png').astype(np.float32)
b=cv2.GaussianBlur
low=cv2.resize(big,(1024,1536),interpolation=cv2.INTER_AREA)
fix=cv2.resize(b(src-low,(0,0),6),(3072,4608),interpolation=cv2.INTER_CUBIC)
fine=src-low; fine=fine-b(fine,(0,0),6)
# texture of the original only where there is texture (leaves, bark, grass, tiles), not in the smooth sky or on the wall
act=b(np.abs(low-b(low,(0,0),2.5)).max(2),(0,0),3)
m=np.clip((act-3.0)/5.0,0,1)
fine=cv2.resize(fine*m[...,None],(3072,4608),interpolation=cv2.INTER_CUBIC)
out=cv2.resize(big,(3072,4608),interpolation=cv2.INTER_AREA)+fix+fine*0.45
out=np.clip(out,0,255)
np.save(os.path.join(HERE,'..','tmp','base.npy'),(out[...,::-1]*256+.5).clip(0,65535).astype(np.uint16))   # RGB, sRGB-coded, 8.8 fixed point
print('ok',out.mean((0,1)))
