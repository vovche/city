"""Masonry for the Old Castle: faces with openings that have depth, smooth towers, GLB export.

Map metres throughout: x east, y up (heights of the city map), z south; a model is moved to its
origin on export. `Mesh.full` is False while the simple model for the distance is built: openings
become flat dark panes there and small parts are left out. Texture coordinates are metres along the
wall and down it. Deterministic, standard library only.
"""
import math

STONE = 'stone_rubble__968e7c'
STONE_DARK = 'stone_rubble__7f7869'
STONE_PALE = 'stone_rubble__aaa392'
BRICK = 'brick_old__97604a'
WHITE = 'plaster_worn__d8d2c2'
SHINGLE = 'wood_shingle__6d6862'
SHINGLE_DARK = 'wood_shingle__564e47'
SHINGLE_OLD = 'wood_shingle__3a3835'     # the big roof of the New East tower, nearly black in the rain
WOOD = 'wood_raw__5b4838'
PLANKS = 'wood_planks__6b5643'
SLAB = 'stone_plinth__8d897d'
TRIM = 'stone_plinth__bdb6a4'
DARK = 'plain__15130f'
IRON = 'metal_painted__1b1b1d'
UP, DOWN = (0.0, 1.0, 0.0), (0.0, -1.0, 0.0)


def lerp(a, b, t):
    return tuple(p + (q - p) * t for p, q in zip(a, b))


def unit(v):
    n = math.sqrt(sum(k * k for k in v)) or 1.0
    return tuple(k / n for k in v)


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def area2(ring):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))


def triangulate(ring):
    """Ear clipping of a simple (x, z) polygon."""
    pts = list(ring) if area2(ring) > 0 else list(reversed(ring))
    turn = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    out = []
    while len(pts) > 3:
        for i in range(len(pts)):
            a, b, c = pts[i - 1], pts[i], pts[(i + 1) % len(pts)]
            if abs(turn(a, b, c)) <= 1e-9:
                del pts[i]
                break
            if turn(a, b, c) < 0 or any(turn(a, b, p) > 1e-9 and turn(b, c, p) > 1e-9 and turn(c, a, p) > 1e-9
                                        for p in pts if p not in (a, b, c)):
                continue
            out.append((a, b, c))
            del pts[i]
            break
        else:
            raise ValueError('polygon is not simple')
    return out + [tuple(pts)]


class Hole:
    """An opening in a face: `s` metres right of the middle, sill `y`, `arch` = rise of a curved top.

    back: 'dark' (closed at `deep`), 'open' (a way through a thin shell) or a material name."""

    def __init__(self, s, y, w, h, arch=0.0, back='dark', deep=0.5, trim=None, pointed=False, sill=False, ring=0.18):
        self.s, self.y, self.w, self.h, self.arch, self.back = s, y, w, h, arch, back
        self.deep, self.trim, self.pointed, self.sill, self.ring = deep, trim, pointed, sill, ring

    def top(self, grow=0.0, steps=6):
        """Curve over the opening from the right springing to the left one."""
        half, spring = self.w / 2 + grow, self.y + self.h - self.arch
        if not self.arch:
            return [(self.s + half, spring + grow), (self.s - half, spring + grow)]
        rise, out = self.arch + grow, []
        for i in range(steps + 1):
            t = i / steps
            if self.pointed:
                x = 1 - 2 * t
                out.append((self.s + half * x, spring + rise * (1 - abs(x) ** 1.7)))
            else:
                out.append((self.s + half * math.cos(math.pi * t), spring + rise * math.sin(math.pi * t)))
        return out


class Mesh:
    FAR_ARCH = 4           # straight pieces in half an arch of the light model

    def __init__(self, full=True):
        self.full, self.groups, self.solids, self.decks, self.stops = full, {}, [], [], []
        self.bushes = []                                   # x, z, height: planted by the generator

    # --- faces ---
    def face(self, mat, pts, out, uvs=None, normals=None):
        """Convex face turned towards `out`; flat unless `normals` are given."""
        n = [0.0, 0.0, 0.0]
        for a, b in zip(pts, pts[1:] + pts[:1]):
            n[0] += (a[1] - b[1]) * (a[2] + b[2])
            n[1] += (a[2] - b[2]) * (a[0] + b[0])
            n[2] += (a[0] - b[0]) * (a[1] + b[1])
        if sum(k * k for k in n) < 1e-12:
            return
        n = unit(n)
        if sum(p * q for p, q in zip(n, out)) < 0:
            n = tuple(-k for k in n)
            pts = pts[::-1]
            uvs = uvs and uvs[::-1]
            normals = normals and normals[::-1]
        uvs = uvs or [self.lay(p, n) for p in pts]
        normals = normals or [n] * len(pts)
        rows = self.groups.setdefault(mat, [])
        for i in range(1, len(pts) - 1):
            rows.append(tuple((pts[k], normals[k], uvs[k]) for k in (0, i, i + 1)))

    @staticmethod
    def lay(p, n):
        flat = math.hypot(n[0], n[2])
        if flat < 0.2:
            return p[0], p[2]
        return (p[0] * n[2] - p[2] * n[0]) / flat, -p[1] / max(flat, 0.35)

    def panel(self, mat, a, b, y0, y1, holes=(), a1=None, b1=None, u0=0.0, axis=None, edge=None):
        """A wall between the (x, z) points a (left, seen from outside) and b; a1, b1 are its upper
        corners when it leans. `axis`: centre of a round tower, for smooth shading."""
        a1, b1 = a1 or a, b1 or b
        width = math.dist(a, b)
        if width < 1e-6 or y1 - y0 < 1e-6:
            return
        d = ((b[0] - a[0]) / width, (b[1] - a[1]) / width)
        n = (-d[1], 0.0, d[0])
        axis = axis if self.full else None

        def at(s, y, o=0.0):
            t = (y - y0) / (y1 - y0)
            left, right = lerp(a, a1, t), lerp(b, b1, t)
            x, z = lerp(left, right, s / width + 0.5)
            return x + n[0] * o, y, z + n[2] * o

        def emit(ring, material=mat, o=0.0):
            pts = [at(s, y, o) for s, y in ring]
            normals = [unit((p[0] - axis[0], 0.0, p[2] - axis[1])) for p in pts] if axis else None
            self.face(material, pts, n, [(u0 + s, -y) for s, y in ring], normals)

        def split(s0, s1, low, high, inside):
            if not inside:
                emit([(s0, low), (s1, low), (s1, high), (s0, high)])
                return
            if len(inside) > 1:
                rows = sorted(inside, key=lambda h: h.y)
                for k in range(1, len(rows)):
                    cut = max(h.y + h.h for h in rows[:k])
                    if cut <= rows[k].y + 1e-6:
                        cut = (cut + rows[k].y) / 2
                        split(s0, s1, low, cut, rows[:k])
                        split(s0, s1, cut, high, rows[k:])
                        return
                rows = sorted(inside, key=lambda h: h.s)
                for k in range(1, len(rows)):
                    cut = max(h.s + h.w / 2 for h in rows[:k])
                    if cut <= rows[k].s - rows[k].w / 2 + 1e-6:
                        cut = (cut + rows[k].s - rows[k].w / 2) / 2
                        split(s0, cut, low, high, rows[:k])
                        split(cut, s1, low, high, rows[k:])
                        return
                raise ValueError(f'openings overlap at {a} {[(h.s, h.y) for h in inside]}')
            h = inside[0]
            left, right = h.s - h.w / 2, h.s + h.w / 2
            if left < s0 or right > s1 or h.y < low - 1e-6 or h.y + h.h > high + 1e-6:
                raise ValueError(f'opening outside its wall at {a}: {h.s, h.y, h.w, h.h} in {s0, s1, low, high}')
            emit([(s0, low), (left, low), (left, high), (s0, high)])
            emit([(right, low), (s1, low), (s1, high), (right, high)])
            if h.y > low + 1e-6:
                emit([(left, low), (right, low), (right, h.y), (left, h.y)])
            curve = h.top()
            for p, q in zip(curve, curve[1:]):
                emit([(p[0], p[1]), (p[0], high), (q[0], high), (q[0], q[1])])
        if not self.full:
            emit([(-width / 2, y0), (width / 2, y0), (width / 2, y1), (-width / 2, y1)])
            for h in holes:
                if h.w * h.h > 0.3:
                    emit([(h.s - h.w / 2, h.y), (h.s + h.w / 2, h.y)] + h.top(steps=self.FAR_ARCH),
                         DARK if h.back in ('dark', 'open') else h.back, 0.04)
            return
        split(-width / 2, width / 2, y0, y1, list(holes))
        for h in holes:
            left, right = h.s - h.w / 2, h.s + h.w / 2
            loop = [(left, h.y), (right, h.y)] + h.top()
            for p, q in zip(loop, loop[1:] + loop[:1]):
                if math.dist(p, q) < 1e-6:
                    continue
                mid = ((p[0] + q[0]) / 2 - h.s, (p[1] + q[1]) / 2 - h.y - h.h / 2)
                side = (q[1] - p[1], p[0] - q[0])
                if side[0] * mid[0] + side[1] * mid[1] > 0:
                    side = (-side[0], -side[1])
                out = (d[0] * side[0], side[1], d[1] * side[0])
                self.face(edge or mat, [at(*p), at(*q), at(*q, -h.deep), at(*p, -h.deep)], out)
            if h.back != 'open':
                emit(loop, DARK if h.back == 'dark' else h.back, -h.deep + 0.01)
            if h.trim:
                self.trim(emit, at, h, d, n, h.ring)

    def trim(self, emit, at, h, d, n, grow=0.18, o=0.06):
        inner = [(h.s + h.w / 2, h.y)] + h.top() + [(h.s - h.w / 2, h.y)]
        outer = [(h.s + h.w / 2 + grow, h.y)] + h.top(grow) + [(h.s - h.w / 2 - grow, h.y)]
        for k in range(len(inner) - 1):
            emit([inner[k], outer[k], outer[k + 1], inner[k + 1]], h.trim, o)
            p, q = outer[k], outer[k + 1]
            side = (q[1] - p[1], p[0] - q[0])
            self.face(h.trim, [at(*p), at(*q), at(*q, o), at(*p, o)], (d[0] * side[0], side[1], d[1] * side[0]))
        if h.sill:
            low = h.y - 0.16
            left, right = h.s - h.w / 2 - grow - 0.08, h.s + h.w / 2 + grow + 0.08
            emit([(left, low), (right, low), (right, h.y), (left, h.y)], h.trim, o + 0.06)
            self.face(h.trim, [at(left, h.y), at(right, h.y), at(right, h.y, o + .06), at(left, h.y, o + .06)], UP)

    def lid(self, mat, ring, y, out=UP):
        """Flat or sloping polygon; y is a height or a function of (x, z)."""
        high = y if callable(y) else lambda x, z: y
        for tri in triangulate(list(ring)):
            self.face(mat, [(x, high(x, z), z) for x, z in tri], out)

    def box(self, mat, centre, along, half, across, y0, y1, top=None, bottom=False):
        """Upright box: `along` is the unit direction of its length."""
        (cx, cz), (dx, dz) = centre, along
        ring = [(cx + dx * u * half - dz * v * across, cz + dz * u * half + dx * v * across)
                for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            self.panel(mat, a, b, y0, y1)
        self.lid(top or mat, ring, y1)
        if bottom:
            self.lid(mat, ring, y0, DOWN)
        return ring

    def beam(self, mat, a, b, width=0.16, height=None):
        """Bar between two points, `height` in the vertical plane."""
        height = height or width
        d = unit(tuple(q - p for p, q in zip(a, b)))
        side = unit((-d[2], 0.0, d[0])) if abs(d[1]) < 0.999 else (1.0, 0.0, 0.0)
        up = cross(side, d)
        at = lambda p, u, v: tuple(p[k] + side[k] * u * width / 2 + up[k] * v * height / 2 for k in range(3))
        loop = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        for (u0, v0), (u1, v1) in zip(loop, loop[1:] + loop[:1]):
            out = tuple(side[k] * (u0 + u1) + up[k] * (v0 + v1) for k in range(3))
            self.face(mat, [at(a, u0, v0), at(b, u0, v0), at(b, u1, v1), at(a, u1, v1)], out)
        for p, sign in ((a, -1), (b, 1)):
            self.face(mat, [at(p, u, v) for u, v in loop], tuple(sign * k for k in d))

    # --- what a walker meets ---
    def solid(self, a, b, half, y0, y1):
        """A straight piece of wall from a to b, `half` to either side."""
        length = math.dist(a, b)
        n = (-(b[1] - a[1]) / length * half, (b[0] - a[0]) / length * half)
        self.solids.append([round(v, 2) for p, s in ((a, 1), (b, 1), (b, -1), (a, -1))
                            for v in (p[0] + n[0] * s, p[1] + n[1] * s)] + [round(y0, 2), round(y1, 2)])

    def round_solid(self, centre, r, y0, y1):
        """An octagon out of four boxes."""
        for k in range(4):
            c, s = math.cos(math.pi * k / 4), math.sin(math.pi * k / 4)
            self.solid((centre[0] - c * r, centre[1] - s * r), (centre[0] + c * r, centre[1] + s * r),
                       r * 0.414, y0, y1)

    def deck(self, half, *points):
        """A way over the ground: [x, z, y] along its middle."""
        self.decks.append([half] + [round(v, 2) for p in points for v in p])

    def car_stop(self, a, b, y):
        """Bollards or a chain from a to b: walkers pass, cars do not. Twice, for the game reads the
        stops of a footbridge in pairs."""
        self.solid(a, b, 0.3, y - 0.5, y + 1.2)
        row = self.solids.pop()
        self.stops += [row, list(row)]
