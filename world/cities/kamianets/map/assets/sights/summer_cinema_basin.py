"""The dry basin of the old park beside the summer cinema: c12-cinema/00 (May 2015, camera near 334, -710).

Seen in the photograph: a kerb of straight pieces with a square step and a rounded bay at either end, a flat coping
of grey concrete with a dark red edge, yellow flagstones outside, whitewashed ones inside, a round stub of rough
stones 1.6 m high in the middle, grey gravel round it. By the eye height of 1.7 m: 6.7 m wide, 8.6 m long without
the bays, 0.75 m high. The map does not hold it: the place is known within some 15 m only, the direction is a guess.
No water.
"""
import math

from sight_kit import UP, bush, lathe, leaves, shade, sprout
from summer_cinema_kit import Side, chance

LEVEL = 75.62
PLACE = (331.5, -712.5)
COPING, EDGE = 'stone_plinth__b5b4ae', 'stone_plinth__6e534a'
FLAGS = ('limestone_slab__94815e', 'limestone_slab__857353', 'limestone_slab__a08e6d')
PALE = ('limestone_slab__b7b4ab', 'limestone_slab__9c9990', 'limestone_slab__c6c3bb')
JOINT, STONE = 'stone_rubble__5f5748', 'stone_rubble__6d655a'
HALF, END, STEP, BAY = 3.35, 4.3, (2.3, 2.02), .88


def outline(full, by=0.0):
    """The kerb as (x, z), clockwise seen from above, moved `by` metres inwards: one end mirrored to the other."""
    count = 12 if full else 4
    r = (STEP[1] ** 2 + BAY ** 2) / (2 * BAY)
    centre, end, step, r = END + .2 + BAY - r, END - by, STEP[0] - .7 * by, r - by
    turn = math.acos((end + .2 - centre) / r)
    arc = [(r * math.sin(a), centre + r * math.cos(a)) for a in (turn - 2 * turn * k / count for k in range(count + 1))]
    near = [(HALF - by, end), (step, end), (step, end + .2), *arc, (-step, end + .2), (-step, end), (by - HALF, end)]
    return near + [(-x, -z) for x, z in near]


def cut(ring, p, n):
    """The part of a convex figure on the side of the point `p` that `n` points away from."""
    out, side = [], [(q[0] - p[0]) * n[0] + (q[1] - p[1]) * n[1] for q in ring]
    for k, q in enumerate(ring):
        a, b, r = side[k - 1], side[k], ring[k - 1]
        if a * b < 0:
            out.append(tuple(r[i] + (q[i] - r[i]) * a / (a - b) for i in (0, 1)))
        if b <= 0:
            out.append(q)
    return out


def crazy(length, y0, y1, key, size=.27):
    """Irregular flags on a band `length` by y0..y1: the cells round uneven points, set in thin joints."""
    rows = max(1, round((y1 - y0) / size))
    count = round(length / size / 1.1)
    seeds = [(length * (k + .5 * (j % 2) + .75 * chance(key, k, j)) / count,
              y0 + (y1 - y0) * (j + .1 + .8 * chance(key, k, j, 1)) / rows)
             for k in range(count) for j in range(rows) if chance(key, k, j, 2) > .16]
    for c in seeds:
        ring = [(max(0, c[0] - .5), y0), (min(length, c[0] + .5), y0), (min(length, c[0] + .5), y1),
                (max(0, c[0] - .5), y1)]
        for q in seeds:
            long = math.dist(c, q)
            if 0 < long < 1.1:
                n = ((q[0] - c[0]) / long, (q[1] - c[1]) / long)
                ring = cut(ring, (c[0] + n[0] * (long / 2 - .009), c[1] + n[1] * (long / 2 - .009)), n)
        if len(ring) > 2:
            yield ring


def facing(m, sides, tones, y0, y1, key):
    """Crazy paving set on edge that runs round every corner of the band of wall lines `sides`."""
    if not m.full:
        return
    ends = [0.0]
    for f in sides:
        ends.append(ends[-1] + f.length)
    for n, ring in enumerate(crazy(ends[-1], y0, y1, key)):
        tone = tones[int(3 * chance(key, n))]
        for f, a, b in zip(sides, ends, ends[1:]):
            part = cut(cut(ring, (a, 0), (-1, 0)), (b, 0), (1, 0)) if ring else []
            if len(part) > 2:
                f.shape(m, tone, [(s - a - f.length / 2, y) for s, y in part], .02)


def kerb(m, place):
    ring, inner, lip, bed = (outline(m.full, by) for by in (0, .48, -.06, .54))
    count = len(ring)
    line = lambda pts, k: Side(place(pts[k]), place(pts[(k + 1) % count]), LEVEL)
    facing(m, [Side(f.b, f.a, LEVEL) for f in (line(ring, k) for k in reversed(range(count)))], FLAGS, -.2, .56, 1)
    facing(m, [line(inner, k) for k in range(count)], PALE, .14, .56, 2)
    for k in range(count):
        q = (k + 1) % count
        f = Side(place(ring[q]), place(ring[k]), LEVEL)
        g = Side(place(inner[k]), place(inner[q]), LEVEL)
        m.panel(JOINT, f.a, f.b, LEVEL - .9, LEVEL + .58)
        m.panel(PALE[1], g.a, g.b, LEVEL - .1, LEVEL + .58)
        a, b, c, d = (place(p) for p in (lip[k], lip[q], bed[q], bed[k]))
        m.face(COPING, [(x, LEVEL + .76, z) for x, z in (a, b, c, d)], UP)
        for r0, r1, inwards in ((b, a, False), (d, c, True)):
            m.panel(COPING if inwards else EDGE, r0, r1, LEVEL + .57, LEVEL + .76)
        for p0, p1 in ((lip, ring), (bed, inner)):
            low = [place(p) for p in (p0[k], p0[q], p1[q], p1[k])]
            m.face(EDGE, [(x, LEVEL + .57, z) for x, z in low], (0, -1, 0))
        if f.length > .5 or k % 3 == 0:
            f.solid(m, -f.length / 2, f.length / 2, -.9, .76)
    m.lid('floor_stone_plinth__a5a49e', [place(p) for p in inner], LEVEL + .12)
    m.deck(2.5, (*place((0, -4.2)), LEVEL + .12), (*place((0, 4.2)), LEVEL + .12))


def stub(m, c):
    """Rough dark stones round a core, split slabs on top."""
    y = LEVEL + .1
    lathe(m, STONE, c, y, [(.52, 0), (.5, .8), (.52, 1.52), (.01, 1.53)], 12)
    m.round_solid(c, .6, y, y + 1.55)
    if not m.full:
        return
    for row in range(8):
        for k in range(10):
            a = 2 * math.pi * (k + .5 * (row % 2) + .3 * chance(row, k)) / 10
            r, high = .47 + .07 * chance(row, k, 1), .1 + .05 * chance(row, k, 2)
            middle, turn = y + .1 + row * .19 + .05 * chance(row, k, 3), a + math.pi / 2 + (chance(row, k, 4) - .5) * .7
            m.box(shade(STONE, (.7, .9, 1.1, 1.1)[int(4 * chance(row, k, 5))]), (c[0] + r * math.cos(a),
                                                                                 c[1] + r * math.sin(a)),
                  (math.cos(turn), math.sin(turn)), .13 + .07 * chance(row, k, 6), .1, middle - high, middle + high,
                  bottom=True)
    for k in range(6):
        a = 1.05 * k
        m.box(shade('limestone_slab__9d978a', (.9, 1.1)[k % 2]), (c[0] + .3 * math.cos(a), c[1] + .3 * math.sin(a)),
              (math.cos(a + 1.3), math.sin(a + 1.3)), .22, .2, y + 1.5, y + 1.58 + .05 * chance(k, 2))


def gravel(m, grade):
    """The glade of grey gravel on the level place of pads.json; its cells lie within those of the terrain."""
    cells = [(320 + 2.5 * i, -720 + 2.5 * j) for i in range(8) for j in range(8)]
    cells = [(x, z) for x, z in cells if (x > 324 or z < -711) and (x > 329 or z < -706) and (x < 334 or z > -716)]
    corners = lambda x, z: ((x, z), (x + 2.5, z), (x + 2.5, z + 2.5), (x, z + 2.5))
    used = [p for c in cells for p in corners(*c)]

    def soft(p):
        """The outer corners drawn in by an uneven step, towards the middle of the cells that hold them."""
        if used.count(p) == 4:
            return p
        own = [(x + 1.25, z + 1.25) for x, z in cells if p in corners(x, z)]
        by = .1 + .5 * chance(*p) if len(own) < 3 else 0
        return tuple(p[k] + (sum(c[k] for c in own) / len(own) - p[k]) * by for k in (0, 1))

    for cell in cells:
        ring = [soft(p) for p in corners(*cell)]
        m.face('floor_gravel__a2a09b', [(x, grade(x, z) + .03, z) for x, z in ring], UP)


def basin(m, grade):
    place = lambda p: (PLACE[0] + p[0], PLACE[1] + p[1])
    kerb(m, place)
    stub(m, place((0, 0)))
    gravel(m, grade)
    weeds = ((-3.9, 4.6), (1.2, 6.0), (3.8, 4.4), (-1.0, 5.9), (3.7, -2.0), (-3.8, -1.2), (-.4, -5.7), (-6.2, 1.5),
             (-7.4, -2.4), (4.6, 7.0), (6.0, 1.0), (2.6, 9.0))
    for k, (x, z) in enumerate(weeds):
        c = place((x, z))
        if m.full:
            sprout(m, 'plain__5d7a3a', c, grade(*c), .22, .16 + .1 * chance(k), 6, k)
    for x, z in ((-4.4, 3.2), (4.4, -4.6)):
        c = place((x, z))
        leaves(m, c, grade(*c) - .04, .3, .28)
    for x, z in ((321.5, -722.4), (328.0, -722.2), (338.2, -718.6), (342.4, -713.0), (342.2, -706.5), (322.6, -706.6)):
        bush(m, (x, z), 1.3 + .5 * chance(x, z))               # brushwood on the banks round the glade
