"""学びの書の裏表紙の絵を作る（学びの書を手に取って回す画面 src/archive/BookTurntable.tsx で使う）。

もとにするのは、正面の表紙（tools/learning-book/chosen-opening-art.py が書き出した 12 冊と、最初の竜の本。きれい・古びた）。
  1. 紋章（矢印の輪と亀）の形を、竜の本の表紙の金の色から取り、ほかの本へは縁を重ねて合わせる。
  2. 紋章のところを、まわりの鱗の並び（間隔とわずかなずれ）を測って、同じ鱗でつなげる。
     古びた竜の本は、ひびとしみで並びが読みにくいので、まわりの鱗を小さく切って、つながりのよいものを並べる。
  3. 背（左の 9.556％）を切り落として左右を返し（裏から見ると、とじ目は右）、紋章を小さくして真ん中に置く（紋章は返さない）。

ふだんは、立体の本の素材を作る solid-art.py を実行する（ここの関数を使って裏表紙も書き出し、小さい紋章と鱗をくっきりさせる）。
これだけで実行すると、裏表紙を、仕上げ前の絵で書き直す。

使い方（app/ で実行。1 冊 5〜10 秒）：
  python3 -I tools/learning-book/back-cover-art.py [本の id,…]     （省くと 13 冊ぜんぶ。public/echo-books/back/ へ）
必要なもの：opencv-python, numpy, Pillow
"""
import os
import sys

import cv2
import numpy as np
from PIL import Image

P = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public') + os.sep
OUT = P + 'echo-books/back/'
IDS = ['dragon'] + [f'{g}-{i}' for g in ('financial', 'human', 'relationship', 'experience') for i in (1, 2, 3)]
W, H = 777, 997
SPINE = 0.09556      # 表紙の絵の、背の幅
MARK = 0.42          # 裏の紋章の大きさ（表の紋章に対して）
# 羽根と枠にかからない鱗の地（777×997 での座標。どの本もほぼ同じ）と、その中で手本にするところ
POLY=np.array([(306,48),(474,48),(482,122),(528,222),(610,262),(700,345),(738,420),(736,490),(690,560),(640,585),(585,650),(530,715),(470,745),(420,800),(393,840),(366,800),(316,745),(256,715),(200,650),(145,585),(118,540),(92,470),(94,400),(120,345),(180,265),(268,222),(310,122)],np.int32)
DONOR=np.array([(312,52),(468,52),(472,128),(500,215),(600,285),(690,372),(712,430),(700,470),(665,530),(600,560),(560,630),(490,700),(440,735),(393,800),(346,735),(300,700),(226,630),(186,560),(150,525),(118,470),(110,420),(140,360),(200,285),(300,215),(320,128)],np.int32)
DRAGON_WORN_SHIFT = np.array([34, 28])   # 古びた竜の本は、絵の位置が少し違う
YY,XX=np.mgrid[0:H,0:W].astype(np.float32)
def blur(a, s):
    if s < 16: return cv2.GaussianBlur(a, (0, 0), s)
    q = cv2.resize(a, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)   # ひろいぼかしは、縮めてからかける
    return cv2.resize(cv2.GaussianBlur(q, (0, 0), s / 4), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR)


def load(path):
    return cv2.resize(np.asarray(Image.open(P + path).convert('RGBA')).astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)


def keep(mask, least):
    n, lab, st, _ = cv2.connectedComponentsWithStats(mask)
    return np.where(np.isin(lab, [i for i in range(1, n) if st[i, 4] > least]), 255, 0).astype(np.uint8)


def fill_holes(mask, most):
    n, lab, st, _ = cv2.connectedComponentsWithStats(255 - mask)
    for i in range(1, n):
        if st[i, 4] < most: mask[lab == i] = 255
    return mask


def dragon_emblem():
    """竜の本（桃色の地に金）の紋章の形"""
    h = cv2.cvtColor(load('meguru/opening/book-cover.webp')[..., :3].astype(np.uint8), cv2.COLOR_RGB2HSV)
    gold = ((h[..., 0] >= 8) & (h[..., 0] <= 30) & (h[..., 1] > 70)).astype(np.uint8) * 255
    box = np.zeros_like(gold); cv2.ellipse(box, (396, 447), (243, 252), 0, 0, 360, 255, -1)
    m = cv2.morphologyEx(cv2.bitwise_and(gold, box), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    return fill_holes(keep(m, 600), 200)


def dragon_worn_emblem():
    h = cv2.cvtColor(load('echo-archive/learning-book-front-worn.webp')[..., :3].astype(np.uint8), cv2.COLOR_RGB2LAB).astype(np.float32) - 128
    gold = ((h[..., 2] > 18) & (h[..., 2] > h[..., 1] * 1.15)).astype(np.uint8) * 255
    box = np.zeros_like(gold); cv2.ellipse(box, (437, 470), (262, 282), 0, 0, 360, 255, -1)
    m = cv2.morphologyEx(cv2.bitwise_and(gold, box), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    return fill_holes(keep(m, 1500), 1500)


def fitted_emblem(emblem, cover):
    """竜の本の紋章の縁を、その本の紋章の縁へ重ねる（本ごとに位置と大きさが少し違う）"""
    ring = lambda q: cv2.morphologyEx(q, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)).astype(np.float32)
    gray = blur(cv2.cvtColor(cover[..., :3].astype(np.uint8), cv2.COLOR_RGB2GRAY), 1.5).astype(np.float32)
    edges = blur(np.abs(cv2.Laplacian(gray, cv2.CV_32F)), 3); want = blur(ring(emblem), 3)
    small = lambda q: cv2.resize(q, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
    a, b = small(edges), small(want)
    _, dx, dy = max((float((np.roll(b, (y, x), (0, 1)) * a).sum()), x * 4, y * 4) for y in range(-12, 13) for x in range(-12, 13))
    warp = np.array([[1, 0, -dx], [0, 1, -dy]], np.float32)
    try: _, warp = cv2.findTransformECC(edges, want, warp, cv2.MOTION_AFFINE, (3, 200, 1e-6), None, 5)
    except cv2.error: pass
    both = [cv2.warpAffine(emblem, warp, (W, H), flags=cv2.INTER_LINEAR | f) for f in (0, cv2.WARP_INVERSE_MAP)]
    return max(both, key=lambda q: float((ring(q) * edges).sum()))


def fold(det,ok,px,py,dx,dy,cw,ch):
    """鱗 1 組ぶんの升へ、分かっている鱗を重ねて平均する"""
    u=((XX-dx)/px)%1*cw; v=((YY-dy)/py)%1*ch; m=ok>0
    acc=np.zeros((ch,cw,4),np.float64); ui,vi=u[m].astype(int)%cw,v[m].astype(int)%ch
    for c in range(3): np.add.at(acc[...,c],(vi,ui),det[...,c][m])
    np.add.at(acc[...,3],(vi,ui),1); return acc
def erase_lattice(rgb,emb,pad=11,drop=9):
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*pad+1,)*2)
    hole=cv2.dilate(emb,k); hole=np.maximum(hole,np.roll(hole,drop,0))>60
    n,lab,st,_=cv2.connectedComponentsWithStats((~hole).astype(np.uint8))
    for i in range(1,n):
        if st[i,4]<9000: hole[lab==i]=True
    area=np.zeros((H,W),np.uint8); cv2.fillPoly(area,[POLY],1); area=area>0
    ok=np.zeros((H,W),np.uint8); cv2.fillPoly(ok,[DONOR],1); ok=(ok>0)&~hole; okf=ok.astype(np.float32)
    low=lambda s:(blur(rgb*okf[...,None],s)/np.maximum(blur(okf,s),1e-5)[...,None])
    base=low(30); far=low(90); c=np.clip(blur(okf,30)*3,0,1)[...,None]; base=base*c+far*(1-c)
    det=rgb/np.maximum(base,1); lum=det.mean(2); lum=np.where(ok,lum,1)
    # 鱗の間隔：分かっている鱗を重ねたとき、いちばんはっきり像が残る間隔
    def score(px,py):
        u=(((XX/px)%1)*28).astype(int)[ok]; v=(((YY/py)%1)*28).astype(int)[ok]; k=v*28+u
        s=np.bincount(k,lum[ok],784); n=np.bincount(k,None,784); return float((s*s/np.maximum(n,1)).sum()-lum[ok].sum()**2/ok.sum())
    best=max((score(px,py),px,py) for px in np.arange(66,92,2.) for py in np.arange(62,84,2.))
    for st_ in (.7,.3,.1): best=max((score(px,py),px,py) for px in best[1]+st_*np.arange(-3,4) for py in best[2]+st_*np.arange(-3,4))
    _,px,py=best; cw,ch=int(round(px)),int(round(py))
    dx=np.zeros((H,W),np.float32); dy=np.zeros((H,W),np.float32)
    use=ok
    for it in range(4):
        acc=fold(det,use,px,py,dx,dy,cw,ch); t=np.tile(acc,(3,3,1)).astype(np.float32); s=.8 if it<3 else .45
        cell=np.zeros_like(t[...,:3]); got=np.zeros(t.shape[:2],bool)
        for q in (s,1.6,3.5,8,20):   # 手本の少ないところは、少しずつひろくぼかして補う
            n=blur(t[...,3],q); fill=~got&(n>(.35 if q<20 else 1e-6)); cell[fill]=(blur(t[...,:3],q)/np.maximum(n,1e-6)[...,None])[fill]; got|=fill
        mapx=(((XX-dx)/px)%1*cw+cw-.5).astype(np.float32); mapy=(((YY-dy)/py)%1*ch+ch-.5).astype(np.float32)
        tiled=cv2.remap(cell,mapx,mapy,cv2.INTER_LINEAR)
        if it==3: break
        if it>=1:   # 重ねた鱗と大きくちがうところ（羽根の先・しみ）は、手本から外す
            bad=blur(np.abs(det-tiled).max(2),1.5)>(.16 if it==1 else .12); ok2=ok&~cv2.dilate(bad.astype(np.uint8),np.ones((5,5))).astype(bool)
            if ok2.sum()>.45*ok.sum(): use=ok2
        # 場所ごとのわずかなずれを、分かっているところで測り、なめらかに紋章の下へ広げる
        q=lambda a:np.clip((a-1)*400+128,0,255).astype(np.uint8)
        fl=cv2.calcOpticalFlowFarneback(q(np.where(ok,tiled.mean(2),1)),q(lum),None,.5,3,31,4,7,1.5,0)
        w=cv2.erode(ok.astype(np.uint8),np.ones((9,9))).astype(np.float32); sg=34-8*it
        den=np.maximum(blur(w,sg),1e-4); fx=blur(np.clip(fl[...,0],-9,9)*w,sg)/den; fy=blur(np.clip(fl[...,1],-9,9)*w,sg)/den
        dx+=fx; dy+=fy
    a=blur((hole&area).astype(np.float32),2.2); a=np.where(area,a,0); a=np.maximum(a,blur(emb/255.,1.2)*area)[...,None]
    a=np.clip(a*1.6,0,1)
    return rgb*(1-a)+tiled*base*a


def erase_patches(rgb,emb,poly,donor,pad=11,shadow=(3,8)):
    """紋章を消して、鱗の地をつなげる（rgb: H×W×3 float, emb: 紋章の形 0〜255）"""
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*pad+1,)*2)
    hole=cv2.dilate(emb,k); hole=np.maximum(hole,np.roll(hole,shadow[1],0))>60   # 影は下に落ちる
    n,lab,st,_=cv2.connectedComponentsWithStats((~hole).astype(np.uint8))       # 輪の中の小さな残りも消す
    for i in range(1,n):
        if st[i,4]<9000: hole[lab==i]=True
    area=np.zeros((H,W),np.uint8); cv2.fillPoly(area,[poly],1); area=area.astype(bool)
    known=area&~hole
    low=lambda s:(blur(rgb*known[...,None],s)/np.maximum(blur(known.astype(np.float32),s),1e-4)[...,None])
    base=low(26); far=low(70); c=np.clip(blur(known.astype(np.float32),26)*3,0,1)[...,None]; base=base*c+far*(1-c)
    det=rgb/np.maximum(base,1)
    lum=det.mean(2); B=54
    # 手本にするのは、羽根の先にもかからない鱗だけのところ
    ok=np.zeros((H,W),np.uint8); cv2.fillPoly(ok,[donor],1); ok=ok*known
    ii=cv2.boxFilter(ok.astype(np.float32),-1,(B,B),anchor=(0,0),normalize=True,borderType=cv2.BORDER_CONSTANT)
    ys,xs=np.where(ii[:H-B,:W-B]>.995)
    used=np.zeros(len(ys),np.float32)
    out=det.copy(); have=known.copy(); todo=hole&area
    L=lum.copy(); step=0
    while (todo&~have).any():
        # いちばん周りが分かっているところから埋める
        need=(todo&~have)
        f=cv2.boxFilter(have.astype(np.float32),-1,(B,B),anchor=(0,0),normalize=True,borderType=cv2.BORDER_CONSTANT)
        w=cv2.boxFilter(need.astype(np.float32),-1,(B,B),anchor=(0,0),normalize=True,borderType=cv2.BORDER_CONSTANT)
        sc=np.where(w>.12,f,-1)[:H-B,:W-B]; 
        if sc.max()<0: sc=np.where(w>0,f,-1)[:H-B,:W-B]
        sc=np.where(sc>.8,.8-(sc-.8),sc); y,x=np.unravel_index(sc.argmax(),sc.shape)
        T=L[y:y+B,x:x+B].astype(np.float32); M=have[y:y+B,x:x+B].astype(np.float32)
        r=cv2.matchTemplate(lum.astype(np.float32),T,cv2.TM_SQDIFF,mask=M); v=r[ys,xs]/max(M.sum(),1)
        v=v+used; j=int(v.argmin()); sy,sx=ys[j],xs[j]; used+=.0004*np.exp(-((ys-sy)**2+(xs-sx)**2)/200.)
        # 継ぎ目：分かっているところとは、内へ向かって少しずつ混ぜる
        dist=cv2.distanceTransform((M>0).astype(np.uint8),cv2.DIST_L2,3); a=np.clip(1-dist/14,0,1)[...,None]; 
        a=np.where(known[y:y+B,x:x+B][...,None]&(dist[...,None]>14),0,a)
        out[y:y+B,x:x+B]=out[y:y+B,x:x+B]*(1-a)+det[sy:sy+B,sx:sx+B]*a; L[y:y+B,x:x+B]=out[y:y+B,x:x+B].mean(2); have[y:y+B,x:x+B]|=area[y:y+B,x:x+B]; step+=1
        if step>900: raise SystemExit('埋まらない')
    a=blur(np.where(hole&area,1,0).astype(np.float32),1.5)[...,None]
    return rgb*(1-a)+out*base*a


def back(cover, plain, emblem):
    x0 = int(round(SPINE * W))
    out = np.dstack([plain, cover[..., 3]])[:, x0:][:, ::-1].copy()
    out[:, -8:] = out[:, -9:-8]                      # とじ目に残る背の金具のはしを消す
    # 紋章を小さくして、鱗の地の真ん中へ
    ys, xs = np.where(emblem > 128); y0, y1, l, r = ys.min() - 8, ys.max() + 10, xs.min() - 8, xs.max() + 9
    cut = cover[y0:y1, l:r, :3]; alpha = blur(cv2.dilate(emblem, np.ones((5, 5), np.uint8)).astype(np.float32), 1.2)[y0:y1, l:r] / 255
    w, h = int((r - l) * MARK), int((y1 - y0) * MARK)
    cut = cv2.resize(cut * alpha[..., None], (w, h), interpolation=cv2.INTER_AREA); alpha = cv2.resize(alpha, (w, h), interpolation=cv2.INTER_AREA)[..., None]
    cx, cy = W - (l + r) // 2, 446; x, y = cx - w // 2, cy - h // 2
    shade = np.zeros((H, out.shape[1]), np.float32); shade[y + 4:y + 4 + h, x:x + w] = alpha[..., 0]; shade = blur(shade, 4)[..., None]
    out[..., :3] *= 1 - .42 * shade
    out[y:y + h, x:x + w, :3] = out[y:y + h, x:x + w, :3] * (1 - alpha) + cut
    return np.clip(out, 0, 255).astype(np.uint8)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    emblem = dragon_emblem()
    for i in sys.argv[1].split(',') if len(sys.argv) > 1 else IDS:
        for worn in (False, True):
            path = ('echo-archive/learning-book-front-worn.webp' if worn else 'meguru/opening/book-cover.webp') if i == 'dragon' else f'echo-books/opening/{i}-cover{"-worn" if worn else ""}.webp'
            cover = load(path)
            if i == 'dragon': mark = dragon_worn_emblem() if worn else emblem
            elif not worn: mark = fitted = fitted_emblem(emblem, cover)
            else: mark = fitted
            if i == 'dragon' and worn: plain = erase_patches(cover[..., :3], mark, POLY + DRAGON_WORN_SHIFT, DONOR + DRAGON_WORN_SHIFT, pad=12, shadow=(3, 12))
            else: plain = erase_lattice(cover[..., :3], mark)
            name = f'{i}{"-worn" if worn else ""}.webp'
            Image.fromarray(back(cover, plain, mark)).save(OUT + name, quality=84, method=6)
            print(name, os.path.getsize(OUT + name) // 1024, 'KB', flush=True)
