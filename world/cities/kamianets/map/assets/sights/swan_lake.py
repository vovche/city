"""Swan Lake: the terraces over the canyon east of the Novoplanivskyi Bridge, with two ponds, a cascade and springs.

The ponds and what stands in and beside the water are in swan_lake_water.py, the sculpture in swan_lake_figures.py.
The foot bridge, the stairs beside the cascade and their railings come from the generator (foot_bridges.py,
walkways.py); heights here hang on its deck: 40.3 at the south end, 39.1 at the north one.
From photographs: the bridge runs on two piers of masonry over the dam between the ponds, whose west face goes down to
the lower pond in stone steps; white posts with urns and two teal lamps at its head; the paved landing with an iron rail
over a wall of split stone, a white ledge at its foot; the wall with the lion's spring under a white arch, balustrades on
it and beside it; three narrow teal trays of the cascade; the wall of field stone from there to the eagle; the round
basin with the maiden, the ramp down to it and the steps
into the water; the lawn, the bedded rock and the wall with an arch under the eagle; the lower terrace with a bed of
irises, white balustrades and the stag on its rock; the fountain of swans and the log house of the swans; the long
balustrade of the promenade to the south, its posts with low pyramids.
guess: the shore south of the upper pond, the back of the lower terrace, the
course of the promenade and exact heights (water 1.7 m under the deck, the lower pond 2.7 m deeper: read off photographs).
INTEGRATION: the 30 m terrain has neither the ponds nor the hill of the cascade: `pads` of the map's site.json have to dig
and raise them, or the ground covers the upper water.
"""
from sight_kit import Frame, Hole, Sight, bench, bush, leaves, outline, vase
from swan_lake_figures import eagle, lamp, lion_mask
from swan_lake_parts import (BANK, GRASS, GREY, PAVING, ROCK, ROCK_DARK, RUBBLE, TEAL, WHITE, Axis, balustrade, bank, crag,
                             globe, low, noise, post, railing, run, slab)
from swan_lake_south import field_wall, pond_corner
from swan_lake_water import (BRIDGE, DECK_NORTH, FOAM, HIGH, NORTH, SPAN, TERRACE, WATER, shore, upper_pond, dam,
                             basin, east_shore, lower_pond, lower_terrace)

PROMENADE = 343681939
TRAYS = (4.6, 1.3, 1.95), (7.0, 1.25, 1.9), (9.4, 1.2, 1.85)               # front, half width of the board and of its block
RISE = Axis(SPAN.at(SPAN.length + 8), SPAN.at(SPAN.length + 9))     # up the cascade from the landing in front of the spring


def landing(m, grade):
    """The paved place at the head of the bridge."""
    y, foot = DECK_NORTH, TERRACE - 1.0
    slab(m, PAVING, [shore(s, o) for s, o in ((.65, 0), (8.5, 0), (8.5, 7), (-8, 7), (-8, 2.7), (-3.6, 2.7), (-3.6, 3.98),
                                              (.65, 3.98))], y, BANK, foot)
    m.deck(1.9, (*shore(-7.9, 4.95), y), (*shore(8.4, 4.95), y))         # its floor begins under the planks of the bridge
    m.deck(1.7, (*shore(1.0, 1.8), y), (*shore(8.4, 1.8), y))
    for points in (((.75, .12), (8.4, .12)), ((-3.7, 2.82), (-7.0, 2.82))):
        railing(m, [(p[0], y, p[1]) for p in (shore(*q) for q in points)], TEAL)
    for s0, s1 in ((-8, -3.75), (.85, 8.5)):              # the wall behind the benches, shrubs over it
        bank(m, grade, shore(s0, 7), shore(s1, 7), y + .95, .45, foot=TERRACE)
        slab(m, GRASS, [shore(*q) for q in ((s0 + .02, 7.4), (s1 - .02, 7.4), (s1 - .02, 9.3), (s0 + .02, 9.3))],
             y + .5, GRASS, y - 2.4)
        for k in range(3 if m.full else 1):
            p = shore(s0 + (s1 - s0) * (k + .5) / (3 if m.full else 1), 8.3)
            if m.full:
                bush(m, p, 1.4 + .6 * noise(s1, k))
            else:
                leaves(m, p, max(grade(*p), y + .5) - .2, 1.1 + .3 * noise(k, s0), 1.0 + .5 * noise(s1, k), 'plain__4c6b34')
        c = shore((s0 + s1) / 2, 6.2)
        bench(m, c, y, NORTH.d)
    for u in (-2.45, 2.45):
        p = SPAN.at(SPAN.length + 1.6, u)
        post(m, p, y, 2.0, .36, SPAN.d)
        q = SPAN.at(SPAN.length + 1.6, u * 1.3)
        post(m, q, y, 1.25, .22, SPAN.d)
        vase(m, p, y + 2.05, .75, WHITE)
        m.solid(SPAN.at(SPAN.length + 1.24, u), SPAN.at(SPAN.length + 1.96, u), .36, y - .5, y + 2.7)   # a walker passes before it
        lamp(m, SPAN.at(SPAN.length + .1, u * 1.02), y, SPAN.r, TEAL)


def spring(m, grade):
    """The wall with the lion's head at the head of the first stairs, balustrades over it and to its sides."""
    y0 = max(grade(*RISE.at(0)), DECK_NORTH + .5)
    top = y0 + 1.85
    f = Frame(RISE.at(1.25, -2.9), RISE.at(1.25, 2.9))
    niche = Hole(0, y0 + .2, 1.2, 1.45, .6, back=GREY, deep=.45, trim=WHITE)
    f.wall(m, GREY, -2.9, 2.9, low(grade, f.a, f.b) - .9, top, 0, [niche])
    foot = low(grade, RISE.at(1.3, -2.9), RISE.at(4.2, 2.9)) - .9
    for a, b in ((RISE.at(4.2, -2.9), f.a), (f.b, RISE.at(4.2, 2.9)), (RISE.at(4.2, 2.9), RISE.at(4.2, -2.9))):
        m.panel(GREY, a, b, foot, top)
    m.lid(GRASS, [f.a, f.b, RISE.at(4.2, 2.9), RISE.at(4.2, -2.9)], top)
    m.solid(RISE.at(1.25), RISE.at(4.2), 2.9, y0 - 1, top + 1)
    lion_mask(m, f, 0, y0 + 1.22, -.3)
    balustrade(m, f.at(-2.65, -.22), top - .05, f.at(2.65, -.22), top - .05, 1.8)
    for sign in (-1, 1):                                  # beside the ways that part to the two upper stairs
        a, b, c = RISE.at(-1.5, sign * 2.35), RISE.at(-1.75, sign * 5.7), RISE.at(-1.75, sign * 9.0)
        ya, yb = max(grade(*a), DECK_NORTH + .4), y0 + 1.35
        order = lambda p, q: (p, q) if sign < 0 else (q, p)
        steps = 6 if m.full else 2
        for k in range(steps):                            # grey plaster under the slope
            p, q = (tuple(u + (v - u) * t / steps for u, v in zip(a, b)) for t in (k, k + 1))
            t = ya + (yb - ya) * (k + .5) / steps
            Frame(*order(q, p)).block(m, GREY, -.3, .3, y0 - 1.6, t + .06, -.16, .16)
        run(m, [(*a, ya), (*b, yb), (*c, yb)])
        walls = Frame(*order(c, b))
        walls.block(m, GREY, -walls.length / 2, walls.length / 2, y0 - 1.6, yb + .02, -.17, .17)
    return y0, top


def cascade(m, grade, top):
    """Three narrow trays one over another between the upper stairs, each on a grey block; water falls from their boards."""
    count = len(TRAYS)
    for k, (s, half, side) in enumerate(TRAYS):
        low_edge = top + 1.6 + 1.08 * k                 # the lower edge of the board
        high, end = low_edge + .5, s + (2.5 if k + 1 < count else 3.2)
        foot = min(grade(*RISE.at(q, u)) for q in (s, end) for u in (-side, side)) - .9
        RISE.box(m, GREY, s, end, -side, side, foot, low_edge - .02)
        for sign in (-1, 1):
            RISE.box(m, GREY, s - .24, s + .9, *sorted((sign * half, sign * (half + .27))), low_edge - .05, high + .14)
            RISE.box(m, GREY, s + .9, end, *sorted((sign * (half - .1), sign * (side - .06))), low_edge - .3, high + .02)
        RISE.box(m, TEAL, s - .16, s + .02, -half, half, low_edge, high - .02)
        m.lid(WATER, [RISE.at(*q) for q in ((s + .02, -half), (end, -half), (end, half), (s + .02, half))], high - .07)
        m.solid(RISE.at(s, 0), RISE.at(end, 0), side, foot, high)
        below = top + .03 if not k else low_edge - 1.08 + .5 - .06
        for j in range(5 if m.full else 0):               # threads of water, close together on the left
            u = -half + .2 + (2 * half - .4) * (j / 5) ** 1.35
            w = .02 + .04 * noise(j, k)
            a, b = RISE.at(s - .19, u - w), RISE.at(s - .19, u + w)
            m.panel(FOAM, a, b, below, high - .03)
        for sign in (-1, 1) if m.full else ():            # ferns between the block and the stairs
            p = RISE.at(s + .8, sign * (side + .45))
            leaves(m, p, grade(*p) - .2, .5, 1.0 + .3 * noise(k, sign))
    for sign in (-1, 1) if m.full else ():
        p = RISE.at(15.6, sign * 2.3)
        globe(m, p, grade(*p))


def nest(m, grade):
    """The spring under the eagle: an arch in a wall of rough stone over the ledges, a heap of rock on top."""
    f = Frame((377.7, -233.2), (379.7, -223.4))
    ledge, top, foot = 40.5, 43.1, HIGH - 1.6
    arch = Hole(-.4, ledge + .05, 1.9, 1.95, .95, deep=1.1, trim=BANK)
    f.wall(m, RUBBLE, -5, 5, ledge - .4, top, 0, [arch])
    f.block(m, RUBBLE, -5, 5, foot, ledge - .4, -1.2, 0)
    f.block(m, RUBBLE, -5, 5, top - .3, top + .05, -1.2, .08)
    f.block(m, RUBBLE, -2.6, 5, foot, top + .02, -2.4, -1.18)
    for s0, s1 in ((-5, -4), (4, 5)):
        f.block(m, RUBBLE, s0, s1, foot, top - .3, -1.2, -.02)
    f.block(m, RUBBLE, -4.02, -2.58, foot, top - .32, -1.18, -1.1)
    f.block(m, RUBBLE, 5, 9.5, foot, top - .75, -1.6, -.12)  # it goes on lower to the south, under the willow
    f.block(m, RUBBLE, 9.5, 11.5, foot, top - 1.6, -1.4, -.2)
    m.solid(f.at(-5, -.6), f.at(-2.6, -.6), .6, foot, top)
    m.solid(f.at(-2.6, -1.2), f.at(5, -1.2), 1.2, foot, top)
    m.solid(f.at(5, -.86), f.at(11.5, -.86), .74, foot, top - .75)
    pieces = 5 if m.full else 2
    for y, out, half in ((ledge, .85, 5.04), (39.6, 1.0, 5.08), (38.7, 1.3, 5.12)):
        for j in range(pieces):
            s = 2 * half * j / pieces - half
            f.block(m, ROCK if j % 2 else ROCK_DARK, s, s + 2 * half / pieces, foot, y - .25 * noise(j, y), -.3,
                    out + .3 * noise(y, j))
    railing(m, [f.p(-4.6, ledge - .1, .7), f.p(4.6, ledge - .1, .7)], bars=False)
    c = f.at(.6, -1.7)
    for k, (s, o, r, h) in enumerate(((-1.9, -1.1, 1.0, .8), (.6, -1.7, 1.9, 1.5), (3.2, -1.4, 1.2, .7), (-.9, -.9, .9, .7),
                                      (2.0, -.8, .8, .8))):
        crag(m, f.at(s, o), [(r * 1.15, top - .5), (r, top + h * .3), (r * .8, top + h * .35), (r * .7, top + h * .7),
                             (r * .5, top + h * .75), (r * .42, top + h)], 9, k + 2.0,
             (ROCK_DARK, 'stone_rubble__7f7467', RUBBLE)[k % 3])
    eagle(m, c, top + 1.45, f.n, .95)


def long_wall(m, grade):
    """One wall of field stone over the way from the white balustrade to the arch under the eagle."""
    field_wall(m, grade, [(*RISE.at(-1.7, 9.15), 39.4, 41.7), (*shore(14, 5.65), 40.0, 42.0), (*shore(19.9, 5.6), 41.1, 42.9),
                          (382.0, -234.4, 42.1, 43.5)])


def promenade(m, grade):
    """The white balustrade along the edge of the canyon, from the stairs to the road; its line steps in and out."""
    axis = Axis(*outline(PROMENADE)[:2])
    second = Axis(*outline(PROMENADE)[1:3])
    spots = [axis.at(s, u) for s, u in ((19.5, 6.6), (24, 7.0), (31, 7.0), (31.4, 6.2), (39.5, 6.2), (39.9, 5.4), (47.4, 5.2),
                                        (52.5, 5.2), (53.0, 4.5), (57.5, 4.5))]
    spots += [second.at(s, u) for s, u in ((2.2, 4.5), (9, 4.5), (15.5, 4.7), (19, 4.9))]
    points = [(x, z, max(grade(x + dx, z) for dx in (0, .6, 1.4)) + .06) for x, z in spots]
    run(m, points, bay=2.6)
    for p, q in zip(points, points[1:]):
        f = Frame(p[:2], q[:2])
        y0, n = low(grade, p[:2], q[:2], 2.0) - .9, max(1, round(f.length / 2.6)) if m.full else 1
        for j in range(n):
            t0, t1 = j / n, (j + 1) / n
            f.block(m, BANK, f.length * (t0 - .5), f.length * (t1 - .5), y0, p[2] + (q[2] - p[2]) * min(t0, t1) + .02, -.24, .24)


def build(m, grade):
    upper_pond(m, grade)
    dam(m, grade)
    landing(m, grade)
    _, top = spring(m, grade)
    cascade(m, grade, top)
    basin(m)
    east_shore(m, grade)
    long_wall(m, grade)
    nest(m, grade)
    pond_corner(m, NORTH.at(4.1, .75), HIGH, NORTH.r)
    lower_pond(m, grade)
    lower_terrace(m, grade)
    promenade(m, grade)


SIGHTS = {'swan-lake': Sight('Лебедине озеро', BRIDGE, build, reach=85)}
