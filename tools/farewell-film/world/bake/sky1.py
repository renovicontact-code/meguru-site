import numpy as np, cv2
cv2.setNumThreads(2)
T=__import__('os').environ['FILM'] + '/world/tmp/'
b=np.load(T+'base.npy',mmap_mode='r')[:640*3].astype(np.float32)/65280.0
B=b[...,2]; R=b[...,0]; G=b[...,1]
core=(B>0.70)&(B>R*0.80)&(G<0.985)      # not the blown-out glints
core[:, 926*3:]=False
# solid part: 2 px away from every edge, and only openings that are wide enough
k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)); er=cv2.erode(core.astype(np.uint8),k)
n,lab,st,_=cv2.connectedComponentsWithStats(er,connectivity=8)
keep=st[:,cv2.CC_STAT_AREA]>60; keep[0]=False
solid=keep[lab]
cv2.imwrite(T+'sky_core.png',cv2.resize((core*90+solid*165).astype(np.uint8),None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA))
np.save(T+'sky_solid.npy',solid)
print(core.mean(),solid.mean(),n)
