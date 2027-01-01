"""Heroes' Square (Skver Heroiv): a white pedestal with the trident, the inscription and three flags on a stone
platform, the paved square with a red cross in its setts and a granite ball in the middle, low dark curved walls round it.

From photographs: every part and its size (ten cameras solved over the pedestal). Its front looks west, down the steps
to the lower ground; the ball and the three walls stand behind it, east; paths leave through the two gaps between the
walls. Two low steps lead from the slabs beside the platform up to the setts of the square.
Left out on purpose: portraits, old inscriptions, the names on the dark walls and the star of rays on the
long sides of the pedestal (photo 20: perhaps a military badge). The tank, the gilded wreaths and the eternal flame are gone.
guess: the place of the lamps and benches along the alleys, how far the walls along the street run, the exact course
of the red band beside the platform, the place of the tulip bed on the middle strip of the street.
PLACE. The monument node of the map lies at 799.4, -74.5, but photo 15 shows the pedestal on the axis of the round
square, and the map has that axis at z -80: its gaps, its paths and the way in from the west. So it stands on the axis.
The walls are 1-3 m further out than measured, for the mapped ring path runs where they really stand.
GROUND. The real terraces are level, the terrain model is one slope of 8 %. The model follows grade(): terrace, platform
and the raised edge of the square are laid over the slope, and sit lower by themselves where the ground is levelled.
"""
import heroes_square_parts as parts
from heroes_square_parts import arc, dark_wall, lamp, wedge
from heroes_square_plants import thuja, tulips
from sight_kit import UP, Sight, bench, flight, leaves

CX, CZ = 800.6, -80.2                                   # the pedestal; the axis of the square is z = CZ
WEST, EAST, SIDE = 790.9, 804.65, 4.5                   # the platform
TERRACE = 779.0                                         # its western edge; z from NORTH to SOUTH
NORTH, SOUTH = -92.0, -68.4
BALL = (816.8, CZ)
EDGE = -67.9                                            # the southern edge of the raised square
LIFT, RAISE, KERB, FILL = .09, .27, .5, .2              # paving over the ground, square over slabs, platform over terrace, fill
SLABS, SETTS, RED = 'floor_stone_plinth__b1ada2', 'floor_cobble_setts__bab5a9', 'floor_cobble_setts__bd8478'
STRIP, STONE, COPING = 'floor_stone_plinth__737576', 'stone_plinth__7d7b74', 'stone_plinth__a39f94'
RUBBLE, STEP, IRON = 'stone_rubble__a09a8c', 'stone_plinth__a8a498', 'metal_painted__26282a'
LAMPS = [(813.2, -93.85, .2), (828.6, -84.6, 1.6), (828.6, -75.6, 1.6), (813.4, -66, 0), (807, -66, 0), (791.7, -67.2, 0),
         (798.2, -110.6, 1.6), (806, -109, 1.6), (787.5, -56.3, 0), (801.5, -56.3, 0), (842.6, -84.5, 1.6), (842.6, -66.5, 1.6)]
WALLS = [((808.8, -92.9), (813.8, -92.2), (818.5, -90.9)), ((823.2, -86.9), (825.7, CZ), (823.2, -73.7)),
         ((818.4, -70.2), (813.8, -68.9), (808.8, -68.0))]


class Place:
    """Heights of the floors: the terrace, the platform, the square and the slabs on the slope."""

    def __init__(self, grade):
        self.grade = grade
        self.west = self.floor(WEST, CZ) + KERB
        self.east = grade(EAST, CZ) + LIFT + RAISE

    def floor(self, x, z):
        if TERRACE <= x < EAST and NORTH <= z <= SOUTH:         # filled up in the west, so that the platform lies flatter
            fill = FILL * min(1, (z - NORTH) / 5, (SOUTH - z) / 5) * min(1, (EAST - x) / (EAST - WEST))
            return max(self.grade(x, z), self.grade(WEST, z) if x < WEST else 0) + LIFT + fill
        raised = RAISE * max(0, 1 - (x - EAST) / 8) if x >= EAST and -92.5 <= z < EDGE else 0
        return self.grade(x, z) + LIFT + raised

    def platform(self, x):
        return self.west + (self.east - self.west) * (x - WEST) / (EAST - WEST)


def cuts(lo, hi, marks, step):
    """Where to cut a floor: at the marks, at the grid of the terrain, not further apart than `step`."""
    grid = [5.0 * k for k in range(int(lo // 5), int(hi // 5) + 2)]
    fixed = sorted({lo, hi, *(v for v in (*marks, *grid) if lo < v < hi)})
    out = []
    for a, b in zip(fixed, fixed[1:]):
        n = max(1, round((b - a) / step))
        out += [a + (b - a) * k / n for k in range(n)]
    return out + [hi]


def sheet(m, place, x, z, paint, marks=((), ()), deck=True):
    """Paving over a rectangle; `paint` is a material or a function of the middle of a cell."""
    step = 2.5 if m.full else 5
    xs, zs = cuts(*x, marks[0], step), cuts(*z, marks[1], step)
    inside = lambda v, ends: min(max(v, ends[0] + 1e-6), ends[1] - 1e-6)      # floors differ on the two sides of an edge
    high = lambda p, q: place.floor(inside(p, x), inside(q, z))
    for x0, x1 in zip(xs, xs[1:]):
        for z0, z1 in zip(zs, zs[1:]):
            mat = paint((x0 + x1) / 2, (z0 + z1) / 2) if callable(paint) else paint
            for tri in (((x0, z0), (x1, z0), (x1, z1)), ((x0, z0), (x1, z1), (x0, z1))):
                m.face(mat, [(p, high(p, q), q) for p, q in tri], UP)
    for ends, out in ((x, (1, 0)), (z, (0, 1))):
        for v, sign in zip(ends, (-1, 1)):
            line = [(v, q) for q in zs] if out[0] else [(p, v) for p in xs]
            for a, b in zip(line, line[1:]):
                riser(m, place, a, b, high, (out[0] * sign, out[1] * sign))
    if deck:
        bends = [z[0], *(v for v in (NORTH + 5, SOUTH - 5) if x[1] <= EAST and z[0] < v < z[1]), z[1]]
        along = cuts(*x, (EAST + 8,), 99)
        for a, b in zip(bends, bends[1:]):
            rows = max(1, round((b - a) / 3))
            half = (b - a) / rows / 2
            for q in (a + half * (2 * k + 1) for k in range(rows)):
                m.deck(round(half, 2), *((p, q, high(p, q)) for p in along))


def riser(m, place, a, b, high, out):
    """Closes the edge a-b of a floor down into the ground, unless the next floor lies at the same height."""
    beyond = lambda p: (p[0] + out[0] * .001, p[1] + out[1] * .001)
    x, z = beyond([(p + q) / 2 for p, q in zip(a, b)])
    if any(f[0][0] < x < f[0][1] and f[1][0] < z < f[1][1] for f in FLOORS):
        if max(high(*p) - place.floor(*beyond(p)) for p in (a, b)) < .02:
            return
    low = [min(place.floor(*beyond(p)), place.grade(*p)) - .3 for p in (a, b)]
    m.face(STEP, [(a[0], low[0], a[1]), (b[0], low[1], b[1]), (b[0], high(*b), b[1]), (a[0], high(*a), a[1])],
           (out[0], 0, out[1]))


def setts(x, z):
    """The cross in the square: red bands with a dark strip down the middle, a red band along the platform. Three arms
    end on the setts before the dark walls, the western one at the platform."""
    u, v = abs(x - BALL[0]), abs(z - BALL[1])
    cross = min(u, v) if v < ARM and x - BALL[0] < ARM else 9
    if cross < .15:
        return STRIP
    return RED if cross < 1.25 or (x < EAST + 1.7 and v < SIDE + 1.6) else SETTS


ARM = 8.7                                               # an arm of the cross, from the middle of the ball
FLOORS = [((EAST, 819.86), (-92.5, EDGE), setts), ((819.86, 824.65), (-92.4, -66.7), setts),
          ((824.65, 825.8), (-85, -75.4), setts), ((EAST, 819.86), (EDGE, -59.05), SLABS),
          ((WEST, EAST), (NORTH, CZ - SIDE), SLABS), ((WEST, EAST), (CZ + SIDE, SOUTH), SLABS),
          ((TERRACE, WEST), (NORTH, SOUTH - .03), SLABS), ((767.8, TERRACE), (-95.4, SOUTH - .03), SLABS),
          ((767.8, 773.8), (-97.2, -95.4), SLABS), ((773.8, EAST), (-101, -95.4), SLABS),
          ((TERRACE, EAST), (-95.4, NORTH), SLABS), ((777.3, EAST), (-65, -59.05), SLABS),
          ((790.6, EAST), (SOUTH, -65), SLABS)]


def floors(m, place):
    bands = [(c - ARM, c - 1.25, c - .15, c + .15, c + 1.25, c + ARM) for c in BALL]
    marks = (bands[0][1:] + (EAST + 1.7,), bands[1] + (CZ - SIDE - 1.6, CZ + SIDE + 1.6))
    paint = setts
    if not m.full:
        marks = ((bands[0][1], bands[0][4]), (bands[1][0], bands[1][1], bands[1][4], bands[1][5]))
        paint = lambda x, z: RED if min(abs(x - BALL[0]), abs(z - CZ)) < 1.2 and abs(z - CZ) < ARM else SETTS
    for x, z, mat in FLOORS:
        fill = ((), (NORTH + 5, SOUTH - 5))
        sheet(m, place, x, z, paint if mat is setts else mat, marks if mat is setts else fill, x[0] != 824.65)
    for z0, z1 in ((-92.4, CZ - SIDE - .05), (CZ + SIDE + .05, EDGE + .02)):     # two low steps up to the square
        low = [place.floor(EAST - .01, z) for z in (z0, z1)]
        for x, h, half in ((EAST - .2, .135, .19), (EAST + .14, RAISE + .012, .15)):
            wedge(m, STEP, (x, z0), (x, z1), [y - .5 for y in low], [y + h for y in low], half)


def platform(m, place, grade):
    """The stone platform: dark kerb of blocks under a thin slab; higher where the ground falls to the west."""
    ring = [(EAST, CZ - SIDE), (WEST, CZ - SIDE), (WEST, CZ + SIDE), (EAST, CZ + SIDE)]
    for a, b in zip(ring, ring[1:]):
        n = 1 if a[0] == b[0] or not m.full else 4
        points = [tuple(p + (q - p) * k / n for p, q in zip(a, b)) for k in range(n + 1)]
        for p, q in zip(points, points[1:]):
            top = [place.platform(v[0]) for v in (p, q)]
            low = [min(grade(*p), grade(*q)) - .8] * 2
            inside = [(v[0] + (.22 if v[0] == WEST else 0), v[1] + (.22 if v[1] < CZ else -.22)) for v in (p, q)]
            wedge(m, STONE, *inside, low, [y - .1 for y in top], .2)
            wedge(m, COPING, *inside, [y - .1 for y in top], [y + .012 for y in top], .245)
            if max(top) - min(place.floor(v[0] - .4, v[1]) for v in (p, q)) > .45:
                m.solid(p, q, .12, low[0], min(top) - .03)
    xs = [WEST + .2 + (EAST - WEST - .2) * k / 4 for k in range(5)]
    for x0, x1 in zip(xs, xs[1:]):
        m.face(SLABS, [(x, place.platform(x), z) for x, z in ((x0, CZ - SIDE + .2), (x1, CZ - SIDE + .2), (x1, CZ + SIDE - .2),
                                                               (x0, CZ + SIDE - .2))], UP)
    m.deck(SIDE, (WEST, CZ, place.west), (EAST, CZ, place.east))
    a, b = (WEST + 1.7, CZ), (WEST + 4.9, CZ)               # the flat stones that cover the old hearth
    for z0, z1 in ((-1.75, -.02), (.02, 1.75)):
        y = [place.platform(p[0]) for p in (a, b)]
        middle = CZ + (z0 + z1) / 2
        wedge(m, 'stone_plinth__8c8a83', (a[0], middle), (b[0], middle), [v - .2 for v in y], [v + .05 for v in y], (z1 - z0) / 2)


def terrace(m, place, grade):
    """The rubble wall that holds the slabs up in the west, five steps in its middle between lamps on piers."""
    gap = 3.4
    low = lambda *p: min(grade(*q) for q in p) - .8
    stops = (NORTH, NORTH + 5, CZ - gap, CZ + gap, SOUTH - 5, SOUTH)
    runs = [((TERRACE, stops[k]), (TERRACE, stops[k + 1])) for k in (0, 1, 3, 4)]
    for side in (NORTH, SOUTH):
        xs = [TERRACE + (WEST - TERRACE) * k / 4 for k in range(5)]
        runs += [((x0, side), (x1, side)) for x0, x1 in zip(xs, xs[1:])]
    for a, b in runs:
        across, flush = a[0] == b[0], a[0] == b[0] or a[1] == NORTH     # only the bed in the south has a raised edge
        z = (a[1], b[1]) if across else (min(max(a[1], NORTH), SOUTH),) * 2
        y = [place.floor(TERRACE + .1 if across else p[0], q) + (.03 if flush else .3) for p, q in zip((a, b), z)]
        wedge(m, RUBBLE, a, b, [low(a, b)] * 2, y, .22)
        wedge(m, COPING, a, b, y, [v + .07 for v in y], .26)
        m.solid(a, b, .22, low(a, b), max(y) - (.05 if flush else -.1))
    corner, y = (TERRACE, NORTH), place.floor(TERRACE + .1, NORTH) + .025
    m.box(RUBBLE, corner, (1, 0), .22, .22, low(corner), y)
    m.box(COPING, corner, (1, 0), .26, .26, y, y + .07)
    top = place.floor(TERRACE + .1, CZ)
    foot = place.floor(TERRACE - 1.6, CZ)
    flight(m, STEP, (TERRACE - 1.6, CZ), (TERRACE + .24, CZ), gap - .35, foot, top, .15, grade)
    for z in (CZ - gap, CZ + gap):
        m.box(RUBBLE, (TERRACE - .35, z), (1, 0), .8, .36, low((TERRACE - 1.2, z)), top + .32)
        m.box(COPING, (TERRACE - .35, z), (1, 0), .85, .41, top + .32, top + .4, bottom=True)
        m.solid((TERRACE - 1.15, z), (TERRACE + .45, z), .36, top - 2, top + .4)
        lamp(m, (TERRACE - .1, z), top + .4, 1.57)


def beds(m, place, grade):
    """Thujas in rows behind low rubble kerbs, along both sides of the square and south of the terrace.
    The four at the northern edge of the slabs are the ones at the right border of photo 17 (guess)."""
    rows = [((787.2, -102.9), (795.6, -102.9), 4, 2.3), ((780.2, -66.7), (789.6, -66.7), 6, 3.2),
            ((806.2, -100.4), (806.2, -94.6), 4, 2.1), ((807.6, -95.9), (821.5, -94.2), 9, 3.3)]
    for q, (a, b, n, tall) in enumerate(rows):
        for k in range(n):
            t = (k + .5) / n
            c = tuple(u + (v - u) * t for u, v in zip(a, b))
            thuja(m, c, grade(*c), tall * (.86 + .28 * ((k * 5 + q * 3) % 7) / 7), k + q)
    kerbs = [[(TERRACE, SOUTH), (TERRACE, -65.1), (790.5, -65.1), (790.5, SOUTH)],
             [(804.9, -101), (804.9, -92.6), (808.1, -92.6)]]
    for q, line in enumerate(kerbs):
        for a, b in zip(line, line[1:]):
            y = [max(grade(*p), place.floor(*p) - LIFT if q == 1 else grade(*p)) + (.45 if q == 1 else .3) for p in (a, b)]
            wedge(m, RUBBLE, a, b, [grade(*p) - .6 for p in (a, b)], y, .17)
            wedge(m, COPING, a, b, y, [v + .06 for v in y], .2)
            m.solid(a, b, .2, min(y) - 1, max(y))
    if m.full:
        for k in range(17):
            c = (781 + k * .53, -65.75 - .3 * (k % 2))
            leaves(m, c, grade(*c) - .04, .36, .4, 'plain__5c8a35')


def street_wall(m, grade):
    """The rubble wall along the street: low, with higher piers at the way in."""
    runs = [[799.4, 798.2, 793, 787.5, 782, 776.5, 771], [804.6, 805.8, 811, 816.5, 822, 827.5, 833]]
    z = -113.2
    for xs in runs:
        for k, (x0, x1) in enumerate(zip(xs, xs[1:])):
            a, b = (x0, z), (x1, z)
            high = max(grade(x, z + o) for x in (x0, x1) for o in (-.6, .6)) + (1.2 if k == 0 or k == 5 else .82)
            half = .3 if k == 0 else .23
            wedge(m, RUBBLE, a, b, [min(grade(*a), grade(*b)) - .9] * 2, [high] * 2, half)
            wedge(m, COPING, a, b, [high] * 2, [high + .07] * 2, half + .04)
            m.solid(a, b, half, high - 2.5, high)


def alleys(m, place, grade):
    """Lamps behind the walls and along the paths; benches beside the alleys south and east of the square."""
    for x, z, turn in LAMPS:
        lamp(m, (x, z), place.floor(x, z) - .02, turn)
    seats = [((x, -51.2), (-1, 0)) for x in (783, 791.5, 797.5, 806.5)]
    seats += [((842.5, z), (0, -1)) for z in (-88, -80.5, -76.5, -70.5)] + [((848.1, z), (0, 1)) for z in (-82, -72)]
    for c, along in seats:
        bench(m, c, max(grade(c[0] + along[0] * s, c[1] + along[1] * s) for s in (-.7, .7)) + .02, along, 2.0, legs=IRON)
        m.solid((c[0] - along[0], c[1] - along[1]), (c[0] + along[0], c[1] + along[1]), .3, grade(*c), grade(*c) + .8)


def build(m, grade):
    place = Place(grade)
    floors(m, place)
    platform(m, place, grade)
    parts.pedestal(m, (CX, CZ), place.platform(CX) + .03)
    for side, fold in ((-2.9, 1), (2.9, 2)):
        x = CX - 8.6
        parts.flagpole(m, (x, CZ + side), place.platform(x), fold)
    parts.granite_ball(m, place.floor, BALL, max(place.floor(BALL[0] + d, BALL[1]) for d in (-.5, .5)))
    n = 10 if m.full else 4
    for k, (a, mid, b) in enumerate(WALLS):
        dark_wall(m, place.floor, arc(a, mid, b, n), BALL, [((0, .62, 1.36),), ((n // 2, .55, 1.48),), ()][k])
    terrace(m, place, grade)
    beds(m, place, grade)
    street_wall(m, grade)
    alleys(m, place, grade)
    tulips(m, grade, (813.0, -135.6), 5.6, 2.7)


SIGHTS = {'heroes-square': Sight('Сквер Героїв', 1443681841, build, reach=48)}
