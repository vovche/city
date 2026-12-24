"""What the landmark kit lacks for small things: turned parts, boards, pipes, logs, a fine contact shade.

Frame of a thing: metres, +y up, y = 0 the ground, its front looks to -z. Parts that stand in the ground reach
FOOT below it, because yards slope.
"""
import math
from contextlib import contextmanager

from kit import Model, paint
from mesh import SURFACES, shade

FOOT = -.25
# Skin of a greenhouse: glass that the shader of the things makes milky.
SURFACES.setdefault('glass_film', ((1, 1, 1), .35, 0))
PLANK_M = 1 / 9          # one board of the scan `wood_planks`

# Paint as it looks after ten summers.
BLUE, SKY, GREEN, MINT = '#41719f', '#7ba5c0', '#44704c', '#8fb39a'
YELLOW, WHITE, RED, ORANGE = '#d8b348', '#dbd8cf', '#a8473a', '#c47a3c'
BROWN, GREY, IRON, RUST = '#70503a', '#8d9294', '#3c4042', '#7b5440'


def metal(colour):
    return paint('metal_painted', colour)


def wood(colour):
    return paint('wood_planks', colour)


RAW = wood('#8a7f70')        # wood that nobody paints
OLD = wood('#6d6357')
LOG_END = paint('plaster_smooth', '#c0a077')
BARK = paint('plaster_worn', '#6a5a4b')
RUBBER = paint('plaster_smooth', '#2e2e2f')
DARK = paint('plaster_smooth', '#1f1d1b')
LEAF = paint('plaster_smooth', '#5f8a45')
CONCRETE = paint('concrete_raw')
SLATE = paint('roof_slate')
SOIL = paint('soil_garden')


def hashed(*numbers):
    """0..1, the same for the same numbers."""
    h = 2166136261
    for n in numbers:
        h = ((h ^ (int(n) & 0xffffffff)) * 16777619) & 0xffffffff
        h ^= h >> 13
    h = (h * 1274126177) & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffffff) / 4294967296


class Thing(Model):
    def __init__(self, full=True):
        super().__init__(full)
        self.frame = None

    @contextmanager
    def turned(self, x=0.0, y=0.0, z=0.0, yaw=0.0, pitch=0.0, roll=0.0, size=1.0):
        """Everything inside is turned (radians; roll about z, then pitch about x, then yaw about y) and moved."""
        cy, sy, cp, sp, cr, sr = (f(a) for a in (yaw, pitch, roll) for f in (math.cos, math.sin))

        def turn(p):
            a, b, c = p
            a, b = a * cr - b * sr, a * sr + b * cr
            b, c = b * cp - c * sp, b * sp + c * cp
            return (a * cy + c * sy, b, -a * sy + c * cy)
        before, self.frame = self.frame, None
        outer = before or (lambda p, move: p)

        def frame(p, move):
            a, b, c = turn(p)
            return outer((a * size + x, b * size + y, c * size + z) if move else (a, b, c), move)
        self.frame = frame
        yield
        self.frame = before

    def face(self, mat, pts, out, uvs=None, normals=None):
        if self.frame:
            # Texture coordinates stay those of the part itself.
            if uvs is None:
                uvs = flat_uvs(pts, out)
            pts = [self.frame(p, True) for p in pts]
            out = self.frame(out, False)
            normals = normals and [self.frame(n, False) for n in normals]
        super().face(mat, pts, out, uvs, normals)

    def board(self, mat, a, b, width, thick=.025, up=(0, 1, 0), caps=True, plank=None):
        """One board from a to b with the grain along it and one plank of the scan across; `up` = its broad side."""
        length = math.dist(a, b)
        d = tuple((q - p) / length for p, q in zip(a, b))
        if abs(dot3(d, up)) > .99:
            up = (0, 0, -1)
        side = cross(up, d)
        n = math.sqrt(sum(c * c for c in side)) or 1
        side = tuple(c / n for c in side)
        top = cross(d, side)
        at = lambda p, u, v: tuple(p[k] + side[k] * u * width / 2 + top[k] * v * thick / 2 for k in range(3))  # noqa: E731
        plank = plank if plank is not None else int(hashed(a[0] * 97, a[1] * 89, a[2] * 83, b[0] * 31) * 9)
        u0, u1 = plank * PLANK_M + .012, (plank + 1) * PLANK_M - .012
        v0 = hashed(plank, a[1] * 100, a[0] * 100)
        uv = [(u0, v0), (u1, v0), (u1, v0 + length), (u0, v0 + length)]
        sides = [((-1, 1), (1, 1), top), ((1, -1), (-1, -1), tuple(-c for c in top))]
        if thick > .012:
            sides += [((1, 1), (1, -1), side), ((-1, -1), (-1, 1), tuple(-c for c in side))]
        else:
            sides = sides[:1]
        for (u, v), (s, t), out in sides:
            self.face(mat, [at(a, u, v), at(a, s, t), at(b, s, t), at(b, u, v)], out, uv)
        if caps and thick > .012:
            for p, s in ((a, -1), (b, 1)):
                self.face(mat, [at(p, -1, -1), at(p, 1, -1), at(p, 1, 1), at(p, -1, 1)], tuple(s * c for c in d),
                          [(u0, v0), (u1, v0), (u1, v0 + thick), (u0, v0 + thick)])

    def pipe(self, mat, points, r=.022, sides=5, caps=False):
        """Round pipe through the points; far away a strip with two sides."""
        if not self.full:
            for a, b in zip(points, points[1:]):
                self.strip(mat, a, b, r * 2.4)
            return
        rings, length = [], 0.0
        side = None
        for i, p in enumerate(points):
            before = unit3(sub3(p, points[i - 1])) if i else None
            after = unit3(sub3(points[i + 1], p)) if i + 1 < len(points) else None
            d = unit3(tuple(x + y for x, y in zip(before or after, after or before)))
            if side is None:
                side = unit3(cross((0, 1, 0), d)) if abs(d[1]) < .95 else unit3(cross((1, 0, 0), d))
            side = unit3(sub3(side, tuple(dot3(side, d) * c for c in d)))
            other = cross(d, side)
            stretch = 1 / max(.5, dot3(d, after or before))
            length += math.dist(p, points[i - 1]) if i else 0
            ring = []
            for k in range(sides):
                t = 2 * math.pi * k / sides
                n = tuple(side[j] * math.cos(t) + other[j] * math.sin(t) for j in range(3))
                ring.append((tuple(p[j] + n[j] * r * (stretch if i and after else 1) for j in range(3)), n))
            rings.append((ring, length))
        for (low, v0), (high, v1) in zip(rings, rings[1:]):
            for k in range(sides):
                j = (k + 1) % sides
                mid = tuple(low[k][1][q] + low[j][1][q] for q in range(3))
                u0, u1 = k * r * 6.28 / sides, (k + 1) * r * 6.28 / sides
                self.face(mat, [low[k][0], low[j][0], high[j][0], high[k][0]], mid,
                          [(u0, -v0), (u1, -v0), (u1, -v1), (u0, -v1)], [low[k][1], low[j][1], high[j][1], high[k][1]])
        if caps:
            for (ring, _), s in ((rings[0], -1), (rings[-1], 1)):
                a, b = (points[0], points[1]) if s < 0 else (points[-2], points[-1])
                self.face(mat, [p for p, _ in ring], tuple(s * c for c in sub3(b, a)))

    def strip(self, mat, a, b, width):
        """Two crossed ribbons: a pole or a pipe for the far model."""
        d = unit3(sub3(b, a))
        side = unit3(cross((0, 1, 0), d)) if abs(d[1]) < .95 else (1.0, 0.0, 0.0)
        for s in (side, cross(d, side)):
            p = [tuple(q[k] + s[k] * w * width / 2 for k in range(3)) for q, w in ((a, -1), (a, 1), (b, 1), (b, -1))]
            self.face(mat, p, cross(d, s))

    def log(self, a, b, r, sides=7, bark=BARK, end=LOG_END):
        self.pipe(bark, [a, b], r, sides) if self.full else self.bar(bark, a, b, r * 1.8)
        d = unit3(sub3(b, a))
        side = unit3(cross((0, 1, 0), d)) if abs(d[1]) < .95 else (1.0, 0.0, 0.0)
        other = cross(d, side)
        for p, s in ((a, -1), (b, 1)):
            ring = [tuple(p[j] + (side[j] * math.cos(t) + other[j] * math.sin(t)) * r for j in range(3))
                    for t in (2 * math.pi * k / sides for k in range(sides))]
            self.face(end, ring, tuple(s * c for c in d))

    def disc(self, mat, x, y, z, r, sides=10, out=(0, 1, 0)):
        side = unit3(cross((0, 1, 0), out)) if abs(out[1]) < .95 else (1.0, 0.0, 0.0)
        other = cross(out, side)
        self.face(mat, [(x + (side[0] * c + other[0] * s) * r, y + (side[1] * c + other[1] * s) * r, z + (side[2] * c + other[2] * s) * r)
                        for c, s in ((math.cos(2 * math.pi * k / sides), math.sin(2 * math.pi * k / sides)) for k in range(sides))], out)

    def tyre(self, mat, x, y, z, r=.32, wide=.2, hole=.19, sides=12):
        """A tyre lying on its side."""
        k = wide / 2
        self.lathe(mat, x, z, [(r - .035, y), (r, y + k * .5), (r, y + k * 1.5), (r - .035, y + wide), (hole, y + wide)] if self.full
                   else [(r, y), (r, y + wide), (hole, y + wide)], sides)

    def plants(self, x0, x1, z0, z1, y, count, high=.3, colours=(RED, YELLOW, WHITE), seed=1, round_bed=False, leaves=True):
        """A tuft of leaves and a flower per plant. A flower is a small tilted square, a leaf a triangle."""
        for i in range(count if self.full else max(2, count // 4)):
            u, v = hashed(seed, i, 1), hashed(seed, i, 2)
            if round_bed:
                t, q = u * 2 * math.pi, math.sqrt(v)
                u, v = .5 + .5 * q * math.cos(t), .5 + .5 * q * math.sin(t)
            x, z = x0 + (x1 - x0) * u, z0 + (z1 - z0) * v
            tall = high * (.65 + .5 * hashed(seed, i, 3)) * (1 if self.full else 1.05)
            big = 1 if self.full else 1.9
            turn = hashed(seed, i, 4) * 6.28
            for k in range((3 if self.full else 2) if leaves else 0):
                t = turn + k * (2.09 if self.full else 1.57)
                dx, dz = math.cos(t), math.sin(t)
                w = high * .2 * big
                self.face(LEAF, [(x - dz * w - dx * .02, y, z + dx * w - dz * .02), (x + dz * w - dx * .02, y, z - dx * w - dz * .02),
                                 (x + dx * w * 1.15, y + tall * .95, z + dz * w * 1.15)], (dx, .35, dz), normals=[unit3((dx * .5, .9, dz * .5))] * 3)
            colour = colours[int(hashed(seed, i, 5) * len(colours))]
            for k in range(3 if self.full else 1):
                t = turn + 1 + k * 2.09
                fx, fz, fy = x + math.cos(t) * high * .24 * (self.full or 0), z + math.sin(t) * high * .24 * (self.full or 0), y + tall * (1.02 - .12 * k)
                # A petal plate that looks up and outwards, so it shows from the side as well.
                q = high * .12 * big
                side, rise = (-math.sin(t) * q, 0, math.cos(t) * q), (-math.cos(t) * q * .7, q * .7, -math.sin(t) * q * .7)
                self.face(paint('plaster_smooth', colour), [(fx + side[0], fy, fz + side[2]), (fx + rise[0], fy + rise[1], fz + rise[2]),
                                                            (fx - side[0], fy, fz - side[2]), (fx - rise[0], fy - rise[1], fz - rise[2])],
                          (math.cos(t), 1, math.sin(t)), normals=[unit3((math.cos(t) * .4, .9, math.sin(t) * .4))] * 4)


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def dot3(a, b):
    return sum(x * y for x, y in zip(a, b))


def sub3(a, b):
    return tuple(x - y for x, y in zip(a, b))


def unit3(a):
    n = math.sqrt(dot3(a, a)) or 1.0
    return tuple(c / n for c in a)


def flat_uvs(pts, out):
    n = unit3(out)
    t = (1.0, 0.0, 0.0) if abs(n[1]) > .999 else unit3(cross((0, 1, 0), n))
    b = cross(n, t)
    return [(dot3(p, t), -dot3(p, b)) for p in pts]


def fine_shade(groups):
    """The contact shade of the kit works in cells of 15 cm: a thing is blown up until its parts span a few."""
    points = [p for rows in groups.values() for row in rows for p in row[0]]
    span = max(max(p[k] for p in points) - min(p[k] for p in points) for k in range(3))
    cell = min(.12, max(.022, span / 130))
    grow = .15 / cell
    big = {name: [(tuple(tuple(c * grow for c in p) for p in tri), uvs, normals) for tri, uvs, normals in rows]
           for name, rows in groups.items()}
    return shade(big, reach=grow * min(2.5, max(.7, span * .5)))
