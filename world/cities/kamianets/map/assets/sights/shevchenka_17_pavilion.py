"""The two side pavilions of Shevchenka street 17: rusticated corners, a balcony on balusters, twin arched windows under a
wide moulded arch with a mask, a deep cornice, and on the roof a railing between four pedestals with vases."""
import math

from sight_kit import DOWN, Hole
from shevchenka_17_kit import (CREAM, GLASS, GREY, RED, RELIEF, SHADE, WHITE, WOOD, Wall, arc, baluster, bars, branch,
                               capital, dome, garland, leaf, panel, plume, ribbon, run, spiral, stem,
                               twisted, wire)
from shevchenka_17_top import STEP, WIDE, top

SPRING, OUTER, INNER = 8.95, 2.1, 1.75                      # the big arch
GROOVES = (2.4, 2.84, 3.3, 3.76, 4.2, 4.62, 5.04, 5.49, 5.91, 6.36, 6.8, 7.25, 7.7, 8.14, 8.56, 8.99, 9.42,
           9.86, 10.28, 10.69, 11.12)
CONSOLE = ((0, 5.08), (.2, 5.08), (.31, 5.12), (.35, 5.22), (.3, 5.32), (.36, 5.4), (.56, 5.42), (.72, 5.45), (.8, 5.54),
           (.77, 5.66), (.68, 5.73), (0, 5.73))
SHIELD = ((0, 10.5), (.17, 10.53), (.32, 10.45), (.33, 10.33), (.43, 10.2), (.44, 9.98), (.37, 9.78), (.25, 9.62), (.12, 9.52),
          (0, 9.4))


def pavilion(m, f, s0):
    """`f` is the whole front, `s0` where this pavilion begins on it."""
    c = s0 + WIDE / 2
    face(m, f, s0, c)
    rustic(m, f, s0, s0 + 1.1)
    rustic(m, f, s0 + WIDE - 1.1, s0 + WIDE)
    ground_window(m, f, c)
    big_arch(m, f, c, (WOOD, RED) if s0 == 0 else (WOOD, WOOD), s0 > 0)
    balcony(m, f, c)
    top(m, f, s0)
    if m.full:
        for s in (s0 + .58, s0 + WIDE - .58):
            garland(m, f, s, 11.12, 9.25, .06)


def face(m, f, s0, c):
    """The plastered front with its openings; the wall inside the big arch lies 18 cm deeper."""
    window = Hole(c, f.y + 2.32, 2.9, 2.35, back=GLASS, deep=.2)
    twins = [Hole(c + k * .91, f.y + 6.16, 1.08, 3.22, .54, back=GLASS, deep=.24) for k in (-1, 1)]
    panel(m, f, WHITE, s0, s0 + WIDE, f.foot, 6.0, [window])
    if not m.full:
        panel(m, f, WHITE, s0, s0 + WIDE, 6.0, 11.5, twins)
        return
    niche = Hole(c, f.y + 6.05, 2 * INNER, SPRING - 6.05 + INNER, INNER, back='open', deep=.18)
    panel(m, f, WHITE, s0, s0 + WIDE, 6.0, 11.5, [ArchHole(niche)])
    # The deeper wall is cut to the arch: it ends hidden behind the front.
    panel(m, f, WHITE, c - INNER - .1, c + INNER + .1, 6.0, SPRING + INNER + .1, [ArchHole(h) for h in twins], -.18)


class ArchHole(Hole):
    """A round-headed opening with a smoother curve."""

    def __init__(self, h):
        super().__init__(h.s, h.y, h.w, h.h, h.arch, h.back, h.deep)

    def top(self, grow=0.0, steps=14):
        return super().top(grow, steps)


def rustic(m, f, s0, s1, rows=GROOVES):
    """A corner strip of plaster with cut joints."""
    if not m.full:
        f.block(m, WHITE, s0 + .02, s1 - .02, rows[0], 11.12, -.05, .05)
        return
    f.block(m, SHADE, s0 + .03, s1 - .03, rows[0], rows[-1], -.05, .025)
    for a, b in zip(rows, rows[1:]):
        f.block(m, WHITE, s0 - .004, s1 + .004, a + .025, b - .025, -.05, .06)


def ground_window(m, f, c):
    """Three lights wide, a small row on top, iron bars behind the glass; an ornamented panel over it."""
    left, right, low, head = c - 1.45, c + 1.45, 2.32, 4.67
    if not m.full:
        for k in (-1, 1):
            f.block(m, WOOD, c + k * .48 - .05, c + k * .48 + .05, low, head, -.05, .06)
        f.block(m, WOOD, left, right, 3.92, 4.02, -.05, .07)
        return
    bars(m, f, WOOD, c, low, 2.9, 2.35, (.34, .66), (.7,), -.06)
    for k in (-1, 1):
        f.block(m, WOOD, c + k * .464 - .04, c + k * .464 + .04, 4.0, head - .07, -.14, -.055)
    f.block(m, WOOD, left + .07, right - .07, 3.62, 3.67, -.14, -.07)
    for k in range(17):
        s = left + .15 + 2.6 * k / 16
        wire(m, f, WHITE, [(s, low + .1), (s, head - .1)], -.165, .02, 'front')
    for a, b, y0, y1, o in ((left - .3, left - .03, low, head + .28, .05), (right + .03, right + .3, low, head + .28, .05),
                            (left - .03, right + .03, head + .02, head + .28, .05),
                            (left - .12, left - .03, low, head + .1, .075),
                            (right + .03, right + .12, low, head + .1, .075),
                            (left - .03, right + .03, head + .02, head + .1, .075)):
        f.block(m, WHITE, a, b, y0, y1, -.05, o)
    frame(m, f, c - 2.1, c + 2.1, 5.06, 5.7)
    for k in range(9):
        s = c - 1.76 + .44 * k
        stem(m, f, spiral(s, 5.38, .19, 1 if k % 2 else -1, 180, 1.1, 7), .02, .035)
        leaf(m, f, s, 5.28, 40 if k % 2 else 140, .34, .14, .01)
    for k in (-1, 1):                                      # sunk panels beside the sill
        frame(m, f, *sorted((c + k * .3, c + k * 1.7)), 1.76, 2.1)


def frame(m, f, s0, s1, y0, y1, wide=.05, o=.035):
    """A raised border on the wall."""
    for a, b, c, d in ((s0, s1, y0, y0 + wide), (s0, s1, y1 - wide, y1), (s0, s0 + wide, y0 + wide, y1 - wide),
                       (s1 - wide, s1, y0 + wide, y1 - wide)):
        f.block(m, WHITE, a, b, c, d, -.05, o)


def big_arch(m, f, c, paints, doors):
    """Archivolt of three steps on imposts, a keystone, scalloped hoods over both windows, twisted columns, the mask."""
    steps = 24 if m.full else 6
    for r0, r1, o in ((INNER + .02, OUTER, .06), (INNER + .1, INNER + .2, .1), (OUTER - .1, OUTER + .02, .12)) if m.full else (
            (INNER, OUTER, .1),):
        ribbon(m, f, WHITE, arc(c, SPRING, r0, r0, steps=steps), arc(c, SPRING, r1, r1, steps=steps), o, o + .03)
    for k in (-1, 1):
        a, b = sorted((c + k * (INNER + .02), c + k * (INNER + .5)))
        f.block(m, WHITE, a, b, 6.1, 8.7, -.05, .05)
        f.block(m, WHITE, a - .02, b + .02, 8.7, 8.78, -.05, .09)
        f.block(m, WHITE, a - .02, b + .02, 8.88, 8.97, -.05, .13)
        f.block(m, WHITE, a, b, 8.78, 8.88, -.05, .06)
    f.shape(m, WHITE, [(c - .14, 10.66), (c + .14, 10.66), (c + .25, 11.4), (c - .25, 11.4)], .26, .3)
    glazing(m, f, c, paints, doors)
    if not m.full:
        dome(m, f, RELIEF, c, 10.05, .4, .5, .0, .12, 6)
        return
    for k in (-.09, 0, .09):
        f.block(m, RELIEF, c + k - .025, c + k + .025, 10.8, 11.34, .2, .29)
    for k in (-1, 1):
        branch(m, f, c, k, SPRING, OUTER + .02, .01)
        stem(m, f, spiral(c + k * .4, 11.32, .09, k, 180, 1.1, 7), .03, .035)
        leaf(m, f, c + k * .5, 11.3, 90 - k * 75, .24, .1, .01)
        hood(m, f, c + k * .91)
        twisted(m, f, c + k * 1.6, -.18, 6.75, 8.62, .12, True)
        capital(m, f, c + k * 1.6, -.2, -.03, 8.62, 8.95, .3)
        f.block(m, WHITE, c + k * 1.6 - .14, c + k * 1.6 + .14, 6.05, 6.75, -.2, -.02)
    twisted(m, f, c, -.1, 6.75, 8.6, .21)
    capital(m, f, c, -.2, .12, 8.6, 8.98, .56)
    f.block(m, WHITE, c - .27, c + .27, 6.05, 6.75, -.2, .16)
    mask(m, f, c)


def glazing(m, f, c, paints, doors):
    """North: a window with a small pane and the door to the balcony. South (`doors`): two dark doors. Half round lights."""
    for k, paint in zip((-1, 1), paints):
        window = k < 0 and not doors
        s, o = c + k * .91, -.3
        if not m.full:
            f.block(m, paint, s - .05, s + .05, 6.2, 8.8, -.05, .06)
            continue
        bars(m, f, paint, s, 6.16, 1.08, 2.72, (.5,), (.7,) if window else (), o)
        curve = arc(s, 8.84, .54, .54, steps=14)
        ribbon(m, f, paint, arc(s, 8.84, .46, .46, steps=14), curve, o, .08)
        if window:
            f.block(m, paint, s - .47, s + .47, 7.58, 7.64, o - .08, o)
        for a in () if window else (-.45, .07):
            f.block(m, paint, a + s, a + s + .38, 6.23, 6.85, o - .08, o - .02)
            for y in (7.3, 7.95):
                f.block(m, paint, a + s, a + s + .38, y, y + .06, o - .08, o - .01)
            stile = s + (.11 if a > 0 else -.11)
            f.block(m, paint, stile - .04, stile + .04, 6.85, 8.75, o - .08, o - .005)


def hood(m, f, s):
    """A round band with a row of scallops, over one of the twin windows."""
    ribbon(m, f, WHITE, arc(s, 8.84, .56, .56, steps=14), arc(s, 8.84, .7, .7, steps=14), -.11, .08)
    ribbon(m, f, WHITE, arc(s, 8.84, .7, .7, steps=14), arc(s, 8.84, .8, .8, steps=14), -.07, .13)
    for k in range(15):
        a = 180 * (k + .5) / 15
        x, y = math.cos(math.radians(a)), math.sin(math.radians(a))
        leaf(m, f, s + .66 * x, 8.84 + .66 * y, a, .24, .17, -.075, WHITE, .07)


def mask(m, f, c):
    """A child's face in a broad scrolled shield that tapers to the capital; soft palm leaves droop over both windows."""
    o = -.17
    ring = [(c + s, y) for s, y in SHIELD] + [(c - s, y) for s, y in SHIELD[-2:0:-1]]
    f.shape(m, WHITE, ring, o + .1, .11)
    stem(m, f, ring + ring[:1], o + .12, .075)
    dome(m, f, RELIEF, c, 10.12, .18, .23, o + .1, .09, 10)     # hair
    dome(m, f, WHITE, c, 10.05, .13, .175, o + .16, .1, 12)    # the face
    dome(m, f, WHITE, c, 10.05, .025, .045, o + .23, .04, 6)
    dome(m, f, SHADE, c, 9.985, .035, .01, o + .22, .02, 6)
    for k in (-1, 1):
        dome(m, f, SHADE, c + k * .055, 10.1, .026, .014, o + .23, .012, 6)
        dome(m, f, RELIEF, c + k * .13, 10.2, .08, .08, o + .13, .09, 6)
        for s, y, r, start in ((.17, 10.42, .12, 200), (.36, 10.06, .13, 120), (.16, 9.68, .1, 60)):
            stem(m, f, spiral(c + k * s, y, r, k, start, 1.0, 7), o + .14, .055)
        stem(m, f, [(c + k * a, y) for a, y in ((.04, 9.8), (.16, 9.84), (.25, 9.93))], o + .13, .05)
        for n, (path, wide) in enumerate(PALM):
            plume(m, f, [(c + k * a, y) for a, y in path], wide, o + .012 * n, rise=.05)
    for y, long in ((9.76, .2), (9.6, .2), (9.36, .3)):
        for turn in (-32, 0, 32):
            leaf(m, f, c, y, -90 + turn, long, .11, o + (.12 if y > 9.5 else 0), rise=.07)
    for angle in (50, 90, 130):
        leaf(m, f, c, 10.5, angle, .22, .15, o + .03, rise=.12)


def droop(points, steps=8):
    """A Bezier curve through the pull of four points: a leaf that rises from the shield, bends over and hangs."""
    share = lambda t: ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3)
    return [tuple(sum(q * p[k] for q, p in zip(share(n / steps), points)) for k in (0, 1)) for n in range(steps + 1)]


# The palm leaves beside the shield, from the lowest to the top one: (metres from the middle, height), width.
PALM = tuple((droop(path), wide) for path, wide in (
    ([(.2, 9.58), (.55, 10.05), (1.2, 10.0), (1.5, 9.4)], .19), ([(.22, 9.64), (.48, 10.4), (1.12, 10.33), (1.4, 9.62)], .2),
    ([(.24, 9.72), (.42, 10.62), (1.0, 10.62), (1.2, 9.82)], .19), ([(.28, 9.86), (.4, 10.68), (.8, 10.75), (.94, 10.02)], .16)))


def balcony(m, f, c):
    """A slab on two consoles, a stone railing with a post in the middle."""
    left, right, out = c - 2.85, c + 2.75, 1.0
    f.block(m, SHADE, left - .1, right + .1, 5.82, 5.96, -.05, out + .06)
    f.block(m, WHITE, left - .2, right + .2, 5.96, 6.09, -.05, out + .16)
    if not m.full:                                         # its underside, seen from the street
        m.face(SHADE, [f.p(s, 5.82, o) for s, o in ((left - .1, 0), (right + .1, 0), (right + .1, out), (left - .1, out))], DOWN)
    for s in (c - 2.64, c + 2.52):
        f.block(m, WHITE, s - .2, s + .2, 5.72, 5.82, -.05, .87)
        run(m, f, WHITE, s - .16, s + .16, CONSOLE if m.full else CONSOLE[::3])
        for k in (-.09, 0, .09) if m.full else ():          # the ribs of the roll
            run(m, f, RELIEF, s + k - .02, s + k + .02, [(o + .025, y) for o, y in CONSOLE[2:-3]])
    posts = [(left, left + .3), (c - .16, c + .16), (right - .3, right)]
    f.block(m, CREAM, left, right, 6.09, 6.2, out - .24, out)
    f.block(m, GREY, left - .04, right + .04, 6.92, 7.06, out - .29, out + .05)
    for a, b in posts:
        f.block(m, CREAM, a, b, 6.2, 6.92, out - .25, out + .01)
    for a, b in ((left + .02, left + .24), (right - .24, right - .02)):
        f.block(m, CREAM, a, b, 6.09, 6.2, .02, out - .24)
        f.block(m, GREY, a - .06, b + .04, 6.92, 7.06, .02, out - .29)
        if m.full:
            for o in (.16, .4, .64):
                baluster(m, f, (a + b) / 2, o, 6.2, 6.92)
        else:
            f.block(m, CREAM, a + .08, b - .08, 6.2, 6.92, .02, out - .24)
    for (_, a), (b, _) in zip(posts, posts[1:]):
        count = 8 if m.full else 5
        for k in range(count):
            s = a + (b - a) * (k + .5) / count
            if m.full:
                baluster(m, f, s, out - .12, 6.2, 6.92)
            else:
                f.block(m, CREAM, s - .09, s + .09, 6.2, 6.92, out - .2, out - .04)


def inner_side(m, f, s0, left):
    """The short wall between a pavilion and the middle of the front, with the same cut joints; `left`: the northern one."""
    a, b = f.at(s0 + WIDE, 0), f.at(s0 + WIDE, -STEP)
    if not left:
        a, b = f.at(s0, -STEP), f.at(s0, 0)
    side = Wall(a, b, f.y, f.foot)
    panel(m, side, WHITE, 0, STEP, f.foot, 10.9)
    rustic(m, side, *((.0, 1.12) if left else (STEP - 1.12, STEP)))
    if m.full:
        garland(m, side, .56 if left else STEP - .56, 11.12, 9.25, .06)
    return side
