"""The timber guest house at the back of the yard on Starobulvarna (193652299), its gate, wall and stone paving.

st 126 (2025) and domm_075 (2017) show the west gable with its balcony, the long low slope to the south, the stone piers
with the wicket and the gate, the rubble wall, the paving. A person in the picture gives the scale (about 10 percent).
The board of the owner is left blank. A guess: the length of the house (the map), the sides away from the yard.
"""
import math

from bastion_kit import crossed, fresh
from boulevard_kit import bloom
from market_back_kit import foot_of
from side_kit import pillar, slab
from town_kit import GLASS, IRON, LAMP, Frame

PLANK, OAK, DOOR = 'wood_planks__a87446', 'wood_planks__4d2f20', 'wood_planks__6d3a22'
OCHRE, STONE, FLAG = 'plaster_worn__c39a3e', 'stone_rubble__a49c8c', 'stone_rubble__8f8b80'
ROOF, EDGE, WHITE = 'roof_metal_tile__33363a', 'metal_painted__a9b2ba', 'plaster_worn__eceae4'
GATE, RIB, CAP = 'metal_painted__262a31', 'metal_painted__3a3f48', 'plain__3b3a3c'
NW, SW, DEEP = (-150.99, 235.27), (-155.18, 244.2), 15.6
IVY = 'plain__3b5a2d', 'plain__48692f', 'plain__557636'
LINE = [(-4.9, 4.0), (-1.55, 5.25), (.05, 7.4), (2.45, 4.2), (4.95, 2.8)]     # the roof across the west front
DECK, BEAM, POST = 2.7, 4.95, 1.35
YARD = [(-176.0, 230.6), (-174.6, 228.6), (-158.6, 235.6), (-151.4, 235.6), (-155.0, 244.4), (-156.7, 247.6), (-166.6, 242.0),
        (-172.2, 239.0), (-178.0, 236.6)]


def guest_house(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    f = Frame(NW, SW)
    y = max(grade(*f.at(s, .4)) for s in (-4, 0, 4)) + .06
    foot = foot_of((f,), grade)
    roof_at = lambda s: next(a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]) for a, b in zip(LINE, LINE[1:]) if s <= b[0])
    shell(m, f, foot, y, roof_at)
    front(m, f, foot, y, roof_at)
    cover(m, f, y)
    way_in(m, f, grade)
    paving(m, grade)


def shell(m, f, foot, y, roof_at):
    h = 4.55
    north, south = Frame(f.at(-h, -DEEP), f.at(-h, 0)), Frame(f.at(h, -.02), f.at(h, -DEEP))
    for g, s in ((north, -h), (south, h)):
        low = -g.length / 2
        g.wall(m, OCHRE, low, -low, foot, y + roof_at(s) - .05)
        m.solid(g.a, g.b, .3, foot, y + 2.7)
    for s in (-4, 0, 4) if m.full else ():                  # small windows under the eaves, a guess
        south.block(m, OAK, s - .5, s + .5, y + .95, y + 2.1, -.02, .04)
        south.block(m, GLASS, s - .4, s + .4, y + 1.05, y + 2.0, -.02, .06)
    m.solid(f.at(-h, -1.2), f.at(h, -1.2), .3, foot, y + 5)


def front(m, f, foot, y, roof_at):
    left, right = -4.55, 4.55
    f.wall(m, OCHRE, left, POST, foot, y + DECK, -.9)
    f.wall(m, OCHRE, POST, right, foot, y + DECK, -1.7)
    f.block(m, OCHRE, POST - .1, POST, foot, y + DECK, -1.7, -.9)
    f.block(m, STONE, POST, 3.0, foot, y + .75, -1.7, -1.62)
    f.block(m, OAK, POST + .15, POST + .95, y, y + 2.05, -1.72, -1.64)
    f.block(m, 'stone_plinth__9d988c', left, 3.0, foot, y + .02, -1.7, .15)
    f.block(m, OAK, left, right, y + DECK - .2, y + DECK, -1.3, .04)
    # The balcony: a plank wall with two doors, posts, crossed rails, boxes of flowers.
    f.wall(m, OAK, left, POST, y + DECK, y + BEAM, -1.2)
    f.wall(m, OCHRE, .85, POST, y + DECK, y + BEAM, -1.17)
    for s in (-.48, .4):
        f.block(m, DOOR, s - .4, s + .4, y + DECK, y + DECK + 2.05, -1.22, -1.12)
        for u in (-1, 1):
            f.block(m, 'glass__9aa7a8', s + u * .18 - .13, s + u * .18 + .13, y + DECK + .75, y + DECK + 1.9, -1.2, -1.1)
    spots = (left + .1, -2.75, -1.2, POST - .1)
    for s in spots:
        f.block(m, OAK, s - .08, s + .08, y + DECK, y + min(BEAM, roof_at(s) - .05), -.16, 0)
    f.block(m, OAK, -2.4, POST, y + BEAM - .16, y + BEAM, -.18, .02)
    for a, b in zip(spots, spots[1:]):
        g = Frame(f.at(a), f.at(b))
        crossed(m, g, y + DECK, max(1, round(g.length / 1.3)), g.length / 2, .08, .95, OAK)
        flowers(m, g, y + DECK + .95)
    planks(m, f, [(POST, DECK), (right, DECK), (right, roof_at(right) - .06), (2.45, roof_at(2.45) - .06), (1.89, BEAM),
                  (POST, BEAM)], y)
    planks(m, f, [(-2.35, BEAM), (1.89, BEAM), (.05, 7.33), (-1.55, 5.18)], y)
    arc = [k * math.pi / 6 for k in range(1, 6)]
    board = [(-.42, 5.35), (.5, 5.35), (.5, 6.3), *((.04 + .46 * math.cos(a), 6.3 + .36 * math.sin(a)) for a in arc), (-.42, 6.3)]
    f.shape(m, 'plain__1d2f2c', [(s, y + v) for s, v in board], .1, .08)
    # The porch under the long slope and the lamp on it.
    for s in (POST, 2.8):
        f.block(m, OAK, s - .09, s + .09, y - .3, y + DECK - .1, -.2, -.02)
        m.solid(f.at(s - .1, -.1), f.at(s + .1, -.1), .1, y - .3, y + DECK)
    m.beam(OAK, f.p(2.8, y + 1.75, -.1), f.p(3.5, y + DECK - .1, -.1), .11)
    for s in (-3.4, .3):
        m.beam(IRON, f.p(s, y + 2.15, -.9), f.p(s, y + 2.15, -.62), .035)
        m.box(LAMP, f.at(s, -.6), f.d, .09, .09, y + 1.85, y + 2.1)
    ivy = [(left, 1.0), (-3.9, .6), (-3.3, 1.2), (-2.9, .9), (-2.4, 1.5), (-1.8, 1.9), (-1.4, 2.1), (-1.4, DECK), (left, DECK)]
    f.shape(m, IVY[0], [(s, y + v) for s, v in ivy], -.86)
    under = lambda s: next(a[1] + (b[1] - a[1]) * (s - a[0]) / (b[0] - a[0]) for a, b in zip(ivy, ivy[1:]) if s <= b[0])
    for k in range(150) if m.full else ():                  # leaves in tufts, thinner towards the ragged lower edge
        s, t = left + .1 + (k * .618 % 1) * (-1.55 - left), (k * .755 % 1) ** .8
        low = under(s) - .25
        bloom(m, f.p(s, y + low + (DECK - .1 - low) * t, -.82), .1 + .05 * (k % 3), IVY[k % 3])


def flowers(m, g, y, tints=('plain__a8407c', 'plain__bd5c93', 'plain__d9c3cc', 'plain__93306b')):
    """Petunias along the rail: small tufts of a few colours that hang over green."""
    h = g.length / 2 - .1
    if not m.full:
        g.block(m, IVY[1], -h, h, y - .2, y + .06, -.02, .16)
        g.block(m, tints[0], -h, h, y - .08, y + .1, .14, .2)
        return
    n = max(2, round(g.length / .13))
    for k in range(n):
        s, turn = -h + 2 * h * (k + .5) / n, (k * .618) % 1
        bloom(m, g.p(s, y - .1 - .12 * turn, .06), .13, IVY[k % 3])
        if k % 4:
            bloom(m, g.p(s, y - .16 + .26 * turn, .12 + .05 * (k % 2)), .055 + .03 * turn, tints[k % len(tints)])


def planks(m, f, outline, y):
    """Boards with a batten over every joint."""
    f.shape(m, PLANK, [(s, y + v) for s, v in outline], 0)
    if not m.full:
        return
    a, b = min(p[0] for p in outline), max(p[0] for p in outline)
    edges = list(zip(outline, outline[1:] + outline[:1]))
    for k in range(1, int((b - a) / .26)):
        s = a + .26 * k
        hits = sorted(p[1] + (q[1] - p[1]) * (s - p[0]) / (q[0] - p[0]) for p, q in edges if (p[0] - s) * (q[0] - s) < 0)
        if len(hits) > 1 and hits[-1] - hits[0] > .1:
            f.block(m, OAK, s - .02, s + .02, y + hits[0], y + hits[-1], -.02, .02)


def cover(m, f, y):
    out, back = .45, -DEEP
    for (a, ya), (b, yb) in zip(LINE, LINE[1:]):
        slab(m, ROOF, [f.p(a, y + ya + .05, out), f.p(b, y + yb + .05, out), f.p(b, y + yb + .05, back),
                       f.p(a, y + ya + .05, back)], OAK)
        m.beam(EDGE, f.p(a, y + ya + .02, out + .02), f.p(b, y + yb + .02, out + .02), .06, .2)
    for o in (-2.2, -5.4, -8.6):                            # low sheet dormers on the south slope
        f.block(m, EDGE, 2.2, 3.35, y + 3.9, y + 4.75, o - 1.3, o)
        f.block(m, GLASS, 3.3, 3.38, y + 4.05, y + 4.6, o - 1.15, o - .15)
        f.block(m, ROOF, 1.9, 3.55, y + 4.75, y + 4.84, o - 1.45, o + .15)
    for s, o, high, w in ((1.75, -3.6, 6.75, .4), (-1.5, -5.2, 7.5, .5)):  # whitewashed chimneys with a row of flues
        m.box(WHITE, f.at(s, o), f.d, w, .35, y + 4, y + high)
        m.box(WHITE, f.at(s, o), f.d, w + .07, .42, y + high - .62, y + high - .54)
        for k in range(4) if m.full else ():
            c = s + (k - 1.5) * w * .42
            f.block(m, 'plain__1c1816', c - .05, c + .05, y + high - .4, y + high - .12, o + .3, o + .36)
        m.box(EDGE, f.at(s, o), f.d, w + .13, .48, y + high, y + high + .08)


def way_in(m, f, grade):
    """Two stone piers with a wicket between them, a gate of iron sheets, the rubble wall back to the stand."""
    ground = lambda s: grade(*f.at(s))
    for s, half, tall in ((3.4, .36, 2.35), (5.12, .38, 2.2)):
        pillar(m, *f.at(s), ground(s), tall, f.d, half, STONE, CAP)
        m.solid(f.at(s - half), f.at(s + half), .36, ground(s) - .3, ground(s) + tall)
    leaf(m, f, 3.8, 4.72, ground(4.2) + .05, 1.95, 3)
    leaf(m, f, 5.52, 8.2, ground(7) + .05, 2.2, 9)
    m.solid(f.at(3.8), f.at(8.2), .1, ground(6) - .4, ground(6) + 2.2)
    end, hut = f.at(8.15, .1), (-167.4, 243.7)
    g = Frame(hut, end)
    n = 6 if m.full else 3
    for k in range(n):                                      # the top keeps to the slope of the yard in steps
        a, b = [-g.length / 2 + g.length * (k + u) / n for u in (0, 1)]
        low = min(grade(*g.at(a)), grade(*g.at(b)))
        g.block(m, STONE, a, b, low - .5, low + 2.25 + .07 * (k % 2), -.22, .22)
        g.block(m, 'stone_plinth__8c887e', a, b, low + 2.25 + .07 * (k % 2), low + 2.33 + .07 * (k % 2), -.28, .28)
        m.solid(g.at(a), g.at(b), .25, low - .5, low + 2.3)


def leaf(m, f, a, b, y, tall, cells):
    f.block(m, GATE, a, b, y, y + tall, -.03, .03)
    if not m.full:
        return
    for k in range(cells + 1):
        s = a + (b - a) * k / cells
        m.beam(RIB, f.p(s, y, .05), f.p(s, y + tall, .05), .035)
    for k in range(6):
        m.beam(RIB, f.p(a, y + .04 + (tall - .08) * k / 5, .05), f.p(b, y + .04 + (tall - .08) * k / 5, .05), .035)
    if cells > 4:
        for s in ((a + b) / 2 - .25, (a + b) / 2 + .25):
            f.block(m, IRON, s - .09, s + .09, y + .95, y + 1.13, .04, .09)


def paving(m, grade):
    """Stone flags laid over the ground of the map from the street to the gate."""
    from shapely.geometry import Polygon, box
    step = 1.6 if m.full else 4.0
    yard = Polygon(YARD)
    x0, z0, x1, z1 = yard.bounds
    for i in range(int((x1 - x0) / step) + 1):
        for j in range(int((z1 - z0) / step) + 1):
            part = yard.intersection(box(x0 + i * step, z0 + j * step, x0 + (i + 1) * step, z0 + (j + 1) * step))
            if part.area > .01:
                pts = [(x, grade(x, z) + .07, z) for x, z in part.convex_hull.exterior.coords[:-1]]
                for k in range(1, len(pts) - 1):
                    m.face(FLAG, [pts[0], pts[k], pts[k + 1]], (0, 1, 0))
