// pup.c - small software renderer for the illustrated puppet.
// Textured, lit, bendable meshes; premultiplied linear float RGBA; sub-frames are averaged for motion blur.
// gcc -O3 -march=native -ffast-math -fopenmp -shared -fPIC pup.c -o pup.so -lm
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <omp.h>
typedef float v8 __attribute__((vector_size(32)));
typedef float v8u __attribute__((vector_size(32),aligned(4)));

#define NV 10   // x y u v c s bx by lum fade
#define NP 64

typedef struct {
  const float *tex[2];      // two neighbouring sizes of the texture, 8 floats per texel: r g b a (premult) nx ny nz tr (times a)
  int w[2], h[2];
  float sc[2];              // texels per base texel
  float mix;                // weight of the second size
  const float *V;           // nsub * nv * NV
  int nv;
  const int *T;             // nt * 3
  int nt;
  int mode;                 // 0 lit, 1 soft shadow on what is already there, 2 unlit
  float par[16];            // per layer: [0] ambient, [1] key, [2] rim, [3] transmitted, [4] bounce, [5..7] tint, [8] opacity, [9] extra saturation, [10] normal strength
} Layer;

typedef struct {
  float L[3]; float wrap; float key[3]; float kpow;
  float e0[3]; float knee; float ex[3]; float range; float ey[3]; float _c; float ez[3]; float _d;
  float rim[3]; float rpow; float rdir[2]; float rwid; float _e;
  float tr[3]; float _f; float bounce[3]; float _g; float H[3]; float hpow; float hcol[3]; float _h;
} Light;

static inline v8 load8(const float *p){ return *(const v8u*)p; }

static inline v8 cubic(const float *t,int w,int h,float u,float v){
  // Catmull-Rom, u v in texels (texel centres at .5)
  u-=.5f; v-=.5f; float fu=floorf(u), fv=floorf(v); int iu=(int)fu, iv=(int)fv; float a=u-fu, b=v-fv;
  float wx[4],wy[4];
  wx[0]=((-.5f*a+1.f)*a-.5f)*a; wx[1]=(1.5f*a-2.5f)*a*a+1.f; wx[2]=((-1.5f*a+2.f)*a+.5f)*a; wx[3]=(.5f*a-.5f)*a*a;
  wy[0]=((-.5f*b+1.f)*b-.5f)*b; wy[1]=(1.5f*b-2.5f)*b*b+1.f; wy[2]=((-1.5f*b+2.f)*b+.5f)*b; wy[3]=(.5f*b-.5f)*b*b;
  v8 r={0};
  if(iu>=1 && iv>=1 && iu+2<w && iv+2<h){
    const float *p=t+((long)(iv-1)*w+(iu-1))*8;
    for(int j=0;j<4;j++,p+=(long)w*8){
      v8 q=load8(p)*wx[0]+load8(p+8)*wx[1]+load8(p+16)*wx[2]+load8(p+24)*wx[3];
      r+=q*wy[j];
    }
  } else {
    for(int j=0;j<4;j++){ int y=iv-1+j; if(y<0||y>=h) continue;
      for(int i=0;i<4;i++){ int x=iu-1+i; if(x<0||x>=w) continue; r+=load8(t+((long)y*w+x)*8)*(wx[i]*wy[j]); } }
  }
  return r;
}

static inline v8 linear4(const float *t,int w,int h,float u,float v){
  u-=.5f; v-=.5f; float fu=floorf(u), fv=floorf(v); int iu=(int)fu, iv=(int)fv; float a=u-fu, b=v-fv; v8 r={0};
  if(iu>=0 && iv>=0 && iu+1<w && iv+1<h){ const float *p=t+((long)iv*w+iu)*8,*q=p+(long)w*8; return (load8(p)*(1-a)+load8(p+8)*a)*(1-b)+(load8(q)*(1-a)+load8(q+8)*a)*b; }
  for(int j=0;j<2;j++){ int y=iv+j; if(y<0||y>=h) continue; for(int i=0;i<2;i++){ int x=iu+i; if(x<0||x>=w) continue; r+=load8(t+((long)y*w+x)*8)*((i?a:1-a)*(j?b:1-b)); } }
  return r;
}
static inline float edge_x(const float *a,const float *b,int ia,int ib,float y){
  if(ia>ib){ const float *t=a; a=b; b=t; }
  return a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]);
}

static inline float clamp01(float x){ return x<0?0:(x>1?1:x); }

static void tri(const Layer *L,const Light *G,const float *V,const int *t,float *band,int W,int by0,int by1){
  const float *A=V+(long)t[0]*NV,*B=V+(long)t[1]*NV,*C=V+(long)t[2]*NV;
  float ymin=fminf(A[1],fminf(B[1],C[1])), ymax=fmaxf(A[1],fmaxf(B[1],C[1]));
  if(ymax<=by0 || ymin>=by1) return;
  float xmin=fminf(A[0],fminf(B[0],C[0])), xmax=fmaxf(A[0],fmaxf(B[0],C[0]));
  if(xmax<=0 || xmin>=W) return;
  float det=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1]);
  if(fabsf(det)<1e-7f) return;
  float id=1.f/det;
  // gradients of all attributes
  float gx[NV],gy[NV];
  for(int k=2;k<NV;k++){ float db=B[k]-A[k], dc=C[k]-A[k];
    gx[k]=(db*(C[1]-A[1])-dc*(B[1]-A[1]))*id; gy[k]=(dc*(B[0]-A[0])-db*(C[0]-A[0]))*id; }
  int ys=(int)ceilf(ymin-.5f), ye=(int)ceilf(ymax-.5f); if(ys<by0) ys=by0; if(ye>by1) ye=by1;
  const float amb=L->par[0],kk=L->par[1],kr=L->par[2],kt=L->par[3],kb=L->par[4],op=L->par[8],ns=L->par[10];
  const float tint[3]={L->par[5],L->par[6],L->par[7]}; const int soft=(L->mode==1)||L->par[11]>.5f;
  for(int y=ys;y<ye;y++){
    float yc=y+.5f, xl=1e9f, xr=-1e9f;
    #define E(P,Q,ip,iq) { float y1=P[1],y2=Q[1]; if((y1<=yc&&y2>yc)||(y2<=yc&&y1>yc)){ float x=edge_x(P,Q,ip,iq,yc); if(x<xl)xl=x; if(x>xr)xr=x; } }
    E(A,B,t[0],t[1]) E(B,C,t[1],t[2]) E(C,A,t[2],t[0])
    if(xr<=xl) continue;
    int xs=(int)ceilf(xl-.5f), xe=(int)ceilf(xr-.5f); if(xs<0) xs=0; if(xe>W) xe=W;
    if(xs>=xe) continue;
    float at[NV]; for(int k=2;k<NV;k++) at[k]=A[k]+(xs+.5f-A[0])*gx[k]+(yc-A[1])*gy[k];
    float *d=band+((long)(y-by0)*W+xs)*4;
    for(int x=xs;x<xe;x++,d+=4){
      v8 q;
      if(soft) q=linear4(L->tex[0],L->w[0],L->h[0],at[2]*L->sc[0],at[3]*L->sc[0]);
      else { // nothing there? then do not bother
        int iu=(int)(at[2]*L->sc[0]),iv=(int)(at[3]*L->sc[0]);
        if(iu>=2&&iv>=2&&iu<L->w[0]-2&&iv<L->h[0]-2){ const float *p=L->tex[0]+((long)iv*L->w[0]+iu)*8; long r=(long)L->w[0]*8; if(p[3]==0&&p[3-16]==0&&p[3+16]==0&&p[3-2*r]==0&&p[3+2*r]==0&&p[3-r-8]==0&&p[3+r+8]==0&&p[3+r-8]==0&&p[3-r+8]==0) goto next; }
        q=cubic(L->tex[0],L->w[0],L->h[0],at[2]*L->sc[0],at[3]*L->sc[0]);
        if(L->mix>0.001f){ v8 q1=cubic(L->tex[1],L->w[1],L->h[1],at[2]*L->sc[1],at[3]*L->sc[1]); q=q*(1.f-L->mix)+q1*L->mix; } }
      float a=q[3]*op*at[9];
      if(a>0.0015f){
        if(L->mode==1){ // shadow: darkens what is there
          if(a>1)a=1;
          d[0]*=1.f-a*(1.f-tint[0]); d[1]*=1.f-a*(1.f-tint[1]); d[2]*=1.f-a*(1.f-tint[2]);
        } else {
          float r=q[0]*op*at[9],g=q[1]*op*at[9],b=q[2]*op*at[9]; if(r<0)r=0; if(g<0)g=0; if(b<0)b=0;
          if(a>1.f){ a=1.f; }
          float out[3];
          if(L->mode==2){ out[0]=r*tint[0]; out[1]=g*tint[1]; out[2]=b*tint[2]; }
          else {
            float ia=1.f/fmaxf(q[3],1e-4f);
            float tx=q[4]*ia*ns, ty=q[5]*ia*ns, tz=q[6]*ia, T=clamp01(q[7]*ia);
            float c=at[4], s=at[5];
            float nx=c*tx-s*ty+at[6]*tz, ny=s*tx+c*ty+at[7]*tz, nz=tz-(at[6]*nx+at[7]*ny)*.5f;
            float il=1.f/sqrtf(nx*nx+ny*ny+nz*nz+1e-8f); nx*=il; ny*=il; nz*=il;
            float sun=at[8];                                        // how much sun reaches this place
            float nl=nx*G->L[0]+ny*G->L[1]+nz*G->L[2];
            float df=clamp01((nl+G->wrap)/(1.f+G->wrap)); df*=(1.f-G->kpow)+G->kpow*df;
            float bk=clamp01(.62f-nl*.70f);
            float dn=clamp01(ny*.9f+.1f);
            float rx=nx*G->rdir[0]+ny*G->rdir[1];
            float rm=clamp01((rx-G->rwid)/(1.f-G->rwid)); rm=rm*rm*(1.f-G->rpow+G->rpow*rm)*sun;
            float hz=nx*G->H[0]+ny*G->H[1]+nz*G->H[2]; hz=hz>0?hz:0; hz*=hz; hz*=hz; hz*=hz; hz*=hz; hz*=(1.f-G->hpow)+G->hpow*hz; hz*=sun;
            float ks=kk*df*sun, kT=kt*T*bk*(.35f+.65f*sun), ka=1.f/(a+1e-6f), kn=1.f/(op*at[9]+1e-6f);
            for(int k=0;k<3;k++){
              float col=(k==0?r:(k==1?g:b));
              float e=amb*(G->e0[k]+G->ex[k]*nx+G->ey[k]*ny+G->ez[k]*nz)+ks*G->key[k]+kb*G->bounce[k]*dn;
              float sat=col*col*ia*kn;                         // light that went through keeps the colour twice
              out[k]=(col*e*tint[k] + kT*G->tr[k]*(.40f*col+.60f*sat) + kr*rm*G->rim[k]*(.30f*a+.70f*col) + a*hz*G->hcol[k]*(.3f+.7f*col*ka)*kk);
            }
          }
          if(L->mode==0){ // bright places keep their drawing: soft shoulder, half by the brightest channel (keeps the gold), half per channel
            float ka=1.f/(a+1e-6f), m=fmaxf(out[0],fmaxf(out[1],out[2]))*ka, kn=G->knee, rg=G->range;
            if(m>kn){ float u=(m-kn)/rg, f=(kn+rg*u/(1.f+u))/m; for(int k=0;k<3;k++){ float x=out[k]*ka, y=x>kn?kn+(x-kn)/(1.f+(x-kn)/rg):x; out[k]=a*.5f*(x*f+y); } }
          }
          float k=1.f-a; d[0]=d[0]*k+out[0]; d[1]=d[1]*k+out[1]; d[2]=d[2]*k+out[2]; d[3]=d[3]*k+a;
        }
      }
      next:;
      for(int k=2;k<NV;k++) at[k]+=gx[k];
    }
  }
}

// What sweeps past fast also loses its sharpness across its way (sideways, wings and dragon move almost only up and down).
#define NR 13
typedef struct {
  float cx[2], cy[2];       // the two shoulders, px of the picture part
  float step;               // px between two entries of r
  float r[2][NR];           // half width by distance from the shoulder: left wing, right wing
  float rb;                 // half width for everything below the head
  int nw, nb;               // the first nw layers are wings, the first nb layers lie below the head
} Side;
typedef float v4 __attribute__((vector_size(16)));

static void sideways(float *band,int W,int y0,int y1,const Side *Q,int whole,v4 *A,v4 *P,float *R){
  // three running means of variable width = nearly a bell of that width; r <= .5 changes nothing
  for(int y=y0;y<y1;y++){
    float *d=band+(long)(y-y0)*W*4; int a=0,b=W-1; while(a<W&&d[a*4+3]==0) a++; if(a==W) continue; while(d[b*4+3]==0) b--;
    float top=0; const float yc=y+.5f, mid=.5f*(Q->cx[0]+Q->cx[1]);
    int xa=a-26,xb=b+27; if(xa<0)xa=0; if(xb>W)xb=W;
    if(whole){ top=Q->rb; for(int x=xa;x<xb;x++) R[x]=top; }
    else for(int x=xa;x<xb;x++){ int k=x+.5f>mid; float u=x+.5f-Q->cx[k],v=yc-Q->cy[k],f=sqrtf(u*u+v*v)/Q->step; int i=(int)f; if(i>NR-2){ i=NR-2; f=NR-1; } R[x]=Q->r[k][i]+(Q->r[k][i+1]-Q->r[k][i])*(f-i); if(R[x]>top) top=R[x]; }
    if(top<=.5f) continue;
    for(int x=xa;x<xb;x++) A[x]=(v4){d[x*4],d[x*4+1],d[x*4+2],d[x*4+3]};
    for(int pass=0;pass<3;pass++){
      v4 c={0}; for(int x=xa;x<xb;x++){ P[x]=c; c+=A[x]; } P[xb]=c; const v4 first=A[xa],last=A[xb-1];
      v4 *o=(v4*)d;
      for(int x=xa;x<xb;x++){
        float r=R[x]; if(r<=.5f){ o[x]=A[x]; continue; }
        float u=x+.5f+r,w=x+.5f-r; v4 hi,lo;
        if(u>=xb) hi=P[xb]+last*(u-xb); else { int i=(int)u; hi=P[i]+A[i]*(u-i); }
        if(w<=xa) lo=first*(w-xa); else { int i=(int)w; lo=P[i]+A[i]*(w-i); }
        o[x]=(hi-lo)*(.5f/r);
      }
      for(int x=xa;x<xb;x++) A[x]=o[x];
    }
  }
}

// out: H*W*4, zeroed by the caller; wsub: weight of every sub-frame (sum 1); Q may be 0
void render(const Layer *L,int nl,const Light *G,int nsub,const float *wsub,float *out,int W,int H,int nth,const Side *Q){
  const int BH=24; int nb=(H+BH-1)/BH;
  #pragma omp parallel num_threads(nth)
  {
    float *band=(float*)aligned_alloc(64,((size_t)W*BH*4*sizeof(float)+63)/64*64);
    v4 *A=(v4*)aligned_alloc(64,((size_t)(W+2)*2*sizeof(v4)+(size_t)(W+2)*sizeof(float)+63)/64*64),*P=A+W+2; float *R=(float*)(P+W+2);
    #pragma omp for schedule(dynamic,1)
    for(int b=0;b<nb;b++){
      int y0=b*BH,y1=y0+BH; if(y1>H)y1=H;
      for(int s=0;s<nsub;s++){
        memset(band,0,(size_t)W*(y1-y0)*4*sizeof(float));
        for(int l=0;l<nl;l++){
          const float *V=L[l].V+(long)s*L[l].nv*NV; const int *T=L[l].T; int nt=L[l].nt;
          for(int i=0;i<nt;i++) tri(&L[l],G,V,T+3*i,band,W,y0,y1);
          if(Q&&l+1==Q->nw) sideways(band,W,y0,y1,Q,0,A,P,R);
          if(Q&&l+1==Q->nb&&Q->rb>.5f) sideways(band,W,y0,y1,Q,1,A,P,R);
        }
        float w=wsub[s]; float *o=out+(long)y0*W*4; long n=(long)W*(y1-y0)*4;
        for(long i=0;i<n;i++) o[i]+=band[i]*w;
      }
    }
    free(band); free(A);
  }
}
int light_floats(void){ return (int)(sizeof(Light)/sizeof(float)); }
int layer_bytes(void){ return (int)sizeof(Layer); }
int side_bytes(void){ return (int)sizeof(Side); }
