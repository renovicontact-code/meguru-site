// The heavy per-pixel work of the garden set.  Built automatically by world.py (gcc -O3 -march=native).
// Everything is linear light, premultiplied; textures are half float RGBA.
#include <immintrin.h>
#include <math.h>
#include <stdint.h>
#include <string.h>
#include <stdlib.h>
#include <omp.h>
#define API __attribute__((visibility("default")))
#define TAU 6.2831853f
static inline float clampf(float v,float a,float b){ return v<a?a:(v>b?b:v); }
static inline float s01(float v){ v=clampf(v,0,1); return v*v*(3-2*v); }

// ---- resampling: a cubic, widened when the picture is made smaller --------------------------------------------------
#define PH 256
static float cubic(float x,float a){ x=fabsf(x); if(x<1) return ((a+2)*x-(a+3))*x*x+1; if(x<2) return ((a*x-5*a)*x+8*a)*x-4*a; return 0; }
static int make_kernel(float r,float a,float w[PH+1][8],float we[PH+1][32]){
    if(r<1) r=1; int N=(int)ceilf(2*r-1e-4f)*2; if(N>8) N=8; if(N<4) N=4; if(r>2) r=2;
    for(int p=0;p<=PH;p++){ float f=(float)p/PH,s=0; for(int i=0;i<8;i++) w[p][i]=0;
        for(int i=0;i<N;i++){ w[p][i]=cubic((i-(N/2-1)-f)/r,a); s+=w[p][i]; }
        for(int i=0;i<N;i++) w[p][i]/=s;
        for(int i=0;i<8;i++) for(int c=0;c<4;c++) we[p][i*4+c]=w[p][i]; }
    return N;
}
static inline __m128 fetch(const uint16_t*p,size_t st,int N,const float*wy,const float*wxe){
    __m512 a0=_mm512_setzero_ps(),a1=a0;
    if(N==4){ for(int j=0;j<4;j++,p+=st) a0=_mm512_fmadd_ps(_mm512_set1_ps(wy[j]),_mm512_cvtph_ps(_mm256_loadu_si256((const __m256i*)p)),a0);
        a0=_mm512_mul_ps(a0,_mm512_loadu_ps(wxe)); }
    else if(N==6){ __m256 b=_mm256_setzero_ps(); for(int j=0;j<6;j++,p+=st){ __m512 w=_mm512_set1_ps(wy[j]); a0=_mm512_fmadd_ps(w,_mm512_cvtph_ps(_mm256_loadu_si256((const __m256i*)p)),a0);
            b=_mm256_fmadd_ps(_mm512_castps512_ps256(w),_mm256_cvtph_ps(_mm_loadu_si128((const __m128i*)(p+16))),b); }
        a0=_mm512_fmadd_ps(a0,_mm512_loadu_ps(wxe),_mm512_zextps256_ps512(_mm256_mul_ps(b,_mm256_loadu_ps(wxe+16)))); }
    else { for(int j=0;j<8;j++,p+=st){ __m512 w=_mm512_set1_ps(wy[j]); a0=_mm512_fmadd_ps(w,_mm512_cvtph_ps(_mm256_loadu_si256((const __m256i*)p)),a0); a1=_mm512_fmadd_ps(w,_mm512_cvtph_ps(_mm256_loadu_si256((const __m256i*)(p+16))),a1); }
        a0=_mm512_fmadd_ps(a0,_mm512_loadu_ps(wxe),_mm512_mul_ps(a1,_mm512_loadu_ps(wxe+16))); }
    __m256 h=_mm256_add_ps(_mm512_castps512_ps256(a0),_mm512_extractf32x8_ps(a0,1)); return _mm_add_ps(_mm256_castps256_ps128(h),_mm256_extractf128_ps(h,1));
}
// G: coarse nodes every gs output pixels (first node = first pixel): [mul r,g,b, tex x | add r,g,b, tex y]
// F: optional field over the texture, node = tex*fs+fo: [mul r,g,b, shift x | add r,g,b, shift y]
// mode 0 = write, 1 = put under what is already in out
API void sample_layer(const uint16_t*tex,int tw,int th,const uint8_t*occ,int ow,int oh,int os,const float*G,int gw,int gh,int gs,
        const float*F,int fw,int fh,float fs,float fox,float foy,float ratio,float sharp,int mode,int sgn,float*out,int W,int H,int nt){
    static _Thread_local int dummy; (void)dummy; float (*w)[8]=aligned_alloc(64,sizeof(float)*(PH+1)*8+64),(*we)[32]=aligned_alloc(64,sizeof(float)*(PH+1)*32+64);
    int N=make_kernel(ratio,sharp,w,we),R=N/2-1; size_t st=(size_t)tw*4; const __m128 one=_mm_set1_ps(1),zero=_mm_setzero_ps();
    #pragma omp parallel num_threads(nt)
    { float*row=aligned_alloc(64,sizeof(float)*8*(gw+1)); uint16_t pad[8*8*4+16];
      #pragma omp for schedule(dynamic,16)
      for(int y=0;y<H;y++){
        int gy=y/gs; if(gy>gh-2) gy=gh-2; float fy=(float)(y-gy*gs)/gs; const float*A=G+(size_t)gy*gw*8,*B=A+gw*8; __m256 vy=_mm256_set1_ps(fy);
        for(int i=0;i<gw;i++){ __m256 a=_mm256_loadu_ps(A+i*8),b=_mm256_loadu_ps(B+i*8); _mm256_store_ps(row+i*8,_mm256_fmadd_ps(_mm256_sub_ps(b,a),vy,a)); }
        float*o=out+(size_t)y*W*4;
        for(int g=0;g<gw-1&&g*gs<W;g++){
          __m256 a=_mm256_load_ps(row+g*8),d=_mm256_mul_ps(_mm256_sub_ps(_mm256_load_ps(row+g*8+8),a),_mm256_set1_ps(1.0f/gs)); int e=(g+1)*gs; if(e>W||g==gw-2) e=W;
          for(int x=g*gs;x<e;x++){
            float rem=1; if(mode){ rem=1-o[x*4+3]; if(rem<0.0025f) continue; }
            __m256 v=_mm256_fmadd_ps(d,_mm256_set1_ps((float)(x-g*gs)),a); __m128 mul=_mm256_castps256_ps128(v),add=_mm256_extractf128_ps(v,1);
            float sx=mul[3],sy=add[3]; int tx=(int)floorf(sx/os),ty=(int)floorf(sy/os);
            if(tx<0||ty<0||tx>=ow||ty>=oh||!occ[ty*ow+tx]){ if(!mode){ _mm_storeu_ps(o+x*4,zero); } continue; }
            mul=_mm_blend_ps(mul,one,8); add=_mm_blend_ps(add,zero,8);
            if(F){ float u=clampf(sx*fs+fox,0,fw-1.001f),q=clampf(sy*fs+foy,0,fh-1.001f); int iu=(int)u,iq=(int)q; __m256 fu=_mm256_set1_ps(u-iu),fq=_mm256_set1_ps(q-iq);
                const float*p=F+((size_t)iq*fw+iu)*8,*p2=p+(size_t)fw*8; __m256 a0=_mm256_loadu_ps(p),a1=_mm256_loadu_ps(p2); a0=_mm256_fmadd_ps(_mm256_sub_ps(_mm256_loadu_ps(p+8),a0),fu,a0); a1=_mm256_fmadd_ps(_mm256_sub_ps(_mm256_loadu_ps(p2+8),a1),fu,a1);
                a0=_mm256_fmadd_ps(_mm256_sub_ps(a1,a0),fq,a0); __m128 m=_mm256_castps256_ps128(a0),b=_mm256_extractf128_ps(a0,1); sx+=m[3]; sy+=b[3]; mul=_mm_mul_ps(mul,_mm_blend_ps(m,one,8)); add=_mm_add_ps(add,_mm_blend_ps(b,zero,8)); }
            float bx=floorf(sx),by=floorf(sy); int ix=(int)bx-R,iy=(int)by-R; int px=(int)((sx-bx)*PH+.5f),py=(int)((sy-by)*PH+.5f); __m128 c;
            if(ix>=0&&iy>=0&&ix+N<=tw&&iy+N<=th) c=fetch(tex+((size_t)iy*tw+ix)*4,st,N,w[py],we[px]);
            else { for(int j=0;j<N;j++){ int yy=iy+j; yy=yy<0?0:(yy>=th?th-1:yy); for(int i=0;i<N;i++){ int xx=ix+i; xx=xx<0?0:(xx>=tw?tw-1:xx); memcpy(pad+(j*8+i)*4,tex+((size_t)yy*tw+xx)*4,8); } } c=fetch(pad,32,N,w[py],we[px]); }
            __m128 al=_mm_min_ps(_mm_max_ps(_mm_permute_ps(c,0xFF),zero),one); if(!sgn) c=_mm_max_ps(c,zero); c=_mm_blend_ps(c,al,8);
            c=_mm_fmadd_ps(add,al,_mm_mul_ps(c,mul)); if(sgn) c=_mm_max_ps(c,zero);
            if(mode) _mm_storeu_ps(o+x*4,_mm_fmadd_ps(c,_mm_set1_ps(rem),_mm_loadu_ps(o+x*4))); else _mm_storeu_ps(o+x*4,c);
          } } }
      free(row); }
    free(w); free(we);
}

// ---- wind in single leaves ------------------------------------------------------------------------------------------
// lab = leaf number per node; L = 8 numbers per leaf [pivot x, pivot y (tex px), cos-1, sin, shift x, shift y, light, reach (tex px)]
API void field_leaves(const uint16_t*lab,int fw,int fh,float step,const float*L,int x0,int y0,int x1,int y1,float*out,int nt){
    int w=x1-x0,h=y1-y0; if(w<=0||h<=0) return; float*tmp=aligned_alloc(64,((size_t)w*h*32+127)/64*64);
    #pragma omp parallel for num_threads(nt) schedule(static)
    for(int y=0;y<h;y++){ const uint16_t*l=lab+(size_t)(y+y0)*fw+x0; float*o=tmp+(size_t)y*w*8; float py=(y+y0+.5f)*step-.5f;
        for(int x=0;x<w;x++){ const float*q=L+(size_t)l[x]*8; float px=(x+x0+.5f)*step-.5f,dx=px-q[0]-q[4],dy=py-q[1]-q[5]; float*p=o+x*8;
            float e=q[7]/sqrtf(dx*dx+dy*dy+1e-3f); if(e>1) e=1;      // the empty air around a leaf does not swing farther than the leaf itself
            p[0]=1+q[6]*1.12f; p[1]=1+q[6]; p[2]=1+q[6]*.35f; p[3]=(q[2]*dx+q[3]*dy)*e-q[4]; p[4]=p[5]=p[6]=0; p[7]=(-q[3]*dx+q[2]*dy)*e-q[5]; } }
    const __m256 k0=_mm256_set1_ps(.2707f),k1=_mm256_set1_ps(.2167f),k2=_mm256_set1_ps(.1113f),k3=_mm256_set1_ps(.03665f);
    #pragma omp parallel num_threads(nt)
    { float*r=aligned_alloc(64,(size_t)(w+8)*32);
      #pragma omp for schedule(static)
      for(int y=0;y<h;y++){ const float*s[7]; for(int j=-3;j<=3;j++){ int yy=y+j; yy=yy<0?0:(yy>=h?h-1:yy); s[j+3]=tmp+(size_t)yy*w*8; }
        #define P7(a,b,c,d,e,f,g) _mm256_fmadd_ps(_mm256_add_ps(a,g),k3,_mm256_fmadd_ps(_mm256_add_ps(b,f),k2,_mm256_fmadd_ps(_mm256_add_ps(c,e),k1,_mm256_mul_ps(d,k0))))
        #define LD(i) _mm256_loadu_ps(s[i]+x*8)
        for(int x=0;x<w;x++) _mm256_store_ps(r+(x+3)*8,P7(LD(0),LD(1),LD(2),LD(3),LD(4),LD(5),LD(6)));
        for(int j=0;j<3;j++){ _mm256_store_ps(r+j*8,_mm256_load_ps(r+24)); _mm256_store_ps(r+(w+3+j)*8,_mm256_load_ps(r+(w+2)*8)); }
        float*o=out+((size_t)(y+y0)*fw+x0)*8;
        for(int x=0;x<w;x++){ const float*p=r+(x+3)*8; _mm256_storeu_ps(o+x*8,P7(_mm256_load_ps(p-24),_mm256_load_ps(p-16),_mm256_load_ps(p-8),_mm256_load_ps(p),_mm256_load_ps(p+8),_mm256_load_ps(p+16),_mm256_load_ps(p+24))); } }
      free(r); }
    free(tmp);
}

// ---- small leaves far away: tiny shifts and a play of light --------------------------------------------------------
// mask 0..1, r1 coarse noise, r2 fine noise (0..1); P = [t, wind, shift (tex px), light]
API void field_far(const float*mask,const float*r1,const float*r2,int fw,int fh,const float*P,int x0,int y0,int x1,int y1,float*out,int nt){
    float t=P[0],W=P[1],A=P[2],B=P[3];
    #pragma omp parallel for num_threads(nt) schedule(static)
    for(int y=y0;y<y1;y++){ const float*m=mask+(size_t)y*fw,*a=r1+(size_t)y*fw,*b=r2+(size_t)y*fw; float*o=out+(size_t)y*fw*8;
        for(int x=x0;x<x1;x++){ float M=m[x],p1=TAU*a[x],p2=TAU*b[x]; float s1=sinf(2.9f*t+p2*2+x*.031f),s2=sinf(4.7f*t+p2*3+p1),s3=sinf(1.15f*t+p1*1.5f-x*.018f+y*.011f),s4=sinf(6.1f*t+p2*4);
            float l=1+B*W*M*(.55f*s3+.45f*s1*s2+.35f*s4*(b[x]-.35f)); float*p=o+x*8; p[0]=l; p[1]=l; p[2]=1+(l-1)*.7f; p[3]=A*W*M*(.6f*s1+.4f*s2); p[4]=p[5]=p[6]=0; p[7]=A*W*M*.6f*(.5f*s2-.5f*s4); } }
}

// ---- the ground: grass, sunlight on it, gusts, pond, plants, sun spots on the house --------------------------------
// maps are float32 at S nodes per art px, origin (0,OY); now = sunlight at this moment (same grid)
// P: 0 t, 1 wind, 2 S, 3 OY, 4 tex px per art px, 5 k_r, 6 k_g, 7 k_b, 8 bush sway x, 9 bush sway y, 10 rings, 11 pond wave, 12 late, 13 light of the glitter
// Q: per ring [start time, strength, x, z (metres on the lawn), spread b, turn]
API void field_set(const float*grass,const float*M,const float*now,const float*hp,const float*r1,const float*r2,const float*bl,const float*flex,const float*dap,const float*pond,const float*gl,
        int fw,int fh,const float*P,const float*Q,int x0,int y0,int x1,int y1,float*out,int nt){
    float t=P[0],W=P[1],S=P[2],OY=P[3],K=P[4],kr=P[5]-1,kg=P[6]-1,kb=P[7]-1; int nr=(int)P[10]; float late=P[12];
    #pragma omp parallel num_threads(nt)
    { int n=x1-x0; float*buf=aligned_alloc(64,(size_t)(n+16)*4*8); float*lx=buf,*lz=lx+n+16,*sh=lz+n+16,*dk=sh+n+16,*gx=dk+n+16;
      #pragma omp for schedule(dynamic,16)
      for(int y=y0;y<y1;y++){
        float ay=(y+.5f)/S+OY,h=ay-700; size_t r=(size_t)y*fw+x0; const float*g=grass+r,*m=M+r,*mn=now+r,*H=hp+r,*a=r1+r,*b=r2+r,*c=bl+r,*f=flex+r,*d=dap+r,*pd=pond+r,*G=gl+r; float*o=out+r*8;
        memset(buf,0,(size_t)(n+16)*4*4); int lawn=h>200; float gz=lawn?1656.0f/h:8.0f,mp=gz/720,pers=h/482,ky=1656.0f/(gz*gz);
        for(int x=0;x<n;x++) gx[x]=((x+x0+.5f)/S-512)*mp;
        if(lawn) for(int k=0;k<nr;k++){ const float*q=Q+k*6; float tau=t-q[0]; if(tau<-.1f||tau>3.2f) continue; float am=q[1],cx=q[2],cz=q[3],bb=q[4],dz=gz-cz,dz2=dz*dz;
            #pragma omp simd
            for(int x=0;x<n;x++){ float dx=gx[x]-cx,rr=sqrtf(dx*dx+dz2)+1e-4f,ta=rr*sqrtf(rr)*bb,tl=tau-ta+(a[x]-.5f)*.10f; float env=am*expf(-rr*.27f)*g[x]; float ri=clampf((tl+.06f)/.12f,0,1); ri=ri*ri*(3-2*ri); float tp=tl>0?tl:0;
                float re=1.35f*ri*(.40f*expf(-tp*1.7f)+.62f*expf(-tp*3.4f)*cosf(tp*(10.5f+2.0f*b[x]))); float am2=env*re*(.45f+1.1f*b[x]); float iv=1/rr; lx[x]+=am2*dx*iv; lz[x]+=am2*dz*iv;
                float q1=(tl-.05f)/.085f,q2=(tl-.25f)/.13f,q3=(tl-.52f)/.12f,q4=(tl-.74f)/.15f; sh[x]+=env*(expf(-q1*q1)+.36f*expf(-q3*q3)); dk[x]+=env*(expf(-q2*q2)+.40f*expf(-q4*q4)); } }
        #pragma omp simd
        for(int x=0;x<n;x++){
            float X=(x+x0+.5f)/S,p1=TAU*a[x],p2=TAU*b[x];
            // the breeze: long waves run over the lawn to the right, every tuft answers in its own time
            float w1=sinf(2.6f*gx[x]-2.35f*t+2.2f*a[x]+.8f*gz),w2=sinf(5.3f*t+p2+1.7f*gx[x]),w3=sinf(1.3f*gx[x]-1.05f*t-1.1f*gz+1.0f);
            float len=W*((.42f+.40f*w1+.28f*w3)*(.45f+b[x])+.17f*w2),px=pers*g[x];
            float dx=px*(1.05f*len)+lx[x]*.021f/mp,dy=px*.22f*fabsf(len)*(c[x]-.3f)-lz[x]*.021f*ky+ (fabsf(lx[x])+fabsf(lz[x]))*1.1f*px*(c[x]-.2f);
            // sunlight: what the painting has -> what falls there now
            float A=m[x],N=mn[x],R=(1+N*kr)/(1+A*kr),Gg=(1+N*kg)/(1+A*kg),B=(1+N*kb)/(1+A*kb),gr=g[x];
            float dt=clampf(1+.75f*(N-A)*(H[x]-1),.55f,1.9f); float s=1+W*(.055f*w1+.035f*w3)*(.45f+.55f*N)+W*.10f*w2*(c[x]-.45f)*(.35f+.65f*N);
            float hi=sh[x]*(.22f+1.75f*c[x]*c[x])*(.50f+.50f*N),lo=1-.34f*dk[x]*(.6f+.6f*b[x]); s=s*lo+hi;
            float mr=1+gr*(R*dt*s-1),mg=1+gr*(Gg*dt*s-1),mb=1+gr*(B*dt*s-1); float sk=sh[x]*(.15f+c[x]*c[x]); float ar=.050f*sk,ag=.066f*sk,ab=.030f*sk;
            // plants
            float F=f[x]; float v1=sinf(2.2f*t+p1+X*.05f),v2=sinf(3.7f*t+p2*1.5f); dx+=F*(P[8]+W*(.55f*v1+.35f*v2)); dy+=F*(P[9]+W*.35f*v2); float fl=1+F*W*.06f*(v1+v2);
            // the pond: slow lens-like ripples, narrow in depth; light dances where the sky is mirrored
            float pn=pd[x],e=pn*pn; float u1=sinf(ay*1.75f+1.9f*t+1.6f*sinf(X*.041f+.55f*t)),u2=sinf(ay*2.9f-2.7f*t+X*.07f+1.2f*sinf(X*.023f-.4f*t)),u3=sinf(X*.055f+ay*.21f-1.3f*t);
            float wv=P[11]*sinf(ay*1.15f+X*.16f-9.0f*t); dx+=e*(.62f*u1+.42f*u2+.9f*wv)*(1+.4f*u3); dy+=e*(.20f*u2+.22f*u1*u3+.35f*wv); float gq=(u1*u2+.55f*u3)*.5f+.25f; gq=gq>0?gq:0; float gt=1+G[x]*P[13]*(1.05f*gq*gq-.16f);
            // spots of sun on wood and wall: the leaves of the big tree move before the sun
            float z1=sinf(X*.043f+.62f*t+1.7f*sinf(ay*.037f-.41f*t)),z2=sinf(ay*.061f-.83f*t+1.3f*sinf(X*.029f+.37f*t)); float da=1+d[x]*(.13f*W*z1*z2+.07f*W*z1);
            float q=fl*gt*da; mr*=q; mg*=q; mb*=q;
            float*p=o+x*8; p[0]=mr; p[1]=mg; p[2]=mb; p[3]=-dx*K; p[4]=ar; p[5]=ag; p[6]=ab; p[7]=-dy*K; }
      }
      free(buf); }
}

// ---- motion blur of a camera that tilts: up and down, a shutter that opens and closes softly ------------------------
static double hann(double s,double L){ s=s<-L/2?-L/2:(s>L/2?L/2:s); return s/L+sin(2*M_PI*s/L)/(2*M_PI); }
API void vblur(const float*in,float*out,int W,int H,int margin,float len,int nt){   // in has H+2*margin rows of RGBA; len = whole length of the smear
    int R=margin>64?64:margin; float w[129]; double s=0,L=len>1e-3?len:1e-3; for(int k=-R;k<=R;k++){ double v=hann(k+.5,L)-hann(k-.5,L); w[k+R]=(float)v; s+=v; } for(int k=0;k<=2*R;k++) w[k]/=(float)s;
    #pragma omp parallel for num_threads(nt) schedule(static)
    for(int y=0;y<H;y++){ float*o=out+(size_t)y*W*4; memset(o,0,(size_t)W*16);
        for(int k=-R;k<=R;k++){ const float*p=in+(size_t)(y+margin+k)*W*4; __m512 q=_mm512_set1_ps(w[k+R]); int x=0; for(;x+16<=W*4;x+=16) _mm512_storeu_ps(o+x,_mm512_fmadd_ps(q,_mm512_loadu_ps(p+x),_mm512_loadu_ps(o+x))); for(;x<W*4;x++) o[x]+=w[k+R]*p[x]; } }
}
API void rgb_of(const float*in,float*out,size_t n,int nt){   // RGBA -> RGB
    #pragma omp parallel for num_threads(nt) schedule(static)
    for(size_t i=0;i<n;i++){ out[i*3]=in[i*4]; out[i*3+1]=in[i*4+1]; out[i*3+2]=in[i*4+2]; }
}
API void over(float*img,const float*L,size_t n,int nt){       // img = L over img
    #pragma omp parallel for num_threads(nt) schedule(static)
    for(size_t i=0;i<n;i++){ float r=1-L[i*4+3]; img[i*3]=L[i*4]+r*img[i*3]; img[i*3+1]=L[i*4+1]+r*img[i*3+1]; img[i*3+2]=L[i*4+2]+r*img[i*3+2]; }
}

// ---- the final look -------------------------------------------------------------------------------------------------
// bloom: small RGB picture (bw x bh); C = [exposure r,g,b, bloom strength, vignette, centre x, centre y, side light r,g,b (added to the right), knee, saturation, lift r,g,b]
API void grade(const float*in,float*out,int W,int H,const float*bloom,int bw,int bh,const float*C,int nt){
    float ax=(float)bw/W,ay=(float)bh/H,asp=(float)W/H; float nx=asp>1?1:asp,ny=asp>1?1/asp:1;
    #pragma omp parallel num_threads(nt)
    { float*row=malloc(sizeof(float)*3*(bw+2));
      #pragma omp for schedule(static)
      for(int y=0;y<H;y++){
        float by=(y+.5f)*ay-.5f; by=clampf(by,0,bh-1.001f); int iy=(int)by; float fy=by-iy; const float*b0=bloom+(size_t)iy*bw*3,*b1=bloom+(size_t)(iy+1<bh?iy+1:iy)*bw*3; for(int i=0;i<bw*3;i++) row[i]=b0[i]+(b1[i]-b0[i])*fy; for(int c=0;c<3;c++) row[bw*3+c]=row[(bw-1)*3+c];
        float vy=((y+.5f)/H-.5f-C[6])*2*ny; const float*p=in+(size_t)y*W*3; float*o=out+(size_t)y*W*3;
        #pragma omp simd
        for(int x=0;x<W;x++){
            float bx=(x+.5f)*ax-.5f; bx=clampf(bx,0,bw-1.001f); int ix=(int)bx; float fx=bx-ix; const float*q=row+ix*3;
            float vx=((x+.5f)/W-.5f-C[5])*2*nx,r2=vx*vx+vy*vy,v=1/(1+C[4]*r2); v=v*v; float sd=clampf(.5f+.5f*vx/nx,0,1); sd*=sd;
            float r=(p[x*3]+C[3]*(q[0]+(q[3]-q[0])*fx))*C[0]*v*(1+C[7]*sd)+C[12],g=(p[x*3+1]+C[3]*(q[1]+(q[4]-q[1])*fx))*C[1]*v*(1+C[8]*sd)+C[13],b=(p[x*3+2]+C[3]*(q[2]+(q[5]-q[2])*fx))*C[2]*v*(1+C[9]*sd)+C[14];
            float l=.27f*r+.65f*g+.08f*b,s=C[11]; r=l+(r-l)*s; g=l+(g-l)*s; b=l+(b-l)*s; r=r>0?r:0; g=g>0?g:0; b=b>0?b:0;
            // a soft shoulder above the knee keeps bright clouds and sunny leaves from clipping
            float kn=C[10],w=1-kn; r=r>kn?kn+w*(1-expf(-(r-kn)/w)):r; g=g>kn?kn+w*(1-expf(-(g-kn)/w)):g; b=b>kn?kn+w*(1-expf(-(b-kn)/w)):b;
            o[x*3]=r; o[x*3+1]=g; o[x*3+2]=b; } }
      free(row); }
}
// linear -> sRGB with a fine, even dither (no banding in the evening sky); bits 8 -> uint8, 16 -> uint16
API void encode(const float*in,void*out,int W,int H,int bits,unsigned seed,int nt){
    #pragma omp parallel for num_threads(nt) schedule(static)
    for(int y=0;y<H;y++){ const float*p=in+(size_t)y*W*3;
        #pragma omp simd
        for(int i=0;i<W*3;i++){ float v=clampf(p[i],0,1); v=v<=.0031308f?v*12.92f:1.055f*powf(v,1/2.4f)-.055f;
            unsigned h=(unsigned)i*374761393u+(unsigned)y*668265263u+seed*2246822519u; h=(h^(h>>13))*1274126177u; h^=h>>16; float d=((float)(h&0xFFFF)+(float)(h>>16))/65536.0f-1.0f;
            if(bits==8){ float q=v*255+.5f+d*.5f; ((uint8_t*)out)[(size_t)y*W*3+i]=(uint8_t)clampf(q,0,255); } else { float q=v*65535+.5f; ((uint16_t*)out)[(size_t)y*W*3+i]=(uint16_t)clampf(q,0,65535); } } }
}
