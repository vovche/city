# plaster.py <dl/plaster> <src> <role> <author> [seed]   composes plaster_worn / plaster_old, 2048 px, 4 m, tiling
import sys,json
from pathlib import Path
import numpy as np
from PIL import Image
D,OUT,ROLE=Path(sys.argv[1]),Path(sys.argv[2]),sys.argv[3]
N,H=2048,1024
LUM=np.array([.2126,.7152,.0722],np.float32)
lin=lambda v:np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4).astype(np.float32)
srgb=lambda v:np.where(v<=.0031308,v*12.92,1.055*np.clip(v,1e-6,1)**(1/2.4)-.055)
def rd(i,k):
    p=next((D/'ph2k'/i).glob(k+'.*'));m=Image.open(p)
    a=np.asarray(m,np.float32)/(65535 if m.mode.startswith('I') else 255)
    if a.ndim==2:a=a[...,None]
    a=a[...,:3]
    if k=='d':a=lin(a)
    return a.reshape(H,2,H,2,-1).mean((1,3))
def scan(i):
    n=rd(i,'n')*2-1;s=n[...,:2]/np.maximum(n[...,2:],.2)
    return np.concatenate([rd(i,'d'),s,rd(i,'r')[...,:1],rd(i,'a')[...,:1],rd(i,'h')[...,:1]],-1)  # rgb sx sy r ao h
def freq(n=N):
    f=np.fft.fftfreq(n)*n;return np.hypot(f[:,None],f[None])
R=freq()
def blur(a,s):  # s px
    g=np.exp(-2*(np.pi*s*R/N)**2)
    if a.ndim==2:return np.fft.ifft2(np.fft.fft2(a)*g).real.astype(np.float32)
    return np.stack([blur(a[...,c],s) for c in range(a.shape[-1])],-1)
def noise(seed,lo,hi,p,ax=1.,ay=1.):  # tiling noise; cycles per tile lo..hi, spectrum k^-p, unit deviation
    f=np.fft.fftfreq(N)*N;r=np.hypot(f[:,None]*ay,f[None]*ax)
    w=np.where((r>=lo)&(r<=hi),1/np.maximum(r,1)**p,0)
    a=np.fft.ifft2(np.fft.fft2(np.random.default_rng(seed).standard_normal((N,N)))*w).real
    return (a/a.std()).astype(np.float32)
def step(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return (t*t*(3-2*t)).astype(np.float32)
def spread(s,seed,w,shift=(300,410)):  # 2 m scan -> 4 m tile without its own 2 m repeat
    A=np.tile(s,(2,2,1));f=s[:,::-1].copy();f[...,3]*=-1
    B=np.tile(np.roll(f,shift,(0,1)),(2,2,1));m=step(-w,w,noise(seed,2,14,1.6))[...,None]
    return A*(1-m)+B*m
def grad(h,scale):
    return scale*(np.roll(h,1,1)-np.roll(h,-1,1)),scale*(np.roll(h,-1,0)-np.roll(h,1,0))
def even(l,s,k):  # relative wide blotches off
    b=blur(l,s);return l/(b/b.mean())**k
def crackmap(seed,cells,width):  # drawn hairline cracks: edges of a warped tiling Voronoi
    rg=np.random.default_rng(seed);p=[]
    while len(p)<cells:                                          # seeds apart, else cracks swell to blots
        c=rg.random(2)*N
        if all(np.hypot(*((c-o+N/2)%N-N/2))>250 for o in p):p.append(c)
    yy,xx=np.mgrid[:N,:N].astype(np.float32)
    xx=xx+noise(seed+1,3,120,1.8)*24;yy=yy+noise(seed+2,3,120,1.8)*24
    d1=np.full((N,N),1e9,np.float32);d2=d1.copy()
    for y,x in p:
        dy=np.abs((yy-y+N/2)%N-N/2);dx=np.abs((xx-x+N/2)%N-N/2);d=np.hypot(dx,dy)
        d2=np.minimum(d2,np.maximum(d1,d));d1=np.minimum(d1,d)
    return 1-step(0,width,d2-d1)
def plaster(seed,dirt=1.):
    P=spread(scan('painted_plaster_wall'),seed,.35)
    W=spread(scan('red_plaster_weathered'),seed+5,.35,(170,620))
    l=even(P[...,:3]@LUM,80,.9);l/=l.mean()
    w=even(W[...,:3]@LUM,80,.9);w/=w.mean()
    v=np.clip(l,.92,1.07)**.95*np.clip(w,.8,1.25)**(.17*dirt)
    v*=1+.026*dirt*noise(seed+10,3,40,1.3)                       # soft clouds
    st=noise(seed+11,8,300,1.1,ax=1,ay=9)                         # rain streaks: long downwards
    v*=1-.05*dirt*step(.3,2.2,st)*step(-.4,1.4,noise(seed+12,2,9,1.0))
    f=noise(seed+13,3,60,1.7);rep=step(1.18,1.23,f)                # repairs: smoother, a little lighter
    v*=1+rep*.06
    edge=np.clip(rep*(1-rep)*4,0,1);v*=1-.05*edge
    c=crackmap(seed+20,24,5.)*step(.35,.9,noise(seed+21,2,20,1.2))*(1-rep)
    v*=1-.33*c
    ch=noise(seed+30,18,400,1.35);chip=step(2.75,2.95,ch)         # few chips
    v*=1-.20*chip
    q=P[...,3:5]*1.0+W[...,3:5]*.45
    h=-c*.8-chip*1.6+rep*.5+.35*noise(seed+31,6,60,1.5)
    gx,gy=grad(blur(h,1.2),.55)
    q=q*(1-.45*rep[...,None])+np.stack([gx,gy],-1)
    rough=.86+.25*(P[...,5]-P[...,5].mean())+.06*chip-.02*rep
    ao=P[...,6]*(1-.35*c)*(1-.2*chip)
    v=v/v.mean();v=np.where(v>1,1+.085*np.tanh((v-1)/.085),v)                # no bright spot to count the repeats by
    dirtc=np.array([.985,1.,1.03])                               # darker is a trace warmer
    rgb=v[...,None]*np.power(np.clip(v,.3,1.6)[...,None],(1-1/dirtc)*2.5)
    return rgb,q,rough,ao
def save(rgb,q,rough,ao,meta):
    d=OUT/ROLE;d.mkdir(parents=True,exist_ok=True)
    b=lambda a:np.round(np.clip(a,0,1)*255).astype(np.uint8)
    print('mean',rgb.reshape(-1,3).mean(0),'clip%',(rgb>1).mean()*100,'rel.dev',(rgb@LUM).std()/(rgb@LUM).mean())
    Image.fromarray(b(srgb(rgb))).save(d/'albedo.png')
    n=np.dstack([q,np.ones((N,N))]);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    Image.fromarray(b(n*.5+.5)).save(d/'normal.png');Image.fromarray(b(rough)).save(d/'rough.png');Image.fromarray(b(ao)).save(d/'ao.png')
    meta.update(licence='CC0-1.0',sizeM=4.0);(d/'meta.json').write_text(json.dumps(meta,indent=1,ensure_ascii=False),encoding='utf8')
if ROLE=='plaster_worn':
    rgb,q,r,a=plaster(100);rgb*=.60/(rgb@LUM).mean()
    save(rgb,q,r,a,dict(source='ph:painted_plaster_wall + ph:red_plaster_weathered',page='https://polyhaven.com/a/painted_plaster_wall https://polyhaven.com/a/red_plaster_weathered',author=sys.argv[4],
     changed='Two scans turned neutral and joined through tiling masks into a 4 m tile, wide blotches evened, soft clouds, rain streaks, hairline cracks, repairs and a few chips drawn by code.'))
else:
    rgb,q,r,a=plaster(300,1.35);rgb*=.60/(rgb@LUM).mean()
    s=scan('castle_wall_slates')
    yy,xx=np.mgrid[:H,:H]/H
    box=lambda x0,x1,y0,y1,e=.012:step(0,e,np.minimum(np.minimum(xx-x0,x1-xx),np.minimum(yy-y0,y1-yy)))[...,None]
    for bx,sh in (((.10,.25,.41,.56),(0,-420)),((-.1,.09,.18,.28),(0,-300))):  # one cream and one orange stone out
        m=box(*bx);s=s*(1-m)+np.roll(s,sh,(0,1))*m
    A=np.tile(s,(2,2,1));f=s[:,::-1].copy();f[...,3]*=-1
    B=np.tile(np.roll(f,(390,350),(0,1)),(2,2,1));m=step(-.05,.05,noise(7,2,30,1.5))[...,None];S=A*(1-m)+B*m
    l=S[...,:3]@LUM;hue=S[...,:3]/np.maximum(l,.02)[...,None];hue/=hue.reshape(-1,3).mean(0)
    l=even(l,150,.8);l=np.clip(l/l.mean(),.12,2.6)**.62;l/=l.mean()
    warm=np.array([1.075,.99,.86])
    stone=.48*l[...,None]*hue**.42*warm
    hs=S[...,7]-blur(S[...,7],40);hs/=hs.std()
    lime=.52*np.array([1.045,1.,.90])*rgb/.60
    smear=step(-.25,.45,noise(41,3,120,1.25)*.75-hs*.85-.15)       # old mortar left in and over the joints
    stone=stone*(1-smear[...,None]*.88)+lime*smear[...,None]*.88
    sq=S[...,3:5]*(1-.65*smear[...,None])+q*.5*smear[...,None]
    F=noise(int(sys.argv[5]) if len(sys.argv)>5 else 52,2.3,500,1.95)-.10*hs           # where the coats still hold
    F=F+.045*noise(53,12,500,1.2)
    base=step(-.42,-.36,F)                                         # rough first coat
    top=step(.02,.05,F)                                            # painted lime coat
    under=.55*np.array([1.025,1.,.93])*rgb/.60*(1+.05*noise(54,40,700,.6))[...,None]
    c=stone*(1-base[...,None])+under*base[...,None];c=c*(1-top[...,None])+rgb*top[...,None]
    height=blur(base,1.6)*1.0+blur(top,1.6)*1.1
    near=np.clip(blur(top,9)+blur(base,9)*.8-top-.8*base,0,1.2)     # dirt and shade at the foot of an edge
    c*=(1-.34*near)[...,None]
    rim=np.clip(top-blur(top,7),0,1);c*=(1+.10*rim)[...,None]
    gx,gy=grad(height,1.5)
    qq=sq*(1-base[...,None])+q*1.3*base[...,None]+np.stack([gx,gy],-1)
    rr=(.93*(1-base)+.92*base)*(1-top)+r*top
    ao=(S[...,6]*(1-.5*smear)+.5*smear)*(1-base)+a*base;ao*=1-.4*near
    print('stone',(1-base).mean(),'coat',(base*(1-top)).mean(),'top',top.mean())
    save(c,qq,rr,ao,dict(source='ph:castle_wall_slates + ph:painted_plaster_wall + ph:red_plaster_weathered',page='https://polyhaven.com/a/castle_wall_slates https://polyhaven.com/a/painted_plaster_wall https://polyhaven.com/a/red_plaster_weathered',author=sys.argv[4],
     changed='Slab masonry (paler, scaled to 2 m, two striking stones replaced, lime smeared in the joints) shown through a tiling mask under neutral plaster in two coats with drawn broken edges, cracks and stains.'))
