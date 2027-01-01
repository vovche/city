"""The former City Duma, now the college of building, architecture and design, Soborna street 1 (OpenStreetMap ways
337928299 and 337928371, the block along Shevchenka street 31).

A round corner of yellow with five Ionic columns; along Soborna a pink wing: two bays, a risalit of three bays with a long
balcony and an attic, four bays with the door, a portico of four pairs of columns with a pediment before a stepped attic,
three bays more; along Shevchenka three bays, a risalit with columns, three bays, then a taller plain grey block.
Places and heights: least squares over photographs a-sob-1/00 (2019) and 01 (2018) together, about 170 points, mean error
1.75 pixels; the mapped fronts gave the scale. Belt to eaves 13.2 m, pediment 16.4 m, radius of the corner wall 9.9 m: it
runs through the mapped points of the corner. 02 (2017): masks over the arches, dark and brown frames, a pink last bay.
State of 2019. a-shev-31/00 shows another house, the police further north. Trees hide a part of the side of Shevchenka
street, its lengths were fitted to the map. Soborna street climbs more steeply on the photographs than in the terrain model:
a pad of site.json raises it by up to 1.7 m from the door eastwards; at the corner the ground stays 0.4 m too high.
The round corner ends in pilasters that step forward from the plinth to the cornice, yellow wall beside the outer columns.
guess: the attic of the western risalit past its first post, the third floor of the grey block behind the trees, the east
side, the yard, roofs and chimneys, the reliefs in detail, the windows between the columns of the portico.
Left out: shop signs, flag, plaques, aerials. Outlines (c) OpenStreetMap contributors, ODbL.
"""
import math

from city_duma_kit import (BRICK, BROWN, GREY, ORANGE, PINK, PIPE, PL, TIN, WHITE, YELLOW, Bend, Side, Win, face, slab, strip,
                           tube, wall)
from city_duma_parts import EAVE, FRAMES, colonnade, door, ground_window, high_window, portico, risalit, top_row, wing
from city_duma_top import (ARCHITRAVE, CORNICE, PLAIN, SLOPE, chimney, cone, corner_attic, corner_block, dentils, hip, pediment,
                           portico_attic, risalit_attic, sweep)
from city_duma_trim import framed, sill
from sight_kit import Frame, Sight

WAY, JOINED = 337928299, 337928371
STREET = Frame((520.12, -309.32), (598.7, -306.96))      # Soborna street, west to east
SIDE = Frame((513.82, -373.45), (513.61, -316.82))       # Shevchenka street, north to south
RADIUS, OUT = 9.61, .28                                  # the corner; its wall stands 0.28 m before the wings
STEP = .25                                               # the risalits before the wings
RISALIT, PORTICO, END = (10.7, 24.5), (41.9, 62.0), STREET.length
PIECE, NORTH, BLOCK = (14.4, 28.3), 40.82, 17.3          # western risalit; start and height of the grey block
YARD = [(599.26, -363.09), (580.49, -363.28), (580.09, -323.65), (553.79, -323.9), (553.84, -328.08), (527.03, -328.36),
        (527.15, -357.64)]
TALL = [(513.82, -373.45), (513.76, -357.64), (552.52, -357.54), (552.46, -342.46), (567.71, -342.4), (567.83, -373.25)]


def south(s, o=0.0):
    return STREET.at(s - STREET.length / 2, o)


def west(t, o=0.0):
    """`t` metres north of the mapped start of the curve."""
    return SIDE.at(SIDE.length / 2 - t, o)


def corner():
    """The round side; s of its straight ends."""
    a, b = STREET.n, SIDE.n
    p, q = (n[0] * f.a[0] + n[1] * f.a[1] - RADIUS for n, f in ((a, STREET), (b, SIDE)))
    det = a[0] * b[1] - a[1] * b[0]
    c = ((p * b[1] - q * a[1]) / det, (a[0] * q - b[0] * p) / det)
    f = Bend(c, RADIUS + OUT, math.atan2(b[1], b[0]) % (2 * math.pi))
    return f, (-.5, f.length + .5)


def rings(f, ends, step):
    """The outline under the cornice: wings, breaks, the round corner in short pieces, the yard; kinds of its sides."""
    arc = [f.spot(s, .42) for s in f.cuts(*ends, step)]
    t0 = SIDE.length - _along(SIDE, f.spot(ends[0]))
    s1 = _along(STREET, f.spot(ends[1]))
    rows = [(west(NORTH), 'wing'), (west(PIECE[1]), 'cheek'), (west(PIECE[1], STEP + .42), 'piece'),
            (west(PIECE[0], STEP + .42), 'cheek'), (west(PIECE[0]), 'wing'), (west(t0), 'cheek'),
            *((p, 'round') for p in arc[:-1]), (arc[-1], 'cheek'),
            (south(s1), 'wing'), (south(RISALIT[0]), 'cheek'), (south(RISALIT[0], STEP + .12), 'risalit'),
            (south(RISALIT[1], STEP + .12), 'cheek'), (south(RISALIT[1]), 'wing'), (south(PORTICO[0]), 'cheek'),
            (south(PORTICO[0], .85), 'portico'), (south(PORTICO[1], .85), 'cheek'), (south(PORTICO[1]), 'wing'),
            (south(END), 'yard'), *((p, 'yard') for p in YARD[:-1]), (YARD[-1], 'gap')]
    return [p for p, _ in rows], [k for _, k in rows], t0, s1


def _along(f, p):
    return (p[0] - f.a[0]) * f.d[0] + (p[1] - f.a[1]) * f.d[1]


def low(grade, f, s0, s1):
    """Foot of a wall: 0.9 m under the lowest ground beside it."""
    n = max(2, int((s1 - s0) / 2))
    return min(grade(*f.spot(s0 + (s1 - s0) * k / n, o)) for k in range(n + 1) for o in (0, 1)) - PL - .9


def street_front(m, grade, s1):
    """Soborna street from the corner to the east."""
    line = lambda a, b, o=0.0: Side(south(a, o), south(b, o))
    f = line(s1, RISALIT[0])
    wing(f, m, 0, f.length, low(grade, f, 0, f.length), [4.94 - s1, 9.0 - s1])
    f = line(*RISALIT, STEP)
    risalit(f, m, low(grade, f, 0, f.length), [.92, 4.9, 8.9, 12.88], [2.91, 6.9, 10.89])
    for s, k in ((0, -1), (f.length, 1)):
        cheek(f, m, s, k, low(grade, f, 0, f.length))
    f, a = line(RISALIT[1], PORTICO[0]), RISALIT[1]
    foot, places = low(grade, f, 0, f.length), [s - a for s in (25.95, 29.2, 32.7, 38.7)]
    entry = door(f, m, places[1], grade(*f.spot(places[1], .8)) - PL)
    below = [ground_window(places[0] - .1, 1.2), entry, ground_window(places[2] + .1, 1.2), Win(places[3], -1.6, .75, .72)]
    wing(f, m, 0, f.length, foot, places, [(35.1 - a, 36.2 - a)], True, True, below)
    f, a = line(*PORTICO), PORTICO[0]
    portico(f, m, low(grade, f, 0, f.length), 0, f.length, [2.0 + 5.35 * k for k in range(4)], .82)
    f, a = line(PORTICO[1], END), PORTICO[1]
    strips = [(65.3 - a, 66.5 - a), (f.length - 1.0, f.length)]
    east_wing(f, m, low(grade, f, 0, f.length), [s - a for s in (63.75, 69.9, 75.1)], strips)


def cheek(f, m, s, k, foot):
    """The side of a risalit that stands before the wing."""
    for mat, h0, h1 in ((ORANGE, foot, 0), (PINK, 0, EAVE + .004)):
        face(f, m, mat, [(s, h0, 0), (s, h1, 0), (s, h1, -STEP), (s, h0, -STEP)], (f.d[0] * k, 0, f.d[1] * k))


def east_wing(f, m, foot, places, strips):
    """Orange rises to the sills here, for the street climbs; tall square windows of the lower floor."""
    lower, upper = [Win(s, 1.45, 1.2, 2.88) for s in places], [high_window(s, 1.25) for s in places]
    wall(f, m, ORANGE, 0, f.length, foot, .95)
    wall(f, m, PINK, 0, f.length, .95, 6.8, lower, edge=WHITE)
    for a, b in zip([0, *(w.s + w.w / 2 for w in lower)], [*(w.s - w.w / 2 for w in lower), f.length]):
        strip(f, m, ORANGE, a, b, .95, 3.0, .02)
    for w in lower:
        strip(f, m, ORANGE, w.s - w.w / 2, w.s + w.w / 2, .95, w.h, .02)
        framed(f, m, w, False)
    wall(f, m, PINK, 0, f.length, 6.8, EAVE + .004, upper, edge=WHITE)
    top_row(f, m, 0, f.length, upper, strips)
    for a, b in strips:
        slab(f, m, WHITE, a, b, .95, EAVE, .12)


def side_front(m, grade, t0):
    """Shevchenka street from the grey block to the corner, left to right."""
    line = lambda a, b, o=0.0: Side(west(a, o), west(b, o))
    f = line(NORTH, PIECE[1])
    wing(f, m, 0, f.length, low(grade, f, 0, f.length), [NORTH - t for t in (37.8, 33.0, 29.75)],
         [(NORTH - 36.1, NORTH - 35.1), (0, .95)])
    f = line(*PIECE[::-1], STEP)
    cols = [f.length / 2 + 4.05 * k for k in (-1.5, -.5, .5, 1.5)]
    colonnade(f, m, cols, (0, f.length), low(grade, f, 0, f.length), 0, [PINK] * 3)
    f = line(PIECE[0], t0)
    wing(f, m, 0, f.length, low(grade, f, 0, f.length), [PIECE[0] - t for t in (12.6, 8.9, 5.2)])


def yard(m, grade):
    """East side and yard: plain pink walls with even windows."""
    ring = [south(END), *YARD]
    for a, b in zip(ring, ring[1:]):
        f = Side(a, b)
        n = round(f.length / 3.7)
        spots = [f.length * (k + .5) / n for k in range(n)]
        foot = low(grade, f, 0, f.length)
        plain(f, m, PINK, foot, 11.41, spots, ((-3.0, 2.2), (2.0, 2.7), (8.0, 2.1)), grade, (0, 6.0))
        if a == ring[0]:
            slab(f, m, ORANGE, 0, f.length, foot, .95, .06)


def plain(f, m, mat, foot, top, spots, rows, grade, floors):
    """A wall without dress: rows of (sill, height); windows below the ground are left out."""
    marks = [foot, *floors, *([] if len(rows) == 3 else [11.2]), top]
    for (h, high), h0, h1 in zip(rows, marks, marks[1:]):
        if h1 <= h0:
            continue
        wins = []
        for s in spots:
            sole = max(h, grade(*f.spot(s, .5)) - PL + .5)
            if h + high - sole > 1.1:
                wins.append(Win(s, sole, 1.3, h + high - sole, frame='wood_raw__d8d8d2' if mat == GREY else BROWN))
        wall(f, m, ORANGE if mat == GREY and h1 <= 0 else mat, 0, f.length, h0, h1, wins)
        for w in wins if m.full else ():
            sill(f, m, w, 0, False)


def grey_block(m, grade):
    """The taller block at the northern end: grey plaster, four rows of windows over an orange plinth, a brick side wall
    above the roof of the old wing."""
    rows = ((-3.0, 2.0), (1.75, 2.75), (6.8, 2.75), (11.9, 2.7))
    for k, a in enumerate(TALL):
        f = Side(a, TALL[(k + 1) % len(TALL)])
        foot = low(grade, f, 0, f.length)
        hidden = 13.45 if k == 1 else 0                  # the old wing stands against this part
        n = max(3, round((f.length - hidden) / 4.0))
        spots = [hidden + (f.length - hidden) * (q + .5) / n for q in range(n)]
        plain(f, m, GREY, foot, BLOCK, spots, rows, grade, (0, 6.0))
        if hidden:
            strip(f, m, BRICK, 0, hidden, 12.9, BLOCK, .03)
    cornice = [(0, BLOCK - .5), (.12, BLOCK - .45), (.18, BLOCK - .2), (.5, BLOCK - .12), (.52, BLOCK + .05)]
    sweep(m, WHITE, TALL, range(len(TALL)), cornice)
    sweep(m, TIN, TALL, range(len(TALL)), [(.52, BLOCK + .05), (-.9, BLOCK + .08)])
    hip(m, TIN, [TALL[0], TALL[5], (567.77, -357.5), TALL[1]], BLOCK, .32)
    hip(m, TIN, [TALL[3], (552.55, -373.3), TALL[5], TALL[4]], BLOCK, .32)


def roofs(m, f):
    """Low tin roofs: a round one behind the corner, long ones over the wings."""
    c, h, o = f.c, 13.24, .1
    foot = lambda p, g: g.at(_along(g, p) - g.length / 2, o)
    turn = math.atan2(STREET.n[1], STREET.n[0])
    cone(m, TIN, c, RADIUS + o, h, SLOPE, (turn, turn + math.pi), 24 if m.full else 8)
    front, deep = foot(c, STREET), 2 * (RADIUS + o)
    back = lambda p, by: (p[0] - STREET.n[0] * by, p[1] - STREET.n[1] * by)
    far = south(33.75, o)
    hip(m, TIN, [front, far, back(far, deep), back(front, deep)], h, SLOPE, (False, False))
    far, near = south(END - 9.3, o), south(33.5, o)
    hip(m, TIN, [near, far, (far[0], -323.6), (near[0], -323.8)], h, SLOPE, (False, False))
    hip(m, TIN, [(580.0, -363.38), (579.98, -307.4), south(END + .1, o), (599.36, -363.2)], h, SLOPE)
    p = foot(c, SIDE)
    hip(m, TIN, [p, (513.66, -357.62), (527.2, -357.62), (527.1, p[1])], h, SLOPE, (False, False))
    for x, z, top in ((524.5, -340, 17.2), (524.4, -350, 17.2), (545, -315.5, 17.2), (560, -319.5, 17.4), (584, -335, 17.4)):
        chimney(m, x, z, 13.4, top)


def pipes(m, grade, s1, t0):
    """Rain pipes at the breaks of the fronts, bent round the cornice."""
    spots = [(south, s1 + .3, .12), (south, RISALIT[1] + .3, .14), (south, PORTICO[0] - .3, .16), (south, END - .2, .22),
             (west, PIECE[0] - .3, .14), (west, t0 + .3, .14)]
    for at, s, o in spots:
        foot = grade(*at(s, .3)) + .15
        bends = (o + .15, foot), (o + .15, PL + 11.9), (.8, PL + 12.6), (.8, PL + 13.2)
        tube(m, PIPE, [(at(s, u)[0], y, at(s, u)[1]) for u, y in bends])


def guard(m, ring, kinds, f, ends, grade):
    """What a walker meets: every outer wall, the pedestals of the portico and the piers of the corner."""
    for k, a in enumerate(ring):
        b = ring[(k + 1) % len(ring)]
        if kinds[k] in ('gap', 'cheek', 'round'):
            continue
        g = Side(a, b)
        m.solid(g.spot(0, -.35), g.spot(g.length, -.35), .4, PL + low(grade, g, 0, g.length), PL + 13)
    marks = [ends[0] + (ends[1] - ends[0]) * k / 9 for k in range(10)]
    for a, b in zip(marks, marks[1:]):
        m.solid(f.spot(a, .1), f.spot(b, .1), .45, PL - 7, PL + 13)
    for k, a in enumerate(TALL):
        g = Side(a, TALL[(k + 1) % len(TALL)])
        m.solid(g.spot(0, -.35), g.spot(g.length, -.35), .4, PL + low(grade, g, 0, g.length), PL + BLOCK)


def build(m, grade):
    f, ends = corner()
    ring, kinds, t0, s1 = rings(f, ends, .55 if m.full else 1.1)
    mid, step = f.length / 2, 2 * (RADIUS + OUT) * math.radians(8.91)
    cols = [mid + step * k for k in range(-2, 3)]
    colonnade(f, m, cols, ends, low(grade, f, *ends), .82, [YELLOW, YELLOW, YELLOW, PINK], FRAMES)
    street_front(m, grade, s1)
    side_front(m, grade, t0)
    yard(m, grade)
    grey_block(m, grade)
    sides = [k for k, kind in enumerate(kinds) if kind != 'gap']
    curve = (f.c, {k for k, kind in enumerate(kinds) if kind == 'round' and math.dist(f.c, ring[k]) < f.r + .43
                   and math.dist(f.c, ring[k + 1]) < f.r + .43})
    dressed = [k for k in sides if kinds[k] != 'yard']
    first = kinds.index('round')
    paint = lambda k: YELLOW if first - 1 <= k <= len(kinds) - 1 - kinds[::-1].index('round') + 1 else PINK
    sweep(m, WHITE, ring, dressed, ARCHITRAVE if m.full else [ARCHITRAVE[k] for k in (0, 1, 6, 7)], curve)
    sweep(m, paint, ring, sides, [(0, 11.4), (0, 12.32)], curve)
    sweep(m, WHITE, ring, dressed, CORNICE if m.full else [CORNICE[k] for k in (0, 4, 5, 8)], curve)
    sweep(m, WHITE, ring, [k for k in sides if kinds[k] == 'yard'], PLAIN if m.full else PLAIN[::3] + PLAIN[-1:])
    sweep(m, TIN, ring, sides, [(.65, 13.2), (.69, 13.21), (.69, 13.27), (-1.0, 13.3)], curve)
    dentils(f, m, *ends, .42)
    corner_attic(f, m, YELLOW)
    for a, b in ((ends[0] - .03, ends[0] + .94), (ends[1] - .94, ends[1] + .03)):
        corner_block(f, m, a, b)
    g = Side(south(RISALIT[0], STEP), south(RISALIT[1], STEP))
    dentils(g, m, 0, g.length, .12)
    risalit_attic(g, m, g.length / 2, 6.3, -.15)
    g = Side(west(PIECE[1], STEP), west(PIECE[0], STEP))
    dentils(g, m, 0, g.length, .42)
    risalit_attic(g, m, g.length / 2, 6.3, .1)
    g = Side(south(PORTICO[0]), south(PORTICO[1]))
    pediment(g, m, g.length / 2, g.length / 2 - .3, .85)
    portico_attic(g, m, g.length / 2, g.length / 2, -.5)
    roofs(m, f)
    pipes(m, grade, s1, t0)
    guard(m, ring, kinds, f, ends, grade)


SIGHTS = {'city-duma': Sight('Колишня міська дума, коледж будівництва, архітектури та дизайну', WAY, build,
                             replaces=(WAY, JOINED), reach=45)}
