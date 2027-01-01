"""Roofs of the fortress barracks: slopes with their soffits, gables, chimneys, the lean-to of the raised block.

Heights are metres over FLOOR, as in fortress_barracks_parts.py.
"""
import math

from fortress_barracks_parts import BRICK, DARK, FLOOR, OCHRE, PALE, RUST, SASH, SLATE
from sight_kit import DOWN, UP, Frame, old_roofs


def roof(m, ring, top, pitch, mat=SLATE, gables=(), over=.45):
    """A roof on walls that end at `top`. It ends flush with the walls in `gables`; returns (Roof, height of its zero)."""
    pts = [tuple(p) for p in ring]
    for k in gables:
        # Both ends of a gable move in by the overhang along the walls beside it.
        j, i, e = (k + 1) % len(ring), k - 1, (k + 2) % len(ring)
        for p, q in ((k, i), (j, e)):
            far = math.dist(ring[p], ring[q])
            pts[p] = tuple(pts[p][c] + (ring[q][c] - ring[p][c]) / far * over for c in (0, 1))
    body = old_roofs.Roof(pts, [(0, 0), (30, 30 * pitch)], over, gables)
    assert body.ring == pts
    zero = FLOOR + top + over * pitch + .11
    for i, face in body.faces():
        n = body.sides[i][4]
        m.face(mat, [(x, zero + y, z) for x, y, z in face], (n[0] * .4, 1, n[1] * .4))
    edge, low = body.outline(), zero - over * pitch
    m.lid(SASH, edge, low - .1, DOWN)
    for i, (a, b) in enumerate(zip(edge, edge[1:] + edge[:1])):
        if i not in gables:                                # outline() starts with the corner before the first wall
            m.panel(mat, a, b, low - .1, low)
        else:                                              # boards under the open end, out to the eaves
            f = Frame(a, b)
            h, peak = f.length / 2, zero + body.height(f.c)
            m.face(SASH, [f.p(*q, -.01) for q in ((-h, low - .1), (h, low - .1), (h, low - .005), (0, peak - .01),
                                                   (-h, low - .005))], f.out)
    return body, zero


def step(m, f, high, low, reach=1.3):
    """The narrower roof `low` goes on from the open end `high` of a wider one with the same ridge: the wall under that
    end, and the red sheets that lead from one slope to the other (06). high, low: (Roof, zero, (material left, right))."""
    (body, zero, mats), (thin, base, _) = high, low
    h = f.length / 2
    over = lambda s: zero + body.rise(h - abs(s))
    ends = [((p[0] - f.c[0]) * f.d[0] + (p[1] - f.c[1]) * f.d[1]) for p in (thin.ring[0], thin.ring[3])]
    eave, ridge = base + thin.rise(-thin.over), sum(ends) / 2
    for way, mat, end in ((-1, mats[0], min(ends)), (1, mats[1], max(ends))):
        f.shape(m, mat, [(0, FLOOR + 12.4), (way * h, FLOOR + 12.4), (way * h, over(h) - .02), (0, over(0) - .02)], .012)
        s = end + way * thin.over
        top, side, far = f.p(ridge, over(ridge) - .005), f.p(s, over(s) - .005), f.p(s, eave + .03, reach)
        m.face(RUST, [top, side, far], UP)
        m.face(RUST, [side, far, f.p(s, eave - .1, .013)], (f.d[0] * way, 0, f.d[1] * way))


def gable(m, f, mat, body, zero, top, trim=PALE):
    """The wall under the open end of a roof, with a raking moulding."""
    height = lambda s: zero - FLOOR + body.rise(min(f.length / 2 - abs(s), f.length / 2))
    side, peak = height(f.length / 2), height(0)
    h = f.length / 2
    f.shape(m, mat, [(-h, FLOOR + top), (h, FLOOR + top), (h, FLOOR + side - .02), (0, FLOOR + peak - .02),
                     (-h, FLOOR + side - .02)], .012)
    for s in (-h, h):
        m.beam(trim, f.p(s, FLOOR + side - .1, .1), f.p(0, FLOOR + peak - .1, .1), .2, .22)


def chimney(m, c, along, y0, y1, half=.35, across=.3, mat=BRICK):
    m.box(mat, c, along, half, across, FLOOR + y0, FLOOR + y1)
    if m.full:
        m.box(mat, c, along, half + .07, across + .07, FLOOR + y1 - .3, FLOOR + y1 - .14, bottom=True)
        m.box(DARK, c, along, half - .12, across - .1, FLOOR + y1, FLOOR + y1 + .02)


def lean_to(m, f):
    """The yellow shed on the south wall of the raised block, over the roof of the range (04, 11)."""
    s0, s1, deep, high, low = -.6, f.length / 2 - .1, 4.6, 11.0, 9.7
    for s, way in ((s0, -1), (s1, 1)):
        face = [f.p(s, FLOOR + 8, 0), f.p(s, FLOOR + 8, deep), f.p(s, FLOOR + low, deep), f.p(s, FLOOR + high, 0)]
        m.face(OCHRE, face, (f.d[0] * way, 0, f.d[1] * way))
    f.wall(m, OCHRE, s0, s1, FLOOR + 8, FLOOR + low, deep)
    a, b = s0 - .3, s1 + .3
    k = (high - low) / deep
    for lift, out in ((.12, 1), (.02, -1)):
        m.face(SLATE if out > 0 else SASH, [f.p(a, FLOOR + high + lift, .02), f.p(b, FLOOR + high + lift, .02),
                                            f.p(b, FLOOR + low - .35 * k + lift, deep + .35),
                                            f.p(a, FLOOR + low - .35 * k + lift, deep + .35)], (0, out, 0))
    f.wall(m, SLATE, a, b, FLOOR + low - .35 * k + .02, FLOOR + low - .35 * k + .12, deep + .35)
    for s, way in ((a, -1), (b, 1)):
        m.face(SLATE, [f.p(s, FLOOR + high + .02, .02), f.p(s, FLOOR + high + .12, .02),
                       f.p(s, FLOOR + low - .35 * k + .12, deep + .35), f.p(s, FLOOR + low - .35 * k + .02, deep + .35)],
               (f.d[0] * way, 0, f.d[1] * way))
