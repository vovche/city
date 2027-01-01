"""Shared by the houses of rows_side.py: all walls of an outline laid bare, thin slabs, skirts, little roofs."""
from old_roofs import edges
from piatnytska_kit import DARK, gouge
from tatarska_kit import plain
from town_kit import Frame


def bare_walls(m, ring, eave):
    """Every wall of the house as a frame, in the order of the outline, with nothing of the generator left on it."""
    out = [Frame(a, b) for a, b, *_ in edges(ring)]
    for f in out:
        gouge(m, f, eave)
    return out


def slab(m, mat, pts, under=DARK, thick=.1):
    """A flat piece of roof, seen from above and from below."""
    for tri in (pts[:3], [pts[0], pts[2], pts[3]]):         # the same diagonal on both sides of a warped piece
        m.face(mat, tri, (0, 1, 0))
        m.face(under, [(x, y - thick, z) for x, y, z in tri], (0, -1, 0))


def skirt(m, f, mat, foot, floor, out=0.0):
    """The foot of a wall; `out`: how far it stands before the wall."""
    plain(m, f, mat, foot, floor)
    if out:
        f.block(m, mat, -f.length / 2, f.length / 2, foot, floor, -.03, out)


def shade(m, f, s0, s1, y, deep, drop, mat, frame=DARK):
    """A sheet canopy sloping from the wall on two brackets."""
    slab(m, mat, [f.p(s0, y, .02), f.p(s1, y, .02), f.p(s1, y - drop, deep), f.p(s0, y - drop, deep)], thick=.05)
    f.block(m, mat, s0, s1, y - drop - .14, y - drop + .01, deep - .04, deep + .02)
    for s in (s0 + .1, s1 - .1):
        m.beam(frame, f.p(s, y - drop - .5, .02), f.p(s, y - drop - .06, deep - .08), .05)


def pillar(m, x, z, ground, tall, along, half=.32, mat='plaster_worn__e4e1da', cap='plaster_worn__d3b9b4'):
    """A whitewashed fence post with a pyramid on top."""
    m.box(mat, (x, z), along, half, half, ground - .4, ground + tall)
    n, e = (-along[1], along[0]), half + .06
    base = [(x + along[0] * a * e + n[0] * b * e, ground + tall, z + along[1] * a * e + n[1] * b * e)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    tip = (x, ground + tall + .36, z)
    for p, q in zip(base, base[1:] + base[:1]):
        m.face(cap, [p, q, tip], ((p[0] + q[0]) / 2 - x, .3, (p[2] + q[2]) / 2 - z))
    m.face(cap, base, (0, -1, 0))
