"""Shared primitives of the `map/assets/town` landmarks: walls with windows, roofs, columns, GLB export.

Local frame of every model: +x = the east-pointing long axis of the OSM footprint, +y up, +z = the left
normal of +x (south for an axis that points east), origin at the OSM centroid on the ground.
Every face is wound outwards. Colours come from the palette of `map/generator/build_glb.py`, so a
material has one definition. Deterministic: no random(), no clocks, no network. Standard library only.
"""
import argparse
import hashlib
import json
import math
import re
import struct
from pathlib import Path

BUILD_GLB = Path(__file__).resolve().parents[2] / 'generator' / 'build_glb.py'
BRICK_TILE = (2.4, 1.2)   # metres per tile of the world brick textures
TEXTURED = ('brick_red_tex', 'brick_white_tex')
SOCLE = -1.8              # walls reach below the ground: the plots slope by up to two metres


def palette():
    """name -> (linear colour, roughness, metallic) as the world materials define them."""
    text = BUILD_GLB.read_text(encoding='utf-8')
    block = text.split('COLORS = {', 1)[1].split('\n}', 1)[0]
    rows = {name: tuple(float(v) for v in rgb.split(','))
            for name, rgb in re.findall(r"^\s+'([a-z0-9_]+)':\s*\(([^)]*)\)", block, re.M)}
    surface = {name: (float(rough), float(metal or 0))
               for name, rough, metal in re.findall(r"'([a-z0-9_]+)': surf\(([\d.]+)(?:, ([\d.]+))?", text)}
    return {name: (rgb, *surface.get(name, (0.85, 0.0))) for name, rgb in rows.items()}


def area2(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))


def triangulate(ring):
    """Ear clipping of a simple (x, z) polygon."""
    pts = list(ring) if area2(ring) > 0 else list(reversed(ring))
    out = []

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    while len(pts) > 3:
        for i in range(len(pts)):
            a, b, c = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]
            if abs(cross(a, b, c)) <= 1e-9:      # a straight corner adds no area
                del pts[i]
                break
            if cross(a, b, c) < 0:
                continue
            if any(cross(a, b, p) > 1e-9 and cross(b, c, p) > 1e-9 and cross(c, a, p) > 1e-9
                   for p in pts if p not in (a, b, c)):
                continue
            out.append((a, b, c))
            del pts[i]
            break
        else:
            raise ValueError('polygon is not simple')
    return out + [tuple(pts)]


class Wall:
    """A vertical wall seen from outside: `s` metres to the right from p0, `y` up, `o` outwards."""

    def __init__(self, p0, p1):
        self.p0 = p0
        self.length = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        self.d = ((p1[0] - p0[0]) / self.length, (p1[1] - p0[1]) / self.length)
        self.n = (-self.d[1], self.d[0])

    def at(self, s, y, o=0.0):
        return (self.p0[0] + self.d[0] * s + self.n[0] * o, y, self.p0[1] + self.d[1] * s + self.n[1] * o)


def walls_of(x0, x1, z0, z1):
    """Outer walls of a rectangle: south (+z), east (+x), north (-z), west (-x)."""
    return (Wall((x0, z1), (x1, z1)), Wall((x1, z1), (x1, z0)),
            Wall((x1, z0), (x0, z0)), Wall((x0, z0), (x0, z1)))


class Model:
    def __init__(self):
        self.groups = {}

    # --- faces ---
    def face(self, mat, pts, out, uvs=None):
        """Convex face, wound so that its normal looks along `out`."""
        nx = ny = nz = 0.0
        for (ax, ay, az), (bx, by, bz) in zip(pts, pts[1:] + pts[:1]):
            nx += (ay - by) * (az + bz)
            ny += (az - bz) * (ax + bx)
            nz += (ax - bx) * (ay + by)
        uvs = uvs or [(0.0, 0.0)] * len(pts)
        if nx * out[0] + ny * out[1] + nz * out[2] < 0:
            pts, uvs = pts[::-1], uvs[::-1]
        rows = self.groups.setdefault(mat, [])
        for i in range(1, len(pts) - 1):
            rows.append(((pts[0], pts[i], pts[i + 1]), (uvs[0], uvs[i], uvs[i + 1])))

    def patch(self, mat, wall, pts, o=0.0):
        """Flat polygon [(s, y), ...] on a wall, `o` metres in front of it."""
        uvs = [(s / BRICK_TILE[0], -y / BRICK_TILE[1]) for s, y in pts]
        self.face(mat, [wall.at(s, y, o) for s, y in pts], (wall.n[0], 0.0, wall.n[1]), uvs)

    def slab(self, mat, wall, s0, s1, y0, y1, o=0.12, sides='tblr'):
        """Raised plate on a wall: front face plus the chosen sides (no back)."""
        self.patch(mat, wall, [(s0, y0), (s1, y0), (s1, y1), (s0, y1)], o)
        right, normal = wall.d, wall.n
        for tag, a, b, out in (('t', (s0, y1), (s1, y1), (0, 1, 0)), ('b', (s0, y0), (s1, y0), (0, -1, 0)),
                               ('l', (s0, y0), (s0, y1), (-right[0], 0, -right[1])),
                               ('r', (s1, y0), (s1, y1), (right[0], 0, right[1]))):
            if tag in sides:
                self.face(mat, [wall.at(*a), wall.at(*b), wall.at(*b, o), wall.at(*a, o)], out)
        return normal

    # --- volumes ---
    def prism(self, mat, ring, y0, y1, top=None, bottom=False):
        """Extruded polygon; `top` names the material of the lid (False: open)."""
        ring = list(ring) if area2(list(ring)) < 0 else list(reversed(ring))
        for a, b in zip(ring, ring[1:] + ring[:1]):
            wall = Wall(a, b)
            self.patch(mat, wall, [(0, y0), (wall.length, y0), (wall.length, y1), (0, y1)])
        for tri in triangulate(ring):
            if top is not False:
                self.face(top or mat, [(x, y1, z) for x, z in tri], (0, 1, 0))
            if bottom:
                self.face(mat, [(x, y0, z) for x, z in tri], (0, -1, 0))

    def box(self, mat, x0, x1, z0, z1, y0, y1, top=None, bottom=False):
        self.prism(mat, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y0, y1, top, bottom)

    def cornice(self, mat, x0, x1, z0, z1, y, height=0.35, out=0.35):
        self.box(mat, x0 - out, x1 + out, z0 - out, z1 + out, y, y + height, bottom=True)

    def lathe(self, mat, cx, cz, profile, sides=12, phase=0.0):
        """Body of revolution from [(radius, y), ...] listed bottom to top."""
        def ring(r, y):
            return [(cx + r * math.cos(phase + 2 * math.pi * i / sides), y,
                     cz + r * math.sin(phase + 2 * math.pi * i / sides)) for i in range(sides)]
        for (r0, y0), (r1, y1) in zip(profile, profile[1:]):
            low, high = ring(r0, y0), ring(r1, y1)
            for i in range(sides):
                j = (i + 1) % sides
                a = phase + 2 * math.pi * (i + 0.5) / sides
                out = (math.cos(a) * (y1 - y0 or 1e-6), r0 - r1, math.sin(a) * (y1 - y0 or 1e-6))
                pts = [low[i], low[j]] if r1 < 1e-6 else [low[i], low[j], high[j], high[i]]
                if r0 < 1e-6:
                    pts = [low[i], high[j], high[i]]
                elif r1 < 1e-6:
                    pts.append(high[i])
                self.face(mat, pts, out)

    def column(self, mat, x, z, y0, y1, r=0.3, sides=8):
        self.lathe(mat, x, z, [(r, y0), (r * 0.88, y1)], sides)
        self.box(mat, x - r * 1.3, x + r * 1.3, z - r * 1.3, z + r * 1.3, y1, y1 + 0.18, top=False, bottom=True)

    def beam(self, mat, a, b, width=0.15, height=None):
        """Bar between two points; `width` sideways, `height` in the plane of the bar and the vertical."""
        height = height or width
        d = [b[k] - a[k] for k in range(3)]
        length = math.sqrt(sum(v * v for v in d))
        d = [v / length for v in d]
        side = (-d[2], 0.0, d[0]) if abs(d[1]) < 0.999 else (1.0, 0.0, 0.0)
        norm = math.hypot(side[0], side[2])
        side = (side[0] / norm, 0.0, side[2] / norm)
        up = (side[1] * d[2] - side[2] * d[1], side[2] * d[0] - side[0] * d[2], side[0] * d[1] - side[1] * d[0])

        def corner(p, u, v):
            return tuple(p[k] + side[k] * u * width / 2 + up[k] * v * height / 2 for k in range(3))
        loop = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        for (u0, v0), (u1, v1) in zip(loop, loop[1:] + loop[:1]):
            out = [side[k] * (u0 + u1) + up[k] * (v0 + v1) for k in range(3)]
            self.face(mat, [corner(a, u0, v0), corner(b, u0, v0), corner(b, u1, v1), corner(a, u1, v1)], out)
        for p, sign in ((a, -1), (b, 1)):
            self.face(mat, [corner(p, u, v) for u, v in loop], [sign * v for v in d])

    # --- roofs ---
    def hip_roof(self, mat, x0, x1, z0, z1, y, rise, over=0.5, gables='', gable_mat=None):
        """Hip roof along the longer side; ends named in `gables` ('w', 'e', 'n', 's') stay vertical."""
        x0, x1, z0, z1 = x0 - over, x1 + over, z0 - over, z1 + over
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        along_x = x1 - x0 >= z1 - z0
        run = min(x1 - x0, z1 - z0) / 2
        if along_x:
            r0 = (x0 + (0 if 'w' in gables else run), y + rise, cz)
            r1 = (x1 - (0 if 'e' in gables else run), y + rise, cz)
        else:
            r0 = (cx, y + rise, z0 + (0 if 'n' in gables else run))
            r1 = (cx, y + rise, z1 - (0 if 's' in gables else run))
        nw, ne, se, sw = (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)
        faces = (([nw, ne, r1, r0], (0, run, -rise), 'n'), ([sw, se, r1, r0], (0, run, rise), 's'),
                 ([nw, sw, r0], (-rise, run, 0), 'w'), ([ne, se, r1], (rise, run, 0), 'e'))
        if not along_x:
            faces = (([nw, sw, r1, r0], (-rise, run, 0), 'w'), ([ne, se, r1, r0], (rise, run, 0), 'e'),
                     ([nw, ne, r0], (0, run, -rise), 'n'), ([sw, se, r1], (0, run, rise), 's'))
        for pts, out, tag in faces:
            vertical = tag in gables
            self.face(gable_mat or mat if vertical else mat, pts, (out[0], 0 if vertical else out[1], out[2]))
        self.face(mat, [nw, ne, se, sw], (0, -1, 0))

    def pediment(self, mat, wall, s0, s1, y, rise, o=0.3, depth=0.8, roof=None):
        """Triangular gable in front of a wall, `depth` metres deep behind its face."""
        mid = (s0 + s1) / 2
        self.patch(mat, wall, [(s0, y), (s1, y), (mid, y + rise)], o)
        for a, b in (((s0, y), (mid, y + rise)), ((mid, y + rise), (s1, y))):
            out = wall.d[0] * (a[1] - b[1]), b[0] - a[0], wall.d[1] * (a[1] - b[1])
            self.face(roof or mat, [wall.at(*a, o), wall.at(*b, o), wall.at(*b, o - depth), wall.at(*a, o - depth)], out)

    # --- openings ---
    def window(self, wall, s, y, w, h, frame='landmark_trim', glass='landmark_glass', arch=0.0, trim=0.14, bars=True):
        """Window centred at `s`, sill at `y`; `arch` is the rise of a curved top inside `h`."""
        def outline(grow):
            half, top = w / 2 + grow, y + h + grow
            low = y - grow
            if arch <= 0:
                return [(s - half, low), (s + half, low), (s + half, top), (s - half, top)]
            spring = y + h - arch
            curve = [(s + half * math.cos(math.pi * i / 4), spring + (arch + grow) * math.sin(math.pi * i / 4))
                     for i in range(5)]
            return [(s - half, low), (s + half, low), *curve]
        self.patch(frame, wall, outline(trim), 0.06)
        self.patch(glass, wall, outline(0.0), 0.10)
        if bars:
            self.patch('window_frame', wall, [(s - 0.04, y), (s + 0.04, y), (s + 0.04, y + h), (s - 0.04, y + h)], 0.13)
            t = y + h * 0.66
            self.patch('window_frame', wall, [(s - w / 2, t), (s + w / 2, t), (s + w / 2, t + 0.08), (s - w / 2, t + 0.08)], 0.13)

    def windows(self, wall, stations, y, w, h, **style):
        for s in stations:
            self.window(wall, s, y, w, h, **style)

    def door(self, wall, s, y, w, h, leaf='door_wood', frame='landmark_trim', arch=0.0):
        self.window(wall, s, y, w, h, frame=frame, glass=leaf, arch=arch, bars=False)

    def wheel(self, mat, x, y, z, r, width=0.14, sides=12, spokes=6):
        """Spoked wheel in the x-y plane."""
        for i in range(sides):
            a, b = (2 * math.pi * k / sides for k in (i, i + 1))
            for ra, sign in ((r, 1), (r * 0.86, -1)):
                pts = [(x + ra * math.cos(t), y + ra * math.sin(t), z + dz)
                       for t, dz in ((a, -width / 2), (b, -width / 2), (b, width / 2), (a, width / 2))]
                self.face(mat, pts, (sign * math.cos((a + b) / 2), sign * math.sin((a + b) / 2), 0))
            for sign in (-1, 1):
                pts = [(x + ra * math.cos(t), y + ra * math.sin(t), z + sign * width / 2)
                       for ra, t in ((r * 0.86, a), (r, a), (r, b), (r * 0.86, b))]
                self.face(mat, pts, (0, 0, sign))
        for i in range(spokes // 2):
            t = math.pi * i / (spokes // 2)
            dx, dy = math.cos(t) * r * 0.9, math.sin(t) * r * 0.9
            self.beam(mat, (x - dx, y - dy, z), (x + dx, y + dy, z), 0.05, 0.07)


def spread(count, start, end):
    """`count` positions evenly placed between two ends, half a step in from each."""
    step = (end - start) / count
    return [start + step * (i + 0.5) for i in range(count)]


# --- GLB ---
def write_glb(groups, node_name, colors):
    """glTF 2.0: one node, one primitive per material, flat normals; UVs only for textured brick."""
    binary, views, accessors, primitives, materials = bytearray(), [], [], [], []

    def add(data, target, component, count, kind, **extra):
        views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data), 'target': target})
        binary.extend(data)
        accessors.append({'bufferView': len(views) - 1, 'componentType': component, 'count': count, 'type': kind, **extra})
        return len(accessors) - 1
    for name, rows in sorted(groups.items()):
        pos, nrm, uvs, flat = bytearray(), bytearray(), bytearray(), []
        for (a, b, c), uv in rows:
            u, v = [b[k] - a[k] for k in range(3)], [c[k] - a[k] for k in range(3)]
            n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
            length = math.sqrt(sum(k * k for k in n)) or 1.0
            for p, t in zip((a, b, c), uv):
                pos += struct.pack('<3f', *p)
                nrm += struct.pack('<3f', *(k / length for k in n))
                uvs += struct.pack('<2f', *t)
                flat.append(p)
        count = len(flat)
        attributes = {
            'POSITION': add(pos, 34962, 5126, count, 'VEC3', min=[round(min(p[k] for p in flat), 6) for k in range(3)],
                            max=[round(max(p[k] for p in flat), 6) for k in range(3)]),
            'NORMAL': add(nrm, 34962, 5126, count, 'VEC3')}
        if name in TEXTURED:
            attributes['TEXCOORD_0'] = add(uvs, 34962, 5126, count, 'VEC2')
        indices = add(struct.pack(f'<{count}I', *range(count)), 34963, 5125, count, 'SCALAR')
        color, rough, metal = colors[name]
        materials.append({'name': name, 'pbrMetallicRoughness': {
            'baseColorFactor': [*color, 1.0], 'metallicFactor': metal, 'roughnessFactor': rough}})
        primitives.append({'attributes': attributes, 'indices': indices, 'material': len(materials) - 1, 'mode': 4})
    doc = {'asset': {'version': '2.0', 'generator': 'map/assets/town/landmark_kit.py'}, 'scene': 0,
           'scenes': [{'nodes': [0]}], 'nodes': [{'name': node_name, 'mesh': 0}],
           'meshes': [{'name': node_name, 'primitives': primitives}], 'materials': materials,
           'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(binary)}]}
    js = json.dumps(doc, separators=(',', ':'), sort_keys=True).encode()
    js += b' ' * (-len(js) % 4)
    return (struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(binary)) + struct.pack('<II', len(js), 0x4E4F534A)
            + js + struct.pack('<II', len(binary), 0x004E4942) + bytes(binary))


def main(folder, build):
    """Run a landmark's build.py: write model.glb and refresh hash, triangles, materials in asset.json."""
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, help='write the model elsewhere and leave asset.json alone')
    args = parser.parse_args()
    model = Model()
    build(model)
    meta_path = Path(folder) / 'asset.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    glb = write_glb(model.groups, f"static/asset/{meta['id']}", palette())
    (args.out or Path(folder) / 'model.glb').write_bytes(glb)
    triangles = sum(len(rows) for rows in model.groups.values())
    if not args.out:
        meta['model'].update(sha256=hashlib.sha256(glb).hexdigest(), triangles=triangles)
        meta['materials'] = sorted(model.groups)
        text = json.dumps(meta, ensure_ascii=False, indent=2) + '\n'
        meta_path.write_text(text, encoding='utf-8', newline='\n')
    print(meta['id'], triangles, 'triangles', len(glb), 'bytes')
