"""The two ponds of Swan Lake with their banks, the dam, the basin of the maiden and the terraces beside the water."""
import math

from sight_kit import Frame, ball, flight, lathe, outline
from swan_lake_figures import maiden, stag, swan_fountain, swan_house
from swan_lake_south import south_terrace, stairs
from swan_lake_parts import (BANK, COPING, GRASS, PAVING, ROCK, ROCK_DARK, RUBBLE, TEAL, WHITE, Axis, bank, crag, ledges, low,
                             noise, railing, run, slab, strip)

BRIDGE = 124339651
# The ponds, ways 343681943 and 343681944 (© OpenStreetMap contributors, ODbL): not among the inputs of the map.
UPPER = [(355.94, -239.76), (375.42, -233.26), (377.89, -222.14), (370.03, -214.06), (348.82, -219.26), (352.37, -229.49)]
LOWER = [(351.16, -236.44), (340.03, -240.03), (336.02, -227.77), (347.15, -224.18)]
DECK_SOUTH, DECK_NORTH = 40.3, 39.1
HIGH, LOW, SHORE, TERRACE = 37.4, 34.7, 37.75, 36.3       # waters of the ponds, the shore by the basin, the lower terrace
WATER, FOAM = 'water__4f7f86', 'plain__cfdadb'
P1, P2, P3, P4, P5, P6 = UPPER
NE, NW, SW, SE = LOWER
NORTH = Axis(P1, P2)                                      # along the north shore; u < 0 is away from the water
SPAN = Axis(*outline(BRIDGE))


def shore(s, o):
    """`o` metres north of the shore line."""
    return NORTH.at(s, -o)


def upper_pond(m, grade):
    """The green pond level with the shore: the wall under the landing, white kerbs, rough stone to the south."""
    m.lid(WATER, [P1, P2, P3, P4, P5, P6], HIGH)
    foot = HIGH - 1.6
    bank(m, grade, shore(.65, 0), shore(8.6, 0), DECK_NORTH - .02, .5, foot=foot, coping=None)
    NORTH.box(m, BANK, .7, 8.5, 0, .85, foot, HIGH + .14)
    NORTH.box(m, WHITE, .68, 8.52, .72, .92, foot, HIGH + .22)
    for a, b in ((shore(18.9, 0), P2), (shore(8.5, 0), shore(15.5, 0)), (P2, P3)):
        bank(m, grade, a, b, SHORE + .1, .4, RUBBLE, WHITE, foot, solid=False)
    for a, b in ((P1, P2), (P2, P3)):                     # nobody walks into the water
        m.solid(a, b, .15, foot, HIGH + 1.2)
    for a, b, count, thick in ((P4, P5, 4, .6), (P3, P4, 3, .7)):
        f = Frame(a, b)                                   # the shore by the cafe follows the ground behind it
        step = f.length / count
        for k in range(count):
            s = step * k - f.length / 2
            y = max(grade(*f.at(s + step * q / 2, -o)) for q in range(3) for o in (1, 2)) + .3
            y = max(y, HIGH + .65)
            bank(m, grade, f.at(s), f.at(s + step), y, thick, RUBBLE, foot=foot, solid=False)
            m.solid(f.at(s, -.3), f.at(s + step, -.3), .3, foot, y + .8)


def dam(m, grade):
    """The dam under the bridge, its stone steps down to the lower pond, and the two piers."""
    foot = min(low(grade, NE, SE), LOW - 1.2) - .8
    for a, b in ((P1, P6), (P6, P5)):
        west = Frame(a, b)
        west.block(m, RUBBLE, -west.length / 2, west.length / 2 + .15, foot, HIGH + .28, 0, 1.15)
        west.block(m, COPING, -west.length / 2, west.length / 2, HIGH + .28, HIGH + .38, -.06, 1.22)
    f, count = Frame(NE, SE), 7 if m.full else 3
    for k in range(count):
        out = .1 - 2.25 * k / count
        f.block(m, BANK if k % 2 else RUBBLE, -f.length / 2 + .02 * k, f.length / 2 - .02 * k, foot,
                LOW + .15 + (HIGH - LOW - .1) * (k + 1) / (count + 1),
                -2.4 - .03 * k, out)
    for s in (8.6, 20.6):
        y = DECK_SOUTH + (DECK_NORTH - DECK_SOUTH) * s / SPAN.length - 1.42
        SPAN.box(m, RUBBLE, s - 1.1, s + 1.1, -1.75, 1.75, foot, y - .16)
        SPAN.box(m, COPING, s - 1.2, s + 1.2, -1.85, 1.85, y - .16, y)
    for s in (12.8, 16.4) if m.full else ():              # steel posts between the piers, on the side of the lower pond
        x, z = SPAN.at(s, -1.6)
        m.beam(TEAL, (x, LOW, z), (x, DECK_NORTH - .9, z), .14)
    m.solid(P5, P1, .5, foot, HIGH + .35)


def basin(m):
    """The round basin that stands out into the pond, and the maiden in it."""
    c, foot, rim = shore(13.4, -.1), HIGH - 1.6, SHORE + .5
    lathe(m, BANK, c, foot, [(1.72, 0), (1.72, rim - .1 - foot)], 22)
    lathe(m, WHITE, c, rim - .12, [(1.78, 0), (1.8, .02), (1.8, .1), (1.72, .13), (1.31, .13)], 22)
    m.lid(WATER, [(c[0] + 1.42 * math.cos(-k * math.pi / 8), c[1] + 1.42 * math.sin(-k * math.pi / 8)) for k in range(16)],
          rim - .16)
    inner = [(c[0] + 1.32 * math.cos(k * math.pi / 11), c[1] + 1.32 * math.sin(k * math.pi / 11)) for k in range(22)]
    for a, b in zip(inner, inner[1:] + inner[:1]) if m.full else ():
        m.face(RUBBLE, [(a[0], rim - .3, a[1]), (b[0], rim - .3, b[1]), (b[0], rim, b[1]), (a[0], rim, a[1])],
               (c[0] - a[0], 0, c[1] - a[1]))
    maiden(m, c, rim - .2, NORTH.d)
    m.round_solid(c, 1.75, foot, rim + .2)


def east_shore(m, grade):
    """The ramp from the landing, the paved shore, steps into the water, the lawn and the bedded rock behind it."""
    foot = HIGH - 1.6
    e = Axis(P2, P3)
    corner, end = e.at(-1.2, -2.3), e.at(e.length, -1.6)
    slab(m, PAVING, [shore(8.5, .02), shore(15.6, .02), shore(15.6, 2.7), shore(8.5, 2.7)], SHORE, BANK, foot)
    slab(m, GRASS, [shore(15.6, .3), shore(NORTH.length - .2, .3), e.at(.2, -.3), e.at(e.length, -.3), end, corner,
                    shore(15.6, 2.7)], SHORE + .04, BANK, foot)
    m.deck(1.25, (*shore(9, 1.4), SHORE), (*shore(20.4, 1.4), SHORE + .04), (*e.at(10.5, -1.0), SHORE + .04))
    flight(m, PAVING, shore(11.7, 1.45), shore(8.5, 1.45), .95, SHORE, DECK_NORTH)
    for o in (.36, 2.55):
        a, b = shore(11.9, o), shore(8.5, o)
        m.beam(WHITE, (a[0], SHORE + .25, a[1]), (b[0], DECK_NORTH + .25, b[1]), .22, .6)
        m.solid(a, b, .15, SHORE - .5, DECK_NORTH + .6)
    for k in range(4):                                    # broad steps go on under the water
        NORTH.box(m, COPING if k % 2 else RUBBLE, 15.5 - .1 * k, 18.9 + .1 * k, -.35 - .025 * k, .3 + .42 * k, foot,
                  SHORE - .12 * (k + 1) + .02 * (k == 0))
    way = [(shore(8.5, 3.95), DECK_NORTH), (shore(14, 3.95), 40.0), (shore(20.0, 3.9), 41.1),
           ((379.9, -233.8), max(42.1, grade(379.9, -233.8) + .3))]
    right = [Axis(way[max(k - 1, 0)][0], way[min(k + 1, 3)][0]).r for k in range(4)]
    edge = lambda k, u: (way[k][0][0] + right[k][0] * u, way[k][0][1] + right[k][1] * u)
    at = lambda k, u, drop=0.0: (edge(k, u)[0], way[k][1] - drop, edge(k, u)[1])
    strip(m, PAVING, [(at(k, -1.3), at(k, 1.3)) for k in range(4)])
    m.deck(1.3, *[(*p, y) for p, y in way])
    strip(m, GRASS, [(at(k, -1.95, -.02), at(k, -1.3, .02)) for k in range(4)])      # up to the wall of field stone
    for k in range(3):
        a, b = edge(k, 1.32), edge(k + 1, 1.32)
        f = Frame(a, b)
        for y0, y1, out, mat in ((foot, SHORE + .75, .62, ROCK),
                                 (SHORE + .7, min(way[k][1], way[k + 1][1]) - .55, .3, ROCK_DARK)):
            pieces = 3 if m.full and y1 > y0 + .35 else 1 if y1 > y0 + .35 else 0
            for j in range(pieces):
                s0, s1 = (-f.length / 2 + f.length * q / pieces for q in (j, j + 1))
                f.block(m, mat, s0 + .03 * (not (k or j)), s1, y0, y1 - .3 * noise(j, k, out), -.5, out + .35 * noise(k, j, y0))
        m.face(RUBBLE, [(a[0], foot, a[1]), (b[0], foot, b[1]), at(k + 1, 1.32), at(k, 1.32)], f.out)
        railing(m, [at(k, 1.2), at(k + 1, 1.2)], bars=False)
    for s, r in ((2.2, .2), (4.4, .32)):                  # balls of woven willow on the lawn
        p = e.at(s, -1.0)
        ball(m, 'plain__8a6a41', (p[0], SHORE + r, p[1]), r)


def lower_pond(m, grade):
    """The pond on the edge of the canyon: weir, banks, balustrade to the south, fountain and house of the swans."""
    m.lid(WATER, [NE, NW, SW, SE], LOW)
    west = Frame(NW, SW)
    foot = min(low(grade, SW, NW, 2.0), LOW - 4) - 1
    west.block(m, RUBBLE, -west.length / 2, west.length / 2, foot, LOW + .1, -.55, .1)
    ledges(m, NW, SW, LOW - .15, foot, 2.0, back=.1)
    fall = ((LOW + .12, .13), (LOW - .5, .75), (LOW - 1.8, 1.4), (LOW - 4, 2.15), (min(foot + 1.1, LOW - 4.6), 2.4))
    for j in range(5 if m.full else 1):                   # the brook leaves over the edge of the rock in threads
        s, w = 2.6 + .36 * j, (.07 + .1 * noise(j, 5)) if m.full else .6
        for (y1, o1), (y0, o0) in zip(fall, fall[1:]):
            m.face(FOAM, [west.p(s - w, y1, o1), west.p(s + w, y1, o1), west.p(s + w, y0, o0), west.p(s - w, y0, o0)], west.out)
    m.solid(SW, NW, .3, foot, LOW + .9)
    bank(m, grade, SE, SW, LOW + .75, .6, RUBBLE, COPING, LOW - 1.2)
    f = Frame(SE, SW)
    if grade(*f.at(0, -2)) < LOW + .7:                    # earth behind the bank, unless the slope covers it
        h = f.length / 2
        slab(m, GRASS, [f.at(-h, -.55), f.at(h, -.55), f.at(h + .4, -2.2), f.at(-h - .6, -2.2)], LOW + .73, RUBBLE, LOW - 1.4)
    run(m, [(*f.at(-f.length / 2 + .24, -.3), LOW + .73), (*f.at(f.length / 2 + .05, -.3), LOW + .73)], bay=2.35)
    south_terrace(m, grade, f.at(f.length / 2 - .3, -.25), f.d)
    swan_fountain(m, (343.6, -231.9), LOW)
    swan_house(m, (339.4, -233.0), LOW, (.95, .3))


def lower_terrace(m, grade):
    """The walk over the canyon beside the lower pond, crazy paving between a balustrade and a bed of irises."""
    y = TERRACE
    ring = [(351.3, -236.55), (340.15, -240.15), (339.0, -243.2), (339.0, -248.6), (340.6, -253.6), (344.6, -252.6),
            (345.4, -249.4), shore(-8, 5),
            shore(-8, 2.6), shore(-3.6, 2.6), shore(-1.0, 1.0)]
    slab(m, PAVING, ring, y, BANK, LOW - 1.6)
    m.deck(1.5, (350.5, -238.4, y), (341.6, -241.4, y), (341.0, -248, y), (342.6, -252.8, y))
    edge = [(350.6, -236.95), (340.35, -240.3), (339.25, -243.3), (339.25, -248.5), (340.8, -253.3)]
    run(m, [(*p, y) for p in edge], bay=2.45)
    face = [ring[0], *ring[1:5]]
    for k, (a, b) in enumerate(zip(face, face[1:])):
        foot = min(low(grade, a, b, 2.0), LOW - 1) - 1
        g = Frame(b, a)
        g.block(m, BANK, -g.length / 2, g.length / 2, foot, y - .03, -.6, .02)
        if k and foot < LOW - 3:
            ledges(m, b, a, y - 1.0, foot, 4.0 + k, back=.2)
    bed = [(350.2, -243.7), (344.6, -245.7), (345.0, -243.6), (349.6, -241.9)]
    slab(m, RUBBLE, bed, y + .75, RUBBLE, y - .3)
    slab(m, GRASS, [(p[0] * .93 + 347.3 * .07, p[1] * .93 - 243.7 * .07) for p in bed], y + .8, GRASS, y + .7)
    for a, b in zip(bed, bed[1:] + bed[:1]):
        m.solid(a, b, .2, y - .3, y + .8)
    for k in range(16 if m.full else 0):                  # irises
        t, q = (k + .5) / 16, noise(k, 3)
        p = (345.3 + 4.3 * t, -245.1 + 1.45 * t + 1.3 * q)
        lathe(m, 'plain__59763f', p, y + .78, [(.05, 0), (.17, .45), (.02, .6)], 4)
        lathe(m, 'plain__6a5a9a', p, y + 1.3, [(.02, 0), (.07, .1), (.01, .2)], 4)
    stairs(m, shore(-14.4, 3.97), shore(-7.95, 3.97), y, DECK_NORTH)       # on the line of way 343681940
    outcrop(m, grade, (336.9, -245.9), y)


def outcrop(m, grade, c, y):
    """Bedded rock that fills the corner under the terrace wall, a low plinth of dry stone on it and the stag."""
    base = min(grade(c[0] + dx, c[1] + dz) for dx in (-3.5, 0, 3) for dz in (-4, 0, 4)) - 1
    beds, rows = 6 if m.full else 3, []
    for k in range(beds):
        y0, y1 = (base + (y - 1.25 - base) * q / beds for q in (k, k + 1))
        r = 4.5 - 2 * k / beds
        rows += [(r, y0 + (.03 if k else 0)), (r - .1, y1)]
    crag(m, c, rows, 13, 7.0, squash=(.95, 1.2))
    crag(m, c, [(1.75, y - 1.6), (1.6, y - .75)], 10, 9.0, RUBBLE)
    crag(m, c, [(1.4, y - .85), (1.3, y - .52)], 10, 9.0, COPING)
    stag(m, c, y - .52, (-.85, .5))
    m.solid((c[0] - 1, c[1]), (c[0] + 1, c[1]), .7, y - 1.5, y + 2.5)
