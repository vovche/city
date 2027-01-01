"""Shared by the stone walls and open terraces along Zamkova Street: broken wall tops, decks, posts, crossed rails."""
from piatnytska_kit import DARK
from town_kit import Frame

STONE, PALE_STONE = 'stone_rubble__968f80', 'stone_rubble__aaa392'
OAK = 'wood_planks__4a352a'


def fresh(m):
    """Drops what the generator drew: the outline is no plain house and its module draws it whole."""
    m.groups.clear()
    m.solids.clear()


def lines(ring):
    """The walls of an outline as frames; the points go round so that every wall looks outward."""
    return [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]


def ragged(m, f, marks, low, mat=STONE, o0=-.6, o1=0.0):
    """A broken wall top: [(s, y), ...], each stretch flat up to the next mark; the last mark ends it."""
    if not m.full and len(marks) > 5:
        marks = marks[:1] + marks[2:-1:2] + marks[-1:]
    for (s0, y), (s1, _) in zip(marks, marks[1:]):
        f.block(m, mat, s0, s1, low, y, o0, o1)


def low_ground(f, grade, *outs):
    """The lowest ground along a wall line, at some distances from it."""
    return min(grade(*f.at(f.length * (k / 6 - .5), o)) for k in range(7) for o in outs or (0.0,))


def deck(m, ring, y, grade, mat=STONE, floor='stone_plinth__a59d8c'):
    """A terrace: stone sides from under the ground up to a paved floor."""
    for f in lines(ring):
        foot = low_ground(f, grade) - .8
        f.wall(m, mat, -f.length / 2, f.length / 2, foot, y)
        m.solid(f.at(-f.length / 2), f.at(f.length / 2), .25, foot, y)
    m.lid(floor, ring, y)


def post(m, x, z, low, high, mat=OAK, w=.09):
    m.box(mat, (x, z), (1.0, 0.0), w, w, low, high)


def posts(m, f, y0, y1, step=2.4, inset=.2, mat=OAK, brace=.55):
    """Posts along an edge with slanting struts under the beam they carry."""
    half = f.length / 2 - inset
    n = max(1, round(2 * half / step))
    f.block(m, mat, -half - .1, half + .1, y1 - .18, y1, -inset - .09, -inset + .09)
    for k in range(n + 1):
        s = -half + 2 * half * k / n
        post(m, *f.at(s, -inset), y0, y1 - .17, mat)
        for u in (-1, 1) if m.full and brace else ():
            if abs(s + u * brace) < half + .05:
                m.beam(mat, f.p(s, y1 - .17 - brace, -inset), f.p(s + u * brace, y1 - .17, -inset), .08)
    return n, half


def crossed(m, f, y, n, half, inset=.2, tall=.95, mat=OAK, skip=()):
    """A timber rail with a slanting cross between every two posts."""
    for k in range(n):
        if k in skip:
            continue
        a, b = -half + 2 * half * k / n, -half + 2 * half * (k + 1) / n
        for h in (tall, .16):
            m.beam(mat, f.p(a, y + h, -inset), f.p(b, y + h, -inset), .08)
        if m.full:
            m.beam(mat, f.p(a, y + .2, -inset), f.p(b, y + tall - .04, -inset), .055)
            m.beam(mat, f.p(a, y + tall - .04, -inset + .06), f.p(b, y + .2, -inset + .06), .055)


def sheet(m, mat, ring, heights, thick=.09, under=DARK):
    """A thin lean-to roof over four points, seams along the slope; `heights` go with the points."""
    pts = [(x, y, z) for (x, z), y in zip(ring, heights)]
    mid = (sum(p[0] for p in pts) / 4, sum(p[2] for p in pts) / 4)
    for tri in ((0, 1, 2), (0, 2, 3)):
        m.face(mat, [pts[k] for k in tri], (0, 1, 0))
        m.face(under, [(pts[k][0], pts[k][1] - thick, pts[k][2]) for k in tri], (0, -1, 0))
    for p, q in zip(pts, pts[1:] + pts[:1]):
        m.face(mat, [p, q, (q[0], q[1] - thick, q[2]), (p[0], p[1] - thick, p[2])],
               ((p[0] + q[0]) / 2 - mid[0], 0, (p[2] + q[2]) / 2 - mid[1]))
    return pts
