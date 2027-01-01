"""The carved panels over the window and the door of Lesi Ukrainky 55 (photograph a-lesi-55/02 enlarged): a row of square teeth
over a branch that flows from a flower in the middle, its stems rolled up, its ends in feathery leaves."""
import math

from lesi_55_parts import WHITE, dentils, disc, leaf, rib
from sight_kit import shade

# One half of the branch, the other is its mirror: 0 the flower, 1 the end of the panel; heights 0 to 1 of the band.
STEMS = (((.07, .5), (.11, .22), (.2, .07), (.32, .05), (.44, .16), (.52, .36), (.6, .52), (.7, .5), (.82, .38), (.95, .42)),
         ((.09, .6), (.13, .82), (.22, .97), (.33, .93), (.4, .74), (.36, .52), (.27, .44), (.21, .56)),
         ((.52, .36), (.55, .62), (.61, .84), (.69, .86), (.71, .7), (.65, .64)))
# Leaves: place, angle in degrees, length and width in metres.
LEAVES = ((.17, .3, 65, .075, .03), (.25, .2, 100, .07, .03), (.33, .24, 125, .08, .032), (.3, .7, -60, .07, .03),
          (.2, .78, -35, .06, .028), (.45, .55, 80, .085, .034), (.47, .86, 25, .08, .034), (.55, .16, -25, .09, .036),
          (.64, .26, -60, .075, .034), (.72, .24, -48, .085, .036), (.8, .17, -40, .08, .034), (.88, .22, -28, .07, .03),
          (.76, .7, 48, .085, .036), (.84, .62, 38, .08, .034), (.91, .6, 22, .07, .03), (.97, .42, 0, .07, .032))


def garland(m, f, s0, s1, y0, y1, o):
    f.block(m, WHITE, s0, s1, y0, y1, -.02, o)
    if not m.full:
        return
    c, half, low, high = (s0 + s1) / 2, (s1 - s0) / 2 - .04, y0 + .025, y1 - .13
    dentils(m, f, WHITE, s0 + .05, s1 - .05, y1 - .112, y1 - .035, o, .125, .055)
    f.block(m, shade(WHITE, .84), s0 + .03, s1 - .03, y0 + .012, y1 - .02, o - .01, o + .004)
    near, up = o + .005, lambda v: low + (high - low) * v
    for k in (-1, 1):
        for stem in STEMS:
            line = [(c + k * u * half, up(v)) for u, v in stem]
            for a, b in zip(line, line[1:]):
                rib(m, f, a, b, near, .026, .026, WHITE)
        for u, v, angle, long, wide in LEAVES:
            leaf(m, f, shade(WHITE, 1.03), c + k * u * half, up(v), angle if k > 0 else 180 - angle, long, wide, near, .032)
    for q in range(6):
        a = math.radians(60 * q + 30)
        leaf(m, f, WHITE, c + .04 * math.cos(a), up(.5) + .04 * math.sin(a), 60 * q + 30, .075, .045, near, .04)
    disc(m, f, WHITE, c, up(.5), .02, near + .05, .045, 6)
