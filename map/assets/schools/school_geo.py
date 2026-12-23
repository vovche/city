"""Geometry of a typical 1970s Soviet secondary school (silicate brick), pure Python (no bpy).

Plan (Ш-shape seen from above):
  main classroom block  x[-33,33] y[-7.5,7.5], 3 storeys, classrooms face the street (-Y);
  entrance block        x[-9,9]   y[-15.5,-7.5], 2 storeys, glazed lobby, canopy, letters «ШКОЛА»;
  canteen/assembly wing x[-33,-15] y[7.5,28], 2 tall storeys;
  gym wing              x[15,33]  y[7.5,37], one 8 m hall with glass-block windows;
  two stair towers on the courtyard side; a mosaic panel on the west gable.
Frame: +Z up, origin at ground centre of the main block. Units: metres.
"""
import math
import random

R = random.Random(1975)

FH = 3.6           # classroom storey height
PL = 0.6           # ground floor level above grade
T = 0.51           # brick wall thickness (2 bricks)
MAIN_TOP = PL + 3 * FH          # 11.4
MAIN_PAR = MAIN_TOP + 0.8       # 12.2


def zf(f):
    return PL + f * FH


# ---------------------------------------------------------------- geometry store
STORES = {'building': {}, 'scene': {}}
CUR = ['building']


def add_face(mat, pts, center=None):
    """Append a polygon; if `center` is given, wind it so the normal points away from it."""
    if center is not None:
        nx = ny = nz = 0.0
        for i, a in enumerate(pts):
            b = pts[(i + 1) % len(pts)]
            nx += (a[1] - b[1]) * (a[2] + b[2])
            ny += (a[2] - b[2]) * (a[0] + b[0])
            nz += (a[0] - b[0]) * (a[1] + b[1])
        fc = [sum(p[k] for p in pts) / len(pts) for k in range(3)]
        if nx * (fc[0] - center[0]) + ny * (fc[1] - center[1]) + nz * (fc[2] - center[2]) < 0:
            pts = pts[::-1]
    v, f = STORES[CUR[0]].setdefault(mat, ([], []))
    i = len(v)
    v.extend(pts)
    f.append(tuple(range(i, i + len(pts))))


def box(mat, x0, x1, y0, y1, z0, z1):
    x0, x1 = sorted((x0, x1))
    y0, y1 = sorted((y0, y1))
    z0, z1 = sorted((z0, z1))
    if x1 - x0 < 1e-4 or y1 - y0 < 1e-4 or z1 - z0 < 1e-4:
        return
    c = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    p = {(i, j, k): ((x0, x1)[i], (y0, y1)[j], (z0, z1)[k]) for i in (0, 1) for j in (0, 1) for k in (0, 1)}
    for q in ((0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)), ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)), \
             ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)), ((0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)), \
             ((0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)), ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)):
        add_face(mat, [p[c_] for c_ in q], c)


def solid(mat, rings):
    """Convex prism from a list of equal-length vertex rings (bottom -> top)."""
    allp = [p for r in rings for p in r]
    c = tuple(sum(p[k] for p in allp) / len(allp) for k in range(3))
    add_face(mat, list(rings[0]), c)
    add_face(mat, list(rings[-1]), c)
    for ra, rb in zip(rings, rings[1:]):
        n = len(ra)
        for i in range(n):
            j = (i + 1) % n
            add_face(mat, [ra[i], ra[j], rb[j], rb[i]], c)


def beam(mat, a, b, w):
    """Square-section bar from point a to point b."""
    d = [b[k] - a[k] for k in range(3)]
    ln = math.sqrt(sum(x * x for x in d)) or 1.0
    d = [x / ln for x in d]
    up = (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0)
    s = (d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0])
    sl = math.sqrt(sum(x * x for x in s))
    s = [x / sl for x in s]
    t = (s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0])
    h = w / 2
    ring = lambda e: [tuple(e[k] + s[k] * i * h + t[k] * j * h for k in range(3))
                      for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    solid(mat, [ring(a), ring(b)])


def cyl(mat, cx, cy, r, z0, z1, seg=10):
    ring = lambda z: [(cx + r * math.cos(2 * math.pi * i / seg), cy + r * math.sin(2 * math.pi * i / seg), z)
                      for i in range(seg)]
    solid(mat, [ring(z0), ring(z1)])


class Face:
    """Vertical wall plane. u runs to the viewer's right, d is depth into the building, n is outward."""

    def __init__(self, x, y, nx, ny, length):
        self.x, self.y, self.nx, self.ny, self.len = x, y, nx, ny, length
        self.tx, self.ty = -ny, nx

    def pt(self, u, d):
        return self.x + self.tx * u - self.nx * d, self.y + self.ty * u - self.ny * d

    def box(self, mat, u0, u1, d0, d1, z0, z1):
        ax, ay = self.pt(u0, d0)
        bx, by = self.pt(u1, d1)
        box(mat, ax, bx, ay, by, z0, z1)

    def disc(self, mat, u, z, r, depth, seg=12, d0=0.0):
        """Disc proud of the wall, facing outward."""
        x, y = self.pt(u, d0)
        ring = lambda e: [(x + self.tx * r * math.cos(2 * math.pi * i / seg) + self.nx * e,
                           y + self.ty * r * math.cos(2 * math.pi * i / seg) + self.ny * e,
                           z + r * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
        solid(mat, [ring(0.0), ring(depth)])


# ---------------------------------------------------------------- walls and openings
def wall(F, u0, u1, z0, z1, ops, mat='brick', t=T):
    """Wall slab with rectangular openings (u0, u1, z0, z1), split into horizontal rows."""
    zs = sorted({z0, z1, *[o[2] for o in ops], *[o[3] for o in ops]})
    zs = [z for z in zs if z0 <= z <= z1]
    for za, zb in zip(zs, zs[1:]):
        cuts = sorted((o[0], o[1]) for o in ops if o[2] <= za + 1e-6 and o[3] >= zb - 1e-6)
        u = u0
        for a, b in cuts:
            if a > u:
                F.box(mat, u, a, 0, t, za, zb)
            u = max(u, b)
        if u < u1:
            F.box(mat, u, u1, 0, t, za, zb)


WALL_IN = {'class': ['wall_mint', 'wall_cream', 'wall_blue', 'wall_mint'],
           'corr': ['wall_mint', 'wall_cream'], 'hall': ['wall_cream'], 'office': ['wall_cream', 'wall_blue']}


def interior(F, u0, u1, z0, z1, rng, kind, t=T):
    d = t + 1.2
    F.box(rng.choice(WALL_IN[kind]), u0 - 0.8, u1 + 0.8, d, d + 0.03, z0 - 0.7, z1 + 0.4)
    F.box('sill_white', u0 - 0.05, u1 + 0.05, 0.21, t + 0.14, z0 - 0.06, z0)
    if kind == 'hall':   # assembly hall: heavy velvet curtains with a valance
        F.box('curtain_red', u0 - 0.1, u0 + 0.55, t + 0.25, t + 0.32, z0 - 0.3, z1 + 0.3)
        F.box('curtain_red', u1 - 0.55, u1 + 0.1, t + 0.25, t + 0.32, z0 - 0.3, z1 + 0.3)
        F.box('curtain_red', u0 - 0.1, u1 + 0.1, t + 0.2, t + 0.25, z1 - 0.45, z1 + 0.3)
        return
    c = rng.random()
    if c < 0.55:
        mat = rng.choice(['curtain_white', 'curtain_white', 'curtain_beige'])
        w = rng.uniform(0.25, 0.45)
        F.box(mat, u0 - 0.1, u0 + w, t + 0.22, t + 0.26, z0 - 0.1, z1 + 0.2)
        F.box(mat, u1 - w, u1 + 0.1, t + 0.22, t + 0.26, z0 - 0.1, z1 + 0.2)
    elif c < 0.8:        # roller blind, partly down
        F.box('blind', u0, u1, t + 0.18, t + 0.2, z1 - (z1 - z0) * rng.uniform(0.15, 0.6), z1)
    if kind in ('class', 'corr', 'office') and rng.random() < 0.45:
        for _ in range(rng.randint(1, 3)):
            u = rng.uniform(u0 + 0.25, u1 - 0.25)
            h = rng.uniform(0.2, 0.45)
            F.box('pot', u - 0.08, u + 0.08, t - 0.12, t + 0.04, z0, z0 + 0.15)
            F.box('plant', u - 0.14, u + 0.14, t - 0.17, t + 0.09, z0 + 0.15, z0 + 0.15 + h)


def window(F, u0, u1, z0, z1, frame, rng, kind='class', n=None, frost=False, grille=False, t=T):
    w, f0, f1 = 0.065, 0.12, 0.2
    F.box(frame, u0, u1, f0, f1, z0, z0 + w)
    F.box(frame, u0, u1, f0, f1, z1 - w, z1)
    F.box(frame, u0, u0 + w, f0, f1, z0, z1)
    F.box(frame, u1 - w, u1, f0, f1, z0, z1)
    n = n or max(2, round((u1 - u0) / 0.75))
    xs = [u0 + (u1 - u0) * i / n for i in range(n + 1)]
    for x in xs[1:-1]:
        F.box(frame, x - w / 2, x + w / 2, f0, f1, z0, z1)
    zt = z0 + (z1 - z0) * 0.74 if z1 - z0 > 1.3 else None
    if zt:
        F.box(frame, u0, u1, f0, f1, zt - w / 2, zt + w / 2)
    g = 'glass_frost' if frost else 'glass'
    o = rng.randrange(n) if (not frost and zt and rng.random() < 0.04) else None
    if o is None:
        F.box(g, u0, u1, 0.155, 0.165, z0, z1)
    else:        # one sash open: the room shows through
        F.box(g, u0, xs[o], 0.155, 0.165, z0, zt)
        F.box(g, xs[o + 1], u1, 0.155, 0.165, z0, zt)
        F.box(g, u0, u1, 0.155, 0.165, zt, z1)
    F.box('galv', u0 - 0.06, u1 + 0.06, -0.08, 0.12, z0 - 0.04, z0)
    if not frost:
        interior(F, u0, u1, z0, z1, rng, kind, t)
    if grille:
        for i in range(int((u1 - u0) / 0.15) + 1):
            x = u0 + 0.06 + i * 0.15
            if x < u1 - 0.03:
                F.box('metal_dark', x - 0.012, x + 0.012, -0.1, -0.075, z0, z1)
        for z in (z0 + 0.05, (z0 + z1) / 2, z1 - 0.05):
            F.box('metal_dark', u0 - 0.03, u1 + 0.03, -0.11, -0.085, z - 0.015, z + 0.015)


def door(F, u0, u1, z0, z1, mat='door_metal', leaves=1, canopy=True):
    F.box('metal_dark', u0 - 0.06, u1 + 0.06, 0.05, 0.12, z0, z1 + 0.06)
    F.box(mat, u0, u1, 0.12, 0.17, z0, z1)
    for i in range(leaves):
        a = u0 + (u1 - u0) * i / leaves
        b = u0 + (u1 - u0) * (i + 1) / leaves
        F.box('metal_dark', a + 0.05, b - 0.05, 0.09, 0.12, z0 + 0.05, z1 - 0.05)
        hu = b - 0.15 if i == 0 else a + 0.15
        F.box('galv', hu - 0.02, hu + 0.02, 0.0, 0.09, z0 + 0.95, z0 + 1.15)
    if canopy:
        F.box('band', u0 - 0.6, u1 + 0.6, -1.2, 0, z1 + 0.35, z1 + 0.5)
        F.box('galv', u0 - 0.62, u1 + 0.62, -1.22, -1.15, z1 + 0.3, z1 + 0.55)
    F.box('step', u0 - 0.5, u1 + 0.5, -1.1, 0, 0, max(z0, 0.02))


def downpipe(F, u, ztop):
    F.box('galv', u - 0.06, u + 0.06, -0.2, -0.08, 0.25, ztop - 0.35)
    F.box('galv', u - 0.15, u + 0.15, -0.3, -0.04, ztop - 0.6, ztop - 0.3)
    F.box('galv', u - 0.07, u + 0.07, -0.45, -0.08, 0.1, 0.25)
    for z in range(2, int(ztop) - 1, 3):
        F.box('metal_dark', u - 0.09, u + 0.09, -0.2, 0.0, z, z + 0.04)


def ac_unit(F, u, z):
    F.box('ac_white', u - 0.4, u + 0.4, -0.32, -0.02, z, z + 0.55)
    F.disc('vent_dark', u, z + 0.28, 0.19, 0.005, 10, d0=-0.32)
    F.box('metal_dark', u - 0.38, u - 0.34, -0.3, 0, z - 0.12, z)
    F.box('metal_dark', u + 0.34, u + 0.38, -0.3, 0, z - 0.12, z)


def plinth_and_cap(F, u0, u1, ztop, t=T, mat_cap='galv'):
    F.box('plinth', u0, u1, -0.04, 0.0, 0.0, PL)
    F.box(mat_cap, u0 - 0.06, u1 + 0.06, -0.07, t + 0.03, ztop, ztop + 0.06)


def roof(x0, x1, y0, y1, ztop, rng, patches=6):
    box('roof', x0 + T, x1 - T, y0 + T, y1 - T, ztop - 0.3, ztop)
    for _ in range(patches):
        px = rng.uniform(x0 + 1, x1 - 4)
        py = rng.uniform(y0 + 1, y1 - 3)
        box('roof_patch', px, px + rng.uniform(1, 3.5), py, py + rng.uniform(0.8, 2.5), ztop, ztop + 0.01)
