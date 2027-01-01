"""Weeds at the foot of the brick house at Lesi Ukrainky street 4 (photograph c12-lesi-4/01, May 2017): one wide
leafy bush between the second and the third cellar window, low ragged tufts from the southern corner on.
"""
import math

from sight_kit import sprout

GREENS = 'plain__7da046', 'plain__94b457', 'plain__688c3b'
TUFTS = ((.25, .22), (.6, .3), (.95, .38), (1.85, .5), (2.1, .36), (2.75, .26), (3.15, .22), (5.85, .3), (6.15, .4))
BUSH = 8.1, 1.0, .9                                         # its middle, half its width, its height


def twig(m, foot, tip, mat, size):
    """A thin stem and the leaves round its end and its middle."""
    m.beam('plain__6b7a3c', foot, tip, .016)
    for part, turn in ((1, tip[0]), (.62, tip[2])):
        c = [p + (q - p) * part for p, q in zip(foot, tip)]
        sprout(m, mat, (c[0], c[2]), c[1] - .01, size, size * (.9 if part == 1 else .45), 5, turn * 9)


def weeds(m, f, grade):
    for k, (s, high) in enumerate(TUFTS):
        root = f.at(s, .3)
        y = grade(*root)
        for j in range(8):
            a, out = 2.4 * j + k, high * .55 * math.sqrt((j + .3) / 8)
            c = f.at(s + 1.3 * out * math.cos(a), .32 + .7 * out * math.sin(a))
            twig(m, (root[0], y - .05, root[1]), (c[0], y + high * (.85 - .07 * j), c[1]), GREENS[(k + j) % 3], .13)
    middle, wide, tall = BUSH
    for k in range(46):
        out, a = math.sqrt((k + .5) / 46), 2.4 * k
        s, o = middle + wide * out * math.cos(a), .5 + .36 * out * math.sin(a)
        root = f.at(middle + (s - middle) * .7, .5 + (o - .5) * .5)
        high = tall * math.sqrt(1.06 - out ** 2) * (.72 + .28 * (k * .618 % 1))
        c = f.at(s, o)
        y = grade(*root)
        twig(m, (root[0], y - .05, root[1]), (c[0], y + max(.16, high - .12), c[1]), GREENS[k % 3], .17 + .05 * (k % 3))
