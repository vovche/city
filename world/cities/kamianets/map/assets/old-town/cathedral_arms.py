"""The carved coat of arms over the west door, the memorial tablet under it and the openwork fanlight.

The cartouche follows straight photographs with its uneven scrolls; the lettering of the tablet is left out.
"""
from math import cos, pi, sin

from town_kit import IRON, ring
from cathedral_parts import STONE, STONE_DARK, STONE_PALE, ball, curve, disc, ledge, moulding, skin, tube

CENTRE = 6.7
LACE = 'metal_painted__a89a72'


def ribbon(m, f, y, line, width, o=.27, sides=5):
    """A raised scroll along (s, height) points; it thins out at both ends."""
    n = len(line) - 1
    tube(m, STONE_PALE, [(f.p(s, y + CENTRE + h, o), width * (.45 + .55 * sin(pi * i / n)))
                         for i, (s, h) in enumerate(line)], sides)


def spiral(s, h, r, a0, a1, n=6):
    """Points winding into the middle of a scroll."""
    return [(s + r * (1 - .75 * i / n) * cos(a0 + (a1 - a0) * i / n), h + r * (1 - .75 * i / n) * sin(a0 + (a1 - a0) * i / n))
            for i in range(n + 1)]


def tassel(m, f, s, y):
    c = f.at(s, .23)
    ring(m, STONE_PALE, c, [(.1, y - .16), (.055, y + .03), (.065, y + .08), (.01, y + .12)], 5, smooth=False)


def crown(m, f, y):
    """A five-pointed crown under a flat prelate's hat, both reaching over the sill of the window."""
    band = [(-.3, 0), (.3, 0), (.36, .24), (.24, .14), (.18, .28), (.08, .15), (0, .3), (-.08, .15), (-.18, .28), (-.24, .14),
            (-.36, .24)]
    f.shape(m, STONE_PALE, [(s, y + 7.62 + h) for s, h in band], .4, .26)
    rows = ((7.86, .28), (7.92, .5), (8.02, .52), (8.1, .3), (8.18, .22))
    skin(m, STONE, [[f.p(a * cos(t * pi / 5), y + h, .26 + .5 * a * sin(t * pi / 5)) for t in range(10)] for h, a in rows])


def cartouche(m, f, y):
    """The shield between unequal scrolls, with crossed staffs, a mitre, a shell and cords with tassels."""
    at = lambda s, h: (s, y + CENTRE + h)
    shield = [(0, -.72), (.24, -.5), (.4, -.2), (.43, .12), (.28, .42), (.08, .5), (0, .44), (-.12, .5), (-.32, .4), (-.44, .1),
              (-.38, -.2), (-.22, -.5)]
    f.shape(m, STONE, [at(s * 1.3, h * 1.2) for s, h in shield], .24, .1)
    f.shape(m, STONE_PALE, [at(*p) for p in shield], .31, .1)
    for a, b in (((-.24, -.36), (.24, .3)), ((.24, -.36), (-.24, .3)), ((0, -.6), (0, .32))):
        m.beam(STONE, f.p(*at(*a), .34), f.p(*at(*b), .34), .07)
    f.shape(m, STONE, [at(*p) for p in ((-.09, .28), (.09, .28), (0, .46))], .38, .06)
    for k in range(7):
        a = pi * (.2 + .1 * k)
        m.beam(STONE_PALE, f.p(*at(.3 * cos(a), .46 + .12 * sin(a)), .28), f.p(*at(.55 * cos(a), .5 + .4 * sin(a)), .24), .1)
    ribbon(m, f, y, [(-.3, .5), (-.6, .55), (-.78, .25), (-.72, -.15), (-.5, -.45), (-.25, -.68)], .13)
    ribbon(m, f, y, spiral(-.27, .62, .17, -2, 3.2), .07, .3)
    ribbon(m, f, y, spiral(-.86, .78, .2, -.6, 4.6), .075)
    ribbon(m, f, y, [(.75, .2), (.85, -.12), (.62, -.32), (.66, -.55), (.4, -.62), (.25, -.55)], .12)
    ribbon(m, f, y, spiral(.62, .3, .26, 2.9, 8.6, 8), .085, .31)
    for h in (0, .12, .24):
        ribbon(m, f, y, [(-.3, -.78 + h * .4), (-.55, -.68 + h), (-.82, -.5 + h * 1.3)], .06)
    mitre = [(.42, .5), (.62, .42), (.8, .62), (.78, .84), (.66, 1.02), (.48, .84), (.4, .66)]
    f.shape(m, STONE, [at(*p) for p in mitre], .36, .14)
    m.beam(STONE_PALE, f.p(*at(.42, -.66), .22), f.p(*at(.86, -1), .22), .08)
    ribbon(m, f, y, [(-.5, -.72), (-.2, -.8), (.15, -.76), (.42, -.7)], .09)
    f.shape(m, STONE_PALE, [at(*p) for p in ((-.07, -.9), (-.2, -.78), (.2, -.78), (.07, -.9), (.2, -1.03), (-.2, -1.03))],
            .3, .12)
    for sign in (-1, 1):
        cord = [(.72, .42), (.93, .1), (.93, -.4), (.62, -.7), (.5, -.95)]
        ribbon(m, f, y, [(sign * s, h) for s, h in cord], .035, .19, 4)
        for s, h in ((.94, .02), (.94, -.42), (.94, -.86), (.66, -.72), (.46, -.92)):
            tassel(m, f, sign * s, y + CENTRE + h)


def tablet(m, f, y):
    """The blank tablet between two pairs of scrolls."""
    slab = [(-1.12, 4.0), (1.12, 4.0), (.95, 4.3), (.78, 4.55), (.74, 5.1), (-.74, 5.1), (-.78, 4.55), (-.95, 4.3)]
    f.shape(m, STONE_PALE, [(s, y + h) for s, h in slab], .19, .1)
    f.shape(m, STONE, [(s * .78, y + 4.12 + (h - 4) * .82) for s, h in slab], .215, .04)
    for sign in (-1, 1):
        for s, h, r in ((1.16, 4.22, .25), (.92, 5, .14)):
            disc(m, f, STONE_PALE, sign * s, y + h, r, .25, .2, 12)
            disc(m, f, STONE_DARK, sign * s, y + h, r * .66, .27, 0, 10)
            disc(m, f, STONE_PALE, sign * s, y + h, r * .36, .3, .06, 8)
    f.block(m, STONE_PALE, -.13, .13, y + 4.86, y + 5.18, .1, .3)


def arms(m, f, y):
    """The panel with the cartouche over the tablet."""
    f.block(m, STONE, -1.32, 1.32, y + 5.55, y + 7.95, -.05, .12)
    f.block(m, STONE_DARK, -1.05, 1.05, y + 5.68, y + 7.75, 0, .16)
    moulding(m, STONE_PALE, [f.at(*p) for p in ((-2.05, -.05), (-2.05, .2), (2.05, .2), (2.05, -.05))], y + 5.18, ledge(.3, .4))
    f.block(m, STONE, -1.4, 1.4, y + 3.8, y + 5.2, -.05, .14)
    if m.full:
        for sign in (-1, 1):
            f.block(m, STONE_PALE, *sorted((sign * .4, sign * 1.1)), y + 7.7, y + 7.98, .1, .24)
        cartouche(m, f, y)
        crown(m, f, y)
        tablet(m, f, y)
    else:
        f.shape(m, STONE_PALE, [(s * .75, y + CENTRE + h) for s, h in ((-1, -.6), (0, -1), (1, -.6), (1, .5), (0, .95),
                                                                                 (-1, .5))], .24)


def hoop(m, f, s, y, r, o, width=.05, sides=8):
    """A flat ring of the lattice."""
    inner, outer = (curve(sides, q, s=s, y=y) for q in (r - width, r))
    for k in range(sides):
        m.face(LACE, [f.p(*p, o) for p in (inner[k], outer[k], outer[k + 1], inner[k + 1])], f.out)


def fanlight(m, f, y):
    """Openwork quatrefoils beside a round light with a cross."""
    o = -.4
    for s in (-.58, .58):
        for u, v in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            hoop(m, f, s + .14 * u, y + .14 * v, .14, o)
        ball(m, LACE, f.p(s, y, o), .06, 4)
    hoop(m, f, 0, y, .27, o, .055, 12)
    f.block(m, IRON, -.02, .02, y - .24, y + .24, o - .03, o + .02)
    f.block(m, IRON, -.14, .14, y + .04, y + .08, o - .03, o + .02)
    for s in (-.93, -.29, .29, .93):
        f.block(m, LACE, s - .02, s + .02, y - .32, y + .32, o - .04, o)
