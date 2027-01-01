"""The house at Trynitarska street 6 on the slope over the river Smotrych. State of September 2017.

The only photograph (a-trin-6/00) is titled with this address, but it does not show the outline 274565337 that carries
the number in the map: there the long sides run along the slope and the ground at the gable is almost level. A camera
fitted to 16 points of the photograph agrees best with the outline 274565339, two houses lower: a gable 14.4 m wide to
the north-west, 9.6 m deep, the ground falling 4.5 m along that gable, the yellow house 8-A close on the left and the
photographer on the site 274565337. So 274565337 is only the key of this model (Sight.way) and keeps its simple shape;
`replaces` names the house of the photograph.

From the photograph, in metres over the terrace: eaves of the slate 3.65 on the street and 3.9 on the river, ridge 7.1
at 6.6 m from the left corner; a stump of masonry on the gable at 3.7 to 5 m; one small window at 6.4 m; a terrace 1.5
m deep with an iron rail of 1 m and struts; a slate roof on iron over it; the cellar plastered on the left, rubble on
the right; a white flaking corner; on the street side a window 2.9 m from the corner, then a door under a small roof,
a larger one half a metre higher beyond it; a dormer 0.8 m wide with red boards under a long thin sheet, slate on
battens over the end of the terrace, a chimney, flues, a thin mast; concrete stairs in flights along the gable.
guess: the river side and the south-east gable, the inner end of the street side, the size of the board porch. The
cellar door is 2.5 m farther right than seen and the flights follow the ground of the map. Left out: a board and
clothes on the terrace, building rubble, wires, the lawn and the shed below.
Outlines © OpenStreetMap contributors, ODbL.
"""
from dovha_17_parts import ivy
from lesi_38_parts import Wall
from sight_kit import Sight, flight, keep_clear, leaves, shade, sprout, walls
from trynitarska_6_parts import (CONCRETE, CREAM, GLASS, IRON, SLATE, WHITE, flaked, flue, rail, slate, window)

KEY, HOUSE = 274565337, 274565339
ZERO, FOOT = 30.7, -6.3                                     # map height of the terrace, the foot of all walls
LOW = 3.2                                                   # the gables start here
PEAK, EAVES, RISE, FALL = 6.58, 3.86, .475, .39                          # the ridge from the street corner, both slopes
GREY, TAN = 'plaster_worn__a59b90', 'plaster_worn__b59d7e'
CEMENT, MORTAR, RUBBLE = 'plaster_worn__908b84', 'plaster_worn__b9b09f', 'stone_rubble__a09889'
DARK = 'roof_slate__62636a', 'roof_slate__5a5b61'           # the slate over the terrace
RED, BOARDS, LEAF = 'wood_planks__6e2f28', 'wood_planks__5b3026', 'wood_planks__8c4a2b'
SPLIT, EDGE, END = 6.2, 1.65, 13.6                          # cellar: plaster and rubble meet; depth, end of the terrace
SILL = -1.89                                                # the landing before the cellar door


def height(s):
    """The slate at `s` metres from the street corner along the gable."""
    return EAVES + RISE * s if s < PEAK else EAVES + RISE * PEAK - FALL * (s - PEAK)


class House:
    """The four walls: `gable` to the north-west, `street`, `back` to the south-east, `river`."""

    def __init__(self):
        ring = walls(HOUSE)
        k = max(range(4), key=lambda j: -ring[j][1])        # the northern corner
        n, w, s, e = (ring[(k + j) % 4] for j in range(4))
        self.gable, self.river, self.back, self.street = (Wall(*q, ZERO) for q in ((n, w), (w, s), (s, e), (e, n)))
        self.wide, self.deep = self.gable.length, self.street.length


def gable_top(m, f, wide, lift, mirrored=False):
    """The masonry over the eaves, `lift` higher than the slate, with a coping of pale mortar."""
    at = (lambda s: f.length - s * f.length / wide) if mirrored else (lambda s: s)
    line = [(at(s), height(s) + lift) for s in (.05, PEAK, wide - .05)]
    f.shape(m, GREY, [(line[0][0], LOW), (line[2][0], LOW), *reversed(line)], 0, .3)
    for (a, y0), (b, y1) in zip(line, line[1:]):
        f.shape(m, MORTAR, [(a, y0), (b, y1), (b, y1 + .025), (a, y0 + .025)], .025, .35)


def gable(m, h):
    """The side of the photograph: one small window, the painted corner, the cellar under the terrace."""
    f, wide = h.gable, h.wide
    hole = window(m, f, 6.4, 1.35, 2.5, .47, trim=None, bars=False)
    f.panel(m, GREY, 0, wide, -.1, LOW, [hole])
    gable_top(m, f, wide, .12)
    f.block(m, GREY, 3.7, 4.96, 5.6, 6.7, -.34, .035)
    f.block(m, MORTAR, 3.68, 4.98, 6.7, 6.74, -.36, .055)
    door = f.hole(4.4, 5.3, SILL + .02, -.22, GLASS, .3)
    f.panel(m, CEMENT, 0, SPLIT, FOOT, -.1, [door])
    f.panel(m, RUBBLE, SPLIT, wide, FOOT, -.1)
    f.block(m, WHITE, -.05, .42, -.75, 3.36, -.1, .05)
    f.block(m, 'brick_old__9a5a42', -.03, .4, 3.36, 3.7, -.1, .03)
    flaked(m, f, -.04, .42, -.7, 3.1, .062, GREY, 70, 3)
    f.block(m, shade(GREY, 1.06), 13.3, wide + .05, -.1, 3.5, -.1, .05)
    f.moulding(m, CREAM, [(.05, 3.5), (.14, 3.56), (.14, 3.66), (.26, 3.76), (.26, 3.84), (0, 3.88)], 13.3, wide,
               (0, 1))
    if m.full:
        for a, b in ((4.4, 4.47), (4.82, 4.88), (5.23, 5.3)):
            f.block(m, WHITE, a, b, SILL + .02, -.22, -.285, -.22)
        f.shape(m, shade(GREY, .6), [(6.95, 4.9), (7.0, 4.9), (7.42, 6.6), (7.38, 6.6)], .012)


def terrace(m, h):
    """The concrete slab with its rail and struts, the slate on iron over it, a loose sheet at the end."""
    f, end = h.gable, END
    f.block(m, CONCRETE, 1.0, end, -.17, 0, -.05, EDGE)
    f.block(m, CONCRETE, .62, 1.0, -.6, -.14, .06, EDGE - .1)
    out = EDGE - .07
    rail(m, f, 1.4, end - .05, out)
    f.tube(m, IRON, [(end - .05, 1.0, .05), (end - .05, 1.0, out)], .05)
    m.solid(f.at(1.3, out), f.at(end, out), .05, ZERO - .2, ZERO + 1.0)
    m.solid(f.at(end, 0), f.at(end, out), .05, ZERO - .2, ZERO + 1.0)
    f.tube(m, IRON, [(5.45, -1.58, .05), (end - .2, -1.58, .05)], .05)
    for k in range(9 if m.full else 0):                      # none before the cellar door
        s = 5.55 + .96 * k
        f.tube(m, IRON, [(s, -1.58, .02), (s - .2, -.16, EDGE - .12)], .04)
    m.deck(.72, (*f.at(.3, .8), ZERO - .3), (*f.at(1.0, .8), ZERO), (*f.at(end - .1, .8), ZERO))
    high = lambda s: 4.4 + .0505 * (s - 1.1)
    slate(m, f.p(1.1, high(1.1), .03), f.p(11.0, high(11), .03), f.p(1.25, 3.72, 1.38), DARK)
    for a, b, o, y0, y1 in ((1.5, 11.6, 1.15, high(1.5) - .65, high(11.6) - .65), (10.6, 12.9, 1.0, 4.29, 4.63),
                            (10.6, 12.9, .62, 4.5, 4.76), (10.6, 12.9, .12, 4.77, 4.93)):
        f.tube(m, IRON, [(a, y0, o), (b, y1, o)], .07)
    f.tube(m, IRON, [(10.9, -.05, out), (10.9, high(10.9) - .66, 1.2)], .09)
    for s in (1.5, 4.6, 7.8, 10.9) if m.full else ():
        f.tube(m, IRON, [(s, high(s) - .12, 0), (s, high(s) - .76, 1.3)], .06)
    slate(m, f.p(11.9, 5.03, .04), f.p(12.95, 5.08, .04), f.p(11.9, 4.42, 1.75), SLATE[2:])


def street(m, h):
    """The street side: `u` counts from the corner of the photograph."""
    f = h.street
    at = lambda u: f.length - u
    holes = [window(m, f, at(2.92), .72, 2.5, .58), f.hole(at(5.85), at(4.95), -.05, 2.05, LEAF, .18)]
    f.panel(m, TAN, 0, f.length, FOOT, EAVES - .04, holes)
    f.block(m, CREAM, at(.24), at(-.03), -.6, 3.1, -.1, .035)
    f.moulding(m, CREAM, [(0, 3.0), (.06, 3.04), (.06, 3.14), (.16, 3.22), (.16, 3.3), (.28, 3.38), (0, 3.42)],
               at(4.6), at(-.05))
    for a, b, y0, y1 in ((4.85, 4.97, -.05, 2.03), (5.83, 5.95, -.05, 2.03), (4.85, 5.95, 2.03, 2.15)):
        f.block(m, CREAM, at(b), at(a), y0, y1, -.05, .06)
    if m.full:
        for y0, y1 in ((.1, .85), (1.0, 1.9)):
            f.block(m, shade(LEAF, .8), at(5.72), at(5.08), y0, y1, -.17, -.155)
        f.block(m, IRON, at(5.76), at(5.72), .95, 1.1, -.17, -.1)
    f.block(m, CONCRETE, at(6.2), at(4.7), -1.0, -.1, -.05, .95)
    m.deck(.75, (*f.at(at(5.45), 0), ZERO - .1), (*f.at(at(5.45), .95), ZERO - .1))
    porch(m, f, at)


def porch(m, f, at):
    """The board shed beside the door under a roof that goes on from the eaves, a smaller roof half a metre lower."""
    a, b, out, top = at(8.7), at(6.25), 1.25, lambda o: 3.6 - .45 * o
    line = Wall(f.at(a, out), f.at(b, out), ZERO)
    line.panel(m, BOARDS, 0, line.length, -1.0, top(out))
    for near, far in ((f.at(a), f.at(a, out)), (f.at(b, out), f.at(b))):
        side = Wall(near, far, ZERO)
        left, right = (0, out) if near == f.at(a) else (out, 0)
        side.shape(m, BOARDS, [(0, -1.0), (out, -1.0), (out, top(right)), (0, top(left))], 0)
        m.solid(near, far, .12, ZERO - 1, ZERO + 3)
        if m.full:
            side.block(m, CREAM, *((.02, .3) if left else (.95, 1.23)), -.1, 2.2, -.02, .02)
    m.solid(f.at(a, out - .3), f.at(b, out - .3), .3, ZERO - 1, ZERO + 3)
    for k in range(9 if m.full else 0):
        s = .25 + (line.length - .5) * k / 8
        line.block(m, shade(BOARDS, .75), s - .02, s + .02, -.5, top(out) - .05, -.01, .02)
    slate(m, f.p(at(9.5), top(.05) + .04, .05), f.p(at(6.1), top(.05) + .04, .05), f.p(at(9.5), top(1.5) + .04, 1.5))
    slate(m, f.p(at(6.22), 3.24, .04), f.p(at(4.85), 3.2, .04), f.p(at(6.22), 2.86, .75))
    for u in (4.9, 6.1) if m.full else ():
        f.tube(m, 'wood_raw__6b5a48', [(at(u), 3.12, 0), (at(u), 2.78, .68)], .07)


def river(m, h):
    """guess: three windows of the same kind over the rubble of the cellar."""
    f = h.river
    holes = [window(m, f, s, .75, 2.5, .55) for s in (1.7, 4.8, 7.9)]
    f.panel(m, GREY, 0, f.length, -.1, 3.89, holes)
    low = [window(m, f, s, -2.3, -1.5, .4, trim=None, bars=False) for s in (2.6, 6.9)]
    f.panel(m, RUBBLE, 0, f.length, FOOT, -.1, low)
    f.moulding(m, CREAM, [(0, 3.5), (.05, 3.54), (.14, 3.66), (.26, 3.76), (.26, 3.84), (0, 3.87)], 0, f.length,
               (1, 0))
    f.block(m, CONCRETE, -.04, f.length + .04, -.16, -.04, -.1, .06)


def back(m, h):
    """guess: the plain south-east gable."""
    f = h.back
    holes = [window(m, f, s, .75, 2.4, .5) for s in (4.2, 9.6)]
    f.panel(m, GREY, 0, f.length, -.1, LOW, holes)
    f.panel(m, RUBBLE, 0, f.length, FOOT, -.1)
    gable_top(m, f, h.wide, .42, True)


def roof(m, h):
    """Two slopes of old slate between the gables, the low dormer, the chimney, flues and the mast."""
    f, deep = h.gable, h.deep - .29
    for low in (-.45, h.wide + .35):
        slate(m, f.p(PEAK, height(PEAK), -.29), f.p(PEAK, height(PEAK), -deep), f.p(low, height(low), -.29))
    f.block(m, SLATE[1], PEAK - .13, PEAK + .13, height(PEAK) - .06, height(PEAK) + .05, -deep, -.29)
    for a, b, sign in ((-.45, -.02, 1), (h.wide + .35, h.wide + .02, -1)):
        for u0, u1 in ((-.02, .29), (deep, h.deep + .02)):  # the eaves before the ends of the gables, on wood
            slate(m, f.p(b, height(b), -u0), f.p(b, height(b), -u1), f.p(a, height(a), -u0))
            u = .05 if u0 < 1 else h.deep - .05
            f.tube(m, 'wood_raw__6b5a48', [(a + .03 * sign, height(a) - .09, -u), (b, height(b) - .09, -u)], .07)
    dormer(m, f)
    f.block(m, shade(GREY, .95), 3.2, 3.75, 4.9, 6.78, -9.1, -8.6)
    f.block(m, CEMENT, 3.15, 3.8, 6.78, 6.84, -9.15, -8.55)
    flue(m, f.at(3.55, -8.85), ZERO + 7.0, .35, .16)
    for s, u, high in ((4.85, 9.0, .85), (7.0, 8.2, 1.1), (6.9, 6.1, .65)):
        flue(m, f.at(s, -u), ZERO + height(s), high)
    f.tube(m, IRON, [(6.14, height(6.14) - .2, -9.0), (4.74, 14.05, -9.0)], .045 if m.full else .07)


def dormer(m, f):
    """A narrow front of red boards; its long thin sheet runs up until it meets the slope and lies on it."""
    s0, s1, s2, u0, u1 = 1.27, 4.7, 6.0, 3.5, 4.25
    high = lambda s: height(s1) + .06 - .225 * (s1 - s)
    tip = s1 - .1
    cheek = [(s0, height(s0) - .1), (tip, height(tip) - .1), (tip, high(tip) - .04), (s0, high(s0) - .04)]
    f.shape(m, RED, cheek, -u0, .06)
    f.shape(m, RED, cheek, -u1 + .06, .06)
    face = Wall(f.at(s0 + .04, .05 - u1), f.at(s0 + .04, -u0 - .05), ZERO)
    face.panel(m, RED, 0, face.length, height(s0) - .1, high(s0) - .05)
    for k in range(1, 5 if m.full else 1):
        s = face.length * k / 5
        face.block(m, shade(RED, .7), s - .012, s + .012, height(s0) - .1, high(s0) - .06, -.01, .02)
    ends = lambda s: (f.p(s, high(s) + .02, .15 - u0), f.p(s, high(s) + .02, -.15 - u1))
    slate(m, *ends(s1), ends(.72)[0], SLATE[2:])
    slate(m, f.p(s2, height(s2) + .08, .15 - u0), f.p(s2, height(s2) + .08, -.15 - u1), ends(s1)[0], SLATE[2:])


def stairs(m, h, grade):
    """Concrete landings and flights down the slope along the gable, a flower strip between them and the cellar."""
    f, o0, o1 = h.gable, 2.0, 4.1
    mid, half = (o0 + o1) / 2, (o1 - o0) / 2
    under = lambda a, b, p, q: max(grade(*f.at(s, o)) for s in (a, (a + b) / 2, b) for o in (p, (p + q) / 2, q))
    slabs, tops = ((-.2, 1.5), (3.1, 5.0), (6.6, 8.8), (11.0, 13.3), (15.3, 15.9)), []
    for a, b in slabs:
        near = .06 if a < 0 else o0
        y = under(max(a, .4), b, o0, o1) + .06 if a >= 0 else ZERO - .3
        tops.append(y)
        f.block(m, CONCRETE, a, b, grade(*f.at(b, mid)) - ZERO - .7, y - ZERO, near, o1)
        m.deck(half, (*f.at(a, mid), y), (*f.at(b, mid), y))
    for (_, a), (b, _), y0, y1 in zip(slabs, slabs[1:], tops, tops[1:]):
        flight(m, CONCRETE, f.at(a, mid), f.at(b, mid), half, y0, y1, grade=grade)
    y = ZERO + SILL
    f.block(m, CONCRETE, 4.3, 5.45, SILL - .9, SILL, .02, o0 - .02)
    f.block(m, CONCRETE, 4.32, 5.0, SILL - .5, (tops[1] - ZERO + SILL) / 2, o0 - .34, o0 - .01)
    m.deck(.57, (*f.at(4.87, .05), y), (*f.at(4.87, 1.5), y), (*f.at(4.87, 2.1), tops[1]))
    f.block(m, RUBBLE, 1.55, 3.5, -2.4, -.12, 1.5, 1.95)
    m.solid(f.at(1.55, 1.73), f.at(3.5, 1.73), .22, ZERO - 2.4, ZERO - .12)
    f.block(m, RUBBLE, 11.2, 13.6, tops[3] - ZERO - 1.2, tops[3] - ZERO + .38, 1.5, 1.95)
    m.solid(f.at(11.2, 1.73), f.at(13.6, 1.73), .22, tops[3] - 1.2, tops[3] + .38)
    plants(m, f, grade)


def plants(m, f, grade):
    """Marigolds before the rubble, creepers on the low wall and in the corners."""
    for k in range(14):
        p = f.at(6.5 + .34 * k, 1.0 + .45 * (k * .618 % 1))
        if k % 2 == 0 or not m.full:
            leaves(m, p, grade(*p) - .05, .42, .42, 'plain__4f6231')
        else:
            sprout(m, 'plain__c0702c', p, grade(*p), .3, .5, 7, k)
    p = f.at(5.95, 1.15)
    leaves(m, p, grade(*p) - .05, .5, .8)
    ivy(m, f, 1.9, 3.5, -1.5, .1, 1.96, 150, 2)
    ivy(m, f, 6.0, 6.5, -2.4, -.9, .02, 60, 5)
    ivy(m, f, 13.7, 14.3, -4.6, -2.6, .02, 70, 7)


def build(m, grade):
    h = House()
    gable(m, h)
    terrace(m, h)
    street(m, h)
    river(m, h)
    back(m, h)
    roof(m, h)
    stairs(m, h, grade)
    for f in (h.gable, h.street, h.river, h.back):
        f.solid(m, 0, f.length, FOOT, 3.6)
    keep_clear(m, grade, [h.gable.at(s, o) for s, o in ((-1, .1), (15, .1), (15, 7), (-1, 7))])
    keep_clear(m, grade, [h.street.at(s, o) for s, o in ((-.5, .1), (h.deep, .1), (h.deep, 3), (-.5, 3))])


SIGHTS = {'trynitarska-6': Sight('Будинок на Тринітарській, 6', KEY, build, replaces=(HOUSE,), reach=50)}
