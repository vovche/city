"""Behind the front of the People's House: hall and stage with blind arcades, the low arcaded wing,
roofs (memory-square/11, a-shev-20/04)."""
from boys_gymnasium_kit import band, tube
from commercial_bank_parts import Side, slab
from pushkin_house_front import BAY_END, END, WALL
from pushkin_house_parts import (CELLAR, CREAM, FRAME, GLASS, IRON, PIPE, ROOF, ROSE, RUBBLE, STEP, ZINC, hip, rows,
                                 run, voussoirs)
from pushkin_house_windows import arched, blind, border, door, square
from pushkin_house_wing import EAST, SOUTH, WEST_END
from sight_kit import DOWN, UP, Frame, Hole

STAGE, HALL = (6.4, 46.0, 23.0, 58.3), (6.7, 20.3, 22.4, 46.0)
WING_X, REAR = 29.34, 74.98                          # mapped line of the low wing and its far end


def ring_of(box):
    """Corners of a rectangle so that every side looks outwards."""
    x0, z0, x1, z1 = box
    return [(x1, z1), (x1, z0), (x0, z0), (x0, z1)]


def tall_wall(m, a, b, y0, y1, top_tier, low_tier=()):
    """A wall of the hall or the stage: pairs of blind arches over groups of three, bands between."""
    f = Side(a, b)
    holes = [blind(m, f, s, 11.35, .78, 1.45) for s in top_tier] + [blind(m, f, s, 7.45, .82, 2.0) for s in low_tier]
    f.panel(m, CREAM, 0, f.length, y0, y1, holes, edge=CREAM)
    for y, tall, o in ((13.1, .12, .06), (11.12, .14, .09), (10.25, .5, .06), (9.85, .12, .08)):
        if y + tall < y1 - .7 and (m.full or tall > .4):
            slab(m, f, CREAM if tall > .4 else ROSE, 0, f.length, y, y + tall, o)


def pairs(length, first=1.5, step=2.85, gap=1.1):
    count = int((length - first - gap) / step) + 1
    return [first + step * k + q for k in range(count) for q in (0, gap) if first + step * k + q < length - .7]


def hall_and_stage(m):
    """The hall is 0.6 m narrower and lower than the stage; only the side to the garden is photographed."""
    for box, y0, y1, ridge in ((HALL, 8.6, 14.0, 16.9), (STAGE, 3.8, 14.7, 17.4)):
        ring = ring_of(box)
        for i in range(4):
            a, b = ring[i], ring[(i + 1) % 4]
            if box is HALL and i == 3:
                continue                                 # stands against the stage
            length = Frame(a, b).length
            tier, groups = [], []
            if i in (0, 3):                              # guess: the sides to the street and the yard are plain
                tier = [.9, *pairs(length, 2.55)] if box is STAGE and i == 0 else pairs(length)
            if box is STAGE and i in (0, 3):
                groups = [s for c in ((3.6, 7.7) if i == 0 else (4.2, 8.3, 12.4)) for s in (c - 1.05, c, c + 1.05)]
            tall_wall(m, a, b, y0, y1, tier, groups)
        profile = [(0, y1 - .75), (.1, y1 - .7), (.1, y1 - .5), (.3, y1 - .35), (.34, y1 - .12), (.46, y1), (0, y1 + .01)]
        band(m, CREAM, ring, profile)
        hip(m, ZINC, box, y1 + .03, ridge, .55)
    a = STAGE[2] + .12
    tube(m, PIPE, [(a, 6.4, 52.7), (a, 13.7, 52.7), (a + .4, 14.6, 52.7)])


def arcade(m, low):
    """The low wing beside the garden: pairs of narrow arched windows over a basement."""
    f = Side((WING_X, REAR), (WING_X, BAY_END + 6.27))
    at = lambda z: REAR - z
    centres = [49.25 + 2.8 * k for k in range(9)]
    upper = [arched(m, f, at(z + q), 1.55, .64, 1.75, deep=.2) for z in centres for q in (-.52, .52)] + [arched(m, f,
            at(46.95), 1.55, .64, 1.75, deep=.2)]
    lower = [square(m, f, at(z), -1.0, .95, 1.3) for z in centres]
    f.panel(m, CREAM, 0, f.length, 1.0, 4.3, upper, edge=CREAM)
    f.panel(m, CREAM, 0, f.length, low, 1.0, lower, edge=CREAM)
    for z in centres:
        border(m, f, at(z), -1.0, .3, .95, .2)
    rear = [(-7.97, 67.49), (-7.97, REAR), (WING_X, REAR)]
    for a, b in zip(rear, rear[1:]):                     # guess: the far sides repeat it with single windows
        g = Side(a, b)
        places = [1.9 + 2.8 * k for k in range(int((g.length - 1.6) / 2.8))]
        g.panel(m, CREAM, 0, g.length, 1.0, 4.3, [arched(m, g, s, 1.55, .64, 1.75, deep=.2) for s in places], edge=CREAM)
        g.panel(m, CREAM, 0, g.length, low, 1.0, [])
    for a, b in (((6.2, 67.49), (-7.97, 67.49)), ((6.26, 56.85), (6.2, 67.49))):
        Side(a, b).panel(m, CREAM, 0, Frame(a, b).length, low, 4.3)
    line = [(6.26, 56.85), (6.2, 67.49), *rear, (WING_X, BAY_END + 6.27)]
    run(m, ROSE, line, [(0, 1.0), (.08, 1.04), (.08, 1.18), (.12, 1.24), (0, 1.28)])
    run(m, CREAM, line, [(0, 3.85), (.08, 3.9), (.1, 4.02), (.26, 4.12), (.3, 4.28), (0, 4.3)])
    run(m, RUBBLE, line, [(.05, low), (.05, -1.3), (0, -1.28)])
    hip(m, ZINC, (6.26, 56.85, WING_X, REAR), 4.32, 7.0, .42)
    hip(m, ZINC, (-7.97, 67.49, 7.5, REAR), 4.31, 5.6, .42)
    x, z0, z1 = WING_X + .42, BAY_END + 6.27, 58.0
    m.face(ZINC, [(x, 4.32, z1), (x, 4.32, z0), (STAGE[2], 6.35, z0), (STAGE[2], 6.35, z1)], UP)
    m.face(ZINC, [(x, 4.3, z1), (x, 4.3, z0), (WING_X, 4.3, z0), (WING_X, 4.3, z1)], DOWN)


def low_gable(m, f, mid, half, y, rise, o=.12):
    """A shallow gable on the cornice of the ground floor; its raking moulding crosses the foot of the window above."""
    f.shape(m, CREAM, [(mid - half, y), (mid + half, y), (mid, y + rise)], o)
    slope = rise / half
    for k in (-1, 1):
        for low, high, up in ((-.2, -.08, o + .08), (-.08, 0, o + .18)):
            f.shape(m, ROSE, [(mid + k * half, y + .08 + low), (mid, y + rise + .08 + low), (mid, y + rise + .08 + high),
                              (mid + k * half, y + .08 + high)], up, up + .03)
        m.face(ZINC, [f.p(s, h, q) for s, h, q in ((mid + k * half, y + .085, 0), (mid + k * half, y + .085, o + .185),
                                                   (mid, y + rise + .085, o + .185), (mid, y + rise + .085, 0))],
               (f.d[0] * k * slope, 1, f.d[1] * k * slope))


def boarded(m, f, s, y, w=1.0, tall=2.15, board=1.55):
    """A former door: a pale boarded panel, over it a strip of two small panes, a framed panel under the sill."""
    if m.full:
        slab(m, f, CREAM, s - w / 2, s + w / 2, y, y + board, -.08, -.2)
        for a, b, h0, h1 in ((-w / 2, w / 2, y + board, y + board + .08), (-w / 2, w / 2, y + tall - .06, y + tall),
                             (-w / 2, -w / 2 + .06, y + board + .08, y + tall - .06), (w / 2 - .06, w / 2, y + board + .08,
                              y + tall - .06), (-.03, .03, y + board + .08, y + tall - .06)):
            slab(m, f, FRAME, s + a, s + b, h0, h1, -.13, -.2)
        slab(m, f, CREAM, s - .42, s + .42, y - .42, y - .2, .07, .0)
    else:
        slab(m, f, CREAM, s - w / 2, s + w / 2, y, y + board, .055)
    border(m, f, s, y, y + tall, w, .24)
    return Hole(s, y, w, tall, back=GLASS, deep=.22)


def door_bay(m, low):
    """A rustic bay between the low wing and the bay of the portico: a door at the head of outer stairs, a cellar door under
    it, a boarded opening, a shallow gable over the cornice of the ground floor."""
    z0, z1 = BAY_END, BAY_END + 6.27
    f = Side((WING_X, z1), (WING_X, z0))
    s, t = 1.55, 4.85
    cellar = Hole(s - .05, -1.75, 1.0, 1.85, back=CELLAR, deep=.25)
    f.panel(m, CREAM, 0, f.length, low, 4.0, [door(m, f, s, 1.1, 2.6, .55), cellar, boarded(m, f, t, 1.0)], edge=ROSE)
    f.panel(m, CREAM, 0, f.length, 4.0, 8.6, [arched(m, f, s, 5.05, 1.0, 2.05)], edge=CREAM)
    if m.full:                                           # two leaves of the cellar door
        slab(m, f, FRAME, s - .08, s - .02, -1.7, .08, -.2, -.25)
    border(m, f, s, .55, 3.15, 1.1, .26, foot=False)
    voussoirs(m, f, s, 6.6, .54, .3, .45)
    low_gable(m, f, 3.13, 2.98, 4.58, 1.05)
    slab(m, f, ROSE, 2.4, 4.08, .84, .96, .1)
    slab(m, f, ROSE, 5.62, 6.24, .84, .96, .1)
    for a, b, foot in ((.05, .68, .52), (2.42, 4.05, .98), (5.65, 6.2, .98)):
        rows(m, f, CREAM, a, b, foot, 4.0, .36, .05)
        rows(m, f, CREAM, a, b, 5.7 if a > 1 and b < 5 else 4.95, 7.7, .36, .05)
    line = [(STAGE[2], z1), (WING_X, z1), (WING_X, z0)]
    Side(*line[:2]).panel(m, CREAM, 0, WING_X - STAGE[2], 4.0, 8.6)
    run(m, ROSE, line[1:], [(0, 4.15), (.08, 4.2), (.08, 4.42), (.14, 4.5), (0, 4.56)])
    run(m, CREAM, line, [(0, 7.95), (.1, 8.05), (.12, 8.2), (.36, 8.32), (.4, 8.55), (0, 8.6)])
    run(m, RUBBLE, [(WING_X, 42.9), (WING_X, z0)], [(.06, low), (.06, .42), (0, .44)])
    m.face(ZINC, [(WING_X + .4, 8.56, z1 + .4), (WING_X + .4, 8.56, z0), (22.4, 9.9, z0), (22.4, 9.9, z1 + .4)], UP)
    m.face(ZINC, [(WING_X + .4, 8.5, z1 + .4), (22.4, 9.84, z1 + .4), (22.4, 9.84, z1), (WING_X + .4, 8.5, z1)], DOWN)
    m.face(ZINC, [(WING_X + .4, 8.5, z1 + .4), (22.4, 9.84, z1 + .4), (22.4, 9.9, z1 + .4),
                  (WING_X + .4, 8.56, z1 + .4)], (0, 0, 1))
    m.face(CREAM, [(WING_X, 8.5, z1), (22.4, 8.5, z1), (22.4, 9.88, z1)], (0, 0, 1))


def landing(m, low):
    """A thin open slab before the upper door, a flight of four steps along the wall down to the paved floor, an iron rail."""
    x0, x, y, head, tail = WING_X - .02, WING_X + 1.62, .5, 43.7, 42.1
    c, half = (x0 + x) / 2, (x - x0) / 2
    m.box(STEP, (c, (head + 45.6) / 2), (1, 0), half, (45.6 - head) / 2, y - .17, y, bottom=True)
    m.deck(half, (c, 45.6, y), (c, head, y))
    count = 4 if m.full else 2
    for k in range(count):                               # solid treads, a stepped underside
        z0, z1 = (head - (head - tail) * q / count for q in (k + 1, k))
        top = y - y * (k + 1) / (count + 1)
        m.box(STEP, (c, (z0 + z1) / 2 - .001 * k), (1, 0), half - .01, (z1 - z0) / 2 + .01, top - .27, top, bottom=True)
    m.deck(half, (c, head, y), (c, tail - .2, 0))
    r = x - .05
    if m.full:
        for z, h in ((45.55, y), (44.6, y), (head, y), (42.9, .25), (tail, 0)):
            m.beam(IRON, (r, h - .02, z), (r, h + .95, z), .04)
        for up in (.5, .95):
            m.beam(IRON, (r, y + up, 45.55), (r, y + up, head), .04)
            m.beam(IRON, (r, y + up, head), (r, up, tail), .04)
            m.beam(IRON, (r, y + up, 45.55), (WING_X + .1, y + up, 45.55), .04)
    m.solid((r, 45.6), (r, head), .05, low, y + 1)
    m.solid((r, head), (r, tail), .05, low, 1.2)
    m.solid((r, 45.6), (WING_X, 45.6), .05, low, y + 1)


def roofs(m):
    """Metal roofs over the wing, the foyer behind the front and the aisle; heights over the wing from 01, the rest a guess."""
    y, e = 9.205, .4                                     # the eaves lie on the metal edge of the cornice
    p = [(-e, 1.6), (1.85, -e), (27.15, -e), (EAST + e, 1.6)]
    a, b, c, d = (7.0, 7.0), (22.0, 7.0), (22.0, HALL[1]), (HALL[0], HALL[1])
    lift = lambda pts, *h: [(x, k, z) for (x, z), k in zip(pts, h)]
    for face in (lift((p[1], (9.23, -e), (9.23, 7.0), a), y, y, 11.5, 11.5),
                 lift(((9.23, .1), (19.25, .1), (19.25, 7.0), (9.23, 7.0)), 9.36, 9.36, 11.5, 11.5),
                 lift(((19.25, -e), p[2], b, (19.25, 7.0)), y, y, 11.5, 11.5), lift((p[2], p[3], b), y, y, 11.5), lift((p[0],
                         p[1], a), y, y, 11.5),
                 lift((p[3], (EAST + e, HALL[1]), b), y, y, 11.5), lift(((EAST + e, HALL[1]), c, b), y, 11.0, 11.5),
                 lift(((-e, HALL[1]), p[0], a), y, y, 11.5), lift((d, (-e, HALL[1]), a), 11.0, y, 11.5),
                 lift((c, d, a, (9.23, 7.0), (19.25, 7.0), b), 11.0, 11.0, 11.5, 11.5, 11.5, 11.5),
                 lift(((-e, HALL[1]), d, (HALL[0], 56.85), (-e, 56.85)), y, 11.0, 11.0, y)):
        m.face(ROOF, face, UP)
    back = [(22.4, 5.9), (EAST + .15, 5.9), (EAST + .15, END - .02), (22.4, END - .02)]
    for q, r in ((back[1], back[0]), (back[3], back[2])):  # end walls of the foyer above its neighbours
        m.panel(CREAM, q, r, 8.8, 10.95)
    for z0, z1, h0, h1 in ((5.5, 9.0, 10.95, 11.35), (9.0, 31.0, 11.35, 11.35), (31.0, END, 11.35, 10.95)):
        m.face(ROOF, [(22.4, h0, z0), (EAST + .2, h0, z0), (EAST + .2, h1, z1), (22.4, h1, z1)], UP)
    m.face(ROOF, [(22.4, 10.93, 5.5), (EAST + .2, 10.93, 5.5), (EAST + .2, 10.93, 5.9), (22.4, 10.93, 5.9)], DOWN)
    m.panel(ROOF, (EAST + .2, 5.5), (22.4, 5.5), 10.85, 10.95)
    m.lid(ROOF, [(EAST + .1, SOUTH), (WALL, SOUTH), (WALL, END), (EAST + .1, END)], 11.56)
    m.face(CREAM, [(EAST + .1, h, z) for z, h in ((SOUTH, 9.2), (END, 9.2), (END, 11.56), (SOUTH, 11.56))], (-1, 0, 0))
    m.lid(ROOF, [(22.4, END), (WALL - .7, END), (WALL - .7, BAY_END + .1), (22.4, BAY_END + .1)], lambda x,
          z: 9.3 + .06 * (WALL - .8 - x))
    m.face(CREAM, [(x, h, BAY_END + .08) for x, h in ((22.4, 8.6), (EAST + .3, 8.6), (WALL - .7, 9.2), (WALL - .7, 9.3),
                                                           (22.4, 9.91))], (0, 0, 1))


def west_side(m, low):
    """guess: the yard side: the aisle, a small outbuilding on the mapped line, plain windows."""
    f = Side((0.0, WEST_END), (0.0, 56.85))
    f.panel(m, CREAM, 0, f.length, low, 9.2, [square(m, f, s, y, 1.1, 1.9) for s in (10.5, 14.5, 18.5, 22) for y in (1.2, 5.4)])
    for s in (10.5, 14.5, 18.5, 22):
        for y in (1.2, 5.4):
            border(m, f, s, y, y + 1.9, 1.1, .2)
    end = Side((0.0, 56.85), (STAGE[0], 56.85))
    end.panel(m, CREAM, 0, end.length, low, 9.2)
    m.face(CREAM, [(0, 9.2, 56.85), (HALL[0], 9.2, 56.85), (HALL[0], 11.0, 56.85)], (0, 0, 1))
    run(m, CREAM, [(0, WEST_END), (0, 56.85), (STAGE[0], 56.85)], [(0, 8.6), (.12, 8.7), (.36, 8.85), (.42, 9.2), (0, 9.22)])
    line = [(0, WEST_END), (-7.2, WEST_END), (-7.2, 42.07), (0, 42.07)]
    for a, b in zip(line, line[1:]):
        g = Side(a, b)
        g.panel(m, CREAM, 0, g.length, low, 4.4, [square(m, g, s, 1.3, 1.1, 1.8) for s in (g.length * .3, g.length * .7)])
    run(m, CREAM, line, [(0, 4.0), (.1, 4.06), (.3, 4.2), (.34, 4.4), (0, 4.42)])
    run(m, RUBBLE, line, [(.05, low), (.05, .7), (0, .72)])
    m.face(ZINC, [(0, 5.9, WEST_END - .4), (-7.6, 4.42, WEST_END - .4), (-7.6, 4.42, 42.47), (0, 5.9, 42.47)], UP)
    for z, k in ((WEST_END, -1), (42.07, 1)):
        m.face(CREAM, [(0, 4.3, z), (-7.2, 4.3, z), (-7.2, 4.48, z), (0, 5.88, z)], (0, 0, k))


def rear(m, low):
    hall_and_stage(m)
    arcade(m, low)
    door_bay(m, low)
    landing(m, low)
    roofs(m)
    west_side(m, low)
