"""Parts of the brick house at Suvorova street 69: rusticated strips, window surrounds, cornice, attic, chimney, fence.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside, heights over the zero of the house.
All sizes come from a camera fitted to photograph a-suv-69/00 (2016); see suvorova_69.py.
"""
from lesi_38_parts import Wall  # noqa: F401
from lesi_52_parts import plane, quad, slat
from sight_kit import UP, Hole, lathe, shade

BRICK = 'brick_old__b07053'
RAISED, TOOTH, BLIND = shade(BRICK, 1.04), shade(BRICK, .95), shade(BRICK, .9)
SHADOW = shade(BRICK, .74)                                 # the joints that lie back
STONE, PLASTER, LEDGE = 'stone_rubble__8f897b', 'plaster_worn__8a877d', 'stone_plinth__8d897d'
GLASS, OAK, DARK = 'glass__2f3a3c', 'wood_planks__a86f35', 'wood_planks__5d4030'
BROWN, PALE, YELLOW = 'wood_planks__8a5a34', 'metal_painted__c9cbc4', 'metal_painted__c49a45'
ROOF, TIN, RUST, ZINC = 'roof_tin__c9c4b6', 'roof_tin__b9bdba', 'roof_tin__a5796a', 'metal_painted__6b6f70'
CONCRETE, ROUGH = 'plaster_worn__aaa69d', 'plaster_worn__908e87'
GREEN, BLUE = 'metal_painted__4f7058', 'metal_painted__4d7f93'
FOOT, BASE = -3.4, 1.36                                     # how deep the walls go; top of the plinth
SILL, HEAD, HALF = 2.1, 4.23, .49                           # windows, half their width
FRIEZE, OUT = 5.0, .06                                      # foot of the frieze, how far strips stand out
EAVE, OVER = 5.97, .47                                      # the edge of the roof, which is the lip of the gutter
PERIOD, JOINT = .385, .08                                   # four courses of brick stand out, one lies back
CORNICE = ((RAISED, [(0, 5.0), (.06, 5.0), (.06, 5.36)]),
           (TOOTH, [(.06, 5.36), (.13, 5.36), (.13, 5.43), (.17, 5.44), (.17, 5.5), (.13, 5.5), (.13, 5.64)]),
           (shade(BRICK, .8), [(.13, 5.64), (.22, 5.65), (.22, 5.76), (.31, 5.77)]),
           (RAISED, [(.31, 5.77), (.31, 5.87), (.35, 5.87)]),
           (TIN, [(.35, 5.87), (.45, 5.88), (OVER, EAVE)]))


def cornice(m, f, breaks=()):
    """Frieze, two rows of brick teeth, a band and the gutter. `breaks`: stretches without teeth."""
    full, m.full = m.full, True                             # the profile stays whole for the distance too
    for mat, profile in CORNICE:
        f.moulding(m, mat, profile, 0, f.length, (1, 1))
    m.full = full
    if not full:
        return
    count = round(f.length / .26)
    step = f.length / count
    for k in range(count):
        s = step * (k + .5)
        if not any(a < s < b for a, b in breaks):
            f.block(m, TOOTH, s - step / 4, s + step / 4, 5.27, 5.365, .055, .128)
            f.block(m, TOOTH, s - step / 4, s + step / 4, 5.55, 5.645, .125, .19)


def strip(m, f, s0, s1, ends=(0, 0), top=4.64):
    """A strip of brick blocks with sunk joints; an end with 1 runs round a corner of the house."""
    if not m.full:
        f.moulding(m, RAISED, [(0, BASE), (OUT, BASE), (OUT, FRIEZE)], s0, s1, ends)
        for k in range(8):
            y = top - PERIOD * k
            quad(m, f, SHADOW, s0 + .05, s1 - .05, y - JOINT, y, OUT + .03)
        return
    a, b = (s0 if ends[0] else s0 + .05), (s1 if ends[1] else s1 - .05)
    box = lambda u, v, low, high, o, turn: f.moulding(m, RAISED, [(0, low), (o, low), (o, high), (0, high)], u, v, turn)
    box(s0, s1, top, FRIEZE - .002, OUT, ends)
    y = top - JOINT
    while y > BASE + .1:
        low = max(BASE + .005, y - PERIOD + JOINT)
        box(a, b, low, y, OUT, ends)
        quad(m, f, SHADOW, a, b, y, y + JOINT, .012)
        y -= PERIOD
    for u, v, turned in ((s0, s0 + .05, ends[0]), (s1 - .05, s1, ends[1])):
        if not turned:
            box(u, v, BASE + .005, top, OUT - .004, (0, 0))


def lintel(m, f, c):
    """A flat arch of standing bricks with a curved back and a joint in its middle."""
    y0, y1 = HEAD + .004, 4.48
    back = [(c + .62 - .124 * k, y1 + .13 * (1 - ((k - 5) / 5) ** 2)) for k in range(11)]
    f.shape(m, RAISED, [(c - .56, y0), (c + .56, y0), *back], OUT + .035, .04)
    if m.full:
        for k in range(-4, 5):
            s, lean = c + k * .115, k * .013
            f.shape(m, shade(BRICK, .7), [(s - .006, y0 + .02), (s + .006, y0 + .02), (s + lean + .006, y1 + .07),
                                          (s + lean - .006, y1 + .07)], OUT + .042)


def surround(m, f, c, low=BASE + .005):
    """The raised brick frame round a window and its lintel."""
    if not m.full:
        for a, b, y0, y1 in ((c - .69, c - HALF, low, 4.66), (c + HALF, c + .69, low, 4.66),
                             (c - HALF, c + HALF, HEAD, 4.66)):
            quad(m, f, RAISED, a, b, y0, y1, OUT)
        return
    for a, b in ((c - .69, c - HALF - .004), (c + HALF + .004, c + .69)):
        f.block(m, RAISED, a, b, low, HEAD, 0, OUT)
    f.block(m, RAISED, c - .69, c + .69, HEAD + .002, 4.66, 0, OUT)
    lintel(m, f, c)


def window(m, f, c, frame=DARK, y0=SILL, y1=HEAD, half=HALF, deep=.27):
    """A tall sunk window: a big light over the crossbar, two leaves with small vents below it."""
    if not m.full:
        quad(m, f, GLASS, c - half, c + half, y0, y1, .04)
        return None
    s0, s1, rail, back = c - half, c + half, y0 + (y1 - y0) * .72, -deep + .012
    bar = lambda a, b, u, v, near: slat(m, f, frame, a, b, u, v, back, near - deep)
    for a, b, u, v in ((s0, s0 + .06, y0, y1), (s1 - .06, s1, y0, y1), (s0 + .06, s1 - .06, y0, y0 + .09),
                       (s0 + .06, s1 - .06, y1 - .06, y1)):
        bar(a, b, u, v, .09)
    bar(s0 + .06, s1 - .06, rail - .05, rail + .05, .11)
    bar(c - .05, c + .05, y0 + .09, rail - .05, .1)
    for a, b in ((s0 + .06, c - .05), (c + .05, s1 - .06)):
        bar(a, b, rail - .4, rail - .35, .07)
    f.block(m, ZINC, s0 - .04, s1 + .04, y0 - .035, y0 + .012, -.06, OUT + .06)
    return Hole(c, f.y + y0, s1 - s0, y1 - y0, back=GLASS, deep=deep)


def blind(m, f, c):
    """A window of the south side: a shallow niche of brick."""
    if not m.full:
        quad(m, f, BLIND, c - HALF, c + HALF, SILL, HEAD, .04)
        return None
    return Hole(c, f.y + SILL, 2 * HALF, HEAD - SILL, back=BLIND, deep=.13)


def plinth(m, f, low, mat=PLASTER, holes=()):
    """The foot of the house under a ledge of stone."""
    s0, s1 = -.08, f.length + .08
    plane(m, f, mat, s0, s1, low, BASE - .06, .08, holes if m.full else ())
    f.moulding(m, LEDGE, [(.08, BASE - .06), (.13, BASE - .06), (.13, BASE), (0, BASE + .03)], 0, f.length, (1, 1))


def pipe(m, f, s, low, eave=.45):
    """A zinc downpipe: a funnel at the gutter, a knee back to the wall."""
    if not m.full:
        return
    f.block(m, ZINC, s - .13, s + .13, 5.74, 5.94, eave - .02, eave + .2)
    f.tube(m, ZINC, [(s, 5.8, eave + .09), (s, 5.62, eave + .09), (s, 5.05, .17), (s, low + .1, .17)], .12)
    for k in range(4):
        y = 4.7 - k * (4.5 - low) / 4
        f.block(m, ZINC, s - .085, s + .085, y, y + .04, .0, .245)


def attic(m, f, at):
    """The broken attic over the two windows next to the corner. `at(s)`: metres off the corner to those of the wall."""
    top = [(.3, 7.2), (.5, 7.42), (.75, 7.52), (1.0, 7.53), (1.35, 7.45), (1.7, 7.51), (1.9, 7.72),
           (2.15, 7.93), (2.45, 8.0), (2.7, 7.93), (2.9, 7.68), (3.02, 7.42), (3.4, 7.28), (4.3, 7.08)]
    ring = [(.3, 5.9), *top, (4.3, 6.94), (4.6, 6.94), (4.6, 5.9)]
    near, thick = .12, .5
    f.shape(m, BRICK, [(at(s), y) for s, y in ring], near, thick)
    caps = [(top[0][0] - .07, top[0][1] - .06), *top, (top[-1][0] + .1, top[-1][1] - .07)]
    for (s0, y0), (s1, y1) in zip(caps, caps[1:]):          # rusty tin bent over the curved top
        f.shape(m, RUST, [(at(s0), y0 + .004), (at(s1), y1 + .004), (at(s1), y1 + .045), (at(s0), y0 + .045)],
                near + .11, thick + .22)

    def raised(a, b, y0, y1, o, mat=RAISED):
        f.block(m, mat, min(at(a), at(b)), max(at(a), at(b)), y0, y1, near - .02, near + o)

    for a, b, high in ((1.13, 1.7, 7.2), (2.96, 3.4, 7.13)):
        raised(a, b, 5.95, high, .1)
        if m.full:
            raised(a + .19, b - .19, 6.05, high - .1, .13, shade(BRICK, .8))
    if not m.full:
        return
    for a, b, y in ((.27, 1.1, 7.09), (1.74, 2.93, 7.42), (3.43, 4.27, 6.95)):
        raised(a, b, y, y + .08, .07)
        raised(a, b, y + .078, y + .15, .1, TOOTH)
        for k in range(round((b - a) / .2)):
            raised(a + .05 + .2 * k, a + .14 + .2 * k, y - .16, y, .045, TOOTH)
    for y in (7.0, 7.08):                                   # the courses under the cap at the end by the corner
        f.block(m, TOOTH, min(at(.3), at(.25)), max(at(.3), at(.25)), y, y + .06, near - thick + .02, near - .01)


def chimney(m, c, along, y, top, a=.27, b=.52):
    """A chimney of concrete posts with rough sunk fields and a bevelled cap; `a`, `b`: half sizes along and across."""
    across = (-along[1], along[0])
    at = lambda u, v: (c[0] + along[0] * u + across[0] * v, c[1] + along[1] * u + across[1] * v)
    m.box(ROUGH, c, along, a - .07, b - .07, y, top - .1)
    for u in (.08 - a, a - .08):
        for v in (.1 - b, b - .1):
            m.box(CONCRETE, at(u, v), along, .08, .1, y, top - .12)
    a, b = a + .02, b + .02
    m.box(CONCRETE, c, along, a, b, top - .25, top - .1, bottom=True)
    low, high = ([at(u * (a - r), v * (b - r)) for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for r in (0, .1))
    for k in range(4):
        p, q = low[k], low[(k + 1) % 4]
        middle = ((p[0] + q[0]) / 2 - c[0], 1, (p[1] + q[1]) / 2 - c[1])
        far, near = high[(k + 1) % 4], high[k]
        m.face(CONCRETE, [(p[0], top - .1, p[1]), (q[0], top - .1, q[1]),
                          (far[0], top, far[1]), (near[0], top, near[1])], middle)
    m.lid(shade(CONCRETE, .5), high, top)


def fence(m, grade, a, b):
    """Green sheets with rhombs between blue posts on a low wall of rubble, stepping with the street."""
    whole = Wall(a, b, 0)
    count = max(1, round(whole.length / 2))
    for k in range(count):
        f = Wall(whole.at(whole.length * k / count), whole.at(whole.length * (k + 1) / count), 0)
        ground = [grade(*f.at(s)) for s in (0, f.length)]
        y = max(ground) + .35
        f.block(m, STONE, 0, f.length, min(ground) - .7, y, -.17, .17)
        f.block(m, GREEN, .03, f.length - .03, y + .08, y + 1.0, -.015, .015)
        f.block(m, GREEN, 0, f.length, y + 1.0, y + 1.05, -.025, .025)
        for s in (0, f.length) if k == count - 1 else (0,):
            f.block(m, BLUE, s - .04, s + .04, y - .03, y + 1.12, -.05, .05)
        if m.full:
            c, r = f.length / 2, .34
            for sign in (-1, 1):
                ends = [(c - r, y + .54), (c, y + .54 + r), (c + r, y + .54), (c, y + .54 - r), (c - r, y + .54)]
                for p, q in zip(ends, ends[1:]):
                    m.beam(BLUE, f.p(*p, .025 * sign), f.p(*q, .025 * sign), .025)
        f.solid(m, 0, f.length, min(ground) - .5, y + 1.1, 0, .26)


def leaf(m, grade, hinge, end, side):
    """An open leaf of the gate: a green frame, lower at its free end, yellow bars below its rail and pale ones above.
    `side`: 1 or -1, where its solid lies, away from the opening."""
    f = Wall(hinge, end, max(grade(*hinge), grade(*end)))
    long, rail = f.length, 1.0
    top = lambda s: 1.85 - .45 * s
    f.block(m, GREEN, -.06, .06, -.8, 1.5, -.06, .06)       # the post, a ball on it
    if m.full:
        lathe(m, PALE, hinge, f.y + 1.5, [(.02, 0), (.055, .05), (.02, .1)], 6)
    for s in (.12, long):
        m.beam(GREEN, f.p(s, .08, 0), f.p(s, top(s), 0), .055)
    for a, b in ((.12, .12), (rail, rail), (top(.12), top(long))):
        m.beam(GREEN, f.p(.12, a, 0), f.p(long, b, 0), .05)
    count = 8 if m.full else 4
    for k in range(count):
        s = .12 + (long - .12) * (k + .6) / (count + .2)
        m.beam(YELLOW, f.p(s, .13, 0), f.p(s, rail, 0), .045)
        m.beam(PALE, f.p(s, rail, 0), f.p(s, top(s), 0), .018)
    f.solid(m, 0, long, -.5, 1.8, .2 * side, .26)


def slope(m, mat, pts, out):
    """A face of the roof that looks up and `out`, a direction (x, z)."""
    m.face(mat, pts, (out[0], UP[1], out[1]))
