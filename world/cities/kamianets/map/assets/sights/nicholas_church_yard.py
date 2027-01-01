"""Round the church of St Nicholas: the arched gateways on both sides of the front, flagstones, the terrace behind the
altar with its railing (part of the railing is on nicholas-greek/08, the retaining wall under it is a guess).
"""
import math

from nicholas_church_parts import HALF, L, PLINTH, WALL
from sight_kit import UP, Frame

FLAGS, PATH = 'floor_stone_rubble__a9a294', 'floor_stone_rubble__c4b5ae'
IRON, RUBBLE = 'metal_painted__1f2022', 'stone_rubble__8f8778'
WEST, THICK, SPAN, PIER, TOP = .56, .65, 2.66, 1.25, 4.1       # of a gateway
WALK, EAST, NORTH, SOUTH = 10.3, 15.2, -6.2, 6.2               # the terrace: from, to, its sides
CORNER = (12.7, 4.4)                                          # of its railing


def gateway(m, p, k, y, grade):
    """A white wall from the church, south (1) or north (-1), with an arch beside it."""
    a, b = p.at(WEST, k * HALF), p.at(WEST, k * (HALF + SPAN + PIER))
    f = Frame(a, b) if k > 0 else Frame(b, a)                  # looks west; the church lies at s = -k * half
    half, r = f.length / 2, SPAN / 2
    to = lambda o: k * (o - half)                              # o metres from the church
    n = 12 if m.full else 8
    arch = [(to(r - r * math.cos(math.pi * i / n)), y + 1.24 + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    low = min(y, *(grade(*f.at(to(o))) for o in (SPAN, SPAN + PIER))) - .9
    f.shape(m, WALL, [(to(-.02), y + TOP), (to(-.02), y + 1.24), *arch, (to(SPAN), y + .25), (to(SPAN + PIER), y + .25),
                      (to(SPAN + PIER), y + TOP)], 0, THICK)
    s0, s1 = sorted((to(SPAN), to(SPAN + PIER)))
    f.block(m, PLINTH, s0, s1, low, y + .25, -THICK, 0)
    s0, s1 = sorted((to(0), to(SPAN + PIER + .06)))
    f.block(m, WALL, s0, s1, y + TOP, y + TOP + .1, -THICK - .08, .08)
    f.block(m, WALL, s0, s1, y + TOP - .2, y + TOP + .02, -.05, .06)
    f.block(m, 'roof_tin__a9acab', s0, s1, y + TOP + .1, y + TOP + .13, -THICK - .11, .11)
    middle = -THICK / 2
    m.solid(f.at(to(SPAN), middle), f.at(to(SPAN + PIER), middle), THICK / 2, low, y + TOP)
    m.solid(f.at(to(0), middle), f.at(to(SPAN), middle), THICK / 2, y + 2.5, y + TOP)


def sheet(m, p, mat, s0, s1, o0, o1, floor, step=.65):
    """Flagstones on the heights of `floor`."""
    n, k = (max(1, math.ceil(abs(b - a) / step)) for a, b in ((s0, s1), (o0, o1)))
    for i in range(n):
        for j in range(k):
            s, t = (s0 + (s1 - s0) * q / n for q in (i, i + 1))
            u, v = (o0 + (o1 - o0) * q / k for q in (j, j + 1))
            pts = [p.at(*q) for q in ((s, u), (t, u), (t, v), (s, v))]
            pts = [(x, floor(x, z), z) for x, z in pts]
            m.face(mat, pts[:3], UP)
            m.face(mat, [pts[0], *pts[2:]], UP)


def terrace(m, p, y):
    """The yard behind the altar, held by a wall over the street. Its corner is cut out in the south, where a railing
    turns round the cut (photograph 08); a low rubble wall in the east (behind the arches of armenian-church/05)."""
    ring = [(WALK, NORTH), (WALK, SOUTH), (13.35, SOUTH), CORNER, (EAST, CORNER[1]), (EAST, NORTH)]
    m.lid(FLAGS, [p.at(*q) for q in ring], y)
    middle, half = (WALK + EAST) / 2 + .15, (EAST - WALK) / 2 - .15
    m.deck(half, (*p.at(middle, NORTH + .05), y), (*p.at(middle, CORNER[1] - .05), y))
    m.deck(.95, (*p.at(11.55, CORNER[1] - .3), y), (*p.at(11.55, SOUTH - .05), y))
    for a, b in zip(ring[1:], ring[2:] + ring[:1]):
        f = Frame(p.at(*a), p.at(*b))
        f.block(m, RUBBLE, -f.length / 2, f.length / 2, y - 3.4, y - .04, -.35, 0)
    for a, b in (ring[4:6], (ring[5], ring[0])):
        f = Frame(p.at(*a), p.at(*b))
        half = f.length / 2
        f.block(m, RUBBLE, -half, half - .36 * (a == ring[4]), y - .1, y + .72, -.36, .02)
        f.block(m, 'stone_plinth__a79f95', -half - .04, half - .32 * (a == ring[4]), y + .72, y + .8, -.4, .06)
        m.solid(f.at(-half, -.17), f.at(half, -.17), .2, y - 2, y + 1.1)
    for a, b in (ring[2:4], ring[3:5]):
        railing(m, Frame(p.at(*a), p.at(*b)), y)


def railing(m, f, y):
    half, o = f.length / 2, .02
    for h in (.46, .9):
        m.beam(IRON, f.p(-half, y + h, o), f.p(half, y + h, o), .05)
    count = max(1, round(f.length / 1.5)) if m.full else 1
    for k in range(count + 1):
        s = -half + f.length * k / count
        f.block(m, IRON, s - .03, s + .03, y - .1, y + .96, o - .03, o + .03)
    m.solid(f.at(-half, o), f.at(half, o), .08, y - 1, y + 1.1)


def yard(m, p, grade):
    """Flagstones on both sides of the church and the stone path to the porch."""
    level = max(grade(*p.at(WALK, o / 2)) for o in range(-12, 13)) + .06
    floor = lambda x, z: max(grade(x, z) + .06, level)
    for s0, s1, o0, o1 in ((-3.4, 0, 2.2, SOUTH), (0, WALK, HALF, SOUTH), (-2.4, 0, NORTH, -2.2), (0, WALK, NORTH, -HALF),
                           (L, WALK, -HALF, HALF)):
        sheet(m, p, FLAGS, s0, s1, o0, o1, floor)
    sheet(m, p, PATH, -17.2, -2.7, -1.1, 1.1, floor)
    terrace(m, p, level)
