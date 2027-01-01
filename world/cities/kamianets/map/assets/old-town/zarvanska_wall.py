"""The plot wall of Zarvanska 13 as far as the corner of 15, its iron gate, and the small gate to the north.

Photos: w_071, w_000, w_073, w_096, w_034 (south), w_148, w_185, w_204 (north). The street is shorter on the map than
in the photographs, so the bays are a fifth narrower than in life; their number and order are kept.
"""
from town_kit import IRON, Frame

STUCCO, PALE, FOOT = 'plaster_worn__958e7f', 'plaster_worn__aaa393', 'stone_rubble__a0967f'
TILE, RUST = 'roof_clay_tile__a5775a', 'metal_painted__4a2f2a'
BLACK, CORNER = 'metal_painted__26272a', (34.37, 14.33)     # where 15 begins
BAYS, PIER = 6, .75


def slab(m, f, mat, s0, s1, low, high, o0, o1):
    """A box whose top and foot follow the street: `low` and `high` are functions of s."""
    p = lambda s, h, o: f.p(s, h(s), o)
    for o, n in ((o1, 1), (o0, -1)):
        m.face(mat, [p(s0, low, o), p(s1, low, o), p(s1, high, o), p(s0, high, o)], (f.n[0] * n, 0, f.n[1] * n))
    for s, n in ((s0, -1), (s1, 1)):
        m.face(mat, [p(s, low, o0), p(s, low, o1), p(s, high, o1), p(s, high, o0)], (f.d[0] * n, 0, f.d[1] * n))
    m.face(mat, [p(s0, high, o0), p(s1, high, o0), p(s1, high, o1), p(s0, high, o1)], (0, 1, 0))


def tiles(m, f, s0, s1, high, o0, o1, rise=.38):
    """A ridge of clay tiles over a wall, its rows drawn as ribs."""
    mid, e = (o0 + o1) / 2, .16
    q = lambda s, o, y: f.p(s, high(s) + y, o)
    for o, n in ((o1 + e, 1), (o0 - e, -1)):
        m.face(TILE, [q(s0, o, -.05), q(s1, o, -.05), q(s1, mid, rise), q(s0, mid, rise)], (f.n[0] * n, 1, f.n[1] * n))
        m.face(TILE, [q(s0, o, -.05), q(s1, o, -.05), q(s1, mid, -.05), q(s0, mid, -.05)], (0, -1, 0))
        for k in range(round((s1 - s0) / .22) if m.full else 0):
            s = s0 + .11 + .22 * k
            m.beam(TILE, q(s, o, -.02), q(s, mid, rise + .02), .1, .07)
    for s, n in ((s0, -1), (s1, 1)):
        m.face(TILE, [q(s, o0 - e, -.05), q(s, o1 + e, -.05), q(s, mid, rise)], (f.d[0] * n, 0, f.d[1] * n))
    if m.full:
        m.beam(TILE, q(s0, mid, rise + .02), q(s1, mid, rise + .02), .16, .1)


def pier(m, f, s0, s1, ground, tall):
    base = min(ground(s0), ground(s1))
    f.block(m, FOOT, s0, s1, base - .5, base + .6, -.33, .33)
    f.block(m, PALE, s0 + .03, s1 - .03, base + .6, base + tall, -.3, .3)
    tiles(m, f, s0 - .12, s1 + .12, lambda s: base + tall, -.3, .3, .42)


def leaf(m, f, s0, s1, y, tall, iron, solid=True):
    """A gate leaf: a frame, sheet or bars, spear heads."""
    for a, b in ((s0, s0 + .07), (s1 - .07, s1)):
        f.block(m, iron, a, b, y, y + tall, -.04, .04)
    for h in (0, tall * .36, tall - .3, tall - .07):
        f.block(m, iron, s0, s1, y + h, y + h + .07, -.045, .045)
    if solid:
        f.block(m, iron, s0, s1, y, y + tall, -.012, .012)
    n = round((s1 - s0) / .16) if m.full else 0 if solid else 4
    for k in range(n):
        s = s0 + (s1 - s0) * (k + .5) / n
        m.beam(iron, f.p(s, y, .025), f.p(s, y + tall + .22, .025), .03 if m.full else .05)
        if m.full:
            m.beam(iron, f.p(s, y + tall + .18, .025), f.p(s, y + tall + .3, .025), .055, .055)


def plot_wall(m, start, grade):
    f = Frame(start, CORNER)
    h = f.length / 2
    a, b = grade(*f.at(-h, .4)), grade(*f.at(h, .4))
    ground = lambda s: a + (b - a) * (s + h) / f.length
    over = lambda d: lambda s: ground(s) + d
    at = lambda t: t - h
    gate, end = (3.1, 6.75), f.length

    def run(t0, t1, bays, first):
        """Sunk panels between flat piers on a rubble foot, one roof of tiles."""
        slab(m, f, FOOT, at(t0), at(t1), over(-.6), over(.72), -.24, .2)
        slab(m, f, STUCCO, at(t0), at(t1), over(.72), over(2.2), -.2, .06)
        step = (t1 - t0 - first + PIER) / bays
        marks = [(t0, t0 + first)] * bool(first) + [(t0 + first + step * k - PIER, t0 + first + step * k) for k in range(1, bays)]
        for l, r in marks:
            slab(m, f, PALE, at(l), at(r), over(.7), over(2.18), .0, .17)
        tiles(m, f, at(t0), at(t1), over(2.18), -.2, .2)
        m.solid(f.at(at(t0)), f.at(at(t1)), .22, min(a, b) - .5, max(a, b) + 2.4)

    run(.02, 2.25, 1, .5)
    pier(m, f, at(2.2), at(gate[0]), ground, 2.6)
    pier(m, f, at(gate[1]), at(7.7), ground, 2.6)
    run(7.65, end - .02, BAYS, 0)
    middle, y = (gate[0] + gate[1]) / 2, ground(at(gate[0])) + .06
    for l, r in ((gate[0] + .02, middle - .01), (middle + .01, gate[1] - .02)):
        leaf(m, f, at(l), at(r), y, 2.05, BLACK)
    for u, v in (((0, .95), (0, 1.75)), ((-.24, 1.5), (.24, 1.5)), ((-.3, .9), (.3, .9))) if m.full else ():   # its cross
        m.beam(BLACK, f.p(at(middle) + u[0], y + u[1], .07), f.p(at(middle) + v[0], y + v[1], .07), .06)
    m.solid(f.at(at(2.2)), f.at(at(7.7)), .3, min(a, b) - .5, max(a, b) + 2.6)


def north_gate(m, p, grade):
    """Two tiled piers before the north recess, a low rusty gate and three steps between them."""
    f = Frame(p(-7.25, -.55), p(-3.66, -.55))
    h = f.length / 2
    ground = lambda s: grade(*f.at(s, .4))
    for l, r in ((-h, .85 - h), (h - .9, h)):
        pier(m, f, l, r, ground, 2.45)
    y = max(ground(-h), ground(h)) + .42
    for k in range(3):
        f.block(m, FOOT, .85 - h, h - .9, y - 1.6, y - .14 * k, -.3, .02 + .26 * k)
    middle = -.02
    for l, r in ((.87 - h, middle - .01), (middle + .01, h - .92)):
        leaf(m, f, l, r, y + .04, 1.1, RUST, False)
    m.solid(f.a, f.b, .3, y - 1.5, y + 2)
