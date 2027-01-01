"""stone.py <dl/stone> <src> : builds the three roles"""
import sys, json
from pathlib import Path
import numpy as np
from PIL import Image
D,OUT=Path(sys.argv[1]),Path(sys.argv[2])
def rd(p,m='RGB'): return np.asarray(Image.open(p).convert(m)).astype(np.float32)/255
def fblur(a,s):
    fy=np.fft.fftfreq(a.shape[0])[:,None]; fx=np.fft.rfftfreq(a.shape[1])[None]
    k=np.exp(-2*(np.pi*s)**2*(fx**2+fy**2)); k=k if a.ndim==2 else k[...,None]
    return np.fft.irfft2(np.fft.rfft2(a,axes=(0,1))*k,a.shape[:2],axes=(0,1)).astype(np.float32)
def write(role,A,meta):
    o=OUT/role; o.mkdir(parents=True,exist_ok=True)
    A=np.clip(A,0,1); n=A[...,3:6]*2-1; n/=np.maximum(np.linalg.norm(n,axis=2,keepdims=True),1e-6)
    for nm,x in (('albedo',A[...,:3]),('normal',n*.5+.5),('rough',A[...,6]),('ao',A[...,7])):
        Image.fromarray(np.round(x*255).astype(np.uint8)).save(o/f'{nm}.png')
    (o/'meta.json').write_text(json.dumps(meta,indent=1,ensure_ascii=False),'utf-8')
def ph(i,r):
    q=D/'ph'/i; return np.dstack([rd(q/f'diff_{r}.jpg'),rd(q/f'nor_gl_{r}.jpg'),rd(q/f'rough_{r}.jpg','L'),rd(q/f'ao_{r}.jpg','L')])
W=[1,1,1,.7,.7,0,0,.5]

def rubble():
    A=ph('castle_wall_slates','2k'); N=2048
    B=A.copy(); bad=np.zeros((N,N),np.float32)
    rects=[(236,866,518,1118),(-4,412,166,536),(32,602,152,728)]
    for x0,y0,x1,y1 in rects:
        bad[np.ix_(np.arange(y0-10,y1+10)%N,np.arange(x0-10,x1+10)%N)]=1
    F=[np.fft.rfft2(A[...,c]*w) for c,w in enumerate(W) if w]; F2=[np.fft.rfft2((A[...,c]*w)**2) for c,w in enumerate(W) if w]
    fb=np.fft.rfft2(bad)
    for x0,y0,x1,y1 in rects:
        h,w=y1-y0,x1-x0; r=16
        ring=np.zeros((N,N),np.float32); ring[:h+2*r,:w+2*r]=1; ring[r:r+h,r:r+w]=0
        box=np.zeros((N,N),np.float32); box[:h+2*r,:w+2*r]=1
        T=np.roll(A,(-(y0-r),-(x0-r)),(0,1)); fr=np.conj(np.fft.rfft2(ring)); s=0
        for c,(f,f2) in zip([c for c,v in enumerate(W) if v],zip(F,F2)):
            t=T[...,c]*W[c]*ring
            s=s+np.fft.irfft2(f2*fr,(N,N))-2*np.fft.irfft2(f*np.conj(np.fft.rfft2(t)),(N,N))+(t**2).sum()
        hit=np.fft.irfft2(fb*np.conj(np.fft.rfft2(box)),(N,N)); s=np.where(hit>.5,1e9,s)
        sy,sx=np.unravel_index(s.argmin(),s.shape); print((x0,y0),'<-',sx+r,sy+r,s.min()/ring.sum())
        P=np.roll(A,(-sy,-sx),(0,1))[:h+2*r,:w+2*r]; Q=T[:h+2*r,:w+2*r]
        # seam: grow the patch from the middle outward where both agree least badly (soft mask by distance and likeness)
        yy,xx=np.mgrid[:h+2*r,:w+2*r]; e=np.minimum.reduce([yy,xx,h+2*r-1-yy,w+2*r-1-xx]).astype(np.float32)
        m=np.clip((e-3)/(r-3),0,1); m=(m*m*(3-2*m))[...,None]
        iy=np.arange(y0-r,y1+r)%N; ix=np.arange(x0-r,x1+r)%N
        B[np.ix_(iy,ix)]=B[np.ix_(iy,ix)]*(1-m)+P*m
    write('stone_rubble',B,dict(sizeM=3.2,source='ph:castle_wall_slates',page='https://polyhaven.com/a/castle_wall_slates',author='Rob Tuytel',licence='CC0-1.0',
      changed='One big pale stone, one orange and one red stone that showed the repeat were covered with stones from other places of the same scan; laid at 3.2 m instead of 2.5 m.'))

def path(cost):
    """cheapest left-right path, periodic: costs laid three times, the middle is taken"""
    h,w=cost.shape; C=np.tile(cost,(1,3)); acc=C[:,0].copy(); bk=np.zeros((h,3*w),np.int8)
    for x in range(1,3*w):
        p=np.pad(acc,1,constant_values=1e9); st=np.stack([p[:-2]+.02,p[1:-1],p[2:]+.02]); k=st.argmin(0); bk[:,x]=k-1; acc=st[k,np.arange(h)]+C[:,x]
    y=int(acc.argmin()); ys=np.zeros(3*w,int)
    for x in range(3*w-1,-1,-1): ys[x]=y; y+=bk[y,x]
    ys=ys[w:2*w]; print('  seam cost',round(float(cost[ys,np.arange(w)].mean()),3),'jump at wrap',ys[0]-ys[-1]); return ys

def slab():
    S=ph('rustic_stone_wall_02','1k'); n=1024; N=2048; rng=np.random.default_rng(5)
    lum=fblur(S[...,:3].mean(2),1.2); cuts=[0,400,830,1220,1640]; hw=56
    L=lambda b:np.arange(-hw,hw)
    def strip(o,y): # output rows y-hw..y+hw under offset o
        r=(np.arange(y-hw,y+hw)+o[1])%n; c=(np.arange(n)+o[0])%n; return S[np.ix_(r,c)],lum[np.ix_(r,c)]
    def cost(a,b,y):
        (p,pl),(q,ql)=strip(a,y),strip(b,y); d=np.abs((p-q)*np.array(W)).sum(2)
        return d+1.6*np.maximum(pl,ql)
    off=[(0,0)];
    for i in range(1,5):
        best=None
        for _ in range(220):
            o=(int(rng.integers(n)),int(rng.integers(n)))
            if any(min(abs((o[1]-p[1])%n),n-abs((o[1]-p[1])%n))<60 or abs(((o[0]-p[0]+n//2)%n)-n//2)<110 for p in off): continue
            v=np.sort(cost(off[-1],o,cuts[i]),0)[:3].mean()
            if i==4: v+=np.sort(cost(o,(0,0),0 if False else N),0)[:3].mean()  # closes the ring
            if best is None or v<best[0]: best=(v,o)
        off.append(best[1])
    seams=[path(cost(off[i-1],off[i],cuts[i] if i else N)) for i in range(5)]
    Y=np.arange(N)[:,None]; out=np.zeros((N,n,8),np.float32); wsum=np.zeros((N,n,1),np.float32)
    ends=[seams[i]+cuts[i]-hw for i in range(5)]
    for i in range(5):
        lo=ends[i][None]; hi=(ends[i+1] if i<4 else ends[0]+N)[None]; m=0
        for k in (-N,0,N): m=np.maximum(m,np.clip((Y+k-lo)/2.5+.5,0,1)*np.clip((hi-Y-k)/2.5+.5,0,1))
        T=S[np.ix_((np.arange(N)+off[i][1])%n,(np.arange(n)+off[i][0])%n)]
        out+=T*m[...,None]; wsum+=m[...,None]
    out=np.tile(out/np.maximum(wsum,1e-4),(1,2,1))
    dark=np.clip(out[...,7]/np.median(out[...,7]),0,1.05)**1.3; tone=np.repeat(noise(1024,6,22,rng),2,0)
    tone=np.roll(np.tile(fblur(np.repeat(tone,2,1),6),(1,1)),0,1); tone/=tone.std()
    out[...,:3]*=(dark*(1+.045*np.clip(tone,-2,2)))[...,None]
    write('limestone_slab',out,dict(sizeM=3.6,source='ph:rustic_stone_wall_02',page='https://polyhaven.com/a/rustic_stone_wall_02',author='Amal Kumar',licence='CC0-1.0',
      changed='The scan was laid out twice by twice (3.6 m) in five bands cut along the joints and shifted against each other, so its repeat does not line up; joints darkened with its own occlusion, faint tone differences drawn.'))

def noise(N,lo,hi,rng):
    """tiling noise with waves between lo and hi per tile, mean 0, deviation 1"""
    f=np.hypot(np.fft.fftfreq(N)[:,None]*N,np.fft.rfftfreq(N)[None]*N); k=((f>=lo)&(f<=hi))/np.maximum(f,1)
    a=np.fft.irfft2(np.fft.rfft2(rng.standard_normal((N,N)))*k,(N,N)); return ((a-a.mean())/a.std()).astype(np.float32)
def plinth():
    A=ph('sandstone_blocks_08','2k'); N=2048; rng=np.random.default_rng(3)
    x=D/'ac'/'Rock004_1K'/'x'; p=lambda k:next(x.glob(f'*_{k}.jpg'))
    R=np.dstack([rd(p('Color')),rd(p('NormalGL')),rd(p('Roughness'),'L')]); R=np.tile(R,(2,2,1))
    g=R[...,:3].mean(2); hp=g-fblur(g,40); hp/=hp.std()
    # pits: small deep holes, more of them in some places
    where=np.clip(noise(N,2,9,rng)*.5+.55,0,1.4)
    pit=np.clip((noise(N,60,200,rng)*.75+noise(N,20,60,rng)*.65-2.25+.4*where)*.9,0,1)*(where>.25); pit=fblur(pit,1.0)
    stain=noise(N,2,14,rng)*.6+noise(N,14,60,rng)*.4; streak=noise(N,30,90,rng)
    alb=A[...,:3]; m=alb.mean((0,1)); alb=m+(alb-m)*.8
    f=1+.075*np.clip(hp,-2.5,2.5)+.025*np.clip(stain,-2.5,2.5)
    B=A.copy(); B[...,:3]=alb*f[...,None]*(1-.36*pit)[...,None]
    B[...,:3]*=1+np.array([.004,0,-.012],np.float32)*np.clip(stain,-2,2)[...,None]
    n=A[...,3:6]*2-1; r=R[...,3:6]*2-1; s=n[...,:2]/np.maximum(n[...,2:],.2)+.42*r[...,:2]/np.maximum(r[...,2:],.2)
    h=-pit*3; gx=(np.roll(h,-1,1)-np.roll(h,1,1))/2; gy=(np.roll(h,-1,0)-np.roll(h,1,0))/2
    s[...,0]-=gx; s[...,1]+=gy
    q=1/np.sqrt(1+(s**2).sum(2)); B[...,3]=s[...,0]*q*.5+.5; B[...,4]=s[...,1]*q*.5+.5; B[...,5]=q*.5+.5
    B[...,6]=np.clip(A[...,6]*.5+.45,0,1); B[...,7]=A[...,7]*(1-.6*pit)
    write('stone_plinth',B,dict(sizeM=3,source='ph:sandstone_blocks_08 + acg:Rock004',page='https://polyhaven.com/a/sandstone_blocks_08 , https://ambientcg.com/a/Rock004',author='Rob Tuytel; Lennart Demes (ambientCG)',licence='CC0-1.0',
      changed='Grain and relief of Rock004 laid over the smooth blocks, joints and tone differences between blocks softened, pits and faint stains drawn by code.'))
for r in sys.argv[3:] or ['rubble','slab','plinth']: {'rubble':rubble,'slab':slab,'plinth':plinth}[r]()
