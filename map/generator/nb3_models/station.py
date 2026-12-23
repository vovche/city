"""Okhtyrka railway station: geometry of the three LODs. Run by build.py in Blender.

Shape and colours follow the photo "Okhtyrka railway station 01" by Dmytro Petishkin, CC BY 4.0
(https://commons.wikimedia.org/wiki/File:Okhtyrka_railway_station_01.jpg), adapted.

Local frame of the helpers below: x along the street front, h up, d out of the facade.
Material names are part of the published model; the app and assemble.py look them up.
"""
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from scene import arguments, box, export, face, parts, rod  # noqa: E402

T,W,R,B,G,M,S,N='school_turquoise landmark_trim roof_brown door_wood landmark_glass landmark_roof_dark landmark_stone plate_blue'.split()
palette=dict(zip([T,W,R,B,G,M,S,N],['55aba4','f4efde','754539','603521','6f8895','374245','9d9689','103262']))
palette.update(timber='39261e',brass='bc9552',seam='553630')
K='timber'
L,Dp=13.7804,5.6466
F=Dp+.70
C=-L+3
def pt(x,h,d): return (x,-d,h)
def cube(m,x,h,d,w,a,b): box(m,x,-d,h,w,a,b)
def line(m,a,b,r,n=6): rod(m,pt(*a),pt(*b),r,n)
def plane(m,p): face(m,*(pt(*v) for v in p))
def skin(m,p,shift):
    q=[tuple(a+b for a,b in zip(v,shift)) for v in p]
    plane(m,p)
    plane(m,q[::-1])
    for i in range(len(p)): plane(m,[p[i-1],q[i-1],q[i],p[i]])
def relief(m,p,d,t):
    v=[(x,h,d) for x,h in p]
    if t: skin(m,v,(0,0,-t))
    else: plane(m,v)
def rect(m,x,h,d,w,a,t=0):
    if t: cube(m,x,h,d-t/2,w,a,abs(t))
    else: relief(m,[(x-w/2,h-a/2),(x+w/2,h-a/2),(x+w/2,h+a/2),(x-w/2,h+a/2)],d,0)
def facade(side,bays):
    # Build each facade in a right-handed local frame.
    base=Dp if side%2==0 else L
    limit=L if side%2==0 else Dp
    start={m:len(v) for m,(v,f) in parts.items()}
    def panel(m,x,h,w,a,d,t=.12):
        rect(m,x,h,base+d,w,a,t if not lod or (lod==1 and m==W and a>=.13) else 0)
    for x in bays:
        panel(W,x,2.05,1.39,2.30,.074)
        panel(K,x,2.05,1.105,2.08,.094,.035)
        panel(G,x,2.05,.967,1.934,.102,.018)
        if lod<2:
            panel(K,x,2.05,.055,1.97,.13,.04)
            panel(K,x,2.44,1,.065,.133,.04)
            panel(W,x,3.13,1.64,.18,.14,.155)
            panel(W,x,.95,1.63,.13,.197,.21)
            for s in [-1,1]: panel(W,x+.626*s,2.05,.15,2.12,.145,.15)
        if not lod:
            panel(K,x,1.76,1,.034,.126,.035)
            for s in [-1,1]:
                panel(K,x+.25*s,2.73,.032,.57,.122,.03)
                panel(W,x+.69*s,2.97,.22,.22,.16,.168)
                panel(W,x+.65*s,1.09,.21,.17,.17,.18)
            panel(W,x,3.24,1.72,.065,.18,.19)
            panel(W,x,.82,1.33,.14,.102)
    if lod<2:
        for i in range(6):
            h=1.12+i*.666
            gaps=[(x-.84,x+.84) for x in bays if h<3.31]
            if side==0:
                gaps+=[(3.89,8.11),(-1.08,1.08)] if h<4 else [(3.89,8.11),(-5.37,-2.23)]
            a=-limit+.26
            for b,c in sorted(gaps)+[(limit-.26,limit)]:
                if b>a: panel(W,(a+b)/2,h,b-a,.064,.022,.03)
                a=max(a,c)
        for s in [-1,1]:
            panel(W,s*(limit-.12),2.72,.24,4.12,.06,.08)
    if side:
        for m,(v,f) in parts.items():
            for i in range(start.get(m,0),len(v)):
                x,y,h=v[i]
                v[i]=[(x,y,h),(-y,x,h),(-x,-y,h),(y,-x,h)][side]
def door(x,d,top,w):
    rect(B,x,(top+.3)/2,d,w,top-.3,.13)
    if lod==2: return
    for s in [-1,1]:
        c=x+s*w*.25
        for h,a in [( .85,.72),((top+1.39)/2,top-1.53)]:
            rect(K,c,h,d+.018,w*.40,a,.03 if not lod else 0)
            rect(B,c,h,d+.028,w*.32,a-.10,.02 if not lod else 0)
        if not lod:
            for h in [.62,1.45,top-.22]: rect(M,x+s*(w/2-.058),h,d+.045,.11,.046,.05)
            rect('brass',x+s*.072,1.42,d+.066,.035,.235,.07)
    rect(K,x,(top+.3)/2,d+.035,.036,top-.3,.045 if not lod else 0)
def pavilion():
    # Piers and spandrels form three open round heads, backed by inset joinery.
    h=3.56
    n=[20,10,6][lod]
    last=3.9
    for x,r in [(4.75,.446),(6,.53),(7.25,.446)]:
        mid=x==6
        bottom=.30 if mid else 1
        a,b=x-r,x+r
        cube(T,(last+a)/2,2.39,F-.36,a-last,4.22,.72)
        last=b
        if not mid: cube(T,x,.64,F-.36,2*r,.72,.72)
        def arc(rad):
            return [(x+rad*math.cos(i*math.pi/n),h+rad*math.sin(i*math.pi/n)) for i in range(n+1)]
        ring=arc(r)
        relief(T,[(b,4.5),(a,4.5)]+ring[::-1],F,.72)
        relief(K,[(a,bottom),(b,bottom)]+ring,F-.078,.14)
        ri=r-.062
        relief(G,[(x-ri,2.96 if mid else 1.07),(x+ri,2.96 if mid else 1.07)]+arc(ri),F-.066,.021 if not lod else 0)
        outer=arc(r+.124)
        outline=[(b,bottom),(b+.124,bottom)]+outer+[(a-.124,bottom),(a,bottom)]+ring[::-1]
        relief(W,outline,F+.15 if lod<2 else F+.012,.16 if lod<2 else 0)
        for s in [-1,1]:
            if lod<2: rect(W,x+s*(r+.062),h-.04,F+.191,.18,.115,.20)
        if mid: door(x,F-.034,2.96,1.018)
        else: rect(W,x,.95,F+.21,1.18,.14,.25)
        if lod<2:
            relief(W,[(x-.069,h+r-.033),(x+.069,h+r-.033),(x+.112,h+r+.205),(x-.112,h+r+.205)],F+.204,.22)
            for z in [h,2.96] + ([] if mid else [1.94]):
                rect(K,x,z,F-.025,2*r,.065,.065)
            rect(K,x,(h+bottom)/2 if not mid else 3.26,F-.032,.048,h-bottom if not mid else .6,.065)
            for k in range(1,6 if not lod else 4):
                t=k*math.pi/(6 if not lod else 4)
                line(K,(x,h,F-.046),(x+ri*math.cos(t),h+ri*math.sin(t),F-.046),.017,5)
    cube(T,(last+8.1)/2,2.39,F-.36,8.1-last,4.22,.72)
    cube(T,6,4.87,F-.38,4.2,.74,.76)
    cube(T,6,-.05,F-.39,4.2,.7,.78)
    for s in [-1,1]:
        cube(T,6+s*1.37,.463,F-.37,1.46,.405,.86)
        if lod<2:
            for i in range(5): rect(W,6+s*1.94,1.12+i*.666,F+.022,.26,.064,.032)
    for z,w,a,d in ([(4.985,4.59,.29,1.16)] if lod==2 else [(4.57,4.32,.105,.94),(4.89,4.48,.16,1.08),(5.08,4.59,.095,1.16)]):
        cube(W,6,z,F-.35,w,a,d)
    if not lod:
        for i in range(21): cube(W,4+i*.2,4.745,F+.06,.115,.16,.17)
    n=[32,16,8][lod]
    curve=[(6+2*t,5.38+.73*(.5+.5*math.cos(math.pi*t))**2) for t in (2*i/n-1 for i in range(n+1))]
    relief(T,[(4,5.12),(8,5.12)]+curve[::-1],F+.058,.38)
    for z,a,d in [(0,.122,.155)]+([] if lod==2 else [(-.119,.051,.102)]):
        p=[(x,y+z) for x,y in curve]
        relief(W,p+[(x,y+a) for x,y in p[::-1]],F+d,.38+2*(d-.058))
    for s in [-1,1]:
        cube(T,6+s*2,5.36,F-.126,.33,.54,.47)
        cube(W,6+s*2,5.651,F-.126,.41,.103,.552)
def roof():
    A=L+.35
    Z=Dp+.35
    e=5.24
    r=7.2
    g=7.8
    valley=C+3.35*(g-r)/(g-e)
    J=C+3.35
    X=A-Z
    def slope(p):
        if (Vector(pt(*p[1]))-Vector(pt(*p[0]))).cross(Vector(pt(*p[2]))-Vector(pt(*p[0]))).z<0: p.reverse()
        plane(R,p)
    slope([(-A,e,-Z),(-A,e,Z),(C,g,Z),(C,g,-Z)])
    slope([(A,e,Z),(A,e,-Z),(X,r,0)])
    for s in [-1,1]:
        z=s*Z
        slope([(C,g,0),(C,g,z),(J,e,z),(valley,r,0)])
        slope([(J,e,z),(A,e,z),(X,r,0),(valley,r,0)])
        # Fascia closes the roof down to the cornice.
        p=[(C-3.35,5.17,z),(J,5.17,z),(J,e,z),(C,g,z),(C-3.35,e,z)]
        skin(T,p[::s],(0,0,-s*.4))
        for k in [-1,1]:
            x=C+3.35*k
            p=[(x,5.085),(C,g-.155),(C,g),(x,e)]
            relief(W,p[::(-k*s)],s*(Z+.036),s*.067)
        cube(R,(A+J)/2,5.187,z,A-J,.106,.07)
        cube(M,(A+J)/2,5.121,s*(Z+.046),A-J,.118,.117)
        if lod<2:
            line('seam',(X,r,0),(A,e,z),.046)
            line('seam',(valley,r,0),(J,e,z),.038)
            rect(W,C,6.277,s*(Z+.047),.88,1.018,s*.06)
            rect(M,C,6.277,s*(Z+.064),.686,.849,s*.024)
            if not lod:
                for i in range(7): rect(B,C,5.936+i*.112,s*(Z+.098),.686,.049,s*.045)
        else: rect(M,C,6.277,s*(Z+.044),.72,.87,s*.05)
        if not lod:
            for i in range(35):
                x=J+.24+i*.61
                if x>A: break
                d=max(0,x-X)
                line('seam',(x,e,z),(x,r-(r-e)*d/Z,s*d),.014,4)
            for i in range(10):
                d=.3+i*.59
                line('seam',(-A,e,s*d),(C,g,s*d),.014,4)
                line('seam',(C,g,s*d),(valley+(J-valley)*d/Z,r-(r-e)*d/Z,s*d),.014,4)
                line('seam',(A,e,s*d),(X+d,r-(r-e)*d/Z,s*d),.014,4)
    for s in [-1,1]:
        cube(R,A*s,5.187,0,.07,.106,Z*2)
        cube(M,(A+.046)*s,5.121,0,.117,.118,2*Z)
    cube(R,0,5.152,0,A*2-.02,.044,2*Z-.02)
    line('seam',(C,g,-Z),(C,g,Z),.065,8)
    if lod<2: line('seam',(valley,r,0),(X,r,0),.055,8)
def board():
    rect(N,-3.8,4.267,Dp+.154,3,.672,.17)
    if lod==2: return
    for s in [-1,1]:
        rect(W,-3.8,4.267+s*.293,Dp+.165,2.92,.018,.016)
        rect(W,-3.8+s*1.45,4.267,Dp+.165,.018,.59,.016)
    data=bpy.data.curves.new('ОХТИРКА','FONT')
    data.font=bpy.data.fonts.load(str(args.font.resolve()))
    data.body='ОХТИРКА'
    data.resolution_u=4 if not lod else 2
    data.extrude=.021 if not lod else 0
    ob=bpy.data.objects.new('station lettering',data)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.update()
    mesh=ob.to_mesh()
    v=np.array([p.co[:] for p in mesh.vertices])
    v[:,:2]-=(v.max(0)+v.min(0))[:2]/2
    v[:,:2]*=[2.57,.413]/np.ptp(v[:,:2],axis=0)
    for f in mesh.polygons:
        if f.normal.z<-.9: continue
        plane(W,[(x-3.8,h+4.267,Dp+(.172 if not lod else .165)+d) for x,h,d in v[list(f.vertices)]])
    ob.to_mesh_clear()
    bpy.data.objects.remove(ob,do_unlink=True)
    bpy.data.curves.remove(data)
def build(level):
    global lod
    lod=level
    cube(T,0,2.413,0,2*L,4.926,2*Dp)
    cube(S,0,-.125,0,2*L+.24,.55,2*Dp+.24)
    # Recess the plinth beneath the secondary door.
    for x,w in [(-(L+.76)/2,L-.56),((L+.76)/2,L-.56)]:
        cube(T,x,.413 if lod==2 else .387,0,w,.544 if lod==2 else .49,2*Dp+.19)
        if lod<2: cube(T,x,.647,0,w+.023,.076,2*Dp+.265)
    if lod<2: cube(T,0,.406,-Dp,.555*3,.55,.26)
    cube(W,0,5,0,2*L+.6,.291,2*Dp+.6)
    if lod<2:
        cube(W,0,4.705,0,2*L+.28,.088,2*Dp+.28)
        if not lod:
            for s in [-1,1]:
                for i in range(85):
                    x=-13.44+i*.32
                    if s<0 or abs(x-6)>2.2: cube(W,x,4.81,s*(Dp+.074),.149,.153,.17)
    for side,bays in enumerate([[-11.2,-7.6,-3.8,2.6,10.4],[-2.6,2.6],[-11,-6.6,-2.2,2.2,6.6,11],[-2.6,2.6]]):
        facade(side,bays)
    pavilion()
    roof()
    board()
    for x,d in [(0,Dp),(6,F)]:
        for j in range(2): cube(S,x,.075+.15*j,d+.36-.09*j,1.88-.18*j,.15,.99-.28*j)
    rect(W,0,1.547,Dp+.09,1.38,2.5,.098)
    if lod<2:
        rect(W,0,2.753,Dp+.18,1.59,.152,.19)
        for s in [-1,1]: rect(W,s*.62,1.487,Dp+.156,.14,2.38,.17)
    door(0,Dp+.116,2.664,1.107)
    skin(R,[(-1.09,3.654,Dp-.015),(-1.09,3.18,Dp+1.4),(1.09,3.18,Dp+1.4),(1.09,3.654,Dp-.015)],(0,-.086,0))
    if lod<2:
        for x in [-.87,.87]:
            a=(x,2.483,Dp+.058)
            b=(x,3.146,Dp+1.195)
            c=(x,3.54,Dp+.058)
            for u,v in [(a,b),(b,c),(c,a)]: line(M,u,v,.043)
        for s in [-1,1]:
            for x in [-13.36,-6.12,8.62,13.36]:
                # Wing drains to the outer gutter.
                if x< -13: continue
                a=(x,4.742,s*(Dp+.173))
                line(M,(x,.23,s*(Dp+.173)),a,.061,8)
                line(M,a,(x,5.10,s*(Dp+.40)),.061,8)
                if not lod:
                    line(M,(x,.23,s*(Dp+.173)),(x,.115,s*(Dp+.34)),.06,8)
                    for h in [.78,2.71,4.54]: cube(M,x,h,s*(Dp+.121),.168,.061,.26)
args=arguments()
export('station',args.out,build,palette,(G,.29))
