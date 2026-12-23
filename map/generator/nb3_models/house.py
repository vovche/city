"""Typical one-storey house with blue shutters: geometry of the three LODs. Run by build.py in Blender."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scene import arguments, box, export, face, rod  # noqa: E402

palette=dict(silicate='d5cfc2',blue='3f6fb5',joint='2d5082',sill='4880d0',concrete='969286',frame='ecece8',glass='708594',oak='604026',panel='452e1b',brass='e8c428',roof='845044',cap='603932',brick='a76148',zinc='65727a')
# All facades and LODs share one measured floor datum and a common opening head.
FLOOR_M = .55
DOOR_HEIGHT_M = 2.14
WINDOW_HEIGHT_M = 1.20
OPENING_HEAD_M = FLOOR_M + DOOR_HEIGHT_M
SILL_M = OPENING_HEAD_M - WINDOW_HEIGHT_M

def house(lod):
    box('concrete',0,0,.125,10,.85,8)
    for side,L,centres in [(0,10,[6.1,8]),(1,8,[2.4,5.6]),(2,10,[2.8,7.2]),(3,8,[2.4,5.6])]:
        def slab(m,x,z,w,h,t=.04,d=.04):
            a=x+w/2-L/2
            b=(18-L)/2+t-d/2
            X,Y=[(a,-b),(b,a),(-a,b),(-b,-a)][side]
            if m=="joint":
                def pt(q,h):
                    s=q-L/2
                    b=(18-L)/2+t
                    return (*[(s,-b),(b,s),(-s,b),(-b,-s)][side],h)
                face(m,pt(x,z),pt(x+w,z),pt(x+w,z+h),pt(x,z+h))
                return
            box(m,X,Y,z+h/2,w if side%2==0 else d,h,d if side%2==0 else w)
        holes=([(2.82,FLOOR_M,.96,DOOR_HEIGHT_M)] if not side else [])+[(c-.55,SILL_M,1.1,WINDOW_HEIGHT_M) for c in centres]
        end=0
        for x,z,w,h in holes:
            slab('silicate',end,.55,x-end,3,0,.19)
            if z>.55: slab('silicate',x,.55,w,z-.55,0,.19)
            slab('silicate',x,z+h,w,3.55-z-h,0,.19)
            end=x+w
            door=z==FLOOR_M
            border=.08 if door else .12
            for a in [x-border,x+w]: slab('blue',a,z,border,h)
            slab('blue',x-border,z+h,w+2*border,border)
            slab('frame',x,z,w,h,-.09,.055)
            if door:
                slab('oak',2.90,.55,.80,2.06,-.06,.03)
                # Continuous stoop down to the city ground datum; avoid an unsupported slab.
                for i in range(3):
                    z0=i*FLOOR_M/3
                    depth=1.14-.31*i
                    slab('concrete',2.52+i*.03,z0,1.56-i*.06,FLOOR_M/3,depth,depth+.02)
                if not lod:
                    for y in (1.55,2.10): slab('panel',3.02,y,.56,.42,-.045,.015)
                    slab('brass',3.56,1.6,.05,.16,-.01,.05)
            else:
                slab('blue',x-.12,z-.1,w+.24,.1)
                slab('sill',x-.16,z-.13,w+.32,.07,.15,.18)
                slab('glass',x+.06,z+.06,w-.12,h-.12,-.081,.009)
                for a in (x-.44,x+w+.04):
                    slab('blue',a,z,.4,h,.065,.066)
                    if not lod:
                        for i in range(1,5): slab('joint',a,z+.24*i-.012,.4,.024,.071,.006)
                if lod<2:
                    slab('frame',x+.518,z,.064,h,-.05,.031)
                    slab('frame',x,z+.744,w,.05,-.048,.033)
        slab('silicate',end,.55,L-end,3,0,.19)
        for a in (0,L-.54): slab('blue',a,.55,.54,2.55)
        slab('blue',0,3.1,L,.45)
        if not lod:
            for i in range(int(L*5)):
                slab('joint',i*.2+.05,3.25,.1,.12,.05,.01)
        # continuous fascia and gutters
        long=side%2==0
        slab('cap',-.35 if long else -.4, (3.44),L+(.7 if long else .8),.11,.35 if long else .40,.12)
        slab('zinc',-.35 if long else -.4,3.43,L+(.7 if long else .8),.08,.46624 if long and lod else .41 if long else .46,.065)
    if not lod:
        for i in (-1,1):
            for j in (-1,1):
                a=(4.84*i,4.13*j,3.17)
                rod('zinc',(4.84*i,4.13*j,.15),a,.052)
                rod('zinc',a,(4.84*i,4.43*j,3.47),.052)
    corners=[(5.35*i,4.4*j,3.55) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    l,r=(-.95,0,5.75),(.95,0,5.75)
    for i,top in enumerate([(r,l),(r,),(l,r),(l,)]):
        face('roof',corners[i],corners[(i+1)%4],*top)
        if lod<2: rod('cap',corners[i],l if i in [0,3] else r,.065)
    face('cap',*reversed(corners))
    if lod<2: rod('cap',l,r,.085)
    box('brick',0,0,6.025,.64,1.75,.64)
    if lod<2: box('concrete',0,0,6.84,.78,.12,.78)
def hidden(name,f):
    # From afar nobody sees the reveals of the openings.
    n=f.normal
    c=f.calc_center_median()
    return name in ['frame','glass','blue','sill','oak'] and max(n.x*c.x/5,n.y*c.y/4)<.95
export('house',arguments().out,house,palette,('glass',.19),hidden)
