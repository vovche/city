"""Wreaths at the stones of Vasylieva 15, as the photographs of 2016 and 2017 show them; drawn with the strokes of the
park memorial. The ribbons are left out."""
import math

from park_memorial_wreaths import BLUE, FIR, GREEN, NET, PINK, RED, WHITE, Wreath


def dark_wreath(m, f, s, o, y, size=1.0):
    """c12-vas-15/02: a pointed heap of nearly black fir twigs, a few small white and pink flowers."""
    w = Wreath(m, f, s, o, y, (.34 * size, .5 * size), .06, .3, .45)
    w.twigs(NET, 260, 0, 1, .15, .02)
    w.twigs(FIR, 120, .2, 1, .13, .02)
    for k, (a, b, mat) in enumerate(((.3, .42, PINK), (.1, -.1, PINK), (-.35, -.5, WHITE), (.4, -.62, PINK),
                                     (-.1, .8, RED))):
        w.lily(mat, (a, b, .07), .05, WHITE, k)


def ringed(m, f, s, o, y):
    """c12-vas-15/03: a round wreath with a thin blue and white cord on the rim, red roses and blue flowers."""
    w = Wreath(m, f, s, o, y, (.34, .33), .0, .16, .0)
    w.twigs(NET, 300, .45, .95, .13, .018)
    for k in range(36):
        a, b = (2 * math.pi * q / 36 for q in (k, k + 1))
        m.beam(BLUE if k % 2 else WHITE, w.at(math.cos(a), math.sin(a), .07), w.at(math.cos(b), math.sin(b), .07), .018)
    for k, (a, b, mat) in enumerate(((-.3, .05, RED), (.02, .3, RED), (-.02, -.1, RED), (-.4, -.2, RED),
                                     (.35, .18, BLUE),
                                     (.4, -.08, BLUE), (.12, -.3, GREEN))):
        w.rose(mat, (a, b, .07), .06, k)


def lilac(m, f, s, o, y):
    """c12-vas-15/00: a small wreath of violet, white and pink flowers that leans on the stele."""
    w = Wreath(m, f, s, o, y, (.3, .42), .05, .42, .3)
    w.twigs(NET, 220, .2, 1, .13, .02)
    for k in range(13):
        r, a = .8 * math.sqrt((k + .5) / 13), 2.39996 * k
        w.lily(('plain__6a5aa0', WHITE, PINK)[k % 3], (r * math.cos(a), r * math.sin(a), .06), .06, WHITE, k)
