"""Low-poly LOD mesh + minimal GLB writer for Okhtyrka school hero LODs.

Extrudes the footprint prisms/gables from lod_blocks.json, projects every face onto
the baked orthographic atlas views and writes a one-material GLB (JPEG atlas embedded).
No Blender needed for this half; see build_school_lod.py for the orchestrator.
"""
import json
import math
import struct

ATLAS_PX = 1024

def point_in_poly(x, z, pts):
    inside = False
    n = len(pts)
    j = n - 1
    for i in range(n):
        xi, zi = pts[i]
        xj, zj = pts[j]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi:
            inside = not inside
        j = i
    return inside


def signed_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x0, z0 = pts[i]
        x1, z1 = pts[(i + 1) % len(pts)]
        a += x0 * z1 - x1 * z0
    return a / 2.0


def ear_clip(pts):
    """Triangulate a simple polygon (list [x,z]); returns index triples."""
    n = len(pts)
    idx = list(range(n))
    if signed_area(pts) < 0:
        idx.reverse()
    tris = []
    guard = 0
    while len(idx) > 3 and guard < 5000:
        guard += 1
        found = False
        for k in range(len(idx)):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            a, b, c = pts[i0], pts[i1], pts[i2]
            cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if cross <= 1e-9:
                continue
            ok = True
            for j in idx:
                if j in (i0, i1, i2):
                    continue
                p = pts[j]
                d1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])
                d2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0])
                d3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0])
                if d1 >= -1e-9 and d2 >= -1e-9 and d3 >= -1e-9:
                    ok = False
                    break
            if ok:
                tris.append((i0, i1, i2))
                idx.pop(k)
                found = True
                break
        if not found:
            break
    if len(idx) == 3:
        tris.append((idx[0], idx[1], idx[2]))
    return tris


class Mesh:
    def __init__(self, layout):
        self.frames = layout['frames']
        self.regions = layout['regions']
        self.swatches = layout['swatches']
        self.verts, self.normals, self.uvs, self.indices = [], [], [], []

    def _h_coord(self, expr, x, y, z):
        sign = -1.0 if expr.startswith('-') else 1.0
        axis = expr[-1]
        val = {'u': x, 'v': z, 'y': y}[axis]
        return sign * val

    def uv_for(self, kind, p):
        x, y, z = p
        if kind in self.frames:
            fr = self.frames[kind]
            region = self.regions[kind]
            h = self._h_coord(fr['h'], x, y, z)
            t = self._h_coord(fr['t'], x, y, z)
            fu = (h - fr['h_min']) / (fr['h_max'] - fr['h_min'])
            ft = (t - fr['t_min']) / (fr['t_max'] - fr['t_min'])
            x0, y0, w, hh = region
            inset_u, inset_v = 2.0 / w, 2.0 / hh
            fu = min(1.0 - inset_u, max(inset_u, fu))
            ft = min(1.0 - inset_v, max(inset_v, ft))
            return ((x0 + fu * w) / ATLAS_PX, 1.0 - (y0 + (1.0 - ft) * hh) / ATLAS_PX)
        if kind in self.swatches:
            sx, sy, sw, sh = self.swatches[kind]
            return ((sx + sw / 2.0) / ATLAS_PX, 1.0 - (sy + sh / 2.0) / ATLAS_PX)
        raise KeyError(kind)

    def add_tri(self, p0, p1, p2, hint, uv_kind):
        ux, uy, uz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
        vx, vy, vz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
        n = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
        if n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0:
            p1, p2 = p2, p1
            n = (-n[0], -n[1], -n[2])
        length = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) or 1.0
        normal = (n[0] / length, n[1] / length, n[2] / length)
        base = len(self.verts)
        for p in (p0, p1, p2):
            self.verts.append(p)
            self.normals.append(normal)
            self.uvs.append(self.uv_for(uv_kind, p))
        self.indices += [base, base + 1, base + 2]

    def add_quad(self, p0, p1, p2, p3, hint, uv_kind):
        self.add_tri(p0, p1, p2, hint, uv_kind)
        self.add_tri(p0, p2, p3, hint, uv_kind)

    def add_prism(self, spec):
        pts = [tuple(p) for p in spec['footprint']]
        y0, y1 = float(spec['y0']), float(spec['y1'])
        bottom = spec.get('bottom_swatch', 'step')
        for i in range(len(pts)):
            x0, z0 = pts[i]
            x1, z1 = pts[(i + 1) % len(pts)]
            dx, dz = x1 - x0, z1 - z0
            length = math.hypot(dx, dz)
            if length < 1e-6:
                continue
            ox, oz = dz / length, -dx / length
            mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
            if point_in_poly(mx + ox * 0.05, mz + oz * 0.05, pts):
                ox, oz = -ox, -oz
            if abs(oz) >= abs(ox):
                view = 'north' if oz < 0 else 'south'
            else:
                view = 'west' if ox < 0 else 'east'
            self.add_quad((x0, y0, z0), (x1, y0, z1), (x1, y1, z1), (x0, y1, z0),
                          (ox, 0.0, oz), view)
        tris = ear_clip(pts)
        if spec.get('top', True):
            for a, b, c in tris:
                pa, pb, pc = pts[a], pts[b], pts[c]
                self.add_tri((pa[0], y1, pa[1]), (pb[0], y1, pb[1]), (pc[0], y1, pc[1]),
                             (0.0, 1.0, 0.0), 'top')
        if spec.get('bottom', True):
            for a, b, c in tris:
                pa, pb, pc = pts[a], pts[b], pts[c]
                self.add_tri((pa[0], y0, pa[1]), (pb[0], y0, pb[1]), (pc[0], y0, pc[1]),
                             (0.0, -1.0, 0.0), bottom)

    def add_gable(self, spec):
        x0, x1, z0, z1 = spec['x0'], spec['x1'], spec['z0'], spec['z1']
        eave, ridge = spec['eave'], spec['ridge']
        zm = (z0 + z1) / 2.0
        if spec.get('ridge_axis', 'x') == 'x':
            self.add_quad((x0, eave, z0), (x1, eave, z0), (x1, ridge, zm), (x0, ridge, zm),
                          (0.0, 1.0, -1.0), 'top')
            self.add_quad((x0, ridge, zm), (x1, ridge, zm), (x1, eave, z1), (x0, eave, z1),
                          (0.0, 1.0, 1.0), 'top')
            self.add_tri((x0, eave, z0), (x0, eave, z1), (x0, ridge, zm),
                         (-1.0, 0.0, 0.0), 'west')
            self.add_tri((x1, eave, z0), (x1, eave, z1), (x1, ridge, zm),
                         (1.0, 0.0, 0.0), 'east')
        else:
            xm = (x0 + x1) / 2.0
            self.add_quad((x0, eave, z0), (xm, ridge, z0), (xm, ridge, z1), (x0, eave, z1),
                          (-1.0, 1.0, 0.0), 'top')
            self.add_quad((xm, ridge, z0), (x1, eave, z0), (x1, eave, z1), (xm, ridge, z1),
                          (1.0, 1.0, 0.0), 'top')
            self.add_tri((x0, eave, z0), (x1, eave, z0), (xm, ridge, z0),
                         (0.0, 0.0, -1.0), 'north')
            self.add_tri((x0, eave, z1), (x1, eave, z1), (xm, ridge, z1),
                         (0.0, 0.0, 1.0), 'south')


def glb_from_arrays(verts, normals, uvs, indices, jpeg, material_name):
    import numpy as np
    if len(verts) < 65536:
        idx = np.asarray(indices, dtype='<u2')
        idx_type = 5123
    else:
        idx = np.asarray(indices, dtype='<u4')
        idx_type = 5125
    pos = np.asarray(verts, dtype='<f4')
    nor = np.asarray(normals, dtype='<f4')
    tex = np.asarray(uvs, dtype='<f4')
    chunks = []
    views = []

    def add_view(payload, target=None):
        nonlocal chunks
        offset = sum(len(c) for c in chunks)
        pad = (-offset) % 4
        if pad:
            chunks.append(b'\0' * pad)
            offset += pad
        view = {'buffer': 0, 'byteOffset': offset, 'byteLength': len(payload)}
        if target is not None:
            view['target'] = target
        views.append(view)
        chunks.append(payload)
        return len(views) - 1

    pos_v = add_view(pos.tobytes(), 34962)
    nor_v = add_view(nor.tobytes(), 34962)
    tex_v = add_view(tex.tobytes(), 34962)
    idx_v = add_view(idx.tobytes(), 34963)
    img_v = add_view(jpeg)
    binary = b''.join(chunks)
    binary += b'\0' * ((-len(binary)) % 4)
    doc = {
        'asset': {'version': '2.0', 'generator': 'bell-okhtyrka school hero LOD'},
        'scene': 0,
        'scenes': [{'nodes': [0]}],
        'nodes': [{'name': 'school_lod', 'mesh': 0}],
        'meshes': [{'name': 'school_lod', 'primitives': [{
            'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2},
            'indices': 3, 'material': 0, 'mode': 4}]}],
        'materials': [{'name': material_name, 'pbrMetallicRoughness': {
            'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.92}}],
        'textures': [{'source': 0, 'sampler': 0, 'name': 'atlas'}],
        'images': [{'name': 'atlas', 'mimeType': 'image/jpeg', 'bufferView': img_v}],
        'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
        'accessors': [
            {'bufferView': pos_v, 'componentType': 5126, 'count': len(verts), 'type': 'VEC3',
             'min': [float(v) for v in pos.min(axis=0)], 'max': [float(v) for v in pos.max(axis=0)]},
            {'bufferView': nor_v, 'componentType': 5126, 'count': len(normals), 'type': 'VEC3'},
            {'bufferView': tex_v, 'componentType': 5126, 'count': len(uvs), 'type': 'VEC2'},
            {'bufferView': idx_v, 'componentType': idx_type, 'count': len(idx), 'type': 'SCALAR'},
        ],
        'bufferViews': views,
        'buffers': [{'byteLength': len(binary)}],
    }
    js = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    js += b' ' * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(binary)
    return (struct.pack('<III', 0x46546C67, 2, total)
            + struct.pack('<II', len(js), 0x4E4F534A) + js
            + struct.pack('<II', len(binary), 0x004E4942) + binary)


