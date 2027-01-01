"""The lettering and the boards of the supermarket: a brush-like word, a triangle with a glass, plain pictures of food.

All of it is drawn for this game. The boards of 2015 carried trade marks and faces; here they keep only the colours.
"""
import math

from block_letters import write
from commercial_bank_parts import Side
from boys_gymnasium_kit import quad

RED, WHITE, YELLOW = 'metal_painted__c8261f', 'metal_painted__f1f0ea', 'metal_painted__ecc93a'
GREEN, BLUE, ORANGE = 'metal_painted__2f8a45', 'metal_painted__2b55a3', 'metal_painted__e8742a'
PALE, PINK, BREAD, WINE = 'metal_painted__d9dcd8', 'metal_painted__eda7ab', 'metal_painted__d79a45', 'metal_painted__a61b2b'


def curve(c, rx, ry, a0, a1, steps=10):
    return [(c[0] + rx * math.cos(math.radians(a0 + (a1 - a0) * k / steps)),
             c[1] + ry * math.sin(math.radians(a0 + (a1 - a0) * k / steps))) for k in range(steps + 1)]


# Lines of a wide brush, from the left end of the word and its foot; six letters, 10.3 long and drawn SIZE times that.
SIZE = .86
WORD = [
    [(1.3, 0), (1.3, 2.55)], curve((1.3, 1.42), 1.12, .82, 128, 478, 18),                       # Ф
    [(2.85, 1.42), (3.0, .82), (3.45, .72), (3.85, 1.4)], [(3.9, 1.5), (3.62, .2), (3.3, -.42), (2.85, -.5), (2.6, -.1)],
    [(4.75, 1.42), (4.5, -.5)], [(4.7, 1.0), *curve((5.12, .92), .46, .46, 130, -140, 10), (4.62, .5)],  # р
    [(6.0, 1.36), (5.92, .62), (6.2, .42), (6.52, .66), (6.62, 1.3)], [(6.52, .66), (6.8, .42), (7.12, .66), (7.24, 1.36)],
    [(6.2, -.08), (7.2, .02)],                                                                  # ш and the line under it
    [(7.62, .86), (8.3, 1.0), *curve((8.02, .92), .36, .48, 10, 300, 10), (8.62, .62)],         # е
    [(8.95, 1.05), (9.0, .42)], [(9.0, .8), (9.3, 1.08), (9.42, .42)], [(9.42, .8), (9.75, 1.08), (9.88, .5), (10.2, .42)],
    [(9.0, 1.62), (10.0, 1.8)]]                                                                 # т with its bar


def brush(m, f, mat, line, s, y, wide, o, deep=0.0, size=SIZE):
    """A line of one width with round ends and bends."""
    r = wide * size / 2
    points = [(s + u * size, y + v * size) for u, v in (line if m.full else line[::3] + ([] if (len(line) - 1) % 3 == 0 else line[-1:]))]
    for (a, b), (c, d) in zip(points, points[1:]):
        long = math.hypot(c - a, d - b)
        u, v = (c - a) / long * r, (d - b) / long * r
        f.shape(m, mat, [(a + v, b - u), (c + v, d - u), (c - v, d + u), (a - v, b + u)], o, deep)
    for p in points if m.full else ():
        f.shape(m, mat, curve(p, r, r, 0, 315, 7), o, 0)


def word(m, f, s, y, o, size=SIZE):
    """"Фуршет": red over a wider white line, as cut from one sheet."""
    for line in WORD:
        brush(m, f, WHITE, line, s, y, .65, o, .12 if m.full else 0, size)
    for line in WORD:
        brush(m, f, RED, line, s, y, .36, o + .06, size=size)


def triangle(m, f, s, y, o, wide=2.25, high=1.8):
    """The sign to the left of the word: a pale triangle in a red line, in it a glass."""
    def ring(k):
        return [(s + wide * (.5 + (u - .5) * k), y + high * (.36 + (v - .36) * k)) for u, v in ((0, 0), (1, 0), (.5, 1))]
    f.shape(m, PINK, ring(1), o, .12 if m.full else 0)
    f.shape(m, WHITE, ring(.93), o + .02)
    f.shape(m, RED, ring(.74), o + .04)
    f.shape(m, WHITE, ring(.6), o + .06)
    c = s + wide / 2
    for outline in ([(c - .21, y + .92), (c - .14, y + .67), (c + .14, y + .67), (c + .21, y + .92)],
                    [(c - .03, y + .41), (c + .03, y + .41), (c + .03, y + .69), (c - .03, y + .69)],
                    [(c - .16, y + .35), (c + .16, y + .35), (c + .16, y + .41), (c - .16, y + .41)]) if m.full else ():
        f.shape(m, RED, outline, o + .08)


class Fitted(Side):
    """A stretch of a wall in the measures the boards are drawn in, 6.3 by 2.6 m, pressed into its real size."""
    WIDE, HIGH = 6.3, 2.6

    def __init__(self, f, s0, s1, y0, y1):
        super().__init__(f.at(s0), f.at(s1))
        self.k, self.v, self.foot = (s1 - s0) / self.WIDE, (y1 - y0) / self.HIGH, y0

    def p(self, s, y, o=0.0):
        return super().p(s * self.k, self.foot + y * self.v, o)


def disc(m, f, mat, s, y, r, o, flat=1.0, leaf=None):
    f.shape(m, mat, curve((s, y), r, r * flat, 0, 330, 11), o)
    if leaf:
        f.shape(m, leaf, [(s - .02, y + r * flat * .8), (s + r * .75, y + r * flat * 1.05), (s + r * .35, y + r * flat * 1.4)], o + .01)


def loaf(m, f, s, y, wide, o):
    f.shape(m, BREAD, [(s, y), (s + wide, y), *curve((s + wide / 2, y + wide * .18), wide / 2, wide * .27, 0, 180, 9)], o)
    for k in (.3, .5, .7):
        f.shape(m, WHITE, [(s + wide * k - .05, y + wide * .2), (s + wide * k + .03, y + wide * .2), (s + wide * k + .12, y + wide * .37),
                           (s + wide * k + .04, y + wide * .37)], o + .01)


def cheese(m, f, s, y, wide, o):
    f.shape(m, YELLOW, [(s, y), (s + wide, y), (s + wide, y + wide * .42), (s + wide * .75, y + wide * .52), (s, y + wide * .28)], o)
    f.shape(m, BREAD, [(s, y + wide * .28), (s + wide, y + wide * .36), (s + wide, y + wide * .42), (s + wide * .75, y + wide * .52)], o + .01)
    for u, v, r in ((.25, .12, .06), (.55, .2, .08), (.8, .1, .05)):
        disc(m, f, BREAD, s + wide * u, y + wide * v, wide * r, o + .015)


def glass(m, f, mat, s, y, high, o):
    w = high * .26
    f.shape(m, WHITE, [(s - w * .75, y), (s + w * .75, y), (s + w, y + high), (s - w, y + high)], o)
    f.shape(m, mat, [(s - w * .65, y + .06), (s + w * .65, y + .06), (s + w * .85, y + high * .8), (s - w * .85, y + high * .8)], o + .01)


def bread_board(m, f, s0, s1, y0, y1, o):
    quad(m, f, WHITE, s0, s1, y0, y1, o)
    write(m, f, RED, 'ХЛІБ', s0 + .5, y1 - 1.3, .62, .95, .84, o + .02)
    for k, wide in enumerate((1.5, 1.2)):
        loaf(m, f, s0 + .5 + 1.75 * k, y0 + .2, wide, o + .02)
    for k in range(3):                                   # ears of wheat
        s = s1 - 1.7 + .5 * k
        quad(m, f, BREAD, s - .025, s + .025, y0 + .2, y1 - .5, o + .02)
        for n in range(4):
            for side in (-1, 1):
                y = y1 - .55 - .24 * n
                f.shape(m, BREAD, [(s, y - .2), (s + side * .19, y - .02), (s + side * .12, y + .12), (s, y - .02)], o + .03)


def juice_board(m, f, s0, s1, y0, y1, o):
    quad(m, f, WHITE, s0, s1, y0, y1, o)
    quad(m, f, RED, s0, s1, y1 - .5, y1, o + .015)
    write(m, f, WHITE, 'СМАЧНО КОЖНОГО ДНЯ', s0 + .45, y1 - .4, .2, .29, .305, o + .03)
    f.shape(m, GREEN, [(s1 - 2.6, y0), (s1, y0), (s1, y0 + .55), (s1 - 2.3, y0 + .55)], o + .02)
    write(m, f, GREEN, 'СІК', s1 - 1.95, y0 + .75, .46, .85, .6, o + .02)
    for k, (mat, r) in enumerate(((GREEN, .4), (RED, .44), (ORANGE, .38))):
        disc(m, f, mat, s0 + .65 + .82 * k, y0 + .62 + .12 * (k % 2), r, o + .02 + .004 * k, .95, GREEN)
    glass(m, f, ORANGE, s1 - 2.75, y0 + .7, 1.0, o + .03)


def cheese_board(m, f, s0, s1, y0, y1, o):
    quad(m, f, PALE, s0, s1, y0, y1, o)
    for k in range(9):                                   # a checked cloth
        for n in range(2):
            s = s0 + (s1 - s0) * (k + .5 * (n % 2)) / 9
            quad(m, f, BLUE, s, s + (s1 - s0) / 18, y1 - .25 * (n + 1), y1 - .25 * n, o + .015)
    quad(m, f, BLUE, s0, s1, y0, y0 + .6, o + .015)
    write(m, f, WHITE, 'СИР І МАСЛО', s0 + 1.35, y0 + .14, .26, .34, .37, o + .03)
    cheese(m, f, s0 + .6, y0 + .8, 2.1, o + .02)
    loaf(m, f, s0 + 3.4, y0 + .8, 2.0, o + .02)


def fruit_board(m, f, s0, s1, y0, y1, o):
    middle = (s0 + s1) / 2
    quad(m, f, WHITE, s0, s1, y0, y1, o)
    quad(m, f, RED, middle, middle + 2.3, y0, y1, o + .015)
    write(m, f, WHITE, 'ФРУКТИ', middle + .13, y0 + .95, .26, .6, .345, o + .03)
    disc(m, f, ORANGE, s0 + 1.35, y0 + 1.15, .95, o + .02, 1, GREEN)
    disc(m, f, YELLOW, s0 + 1.1, y0 + 1.45, .26, o + .03)
    disc(m, f, GREEN, s0 + 2.65, y0 + .65, .5, o + .03, 1, GREEN)
    for k in range(6):
        disc(m, f, WINE, s1 - .45 + .2 * (k % 3 - 1) + .12 * (k > 2), y0 + 1.5 - .25 * (k // 3) - .1, .15, o + .02 + .003 * k)


def greens_board(m, f, s0, s1, y0, y1, o):
    quad(m, f, WHITE, s0, s1, y0, y1, o)
    quad(m, f, RED, s0, s1, y1 - .5, y1, o + .015)
    write(m, f, WHITE, 'ОВОЧІ ТА ЗЕЛЕНЬ', s0 + .8, y1 - .4, .24, .29, .325, o + .03)
    for k in range(3):                                   # carrots
        s = s0 + .8 + .55 * k
        f.shape(m, ORANGE, [(s - .02, y0 + .2), (s + .04, y0 + .2), (s + .22, y0 + 1.15), (s - .2, y0 + 1.15)], o + .02)
        for u in (-.16, 0, .16):
            f.shape(m, GREEN, [(s - .04, y0 + 1.15), (s + .06, y0 + 1.15), (s + u * 1.6 + .02, y0 + 1.75)], o + .025)
    for k, mat in enumerate((RED, GREEN, RED, YELLOW)):
        disc(m, f, mat, s0 + 3.1 + .75 * k, y0 + .6 + .1 * (k % 2), .4, o + .02 + .004 * k, .9, GREEN)
    f.shape(m, PINK, [(s1 - 1.7, y0), (s1, y0), (s1, y0 + .5), (s1 - 1.5, y0 + .5)], o + .03)


def drinks_board(m, f, s0, s1, y0, y1, o):
    quad(m, f, WHITE, s0, s1, y0, y1, o)
    quad(m, f, RED, s0, s1, y1 - .5, y1, o + .015)
    write(m, f, WHITE, 'НАПОЇ', s0 + 1.8, y1 - .4, .3, .29, .5, o + .03)
    quad(m, f, 'metal_painted__3f9fc6', s1 - 2.6, s1, y0, y0 + .5, o + .015)
    for k, mat in enumerate((ORANGE, RED, 'metal_painted__3f9fc6', GREEN)):
        glass(m, f, mat, s0 + .8 + .95 * k, y0 + .3, 1.25 - .12 * (k % 2), o + .025)


def cooler_boards(m, f, s0, s1, y0, y1, o):
    """The two tall boards over the entrance: iced drinks on blue, peppers on red and green."""
    half = (s0 + s1) / 2
    quad(m, f, BLUE, s0, half - .05, y0, y1, o)
    quad(m, f, GREEN, half + .05, s1, y0, y1, o)
    f.shape(m, RED, [(half + .05, y0), (s1, y0), (s1, y1)], o + .015)
    for k in range(3):
        glass(m, f, RED, s0 + .85 + .9 * k, y0 + .95 + .12 * k, 1.35, o + .02)
        disc(m, f, RED, s0 + .7 + .55 * k, y0 + .45, .28, o + .02 + .004 * k, 1, GREEN)
    for k, (u, v) in enumerate(((.22, .22), (.45, .32), (.7, .2), (.62, .5), (.84, .42), (.3, .62))):
        s, y = half + (s1 - half) * u, y0 + (y1 - y0) * v
        f.shape(m, (ORANGE, YELLOW, WINE)[k % 3], [(s - .36, y - .16), (s + .1, y - .2), (s + .4, y + .12), (s + .02, y + .1), (s - .3, y + .08)], o + .03)


def strips(m, f, s0, s1, y0, y1, o, first):
    """Two panes with a hanging strip in each, red and yellow, a word up the strip."""
    half = (s0 + s1) / 2
    for k, (a, b) in enumerate(((s0, half), (half, s1))):
        yellow = (first + k) % 2 == 0
        low, high = a + (b - a) * .14, b - (b - a) * .1
        quad(m, f, YELLOW if yellow else RED, low, high, y0, y1, o)
        if m.full:
            upright(m, f, RED if yellow else YELLOW, ('СМАЧНО', 'СВІЖЕ', 'ДОСТУПНО', 'ПОРУЧ')[(first + 2 * k) % 4], (low + high) / 2, y0 + .1, .19, o + .012)


def upright(m, f, mat, text, s, y, high, o):
    """A word that runs up a strip."""
    from block_letters import bars
    for bar in bars(text, 0, 0, high * .8, high, high * 1.12, high * .17):
        f.shape(m, mat, [(s + high / 2 - v, y + u) for u, v in bar], o)
