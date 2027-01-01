"""The alley of sculptures by Swan Lake: the kissing cherubs on their white column, the birds in flight over the springs,
the white house of the swans, the balustrade of the south shore, the swan on a pedestal and the ball of stones.

swan_lake.py has the ponds, the maiden, the frog, the eagle, the stag, the lions' spring and the terraces: nothing of it here.
Photographs (alley/NN; the newest state: 2026): 05, 06, 07, 09, 10: smooth white column .6 m thick with a seam below its
head, a round capital with a wave band, two cherubs face to face, the curly one with a scarf and a rose to the west, the one
with butterfly wings to the east; a slab of old stone on a wall of dark rock at the south end of the bridge, about 1 m over
the walk beside it (06), a rail of wrought scrolls with padlocks (black in 06, green in 10); 05, 06, 08: a row of metal birds
at a plain rail on the wall over the springs, rusty brown in 06; 03, 06: white balustrade between the walk and the pond;
10: a ball of stones in a wire cage and a white swan before the wall of the cafe; 03, 12 (2015, 2017): the white
house of the swans, six-sided under a dome with metal flowers, on a raft.
guess: the slab stands 2 m further over the pond than in 06, for the mapped bridge and walk are wider than the real ones;
the cloth round the hips, the back of every figure; the height of the slab (level with the bridge, about 1 m over the walk);
the length of the wall below the cafe and the places of the swan and the ball before it (10 shows only what they stand
beside), the place of the raft (from the angles of 12) and whether it still floats in 2026.
INTEGRATION: the walk beside the pond needs its own `pads` of the map's site.json; swan_lake.py has to be built on the same
ground, for the balustrade stands on its bank. Left out: words on the column, the steps beside the slab
(they lie on the mapped walk), the stone table by the lawn (06; no room beside the walk of swan_lake.py).
"""
import math

from alley_angels_parts import bird, scarf_cherub, scroll, winged_cherub, wire
from alley_angels_stone import curve, vine
from alley_angels_yard import cafe_wall
from sight_kit import DOWN, UP, Frame, Sight, annulus, circle, lathe, ring
from swan_lake import RISE
from swan_lake_parts import BANK, COPING, IRON, PAVING, RUBBLE, WHITE, Axis, balustrade, low, noise
from swan_lake_water import BRIDGE, HIGH, P3, P4, P5, SPAN, shore

FLOOR = 40.15                                             # the bridge beside it: 40.3 at its end, 40.1 here
S0, S1, U0, U1 = 3.55, 6.0, 2.2, 4.8                      # the slab along the bridge and to its right
ROCK = 'limestone_rock__7d766a'
SHAFT, HEAD = 1.85, .17


def column(m, c, y):
    """The shaft, its capital and the two cherubs."""
    lathe(m, WHITE, c, y, [(.3, -.05), (.3, SHAFT * .84), (.311, SHAFT * .842), (.311, SHAFT)], 28)
    top = y + SHAFT
    rows = [(.4, 0), (.415, .025), (.415, .04), (.43, .05), (.43, .1), (.415, .105), (.45, .12), (.455, .145), (.44, HEAD)]
    sides = 32 if m.full else 8
    ring(m, WHITE, c, [(r, top + h) for r, h in (rows if m.full else rows[::4])], sides)
    annulus(m, WHITE, c, .2, .4, top, sides, DOWN)
    m.lid(WHITE, circle(c, .44, sides), top + HEAD)
    if m.full:
        vine(m, WHITE, c, top + .075, .43)
    d = SPAN.r
    scarf_cherub(m, c, top + HEAD - .012, d)
    winged_cherub(m, c, top + HEAD - .012, (-d[0], -d[1]))


def scrolls(m, f, s0, s1, y):
    """One panel of the rail: a twisted bar in the middle, scrolls that mirror each other about it and about its half."""
    middle, half = (s0 + s1) / 2, (s1 - s0) / 2
    r = min(.075, half * .2)
    m.beam(IRON, f.p(middle, y + .1), f.p(middle, y + .95), .02)
    for sign in (-1, 1):
        at = lambda s, h: f.p(middle + sign * s, y + h)
        m.beam(IRON, at(half * .5, .1), at(half * .5, .95), .016)
        for up in (-1, 1):
            place = lambda s, h: at(s, .525 + up * h)
            a = scroll(m, IRON, place, (half * .26, .13), r, math.pi / 2, -1)
            b = scroll(m, IRON, place, (half * .78, .12), r, math.pi / 2, 1)
            top = half * .52, .25
            wire(m, IRON, place, curve([a, (half * .4, .225), top, (half * .64, .22), b]))
            e = scroll(m, IRON, place, (half * .8, .325), r * .75, -math.pi / 2, -1)
            wire(m, IRON, place, curve([e, (half * .55, .275), (half * .25, .34), (0, .41)]))


def rail(m, a, b, y, panels):
    """Black wrought rail from a to b, panels between square posts."""
    f = Frame(a, b)
    h = f.length / 2
    m.beam(IRON, f.p(-h, y + .97), f.p(h, y + .97), .06, .045)
    if m.full:
        m.beam(IRON, f.p(-h, y + .1), f.p(h, y + .1), .035)
    for k in range(panels + 1):
        s = -h + f.length * k / panels
        m.box(IRON, f.at(s), f.d, .028, .028, y - .02, y + .95)
        if k < panels and m.full:
            scrolls(m, f, s, s + f.length / panels, y)


def padlock(m, p, colour, d):
    x, y, z = p
    m.box(colour, (x, z), d, .032, .014, y - .1, y - .045, bottom=True)
    for s in (-.02, .02):
        m.beam('metal_painted__a9abac', (x + d[0] * s, y - .05, z + d[1] * s), (x + d[0] * s * .8, y, z + d[1] * s * .8), .009)


def slab(m, grade):
    """The old stone slab on its wall of rock beside the bridge, the rail round it and the column."""
    corners = [SPAN.at(s, u) for s, u in ((S0, U0), (S0, U1), (S1, U1), (S1, U0))]
    foot = min(low(grade, a, b) for a, b in zip(corners, corners[1:] + corners[:1])) - .9
    SPAN.box(m, ROCK, S0 + .1, S1 - .1, U0 + .1, U1 - .1, foot, FLOOR - .09)
    SPAN.box(m, 'stone_plinth__8b8578', S0, S1, U0, U1, FLOOR - .11, FLOOR)
    beds = [max(foot, 36.9)]
    while m.full and beds[-1] < FLOOR - .3:               # uneven beds of the wall
        beds.append(min(FLOOR - .14, beds[-1] + .16 + .26 * noise(len(beds), 8)))
    for k, (y0, y1) in enumerate(zip(beds, beds[1:])):
        for i, (a, b) in enumerate(zip(corners, corners[1:] + corners[:1])):
            f = Frame(a, b)
            end = f.length / 2 - (.1 if i % 2 else .02)       # the long sides bind the corners
            cuts = [-end, *(f.length * (j / 3 - .5) + .7 * noise(k, j, i) - .35 for j in (1, 2)), end]
            for j, (s0, s1) in enumerate(zip(cuts, cuts[1:])):
                f.block(m, ROCK if (j + k) % 3 else 'limestone_rock__8f8779', s0 + .008, s1 - .008, y0 + .008, y1 - .008, -.2,
                        -.075 + .12 * noise(j, k, i + 5))
    e = .1
    sw, se, ne, nw = (SPAN.at(s, u) for s, u in ((S0 + e, U0 + e), (S0 + e, U1 - e), (S1 - e, U1 - e), (S1 - e, U0 + e)))
    for a, b, panels in ((sw, se, 2), (se, ne, 2), (ne, nw, 2)):
        rail(m, a, b, FLOOR, panels)
    for a, b, t, colour in ((se, ne, .3, 'metal_painted__b5252b'), (se, ne, .62, 'metal_painted__a98a3c'),
                            (ne, nw, .4, 'metal_painted__4c4f52'), (sw, se, .7, 'metal_painted__a98a3c')) if m.full else ():
        q = tuple(p + (r - p) * t for p, r in zip(a, b))
        padlock(m, (q[0], FLOOR + .945, q[1]), colour, Frame(a, b).d)
    m.solid(SPAN.at(S0, (U0 + U1) / 2), SPAN.at(S1, (U0 + U1) / 2), (U1 - U0) / 2, foot, FLOOR + 1.1)
    column(m, SPAN.at(4.95, 3.55), FLOOR)


def bank_top(grade, f, count, k):
    """The top of the k-th step of a bank of swan_lake.py (upper_pond), which follows the ground behind it."""
    s, step = f.length * (k / count - .5), f.length / count
    return max(HIGH + .65, max(grade(*f.at(s + step * q / 2, -o)) for q in range(3) for o in (1, 2)) + .3)


def south_balustrade(m, grade):
    """White balusters on the bank between the walk and the pond, level by level, and one bay round the corner."""
    f, g, back = Frame(P4, P5), Frame(P3, P4), .27
    step, end = f.length / 4, f.length / 2 - 3.2
    turn = -back * (1 - sum(p * q for p, q in zip(f.n, g.n))) / sum(p * q for p, q in zip(f.d, g.n))
    corner = f.at(turn - f.length / 2, -back)
    runs = [[(corner[0] - 2.4 * g.d[0], corner[1] - 2.4 * g.d[1]), corner, bank_top(grade, g, 3, 2)]]
    for k in range(4):
        q, top = f.at(min(step * (k + 1) - f.length / 2, end), -back), bank_top(grade, f, 4, k)
        if k and abs(runs[-1][2] - top) < .02:
            runs[-1][1] = q
        else:
            runs.append([runs[-1][1], q, top])
    for k, (a, b, top) in enumerate(runs):                # the post at a step belongs to the higher run
        after, before = k + 1 < len(runs) and runs[k + 1][2] <= top, k and runs[k - 1][2] > top
        h = Frame(a, b)
        balustrade(m, h.at((.22 if before else 0) - h.length / 2), top - .01,
                   h.at(h.length / 2 - (0 if after or k + 1 == len(runs) else .22)), top - .01, 2.4,
                   first=not before, last=after or k + 1 == len(runs))
    paving(m, grade, f, end + 2.2)


def paving(m, grade, f, end):
    """The strip of old flags along the balustrade (06), from the walk up to the bank, over the dip of the 5 m terrain."""
    count, half = 8, f.length / 2
    rows = []
    for k in range(count + 1):
        s = -half + .9 + (end + half - .9) * k / count
        tops = {bank_top(grade, f, 4, min(3, max(0, int((s + half + e) / f.length * 4)))) for e in (-.01, .01)}
        rows.append((s, min(tops) - .15, grade(*f.at(s, -2.7)) + .05))
    for (s0, a0, b0), (s1, a1, b1) in zip(rows, rows[1:]):
        p, q, r, t = f.p(s0, a0, -.62), f.p(s1, a1, -.62), f.p(s1, b1, -2.7), f.p(s0, b0, -2.7)
        m.face(PAVING, [p, q, r], UP)
        m.face(PAVING, [p, r, t], UP)
        m.face(BANK, [t, r, (r[0], b1 - 1.0, r[2]), (t[0], b0 - 1.0, t[2])], tuple(-v for v in f.out))
    for (s, a, b), sign in ((rows[0], -1), (rows[-1], 1)):
        p, q = f.p(s, a, -.62), f.p(s, b, -2.7)
        m.face(BANK, [p, q, (q[0], b - 1.6, q[2]), (p[0], a - 1.9, p[2])], (f.d[0] * sign, 0, f.d[1] * sign))
    m.deck(1.0, *[(*f.at(s, -1.66), (a + b) / 2) for s, a, b in rows])


def bird_row(m):
    """Metal birds that fly west along a plain rail on the wall of field stone over the springs."""
    points = [(*RISE.at(-1.7, 9.15), 41.7), (*shore(14, 5.65), 42.0), (*shore(19.9, 5.6), 42.9), (382.0, -234.4, 43.5)]
    grey, height = 'metal_painted__8d9091', .85
    for n, (p, q) in enumerate(zip(points, points[1:])):
        ax = Axis(p[:2], q[:2])
        at = lambda s, h, u=-.2: (*(v := ax.at(s, u))[:1], p[2] + (q[2] - p[2]) * s / ax.length + h, v[1])
        for h in (height, .45) if m.full else (height,):
            m.beam(grey, at(0, h), at(ax.length, h), .035)
        count = max(1, round(ax.length / 1.5))
        for k in range(count + (n == 2)):
            s = ax.length * k / count
            m.beam(grey, at(s, -.15), at(s, height), .035)
        for k in range(count):
            bird(m, *flying(at(ax.length * (k + .5) / count, .28 + .04 * noise(k, n), -.12)), (-ax.d[0], -ax.d[1]), 1.36)
    a, b = (*shore(7.83, 9.8), 41.7), (*shore(8.3, 7.65), 40.35)     # the rail goes down beside the stairs with one more bird
    ax = Axis(a[:2], b[:2])
    at = lambda t, h, u=0.0: (*(v := ax.at(ax.length * t, u))[:1], a[2] + (b[2] - a[2]) * t + h, v[1])
    for h in (height, .45) if m.full else (height,):
        m.beam(grey, at(0, h), at(1, h), .035)
    for t in (.02, .5, 1):
        x, y, z = at(t, height)
        m.beam(grey, (x, 39.3, z), (x, y, z), .035)
    bird(m, *flying(at(.55, .3, .12)), ax.d, 1.1)


def flying(p):
    return (p[0], p[2]), p[1]


def swan_dome(m, c, look):
    """The white house of the swans on its raft: six posts, balusters, a dome of six sheets with metal flowers."""
    ax = Axis(c, (c[0] + look[0], c[1] + look[1]))
    y, white, flower = HIGH + .14, 'metal_painted__e6e8e8', 'metal_painted__7f8566'
    ax.box(m, 'wood_planks__8f8d80', -1.6, 1.6, -1.6, 1.6, HIGH - .25, y)
    turn = math.atan2(look[1], look[0])
    sides = 6
    ring(m, 'plaster_worn__9a9682', c, [(.8, y - .02), (.8, y + 1.6)], sides, turn=turn, smooth=False)
    corners = circle(c, .92, sides, turn)
    for a, b in zip(corners, corners[1:] + corners[:1]):
        f = Frame(a, b)
        m.box(WHITE, a, f.d, .06, .06, y - .02, y + 1.6)
        for h in (.06, .86) if m.full else (.86,):
            f.block(m, WHITE, -f.length / 2, f.length / 2, y + h - .03, y + h + .03, -.05, .02)
        for k in range(4 if m.full else 0):
            ring(m, WHITE, f.at((k - 1.5) * .19),
                 [(.032, y + .08), (.026, y + .3), (.036, y + .45), (.024, y + .6), (.034, y + .84)], 6)
    eaves = y + 1.55
    rows = [(1.05, 0), (1.02, .28), (.88, .58), (.62, .84), (.32, .98), (.02, 1.03)]
    rows = rows if m.full else rows[::2] + rows[-1:]
    ring(m, white, c, [(r, eaves + h) for r, h in rows], sides, turn=turn, smooth=False)
    annulus(m, white, c, .7, 1.05, eaves, sides, DOWN, turn=turn)
    for k in range(18 if m.full else 0):                  # flowers of sheet metal
        low_row = k < 12
        a = turn + math.pi * (k + .5) / 6 if low_row else turn + math.pi * (k - 11.5) / 3
        r, h = ((1.0 if low_row else .74) * math.cos(math.pi / 6) / math.cos((a - turn) % (math.pi / 3) - math.pi / 6) + .01,
                .18 if low_row else .72)
        p = c[0] + r * math.cos(a), eaves + h, c[1] + r * math.sin(a)
        petals(m, flower, p, (math.cos(a), math.sin(a)), .4 if low_row else 1.0, .075)
    petals(m, flower, (c[0], eaves + 1.04, c[1]), look, 9.0, .15 if m.full else .1)
    m.solid(ax.at(-1.6), ax.at(1.6), 1.6, HIGH - .5, y + 1.7)


def petals(m, mat, p, out, lift, size):
    """A star of six leaves that lies on the slope whose normal is `out` with the rise `lift`."""
    n = math.hypot(1, lift)
    normal, across = (out[0] / n, lift / n, out[1] / n), (-out[1], 0.0, out[0])
    up = tuple(normal[(i + 1) % 3] * across[(i + 2) % 3] - normal[(i + 2) % 3] * across[(i + 1) % 3] for i in range(3))
    for k in range(6):
        a = math.pi * k / 3
        tip, l, r = (tuple(p[i] + (across[i] * math.cos(a + d) + up[i] * math.sin(a + d)) * size * q + normal[i] * size * e
                           for i in range(3)) for d, q, e in ((0, 1, .45), (-.4, .5, .3), (.4, .5, .3)))
        for sign in (1, -1):
            m.face(mat, [p, l, tip, r], tuple(sign * v for v in normal))


def build(m, grade):
    slab(m, grade)
    south_balustrade(m, grade)
    bird_row(m)
    swan_dome(m, (364.6, -219.2), (.62, .78))
    cafe_wall(m, grade)


SIGHTS = {'alley-angels': Sight('Паркова алея: янголята й птахи', 343681945, build, reach=45)}
