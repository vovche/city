"""The gate and the eastern annex beside the Kushnirska tower, the walls along the road: see kushnir_tower.py."""
import math

from sight_kit import DOWN, UP, Frame, Hole, leaves
from castle_kit import BRICK, DARK, STONE_DARK, lerp

STONE, MOSSY, SLATE = 'stone_rubble__a89e89', 'stone_rubble__76744f', 'roof_slate__4f4e4a'
SHADE = 'stone_rubble__544e44'                               # the vault, black with damp
WHITE, COPING, TIMBER = 'stone_plinth__c9c3b3', 'stone_plinth__938b7a', 'wood_raw__5b4d3e'
SHUTTER, IRON, GREEN, LAWN = 'wood_planks__b7b3a8', 'metal_painted__2a2826', 'plain__59653a', 'green_lawn'

CORNER, EAST = (19.06, -427.81), (26.93, -432.2)          # face of the tower towards the town
_k = math.dist(CORNER, EAST)
_d = ((EAST[0] - CORNER[0]) / _k, (EAST[1] - CORNER[1]) / _k)
# `s` counts from the western corner of the tower on the map, `o` from its face.
TOWN = Frame(tuple(c - 20 * d for c, d in zip(CORNER, _d)), tuple(c + 20 * d for c, d in zip(CORNER, _d)))
NORTH = Frame((10.02, -442.61), (3.93, -439.29))
GATE_LOW, GATE_HIGH, LEFT, FACE = 39.4, 43.0, -7.68, .9
ROAD, HALF, NORTH_ROAD, NORTH_HALF = -4.4, 2.05, -.25, 1.75


def arch(s, half, spring, rise, steps=10):
    """Points of a round arch from its left springing to the right one."""
    return [(s - half * math.cos(math.pi * k / steps), spring + rise * math.sin(math.pi * k / steps)) for k in range(steps + 1)]


def weld(m, mat):
    """Splits triangles at the corners of others that lie on their edges, so that no light shows through the joints."""
    todo = [[(tuple(round(k, 5) for k in p), n, uv) for p, n, uv in tri] for tri in m.groups[mat]]
    cells, out = {}, []
    for p in dict.fromkeys(v[0] for tri in todo for v in tri):
        cells.setdefault((math.floor(p[0]), math.floor(p[2])), []).append(p)

    def between(a, b):
        (x0, x1), (z0, z1) = (sorted(math.floor(p[k]) for p in (a, b)) for k in (0, 2))
        size = math.dist(a, b)
        for p in (p for x in range(x0, x1 + 1) for z in range(z0, z1 + 1) for p in cells.get((x, z), ())):
            t = sum((q - r) * (s - r) for q, r, s in zip(p, a, b)) / size ** 2
            if 2e-4 < t * size < size - 2e-4 and math.dist(p, lerp(a, b, t)) < 5e-5:
                return p, t
    while todo:
        tri = todo.pop()
        if len({v[0] for v in tri}) < 3:
            continue
        for a, b, c in (tri, [*tri[1:], tri[0]], [tri[2], *tri[:2]]):
            if found := between(a[0], b[0]):
                middle = (found[0], *(lerp(a[k], b[k], found[1]) for k in (1, 2)))
                todo += [[a, middle, c], [middle, b, c]]
                break
        else:
            out.append(tuple(tri))
    m.groups[mat] = out


def coping(m, f, line, o, width, thick=.24):
    """Sloping slabs along the points (s, y) of a wall top."""
    for (s0, y0), (s1, y1) in zip(line, line[1:]):
        m.beam(COPING, f.p(s0, y0 + thick / 2, o), f.p(s1, y1 + thick / 2, o), width, thick)


def reveal(m, mat, f, line, o0, o1, middle):
    """Sides of a recess along the points (s, y), turned towards `middle`."""
    for (s0, y0), (s1, y1) in zip(line, line[1:]):
        n = (y1 - y0, s0 - s1)
        if n[0] * (middle[0] - (s0 + s1) / 2) + n[1] * (middle[1] - (y0 + y1) / 2) < 0:
            n = (-n[0], -n[1])
        m.face(mat, [f.p(s0, y0, o0), f.p(s1, y1, o0), f.p(s1, y1, o1), f.p(s0, y0, o1)], (f.d[0] * n[0], n[1], f.d[1] * n[0]))


def wedge(m, mat, f, s0, s1, foot, top, out, head=.25):
    """A buttress leaning on a wall: `out` metres deep at the ground, `head` at its top."""
    for quad, away in (([(s0, foot, out), (s1, foot, out), (s1, top - .5, head), (s0, top - .5, head)], (0, .3, 1)),
                       ([(s0, top - .5, head), (s1, top - .5, head), (s1, top, -.1), (s0, top, -.1)], (0, 1, .5))):
        m.face(mat, [f.p(*p) for p in quad], (f.n[0] * away[2], away[1], f.n[1] * away[2]))
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(mat, [f.p(s, y, o) for y, o in ((foot, -.1), (foot, out), (top - .5, head), (top, -.1))],
               (f.d[0] * sign, 0, f.d[1] * sign))
    m.solid(f.at(s0, out * .3), f.at(s1, out * .3), out * .3, foot, top)


def pent(m, rows, low=.12):
    """Slates between lines of (x, y, z), eave first; the eave shows its edge and an underside."""
    for a, b in zip(rows, rows[1:]):
        for p, q, r, s in zip(a, a[1:], b[1:], b):
            m.face(SLATE, [p, q, r], UP)
            m.face(SLATE, [p, r, s], UP)
    (a, b), (c, d) = rows[0], rows[1]
    under = [(x, y - low, z) for x, y, z in (a, b)]
    out = (a[0] - d[0], 0, a[2] - d[2])
    m.face(SLATE, [a, b, under[1], under[0]], out)
    inner = [(p[0] + (q[0] - p[0]) * .15, p[1], p[2] + (q[2] - p[2]) * .15) for p, q in zip(under, (d, c)[::-1])]
    m.face(TIMBER, [*under, *inner[::-1]], DOWN)
    for p, q, r, side in ((a, under[0], inner[0], (a, b)), (b, under[1], inner[1], (b, a))):
        m.face(SLATE, [p, q, r], tuple(u - v for u, v in zip(*side)))


# --- the gate ---
def gate(m, grade):
    road = [grade(*TOWN.at(ROAD, o)) for o in (0, 2)]
    crown = max(road) + 4.3
    exit_ = grade(*NORTH.at(NORTH_ROAD, .5))
    foot = min(road[0], exit_, grade(*NORTH.at(3.4)), grade(*TOWN.at(LEFT, FACE))) - 1.2
    town_front(m, foot, crown)
    north_front(m, foot, exit_ + 4.25)
    passage(m, foot, crown, exit_ + 4.25)
    west = Frame(NORTH.b, TOWN.at(LEFT, FACE))
    west.wall(m, STONE, -west.length / 2, west.length / 2, foot, GATE_LOW)
    h = west.length / 2
    wedge(m, STONE, west, -h, -h + 1.7, foot, 38.6, 1.6)
    wedge(m, STONE, west, 1.6, 3.0, foot, 36.6, 1.2)
    wedge(m, STONE_DARK, west, -h + 1.8, 1.5, foot, 33.6, .9, .5)
    m.solid(west.at(-h, -.35), west.at(h, -.35), .35, foot, GATE_LOW)
    rise = (GATE_HIGH - GATE_LOW) / (LEFT + 1.5)
    pent(m, [[TOWN.p(LEFT - .35, GATE_LOW + .35 * rise + .06, .5), NORTH.p(3.82, GATE_LOW + .35 * rise + .06, -.3)],
             [TOWN.p(-1.5, GATE_HIGH + .06, .3), NORTH.p(-2.7, GATE_HIGH - .08, -.3)],
             [TOWN.p(.6, GATE_HIGH + .1, .3), NORTH.p(-4.6, GATE_HIGH, -.3)]])


def town_front(m, foot, crown):
    """Two piers and a sloping top round a recess with the arch, the plaque and a round panel of brick."""
    a, b, tops, end = -6.8, -1.95, (38.5, 41.65), 1.0
    TOWN.shape(m, STONE, [(LEFT, foot), (a, foot), (a, tops[0]), (b, tops[1]), (b, foot), (end, foot), (end, GATE_HIGH),
                          (-1.5, GATE_HIGH), (LEFT, GATE_LOW)], FACE)
    reveal(m, STONE, TOWN, [(a, foot), (a, tops[0]), (b, tops[1]), (b, foot)], FACE, FACE - .3, (ROAD, foot + 3))
    side = Frame(TOWN.at(end, FACE), TOWN.at(end, -.7))
    side.wall(m, STONE, -side.length / 2, side.length / 2, foot, GATE_HIGH)
    m.solid(TOWN.at(ROAD + HALF, .15), TOWN.at(end, .15), .75, foot, GATE_HIGH)
    spring, o = crown - HALF, FACE - .3
    curve = arch(ROAD, HALF, spring, HALF)
    TOWN.shape(m, STONE_DARK, [(a, foot), (ROAD - HALF, foot), *curve, (ROAD + HALF, foot), (b, foot), (b, tops[1]),
                               (a, tops[0])], o)
    coping(m, TOWN, [(LEFT - .3, GATE_LOW - .2), (-1.5, GATE_HIGH), (end + .15, GATE_HIGH)], .55, 1.0)
    wide = arch(ROAD, HALF + .33, spring, HALF + .33)
    for p, q, r, s in zip(curve, curve[1:], wide[1:], wide):
        m.face(WHITE, [TOWN.p(*k, o + .22) for k in (p, q, r, s)], TOWN.out)
    if not m.full:
        return
    reveal(m, WHITE, TOWN, curve, o + .22, o, (ROAD, spring))
    reveal(m, WHITE, TOWN, wide, o + .22, o, (ROAD, spring + 90))
    for sign in (-1, 1):
        s = sorted((ROAD + sign * (HALF - .02), ROAD + sign * (HALF + .42)))
        TOWN.block(m, WHITE, *s, foot, spring - .18, o - .1, FACE + .08)
        TOWN.block(m, WHITE, s[0] - .06, s[1] + .06, spring - .18, spring + .02, o - .12, FACE + .16)
        s[(sign + 1) // 2] += sign * .1
        TOWN.block(m, WHITE, *s, foot, spring - 1.5, o - .1, FACE + .16)
    plaque(m, -4.0, crown + .38, o)


def plaque(m, s, y, o):
    """Pale slab in a stone frame with a cornice and two diamond studs, without its inscription; bricks in a round frame."""
    TOWN.block(m, WHITE, s - .66, s + .66, y, y + 1.2, o - .05, o + .12)
    TOWN.block(m, 'stone_plinth__b3ab97', s - .48, s + .48, y + .2, y + 1.08, o, o + .16)
    for k in range(6):                                     # rows of worn letters
        half = (.3, .36, .42, .4, .42, .2)[k]
        TOWN.wall(m, 'stone_plinth__8f8876', s - half, s + half, y + .93 - k * .13, y + .98 - k * .13, o + .18)
    TOWN.block(m, WHITE, s - .78, s + .78, y + 1.2, y + 1.34, o - .05, o + .24)
    for sign in (-1, 1):
        c, tip = s + sign * .52, TOWN.p(s + sign * .52, y + .16, o + .3)
        q = [TOWN.p(c + u * .13, y + .16 + v * .13, o + .13) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for i in range(4):
            m.face(WHITE, [q[i], q[(i + 1) % 4], tip], TOWN.out)
    disc = lambda r: [(s + r * math.cos(math.pi * k / 8), y + 1.75 + r * .9 * math.sin(math.pi * k / 8)) for k in range(16)]
    TOWN.shape(m, WHITE, disc(.41), o + .1, .1)
    TOWN.shape(m, BRICK, disc(.31), o + .13)


def north_front(m, foot, crown):
    """Towards the road from the canyon: a blind arch over a timber lintel, under it the portal."""
    s, rise, wide = NORTH_ROAD, 1.5, NORTH_HALF + .3
    spring = crown - rise
    blind = arch(s, wide, crown + .5, 1.5)
    NORTH.shape(m, STONE, [(-4.3, foot), (s - wide, foot), *blind, (s + wide, foot), (3.47, foot), (3.47, GATE_LOW),
                           (-2.7, GATE_HIGH - .15), (-4.3, GATE_HIGH - .15)], 0)
    reveal(m, STONE, NORTH, [(s - wide, foot), *blind, (s + wide, foot)], 0, -.25, (s, crown))
    curve = arch(s, NORTH_HALF, spring, rise)
    NORTH.shape(m, STONE, [(s - wide, foot), (s - NORTH_HALF, foot), *curve, (s + NORTH_HALF, foot), (s + wide, foot),
                           *blind[::-1]], -.25)
    coping(m, NORTH, [(-4.4, GATE_HIGH - .15), (-2.7, GATE_HIGH - .15), (3.8, GATE_LOW - .2)], -.35, .9)
    if not m.full:
        return
    NORTH.block(m, TIMBER, s - wide - .35, s + wide + .35, crown + .14, crown + .36, -.3, .12)
    for sign in (-1, 1):
        for k in range(2):
            c = s + sign * (wide + .19)               # they stand out into the opening
            NORTH.block(m, WHITE, c - .22, c + .22, crown - 1.5 - k * 1.0, crown - 1.05 - k * 1.0, -.1, .04)
    disc = [(-.4 + .48 * math.cos(math.pi * k / 7), 38.75 + .48 * math.sin(math.pi * k / 7)) for k in range(14)]
    NORTH.shape(m, BRICK, disc, .04, .06)


def passage(m, foot, crown, low):
    """The vaulted way: a street, clear from wall to wall."""
    town, north = arch(ROAD, HALF, crown - HALF, HALF), arch(NORTH_ROAD, NORTH_HALF, low - 1.5, 1.5)
    ends = ([TOWN.p(s, y, FACE - .3) for s, y in [(ROAD - HALF, foot), *town, (ROAD + HALF, foot)]],
            [NORTH.p(s, y, -.25) for s, y in [(NORTH_ROAD + NORTH_HALF, foot), *north[::-1], (NORTH_ROAD - NORTH_HALF, foot)]])
    axis = [lerp(TOWN.p(ROAD, crown - 2, 0), NORTH.p(NORTH_ROAD, low - 2, 0), t) for t in (0, 1)]
    count = 4 if m.full else 1
    for i in range(count):
        for k in range(len(ends[0]) - 1):
            quad = [lerp(ends[0][n], ends[1][n], t / count) for n, t in ((k, i), (k + 1, i), (k + 1, i + 1), (k, i + 1))]
            middle = lerp(*axis, (i + .5) / count)
            centre = [sum(p[j] for p in quad) / 4 for j in range(3)]
            for tri in (quad[:3], [quad[0], *quad[2:]]):   # the walls of the way are not quite parallel
                m.face(SHADE, tri, tuple(a - b for a, b in zip(middle, centre)))
    for side in (-1, 1):
        a, b = TOWN.at(ROAD + side * (HALF + .5), FACE), NORTH.at(NORTH_ROAD - side * (NORTH_HALF + .5), 0)
        m.solid(a, b, .5, foot, 38.5)


def road_walls(m, grade):
    """Low walls that lead into the arch; between the western one and the gate lies a bed of grass."""
    east = [(-2.05, FACE + .1), (-2.3, 4.6), (-2.0, 8.0)]
    west = [(-6.9, FACE + .1), (-7.6, 4.2), (-9.4, 5.4), (-11.2, 3.6)]
    for line, highs in ((east, (2.0, 1.4, .95)), (west, (2.0, 1.15, .95, .7))):
        for (p, q), y0, y1 in zip(zip(line, line[1:]), highs, highs[1:]):
            f = Frame(TOWN.at(*p), TOWN.at(*q))
            g0, g1 = grade(*f.a), grade(*f.b)
            h, low, y0, y1 = f.length / 2 + .12, min(g0, g1) - 1, y0 + g0, y1 + g1
            for o, sign in ((-.27, -1), (.27, 1)):
                m.face(STONE, [f.p(-h, low, o), f.p(h, low, o), f.p(h, y1, o), f.p(-h, y0, o)], tuple(k * sign for k in f.out))
            for s, y, sign in ((-h, y0, -1), (h, y1, 1)):
                m.face(STONE, [f.p(s, low, -.27), f.p(s, low, .27), f.p(s, y, .27), f.p(s, y, -.27)],
                       (f.d[0] * sign, 0, f.d[1] * sign))
            m.beam(COPING, f.p(-h - .05, y0 + .07), f.p(h + .05, y1 + .07), .68, .18)
            m.solid(f.a, f.b, .3, low, max(y0, y1))
    bed = [(-7.0, FACE + .05), (-7.7, 4.1), (-9.4, 5.2), (-11.0, 3.6), (-9.2, .9), (-8.6, -1.6), (LEFT, -1.6)]
    corner, edge = TOWN.at(-7.7, 1.2), 1.7
    lay = lambda x, z: grade(x, z) + max(.35, edge - .3 * math.dist((x, z), corner))
    m.lid(LAWN, [TOWN.at(*p) for p in bed], lay)
    for p, q in zip(bed[3:], bed[4:]):                     # its open edges fall to the slope
        a, b = TOWN.at(*q), TOWN.at(*p)
        away = TOWN.out if q[1] == p[1] else (TOWN.d[0], 0, TOWN.d[1])
        m.face(STONE_DARK, [(x, y, z) for (x, z), y in ((a, grade(*a) - .8), (b, grade(*b) - .8), (b, lay(*b)), (a, lay(*a)))],
               tuple(-k for k in away))
        m.solid(a, b, .15, min(grade(*a), grade(*b)) - .8, max(lay(*a), lay(*b)))
    for s, o, r in ((-8.6, 1.4, .8), (-9.3, 3.2, .6), (-8.2, 3.6, .5)) if m.full else ():
        x, z = TOWN.at(s, o)
        leaves(m, (x, z), lay(x, z) - .4, r, r * 1.6, GREEN)


# --- the annex to the east ---
ANNEX = [(27.78, -430.32), (35.53, -433.78), (32.06, -449.69), (25.87, -447.34)]
HIGH, LOW = 42.75, 38.9


def annex(m, grade):
    """A store under a pent roof between two walls with sloping coping."""
    foot = min(grade(*p) for p in ANNEX) - 1.0
    front, east, north = (Frame(a, b) for a, b in zip(ANNEX, ANNEX[1:]))
    h, ground = front.length / 2, grade(*front.at(0, .5))
    # The front: a pier on either side of a shallow recess with a slanting top.
    a, b, ya, yb = -h + 1.9, h - 1.9, 40.65, 37.6
    front.shape(m, STONE, [(-h, foot), (a, foot), (a, ya), (b, yb), (b, foot), (h, foot), (h, LOW), (-h + 1.4, HIGH),
                           (-h, HIGH)], 0)
    reveal(m, STONE, front, [(a, foot), (a, ya), (b, yb), (b, foot)], 0, -.22, (0, foot + 3))
    door = Hole(.15, ground + .75, .7, 1.25, back='wood_planks__6e4630', deep=.12, trim=WHITE, sill=True)
    front.wall(m, STONE, a, b, foot, yb, -.22, [door] if m.full else [])
    front.shape(m, STONE, [(a, yb), (b, yb), (a, ya)], -.22)
    ring = lambda r: [(-.1 + r * math.cos(math.pi * k / 8), 38.28 + r * math.sin(math.pi * k / 8)) for k in range(16)]
    if m.full:
        front.shape(m, WHITE, ring(.45), -.12, .1)
        front.shape(m, DARK, ring(.29), -.09)
    coping(m, front, [(-h - .1, HIGH), (-h + 1.4, HIGH), (h + .3, LOW - .15)], -.35, .95)
    side = Frame((26.75, -432.9), ANNEX[0])
    side.wall(m, STONE, -side.length / 2, side.length / 2, foot, HIGH)
    m.lid(COPING, [side.a, side.b, front.at(.3 - h, -.3), front.at(.3 - h, -3.5)], HIGH + .03)
    annex_east(m, east, foot)
    k = north.length / 2
    north.shape(m, STONE, [(-k, foot), (k + .9, foot), (k + .9, HIGH), (k - 1.0, HIGH), (-k, LOW)], 0)
    coping(m, north, [(-k - .3, LOW - .15), (k - 1.0, HIGH), (k + .8, HIGH)], -.35, .95)
    slope = .35 * (HIGH - LOW) / (2 * h - 1.4)
    pent(m, [[front.p(h + .35, LOW - slope + .06, -.3), north.p(-k - .35, LOW - slope + .06, -.3)],
             [front.p(-h + 1.4, HIGH + .05, -.3), north.p(k - 1.0, HIGH + .05, -.3)],
             [front.p(-h + .1, HIGH + .1, -.3), north.p(k + 1.2, HIGH + .1, -.3)]])
    for f in (front, east, north, side):
        m.solid(f.at(-f.length / 2, -.4), f.at(f.length / 2, -.4), .4, foot, HIGH)


def annex_east(m, f, foot):
    """Two small windows over two shuttered ones, each under a few courses of brick."""
    at = [k - f.length / 2 for k in (5.3, 10.4)]
    upper = [Hole(s, 37.15, .62, 1.0, back=DARK, deep=.45) for s in at]
    lower = [Hole(s, 33.75, .85, 1.1, back=SHUTTER, deep=.1, trim=WHITE) for s in at]
    f.wall(m, STONE, -f.length / 2, f.length / 2, foot, LOW, 0, upper + lower)
    if not m.full:
        return
    for s in at:
        f.block(m, BRICK, s - .5, s + .5, 38.17, 38.42, -.1, .03)
        f.block(m, BRICK, s - .62, s + .62, 35.05, 35.45, -.1, .03)
    for y, o in ((LOW - .24, .08), (LOW - .12, .17)):
        f.block(m, BRICK, -f.length / 2 + .05, f.length / 2 - .05, y, y + .12, -.1, o)
