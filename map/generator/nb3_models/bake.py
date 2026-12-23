"""Light maps of a static GLB: a second UV set and day, dusk and night images. Lengths are metres.

Windows and doors are found by material name (glass, door) and glow at dusk and at night.
"""
import json, struct, zlib, re
import numpy as np
import shapely
from scipy.ndimage import distance_transform_edt
from scipy.spatial.transform import Rotation
import xatlas
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh

FORMATS={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'}
DIMS={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}


class GLB:
    def __init__(self,path):
        data=path.read_bytes()
        magic,v,n,j,t=struct.unpack_from('<4s4I',data)
        if (magic,v,n,t)!=(b'glTF',2,len(data),0x4e4f534a): raise ValueError('Expected GLB 2')
        self.g=json.loads(data[20:20+j])
        size,kind=struct.unpack_from('<II',data,20+j)
        if kind!=0x004e4942 or len(self.g['buffers'])!=1 or 'uri' in self.g['buffers'][0]:
            raise ValueError('Single embedded buffer required')
        self.raw=data[28+j:28+j+size]
        self.out=bytearray(self.raw)
        self.handedness={}
    def get(self,i):
        a=self.g['accessors'][i]
        if 'sparse' in a: raise ValueError('Sparse accessor')
        b=self.g['bufferViews'][a['bufferView']]
        dt=np.dtype(FORMATS[a['componentType']])
        d=DIMS[a['type']]
        return np.ndarray((a['count'],d),dt,self.raw,b.get('byteOffset',0)+a.get('byteOffset',0),
                          (b.get('byteStride',d*dt.itemsize),dt.itemsize))
    def add(self,x,src=None):
        a=dict(self.g['accessors'][src]) if src is not None else dict(
            type='SCALAR' if x.ndim==1 else 'VEC2',componentType=5125 if x.ndim==1 else 5126)
        a.update(count=len(x),bufferView=len(self.g['bufferViews']),byteOffset=0)
        for key,fn in [('min',np.min),('max',np.max)]:
            if key in a: a[key]=fn(x,axis=0).tolist()
        self.out.extend(bytes(-len(self.out)%4))
        self.g['bufferViews'].append(dict(buffer=0,byteOffset=len(self.out),byteLength=x.nbytes,
                                          target=34963 if x.ndim==1 else 34962))
        self.out.extend(x.tobytes())
        self.g['accessors'].append(a)
        return len(self.g['accessors'])-1
    def save(self,path):
        self.g['buffers'][0]['byteLength']=len(self.out)
        j=json.dumps(self.g,separators=(',',':')).encode()
        j+=b' '*(-len(j)%4)
        self.out.extend(bytes(-len(self.out)%4))
        path.write_bytes(struct.pack('<4s4I',b'glTF',2,28+len(j)+len(self.out),len(j),0x4e4f534a)
                         +j+struct.pack('<II',len(self.out),0x004e4942)+self.out)


def primitives(doc):
    g=doc.g
    if g.get('skins') or g.get('animations') or any('compression' in e for e in g.get('extensionsUsed',[])):
        raise ValueError('Static uncompressed meshes required')
    seen=set()
    def visit(i,parent):
        node=g['nodes'][i]
        local=np.eye(4)
        if 'matrix' in node: local=np.array(node['matrix']).reshape(4,4).T
        else:
            local[:3,:3]=Rotation.from_quat(node.get('rotation',[0,0,0,1])).as_matrix()*node.get('scale',1)
            local[:3,3]=node.get('translation',0)
        world=parent@local
        if 'mesh' in node:
            m=node['mesh']
            if m in seen or 'EXT_mesh_gpu_instancing' in node.get('extensions',{}): raise ValueError('Apply instances first')
            seen.add(m)
            for p in g['meshes'][m]['primitives']:
                if p.get('mode',4)!=4 or 'targets' in p: raise ValueError('Static triangles required')
                v=doc.get(p['attributes']['POSITION'])
                if v.dtype!=np.float32: raise ValueError('Float positions required')
                f=doc.get(p['indices']) if 'indices' in p else np.arange(len(v))
                name=g['materials'][p['material']].get('name','') if 'material' in p else ''
                doc.handedness[id(p)]=np.sign(np.linalg.det(world[:3,:3]))
                yield p,(v@world[:3,:3].T+world[:3,3]).astype('f'),f.reshape(-1,3).astype('I'),name
        for child in node.get('children',[]): yield from visit(child,world)
    for i in g['scenes'][g.get('scene',0)]['nodes']: yield from visit(i,np.eye(4))


def unwrap(doc,parts,size):
    atlas=xatlas.Atlas()
    groups=[]
    for p,v,f,name in parts:
        if 'TEXCOORD_1' in p['attributes']: raise ValueError('UV1 already occupied')
        # Coincident faces otherwise share UVs in xatlas.
        counts={}
        layers={}
        for i,tri in enumerate(v[f]):
            key=tuple(sorted(map(tuple,tri)))
            layer=counts.get(key,0)
            layers.setdefault(layer,[]).append(i)
            counts[key]=layer+1
        groups.append([])
        for rows in layers.values():
            ids,local=np.unique(f[rows].ravel(),return_inverse=True)
            groups[-1].append((rows,ids))
            atlas.add_mesh(v[ids],local.reshape(-1,3).astype('I'))
    pack=xatlas.PackOptions()
    pack.resolution=size
    pack.padding=max(3,size//256)
    atlas.generate(pack_options=pack)
    if atlas.atlas_count!=1: raise ValueError('Multiple pages, increase size')
    uvfaces=[]
    page=0
    for (p,v,f,name),group in zip(parts,groups):
        idx=np.empty_like(f)
        maps,coords=[],[]
        offset=0
        for rows,ids in group:
            mapping,indices,uvs=atlas[page]
            page+=1
            idx[rows]=indices+offset
            offset+=len(mapping)
            maps.append(ids[mapping])
            coords.append(uvs)
        remap,uv=np.concatenate(maps),np.concatenate(coords)
        if not np.array_equal(remap[idx],f): raise ValueError('Unexpected face reordering')
        for key,src in list(p['attributes'].items()):
            p['attributes'][key]=doc.add(doc.get(src)[remap],src)
        p['attributes']['TEXCOORD_1']=doc.add(uv.astype('<f4'))
        p['indices']=doc.add(idx.flatten().astype('<u4'))
        uvfaces.append(uv[idx])
    print('charts',atlas.chart_count,'native',atlas.width,atlas.height,'scaled padding',
          round(pack.padding*size/max(atlas.width,atlas.height),2),flush=True)
    return np.concatenate(uvfaces).astype(float)*size


def raster(uv,size):
    # Closest edge samples keep narrow bevels alive even without a pixel centre.
    owner=np.full((size,size),-1,'i')
    score=np.full((size,size),1.,'f')
    weights=np.zeros((size,size,3),'f')
    overlap=0
    for i,t in enumerate(uv):
        x,y=np.maximum(0,np.floor(t.min(0)-1).astype(int))
        X,Y=np.minimum(size,np.ceil(t.max(0)+1).astype(int))
        yy,xx=np.mgrid[y:Y,x:X]
        pt=np.stack([xx.ravel(),yy.ravel()],1)+.5
        mat=np.column_stack([t,np.ones(3)])
        if abs(np.linalg.det(mat))<1e-9: raise ValueError(f'Degenerate UV triangle {i}')
        w=np.column_stack([pt,np.ones(len(pt))])@np.linalg.inv(mat)
        inside=w.min(1)>=-1e-8
        dist=np.where(inside,0.,np.inf)
        for k in range(3):
            j=(k+1)%3
            line=t[j]-t[k]
            a=(((pt-t[k])@line)/(line@line)).clip(0,1)
            d=((pt-t[k]-a[:,None]*line)**2).sum(1)
            mask=d<dist
            dist[mask]=d[mask]
            w[mask]=0
            w[mask,k]=1-a[mask]
            w[mask,j]=a[mask]
        r,c=yy.ravel(),xx.ravel()
        old=score[r,c]
        overlap+=int(((old==0)&(w.min(1)>1e-6)).sum())
        keep=dist<old
        r,c=r[keep],c[keep]
        owner[r,c]=i
        weights[r,c]=w[keep]
        score[r,c]=dist[keep]
    if overlap: raise ValueError(f'{overlap} overlapping UV samples')
    valid=owner>=0
    print('interior coverage',round((score==0).mean(),4),'with edges',round(valid.mean(),4),
          'sampled faces',len(np.unique(owner[valid])),len(uv),flush=True)
    return valid,owner[valid],weights[valid]


def unit(x):
    return x/np.maximum(1e-12,np.linalg.norm(x,axis=-1,keepdims=True))


def lamps(parts,building_center):
    lights=[]
    for p,v,f,name in parts:
        if not re.search('glass|window|door|скло|вікн|двер',name,re.I): continue
        # Connected components by welded position, including split normals.
        ids=np.unique(v,axis=0,return_inverse=True)[1][f]
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        graph=coo_matrix((np.ones(ids.size),(ids.ravel(),np.roll(ids,1,1).ravel())),shape=(len(v),len(v)))
        labels=connected_components(graph,directed=False)[1][ids[:,0]]
        for label in np.unique(labels):
            points=v[f[labels==label]].reshape(-1,3)
            span=np.ptp(points,axis=0)
            if span[1]<.25 or max(span[0],span[2])<.2: continue
            axis=0 if span[0]<span[2] else 2
            center=(points.max(0)+points.min(0))/2
            normal=np.zeros(3)
            normal[axis]=1 if center[axis]>=building_center[axis] else -1
            door=bool(re.search('door|двер',name,re.I))
            lights.append((center+normal*(span[axis]/2+(.75 if door else .42)),door))
    return lights


def shade(scene,pos,n,lights,samples):
    origin=(pos+n*.001).astype('f')
    def trace(direction):
        return scene.run(origin,np.ascontiguousarray(np.broadcast_to(direction,pos.shape),dtype='f'),query='DISTANCE')
    tangent=unit(np.cross(n,np.eye(3)[np.argmin(abs(n),axis=1)]))
    b=np.cross(n,tangent)
    ao=np.zeros(len(n))
    for k in range(samples):
        u=(k+.5)/samples
        angle=k*2.39996323
        ray=n*np.sqrt(1-u)+(tangent*np.cos(angle)+b*np.sin(angle))*np.sqrt(u)
        ao+=np.minimum(trace(ray)/2.4,1)/samples
    sky=(.72+.28*n[:,1])*(.26+.74*ao)
    warm=np.zeros(len(n))
    for lamp,door in lights:
        delta=lamp-origin
        length=np.linalg.norm(delta,axis=1)
        pick=np.where(length<(4 if door else 2.5))[0]
        if not len(pick): continue
        ray=unit(delta[pick])
        visibility=scene.run(origin[pick],ray.astype('f'),query='DISTANCE')>=length[pick]-.003
        warm[pick]+=visibility*np.maximum(0,(n[pick]*ray).sum(1))*(1.2 if door else .58)*np.maximum(0,1-length[pick]/(4 if door else 2.5))**2
    results=[]
    for direction,ambient,direct,pool,radius in [
        ((-.48,.87,.56),(.39,.43,.49),(.67,.62,.51),0,.027),
        ((.84,.23,.53),(.245,.225,.31),(.79,.38,.15),.54,.06),
        ((-.62,.55,-.35),(.105,.149,.234),(.14,.21,.32),1,.07)]:
        sun=unit(np.array(direction))
        a=unit(np.cross(sun,[0,1,0]))
        light=np.zeros(len(n))
        count=max(4,samples//3)
        for k in range(count):
            theta=k*2.39996323
            ray=unit(sun+radius*np.sqrt((k+.5)/count)*(a*np.cos(theta)+np.cross(sun,a)*np.sin(theta)))
            light+=(trace(ray)>1e8)*np.maximum(0,n@ray)/count
        results.append(sky[:,None]*ambient+light[:,None]*direct+
                       pool*np.minimum(.85,warm[:,None])*[1,.5,.18])
    return np.stack(results,1)


def png(path,x):
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>2I5B',len(x),len(x),8,2,0,0,0))+
        chunk(b'IDAT',zlib.compress(b''.join(b'\0'+row.tobytes() for row in x)))+chunk(b'IEND',b''))


def bake(source,out,size,samples):
    out.mkdir(parents=True,exist_ok=True)
    doc=GLB(source)
    parts=list(primitives(doc))
    uv=unwrap(doc,parts,size)
    polygons=shapely.polygons(uv/size)
    if not ((uv>=0)&(uv<=size)).all() or abs(shapely.area(polygons).sum()-shapely.union_all(polygons).area)>1e-9:
        raise ValueError("Overlapping or out-of-range UV triangles")
    valid,faces,w=raster(uv,size)
    tris=np.concatenate([v[f] for _,v,f,_ in parts])
    building_center=(tris.max((0,1))+tris.min((0,1)))/2
    lights=lamps(parts,building_center)
    print('lamps',len(lights),flush=True)
    normals=unit(np.cross(tris[:,1]-tris[:,0],tris[:,2]-tris[:,0]))
    normals*=np.concatenate([np.full(len(f),doc.handedness[id(p)]) for p,_,f,_ in parts])[:,None]
    scene=EmbreeScene()
    mesh=TriangleMesh(scene,tris)
    rgb=np.empty((len(faces),3,3),'B')
    for i in range(0,len(faces),65536):
        s=slice(i,i+65536)
        pos=np.einsum('ij,ijk->ik',w[s],tris[faces[s]])
        value=shade(scene,pos,normals[faces[s]],lights,samples)
        rgb[s]=np.rint(value.clip(0,1)*255)
    nearest=distance_transform_edt(~valid,return_distances=False,return_indices=True)
    for i,key in enumerate(['day','dusk','night']):
        buf=np.empty((*valid.shape,3),'B')
        buf[valid]=rgb[:,i]
        png(out/(key+'.png'),buf[tuple(nearest)])
        print(key,'linear mean',(rgb[:,i].mean(0)/255).round(4),'range',rgb[:,i].min(),rgb[:,i].max())
    doc.save(out/'model.glb')
