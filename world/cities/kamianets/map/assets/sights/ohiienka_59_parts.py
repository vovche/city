"""Parts of the apartment house at Ohiienka street 59: paints, windows, doors, the grooved ground storey, bay by bay.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside, heights over the zero of the house. The
heights come from two cameras fitted to photographs c12-ohi-59/00 and 02; see ohiienka_59.py.
"""
from dataclasses import dataclass

from lesi_52_parts import gaps, quad, slat
from sight_kit import DOWN, Hole, shade

PLASTER, PALE = 'plaster_worn__a7a49c', 'plaster_worn__c3c1b9'
BRICK, RED, JOINT = 'brick_old__9d7c67', 'brick_red__a4644f', 'brick_old__5b453b'
PINK, CREAM, WHITE = 'brick_old__d0948b', 'brick_old__cdbf8e', 'plaster_worn__cdd0cb'
STONE, SILL, TIN = 'plaster_worn__85847d', 'stone_plinth__9c988e', 'roof_tin__8b9092'
PLASTIC, OAK, IRON, ZINC = 'plain__dfe2e2', 'wood_planks__5a3a29', 'metal_painted__2a2b2d', 'metal_painted__a3abae'
RUST, DOOR, BLUE = 'metal_painted__6e3a33', 'wood_planks__63666a', 'wood_planks__5f7385'
GLASS = ('glass__39454e', 'glass__48545b', 'glass__55606a')
CURTAIN = 'plain__b9bdbb'
FOOT, PLINTH, BELT, TOP = -2.0, .05, 2.95, 12.3             # wall foot, plinth, belt over the ground storey, cornice
RISE = BELT + .66                                           # the paint of the ground storey ends over the upper belt
SILLS, HIGH = (3.78, 6.85, 9.87), 1.5                       # windows of the storeys 2, 3 and 4
FLOORS = (2.98, 5.98, 8.98)                                 # floors of the balconies
LOW, NARROW = (.67, 2.45), 1.1                              # windows of the ground storey (photograph 03)
LINES = .65, 1.25, 1.85, 2.45                               # its grooves: eight rows of brick apart (03, 01)
BACK, SET = -.85, -.15                                      # balcony bays and the plain bays behind the risalits
TALL = 6.85, 11.45                                          # the stair windows of the wings: foot, head


@dataclass
class Paint:
    """Colours of a bay: upper wall, ground storey, its grooves, surrounds of the windows (or none)."""
    wall: str
    base: str
    groove: str
    trim: str = ''


GREY = Paint(PLASTER, PLASTER, shade(PLASTER, .72))
FRAMED = Paint(PLASTER, PLASTER, shade(PLASTER, .72), PALE)
BARE = Paint(BRICK, BRICK, JOINT)
ROSE = Paint(BRICK, PINK, WHITE)
LEMON = Paint(BRICK, CREAM, JOINT)


@dataclass
class Bay:
    """`kind`: risalit, plain, stair, balcony, arch or pier; from `a` to `b` along the wall; `axes`: its windows."""
    kind: str
    a: float
    b: float
    axes: tuple
    paint: Paint
    styles: tuple = ()
    door: bool = False
    wide: float = 1.2

    @property
    def out(self):
        return {'balcony': BACK, 'arch': BACK, 'plain': SET, 'stair': SET}.get(self.kind, 0.0)

    def mirrored(self, length):
        axes = tuple(sorted(length - s for s in self.axes))
        return Bay(self.kind, length - self.b, length - self.a, axes, self.paint, self.styles, self.door, self.wide)


def plinth_at(f, a, b, grade):
    """The plinth follows the pavement where that rises over it."""
    return max(PLINTH, max(grade(*f.at(s, .3)) for s in (a, (a + b) / 2, b)) - f.y + .2)


def window(m, f, s, y0, y1, wide, o, kind, paint=None, rich=True):
    """A sunk window with real bars. kind: 0, 1 plastic of two leaves, 2 brown wood with a crossbar, 3 plastic of three
    leaves, 4 old white wood. Returns its opening."""
    glass, a, b = GLASS[kind * 7 % 3], s - wide / 2, s + wide / 2
    if not m.full:
        quad(m, f, glass, a, b, y0, y1, o + .05)
        return None
    deep, wood = .18, kind in (2, 4)
    frame, w, back = OAK if kind == 2 else PLASTIC, .05 if wood else .065, o - deep + .012
    bar = lambda u, v, p, q, near=.07: slat(m, f, frame, u, v, p, q, back, back + near) if rich else quad(
        m, f, frame, u, v, p, q, back + near)               # flat bars to the yard
    for u, v, p, q in ((a, a + w, y0, y1), (b - w, b, y0, y1), (a + w, b - w, y0, y0 + w), (a + w, b - w, y1 - w, y1)):
        bar(u, v, p, q)
    rail = y0 + (y1 - y0) * .68
    posts = (a + wide / 3, b - wide / 3) if kind == 3 else (s,) if wood else (a + wide * (.4 if kind else .6),)
    for u in posts:
        bar(u - w * .7, u + w * .7, y0 + w, y1 - w, .08)
    if wood:
        bar(a + w, b - w, rail, rail + .06, .1)
    if rich and kind != 2:
        u, v = (a + w, a + wide * .3) if kind % 2 else (b - wide * .34, b - w)
        quad(m, f, CURTAIN, u, v, y0 + w, y1 - w, back + .008)
    slat(m, f, SILL if rich else TIN, a - .06, b + .06, y0 - .07, y0 - .004, o, o + .09)
    if paint and paint.trim:
        for u, v, p, q in ((a - .15, a, y0, y1), (b, b + .15, y0, y1), (a - .15, b + .15, y1, y1 + .15)):
            slat(m, f, paint.trim, u, v, p, q, o, o + .05)
    return Hole(s, f.y + y0, wide, y1 - y0, back=glass, deep=deep)


def tall(m, f, s, y0, y1, wide, o, frame, columns, rows, panes=1):
    """The high window of a staircase: strong bars between the leaves, thin ones between their panes."""
    a, b = s - wide / 2, s + wide / 2
    if not m.full:
        quad(m, f, GLASS[0], a, b, y0, y1, o + .05)
        for k in range(1, rows):
            y = y0 + (y1 - y0) * k / rows
            quad(m, f, frame, a, b, y - .05, y + .05, o + .08)
        return None
    back = o - .2
    for k in range(columns * panes + 1):
        u, w = a + (b - a) * k / (columns * panes), .045 if k % panes == 0 else .016
        slat(m, f, frame, max(a, u - w), min(b, u + w), y0, y1, back, back + (.09 if k % panes == 0 else .04))
    for k in range(rows * 2 * panes + 1):
        y, strong = y0 + (y1 - y0) * k / (rows * 2 * panes), k % (2 * panes) == 0
        w = .05 if strong else .016
        slat(m, f, frame, a, b, max(y0, y - w), min(y1, y + w), back, back + (.11 if strong else .045))
    for k in range(columns * panes):                        # some panes are blind or of another glass
        for j in range(0, rows * 2 * panes, 3):
            if (k * 5 + j * 3) % 7 < 2:
                u, v = (a + (b - a) * q / (columns * panes) for q in (k, k + 1))
                p, q = (y0 + (y1 - y0) * i / (rows * 2 * panes) for i in (j, j + 1))
                quad(m, f, 'glass__8b9698', u + .03, v - .03, p + .03, q - .03, back + .02)
    return Hole(s, f.y + y0, wide, y1 - y0, back=GLASS[0], deep=.212)


def door(m, f, s, low, wide, high, o, mat):
    """Two leaves with small panes and a wide light of eight panes above them (photographs 01 and 03)."""
    a, b, rail = s - wide / 2, s + wide / 2, low + max((high - low) * .62, 1.8)
    if not m.full:
        quad(m, f, mat, a, b, low, rail, o + .05)
        quad(m, f, GLASS[0], a, b, rail, high, o + .05)
        return None
    back = o - .3
    quad(m, f, mat, a, b, low, rail, back + .02)
    for u, v, p, q in ((a, a + .08, low, high), (b - .08, b, low, high), (a + .08, b - .08, high - .07, high),
                       (a + .08, b - .08, rail - .05, rail + .09), (s - .05, s + .05, low, rail)):
        slat(m, f, mat, u, v, p, q, back, back + .13)
    for k in (1, 2, 3):
        u = a + wide * k / 4
        slat(m, f, mat, u - .025, u + .025, rail + .09, high - .07, back, back + .1)
    slat(m, f, mat, a + .08, b - .08, (rail + high) / 2 - .025, (rail + high) / 2 + .025, back, back + .09)
    for u, v in ((a + .08, s - .05), (s + .05, b - .08)):
        c = (u + v) / 2
        if mat == BLUE:                                     # photograph 03: a tall panel over a row of small panes
            slat(m, f, shade(mat, 1.12), c - .25, c + .25, low + .95, rail - .18, back + .02, back + .05)
            for j in (-1, 0, 1):
                quad(m, f, GLASS[1], c + .17 * j - .06, c + .17 * j + .06, low + .62, low + .86, back + .035)
        for p, q in ((c - .24, c - .04), (c + .04, c + .24)) if mat != BLUE else ():
            for j in range(3):
                quad(m, f, GLASS[j % 3], p, q, low + 1.0 + .34 * j, low + 1.26 + .34 * j, back + .035)
        slat(m, f, shade(mat, 1.12), c - .27, c + .27, low + .18, low + (.5 if mat == BLUE else .82), back + .02,
             back + .05)
    m.beam(IRON, f.p(s + .13, low + .95, back + .17), f.p(s + .13, low + 1.3, back + .17), .035)
    f.block(m, STONE, a + .01, b - .01, low - .5, low + .02, back - .02, o + .1)
    return Hole(s, f.y + low, wide, high - low, back=GLASS[0], deep=.3)


def raised(m, f, mat, s0, s1, y0, y1, o, o1):
    """A course of the ground storey between two grooves, closed at its ends."""
    quad(m, f, mat, s0, s1, y0, y1, o1)
    y, d = y0 if y0 > 1.7 else y1, f.f.d                    # only the edge that a walker sees
    m.face(mat, [f.p(s0, y, o), f.p(s1, y, o), f.p(s1, y, o1), f.p(s0, y, o1)], (0, 1 if y == y1 else -1, 0))
    for s, k in ((s0, -1), (s1, 1)) if s1 - s0 < 1.6 else ():
        m.face(mat, [f.p(s, y0, o), f.p(s, y0, o1), f.p(s, y1, o1), f.p(s, y1, o)], (d[0] * k, 0, d[1] * k))


def grooved(m, f, a, b, o, paint, stops, plinth):
    """Courses of brick with sunk grooves between them, a plastered plinth; `stops`: (from, to, sill) of openings."""
    if not m.full:
        for y in LINES:
            if y > plinth:
                quad(m, f, paint.groove, a, b, y - .035, y + .035, o + .03)
        quad(m, f, STONE, a, b, FOOT, plinth, o + .04)
        return
    levels = (plinth, *(y for y in LINES if y > plinth + .12), BELT)
    for y0, y1 in zip(levels, levels[1:]):
        cuts = sorted((u, v) for u, v, sill, head in stops if sill < y1 - .05 and head > y0 + .05)
        mat = WHITE if paint.base == PINK and y0 == plinth else paint.base      # 03: whitewash under the windows
        for u, v in gaps(a, b, cuts):
            raised(m, f, mat, u, v, y0 + .03, y1 - .03, o, o + .035)
        for u, v, sill, head in stops:                      # what is left of a course under a sill and over a head
            for low, high in ((y0 + .03, min(sill, y1 - .03)), (max(head, y0 + .03), y1 - .03)):
                if (u, v) in cuts and high - low > .05:
                    slat(m, f, mat, u, v, low, high, o, o + .035)
    for u, v in gaps(a, b, sorted((u, v) for u, v, sill, _ in stops if sill < plinth)):
        f.block(m, STONE, u, v, FOOT, plinth, o - .02, o + .08)


def belt(m, f, a, b, o, mat):
    """Two courses that step out, a plain frieze between them (the ledge under the windows of the second storey)."""
    if not m.full:
        quad(m, f, shade(mat, .8), a, b, BELT, BELT + .12, o + .04)
        quad(m, f, shade(mat, .8), a, b, BELT + .5, BELT + .62, o + .04)
        return
    for y, out in ((BELT, .07), (BELT + .08, .12), (BELT + .5, .06), (BELT + .57, .11)):
        slat(m, f, shade(mat, .93), a, b, y, y + .085, o, o + out)


def pilaster(m, f, s, wide, low, high, o, mat):
    """A flat pilaster with a plain capital."""
    f.block(m, mat, s - wide / 2, s + wide / 2, low, high, o - .02, o + .1)
    if m.full:
        f.block(m, mat, s - wide / 2 - .04, s + wide / 2 + .04, high - .22, high - .1, o - .02, o + .14)


def foot(m, f, s, wide, o, paint, plinth):
    """The foot of a pilaster in the ground storey: a plinth, courses between the same grooves."""
    f.block(m, STONE, s - wide / 2, s + wide / 2, FOOT, plinth + .05, o, o + .15)
    f.block(m, paint.base, s - wide / 2, s + wide / 2, plinth + .05, BELT, o, o + .11)
    for y in (y for y in LINES if y > plinth + .1):
        quad(m, f, paint.groove, s - wide / 2, s + wide / 2, y - .03, y + .03, o + .13)


def pipe(m, f, s, grade, o, mat=ZINC, start=((0, TOP + .5, .5), (0, TOP + .1, .5))):
    """A downpipe of `mat`, zinc in the ground storey: out round the cornice, back to the wall, a shoe at the foot."""
    low = grade(*f.at(s, .3)) - f.y
    if m.full:
        knee = start[-1][1] - .65
        f.tube(m, mat, [*((s + u, y, q) for u, y, q in start), (s, knee, o + .12), (s, BELT, o + .12)], .11)
        f.tube(m, ZINC, [(s, BELT, o + .12), (s, low + .3, o + .12), (s, low + .12, o + .32)], .12)
        for y in (1.5, 6.4):
            f.block(m, IRON, s - .08, s + .08, y, y + .04, o - .02, o + .19)


def cheek(m, f, s, o0, o1, sign, paint, plinth):
    """The side of a part that stands forward; `sign`: 1 when it looks to the right."""
    for mat, y0, y1 in ((STONE, FOOT, plinth), (paint.base, plinth, RISE), (paint.wall, RISE, TOP)):
        m.face(mat, [f.p(s, y0, o0), f.p(s, y0, o1), f.p(s, y1, o1), f.p(s, y1, o0)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))


def soffit(m, f, a, b, o0, o1, y, mat, out=DOWN):
    m.face(mat, [f.p(a, y, o0), f.p(b, y, o0), f.p(b, y, o1), f.p(a, y, o1)], out)


