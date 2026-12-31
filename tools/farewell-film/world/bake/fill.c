// Patch-based completion of hidden picture parts (multi-scale PatchMatch, Wexler style voting).
// gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC fill.c -o fill.so -lm
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>
#include <stdio.h>
typedef float f32; typedef uint8_t u8;
static inline uint32_t rnd(uint32_t *s){ uint32_t x=*s; x^=x<<13; x^=x>>17; x^=x<<5; return *s=x; }

// cost of matching the patch around (x,y) with the patch around (u,v); early stop at best
static inline f32 cost(const f32 *im,const f32*wt,int W,int H,int R,int x,int y,int u,int v,f32 best){
    f32 d=0,ws=0;
    for(int j=-R;j<=R;j++){
        int yy=y+j; if(yy<0||yy>=H) continue;
        const f32 *a=im+4*(yy*W+x-R), *b=im+4*((v+j)*W+u-R); const f32*w=wt+yy*W+x-R; f32 s=0,q=0;
        int i0=0,i1=2*R+1; if(x-R<0) i0=R-x; if(x+R>=W) i1=W-x+R;
        for(int i=i0;i<i1;i++){ f32 p=a[4*i]-b[4*i],r=a[4*i+1]-b[4*i+1],t=a[4*i+2]-b[4*i+2],g=a[4*i+3]-b[4*i+3]; f32 ww=w[i]; s+=ww*(p*p+r*r+t*t+g*g); q+=ww; }
        d+=s; ws+=q;
    }
    return d/(ws+1e-6f);
}
// im: H*W*4 (3 colours + 1 guide channel), hole: 1 = to be filled, src: 1 = a source patch may be centred here (its whole patch must be free of holes)
// nx,ny: current matches (int32), in and out.  prior: strength of keeping the source near the same height (perspective)
void pm_level(f32*im,const u8*hole,const u8*src,const f32*conf,int W,int H,int R,int em,int its,int*nx,int*ny,f32 prior,f32 near_,int sharp,uint32_t seed,int threads){
    int N=W*H; f32*D=(f32*)malloc(sizeof(f32)*N); u8*act=(u8*)calloc(N,1);
    int x0=W,x1=-1,y0=H,y1=-1;
    for(int y=0;y<H;y++)for(int x=0;x<W;x++) if(hole[y*W+x]){ for(int j=-R;j<=R;j++)for(int i=-R;i<=R;i++){int a=x+i,b=y+j; if(a>=0&&a<W&&b>=0&&b<H){act[b*W+a]=1; if(a<x0)x0=a; if(a>x1)x1=a; if(b<y0)y0=b; if(b>y1)y1=b;}}}
    if(x1<0){free(D);free(act);return;}
    // list of source centres
    int ns=0; int*sl=(int*)malloc(sizeof(int)*N); for(int i=0;i<N;i++) if(src[i]) sl[ns++]=i;
    if(ns==0){free(D);free(act);free(sl);return;}
    uint32_t sd=seed*2654435761u+12345u; if(!sd) sd=1;
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){int i=y*W+x; if(!act[i])continue; int u=nx[i],v=ny[i]; if(u<0||v<0||u>=W||v>=H||!src[v*W+u]){int k=sl[rnd(&sd)%ns]; nx[i]=k%W; ny[i]=k/W;}}
    f32*acc=(f32*)malloc(sizeof(f32)*4*N); f32*aw=(f32*)malloc(sizeof(f32)*N);
#define PEN(x,y,u,v) (prior*((v)-(y))*((v)-(y))+near_*(((u)-(x))*((u)-(x))+((v)-(y))*((v)-(y))))
    for(int e=0;e<em;e++){
        #pragma omp parallel for schedule(dynamic,8) num_threads(threads)
        for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){int i=y*W+x; if(act[i]) D[i]=cost(im,conf,W,H,R,x,y,nx[i],ny[i],1e30f)+PEN(x,y,nx[i],ny[i]);}
        for(int it=0;it<its;it++){
            int dir=(it&1)?-1:1;
            // strips in parallel (propagation inside a strip only; the strips change from pass to pass)
            int S=24, off=(it*11+e*7)%S, nst=(y1-y0+1+S)/S+1;
            #pragma omp parallel for schedule(dynamic,1) num_threads(threads)
            for(int st=0;st<nst;st++){
                int a=y0-off+st*S,b=a+S-1; if(a<y0)a=y0; if(b>y1)b=y1; if(a>b) continue;
                uint32_t s=(uint32_t)(seed+1000003u*(e*31+it*7+st+1)); if(!s)s=7;
                for(int yy=0;yy<=b-a;yy++){ int y=dir>0?a+yy:b-yy;
                    for(int xx=0;xx<=x1-x0;xx++){ int x=dir>0?x0+xx:x1-xx; int i=y*W+x; if(!act[i])continue;
                        int bu=nx[i],bv=ny[i]; f32 bd=D[i];
                        #define TRY(U,V) {int uu=(U),vv=(V); if(uu>=0&&vv>=0&&uu<W&&vv<H&&src[vv*W+uu]&&!(uu==bu&&vv==bv)){f32 p=PEN(x,y,uu,vv); if(p<bd){f32 c=cost(im,conf,W,H,R,x,y,uu,vv,bd-p)+p; if(c<bd){bd=c;bu=uu;bv=vv;}}}}
                        int xp=x-dir; if(xp>=0&&xp<W&&act[y*W+xp]) TRY(nx[y*W+xp]+dir,ny[y*W+xp]);
                        int yp=y-dir; if(yp>=a&&yp<=b&&act[yp*W+x]) TRY(nx[yp*W+x],ny[yp*W+x]+dir);
                        for(int r=(W>H?W:H)/2;r>=1;r=r/2){ int uu=bu+(int)(rnd(&s)%(2*r+1))-r, vv=bv+(int)(rnd(&s)%(2*r+1))-r; TRY(uu,vv); }
                        int k=sl[rnd(&s)%ns]; TRY(k%W,k/W);
                        nx[i]=bu;ny[i]=bv;D[i]=bd;
                    }}
            }
        }
        // voting
        int last=(e==em-1)&&sharp;
        // scale of the distances
        double md=0; long c=0; for(int y=y0;y<=y1;y+=3)for(int x=x0;x<=x1;x+=3){int i=y*W+x; if(act[i]){md+=D[i];c++;}} f32 sig=(f32)(md/(c+1e-9))*(sharp?0.35f:0.7f)+1e-7f;
        #pragma omp parallel for schedule(dynamic,8) num_threads(threads)
        for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){ int i=y*W+x; if(!hole[i])continue;
            f32 s0=0,s1=0,s2=0,s3=0,sw=0; f32 bw=-1; f32 b0=0,b1=0,b2=0,b3=0;
            for(int j=-R;j<=R;j++){int yy=y+j; if(yy<0||yy>=H)continue; for(int k=-R;k<=R;k++){int xx=x+k; if(xx<0||xx>=W)continue; int q=yy*W+xx; if(!act[q])continue;
                const f32*p=im+4*((ny[q]-j)*W+nx[q]-k); f32 w=expf(-D[q]/(2*sig))*conf[q]*(1.0f/(1.0f+0.35f*(j*j+k*k))) +1e-12f;
                s0+=w*p[0];s1+=w*p[1];s2+=w*p[2];s3+=w*p[3];sw+=w; if(w>bw){bw=w;b0=p[0];b1=p[1];b2=p[2];b3=p[3];}}}
            f32*o=acc+4*i; if(last){ o[0]=b0*0.65f+0.35f*s0/sw;o[1]=b1*0.65f+0.35f*s1/sw;o[2]=b2*0.65f+0.35f*s2/sw;o[3]=b3*0.65f+0.35f*s3/sw; } else {o[0]=s0/sw;o[1]=s1/sw;o[2]=s2/sw;o[3]=s3/sw;}
        }
        for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){int i=y*W+x; if(hole[i]) memcpy(im+4*i,acc+4*i,16);}
    }
    free(D);free(act);free(sl);free(acc);free(aw);
}
