# roofdoor.py <dl dir> <src dir> role...   makes albedo/normal/rough/ao + meta.json from CC0 scans
import sys,os,json
import numpy as np
from PIL import Image
D,OUT=sys.argv[1:3]; N=2048
def load(i,k,ext='png'):
    im=Image.open(f'{D}/{i}/{k}_2k.{ext}'); v=np.asarray(im,np.float32)/(65535 if im.mode.startswith('I') else 255)
    if k in('Diffuse','nor_gl'): return v[...,:3]
    return v if v.ndim==2 else v[...,0]
lin=lambda v:np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4).astype(np.float32)
def srgb(l): l=np.clip(l,0,1); return np.where(l<=.0031308,l*12.92,1.055*l**(1/2.4)-.055)
LUM=np.array([.2126,.7152,.0722],np.float32); lum=lambda l:l@LUM
def blur(a,sy,sx=None):
    sx=sy if sx is None else sx; h,w=a.shape[:2]
    f=np.exp(-2*np.pi**2*((np.fft.fftfreq(h)[:,None]*sy)**2+(np.fft.rfftfreq(w)[None]*sx)**2))
    if a.ndim==3: f=f[...,None]
    return np.fft.irfft2(np.fft.rfft2(a,axes=(0,1))*f,(h,w),axes=(0,1)).astype(np.float32)
def noise(rng,sy,sx,shape=(N,N)):
    a=blur(rng.standard_normal(shape).astype(np.float32),sy,sx); return a/a.std()
def slopes(n): z=np.maximum(n[...,2]*2-1,.12); return -(n[...,0]*2-1)/z,-(n[...,1]*2-1)/z   # dh/dx, dh/dup
def grad(h): return (np.roll(h,-1,1)-np.roll(h,1,1))/2,(np.roll(h,1,0)-np.roll(h,-1,0))/2   # h in pixels
def normal(sx,sy):
    z=1/np.sqrt(1+sx*sx+sy*sy); return np.stack([-sx*z,-sy*z,z],-1)*.5+.5
step=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def save(role,alb,n,r,ao,meta):
    p=f'{OUT}/{role}'; os.makedirs(p,exist_ok=True)
    for k,v in dict(albedo=srgb(alb),normal=n,rough=r,ao=ao).items():
        Image.fromarray((np.clip(v,0,1)*255+.5).astype(np.uint8)).save(f'{p}/{k}.png')
    json.dump(dict(meta,licence='CC0-1.0'),open(p+'/meta.json','w',encoding='utf8'),indent=1,ensure_ascii=False)
    m=alb.reshape(-1,3).mean(0); print(role,'mean lin',m.round(3),'rough',r.mean().round(2),'ao',ao.mean().round(2),'slope std',np.std(n[...,0]).round(3))
PH='https://polyhaven.com/a/'

def clay():
    i='clay_roof_tiles_03'; a=lin(load(i,'Diffuse','jpg')); n=load(i,'nor_gl'); ao=load(i,'AO'); r=load(i,'Rough'); h=load(i,'Displacement'); rng=np.random.default_rng(5)
    print('ao',ao.min(),ao.mean(),'h',h.min(),h.max())
    # shade under the row edges and in the joints, taken from the height
    cav=np.clip((blur(h,10)-h)/(h.std()*1.6),0,1); shade=1-.55*cav
    # lichen: grey-ochre crusts, more towards the lower edge and in rough places
    m=noise(rng,26,22)*.55+noise(rng,6,6)*.5+noise(rng,1.8,1.8)*.55
    li=step(1.1,2.1,m)*.55
    soot=1-.16*step(.2,1.8,noise(rng,60,26))
    c=np.array([.36,.33,.23],np.float32)*(.8+.2*noise(rng,1.5,1.5)[...,None]*.6)
    a=(a*soot[...,None]*(1-li[...,None])+c*li[...,None])*shade[...,None]
    save('roof_clay_tile',a,n,np.clip(r+.05*li,0,1),np.clip(ao*(1-.35*cav),0,1),dict(sizeM=2.6,source='ph:'+i,page=PH+i,author='Amal Kumar',
      changed='Joint and eave shade baked from the height map, faint soot and grey-ochre lichen spots added by code.'))

def shingle():
    i='roof_slates_02'; a=lin(load(i,'Diffuse','jpg')); n0=load(i,'nor_gl'); ao=load(i,'AO'); r=load(i,'Rough'); h=load(i,'Displacement')
    # the published normal map is turned by 90 degrees against its own colour and height: turn it back
    g=grad(blur(h,1)); cc=lambda p,q:np.corrcoef(p[::3,::3].ravel(),q[::3,::3].ravel())[0,1].round(2)
    n=np.stack([1-n0[...,1],n0[...,0],n0[...,2]],-1)
    print('normal vs height before',cc(n0[...,0],-g[0]),cc(n0[...,1],-g[1]),'after',cc(n[...,0],-g[0]),cc(n[...,1],-g[1]))
    allm=np.concatenate([a,n,ao[...,None],r[...,None],h[...,None]],-1)
    # the scan's own top/bottom seam is smeared: lay other rows over it along a cheapest cut
    B=np.roll(allm,1024,0); up,dn=1024-66,1024+102; H=dn-up; w=26
    key=np.concatenate([srgb(B[...,:3])@LUM[:,None],B[...,6:7]*.7],-1)
    best=None
    for y in range(60,N-60-H,6):
        if y<dn+60 and y+H>up-60: continue
        for x in range(320,1760,48):
            e=0
            for t,s in((up,y),(dn,y+H)):
                e+=np.abs(key[t-w:t+w:3,::8]-np.roll(key[s-w:s+w:3],x,1)[:,::8]).mean()
            if best is None or e<best[0]: best=(e,y,x)
    e,y,x=best; print('patch',best); src=np.roll(B[y-w:y+H+w],x,1); ks=np.roll(key[y-w:y+H+w],x,1); kt=key[up-w:dn+w]
    d=np.abs(ks-kt).sum(-1)
    def cut(c):   # path over x with y in the band
        c=blur(c,1,2); m,L=c.shape; T=c.copy(); P=np.zeros((m,L),int)
        for q in range(1,L):
            o=np.stack([np.r_[[9e9]*max(k,0),T[max(-k,0):m-max(k,0),q-1],[9e9]*max(-k,0)] for k in range(-3,4)])
            P[:,q]=o.argmin(0)-3; T[:,q]+=o.min(0)
        s=T[:,-1].argmin(); path=np.zeros(L,int)
        for q in range(L-1,-1,-1): path[q]=s; s=s-P[s,q]
        return path
    c1=cut(d[:2*w]); c2=cut(d[H:H+2*w])+H; yy=np.arange(H+2*w)[:,None]
    mask=(np.clip((yy-c1)/3+.5,0,1)*np.clip((c2-yy)/3+.5,0,1))[...,None].astype(np.float32)
    B[up-w:dn+w]=B[up-w:dn+w]*(1-mask)+src*mask; allm=B
    a,n,ao,r,h=allm[...,:3],allm[...,3:6],allm[...,6],allm[...,7],allm[...,8]
    # freshly replaced pale pieces are pulled to the grey of their neighbours
    L=blur(lum(a),5,3); cap=np.percentile(L,72); a=a*(np.minimum(1,cap/L)**.8)[...,None]
    ho=np.max([np.roll(h,k,0)*1. for k in range(4,23,3)],0)-h; cast=blur(step(.03,.16,ho),2.5,1.5); a=a*(1-.5*cast)[...,None]
    a=a*(.18+.82*np.clip(ao*1.12,0,1)**1.2)[...,None]
    save('wood_shingle',a,n,r,ao,dict(sizeM=4.0,source='ph:'+i,page=PH+i,author='Rob Tuytel',
      changed='Normal map turned back by 90 degrees, smeared seam covered with other rows of the same scan, fresh pale pieces toned down, joint shade baked in, scale set so that a row shows about 17 cm.'))

def tin():
    i,j='green_metal_rust','rusty_metal_sheet'; rng=np.random.default_rng(11); mm=2400/N
    g=lin(load(i,'Diffuse','jpg')); ng=slopes(load(i,'nor_gl')); u=lin(load(j,'Diffuse','jpg')); nu=slopes(load(j,'nor_gl')); ru=load(j,'Rough')
    gl=lum(g); gl=gl/blur(gl,120); ul=lum(u); ul=ul/ul.mean()
    warm=(u[...,0]-u[...,2])/(u.sum(-1)); warm=(warm-warm.mean())/warm.std()     # where the scan is rusty
    y,x=np.mgrid[0:N,0:N].astype(np.float32); W=N//4
    X=((x+W/2)%W)-W/2; k=(((x+W/2)//W)%4).astype(int)     # distance to a seam; nearest seam
    s=(x//W).astype(int)                                      # sheet
    wob=noise(rng,160,900)*1.2; X=X+wob
    joint=np.array([330,1390,820,1830]); dy=((y-joint[s]+N/2)%N)-N/2
    tone=np.array([1.05,.93,1.0,1.03],np.float32)[s]*(1+.075*np.tanh(dy/2)*np.exp(-np.abs(dy)/330)*np.array([1,-1,.6,-.8],np.float32)[s])
    G=np.empty_like(gl); U=np.empty_like(gl); K=np.empty_like(gl); R_=np.empty_like(gl); S0=[np.empty_like(gl),np.empty_like(gl)]; Uc=np.empty_like(u)
    for q in range(4):      # each sheet is another cut of the scans
        z=slice(q*W,q*W+W); f=lambda m,a,b:np.roll(m,(a,b),(0,1))[:,z]; o=(q*611+90,q*777); o2=(q*611+90,q*W-int([.47,.73,.60,.36][q]*N))
        G[:,z]=f(gl,*o2);U[:,z]=f(ul,*o);K[:,z]=f(warm,*o);R_[:,z]=f(ru,*o);Uc[:,z]=f(u,*o)
        for t in(0,1): S0[t][:,z]=f(ng[t],*o2)*.8+f(nu[t],*o)*.35
    streak=noise(rng,170,3.5)*.6+noise(rng,60,1.8)*.4; fade=noise(rng,220,18)
    # rust begins at the seams and cross folds and runs down
    d=np.abs(X); near=np.exp(-np.maximum(d-10,0)/24.); below=np.where(dy>0,np.exp(-dy/230.),0)*step(0,3,dy); fold=np.exp(-np.abs(dy)/7.)
    patch=noise(rng,110,40)
    z=.42*np.clip(K,-2,1.3)+.55*streak+1.75*near*(.65+.35*patch+.35*streak)+1.5*below*(.5+.9*streak)+1.1*fold+.25*patch-1.7
    rust=step(0,1.5,z)
    paint=np.array([.30,.30,.295],np.float32)*(tone*(1+.10*fade+.07*streak)*np.clip(G,.4,1.5)**.9*np.clip(U,.6,1.4)**.45)[...,None]
    rc=np.array([.235,.115,.05],np.float32)*(np.clip(U,.45,1.5)**1.4*(1-.16*streak))[...,None]
    a=paint*(1-rust[...,None]*.82)+rc*(rust[...,None]*.82)
    # standing seam: folded rib about 9 mm thick and 25 mm high with a small foot; cross fold flat, 3 mm
    e=lambda b,t:step(0,1,(b-d)/t+.5)
    h=(e(11,9)*13+e(17,6)*2)*1.0
    lap=np.where(np.abs(dy)<9,1,0).astype(np.float32); lap=blur(lap,1.2,.6)*2.6
    dent=noise(rng,150,60)*1.1+noise(rng,40,30)*.22      # oil-canning of thin sheet
    h=h+lap*(1-e(17,6))+dent*(1-e(20,14))
    gx,gy=grad(h); gx+=S0[0]*.6; gy+=S0[1]*.6
    foot=np.exp(-((d-15)/5.)**2); under=np.exp(-((dy-12)/5.)**2)*step(12,24,d)
    a=a*(1-.52*foot-.38*under)[...,None]*(1+.22*e(8,4))[...,None]
    ao=np.clip(1-.5*np.exp(-((d-16)/9.)**2)-.3*under,0,1)
    r=np.clip(.50+.10*(R_-R_.mean())/R_.std()*.4+.34*rust+.04*fade,0,1)
    save('roof_tin',a,normal(gx,gy),r,ao,dict(sizeM=2.4,source='ph:'+i+' + ph:'+j,page=PH+i+' , '+PH+j,author='Rob Tuytel; Amal Kumar',
      changed='Two CC0 painted-steel scans blended sheet by sheet to a neutral grey paint; standing seams every 0.6 m, cross folds, dents, fading and rust streaks drawn by code.'))

def door():
    i='brown_planks_03'; rng=np.random.default_rng(3); mm=1200/N
    A=lin(load(i,'Diffuse','jpg')); nn=slopes(load(i,'nor_gl')); rr=load(i,'Rough'); hh=load(i,'Displacement'); aa=load(i,'AO')
    col=lum(A).mean(0); dark=col<blur(np.tile(col,(8,1)),1,60)[0]*.62
    gaps=[];
    for q in np.flatnonzero(dark):
        if not gaps or q-gaps[-1][-1]>40: gaps.append([q])
        else: gaps[-1].append(q)
    c=[int(np.mean(v)) for v in gaps]; print('gaps',c)
    boards=[(p+17,q-17) for p,q in zip(c,c[1:]) if q-p>150]; print(len(boards),'boards')
    # keep the grain, drop the grey silvering: each board its own tone
    w=[352,318,372,330,350,326]; w[-1]=N-sum(w[:-1]); tone=[1.0,.84,1.1,.92,1.05,.88]
    a=np.zeros((N,N,3),np.float32); sx=np.zeros((N,N),np.float32); sy=sx.copy(); r=sx.copy(); h=sx.copy(); d=sx.copy(); x0=0
    order=[0,3,5,1,6,4]
    for q in range(6):
        b=boards[order[q]%len(boards)]; m=w[q]; xi=np.linspace(b[0],b[1]-1.01,m); f=(xi%1).astype(np.float32); k=xi.astype(int); sh=[0,700,1400,300,1100,1750][q]
        def cutb(M):
            M=np.roll(M,sh,0); ff=f[:,None] if M.ndim==3 else f; return M[:,k]*(1-ff)+M[:,k+1]*ff
        z=slice(x0,x0+m); p=cutb(A); a[:,z]=p/lum(p).mean()*tone[q]
        sx[:,z]=cutb(nn[0])*.6; sy[:,z]=cutb(nn[1]); r[:,z]=cutb(rr)
        t=np.arange(m); wv=blur(rng.standard_normal((N,1)).astype(np.float32),140,0.0001); wv=wv/wv.std()*1.6
        d[:,z]=np.minimum(t[None]+wv+0.0,m-1-t[None]-np.roll(wv,500,0)); x0+=m
    L=lum(a); v=L/blur(L,60,20); grain=np.clip(v,.3,1.8)**1.15; tint=np.array([1.32,.94,.62],np.float32)
    wide=blur(L,60,20)**.55
    base=.062*wide*grain*(1+.10*noise(rng,300,60)); a=base[...,None]*tint*(a/np.maximum(L,1e-3)[...,None])**.5
    gap=step(9,2.5,d) if False else 1-step(2.5,8,d); h=-(1-step(1,14,d))*9.; ao=1-.8*(1-step(0,13,d))
    a=a*(1-.88*gap)[...,None]; r=np.clip(.70+.12*(1-v)*.8,.5,.95)
    y,x=np.mgrid[0:N,0:N].astype(np.float32)
    # forged iron: two straps 62 mm wide, 6 mm thick, slightly uneven, over the boards
    fy=noise(rng,30,30)*.35+noise(rng,9,9)*.2
    iron=np.zeros((N,N),np.float32); hi=np.zeros((N,N),np.float32); cast=np.zeros((N,N),np.float32); studs=np.zeros((N,N),np.float32)
    for yc in(512,1536):
        e=noise(rng,500,45)[0]*2.; D_=np.abs(y-yc-e*1.0)-53
        m=1-step(-1.5,1.5,D_); iron=np.maximum(iron,m); hi=np.maximum(hi,(1-step(-9,1,D_))*10)
        dd=y-yc-53; cast=np.maximum(cast,np.where(dd>-4,np.exp(-np.maximum(dd,0)/11.),0)); cast=np.maximum(cast,np.where(D_>-3,np.exp(-np.maximum(D_,0)/5.),0)*.6)
    pts=[]; bx=np.cumsum([0]+w)
    for q in range(6):
        cx=(bx[q]+bx[q+1])/2
        for yc in(512,1536): pts.append((cx,yc,25,17))                          # on the straps
        for n_,yc in enumerate((0,256,768,1024,1280,1792)): pts.append((cx+(-1)**n_*w[q]*.24,yc,21,14))  # staggered rows on boards
    rs=np.random.default_rng(8)
    for cx,cy,R,H_ in pts:
        cx+=rs.uniform(-7,7); cy+=rs.uniform(-7,7); R*=rs.uniform(.92,1.08); th=rs.uniform(0,1.5)
        px=((x-cx+N/2)%N)-N/2; py=((y-cy+N/2)%N)-N/2; an=np.arctan2(py,px)
        rad=np.hypot(px,py); fac=R*(1-.055*np.cos(4*(an+th))-.03*np.cos(7*an+th*3)); q=rad/fac      # hammered, nearly round heads
        m=1-step(.93,1.05,q); H1=H_*np.sqrt(np.clip(1-q*q*.96,0,1))*m
        dr=np.hypot(px,(py-R*.28))/fac; cast=np.maximum(cast*(1-m),1.0*(np.exp(-np.maximum(dr-.95,0)*4.5))*(1-m)*.9)
        hi=np.maximum(hi*(1-m)+hi*m,0)+H1; iron=np.maximum(iron,m); studs=np.maximum(studs,m*np.clip(1-q,0,1)**.5)
    # iron colour: worn black with brown rust, rust also bleeds a little down the boards
    ru=step(-.2,1.7,noise(rng,14,14)*.7+noise(rng,4,4)*.6); wear=np.clip(noise(rng,2,3)*.10+noise(rng,18,18)*.10,-.3,.4)
    ic=(np.array([.036,.034,.032],np.float32)*(1-ru[...,None])+np.array([.075,.036,.019],np.float32)*ru[...,None])*(1+wear+1.7*studs)[...,None]
    tail=np.zeros((N,N),np.float32); q=iron.copy()
    sm=np.exp(-np.arange(N)/70.); sm/=sm.sum(); tail=np.fft.irfft(np.fft.rfft(iron,axis=0)*np.fft.rfft(sm)[:,None],N,axis=0).astype(np.float32)
    stain=np.clip(tail*(.55+.35*noise(rng,120,4)),0,.55)*(1-iron)
    a=a*(1-stain[...,None])+a*np.array([1.0,.62,.42],np.float32)*stain[...,None]*.85
    cast=np.clip(cast,0,1)*(1-iron*(1-np.clip(cast,0,1)*0))
    a=a*(1-.62*cast)[...,None]; a=a*(1-iron[...,None])+ic*iron[...,None]
    H=h*(1-iron)+(hi+fy)*np.maximum(iron,step(0,1,hi)); gx,gy=grad(blur(H,.8)); wd=1-iron
    gx=np.clip(gx,-1.6,1.6)+sx*wd; gy=np.clip(gy,-1.6,1.6)+sy*wd
    ao=np.clip(ao*(1-iron)+iron,0,1)*(1-.5*cast)
    r=r*(1-iron)+(.52+.22*ru-.10*studs)*iron
    save('door_oak',a,normal(gx,gy),r,ao,dict(sizeM=1.2,source='ph:'+i,page=PH+i,author='Rob Tuytel',
      changed='Six boards of 18-22 cm cut from the plank scan and darkened to old oak; joints, two forged iron straps, stud rows, their shade and rust stains drawn by code into all maps.'))
for r in sys.argv[3:]: dict(roof_clay_tile=clay,wood_shingle=shingle,roof_tin=tin,door_oak=door)[r]()
