"""The porch of Hunska street 9 and the paved footway before the house."""
import math

from hunska_9_parts import IRON, PLINTH, TERRA, WHITE, YELLOW
from shevchenka_17_kit import floor
from sight_kit import lathe, shade

DOOR = (14.1, 15.38)                                        # the opening between the piers
PLACES, R = (13.62, 15.86), .27                             # the two columns and their radius
MARBLE, FLECK, WOOD = 'plaster_worn__cb9c8e', 'plaster_worn__b57d70', 'wood_planks__33211b'
PAVING, BAND = 'floor_cobble_setts__99908a', 'floor_cobble_setts__93716a'
KERB, LAMP = 'stone_plinth__cfccc4', 'plain__efe9d2'


def porch(m, f, wall):
    """Two slim columns before short piers, two stepped beams under a thin slab, pedestals with pyramid lids, lanterns."""
    centre = -.34
    for c in PLACES:
        inner = 1 if c < 14.5 else -1
        a, b = sorted((c + inner * .39, c - inner * .35))
        f.block(m, PLINTH, a, b, -1.4, -.1, wall - .05, -.04)
        f.block(m, TERRA, a, b, -.1, .05, wall - .05, -.04)
        a, b = sorted((c + inner * .36, c - inner * .3))
        f.block(m, TERRA, a, b, .05, 2.47, wall - .05, centre - .06)
        reveal = c + inner * .5
        f.block(m, YELLOW, *sorted((reveal, c + inner * .34)), -.39, 2.44, wall - .14, wall + .03)
        f.block(m, YELLOW, *sorted((c + inner * .38, c + inner * .3)), .02, 2.44, wall, centre - .04)
        lathe(m, MARBLE, f.at(c, centre), f.y, [(R, .05), (R, 1.0), (R - .015, 2.4)], 20)
        lathe(m, WHITE, f.at(c, centre), f.y, [(R, 2.38), (R + .03, 2.42), (R + .03, 2.47)], 20)
        if m.full:
            flecks(m, f, c, centre)
        pedestal(m, f, c, -.27)
        m.round_solid(f.at(c, centre), .3, f.y - 1.2, f.y + 2.5)
    s0, s1 = PLACES[0] - .27, PLACES[1] + .27
    f.block(m, WHITE, s0, s1, 2.46, 2.71, wall - .05, -.04)
    f.block(m, WHITE, s0 - .08, s1 + .08, 2.71, 2.95, wall - .05, .04)
    f.block(m, WHITE, s0 - .35, s1 + .33, 2.95, 3.04, wall - .05, .3)
    f.block(m, shade(PLINTH, .9), DOOR[0] - .1, DOOR[1] + .1, -1.4, -.37, wall - .2, -.08)
    if m.full:
        door(m, f, wall - .16)
        for s in PLACES:
            lantern(m, f, s, -.04)


def door(m, f, o):
    """guess: two leaves with panels under a light."""
    a, b, c = DOOR[0], DOOR[1], sum(DOOR) / 2
    for s0, s1, y0, y1 in ((a, a + .07, -.37, 2.2), (b - .07, b, -.37, 2.2), (c - .04, c + .04, -.37, 1.72),
                           (a, b, 1.72, 1.82), (a, b, 2.12, 2.2)):
        f.block(m, shade(WOOD, 1.35), s0, s1, y0, y1, o, o + .06)
    f.block(m, 'glass__2c343a', a + .07, b - .07, 1.82, 2.12, o, o + .025)
    for k in (-1, 1):
        for y0, y1 in ((-.2, .4), (.55, 1.6)):
            f.block(m, shade(WOOD, 1.6), *sorted((c + k * .13, c + k * .5)), y0, y1, o, o + .035)
        f.block(m, IRON, *sorted((c + k * .06, c + k * .09)), .5, .8, o + .05, o + .1)


def flecks(m, f, c, o):
    """The marbling of a column: small darker spots painted on the plaster."""
    for k in range(110):
        a, y = 6.283 * (k * k * .3719 % 1) + c, .16 + 2.14 * (k * .618 % 1)
        r = R + .009 - (0 if y < 1 else .015 * (y - 1) / 1.4)
        size, high = .13 + .1 * (k * .382 % 1), .03 + .05 * (k * .71 % 1)
        q = lambda t, h: f.p(c + r * math.cos(a + t), y + h, o + r * math.sin(a + t))
        n = [f.f.d[i] * math.cos(a) + f.f.n[i] * math.sin(a) for i in (0, 1)]
        m.face(FLECK, [q(-size, 0), q(0, -high), q(size, high * .4), q(size * .2, high)], (n[0], 0, n[1]))


def pedestal(m, f, s, o):
    """A square post on the slab with a stepped head and a flat pyramid."""
    b = lambda half, y0, y1: f.block(m, WHITE, s - half, s + half, y0, y1, o - half, o + half)
    b(.2, 3.04, 3.5)
    if m.full:
        b(.235, 3.04, 3.1)
        b(.235, 3.44, 3.5)
    b(.26, 3.5, 3.65)
    top = f.p(s, 3.79, o)
    ring = [f.p(s + a * .26, 3.65, o + c * .26) for a, c in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    for p, q in zip(ring, ring[1:] + ring[:1]):
        m.face(WHITE, [p, q, top], (p[0] + q[0] - 2 * top[0], .8, p[2] + q[2] - 2 * top[2]))


def lantern(m, f, s, o):
    """A black lantern hanging from a scroll on the beam."""
    f.block(m, IRON, s - .035, s + .035, 2.48, 2.66, o, o + .03)
    hook = [(o + .03, 2.52), (o + .06, 2.6), (o + .12, 2.62), (o + .17, 2.56), (o + .17, 2.42)]
    for (o0, y0), (o1, y1) in zip(hook, hook[1:]):
        m.beam(IRON, f.p(s, y0, o0), f.p(s, y1, o1), .025)
    c = f.at(s, o + .17)
    lathe(m, IRON, c, f.y, [(.125, 2.32), (.09, 2.38), (.02, 2.45)], 6)
    lathe(m, LAMP, c, f.y, [(.06, 2.08), (.105, 2.32)], 6)
    lathe(m, IRON, c, f.y, [(.01, 2.01), (.05, 2.04), (.07, 2.085)], 6)


def pavement(m, f, grade):
    """Grey setts with reddish bands from the wall to a white kerb (both photographs)."""
    end = f.length
    strips = ((6.46, 12.24, -.72), (12.24, 13.25, -.53), (13.25, 16.23, -.07),
              (16.23, 16.8, -.53), (16.8, end - 6.46, -.72))
    for s0, s1, near in strips:
        floor(m, f, grade, PAVING, s0, s1, near, .13, .05, 1.0 if m.full else 2.5)
    for near, far, mat in ((.13, 2.4, PAVING), (2.4, 3.1, BAND), (3.1, 5.5, PAVING), (5.5, 6.3, BAND)):
        floor(m, f, grade, mat, -.6, end + .4, near, far, .05, 1.0 if m.full else 2.5)
    count = 15 if m.full else 5
    points = [(-.6 + (end + 1) * k / count) for k in range(count + 1)]
    rows = [(f.at(s, 6.38), grade(*f.at(s, 6.38))) for s in points]
    for (a, y0), (b, y1) in zip(rows, rows[1:]):
        m.beam(KERB, (a[0], y0 - .06, a[1]), (b[0], y1 - .06, b[1]), .16, .3)
