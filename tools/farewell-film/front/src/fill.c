// fill.c - paints hidden parts by example (patch match, EM voting).  gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC fill.c -o fill.so -lm
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <stdint.h>
#include <omp.h>
#define R 3
static inline uint32_t rnd(uint32_t *s){ uint32_t x=*s; x^=x<<13; x^=x>>17; x^=x<<5; return *s=x; }
static float dist(const float*I,const float*Wt,int W,int C,int ty,int tx,int sy,int sx,float best){
  float d=0;
  for(int j=-R;j<=R;j++){
    const float*a=I+((long)(ty+j)*W+tx-R)*C,*b=I+((long)(sy+j)*W+sx-R)*C,*w=Wt+(long)(ty+j)*W+tx-R;
    for(int i=0;i<2*R+1;i++){ float e=0; for(int c=0;c<C;c++){ float q=a[i*C+c]-b[i*C+c]; e+=q*q; } d+=e*w[i]; }
    if(d>best) return d;
  }
  return d;
}
// img HxWxC (hole pixels hold a guess), hole 1 = paint, src 1 = pixel may be copied, nnf int HxWx2 (y,x)
// prior: weight of the distance to the preferred source position pref (HxWx2) if given (NULL = none)
void em_fill(float*I,const uint8_t*hole,const uint8_t*src,const float*conf,int H,int W,int C,int em,int pmi,int*nnf,int init,uint32_t seed,const float*pref,float pw,int last_best,int nth){
  long N=(long)H*W; uint8_t*tm=calloc(N,1),*sm=calloc(N,1); float*D=malloc(N*sizeof(float)); float*acc=malloc(N*(C+1)*sizeof(float));
  int ns=0; int*sl=malloc(N*sizeof(int));
  for(int y=R;y<H-R;y++)for(int x=R;x<W-R;x++){ int t=0,s=1; for(int j=-R;j<=R;j++)for(int i=-R;i<=R;i++){ long p=(long)(y+j)*W+x+i; t|=hole[p]; s&=src[p]; }
    tm[(long)y*W+x]=t; if(s){ sm[(long)y*W+x]=1; sl[ns++]=y*W+x; } }
  if(ns==0){ free(tm);free(sm);free(D);free(acc);free(sl); return; }
  uint32_t s0=seed*7919u+12345u;
  for(long p=0;p<N;p++) if(tm[p]){ int ok=0; if(init){ int y=nnf[p*2],x=nnf[p*2+1]; if(y>=0&&y<H&&x>=0&&x<W&&sm[(long)y*W+x]) ok=1; }
    if(!ok){ int q=sl[rnd(&s0)%ns]; nnf[p*2]=q/W; nnf[p*2+1]=q%W; } }
  #define PR(p,y,x) (pref? pw*((pref[(p)*2]-(y))*(pref[(p)*2]-(y))+(pref[(p)*2+1]-(x))*(pref[(p)*2+1]-(x))) : 0.f)
  for(int e=0;e<em;e++){
    #pragma omp parallel for num_threads(nth) schedule(dynamic,8)
    for(int y=0;y<H;y++)for(int x=0;x<W;x++){ long p=(long)y*W+x; if(tm[p]) D[p]=dist(I,conf,W,C,y,x,nnf[p*2],nnf[p*2+1],1e30f)+PR(p,nnf[p*2],nnf[p*2+1]); }
    for(int it=0;it<pmi;it++){
      int fw=!(it&1);
      // rows in two interleaved passes would race; keep it simple: bands per thread
      #pragma omp parallel num_threads(nth)
      { int id=omp_get_thread_num(),nt=omp_get_num_threads(); int ya=H*id/nt,yb=H*(id+1)/nt; uint32_t s=seed+id*1337+e*77+it*991+1;
        for(int yy=ya;yy<yb;yy++){ int y=fw?yy:(yb-1-(yy-ya));
          for(int xx=0;xx<W;xx++){ int x=fw?xx:W-1-xx; long p=(long)y*W+x; if(!tm[p]) continue;
            int o=fw?-1:1; float bd=D[p]; int by=nnf[p*2],bx=nnf[p*2+1];
            int cand[2][2]={{y,x+o},{y+o,x}};
            for(int k=0;k<2;k++){ int cy=cand[k][0],cx=cand[k][1]; if(cy<0||cy>=H||cx<0||cx>=W) continue; long q=(long)cy*W+cx; if(!tm[q]) continue;
              int sy=nnf[q*2]+(y-cy),sx=nnf[q*2+1]+(x-cx); if(sy<R||sx<R||sy>=H-R||sx>=W-R||!sm[(long)sy*W+sx]) continue;
              float pr=PR(p,sy,sx); float d=dist(I,conf,W,C,y,x,sy,sx,bd-pr)+pr; if(d<bd){ bd=d;by=sy;bx=sx; } }
            for(int rad=(H>W?H:W);rad>=1;rad>>=1){ int sy=by+(int)(rnd(&s)%(2*rad+1))-rad,sx=bx+(int)(rnd(&s)%(2*rad+1))-rad;
              if(sy<R||sx<R||sy>=H-R||sx>=W-R||!sm[(long)sy*W+sx]) continue; float pr=PR(p,sy,sx); float d=dist(I,conf,W,C,y,x,sy,sx,bd-pr)+pr; if(d<bd){ bd=d;by=sy;bx=sx; } }
            for(int k=0;k<2;k++){ int q=sl[rnd(&s)%ns]; int sy=q/W,sx=q%W; float pr=PR(p,sy,sx); float d=dist(I,conf,W,C,y,x,sy,sx,bd-pr)+pr; if(d<bd){ bd=d;by=sy;bx=sx; } }
            nnf[p*2]=by; nnf[p*2+1]=bx; D[p]=bd; } } }
    }
    // vote
    double md=0; long mc=0; for(long p=0;p<N;p++) if(tm[p]){ md+=D[p]; mc++; } float sig=(float)(md/(mc>0?mc:1))*1.0f+1e-6f;
    memset(acc,0,N*(C+1)*sizeof(float)); int best=(last_best && e==em-1);
    for(int y=R;y<H-R;y++)for(int x=R;x<W-R;x++){ long p=(long)y*W+x; if(!tm[p]) continue; float w=expf(-D[p]/(2*sig))+1e-5f; int sy=nnf[p*2],sx=nnf[p*2+1];
      for(int j=-R;j<=R;j++)for(int i=-R;i<=R;i++){ long q=(long)(y+j)*W+x+i; if(!hole[q]) continue; float ww=w; if(best){ float r2=i*i+j*j; ww*=expf(-r2*1.6f); } else { float r2=i*i+j*j; ww*=expf(-r2*.12f); }
        const float*s=I+((long)(sy+j)*W+sx+i)*C; float*a=acc+q*(C+1); for(int c=0;c<C;c++) a[c]+=s[c]*ww; a[C]+=ww; } }
    for(long q=0;q<N;q++) if(hole[q]&&acc[q*(C+1)+C]>0){ float k=1.f/acc[q*(C+1)+C]; for(int c=0;c<C;c++) I[q*C+c]=acc[q*(C+1)+c]*k; }
  }
  free(tm);free(sm);free(D);free(acc);free(sl);
}
