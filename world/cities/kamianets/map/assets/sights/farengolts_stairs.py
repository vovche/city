"""Farenholts stairs: the old stone way from the road by the Polish Gate up to the Old Town.

Only the masonry beside the way is here: treads and the deck come from the generator (walkways.py), so
nothing stands within CLEAR of the axis. INTEGRATION: the way must have `_rail`: none in the map (site.json); with
`parapet` the generated walls run through these.
From photographs of the lower end: the rubble wall by the road, some 3.5 m high, which begins with a pier at the
lowest steps and climbs by two short slopes of flags and a small step between level pieces; the thick wall with a
hump over the landing: one long slope towards the road, an almost level top the other way, until the ledge beside the
treads has climbed to it; two saw teeth higher up, set back behind that ledge, each with a slope of flags on its lower
side; on the other side garden beds in three steps, square posts with sloping caps and weathered rails.
guess: everything above the second flight (the same teeth on the side of the valley, a low wall with a few posts on
the side of the hill, how far the double rail beside the third flight goes on), the return and the level earth
behind the wall by the road and its length, how far the beds go into the slope and all exact heights.
"""
import math
import random

from farengolts_stairs_parts import DARK, Line, Run, post, quoins, stone, turf
from sight_kit import UP, Sight, outline

WAY = 108158811
SLAB, RAIL = 'stone_plinth__a09e99', 'wood_raw__857d70'
CLEAR = 1.3              # half of the walking width (1.0 m) and a quarter of a metre more, with the coping
THICK = .5
BAY, PARAPET = 3.2, .72
BEDS = [(1.0, 15.4), (3.6, 16.15), (6.9, 16.95)]         # garden beds: from s of the first flight, top of their walls
# The walked height along the way (x, z, y), as walkways.py settles it.
LEVELS = [(-244.28, -270.53, 14.75), (-244.73, -269.63, 14.9), (-246.73, -265.6, 14.9), (-248.73, -261.57, 15.29),
          (-248.92, -261.18, 15.41), (-246.9, -259.62, 16.07), (-241.35, -255.35, 19.06), (-237.56, -252.44, 20.63),
          (-239.35, -243.91, 22.07), (-242.83, -227.23, 22.03), (-244.28, -217.39, 22.03), (-245.74, -207.5, 23.04),
          (-246.24, -204.03, 23.54), (-246.9, -199.58, 24.74), (-248.12, -191.29, 28.27), (-247.69, -184.68, 30.63),
          (-247.47, -181.19, 31.44), (-246.89, -172.16, 32.92), (-242.31, -165.68, 34.36), (-240.86, -163.63, 34.96),
          (-239.71, -162.0, 36.05)]


def teeth(line, lo, hi, over, floor=lambda s: -99.0, first=None):
    """Upper edge of a parapet: in each bay a short slope, then a level top up to the foot of the next slope.
    `first`: height at its lower end, the first tooth's own without it."""
    count = max(1, round((hi - lo) / BAY))
    step, tops = (hi - lo) / count, []
    for k in range(count):
        a, b = lo + step * k, lo + step * (k + 1)
        y = max([line.y(b) + over, line.y(a) + over, floor(a), floor(b)] + [t[1] for t in tops[-1:]])
        tops = tops or [(a, first or y)]
        nose = a + min(step * .4, max(.3, y - tops[-1][1]))
        tops += [(nose, y), (b, y)]
    return tops


def by_the_road(m, grade, flights):
    """The wall by the road, straight on past the landing, and its return into the slope."""
    first, second = flights[:2]
    o, far = (CLEAR, CLEAR + .65), 18.4
    run = Run(m, grade, first, *o, (.45, .45), (far, far))
    tops = [(.45, 15.45), (2.4, 15.5), (3.8, 16.4), (6.1, 16.45), (7.5, 17.35), (9.8, 17.4), (10.15, 17.6), (far, 17.6)]
    run.wall(tops, guard=.4)
    quoins(m, run, .45, -1, first.y(.45) - 1.6, 15.42)
    quoins(m, run, far, 1, grade(*first.at(far, o[1])) - .3, 17.57)
    corner = first.at(far - .65, CLEAR)
    back = Line(corner, (corner[0] + second.d[0] * 8, corner[1] + second.d[1] * 8))
    ends = [back.meet(v, first, CLEAR) for v in (0, .6)]
    Run(m, grade, back, 0, .6, ends, (8, 8)).wall([(sum(ends) / 2, 17.55), (3, 17.55), (4.2, 16.95), (8, 16.95)])
    lower = first.at(first.meet(CLEAR, second, CLEAR + 1), CLEAR)
    turf(m, grade, lower, corner, second.d, 16.7)


def hump(m, grade, flights):
    """The thick wall at the landing, then two teeth behind a ledge up to the head of the second flight."""
    first, line, third = flights[:3]
    o, end = (CLEAR, CLEAR + 1.1), 8.4
    lo = [line.meet(v, first, CLEAR + .1) for v in o]
    run = Run(m, grade, line, *o, lo, (end, end), DARK)
    tops = [(run.start, 17.66), (2.9, 19.15), (3.6, 19.32), (4.6, 19.25), (end, line.y(end) + .25)]
    run.wall(tops, guard=.3)
    o = (2.15, 2.7)
    run = Run(m, grade, line, *o, (end - .4, end - .4), [line.meet(v, third, CLEAR + .38) for v in o], DARK)
    run.wall(teeth(line, run.start, run.end, .45, first=line.y(end) + .3))
    ledge = Run(m, grade, line, CLEAR, 2.2, (end, end), [line.meet(v, third, CLEAR + .2) for v in (CLEAR, 2.2)], DARK)
    marks = [ledge.start + (ledge.end - ledge.start) * k / 4 for k in range(5)]
    ledge.wall([(s, line.y(s) + .22) for s in marks], coping=False, guard=.7)


def garden(m, grade, flights):
    """Left of the lowest flight: beds in three steps, each held by a wall along the stairs and one across;
    along the second flight posts with rails."""
    first, line, third = flights[:3]
    o, face = (-CLEAR, -CLEAR - .45), -CLEAR - .45
    corner = [first.meet(v, line, v) for v in o]
    for k, (s, top) in enumerate(BEDS):
        last = k == len(BEDS) - 1
        end = corner if last else [BEDS[k + 1][0]] * 2
        run = Run(m, grade, first, *o, (s, s), end)
        run.wall([(run.start, top), (run.end, top)], guard=.4)
        quoins(m, run, s, -1, first.y(s) - .3 if not k else BEDS[k - 1][1] - .3, top - .03)
        a = first.at(s, face)
        side = Line(a, (a[0] + line.d[0] * 9, a[1] + line.d[1] * 9))
        out = next((t / 4 for t in range(4, 36) if grade(*side.at(t / 4, 0)) > top), 9) + .5
        Run(m, grade, side, 0, .45, [side.meet(v, first, face) for v in (0, .45)], (out, out)).wall([(.05, top), (out, top)])
        inner = first.at(first.meet(face, line, -CLEAR - .54) if last else end[0], face)
        turf(m, grade, first.at(first.meet(face, side, .4), face), inner, line.d, top - .15)
    o, top = (-CLEAR, -CLEAR - .54), BEDS[-1][1]
    run = Run(m, grade, line, *o, [line.meet(v, first, v) for v in o], [line.meet(v, third, v) for v in o], DARK)
    level = lambda s: max(top, line.y(s) + .28)
    marks = [run.start + (run.end - run.start) * k / 8 for k in range(9)]
    run.wall([(s, level(s)) for s in marks], coping=False, guard=.7)
    marks = [marks[0] + .35] + marks[2:-1:2] + [marks[-1] - .3]
    posts = [(line.at(s, -CLEAR - .32), level(s)) for s in marks]
    for c, y in posts[:-1]:                               # the pier of the next flight holds the last rail
        post(m, grade, c, line.d, y, 1.2)
    for (a, y0), (b, y1) in zip(posts, posts[1:]):
        m.beam(RAIL, (a[0], y0 + .9, a[1]), (b[0], y1 + .9, b[1]), .11, .15)


def upper(m, grade, flights):
    """From the head of the second flight to the street: teeth towards the valley, a low wall under the hill."""
    for k in range(2, len(flights)):
        line, before, after = flights[k], flights[k - 1], flights[k + 1] if k + 1 < len(flights) else None
        for side in (1, -1):
            o = (side * CLEAR, side * (CLEAR + THICK))
            lo = [line.meet(v, before, v) for v in o]
            hi = [line.meet(v, after, v) for v in o] if after else (line.length - .45,) * 2
            run = Run(m, grade, line, *o, lo, hi)
            if side > 0:
                run.wall(teeth(line, run.start, run.end, PARAPET, first=line.y(run.start) + .25), guard=.5)
            else:
                hill = lambda s: min(grade(*line.at(s, o[1] - .5)) + .15, line.y(s) + 1.3)
                tops = teeth(line, run.start, run.end, .42, hill)
                run.wall(tops, guard=.5)
                if k == 2:
                    rails(m, grade, line, run.start, tops)
        for s in [line.length - .5] if not after else [0]:
            for side in (1, -1):
                off = side * (CLEAR + .5)
                s1 = s or line.meet(off, before, off)
                post(m, grade, line.at(s1, off), line.d, line.y(max(s1, 0)), 1.5 if side > 0 else 1.3, .34)


def rails(m, grade, line, start, tops):
    """Two rails, one above the other, over the low wall from the corner pier on, three bays between posts."""
    level = lambda s: next(y0 + (y1 - y0) * (s - s0) / (s1 - s0) for (s0, y0), (s1, y1) in zip(tops, tops[1:]) if s <= s1)
    off, marks = -CLEAR - .29, [start + .3 + 2.7 * k for k in range(4)]
    for s in marks[1:]:
        post(m, grade, line.at(s, off), line.d, level(s), 1.1)
    for s0, s1 in zip(marks, marks[1:]):
        for up in (.42, .88):
            (a, b), (y0, y1) = (line.at(s, off) for s in (s0, s1)), (level(s) + up for s in (s0, s1))
            m.beam(RAIL, (a[0], y0, a[1]), (b[0], y1, b[1]), .1, .14)


def edges(m, grade, flights):
    """Worn slabs that close the treads on both sides, flush with them; at a bend they overlap a little.
    A bed one riser lower closes what the treads leave open."""
    dice = random.Random(11)
    for k, line in enumerate(flights):
        before, after = flights[k - 1] if k else None, flights[k + 1] if k + 1 < len(flights) else None
        for side in (1, -1):
            o = (side * 1.005, side * (CLEAR + .06))
            deep = (side * .8, side * 1.25)
            lo = [line.meet(v, before, v) for v in o] if before else (.5, .5)
            hi = [line.meet(v, after, v) for v in o] if after else (line.length - .1,) * 2
            count = max(1, round((hi[0] - lo[0]) / 1.05))
            for i in range(count):
                e0, e1 = i + (.008 if i or not k else -.025), i + (.992 if i < count - 1 or not after else 1.025)
                a, b = ([p + (q - p) * e / count for p, q in zip(lo, hi)] for e in (e0, e1))
                y0, y1 = (line.y(sum(s) / 2) + dice.uniform(-.01, .02) for s in (a, b))
                low = min(grade(*line.at(s[1], o[1])) for s in (a, b))
                ring = [(*line.at(s[e], o[e]), y) for s, e, y in ((a, 0, y0), (b, 0, y1), (b, 1, y1), (a, 1, y0))]
                stone(m, SLAB, ring, max(.5, min(y0, y1) - low + .4), 0, [dice.uniform(.005, .06) for _ in range(2)])
                bed = [(*line.at(s[e], deep[e]), y - .2) for s, e, y in ((a, 0, y0), (b, 0, y1), (b, 1, y1), (a, 1, y0))]
                m.face(SLAB, [(x, y, z) for x, z, y in bed], UP)
    for line, after in zip(flights, flights[1:]):
        corner(m, line, after)


def corner(m, line, after):
    """The slab that closes a landing at the outer side of a bend, just under the treads."""
    side = 1 if line.d[0] * after.d[1] - line.d[1] * after.d[0] < 0 else -1
    o = side * (CLEAR + .03)
    s0, s1 = line.meet(side * 1.005, after, side * 1.005), after.meet(side * 1.005, line, side * 1.005)
    y = line.y(line.length) - .05
    tip = line.at(line.meet(o, after, o), o)
    inner = tuple(p + (q - p) * .28 for p, q in zip(after.a, tip))
    ring = [(inner, y), (line.at(s0 - .6, o), line.y(s0 - .6) - .05), (tip, y),
            (after.at(s1 + .6, o), after.y(s1 + .6) - .05)]
    stone(m, SLAB, [(*p, h) for p, h in ring], .6, 0)


def build(m, grade):
    points = outline(WAY)
    flights = []
    for a, b in zip(points, points[1:]):
        near = [min(range(len(LEVELS)), key=lambda i: math.dist(LEVELS[i][:2], p)) for p in (a, b)]
        flights.append(Line(a, b, LEVELS[near[0]:near[1] + 1]))
    by_the_road(m, grade, flights)
    hump(m, grade, flights)
    garden(m, grade, flights)
    upper(m, grade, flights)
    if m.full:
        edges(m, grade, flights)


SIGHTS = {'farengolts-stairs': Sight('Сходи Фаренгольца', WAY, build)}
