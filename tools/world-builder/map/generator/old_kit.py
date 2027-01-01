"""Colours, the plain mesh and the few solids that the old houses are drawn with (see old_houses.py)."""
import math
from types import SimpleNamespace

TRIM, GLASS = 'plaster_worn__e6e1d4', 'glass__20282e'
SOCLE, STONE = 'stone_rubble__8f897c', 'stone_rubble__a59c88'
DOOR, IRON = 'wood_planks__5a3a28', 'metal_painted__26282a'
BRICK, PIPE = 'brick_old__97604a', 'metal_painted__7c7f80'
PASSAGE = 'wood_planks__4a382c'      # the closed gate of a passage
UP, DOWN = (0.0, 1.0, 0.0), (0.0, -1.0, 0.0)


class Flat:
    """A mesh of plain faces for the tiles of a town: openings are panes laid on the wall."""
    full = False

    def __init__(self):
        self.groups = {}

    def face(self, mat, pts, out):
        n = [0.0, 0.0, 0.0]
        for a, b in zip(pts, pts[1:] + pts[:1]):
            n[0] += (a[1] - b[1]) * (a[2] + b[2])
            n[1] += (a[2] - b[2]) * (a[0] + b[0])
            n[2] += (a[0] - b[0]) * (a[1] + b[1])
        if sum(p * q for p, q in zip(n, out)) < 0:
            pts = pts[::-1]
        rows = self.groups.setdefault(mat, [])
        rows.extend((pts[0], pts[i], pts[i + 1]) for i in range(1, len(pts) - 1))

    def panel(self, mat, a, b, y0, y1, holes=(), **_):
        width = math.dist(a, b)
        if width < 1e-3 or y1 - y0 < 1e-3:
            return
        d = ((b[0] - a[0]) / width, (b[1] - a[1]) / width)
        n = (-d[1], 0.0, d[0])
        at = lambda s, y, o=0.0: (a[0] + d[0] * (s + width / 2) + n[0] * o, y, a[1] + d[1] * (s + width / 2) + n[2] * o)
        quad = lambda m, s0, s1, low, high, o: self.face(
            m, [at(s0, low, o), at(s1, low, o), at(s1, high, o), at(s0, high, o)], n)
        quad(mat, -width / 2, width / 2, y0, y1, 0.0)
        for h in holes:
            left, right = h.s - h.w / 2, h.s + h.w / 2
            if h.trim:
                quad(h.trim, left - 0.15, right + 0.15, h.y - (0.14 if h.sill else 0), h.y + h.h + 0.15, 0.03)
            if h.arch:
                half, spring = h.w / 2, h.y + h.h - h.arch
                self.face(h.back, [at(left, h.y, .05), at(right, h.y, .05), at(right, spring, .05),
                                   at(h.s + half * .6, spring + h.arch * .8, .05), at(h.s, h.y + h.h, .05),
                                   at(h.s - half * .6, spring + h.arch * .8, .05), at(left, spring, .05)], n)
            else:
                quad(h.back, left, right, h.y, h.y + h.h, 0.05)


def opening(s, y, w, h, arch=0.0, back=GLASS, deep=0.2, trim=None, pointed=False, sill=False):
    return SimpleNamespace(s=s, y=y, w=w, h=h, arch=arch, back=back, deep=deep, trim=trim, pointed=pointed, sill=sill)


def band(m, mat, a, b, at, length, y, height, out, both):
    """A moulding along a wall."""
    p, q = at(-length / 2 - out * both, out), at(length / 2 + out * both, out)
    m.panel(mat, p, q, y, y + height)
    m.face(mat, [(p[0], y, p[1]), (q[0], y, q[1]), (b[0], y, b[1]), (a[0], y, a[1])], DOWN)
    m.face(mat, [(p[0], y + height, p[1]), (q[0], y + height, q[1]), (b[0], y + height, b[1]), (a[0], y + height, a[1])], UP)


def slab(m, mat, at, s, half, y0, y1, out):
    p, q = at(s - half, out), at(s + half, out)
    m.panel(mat, p, q, y0, y1)
    if m.full:
        m.panel(mat, at(s - half), p, y0, y1)
        m.panel(mat, q, at(s + half), y0, y1)


def box(m, mat, c, d, half, across, y0, y1):
    ring = [(c[0] + d[0] * u * half - d[1] * v * across, c[1] + d[1] * u * half + d[0] * v * across)
            for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.panel(mat, a, b, y0, y1)
    m.face(mat, [(x, y1, z) for x, z in ring], UP)
