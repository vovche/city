"""The Kushnirska (Stephen Bathory) tower and the Vitriana gate beside it, OpenStreetMap ways 170317505 and
446305896: a tower of seven storeys, half round towards the canyon, flat with a gable towards the town.

Heights and openings are measured on eight photographs whose cameras were found by least squares over the map:
moulding 49.5 m, eaves 52.9 m, ridge 57.9 m, that is 25 m over the street. Differences from the map: the photographs
show the arch of the gate a step before the face of the tower, the map 4 m behind it, so the gate runs on to there;
the face is 11 m wide, not 9. The real road lies in a cutting a metre or two deeper than the terrain of the game:
the gate is raised by .9 m to keep its arch 4.3 m high, and the skirt at the foot of the drum is lower than in life.
The skirt stands up to 1.7 m outside of the outline; where the footpath 673601953 passes 1.3 m from the wall it is
steeper than in life and leaves the path free. The ridge runs almost level to the middle of the drum and ends there
in a hip, as photographs 08 and 14 show.
guess: the foot of the west wall.
"""
import math

from sight_kit import DOWN, UP, Frame, Hole, Sight
import kushnir_tower_parts as parts
from castle_kit import BRICK, DARK, lerp, unit
from kushnir_tower_parts import COPING, MOSSY, SLATE, STONE, TOWN, WHITE
from kushnir_tower_plan import (APEX, BELT, C, DRUM, EAVE, FIRST, LAST, R, RIDGE, ROUND, SIDE, SIDES, blunt, chance, hole, plan,
                                polar, tops)
from kushnir_tower_trim import details, tuft

WORN = 'stone_rubble__8d8671'
SKIRT = (-43.0, -186.5)
HIP = 4.1                                                 # the end of the ridge over the eaves
PATH = (-110.0, 9.2)                                      # where the footpath is nearest to the drum, free up to there


def shell(m, foot, door):
    """The walls in two tiers, leaning inwards by half a metre."""
    levels = [(plan(o, m.full), y) for o, y in ((0, foot), (-.4, BELT), (-.45, EAVE))]
    for (low, y0), (high, y1) in zip(levels, levels[1:]):
        for k, (a, name) in enumerate(low):
            b, a1, b1 = low[(k + 1) % len(low)][0], high[k][0], high[(k + 1) % len(low)][0]
            wide, side = math.dist(a, b), name.rstrip('012345')
            if side == 'drum':
                step = (LAST - FIRST) / sum(n == 'drum' for _, n in low)
                begin = FIRST + step * [n for _, n in low[:k]].count('drum')
                near = lambda r: max(r[2] / 2 + .06, min(wide - r[2] / 2 - .06, wide * (r[0] - begin) / step))
                rows = [(near(r), r) for r in DRUM if begin >= r[0] > begin + step]
            else:
                rows = [(r[0], r) for r in SIDES.get(name, ())]
            holes = [hole(s - wide / 2, r) for s, r in rows if y0 <= r[1] < y1]
            if name == 'front' and y0 == foot:
                holes.append(Hole(door[0] + .9 - wide / 2, door[1], 1.35, 2.35, back=DARK, deep=.5, trim=WHITE))
            bricks = BRICK if {r[-1] for _, r in rows if y0 <= r[1] < y1} == {BRICK} else None
            m.panel(STONE, a, b, y0, y1, holes, a1, b1, edge=bricks,
                    u0=k * 1.27, axis={'drum': C, 'corner': blunt()[1]}.get(side))
    line = [p for p, _ in plan(-.35, m.full)]
    for a, b in zip(line, line[1:] + line[:1]):
        inside = Frame(a, b)
        m.solid(inside.at(-inside.length / 2, -.4), inside.at(inside.length / 2, -.4), .4, foot, EAVE)


def moulding(m, mat, inner, outer, low, high, front=True):
    """A slab round the tower between two offsets; `low` and `high`: heights for every point of the plan."""
    a, b = ([p for p, _ in plan(o, m.full)] for o in (inner, outer))
    for k in range(len(a) if front else len(a) - 1):
        i, j = (k, (k + 1) % len(a)) if front else (k + 1, (k + 2) % len(a))
        out = Frame(b[i], b[j]).out
        at = lambda p, y: (p[0], y, p[1])
        m.face(mat, [at(b[i], low[i]), at(b[j], low[j]), at(b[j], high[j]), at(b[i], high[i])], out)
        m.face(mat, [at(a[i], low[i]), at(a[j], low[j]), at(b[j], low[j]), at(b[i], low[i])], DOWN)
        m.face(mat, [at(a[i], high[i]), at(a[j], high[j]), at(b[j], high[j]), at(b[i], high[i])], UP)


def crown(m):
    """Gable, eaves and the slates: a ridge almost level to the middle of the drum, a hip round it."""
    top, o = tops(m), -.45
    left, right = -.45, SIDE - ROUND

    def slope(s):
        if s < APEX:
            return EAVE + (RIDGE - EAVE) * (s - left) / (APEX - left)
        return RIDGE - (RIDGE - top[1]) * (s - APEX) / (right - APEX)
    a, b, y = 1.2, 6.9, 54.3
    for part in ([(left, EAVE), (a, EAVE), (a, slope(a))], [(b, EAVE), (right, EAVE), (right, top[1]), (b, slope(b))],
                 [(a, y), (b, y), (b, slope(b)), (APEX, RIDGE), (a, slope(a))]):
        TOWN.shape(m, STONE, part, o)
    small = [Hole(s - (a + b) / 2, 53.35, .5, .5, back=DARK, deep=.25) for s in (1.85, 5.95)]
    TOWN.wall(m, STONE, a, b, EAVE, y, o, small if m.full else ())
    points = plan(o, m.full)
    for k in range(1, len(points)):                        # the wall over the eaves round the blunt corner
        (p, name), (q, _) = points[k], points[(k + 1) % len(points)]
        if name.startswith('corner'):
            m.face(STONE, [(p[0], EAVE, p[1]), (q[0], EAVE, q[1]), (q[0], top[k + 1], q[1]), (p[0], top[k], p[1])],
                   Frame(p, q).out)
    moulding(m, COPING, -.6, -.22, [h - .2 for h in top], top, False)
    moulding(m, SLATE, -.6, -.1, [h + .02 for h in top], [h + .1 for h in top], False)
    for p, q in (((left - .2, slope(left - .2) + .26), (APEX, RIDGE + .12)), ((APEX, RIDGE + .12), (right + .1, top[1] + .06))):
        m.beam(COPING, TOWN.p(p[0], p[1], o - .01), TOWN.p(q[0], q[1], o - .01), .8, .34)
    r0, r1 = (*TOWN.at(APEX, o + .1), RIDGE + .2), (C[0], C[1] + .8, EAVE + HIP)
    ridge = lambda t: (r0[0] + (r1[0] - r0[0]) * t, r0[2] + (r1[2] - r0[2]) * t, r0[1] + (r1[1] - r0[1]) * t)
    edge = plan(-.1, m.full)
    for k in range(1, len(edge)):
        p, name = edge[k]
        q, after = edge[(k + 1) % len(edge)]
        place = {'east': 0, 'drum': 1, 'west0': 1, 'west1': .82, 'west2': .2, 'front': 0}
        t0, t1 = place.get(name, 0), place.get(after, 0)
        pts = [(p[0], top[k] + .1, p[1]), (q[0], top[(k + 1) % len(edge)] + .1, q[1]), ridge(t1), ridge(t0)]
        m.face(SLATE, pts[:3], UP)
        if t0 != t1:
            m.face(SLATE, [pts[0], *pts[2:]], UP)


def skirt_foot(d):
    """Radius of the skirt at the ground: narrower beside the footpath."""
    return min(10.55, (PATH[1] + 1) / math.cos(math.radians(max(-60, min(60, d - PATH[0])))) - 1)


def overgrown(d, y):
    """Metres of arc from the slanting, ragged border between the weeds and the bare stone in the west."""
    return (d + 153 + 5 * (y - 32.5)) * .17 + 1.5 * (chance(d // 5, y // .8, 2) - .5) + .9 * (chance(d, y, 3) - .5)


def skirt(m, grade):
    """The stone apron round the foot of the drum: an upright base, a slope overgrown but for its western end."""
    (a, b), count = SKIRT, 48 if m.full else 8
    at = [a + (b - a) * k / count for k in range(count + 1)]
    foot = min(grade(*polar(R + 2, d)) for d in at) - 1.2
    rows = [(10.55, foot), (10.5, 32.5), (10.42, 32.55), (10.1, 33.6), (9.75, 34.7), (9.4, 35.8), (9.05, 36.9), (8.4, 37.15)]
    if m.full:
        rows[2:7] = [lerp(p, q, t / 3) for p, q in zip(rows[2:6], rows[3:7]) for t in range(3)] + [rows[6]]

    def line(r, y, d):
        r = 8.75 + (r - 8.75) * (skirt_foot(d) - 8.75) / 1.8 if r > 8.75 else r
        rough = .14 * chance(d, y) - .07 if m.full and 33 < y < 36 else 0
        sink = .75 * max(0, min(1, (-176 - d) / 9)) * max(0, y - 32.55) / 4.6      # lower under the pale opening
        return (*polar(r + rough, d), y - sink)
    for (r0, y0), (r1, y1) in zip(rows, rows[1:]):
        for p, q in zip(at, at[1:]):
            pts = [(k[0], k[2], k[1]) for k in (line(r0, y0, p), line(r0, y0, q), line(r1, y1, q), line(r1, y1, p))]
            out = lambda d: unit((math.cos(math.radians(d)), max(0.0, (r0 - r1) / (y1 - y0)), math.sin(math.radians(d))))
            mat = STONE if y0 == foot else MOSSY if overgrown((p + q) / 2, y0) > 0 else WORN
            m.face(mat, pts, out((p + q) / 2), None, [out(d) for d in (p, q, q, p)] if m.full else None)
    for d, sign in ((a, 1), (b, -1)):
        t = math.radians(d)
        pts = [(x, y, z) for x, z, y in (line(r, y, d) for r, y in [(8.0, foot), *rows, (8.0, 37.15)])]
        for i in range(1, len(pts) - 1):
            m.face(STONE, [pts[0], pts[i], pts[i + 1]], (-math.sin(t) * sign, 0, math.cos(t) * sign))
    for p, q in zip(at[::len(at) // 8], at[len(at) // 8::len(at) // 8]):
        m.solid(polar(skirt_foot(p) - .5, p), polar(skirt_foot(q) - .5, q), .5, foot, 37)
    for k in range(330 if m.full else 0):
        d, t = a + (b - a) * chance(k, 1), chance(k, 2)
        x, z, y = line(10.3 - 1.3 * t, 32.6 + 4.3 * t, d)
        if overgrown(d, y) > -.5:
            tuft(m, (x, z), y, .16 + .16 * chance(k, 3))


def build(m, grade):
    foot = min(grade(*p) for p, _ in plan(0, False)) - 1.2
    door = (6.05, grade(*TOWN.at(6.05, .6)) + .12)
    shell(m, foot, door)
    count = len(plan(0, m.full))
    moulding(m, COPING, -.55, -.24, [BELT] * count, [BELT + .22] * count)
    crown(m)
    skirt(m, grade)
    parts.gate(m, grade)
    parts.road_walls(m, grade)
    parts.annex(m, grade)
    if m.full:
        details(m, foot, door)
        parts.weld(m, STONE)


SIGHTS = {'kushnir-tower': Sight('Кушнірська башта (Стефана Баторія) і Вітряна брама', 170317505, build,
                                 replaces=(170317505, 446305896), reach=40)}
