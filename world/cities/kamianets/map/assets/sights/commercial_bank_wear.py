"""Where the plaster of the former commercial bank has fallen (state of 2025-2026) and the mouldings that end there.

Seen in photographs 06 (the southern cornice), 08 (beside the dome), 07 and 13 (the foot of the round corner). From afar the
house is drawn whole.
"""
from boys_gymnasium_kit import band, quad
from commercial_bank_parts import BRICK, CREAM, EDGE, TIN, WHITE, frieze, frieze_panel

STUCCO = 'plaster_worn__b9ab95'
ARCHITRAVE = [(0, 8.2), (.08, 8.24), (.12, 8.38), (.18, 8.5), (.21, 8.6), (0, 8.66)]
CORNICE = [(0, 9.36), (.12, 9.42), (.38, 9.47), (.42, 9.6), (.55, 9.76), (.6, 9.86)]
RIM = [(.6, 9.86), (.65, 9.87), (.65, 9.92), (.56, 9.93)]
COVER = [(.56, 9.93), (-.1, 10.02)]
GAP = (1.9, 4.2)                                     # of the southern cornice, along its front
BARE = 6.75                                          # the architrave beside the dome begins here now


def strip(m, mat, f, s0, s1, profile, turn=(0, 0)):
    """A straight moulding from s0 to s1; `turn`: 1 where an end meets a corner that stands out, -1 where it stands in."""
    left, right = (lambda o: s0 - o * turn[0]), (lambda o: s1 + o * turn[1])
    for (o0, y0), (o1, y1) in zip(profile, profile[1:]):
        m.face(mat, [f.p(left(o0), y0, o0), f.p(right(o0), y0, o0), f.p(right(o1), y1, o1), f.p(left(o1), y1, o1)],
               (f.n[0] * (y1 - y0), o0 - o1, f.n[1] * (y1 - y0)))


def end(m, mat, f, s, profile, side):
    """Closes a broken moulding; its profile starts and ends on the wall."""
    m.face(mat, [f.p(s, y, o) for o, y in profile], (f.d[0] * side, 0, f.d[1] * side))


def mouldings(m, ring, side):
    """Architrave and cornice round the house; `side(k)` is the wall number k: 0 the middle, 2 the southern part."""
    if not m.full:
        for mat, profile in ((WHITE, ARCHITRAVE), (WHITE, CORNICE), (EDGE, RIM), (TIN, COVER)):
            band(m, mat, ring, profile)
        return
    f = side(0)
    band(m, WHITE, ring, ARCHITRAVE, gaps=(0,))
    strip(m, WHITE, f, BARE - ring[0][0], f.length, ARCHITRAVE, (0, -1))
    end(m, STUCCO, f, BARE - ring[0][0], ARCHITRAVE, -1)
    f = side(2)
    band(m, WHITE, ring, CORNICE[:4])
    for mat, profile in ((WHITE, CORNICE[3:]), (EDGE, RIM), (TIN, COVER)):
        for k in (0, 1, 3, 4, 5):
            strip(m, mat, side(k), 0, side(k).length, profile, {0: (1, -1), 1: (-1, 1)}.get(k, (1, 1)))
        strip(m, mat, f, 0, GAP[0], profile, (1, 0))
        strip(m, mat, f, GAP[1], f.length, profile, (0, 1))
    core = [(.1, 9.6), *CORNICE[3:], *RIM[1:], (.1, 9.98)]
    end(m, STUCCO, f, GAP[0], core, 1)
    end(m, STUCCO, f, GAP[1], core, -1)
    quad(m, f, BRICK, *GAP, 9.6, 9.95, .2)                # the bared course under the attic
    m.face(BRICK, [f.p(s, 9.95, o) for s, o in ((GAP[0], .2), (GAP[1], .2), (GAP[1], -.1), (GAP[0], -.1))], (0, 1, 0))
    m.face(STUCCO, [f.p(s, 9.6, o) for s, o in ((GAP[0], .42), (GAP[1], .42), (GAP[1], .19), (GAP[0], .19))], (0, 1, 0))
    for s0, s1, o, y in ((2.15, 3.05, .33, 9.72), (3.2, 4.0, .3, 9.76)):
        f.block(m, STUCCO, s0, s1, 9.58, y, .18, o)


def beside_dome(m, f, at, places):
    """Bare bricks between the dome and the first window; the first console has lost its leaf."""
    a, b = at(4.32), at(BARE)
    f.shape(m, BRICK, [(a, 8.1), (b - .75, 8.1), (b - .1, 8.4), (b - .02, 8.62), (at(5.66), 8.68), (at(5.62), 9.3),
                       (at(5.3), 9.42), (at(5.2), 8.95), (at(4.95), 8.74), (a, 8.8)], .035)
    f.shape(m, STUCCO, [(b - .8, 8.1), (b - .06, 8.1), (b - .06, 8.36), (b - .5, 8.3)], .055)
    f.block(m, WHITE, at(5.37), at(5.67), 9.16, 9.45, .0, .4)
    f.block(m, CREAM, at(5.42), at(5.62), 9.02, 9.16, .0, .22)
    frieze_panel(m, f, at(4.62), at(5.0), 8.84, 9.0)
    frieze(m, f, at(5.72), f.length, places)


def tower_foot(m, arc, lane, crossing):
    """Two rows of bare bricks under the blind niche and a broken place in the string course over it."""
    for g0, g1, y0, y1, o in ((lane - 22, crossing - 22, .9, 1.06, .03), (lane - 14, crossing - 34, .84, .9, .03),
                              (lane + 6, crossing - 24, .52, .74, .1), (lane + 24, crossing - 24, .74, .8, .05),
                              (crossing - 37, crossing - 21, 3.66, 3.775, .375)):
        arc(m, BRICK, g0, g1, y0, y1, o)
    arc(m, STUCCO, crossing - 52, crossing - 23, 1.08, 1.26, .025)
