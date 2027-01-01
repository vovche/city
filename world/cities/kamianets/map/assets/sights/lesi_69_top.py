"""Over the cornice of Lesi Ukrainky 69: the roofs of the body and of the wing, the attic, a flue, a dish."""
from lesi_38_parts import sheet
from lesi_69_parts import BRICK, CREAM, IRON, SLATE, WORN, ZINC, slab, sweep, tilt
from sight_kit import DOWN, UP, lathe, shade

EAVE, PITCH = 4.1, .2
BROWN = 'metal_painted__7a3a30'


def hip(m, f, s0, s1, o0, o1):
    """Four slopes over a rectangle: sheet metal towards the street and the wing, slate behind (photograph 00)."""
    half = (o0 - o1) / 2
    at = lambda s, y, o: f.p(s, y + tilt(s), o)
    top, mid = EAVE + PITCH * half, (o0 + o1) / 2
    a, b = at(s0 + half, top, mid), at(s1 - half, top, mid)
    nw, sw, se, ne = (at(s, EAVE, o) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1)))
    m.face(ZINC, [nw, sw, b, a], UP)
    m.face(SLATE, [sw, se, b], UP)
    m.face(SLATE, [se, ne, a, b], UP)
    m.face(ZINC, [ne, nw, a], UP)
    under = [at(s, EAVE - .05, o) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))]
    m.face(shade(SLATE, .6), under, DOWN)
    c = [sum(p[k] for p in under) / 4 for k in (0, 2)]
    for low, low2, high2, high in zip(under, under[1:] + under[:1], [sw, se, ne, nw], [nw, sw, se, ne]):
        m.face(shade(SLATE, .7), [low, low2, high2, high], ((low[0] + low2[0]) / 2 - c[0], 0,
                (low[2] + low2[2]) / 2 - c[1]))
    if m.full:
        for p, q in ((a, b), (a, nw), (a, ne), (b, sw), (b, se)):
            m.beam(shade(ZINC, .9), p, q, .1, .05)
        for k in range(int((o0 - o1) / .3)):                # the waves of the slate at the southern eaves
            o = o0 - .2 - .3 * k
            reach = min(half, o0 - o, o - o1) - .05
            if reach > .2:
                m.beam(SLATE, at(s1 + .01, EAVE + .01, o), at(s1 - reach, EAVE + .01 + PITCH * reach, o), .11, .05)


def roofs(m, f, wing, deep, long):
    end = f.length
    hip(m, f, wing - .02, end + .36, -.02, -deep - .36)
    slope = lambda s: 2.29 + .245 * s
    sheet(m, ZINC, [f.p(s, slope(s), o) for s, o in ((-.3, .09), (6.03, .09), (6.03, -.02), (-.3, -.02))], .06)
    sheet(m, ZINC, [f.p(s, slope(s), o) for s, o in ((-.3, -.02), (wing - .03, -.02), (wing - .03, -deep), (-.3,
            -deep))], .06)
    sheet(m, ZINC, [f.p(s, slope(s), o) for s, o in ((-.3, -deep), (wing + .3, -deep), (wing + .3, -long - .3),
                                                     (-.3, -long - .3))], .06)
    f.block(m, CREAM, wing - .02, wing + .25, 3.4, EAVE + tilt(wing) - .055, -deep + .02, -.05)
    f.block(m, ZINC, .42, 6.08, 2.2, 2.235, -.05, .05)       # the strip under the gable of the wing


def attic(m, f, s0, s1, out):
    """A weathered wall between short returns under a sheet-metal cap that leans to the street, bricks bare at its
    foot and corners; before it a steep apron of sheet metal (photograph 01)."""
    low = [(.27, 4.015), (.38, 4.015), (.38, 4.06), (-.05, 4.2), (-.06, 4.03)]
    steep = [*low[:3], (-.05, 4.36), (-.06, 4.03)]
    sweep(m, f, ZINC, [(6.04, 0), (8.95, 0)], low, lambda s: tilt(s) - .015)
    sweep(m, f, ZINC, [(8.95, -.3), (8.95, out), (16.0, out), (16.0, -.3)], steep)
    sweep(m, f, ZINC, [(16.0, 0), (f.length, 0), (f.length, -.65)], low, lambda s: tilt(s) - .005)
    face = out - .06
    slab(m, f, WORN, (s0, s1), (3.9, 4.85), (face - .45, face), .17)
    slab(m, f, ZINC, (s0 - .07, s1 + .07), (4.83, 4.89), (face - .52, face + .08), (.2, .2))
    for a, b in ((s0 - .02, s0 + .5), (s1 - .5, s1 + .02)):
        slab(m, f, WORN, (a, b), (3.9, 5.02), (-.65, face - .47))
    for a, b in ((s0 - .05, s0 + .57), (s1 - .57, s1 + .05)):
        slab(m, f, ZINC, (a, b), (5.015, 5.075), (-.72, face - .5))
    if not m.full:
        return
    count = 9
    for k in range(count):                                  # plaster fields between raw joints, bricks under them
        a = s0 + .5 + (s1 - s0 - 1.0) * k / count
        b = a + (s1 - s0 - 1.0) / count
        slab(m, f, shade(WORN, 1.06 - .05 * (k * 5 % 3)), (a + .02, b - .02), (4.5 + .03 * (k * 7 % 4), 4.8),
             (face - .05, face + .025))
        if k % 4 == 0:
            slab(m, f, BRICK, (a + .1, b - .15), (4.3, 4.45 + .02 * (k % 2)), (face - .05, face + .02))
    for a, b in ((s0 - .045, s0 + .48), (s1 - .48, s1 + .045)):
        slab(m, f, shade(WORN, 1.1), (a, b), (4.48, 4.84), (face - .5, face + .04), .17)
        slab(m, f, BRICK, (a + .012, b - .012), (4.2, 4.5), (face - .5, face + .03))


def small_things(m, f):
    """A steel flue on the wing, a dish behind the attic, both of 2017; the brown flue with its collar and the cowl
    in the south are of 2014."""
    c = f.at(3.45, -3)
    lathe(m, 'metal_painted__9a9fa1', c, f.y + 2.9, [(.085, 0), (.085, 1.95)], 10)
    lathe(m, 'metal_painted__6d7173', c, f.y + 4.86, [(.15, 0), (.02, .1)], 10)
    c = f.at(17.4, -3)
    lathe(m, BROWN, c, f.y + 4.3, [(.2, 0), (.2, 1.28), (.235, 1.3), (.235, 1.42), (.02, 1.43)], 12)
    if not m.full:
        return
    c = f.at(18.4, -.5)
    lathe(m, BROWN, c, f.y + 4.1, [(.1, 0), (.1, .62)], 10)
    lathe(m, BROWN, c, f.y + 4.7, [(.02, 0), (.17, .01), (.02, .15)], 10)
    m.beam(IRON, f.p(11.35, 4.4, -.9), f.p(11.35, 6.3, -.9), .03)
    m.beam(IRON, f.p(11.65, 4.3, -.75), f.p(11.65, 5.3, -.75), .04)
    dish(m, f, 11.65, 5.33, -.66)


def dish(m, f, s, y, o):
    """A shallow white bowl turned to the south."""
    turn = ((1, 0), (.7, .7), (0, 1), (-.7, .7), (-1, 0), (-.7, -.7), (0, -1), (.7, -.7))
    rim = [(s + .19 * c, y + .24 * h, o + .07 * c) for c, h in turn]
    heart = f.p(s - .02, y, o - .08)
    for a, b in zip(rim, rim[1:] + rim[:1]):
        for sign in (1, -1):
            m.face('plain__eef0f0', [f.p(*a), f.p(*b), heart], tuple(k * sign for k in f.f.out))
