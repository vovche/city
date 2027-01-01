"""The projecting middle of Haharina street 47: five axes, white strips with cut joints, the door and its balcony."""
import math

from haharina_47_letters import letters
from haharina_47_parts import (BELT, BROWN, CROWN, DOOR, FOOT, GLASS, IRON, OCHRE, PLINTH, SILLS, STONE, STRING, WHITE,
                               arched, drain, joints, rustic, window)
from shevchenka_17_kit import rail, spiral, wire
from sight_kit import DOWN

LONG = 22.71
OUTER, INNER, DOORWAY = (2.46, 20.25), (7.08, 15.5), 11.1    # the axes, metres from the northern corner
STRIPS_LOW = ((0, 1.435), (3.485, 5.0), (17.71, 19.225), (21.275, LONG))
STRIPS_HIGH = ((0, .92), (4.02, 5.06), (17.65, 18.69), (21.79, LONG))
FLAT = ((8.56, 9.6), (12.6, 14.02))                          # the ochre strips between the arches of the middle
SPRING, RADIUS, SILL = 7.83, .97, 5.35
BALCONY = (8.7, 13.5, 1.4)                                   # from, to, how far out
DOORS = (9.62, 12.58, .13, 3.55)
PIPE = ((.58, 10.92), (.58, 10.74), (.29, 10.1), (.29, 5.0), (.43, 4.78), (.43, 4.12), (.2, 3.75), (.2, .3), (.36, .14))


def front(m, f):
    """The street front of the middle."""
    holes = [arched(m, f, c, SILL, SPRING, RADIUS) for c in (*OUTER, *INNER)]
    holes.append(arched(m, f, DOORWAY, 4.78, SPRING, RADIUS, balcony=True))
    for c, wide in [(c, 2.04) for c in OUTER] + [(c, 2.12) for c in INNER]:
        holes.append(window(m, f, c, wide, 1.3, 3.62, lights=3, top=.28, trim=0, deep=.22))
        f.block(m, WHITE, c - wide / 2 - .1, c + wide / 2 + .1, 1.08, 1.31, -.1, .13)
    a, b, low, high = DOORS
    holes.append(f.hole(a, b, low, high, back=DOOR, deep=.5))
    f.panel(m, OCHRE, 0, LONG, FOOT, 10.42, holes, edge=WHITE)
    for s0, s1, ends in ((0, a - .02, (1, 0)), (b + .02, LONG, (0, 1))):
        f.moulding(m, PLINTH, [(.06, FOOT), (.06, 1.06), (0, 1.1)], s0, s1, ends)
    strips(m, f)
    f.moulding(m, WHITE, BELT, 0, LONG, (1, 1))
    for s0, s1, ends in ((0, DOORWAY - RADIUS - .02, (1, 0)), (DOORWAY + RADIUS + .02, LONG, (0, 1))):
        f.moulding(m, OCHRE, SILLS, s0, s1, ends)
    f.moulding(m, WHITE, STRING, 0, LONG, (1, 1))
    f.moulding(m, WHITE, CROWN, 0, LONG, (1, 1))
    for s in (.13, 5.28, LONG - 5.28, LONG - .13):
        drain(m, f, s, PIPE)
    doors(m, f)
    balcony(m, f)
    letters(m, f)


def strips(m, f):
    """White strips with cut joints beside the outer axes, plain ochre ones between the inner arches."""
    for (a, b), (c, d) in zip(STRIPS_LOW, STRIPS_HIGH):
        wrap = (a == 0, b == LONG)
        rustic(m, f, a, b, 1.1, 4.17, 7, wrap)
        rustic(m, f, c, d, 5.3, 9.52, 11, wrap)
        f.block(m, OCHRE, c - .05 * wrap[0], d + .05 * wrap[1], 4.7, 5.13, -.3, .05)
    for a, b in FLAT:
        f.block(m, OCHRE, a, b, 5.3, 9.52, -.05, .07)
    rows = [5.3 + 4.22 * k / 11 for k in range(1, 11)]
    joints(m, f, rows, [(a + .01, b - .01) for a, b in FLAT], .09)
    joints(m, f, rows[:6], ((5.36, 5.86), (16.75, 17.3)))
    left, right = INNER
    rows = [1.1 + 3.06 * k / 7 for k in range(1, 7)]
    spans = ((5.36, left - 1.1), (left + 1.1, DOORS[0] - .03), (DOORS[1] + .03, right - 1.1), (right + 1.1, 17.35))
    joints(m, f, rows[1:5], spans)


def doors(m, f):
    """Two dark red leaves between narrow fixed ones, an upper light, one low step with a whitened edge."""
    a, b, low, high = DOORS
    c, bar = (a + b) / 2, 2.72
    f.block(m, STONE, a - .32, b + .32, FOOT, low - .012, 0, .94)
    f.block(m, WHITE, a - .34, b + .34, FOOT, low, .9, 1.02)
    m.deck(1.75, (*f.at(c, 1.0), f.y + low), (*f.at(c, .1), f.y + low))
    if not m.full:
        return
    f.block(m, GLASS, a + .12, b - .12, bar + .08, high - .12, -.5, -.47)
    for s0, s1, y0, y1 in ((a, a + .12, low, high), (b - .12, b, low, high), (a + .12, b - .12, high - .12, high),
                           (a + .12, b - .12, bar - .06, bar + .08)):
        f.block(m, DOOR, s0, s1, y0, y1, -.52, -.38)
    for s in (a + .62, c, b - .62):
        rail(m, f, DOOR, s - (.05 if s == c else .04), s + (.05 if s == c else .04), low, bar - .06, -.5, -.41)
        rail(m, f, DOOR, s - .03, s + .03, bar + .08, high - .12, -.5, -.42)
    for s0, s1 in ((a + .12, a + .58), (a + .66, c - .05), (c + .05, b - .66), (b - .58, b - .12)):
        for y0, y1 in ((.25, .85), (1.0, 1.3), (1.45, 2.55)):
            f.block(m, BROWN, s0 + .09, s1 - .09, y0, y1, -.5, -.46)
            f.block(m, DOOR, s0 + .14, s1 - .14, y0 + .05, y1 - .05, -.47, -.44)
    for k in (-1, 1):
        rail(m, f, 'metal_painted__b8b2a2', c + k * .12 - .012, c + k * .12 + .012, 1.1, 1.36, -.42, -.36)


def balcony(m, f):
    """A stone slab over the door on two iron brackets, its railing with scrolls."""
    a, b, out = BALCONY
    f.block(m, STONE, a, b, 4.56, 4.72, 0, out)
    f.block(m, STONE, a + .06, b - .06, 4.44, 4.57, 0, out - .08)
    if not m.full:
        low = (a + .06, 0), (b - .06, 0), (b - .06, out - .08), (a + .06, out - .08)
        m.face(STONE, [f.p(s, 4.44, o) for s, o in low], DOWN)
        for s0, s1, o0, o1 in ((a + .03, b - .03, out - .1, out - .05), (a + .03, a + .08, 0, out - .06),
                               (b - .08, b - .03, 0, out - .06)):
            for y in (4.84, 5.64):
                f.block(m, IRON, s0, s1, y, y + .06, o0, o1)
        for k in range(17):
            s = a + .06 + (b - a - .12) * k / 16
            f.block(m, IRON, s - .02, s + .02, 4.7, 5.66, out - .09, out - .06)
        return
    p = lambda s, y, o: f.p(s, y, o)
    o, left, right = out - .07, a + .06, b - .06
    corners = ((left, 0), (left, o), (right, o), (right, 0))
    for (s0, o0), (s1, o1) in zip(corners, corners[1:]):
        for y, wide in ((4.82, .03), (5.48, .025), (5.68, .045)):
            m.beam(IRON, p(s0, y, o0), p(s1, y, o1), wide)
        count = round(math.hypot(s1 - s0, o1 - o0) / .135)
        for k in range(count + 1):
            s, q = s0 + (s1 - s0) * k / count, o0 + (o1 - o0) * k / count
            m.beam(IRON, p(s, 4.72, q), p(s, 5.68, q), .036 if k in (0, count) else .018)
    for c in (left + .8, left + 2.34, right - .8):
        for k in (-1, 1):
            wire(m, f, IRON, spiral(c + k * .13, 5.3, .13, -k, 90, 1.2, 10), o + .02, .024)
            wire(m, f, IRON, spiral(c + k * .13, 5.0, .13, -k, -90, 1.2, 10), o + .02, .024)
            wire(m, f, IRON, [(c + k * .3, 4.84), (c + k * .22, 5.15), (c + k * .3, 5.46)], o + .02, .02)
    for s in (a + .3, b - .3):
        bracket(m, f, s, out - .2)


def bracket(m, f, s, out):
    """Wrought iron: an upright on the wall, a bow to the edge of the slab, two scrolls."""
    def line(pts, wide):
        for (o0, y0), (o1, y1) in zip(pts, pts[1:]):
            m.beam(IRON, f.p(s, y0, o0), f.p(s, y1, o1), wide)
    line([(.05, 2.95), (.05, 4.43)], .05)
    line([(.0, 4.41), (out, 4.41)], .05)
    turns = [math.pi / 2 * k / 9 for k in range(10)]
    line([(.05 + (out - .1) * (1 - math.cos(q)), 3.1 + 1.28 * math.sin(q)) for q in turns], .04)
    line(spiral(.3, 4.12, .22, 1, 0, 1.4, 14), .028)
    line(spiral(.2, 2.95, .14, -1, 0, 1.2, 10), .028)
