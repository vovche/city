# rock.py <scans dir> <src out dir> role
import sys,os,json,numpy as np
from PIL import Image
IN,OUT,ROLE=sys.argv[1:4];N=2048;L=np.array([.2126,.7152,.0722])
def rd(i,k,ch):
    im=Image.open(f'{IN}/{i}_2k/{k}.png')
    if im.mode.startswith('I'):
        a=np.asarray(im,np.float32)/65535;a=np.repeat(a[...,None],ch,2)
    else:a=(np.asarray(im.convert('RGB' if ch==3 else 'L'),np.float32)/255).reshape(im.height,im.width,ch)
    return a
def load(i):
    # layers: linear rgb 3, normal 3 (-1..1), rough, ao, height
    a=rd(i,'albedo',3)**2.2;n=rd(i,'normal',3)*2-1
    h=rd(i,'disp',1);h=(h-np.percentile(h,2))/(np.percentile(h,98)-np.percentile(h,2)+1e-6)
    return np.concatenate([a,n,rd(i,'rough',1),rd(i,'ao',1),h],2).astype(np.float32)
def rot90(m):
    m=np.rot90(m,1).copy();x,y=m[...,3].copy(),m[...,4].copy();m[...,3],m[...,4]=-y,x;return m
def half(m):return m.reshape(m.shape[0]//2,2,m.shape[1]//2,2,-1).mean((1,3))
def noise(rng,fx,fy,p=1.0,n=N):
    # tiling noise, band around fx, fy waves per tile; mean 0, sd 1
    s=np.fft.rfft2(rng.standard_normal((n,n)));kx=np.fft.rfftfreq(n)*n;ky=np.fft.fftfreq(n)*n
    r2=(kx[None]/fx)**2+(ky[:,None]/fy)**2;s*=np.exp(-r2/2)*(r2>0) if p==1 else (r2>.05)/(1+r2)**p
    v=np.fft.irfft2(s,(n,n));return ((v-v.mean())/v.std()).astype(np.float32)
def path(cost,step=2):
    # cheapest closed path left to right through cost[h,w]; returns y per column
    h,w=cost.shape;c=np.concatenate([cost,cost],1);D=c[:,0].copy();B=np.zeros((h,2*w),np.int32)
    for x in range(1,2*w):
        best=D.copy();b=np.arange(h)
        for d in range(-step,step+1):
            if d==0:continue
            s=np.full(h,1e9);s[max(0,-d):h-max(0,d)]=D[max(0,d):h+min(0,d)];s=s+.04*abs(d)
            m=s<best;best[m]=s[m];b[m]=(np.arange(h)+d)[m]
        B[:,x]=b;D=best+c[:,x]
    y=np.zeros(2*w,int);y[-1]=D.argmin()
    for x in range(2*w-1,0,-1):y[x-1]=B[y[x],x]
    p=y[w//2:w//2+w].astype(float);gap=p[-1]-p[0]  # close the loop: spread the leftover
    p-=np.linspace(0,1,w)*gap;return np.roll(p,w//2)
def sm(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def norm(m):m[...,3:6]/=np.linalg.norm(m[...,3:6],axis=2,keepdims=True)+1e-6;return m
def sample(m,y,x):
    # bilinear, wrapping; y,x arrays
    H,Wd=m.shape[:2];y0=np.floor(y).astype(int);x0=np.floor(x).astype(int);fy=(y-y0)[...,None].astype(np.float32);fx=(x-x0)[...,None].astype(np.float32)
    g=lambda a,b:m[a%H,b%Wd]
    return (g(y0,x0)*(1-fx)+g(y0,x0+1)*fx)*(1-fy)+(g(y0+1,x0)*(1-fx)+g(y0+1,x0+1)*fx)*fy
def lowmatch(m,k):
    # takes away most of the light and dark wider than 1/k of the tile
    l=m[...,:3]@L;s=np.fft.rfft2(l);n=l.shape[0];f2=(np.fft.fftfreq(n)*n)[:,None]**2+(np.fft.rfftfreq(n)*n)[None]**2
    w=np.fft.irfft2(s*np.exp(-f2/2/k**2),l.shape);m[...,:3]*=((l.mean()/np.maximum(w,.02))**.7)[...,None];return m

def rock():
    rng=np.random.default_rng(7);S={}
    for i in ('Rock023','Rock022','marble_cliff_04'):
        m=load(i);m=rot90(m) if i[0]=='m' else m
        m=lowmatch(m,2 if i[0]=='R' else 5);m[...,3:5]*=1 if i[0]=='R' else .6;l=(m[...,:3]@L);r=m[...,:3]/l[...,None];r/=r.mean((0,1))
        l=l/l.mean();sd=np.log(l+.02).std();l=np.exp(np.log(l+.02)*min(1.6,.42/sd));l/=l.mean()
        m[...,:3]=(l[...,None]*(1+(r-1)*(.8 if i[0]=='R' else .22)))*.33
        S[i]=m
    A,B,C='Rock023','Rock022','marble_cliff_04'
    # beds from the top: scan, first row in the scan, shift, height
    beds=[(A,60,0,560),(B,850,300,430),(A,1390,1130,380),(C,640,700,300),(B,300,1500,378)]
    ov=90;out=None;assert sum(b[3] for b in beds)==N
    full=[]  # each bed painted on the whole tile, with room around it
    y=0;tops=[]
    for i,sy,sx,h in beds:
        yy=(np.arange(N)-y+sy)%N;full.append(np.roll(S[i][yy],sx,1));tops.append(y);y+=h
    acc=np.zeros((N,N,9),np.float32);wsum=np.zeros((N,N,1),np.float32);ps=[]
    lum=[f[...,:3]@L for f in full]
    for k in range(len(beds)):
        rows=(tops[k]+np.arange(-ov,ov))%N;c=lum[k-1][rows]+lum[k][rows]
        c=c+.25*(np.abs(np.arange(-ov,ov))/ov)[:,None]**4
        ps.append(tops[k]-ov+path(c))
    Y=np.arange(N)[:,None];F=3.
    for k,b in enumerate(beds):
        t=ps[k][None];e=ps[(k+1)%len(beds)][None]+(N if k==len(beds)-1 else 0);w=0
        for o in (-N,0,N):w=w+np.clip((Y+o-t)/F+.5,0,1)*np.clip((e-Y-o)/F+.5,0,1)
        w=w[...,None].astype(np.float32);acc+=full[k]*w;wsum+=w
    m=norm(acc/wsum)
    # shadow of the bedding: a thin dark line along the joins, broken
    line=np.zeros((N,N),np.float32);gap=noise(rng,9,9)
    for p in ps:
        d=(Y-p[None]+N/2)%N-N/2;line=np.maximum(line,np.exp(-(d/5.)**2)+.45*np.exp(-np.maximum(d,0)/22.)*(d>0))
    line*=sm(-.2,1.3,gap)
    a=m[...,:3]
    a*=(1-.6*line)[...,None]
    a*=(m[...,7:8]*.75+.25)                      # pores and cracks
    ny=m[...,4]/np.maximum(m[...,5],.2);a*=np.clip(1+.32*ny,.45,1.35)[...,None]   # undersides of ledges
    # weather: dark grey crust with runs down, ochre breaks, pale fresh faces
    crust=.75*noise(rng,5,3.5)+.55*noise(rng,26,5)+.45*noise(rng,60,60)+1.1*(.5-m[...,8])-.5*(np.log((a@L)+.02)-np.log((a@L)+.02).mean())
    c=sm(.0,1.7,crust)[...,None];a[:]=a*(1-c)+a*np.array([.50,.485,.46])*c
    och=sm(.5,1.7,.8*noise(rng,6,8)+.5*noise(rng,40,40))[...,None];a*=1+och*np.array([.13,-.02,-.22])
    pale=sm(.7,1.6,.8*noise(rng,8,7)+.4*noise(rng,50,50))[...,None]*(1-c);a*=1+pale*.22
    # no line may run dark across the whole tile: rows come closer to the mean
    k=np.exp(-(np.fft.rfftfreq(N)*N/170)**2/2);rm=lambda v:np.fft.irfft(np.fft.rfft(v)*k,N)
    q=rm((a@L).mean(1));a*=((q.mean()/q)**.75)[:,None,None]
    sl=m[...,4]/np.maximum(m[...,5],.15);sl=np.clip(sl-.6*rm(sl.mean(1))[:,None],-2.5,2.5);sx=np.clip(m[...,3]/np.maximum(m[...,5],.15),-2.5,2.5)
    m[...,3],m[...,4],m[...,5]=sx,sl,1;norm(m)
    m[...,6]=np.clip(m[...,6]+.05*c[...,0],0,1);m[...,7]*=1-.5*line
    return m

def setts():
    rng=np.random.default_rng(4);src=load('cobblestone_floor_03');H=N
    l=src[...,:3]@L;hh=src[...,8]
    # joints between the courses: closed cheapest paths, dark and low
    prof=np.convolve(np.r_[*[hh.mean(1)+l.mean(1)]*3],np.ones(41)/41,'same')[N:2*N]
    mins=[y for y in range(N) if prof[y]==min(prof[(y+d)%N] for d in range(-90,91))];hs=hh-np.stack([np.convolve(np.r_[h_,h_,h_],np.ones(121)/121,'same')[N:2*N] for h_ in hh.T],1);ls=np.log(l+.01);print('hs',np.percentile(hs,[2,10,20,30,50,90]));src[...,8]=hs;print('courses',len(mins),mins)
    P=[]
    for y in mins:
        r=(y+np.arange(-75,75))%N;P.append(y-75+path((hh[r]+2*l[r])))
    n=len(P);h1=N//2  # result: every scan twice across and twice down, at half the scale
    order=[];last=None
    for _ in range(2):
        while True:
            o=list(rng.permutation(n))
            if last is None or (o[0]!=last and o[-1]!=order[0]):break
        order+=o;last=o[-1]
    heights=np.array([(P[(k+1)%n]-P[k]+(N if k==n-1 else 0)).mean() for k in order]);bounds=np.r_[0,np.cumsum(heights)]*(N/heights.sum())
    out=np.zeros((N,N,9),np.float32);X=np.arange(N)
    wob=[]
    for _ in order:
        f=rng.normal(size=6)/np.arange(1,7);g=rng.uniform(0,6.28,6)
        wob.append(sum(f[j]*np.sin((j+1)*X/N*6.2832+g[j]) for j in range(6))*5)
    Y=np.arange(N)[:,None]*np.ones((1,N))
    for j,k in enumerate(order):
        t=(bounds[j]+wob[j])[None];e=(bounds[j+1]+wob[(j+1)%len(order)])[None];sh=int(rng.integers(0,N))
        for o in (-N,0,N):
            v=(Y+o-t)/(e-t);sel=(v>=0)&(v<1)
            if not sel.any():continue
            yy,xx=np.nonzero(sel);u=v[sel];sx=(xx*2+sh)%N
            p0=P[k][sx];p1=P[(k+1)%n][sx]+(N if k==n-1 else 0)
            sy=p0+u*(p1-p0);q=0
            for dy in (-.5,.5):
                for dx in (-.5,.5):q=q+sample(src,sy+dy,sx+dx)
            out[yy,xx]=q/4
    m=norm(out);a=m[...,:3]
    stone=sm(-.13,-.01,m[...,8]);l2=(a@L)[...,None];a[:]=a*(1-.75*stone[...,None])+l2*np.array([.98,1.0,1.03])*.75*stone[...,None]
    # tone per stone neighbourhood so that the second use of a course differs
    t=np.exp(.10*noise(rng,14,14)+.05*noise(rng,5,5));a*=t[...,None]
    g=sm(.4,1.5,noise(rng,7,7)*.7+noise(rng,40,40)*.6)*(1-stone);a*=1+g[...,None]*np.array([-.22,.08,-.45])   # a little grass
    d=(1-stone)*(1-g);a*=1+d[...,None]*np.array([.22,.14,.0])                                                  # dirt
    a*=m[...,7:8]*.5+.5
    return m

def field():
    rng=np.random.default_rng(11);s=load('grassy_cobblestone')
    col=s[...,:3];l=col@L
    # moss joints of the scan: green over red
    g=col[...,1]/np.maximum(np.maximum(col[...,0],col[...,2]*1.35),1e-3)
    import PIL.ImageFilter as IF
    def blur(v,r):
        k=np.exp(-((np.fft.fftfreq(N)*N)[:,None]**2+(np.fft.rfftfreq(N)*N)[None]**2)*2*(np.pi*r/N)**2);return np.fft.irfft2(np.fft.rfft2(v)*k,v.shape).astype(np.float32)
    print('g/r pct',np.percentile(g,[5,25,50,75,95]))
    joint=sm(.715,.83,blur(g,5));print('joint',joint.mean())
    depth=blur(1-joint,16)          # 1 in the middle of a stone, falls to the rim
    # stones become pale grey limestone, each with its own tone
    st=l/np.maximum(blur(l,60),.01);tone=blur(l,24)/l.mean()
    r=col/l[...,None];r=r/r[joint<.1].mean(0)
    s[...,:3]=(st**1.15*np.clip(tone,.7,1.4)**.6)[...,None]*(1+(r-1)*.35)*np.array([.335,.32,.275])
    s=np.concatenate([s,joint[...,None],depth[...,None]],2)
    s=half(s);big=np.tile(s,(2,2,1))
    # second use differs: a shift of half a tile for the lower pair would cut stones, so the ground hides them instead
    e=half(load('grass_path_2'));w=half(load('forrest_ground_01'))
    e=np.tile(e,(2,2,1));w=np.tile(w,(2,2,1))
    el=e[...,:3]@L;e[...,:3]=e[...,:3]/el.mean()*.20
    # grass of the scan: greener and darker
    wl=w[...,:3]@L;w[...,:3]=w[...,:3]/wl.mean()*.115;w[...,:3]*=np.array([.92,1.06,.62])
    grass=sm(-.1,.7,.8*noise(rng,6,6)+.55*noise(rng,30,30)+.35*noise(rng,120,120))[...,None]
    ground=e*(1-grass)+w*grass
    level=.72+.30*noise(rng,5,5)+.12*noise(rng,22,22)+.07*noise(rng,90,90)   # how deep the stones are trodden in
    sink=sm(-.09,.09,level-big[...,10]*1.0-.10*(big[...,8]-.5))
    sink=np.maximum(sink,big[...,9]*.97)[...,None]
    m=big[...,:9]*(1-sink)+ground*sink
    # earth dust on the stones, a dark rim where they enter the ground
    a=m[...,:3];tone=np.exp(.13*noise(rng,9,9));a*=(1+(tone-1)[...,None]*(1-sink))
    rim=np.exp(-((sink-.5)/.28)**2);a*=1-.30*rim
    a*=.5+.5*m[...,7:8]
    # a rim in the relief too
    d=blur(1-sink[...,0],2.2)*5.;m[...,3]-=(np.roll(d,-1,1)-np.roll(d,1,1))/2;m[...,4]+=(np.roll(d,-1,0)-np.roll(d,1,0))/2
    return norm(m)

META=dict(
 limestone_rock=(rock,8.0,'acg:Rock023 + acg:Rock022 + ph:marble_cliff_04','https://ambientcg.com/a/Rock023 https://ambientcg.com/a/Rock022 https://polyhaven.com/a/marble_cliff_04','Lennart Demes (ambientCG), Amal Kumar','Five level beds of three CC0 scans joined along their dark cracks, tones matched, then a drawn weather crust, ochre breaks, bedding shadows and shade under ledges.'),
 cobble_setts=(setts,3.0,'ph:cobblestone_floor_03','https://polyhaven.com/a/cobblestone_floor_03','Rob Tuytel','Courses of the scan cut along the joints and laid in a new order with new shifts, twice across and down, so 16 courses repeat instead of 8; dirt and a little grass tinted into the joints.'),
 cobble_field=(field,3.6,'ph:grassy_cobblestone + ph:grass_path_2 + ph:forrest_ground_01','https://polyhaven.com/a/grassy_cobblestone https://polyhaven.com/a/grass_path_2 https://polyhaven.com/a/forrest_ground_01','Dario Barresi, Charlotte Baglioni, Rob Tuytel','Red stones turned to pale limestone and sunk to varying depth into earth and grass of two other CC0 scans through a tiling mask.'))
f,size,src,page,au,ch=META[ROLE]
m=f();d=f'{OUT}/{ROLE}';os.makedirs(d,exist_ok=True)
def sv(v,n):Image.fromarray(np.round(np.clip(v,0,1)*255).astype(np.uint8)).save(f'{d}/{n}.png')
sv(np.clip(m[...,:3],0,1)**(1/2.2),'albedo');sv(m[...,3:6]*.5+.5,'normal');sv(m[...,6],'rough');sv(m[...,7],'ao')
json.dump(dict(sizeM=size,source=src,page=page,author=au,licence='CC0-1.0',changed=ch),open(d+'/meta.json','w',encoding='utf8'),indent=1,ensure_ascii=False)
print(ROLE,m[...,:3].reshape(-1,3).mean(0),au)
