"""The pink school with white trims at Lesi Ukrainky 71 (photographs gymnasium/01, 03, 06, 07, 09).

Three storeys over an undercut plinth, two upper floors tied together by white strips, archivolts, bossed piers, a deep
cornice on scroll brackets and an attic with small gables. 07 is the street front (west, half painted then), 03 the front
and the north end, 01 and 06 the north end and the yard, 09 the south end, the gate and the yard side.
The map gives number 71 to way 347993683, a corner shaped house 20 m north. The photographs do not fit it: nine axes
between the piers need 31 m, the yard and the ends 18 m, and all four places of the photographs lie on way 347993685
(numbered 73). The school is therefore built on that one.
On the yard side the windows of the bay and of the stair beside the north-east corner sit DROP lower and cut the belt.
Heights come from a camera fitted to 01, within half a metre. guess: the west half of the south end, the roof behind the
attic, the length of the white yard wall. In 07 the last axis of the street front bends towards the street by about
a metre; the outline of the map is straight, so it stays straight here.
"""
import math

import old_roofs
from boys_gymnasium_kit import band, guard, offset, slopes, tube
from lesi_ukrainky_71_parts import (PINK, PIPE, Axis, attic, brackets, facade, front_centre, iron_guard, joints,
                                    loggia, mouldings, terrace)
from lesi_ukrainky_71_yard import yard
from sight_kit import Frame, walls

PINK_WAY = 347993685
ROOF, STONE = 'roof_tin__6b4a45', 'stone_plinth__8f867a'
Y = 94.1                                                  # the yard; the street lies half a metre lower
EAVE = Y + 14.9
ROUND, BAY = .9, .8                                        # radius of the north-east corner; of the bay, as deep as it stands out
DROP = 1.7


def corners():
    """North-west, south-west, south-east, north-east."""
    p = walls(PINK_WAY)
    west, east = sorted(p)[:2], sorted(p)[2:]
    nw, sw = sorted(west, key=lambda q: q[1])
    ne, se = sorted(east, key=lambda q: q[1])
    return nw, sw, se, ne


def layout():
    """Per side: [(from, to, metres out, axes, height of the joints on the piers)], metres from the left
    end seen from outside."""
    w = lambda s, **k: Axis(s, **k)
    west = [(0, 8.9, 0, [w(2.9), w(5.25), w(7.6)], .035),
            (8.9, 17.9, .2, [w(10.95), w(13.4, ground='-'), w(15.85)], .035),
            (17.9, 25.1, 0, [w(19.2), w(21.55), w(23.9)], .035),
            (25.1, 28.2, .25, [w(26.65)], .035),
            (28.2, None, 0, [w(29.55, width=.9, frame='')], .035)]
    south = [(0, 8.6, 0, [w(2.6), w(4.95), w(7.3)], .035),
             (8.6, None, 0, [w(10.4), w(12.75), w(15.1)], .035)]
    east = [(0, 12.4, 0, [w(2.9, low='-', ground='-'), w(6.2), w(8.5), w(10.8)], 0),
            (12.4, 19.6, BAY, [w(s, width=1.0, ground='-', drop=DROP) for s in (15.0, 17.0)], 0),
            (19.6, None, 0, [w(21.3), w(24.5, frame='split', ground='d'), w(28.4, ground='-', drop=DROP)], 0)]
    north = [(0, 6.0, 0, [w(2.2, high='b', low='b', ground='b'), w(4.55, ground='d')], .045),
             (6.0, 11.7, .25, [w(7.75, ground='w'), w(9.95)], .1),
             (11.7, None, 0, [w(13.0 + 1.75 * k, high='b', low='b', ground='b', width=.96) for k in range(3)], .045)]
    return west, south, east, north


def pink_school(m, grade):
    nw, sw, se, ne = corners()
    lines = [Frame(nw, sw), Frame(sw, se), Frame(se, ne), Frame(ne, nw)]
    ring, runs = plan(lines, ne)
    low = min(grade(*p) for p in ring) - 1.2
    for run, s0, axes, bossed in runs:
        facade(m, run, s0, axes, bossed, low, Y, s0 == ROUND)
    returns(m, ring, runs, low)
    band(m, STONE, ring, [(.06, low), (.06, Y - .08), (0, Y - .04)])
    mouldings(m, ring, *cuts(ring, runs), Y)
    brackets(m, [r[0] for r in runs if r[3] or r[0].length < 8], Y)
    west, south, east, north = lines
    front_centre(m, west, 13.4 - west.length / 2, .2, Y, grade)
    for y in (4.05, 9.05):
        terrace(m, south, 12.75 - south.length / 2, 0, Y + y)
        terrace(m, west, 13.4 - west.length / 2, .2, Y + y)
    for s, y in ((24.5, 4.5), (24.5, 9.45), (2.9, 9.45)):
        iron_guard(m, east, s - east.length / 2, Y + y)
    loggia(m, north, Y)
    # Behind the yard side the attic stands back: 01 and 09 do not show it over the eaves.
    body = offset([nw, sw, south.at(south.length / 2 - 1.2), north.at(1.2 - north.length / 2)], -.12)
    attic(m, lines, body, Y)
    slopes(m, ROOF, old_roofs.Roof(body, [(0, 0), (30, 30 * .27)], .2), Y + 16.85)
    band(m, ROOF, body, [(-.02, Y + 16.77), (.2, Y + 16.77), (.2, Y + 16.8)])
    band(m, ROOF, ring, [(.82, EAVE + .02), (.86, EAVE + .06), (-.5, EAVE + .3)])
    m.lid(ROOF, offset(ring, -.4), EAVE + .27)
    drains(m, lines, grade)
    guard(m, ring, low, EAVE)
    yard(m, grade, lines, Y)


def plan(lines, ne):
    """The outline with its bays and round corners, and its flat pieces [(Frame, metres from the left, axes, joints)]."""
    ring, runs = [], []
    for f, side in zip(lines, layout()):
        for s0, s1, o, axes, bossed in side:
            end = (f.length - ROUND * (f is lines[2])) if s1 is None else s1
            s0 += ROUND * (f is lines[3] and s0 == 0)
            if o == BAY:
                turns = [math.pi / 2 * k / 5 for k in range(1, 5)]
                curve = [(BAY * (1 - math.cos(t)), BAY * math.sin(t)) for t in turns]
                ring += [f.at(s0 + s - f.length / 2, q) for s, q in curve]
                last = [f.at(end - s - f.length / 2, q) for s, q in reversed(curve)]
                s0, end = s0 + BAY, end - BAY
            ends = [next((p for p in ring if math.dist(p, q) < .01), q)
                    for q in (f.at(s - f.length / 2, o) for s in (s0, end))]
            ring += [q for q in ends if q not in ring] + (last if o == BAY else [])
            runs.append((Frame(*ends), s0, axes, bossed))
        if f is lines[2]:
            ring += rounded(ne, f, lines[3])
    return ring, runs


def cuts(ring, runs):
    """The outline with the lowered windows marked on it, and the numbers of those sides: the belt stops there."""
    out, gaps = list(ring), []
    for f, s0, axes, _ in runs:
        for a in axes:
            if a.drop:
                s, w = a.s - s0 - f.length / 2, a.width / 2 + .22
                at = out.index(f.b)
                out[at:at] = [f.at(s - w), f.at(s + w)]
                gaps.append(f.at(s - w))
    return out, [out.index(p) for p in gaps]


def rounded(p, east, north):
    """The points between two walls that meet in a quarter circle at the corner p."""
    turns = [math.pi / 2 * k / 5 for k in range(1, 5)]
    out = lambda k, t: p[k] + ROUND * ((math.cos(t) - 1) * east.n[k] + (math.sin(t) - 1) * north.n[k])
    return [(out(0, t), out(1, t)) for t in turns]


def returns(m, ring, runs, low):
    """The short walls between a bay and the wall beside it, and the round corners."""
    fronts = {(r.a, r.b) for r, *_ in runs}
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a, b) not in fronts:
            m.panel(PINK, a, b, low, Y + 14.3)
            f = Frame(a, b)
            joints(m, f, -f.length / 2, f.length / 2, Y)


def drains(m, lines, grade):
    """[(side, metres from the left, how far the bay beside it stands out, metres the head is moved along)]."""
    west, south, east, north = lines
    for f, s, jut, shift in ((west, 1.6, 0, 0), (west, 8.75, .2, 0), (west, 28.35, .25, 0), (south, 8.6, 0, 0),
                             (south, 16.35, 0, 0), (east, .3, 0, 0), (east, 12.0, 0, -.65), (east, 20.0, 0, .65),
                             (north, 1.05, 0, 0), (north, 5.85, .25, 0), (north, 11.85, .25, 0)):
        s -= f.length / 2
        downpipe(m, f, s, grade(*f.at(s, .2)), Y, jut, shift)


def downpipe(m, f, s, ground, y, jut, shift):
    """A rainwater pipe on the wall: round the belt, then slanting out in front of the cornice to a funnel at the eaves."""
    tube(m, PIPE, [f.p(s, ground, .2), f.p(s, y + 2.95, .2), f.p(s, y + 3.3, .38 + jut), f.p(s, y + 3.75, .38 + jut),
                   f.p(s, y + 4.3, .2), f.p(s, y + 13, .2), f.p(s + shift, y + 14.45, .97 + jut),
                   f.p(s + shift, y + 14.85, .97 + jut)])
    if m.full:
        f.block(m, PIPE, s + shift - .14, s + shift + .14, y + 14.8, y + 15.04, .88 + jut, 1.12 + jut)
