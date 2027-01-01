"""The house south of the church (way 274562446) with its wing down to the canyon.

Photograph 07: a pale house of one storey on a high foot of dark blocks, eight windows to the street under little
gables, shutters in the foot, corners cut into bands, a blind end wall, an iron gate with a pale pier. Views 05, 07 of the
nunnery: since then its hipped roof is red tile and a long wing runs from it to the west, plain grey to the south.
Photograph 15 and view 11 of the nunnery: the west end of the wing is lower by five metres and has a stone gable.
Guess: the yard side of the house and of its wing. The wing touches the wall of the nunnery (way 274562393).
"""
from dominican_kit import wall
from franciscan_kit import STONE, TILE, bare, chimney, cover_ring
from sight_kit import Frame, Hole

EAVE, FLOOR, LOW_EAVE = 63.0, 58.0, 58.0
PALE, TRIM, BLOCKS = 'plaster_worn__e2dccc', 'plaster_worn__ece7da', 'stone_plinth__77736d'
CEMENT, SHUTTER = 'plaster_worn__a9a8a3', 'wood_planks__5e3a2a'
ROOF = [(0, 0), (1, .56)]


def house(m, plan, grade):
    low = min(grade(*plan.at(u, v)) for u in (0, 14, 27.6) for v in (0, 9)) - 1.0
    street = plan.frame((27.6, 0), (0, 0))
    places = [-street.length / 2 + 1.95 + 3.386 * k for k in range(8)]
    front(m, street, low, places)
    north = plan.frame((0, 0), (-.4, 8.91))
    blind(m, north, low)
    yard = plan.frame((-.4, 8.91), (17.45, 9.74))
    wall(m, PALE, yard, low, EAVE, [(s, 59.0, 1.0, 1.75, 0, 'sash') for s in (-6.6, -2.2, 2.2, 6.6)], trim=TRIM, deep=.25)
    m.solid(yard.a, yard.b, .4, low, EAVE)
    cover_ring(m, [plan.at(*p) for p in ((0, 0), (-.4, 8.91), (25.8, 10.13), (27.6, 0))], EAVE, ROOF, TILE, .5)
    wing(m, plan, grade)
    chimney(m, plan, 9.0, 6.0, EAVE + 1.5, EAVE + 4.2, 'metal_painted__7a3029')


def moulding(m, f, mat=TRIM, eave=EAVE):
    for h0, h1, o in ((1.05, .8, .08), (.8, .6, .2), (.6, .35, .34)) if m.full else ((.9, .35, .28),):
        f.block(m, mat, -f.length / 2 - o + .01, f.length / 2 + o - .01, eave - h0, eave - h1, -.05, o)


def foot_wall(m, f, low, places):
    """The foot of rough dark blocks with shutters."""
    holes = [Hole(s, FLOOR - 1.15, .95, .8, back=SHUTTER, deep=.12) for s in places]
    f.wall(m, BLOCKS, -f.length / 2 - .08, f.length / 2 + .08, low, FLOOR, .08, holes)
    f.block(m, TRIM, -f.length / 2 - .08, f.length / 2 + .08, FLOOR, FLOOR + .1, -.05, .11)
    m.solid(f.a, f.b, .45, low, EAVE)


def bands(m, f, side):
    """Corner cut into seven flat stones."""
    for k in range(7 if m.full else 0):
        y0 = FLOOR + .2 + .56 * k
        f.block(m, PALE, *sorted((side * (f.length / 2 + .055), side * (f.length / 2 - 1.05))), y0, y0 + .49, -.05, .055)


def front(m, f, low, places):
    foot_wall(m, f, low, places)
    rows = [Hole(s, 59.05, .95, 1.8, back='glass__20282e', deep=.22) for s in places]
    f.wall(m, PALE, -f.length / 2, f.length / 2, FLOOR, EAVE, 0, rows)
    moulding(m, f)
    for s in places:
        f.shape(m, TRIM, [(s - .8, 61.3), (s + .8, 61.3), (s, 61.95)], .1, .1)
        if not m.full:
            continue
        for e in (-1, 1):
            f.block(m, TRIM, *sorted((s + e * .475, s + e * .76)), 59.0, 61.0, -.05, .1)
            f.block(m, TRIM, *sorted((s + e * .475, s + e * .86)), 60.62, 60.76, -.05, .17)
            m.beam(TRIM, f.p(s + e * .92, 61.28, .13), f.p(s, 62.04, .13), .22, .1)
        f.block(m, TRIM, s - .76, s + .76, 60.85, 61.2, -.05, .1)
        f.block(m, TRIM, s - .88, s + .88, 58.88, 59.04, -.05, .2)
        for a, b, h0, h1 in ((-.03, .03, 59.05, 60.85), (-.475, .475, 60.2, 60.26)):
            f.block(m, SHUTTER, s + a, s + b, h0, h1, -.2, -.14)
    for e in (-1, 1):
        bands(m, f, e)


def blind(m, f, low):
    """The end wall by the gate: only a sunk field."""
    foot_wall(m, f, low, (-1.2,))
    f.wall(m, PALE, -f.length / 2, f.length / 2, FLOOR, EAVE)
    moulding(m, f)
    bands(m, f, -1)
    for s0, s1, y0, y1 in ((-2.6, 1.6, 61.6, 61.66), (1.54, 1.6, 59.0, 61.6), (-2.6, -2.54, 59.0, 61.6)) if m.full else ():
        f.block(m, TRIM, s0, s1, y0, y1, -.02, .04)


def wing(m, plan, grade):
    """Two joints of the narrow wing down the slope, the second one far lower; stone at its west end."""
    p = {k: plan.at(*uv) for k, uv in dict(a=(27.6, 0), b=(23.9, 20.77), c=(11.69, 41.1), d=(6.17, 40.21), e=(17.39, 20.62),
                                           f=(17.45, 9.74)).items()}
    low = min(grade(*q) for q in p.values()) - 1.0
    for ends, eave in (('ba', EAVE), ('cb', LOW_EAVE)):
        f = Frame(*(p[k] for k in ends))
        bare(m, f, CEMENT, low, eave)
        moulding(m, f, CEMENT, eave - .02)
    for ends, eave, places, sills in (('ed', LOW_EAVE, (-8, -4, 0, 4, 8), (55.2, 52.3)), ('fe', EAVE, (-1.0, 3), (59.0, 55.0))):
        f = Frame(*(p[k] for k in ends))
        wall(m, PALE, f, low, eave, [(s, h, 1.0, 1.5, 0, 'sash') for h in sills for s in places], trim=TRIM, deep=.25)
        m.solid(f.a, f.b, .4, low, eave)
        moulding(m, f, TRIM, eave)
    step = Frame(p['e'], p['b'])                          # the wall of the higher joint over the lower roof
    step.wall(m, CEMENT, -step.length / 2, step.length / 2, LOW_EAVE - 1, EAVE)
    end = Frame(p['d'], p['c'])
    bare(m, end, STONE, low, LOW_EAVE, [(0, 55.0, .9, 1.6, .2)])
    half, top = end.length / 2, LOW_EAVE
    end.shape(m, STONE, [(-half, top), (half, top), (0, top + .56 * half + .1)], 0, .4)
    end.shape(m, 'plain__15130f', [(-.25, top + .4), (.25, top + .4), (.25, top + 1.0), (-.25, top + 1.0)], .03)
    cover_ring(m, [p['f'], p['e'], p['b'], plan.at(26.6, 5.7)], EAVE + .02, ROOF, TILE, .4)
    # the gable walls carry no slope: the west one ends level, the east one runs into the step
    ring = [p['e'], pull(p['d'], p['e']), pull(p['c'], p['b']), p['b']]
    cover_ring(m, ring, LOW_EAVE, ROOF, TILE, .4, (1, 3))


def pull(p, q, by=.36):
    """The point p moved towards q: a roof that overhangs its gable by as much ends level with the wall."""
    n = ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2) ** .5
    return p[0] + (q[0] - p[0]) * by / n, p[1] + (q[1] - p[1]) * by / n
