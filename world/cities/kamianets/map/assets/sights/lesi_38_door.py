"""The street door of Lesi Ukrainky 38: carved leaves between side lights, all in a deep grey-blue recess.

Measured on photograph a-lesi-38/02 (2017): 1 px = 1.81 mm, the middle of the door at x 668 and its foot at y 1770.
"""
import math

from lesi_38_parts import DADO, DOOR, IRON, PORTAL, STONE, WHITE, disc, leaf
from sight_kit import shade

MIDDLE, FOOT, HEAD = 16.3, -.95, 3.05
LEFT, RIGHT = MIDDLE - 1.6, MIDDLE + 1.6
PX, BACK = .00181, -.45


def portal_hole(f):
    return f.hole(LEFT, RIGHT, FOOT, HEAD, deep=-BACK)


def surround(m, f):
    """The flat grey-blue frame on the wall and the cream lining of the recess."""
    for a, b in ((LEFT - .36, LEFT), (RIGHT, RIGHT + .36)):
        f.block(m, PORTAL, a, b, FOOT - .9, HEAD, -.05, .05)
        if m.full:
            f.block(m, PORTAL, a - .02, a + .07, FOOT - .9, HEAD + .2, -.05, .08)
            f.block(m, PORTAL, b - .07, b + .02, FOOT - .9, HEAD + .2, -.05, .08)
    f.block(m, PORTAL, LEFT - .36, RIGHT + .36, HEAD, HEAD + .27, -.05, .06)
    f.block(m, STONE, LEFT - .15, RIGHT + .15, FOOT - .9, FOOT + .01, -.55, .42)
    if m.full:
        f.block(m, PORTAL, LEFT - .4, RIGHT + .4, HEAD + .27, HEAD + .33, -.05, .12)
        for s0, s1 in ((LEFT - .004, LEFT + .02), (RIGHT - .02, RIGHT + .004)):
            f.block(m, WHITE, s0, s1, .82, HEAD - .02, BACK + .02, -.01)
        f.block(m, WHITE, LEFT + .02, RIGHT - .02, HEAD - .025, HEAD - .002, BACK + .02, -.01)


class Leaves:
    """Pixels of the photograph turned into blocks; each is drawn on both leaves."""

    def __init__(self, m, f):
        self.m, self.f = m, f

    def s(self, x):
        return MIDDLE + (x - 668) * PX

    def y(self, y):
        return FOOT + (1770 - y) * PX

    def one(self, x0, y0, x1, y1, o0, o1, mat=DOOR):
        self.f.block(self.m, mat, self.s(x0), self.s(x1), self.y(y1), self.y(y0), BACK + o0, BACK + o1)

    def both(self, x0, y0, x1, y1, o0, o1, mat=DOOR):
        self.one(x0, y0, x1, y1, o0, o1, mat)
        self.one(1336 - x1, y0, 1336 - x0, y1, o0, o1, mat)

    def carve(self, x, y, angle, long, wide, o, rise=.015, mat=DOOR):
        for k in (1, -1):
            leaf(self.m, self.f, mat, MIDDLE + k * (self.s(x) - MIDDLE), self.y(y), angle if k == 1 else 180 - angle,
                 long * PX, wide * PX, BACK + o, rise)

    def frame(self, x0, y0, x1, y1, wide, o0, o1, mat=DOOR):
        for a in ((x0, y0, x1, y0 + wide), (x0, y1 - wide, x1, y1), (x0, y0 + wide, x0 + wide, y1 - wide),
                  (x1 - wide, y0 + wide, x1, y1 - wide)):
            self.both(*a, o0, o1, mat)

    def panel(self, x0, y0, x1, y1, inner=52):
        """A sunk panel: a frame with a row of eggs, a thinner frame inside, a raised field."""
        self.both(x0 + 4, y0 + 4, x1 - 4, y1 - 4, .04, .054, shade(DOOR, .74))
        self.frame(x0, y0, x1, y1, 26, .05, .085)
        self.frame(x0 + 34, y0 + 34, x1 - 34, y1 - 34, 14, .05, .073)
        self.both(x0 + inner + 6, y0 + inner + 6, x1 - inner - 6, y1 - inner - 6, .05, .066, shade(DOOR, 1.06))
        step, lit = 31, shade(DOOR, 1.14)
        for x in range(round(x0 + 20), round(x1 - 10), step):
            for y in (y0 + 13, y1 - 13):
                self.carve(x, y, 0, 24, 18, .085, .012, lit)
        for y in range(round(y0 + 45), round(y1 - 30), step):
            for x in (x0 + 13, x1 - 13):
                self.carve(x, y, 90, 24, 18, .085, .012, lit)


def leaves(m, f):
    d = Leaves(m, f)
    lit, dark = shade(DOOR, 1.14), shade(DOOR, .72)
    d.one(312, 365, 1024, 1768, 0, .05)
    d.one(652, 365, 684, 1768, .05, .1)                     # the strip over the joint, a bracket on its head
    d.one(640, 300, 696, 372, .05, .16)
    d.one(646, 372, 690, 420, .05, .13)
    d.one(652, 1555, 684, 1762, .1, .13)
    d.panel(384, 440, 598, 1112)
    d.panel(384, 1172, 602, 1306, 30)
    d.panel(384, 1408, 602, 1660)
    for k in (-1, 1):                                       # scrolls in the middle panel, a flower in the lower one
        d.carve(493 + 34 * k, 1238, 20 * k, 62, 26, .066, .02, lit)
        d.carve(493 + 16 * k, 1246, -40 * k, 40, 20, .066, .02, lit)
    for a in range(0, 180, 45):
        d.carve(493, 1534, a, 92 if a % 90 else 74, 24, .066, .022 + a / 9e3, lit)
    d.both(366, 1326, 618, 1346, .05, .13)
    d.both(384, 1346, 600, 1382, .05, .1)
    d.both(370, 1700, 618, 1762, .05, .09)
    d.one(708, 1200, 724, 1290, .11, .13, IRON)
    d.one(706, 1200, 730, 1214, .05, .13, IRON)
    d.one(706, 1276, 730, 1290, .05, .13, IRON)
    # The posts at the sides, with scales, and the carved beam over the leaves.
    d.both(262, 360, 312, 1770, 0, .12)
    for y in range(500, 860, 36):
        d.carve(287, y, 90, 42, 34, .12, .02, lit)
    d.both(260, 372, 316, 392, .12, .17)
    d.carve(287, 425, 90, 56, 40, .12, .04, lit)
    d.one(250, 296, 1086, 324, 0, .19)
    d.one(256, 324, 1080, 360, 0, .15)
    d.one(262, 90, 1074, 296, 0, .07)
    for k in range(22):                                     # two rows of leaves under a comb of small uprights
        x = 326 + 32.5 * k
        for y, long in ((215, 74), (262, 60)):
            leaf(m, f, lit, d.s(x), d.y(y), 90, long * PX, 30 * PX, BACK + .07, .03)
        d.one(x - 9, 128, x + 9, 176, .07, .11)
    d.one(318, 128, 1018, 176, .06, .075, dark)
    d.both(266, 96, 310, 296, .07, .15)
    d.carve(288, 190, 90, 60, 34, .15, .02, lit)
    d.carve(288, 268, 90, 46, 34, .15, .03, lit)
    d.one(216, 52, 1120, 90, 0, .24)
    d.one(236, 90, 1100, 104, 0, .18)


def sidelights(m, f):
    """Over a panelled dado: panes with a forged pattern of lines and rings, then the lights over the crossbar."""
    head = FOOT + (1770 - 60) * PX
    for a, b in ((LEFT + .02, MIDDLE - .735), (MIDDLE + .735, RIGHT - .02)):
        f.block(m, DADO, a, b, FOOT, .74, BACK, -.17)
        f.block(m, DADO, a, b, .74, .8, BACK, -.12)
        for y0, y1 in ((-.6, .02), (.12, .32), (.4, .66)):
            for c, e, g, h in ((a + .1, b - .1, y0, y0 + .035), (a + .1, b - .1, y1 - .035, y1),
                               (a + .1, a + .135, y0 + .035, y1 - .035),
                               (b - .135, b - .1, y0 + .035, y1 - .035)):
                f.block(m, shade(DADO, .9), c, e, g, h, -.2, -.15)
        for c, e, g, h in ((a, a + .06, .8, HEAD - .03), (b - .06, b, .8, HEAD - .03), (a + .06, b - .06, .8, .87),
                           (a, b, head - .1, head + .04), (a + .06, b - .06, HEAD - .1, HEAD - .03)):
            f.block(m, DOOR, c, e, g, h, BACK, BACK + .09)
        for k in range(10):
            y = .95 + .135 * k
            f.tube(m, IRON, [(a + .06, y, BACK + .05), (b - .06, y, BACK + .05)], .009)
        for y in (1.05, 1.42, 1.8):
            s = a + (b - a) * (.62 if y == 1.42 else .4)
            ring = [(s + .12 * math.cos(q * math.pi / 5), y + .12 * math.sin(q * math.pi / 5), BACK + .056) for q in range(11)]
            f.tube(m, IRON, ring, .01)
    f.block(m, DOOR, MIDDLE - .7, MIDDLE + .7, HEAD - .1, HEAD - .03, BACK, BACK + .09)
    for s in (MIDDLE - .7, MIDDLE + .7):
        f.block(m, DOOR, s - .06, s + .06, head + .04, HEAD - .03, BACK, BACK + .12)
        disc(m, f, shade(DOOR, 1.14), s, (head + HEAD) / 2, .04, BACK + .14, .03, 6)


def portal(m, f):
    surround(m, f)
    if m.full:
        leaves(m, f)
        sidelights(m, f)
        return
    f.block(m, DOOR, MIDDLE - .75, MIDDLE + .75, FOOT, 2.2, -.05, .07)
    for a, b in ((LEFT, MIDDLE - .75), (MIDDLE + .75, RIGHT)):
        f.block(m, DADO, a, b, FOOT, .8, -.05, .06)
